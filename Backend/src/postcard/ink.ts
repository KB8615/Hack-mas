/**
 * The pen. Every line on a card goes through here: paths are sampled, given a slow
 * hand wobble, and drawn as a shape whose thickness swells and thins like a real nib.
 * Colour is laid down separately and lands slightly off the line, like a cheap print.
 */
export type Rand = () => number;

/** Small seeded generator, so the same design always gives exactly the same drawing. */
export function seeded(text: string): Rand {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Pt = [number, number];
interface Sub { pts: Pt[]; closed: boolean }

export function ell(cx: number, cy: number, rx: number, ry = rx): string {
  const k = 0.5523;
  return `M${cx - rx} ${cy}C${cx - rx} ${cy - ry * k} ${cx - rx * k} ${cy - ry} ${cx} ${cy - ry}` +
    `C${cx + rx * k} ${cy - ry} ${cx + rx} ${cy - ry * k} ${cx + rx} ${cy}` +
    `C${cx + rx} ${cy + ry * k} ${cx + rx * k} ${cy + ry} ${cx} ${cy + ry}` +
    `C${cx - rx * k} ${cy + ry} ${cx - rx} ${cy + ry * k} ${cx - rx} ${cy}Z`;
}

/** Reads absolute M, L, C, Q and Z only. All artwork in this folder is written with those. */
function sample(d: string, at: (x: number, y: number) => Pt, step = 8.5): Sub[] {
  const subs: Sub[] = [];
  let cur: Sub | undefined;
  let px = 0, py = 0;
  const to = (steps: number, f: (t: number) => Pt) => {
    for (let i = 1; i <= steps; i++) cur!.pts.push(f(i / steps));
  };
  for (const [, c, args] of d.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) {
    const v = (args.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number);
    if (c === 'Z') { if (cur) cur.closed = true; continue; }
    const size = c === 'C' ? 6 : c === 'Q' ? 4 : 2;
    for (let i = 0; i + size <= v.length; i += size) {
      const a = v.slice(i, i + size);
      if (c === 'M' && i === 0) { cur = { pts: [at(a[0], a[1])], closed: false }; subs.push(cur); [px, py] = a; continue; }
      const ctrl: Pt[] = [at(px, py)];
      for (let k = 0; k < size; k += 2) ctrl.push(at(a[k], a[k + 1]));
      let len = 0;
      for (let k = 1; k < ctrl.length; k++) len += Math.hypot(ctrl[k][0] - ctrl[k - 1][0], ctrl[k][1] - ctrl[k - 1][1]);
      const n = Math.max(2, Math.ceil(len / step));
      const [A, B, C, D] = ctrl;
      if (ctrl.length === 2) to(n, (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]);
      else if (ctrl.length === 3) to(n, (t) => { const u = 1 - t; return [u * u * A[0] + 2 * u * t * B[0] + t * t * C[0], u * u * A[1] + 2 * u * t * B[1] + t * t * C[1]]; });
      else to(n, (t) => { const u = 1 - t; return [u * u * u * A[0] + 3 * u * u * t * B[0] + 3 * u * t * t * C[0] + t * t * t * D[0], u * u * u * A[1] + 3 * u * u * t * B[1] + 3 * u * t * t * C[1] + t * t * t * D[1]]; });
      px = a[size - 2]; py = a[size - 1];
    }
  }
  return subs;
}

/** Rounded curve through the points, written with relative numbers to keep the file small. */
function smooth(pts: Pt[], closed: boolean): string {
  const last = pts.length - 1;
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const s = closed && last > 1 ? mid(pts[last], pts[0]) : pts[0];
  let x = Math.round(s[0] * 10), y = Math.round(s[1] * 10);
  let out = `M${x / 10} ${y / 10}`;
  const rel = (p: Pt, move: boolean) => {
    const X = Math.round(p[0] * 10), Y = Math.round(p[1] * 10), t = `${(X - x) / 10} ${(Y - y) / 10}`;
    if (move) { x = X; y = Y; }
    return t;
  };
  if (last < 2) { for (const p of pts.slice(1)) out += `l${rel(p, true)}`; return out + (closed ? 'Z' : ''); }
  for (let i = closed ? 0 : 1; i < (closed ? pts.length : last); i++) {
    out += `q${rel(pts[i], false)} ${rel(mid(pts[i], pts[(i + 1) % pts.length]), true)}`;
  }
  return out + (closed ? 'Z' : `l${rel(pts[last], true)}`);
}

export interface FillOpts { ink?: number | false; inkColor?: string; loose?: number; opacity?: number; off?: Pt }

export class Pen {
  out: string[] = [];
  defs: string[] = [];
  rand: Rand;
  ink: string;
  private box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  private uid: string;
  private ids = 0;
  private m: number[] = [1, 0, 0, 1, 0, 0];
  /** The whole card's colour plate is shifted this way. */
  slip: Pt;

  constructor(rand: Rand, ink: string, uid: string) {
    this.rand = rand; this.ink = ink; this.uid = uid;
    this.slip = [3 + rand() * 2.5, 2.5 + rand() * 2.5];
  }

  between(a: number, b: number) { return a + (b - a) * this.rand(); }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.rand() * list.length)]; }

  /** Move, scale and turn what `draw` puts down. Line weight stays the same, as it would by hand. */
  place(x: number, y: number, scale: number, deg: number, draw: () => void, flip = false) {
    const old = this.m;
    const r = (deg * Math.PI) / 180, c = Math.cos(r) * scale, s = Math.sin(r) * scale, fx = flip ? -1 : 1;
    const [a, b, cc, d, e, f] = old;
    const n = [c * fx, s * fx, -s, c, x, y];
    this.m = [a * n[0] + cc * n[1], b * n[0] + d * n[1], a * n[2] + cc * n[3], b * n[2] + d * n[3], a * n[4] + cc * n[5] + e, b * n[4] + d * n[5] + f];
    draw();
    this.m = old;
  }
  private at = (x: number, y: number): Pt => [this.m[0] * x + this.m[2] * y + this.m[4], this.m[1] * x + this.m[3] * y + this.m[5]];

  /** Draws, and says how far the drawing reached. */
  measure(draw: () => void) {
    this.box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    draw();
    return { ...this.box };
  }
  private note(pts: Pt[], pad = 0) {
    const b = this.box;
    for (const [x, y] of pts) { b.x0 = Math.min(b.x0, x - pad); b.x1 = Math.max(b.x1, x + pad); b.y0 = Math.min(b.y0, y - pad); b.y1 = Math.max(b.y1, y + pad); }
  }

  private wobble(pts: Pt[], amp: number, closed: boolean): Pt[] {
    const R = this.rand;
    const p1 = (70 + R() * 70) * (amp > 3 ? 2.6 : 1), p2 = 24 + R() * 16, a = R() * 6.3, b = R() * 6.3, c = R() * 6.3, d = R() * 6.3;
    let s = 0;
    const total = pts.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0) || 1;
    return pts.map((p, i) => {
      if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const fine = amp > 3 ? 0.12 : 0.32;
      const k = closed ? Math.min(1, s / 25, (total - s) / 25) : 1;
      return [
        p[0] + k * amp * (Math.sin((s / p1) * 6.3 + a) + fine * Math.sin((s / p2) * 6.3 + c)),
        p[1] + k * amp * (Math.sin((s / p1) * 5.4 + b) + fine * Math.sin((s / p2) * 6.3 + d)),
      ];
    });
  }

  /** One pen stroke. */
  line(d: string, w = 5, color = this.ink, amp = 1.3, opacity = 1) {
    let all = '';
    for (const sub of sample(d, this.at)) {
      let pts = sub.pts;
      if (sub.closed) {
        const f = pts[0], l = pts.at(-1)!;
        if (Math.hypot(f[0] - l[0], f[1] - l[1]) > 2) {
          const n = Math.max(2, Math.ceil(Math.hypot(f[0] - l[0], f[1] - l[1]) / 7));
          pts = [...pts, ...Array.from({ length: n }, (_, i): Pt => [l[0] + ((f[0] - l[0]) * (i + 1)) / n, l[1] + ((f[1] - l[1]) * (i + 1)) / n])];
        }
        pts = [...pts, ...pts.slice(1, 3)];
      }
      pts = this.wobble(pts, amp, false);
      this.note(pts, w / 2);
      const a = this.rand() * 6.3, b = this.rand() * 6.3, per = 80 + this.rand() * 90;
      const L: Pt[] = [], Rr: Pt[] = [];
      let s = 0;
      const n = pts.length;
      const total = pts.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
      for (let i = 0; i < n; i++) {
        const p = pts[i], q = pts[Math.max(0, i - 1)], r = pts[Math.min(n - 1, i + 1)];
        s += i ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 0;
        const dx = r[0] - q[0], dy = r[1] - q[1], len = Math.hypot(dx, dy) || 1;
        const end = Math.min(1, 0.5 + s / 28, 0.42 + (total - s) / 34);
        const h = (w / 2) * end * (1 + 0.24 * Math.sin((s / per) * 6.3 + a) + 0.1 * Math.sin((s / 31) * 6.3 + b));
        L.push([p[0] - (dy / len) * h, p[1] + (dx / len) * h]);
        Rr.push([p[0] + (dy / len) * h, p[1] - (dx / len) * h]);
      }
      all += smooth([...L, ...Rr.reverse()], true);
    }
    this.out.push(`<path d="${all}" fill="${color}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`);
  }

  /** Flat colour with an ink outline. The colour never quite meets the line. */
  shape(d: string, fill: string, o: FillOpts = {}) {
    const off = o.off ?? this.slip;
    let all = '';
    for (const sub of sample(d, this.at, 13)) {
      const pts = this.wobble(sub.pts, o.loose ?? 1.7, true).map((p): Pt => [p[0] + off[0], p[1] + off[1]]);
      this.note(pts);
      all += smooth(pts, true);
    }
    this.out.push(`<path d="${all}" fill="${fill}"${o.opacity ? ` opacity="${o.opacity}"` : ''}/>`);
    if (o.ink !== false) this.line(d, o.ink ?? 5.5, o.inkColor);
  }

  paint(d: string, fill: string, opacity?: number, loose = 2.4) { this.shape(d, fill, { ink: false, opacity, loose }); }

  /** Keep what `draw` puts down inside a shape. */
  inside(d: string, draw: () => void) {
    const outer = this.out;
    this.out = [];
    draw();
    const drawn = this.out;
    this.out = outer;
    // An empty clipped group makes the PNG renderer abort the whole process, so never write one.
    if (!drawn.length) return;
    const id = `${this.uid}c${this.ids++}`;
    const path = sample(d, this.at, 9).map((s) => smooth(s.pts.map((p): Pt => [p[0] + this.slip[0], p[1] + this.slip[1]]), true)).join('');
    this.defs.push(`<clipPath id="${id}"><path d="${path}"/></clipPath>`);
    this.out.push(`<g clip-path="url(#${id})">`, ...drawn, '</g>');
  }

  /** A few loose strokes of shade. */
  hatch(x0: number, y0: number, x1: number, y1: number, n: number, dx: number, dy: number, w = 3, color = this.ink, opacity = 1) {
    let d = '';
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1), k = this.between(0.75, 1.15);
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      d += `M${x} ${y}L${x + dx * k} ${y + dy * k}`;
    }
    this.line(d, w, color, 0.8, opacity);
  }
}
