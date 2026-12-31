/** The drawings. Each one stands on y = 0 at its own origin, with "up" negative. */
import { ell, type Pen } from './ink.ts';
import type { Design } from './options.ts';
import type { Palette } from './palettes.ts';

const GLOW = '#FFB067';
const HOT = '#FFF1B8';
const CREAM = '#FFF6E3';

export function shadow(p: Pen, x: number, y: number, rx: number, ry: number) {
  p.shape(ell(x, y, rx, ry), p.ink, { ink: false, opacity: 0.15, loose: 3 });
}

/** The light around a flame. Goes down before the candle, so it never washes over the ink. */
function glow(p: Pen, x: number, y: number, h: number) {
  const k = h / 58;
  p.shape(ell(x + k, y - 26 * k, 48 * k, 50 * k), HOT, { ink: false, opacity: 0.55, loose: 2 });
}

export function flame(p: Pen, h = 58) {
  const k = h / 58;
  const P = (pts: string) => pts.replace(/-?\d+(\.\d+)?/g, (v) => String(Number(v) * k));
  p.shape(P('M0 0C-17 -2 -21 -20 -10 -33C-4 -41 1 -47 2 -60C13 -46 23 -31 18 -14C15 -3 9 0 0 0Z'), GLOW, { ink: 4 });
  p.paint(P('M0 -4C-8 -6 -9 -16 -3 -23C0 -27 2 -30 3 -35C9 -26 11 -17 8 -10C6 -5 4 -4 0 -4Z'), HOT, undefined, 0.8);
}

export function candle(p: Pen, x: number, y: number, h: number, w: number, color: string, stripe: string, tilt = 0) {
  p.place(x, y, 1, tilt, () => {
    const a = w / 2;
    const body = `M${-a} 0L${-a} ${-h}C${-a * 0.5} ${-h - 5} ${a * 0.6} ${-h - 3} ${a} ${-h + 3}L${a} 0C${a * 0.4} ${a * 0.5} ${-a * 0.4} ${a * 0.5} ${-a} 0Z`;
    p.shape(body, color, { ink: false, loose: 0.8 });
    p.inside(body, () => {
      for (let s = -h - 6; s < 8; s += w * 1.35) p.line(`M${-a - 5} ${s + w * 0.7}L${a + 5} ${s}`, w * 0.42, stripe, 0.6);
    });
    p.line(body, 4, undefined, 0.8);
    p.line(`M0 ${-h - 2}C2 ${-h - 7} 1 ${-h - 10} 1 ${-h - 15}`, 4, undefined, 0.3);
    p.place(0, -h - 12, 1, p.between(-7, 7) - tilt, () => flame(p, p.between(40, 47)));
  });
}

/* ---------- toppings ---------- */

type Topping = (p: Pen) => void;
const blueberry: Topping = (p) => {
  p.shape(ell(0, -19, 21, 20), '#565BB5', { ink: 4.5 });
  p.paint('M-13 -24C-12 -33 -4 -36 1 -34C-4 -31 -9 -28 -13 -24Z', '#A9B2F2', undefined, 0.6);
  p.line('M-1 -26L4 -21M8 -27L4 -21M10 -18L4 -21M0 -15L4 -21', 3, '#23255F', 0.3);
};
const strawberry: Topping = (p) => {
  p.shape('M-24 -36C-26 -18 -12 0 0 0C14 0 27 -20 24 -36C12 -46 -12 -46 -24 -36Z', '#F0455A', { ink: 4.5 });
  p.line('M-11 -26L-10 -21M2 -29L2 -24M12 -26L11 -21M-4 -14L-3 -9M7 -14L6 -9', 3, '#FFE9B8', 0.2);
  p.shape('M0 -38L-20 -44L-9 -48L-12 -58L0 -51L11 -58L9 -48L22 -44Z', '#3E8A63', { ink: 3.5, loose: 0.6 });
};
const cherry: Topping = (p) => {
  p.line('M0 -36C2 -50 8 -62 18 -70', 4);
  p.shape(ell(0, -19, 21, 20), '#C5283D', { ink: 4.5 });
  p.paint('M-12 -24C-11 -31 -5 -34 0 -33C-5 -30 -8 -28 -12 -24Z', '#FFB3A8', undefined, 0.5);
};
const lemonSlice: Topping = (p) => {
  p.shape('M-34 -4C-34 -28 -18 -42 2 -42C22 -42 36 -26 35 -4C14 2 -14 2 -34 -4Z', '#F8C62F', { ink: 4.5 });
  p.paint('M-25 -8C-24 -25 -13 -34 1 -34C16 -34 26 -24 26 -8C8 -4 -10 -4 -25 -8Z', '#FFF3A8', undefined, 0.6);
  p.line('M0 -6L-15 -26M0 -6L1 -33M0 -6L17 -25', 3, '#E0A21B', 0.3);
};

interface Flavour { sponge: string; shade: string; drip: string; top: string; trim: string; topping: Topping }
export const flavours: Record<Design['flavour'], Flavour> = {
  blueberry: { sponge: '#FFF1DC', shade: '#EBCFC2', drip: '#8E8BEA', top: '#A9A6F4', trim: '#565BB5', topping: blueberry },
  strawberry: { sponge: '#FFF0DF', shade: '#F6CDBF', drip: '#F78C9C', top: '#FBA9B2', trim: '#E0465D', topping: strawberry },
  chocolate: { sponge: '#F0C89B', shade: '#D49F72', drip: '#7C4636', top: '#935948', trim: '#FFF1DC', topping: cherry },
  lemon: { sponge: '#FFF6DA', shade: '#F1DBA8', drip: '#F9CE4D', top: '#FFDE77', trim: '#E88455', topping: lemonSlice },
};

function tier(p: Pen, half: number, top: number, bottom: number, ry: number, f: Flavour, drips: number, trim: 'swag' | 'dots') {
  const side = `M${-half} ${top}C${-half - 4} ${(top * 2 + bottom) / 3} ${-half + 4} ${(top + bottom * 2) / 3} ${-half + 5} ${bottom}C${-half * 0.55} ${bottom + ry * 1.35} ${half * 0.55} ${bottom + ry * 1.35} ${half - 4} ${bottom}C${half + 5} ${(top + bottom * 2) / 3} ${half - 3} ${(top * 2 + bottom) / 3} ${half} ${top}Z`;
  p.shape(side, f.sponge, { ink: false });
  p.inside(side, () => {
    p.paint(`M${half * 0.52} ${top - 20}C${half * 0.66} ${(top + bottom) / 2} ${half * 0.6} ${bottom} ${half * 0.55} ${bottom + 60}L${half + 40} ${bottom + 60}L${half + 40} ${top - 20}Z`, f.shade, 0.75);
    const arcY = (x: number) => bottom + ry * Math.sqrt(Math.max(0, 1 - (x / half) ** 2));
    if (trim === 'swag') {
      const n = 6, w = (half * 2) / n;
      for (let i = 0; i < n; i++) {
        const a = -half + i * w, b = a + w, ya = arcY(a) - 62, yb = arcY(b) - 62;
        p.line(`M${a} ${ya}C${a + w * 0.25} ${ya + 44} ${b - w * 0.25} ${yb + 44} ${b} ${yb}`, 7, f.trim);
        p.shape(ell(b, yb, 9, 9), f.trim, { ink: 3 });
      }
    } else {
      for (let x = -half + 24; x < half - 6; x += 34) p.paint(ell(x, arcY(x) - 66 - (Math.round(x / 34) % 2 ? 12 : 0), 6.5, 6.5), f.trim, undefined, 0.8);
    }
    for (let x = -half + 12; x < half; x += 27) p.shape(ell(x, arcY(x) - 4, 15, 13), f.top, { ink: 3.5, loose: 0.8 });
  });
  p.line(side, 5.5);

  // Icing poured over the top, running down in uneven drips.
  const w = (half * 2) / drips;
  const edge = (x: number) => top + ry * Math.sqrt(Math.max(0, 1 - (x / half) ** 2));
  let d = `M${-half - 3} ${top - 2}`;
  for (let i = 0; i < drips; i++) {
    const a = -half + i * w, len = p.between(16, 62) * (i % 2 ? 1 : 0.7);
    const y = edge(a + w / 2) + len, gap = edge(a + w) + 9;
    d += `C${a - 2} ${y - 6} ${a + w * 0.12} ${y} ${a + w * 0.4} ${y}C${a + w * 0.72} ${y} ${a + w * 0.68} ${gap + 3} ${a + w} ${i === drips - 1 ? top : gap}`;
  }
  d += `C${half + 6} ${top - ry * 1.36} ${-half - 6} ${top - ry * 1.36} ${-half - 3} ${top - 2}Z`;
  p.shape(d, f.drip, { ink: 5 });
  p.shape(ell(0, top - 1, half * 0.965, ry * 0.86), f.top, { ink: false, loose: 1.5 });
  p.line(`M${-half * 0.8} ${top + ry * 0.36}C${-half * 0.4} ${top + ry * 0.95} ${half * 0.35} ${top + ry * 1.0} ${half * 0.72} ${top + ry * 0.5}`, 4, CREAM, 1, 0.75);
}

const candleColours = (pal: Palette): [string, string][] => [[CREAM, pal.accent], [pal.accent2, CREAM], ['#FFE08A', pal.accent], [pal.accent, CREAM]];

export function cake(p: Pen, d: Design, pal: Palette) {
  const f = flavours[d.flavour];
  shadow(p, 12, 2, 190, 22);
  // Stand
  p.shape('M-34 -92C-20 -60 -28 -36 -118 -14C-122 -2 -60 14 2 14C62 14 122 0 116 -14C30 -34 22 -60 34 -92Z', pal.soft, {});
  p.line('M-70 -8C-30 2 30 2 72 -9', 4);
  const rim = 'M-334 -112C-330 -70 -160 -58 0 -58C164 -58 330 -72 334 -112C300 -146 -300 -146 -334 -112Z';
  p.shape(rim, pal.soft, {});
  for (let x = -300; x <= 300; x += 40) {
    const y = -113 + 46 * Math.sqrt(1 - (x / 334) ** 2);
    p.line(`M${x - 18} ${y - 4}C${x - 14} ${y + 19} ${x + 14} ${y + 19} ${x + 18} ${y - 4}`, 4);
  }
  tier(p, 262, -300, -112, 34, f, 8, 'swag');
  for (const x of [-226, -178, -120, -58, 6, 66, 128, 184, 230]) {
    if (d.flavour === 'lemon' && Math.abs(x) !== 226 && x !== -120 && x !== 6 && x !== 128 && x !== 230) continue;
    const y = -296 + 22 * Math.sqrt(1 - (x / 262) ** 2);
    if (Math.abs(x) < 190) continue;
    p.place(x, y, 1, p.between(-14, 14), () => f.topping(p));
  }
  tier(p, 176, -452, -292, 25, f, 6, 'dots');
  const front = d.flavour === 'lemon' ? [-150, -76, 2, 80, 156] : [-196, -152, -104, -52, 0, 50, 102, 154, 200];
  for (const x of front) p.place(x + p.between(-5, 5), -268 + 14 * Math.sqrt(1 - (x / 262) ** 2) - 6, p.between(0.92, 1.1), p.between(-12, 12), () => f.topping(p));

  // Candles, back row first so the front ones overlap properly.
  const n = d.candles, cols = candleColours(pal);
  const rows = n <= 5 ? [n] : n <= 11 ? [Math.floor(n / 2), Math.ceil(n / 2)] : [Math.floor(n / 3), Math.floor((n + 1) / 3), Math.floor((n + 2) / 3)];
  let c = 0;
  const set: Parameters<typeof candle>[] = [];
  rows.forEach((count, r) => {
    const y = -452 + (rows.length === 1 ? 2 : rows.length === 2 ? [-9, 9][r] : [-15, -1, 12][r]);
    const span = Math.min(rows.length === 3 ? 138 : 132, (count - 1) * (n <= 5 ? 32 : 27));
    for (let i = 0; i < count; i++) {
      const x = count === 1 ? (rows.length > 1 && r === 0 ? 14 : 0) : -span + (2 * span * i) / (count - 1) + (rows.length > 1 && r % 2 === 0 ? 7 : -5);
      const [a, b] = cols[(c++ + r) % cols.length];
      set.push([p, x + p.between(-3, 3), y, n > 11 ? p.between(66, 84) + (rows.length - r) * 10 : p.between(82, 108), n > 11 ? 13 : 17, a, b, p.between(-4, 4) + x * 0.025]);
    }
  });
  for (const [, x, y, h, , , , tilt = 0] of set) p.place(x, y, 1, tilt, () => glow(p, 0, -h - 12, 42));
  for (const one of set) candle(...one);
  if (n === 0) p.place(0, -448, 1.35, -6, () => f.topping(p));
}

export function cupcake(p: Pen, d: Design, pal: Palette, candles = d.candles) {
  const f = flavours[d.flavour];
  shadow(p, 8, 2, 150, 20);
  const cup = 'M-158 -196C-140 -130 -124 -60 -112 -8C-60 14 62 14 114 -8C126 -62 142 -130 160 -196C80 -172 -80 -172 -158 -196Z';
  p.shape(cup, pal.accent, { ink: false });
  p.inside(cup, () => {
    for (let i = -4; i <= 4; i++) p.paint(`M${i * 36 - 9} -210L${i * 36 + 9} -210L${i * 26 + 6} 20L${i * 26 - 6} 20Z`, i % 2 ? CREAM : pal.soft, 0.92, 1);
  });
  p.line(cup, 5.5);
  p.line('M-126 -178L-90 -4M-84 -174L-60 4M-42 -172L-30 8M0 -172L0 9M42 -172L32 8M84 -174L61 4M126 -178L92 -4', 3.5);
  const lobes = [
    { w: 196, y: -196, h: 118, c: f.drip }, { w: 146, y: -284, h: 100, c: f.top }, { w: 90, y: -358, h: 88, c: f.drip },
  ];
  const spots: [number, number][] = [[0, -424], [-124, -326], [126, -322], [-172, -236], [176, -232]];
  const stick = (i: number) => {
    const [x, y] = spots[i], [a, b] = candleColours(pal)[i % 4];
    const h = i ? 84 : 104, tilt = x * 0.09;
    p.place(x, y + 14, 1, tilt, () => glow(p, 0, -h - 12, 44));
    candle(p, x, y + 14, h, 18, a, b, tilt);
  };
  lobes.forEach((l, i) => {
    const { w, y, h } = l;
    const path = `M${-w} ${y - 10}C${-w - 26} ${y - 62} ${-w * 0.72} ${y - h + 8} ${-w * 0.36} ${y - h}C${w * 0.1} ${y - h - 18} ${w * 0.7} ${y - h - 2} ${w * 0.94} ${y - h * 0.62}C${w + 26} ${y - 40} ${w + 14} ${y - 4} ${w * 0.84} ${y + 12}C${w * 0.6} ${y + 38} ${w * 0.4} ${y + 4} ${w * 0.18} ${y + 22}C${-w * 0.1} ${y + 44} ${-w * 0.3} ${y + 10} ${-w * 0.5} ${y + 24}C${-w * 0.74} ${y + 34} ${-w * 0.96} ${y + 20} ${-w} ${y - 10}Z`;
    p.shape(path, l.c, {});
    p.line(`M${-w * 0.7} ${y - 26}C${-w * 0.3} ${y - 6} ${w * 0.3} ${y - 20} ${w * 0.66} ${y - h * 0.5}`, 5, CREAM, 1, 0.8);
    p.line(`M${-w * 0.2} ${y + 2}C${w * 0.2} ${y + 2} ${w * 0.6} ${y - 14} ${w * 0.84} ${y - 34}`, 3.5);
    const bits = [pal.accent, HOT, pal.accent2, CREAM];
    for (let k = 0; k < 7 - i * 2; k++) {
      const x = p.between(-w * 0.72, w * 0.72), yy = y - p.between(h * 0.3, h * 0.72);
      p.line(`M${x} ${yy}L${x + p.between(-13, 13)} ${yy + p.between(4, 11)}`, 8, bits[(k + i) % 4], 0.3);
    }
    // Candles are pushed into the swirl they stand on.
    if (i < 2) for (const k of i ? [1, 2] : [3, 4]) if (candles > k) stick(k);
  });
  if (candles > 0) stick(0);
  else p.place(0, -430, 1.7, -8, () => f.topping(p));
  if (candles > 0) { p.place(-40, -398, 1, -20, () => f.topping(p)); p.place(44, -396, 0.95, 16, () => f.topping(p)); }
}

export function parcel(p: Pen, pal: Palette) {
  shadow(p, 14, 4, 260, 24);
  const kraft = '#E9B67C', dark = '#CF935B';
  const frontFace = 'M-230 -262C-226 -170 -226 -90 -222 0C-70 8 90 6 214 -2C220 -90 218 -176 222 -264Z';
  p.shape(frontFace, kraft, {});
  p.inside(frontFace, () => p.paint('M120 -280C140 -160 130 -60 128 20L260 20L260 -280Z', dark, 0.55));
  p.shape('M-230 -262C-190 -290 -176 -308 -160 -330C-20 -334 140 -334 288 -330C262 -300 246 -286 222 -264C70 -258 -80 -258 -230 -262Z', '#F3CB98', {});
  p.shape('M222 -264C246 -286 262 -300 288 -330C286 -240 284 -150 280 -62C258 -40 236 -20 214 -2C218 -90 220 -170 222 -264Z', dark, {});
  // Ribbon
  p.shape('M-46 -262C-44 -170 -46 -90 -42 4L8 5C4 -90 6 -170 6 -261Z', pal.accent, { ink: 4.5 });
  p.shape('M-46 -262C-20 -284 -6 -306 2 -332L52 -333C40 -306 26 -284 6 -261Z', pal.accent, { ink: 4.5 });
  p.shape('M4 -300C-60 -400 -150 -400 -142 -340C-136 -296 -50 -290 4 -300Z', pal.accent, {});
  p.shape('M4 -300C40 -412 150 -420 152 -354C152 -300 60 -290 4 -300Z', pal.accent, {});
  p.line('M-14 -306C-50 -328 -80 -344 -106 -346M22 -308C56 -338 86 -356 116 -358', 4);
  p.shape('M2 -300C-20 -270 -60 -256 -84 -222L-50 -226L-46 -198C-18 -226 6 -260 14 -298Z', pal.accent, { ink: 4.5 });
  p.shape(ell(5, -304, 24, 21), pal.accent, {});
  // Label and stamp
  p.place(118, -132, 1, -4, () => {
    p.shape('M-76 -52L76 -54L78 50L-75 52Z', CREAM, { ink: 4.5 });
    p.line('M-58 -14C-40 -20 -30 -8 -14 -14C-4 -18 4 -10 18 -14M-58 8C-30 4 -10 12 22 8M-58 28C-40 24 -24 32 0 28', 3.5);
    stamp(p, 46, -20, 0.62, pal);
  });
}

export function stamp(p: Pen, x: number, y: number, s: number, pal: Palette) {
  p.place(x, y, s, 5, () => {
    let d = 'M-34 -42';
    for (let i = 0; i < 6; i++) d += `Q${-34 + i * 11.4 + 5.7} -34 ${-34 + (i + 1) * 11.4} -42`;
    for (let i = 0; i < 7; i++) d += `Q26 ${-42 + i * 12 + 6} 34 ${-42 + (i + 1) * 12}`;
    for (let i = 0; i < 6; i++) d += `Q${34 - i * 11.4 - 5.7} 34 ${34 - (i + 1) * 11.4} 42`;
    for (let i = 0; i < 7; i++) d += `Q-26 ${42 - i * 12 - 6} -34 ${42 - (i + 1) * 12}`;
    p.shape(d + 'Z', CREAM, { ink: 3.2, loose: 0.5 });
    p.shape('M-22 -30L22 -30L22 30L-22 30Z', pal.accent2, { ink: false, loose: 0.8 });
    p.shape('M-9 24L-8 -2L9 -2L9 24Z', CREAM, { ink: 3, loose: 0.4 });
    p.place(0, -3, 1, 0, () => flame(p, 24));
  });
}

export function envelope(p: Pen, x: number, y: number, deg: number, pal: Palette, scale: number, blank: boolean) {
  p.place(x, y, scale, deg, () => {
    p.shape('M-150 -84L152 -90L158 88L-146 92Z', p.ink, { ink: false, opacity: 0.14, off: [12, 14] });
    p.shape('M-150 -84C-50 -92 50 -92 152 -90C154 -30 158 30 158 88C60 94 -40 96 -146 92C-148 30 -150 -30 -150 -84Z', CREAM, {});
    if (blank) p.line('M-104 6C-84 -6 -70 16 -50 4C-36 -4 -26 12 -8 4C4 0 12 10 30 4', 5);
    p.line('M-104 48C-70 40 -40 54 24 46', 4);
    stamp(p, 102, -38, 0.85, pal);
    p.line('M20 -66C30 -74 38 -58 48 -66C58 -74 62 -58 74 -66M20 -46C30 -54 38 -38 48 -46C58 -54 62 -38 74 -46M20 -26C30 -34 38 -18 48 -26C58 -34 62 -18 74 -26', 3.2, undefined, 0.6, 0.75);
  });
}

/** Our lamplighter and postmaster. */
export function wick(p: Pen, x: number, y: number, s: number, pal: Palette) {
  p.place(x, y, s, -2, () => {
    shadow(p, 6, 2, 62, 11);
    p.line('M-17 -36C-18 -22 -18 -14 -18 -3C-22 -1 -28 0 -33 0M18 -36C19 -22 20 -14 20 -3C25 -1 30 0 36 0', 5.5);
    p.place(0, -30, 1, 0, () => {
      glow(p, 3, -188, 78);
      p.line('M-44 -78C-66 -76 -82 -96 -88 -122M-88 -122L-101 -128M-88 -122L-92 -138M-88 -122L-79 -134', 6);
      p.shape('M-46 0C-52 -56 -47 -108 -43 -156C-28 -174 30 -176 45 -150C46 -100 54 -52 49 2C22 11 -20 10 -46 0Z', CREAM, { ink: false });
      p.paint('M26 -160C34 -100 36 -50 26 6L54 6L52 -150Z', '#F6D3AE', 0.8);
      p.shape('M-46 0C-52 -56 -47 -108 -43 -156C-28 -174 30 -176 45 -150C46 -100 54 -52 49 2C22 11 -20 10 -46 0Z', 'none', {});
      p.shape('M-44 -154C-28 -176 32 -176 46 -150C49 -134 46 -114 37 -114C28 -114 31 -136 22 -136C13 -136 17 -101 5 -101C-7 -101 -2 -134 -12 -134C-22 -134 -17 -112 -30 -113C-43 -114 -46 -138 -44 -154Z', '#FFDFAC', { ink: 4.5, loose: 1 });
      p.line('M2 -168C5 -178 1 -184 3 -194', 5, undefined, 0.3);
      p.place(3, -188, 1, 3, () => flame(p, 74));
      p.shape(ell(-16, -78, 5, 7), p.ink, { ink: false, off: [0, 0], loose: 0.3 });
      p.shape(ell(17, -80, 5, 7), p.ink, { ink: false, off: [0, 0], loose: 0.3 });
      p.paint(ell(-30, -62, 9, 6), '#FF9A86', 0.85, 0.8);
      p.paint(ell(29, -64, 9, 6), '#FF9A86', 0.85, 0.8);
      p.line('M-9 -63C-4 -52 7 -52 12 -65', 4.5, undefined, 0.4);
      // Postbag
      p.line('M45 -72C30 -62 24 -52 24 -40M48 -72C62 -62 66 -52 65 -40', 6, '#8F1D45');
      p.shape('M16 -40C34 -44 54 -44 72 -40C75 -24 75 -8 70 6C52 11 34 10 18 6C14 -8 14 -26 16 -40Z', '#8F1D45', { ink: 4.5 });
      p.shape('M15 -41C34 -46 54 -46 73 -41C68 -24 56 -17 45 -17C32 -17 20 -24 15 -41Z', '#B23A63', { ink: 4 });
      p.paint(ell(44, -18, 5, 5), HOT, undefined, 0.3);
      // The arm that holds the letter
      p.place(104, -92, 1, 11, () => {
        p.shape('M-34 -24L36 -26L38 22L-33 24Z', CREAM, { ink: 4.5, loose: 0.8 });
        p.line('M-33 -23L3 4L36 -25', 4, undefined, 0.6);
        p.shape('M2 12C-10 2 -7 -8 1 -3C8 -9 14 2 2 12Z', pal.accent, { ink: 3, loose: 0.3 });
      });
      p.line('M47 -72C58 -62 66 -62 76 -74', 5);
    });
  });
}

/* ---------- flowers ---------- */

type Kind = 'daisies' | 'poppies' | 'tulips' | 'marigolds' | 'lavender';
const KINDS: Kind[] = ['daisies', 'poppies', 'tulips', 'marigolds', 'lavender'];

function head(p: Pen, kind: Kind, pal: Palette) {
  if (kind === 'daisies') {
    const n = 11, a0 = p.between(0, 30);
    for (let i = 0; i < n; i++) p.place(0, 0, 1, a0 + (360 / n) * i, () => p.shape(`M-4 -11C-15 -24 -13 -46 ${p.between(-3, 3)} -48C13 -46 14 -24 4 -11Z`, '#FFFDF4', { ink: 3.6, loose: 0.7 }));
    p.shape(ell(0, 0, 15, 14), '#FFC23D', { ink: 4 });
    p.line('M-5 -3L-4 -2M3 -5L4 -4M1 4L2 5M7 2L8 3M-6 5L-5 6', 3.5, undefined, 0.1);
  } else if (kind === 'poppies') {
    const c = '#F2583E';
    p.shape('M-4 4C-34 -12 -42 -46 -14 -52C8 -56 36 -52 38 -34C38 -14 18 0 -4 4Z', '#E0402F', { ink: 4.5 });
    p.shape('M0 2C-26 -18 -54 -22 -54 4C-54 32 -24 44 2 34C10 22 8 10 0 2Z', c, { ink: 4.5 });
    p.shape('M0 2C18 -20 50 -26 54 -2C56 26 28 46 0 36C-8 24 -8 12 0 2Z', c, { ink: 4.5 });
    p.line('M-16 8L-38 8M-12 18L-28 28M14 8L36 4M12 18L26 28', 3, undefined, 0.6, 0.7);
    p.shape(ell(0, 2, 11, 10), p.ink, { ink: false, off: [0, 0] });
    for (let i = 0; i < 9; i++) { const a = i * 0.7; p.shape(ell(Math.cos(a) * 18, 2 + Math.sin(a) * 16, 2.8), p.ink, { ink: false, off: [0, 0], loose: 0.2 }); }
  } else if (kind === 'tulips') {
    const c = p.pick([pal.accent, '#FFC23D', '#F78FA0']);
    p.shape('M-28 -30C-22 -44 -14 -56 -12 -62C-4 -52 6 -52 13 -63C18 -52 26 -42 30 -30C22 0 -20 0 -28 -30Z', c, { ink: 4.5 });
    p.shape('M-31 -58C-42 -30 -38 6 0 10C-14 -8 -14 -34 -31 -58Z', c, { ink: 4.5 });
    p.shape('M33 -58C42 -30 40 6 0 10C16 -8 14 -34 33 -58Z', c, { ink: 4.5 });
    p.line('M0 -36C-2 -26 0 -16 0 -8', 3, undefined, 0.5, 0.7);
  } else if (kind === 'marigolds') {
    const ruffle = (r: number, n: number, c: string, w: number) => {
      let d = '';
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2, b = ((i - 0.5) / n) * Math.PI * 2, R = r * p.between(1.18, 1.36);
        d += i ? `Q${Math.cos(b) * R} ${Math.sin(b) * R} ${Math.cos(a) * r} ${Math.sin(a) * r}` : `M${r} 0`;
      }
      p.shape(d + 'Z', c, { ink: w, loose: 0.7 });
    };
    ruffle(41, 13, '#F58A1F', 4.5); ruffle(29, 10, '#FFA52E', 3.5); ruffle(17, 8, '#FFBE4A', 3.2); ruffle(7, 5, '#F58A1F', 3);
  } else {
    for (let i = 6; i >= 0; i--) {
      const y = -i * 13 + 26, w = 13 - i * 1.1;
      for (const s of i === 6 ? [0] : [-1, 1]) p.shape(ell(s * w * 0.72, y, w * 0.78, 9.5), s < 0 ? '#8278D8' : '#A79DF0', { ink: 3.2, loose: 0.6 });
    }
  }
}

function leaf(p: Pen, x: number, y: number, deg: number, len: number, pal: Palette) {
  p.place(x, y, 1, deg, () => {
    p.shape(`M0 0C${-len * 0.24} ${-len * 0.3} ${-len * 0.2} ${-len * 0.75} 0 ${-len}C${len * 0.24} ${-len * 0.7} ${len * 0.2} ${-len * 0.28} 0 0Z`, pal.leaf, { ink: 4 });
    p.line(`M0 ${-len * 0.1}C2 ${-len * 0.4} -2 ${-len * 0.6} 0 ${-len * 0.8}`, 2.8, CREAM, 0.5, 0.7);
  });
}

const kindAt = (d: Design, i: number): Kind => (d.flowers === 'mixed' ? KINDS[[0, 1, 4, 3, 2][i % 5]] : (d.flowers as Kind));

/** A jug of flowers. `lean` moves the flowers sideways, `r` is how far they spread and `h` how high they stand above the table. */
export function jug(p: Pen, x: number, y: number, r: number, h: number, count: number, d: Design, pal: Palette, s = 1, lean = 0) {
  const mouth = y - 142 * s;
  const heads: { x: number; y: number; k: Kind; a: number }[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    const low = i % 2;
    heads.push({ x: x + lean + t * r + p.between(-8, 8), y: y - h + t * t * h * 0.24 + (low ? h * 0.22 : 0) + p.between(-10, 10), k: kindAt(d, i), a: t * 26 + p.between(-6, 6) });
  }
  for (const f of heads) {
    p.line(`M${x + (f.x - x) * 0.12} ${mouth + 10}C${x + (f.x - x) * 0.2} ${mouth - 60} ${f.x - (f.x - x) * 0.18} ${f.y + 90} ${f.x} ${f.y + 6}`, 10);
    p.line(`M${x + (f.x - x) * 0.12} ${mouth + 10}C${x + (f.x - x) * 0.2} ${mouth - 60} ${f.x - (f.x - x) * 0.18} ${f.y + 90} ${f.x} ${f.y + 6}`, 4.5, pal.leaf);
  }
  for (const [a, len] of [[-58, 92], [54, 96], [-26, 118], [30, 112], [4, 100]]) leaf(p, x + a * 0.35 * s, mouth + 10, a, len * Math.min(1.25, r / 110) * s, pal);
  for (const f of heads.sort((a, b) => a.y - b.y)) p.place(f.x, f.y, (f.k === 'lavender' ? 1.15 : 1) * p.between(0.92, 1.06) * (s > 1.1 ? 1.22 : 0.88), f.a, () => head(p, f.k, pal));

  p.place(x, y, s, 0, () => {
    shadow(p, 8, 0, 82, 13);
    p.line('M56 -112C104 -120 108 -48 54 -44', 15);
    p.line('M56 -112C104 -120 108 -48 54 -44', 6, pal.accent2);
    const body = 'M-46 -142C-44 -118 -68 -92 -68 -56C-68 -26 -56 -8 -44 0C-16 8 18 8 46 0C58 -10 68 -28 68 -56C68 -92 46 -118 48 -142C20 -134 -18 -134 -46 -142Z';
    p.shape(body, pal.accent2, { ink: false });
    p.inside(body, () => {
      p.paint('M-90 -74C-40 -62 40 -62 90 -74L90 -40C40 -28 -40 -28 -90 -40Z', CREAM);
      for (let k = -58; k < 70; k += 23) p.shape(ell(k, -52, 5.5), pal.accent, { ink: false, loose: 0.6 });
      p.paint('M34 -160C44 -100 48 -40 26 20L90 20L90 -160Z', p.ink, 0.13);
    });
    p.line(body, 5.5);
    p.shape('M-56 -150C-20 -138 22 -138 58 -150C56 -142 54 -136 50 -134C20 -124 -20 -124 -48 -134C-52 -138 -54 -144 -56 -150Z', pal.accent2, { ink: 4.5 });
  });
}

/** Cut stems left on the table, tied with ribbon. */
export function bunch(p: Pen, x: number, y: number, deg: number, d: Design, pal: Palette) {
  p.place(x, y, 0.9, deg, () => {
    const tips: [number, number, number][] = [[-10, -128, -8], [-62, -100, -30], [48, -96, 26]];
    p.shape(ell(0, -80, 80, 60), p.ink, { ink: false, opacity: 0.1, off: [12, 16] });
    for (const [a, b] of tips) for (const [w, c] of [[10, p.ink], [4.5, pal.leaf]] as const) p.line(`M${a} ${b}C${a * 0.4} ${b * 0.4} 0 0 ${-a * 0.45} 78`, w, c);
    leaf(p, -4, -14, -52, 66, pal); leaf(p, 4, -10, 48, 62, pal);
    tips.forEach(([a, b, r], i) => p.place(a, b, 0.95, r, () => head(p, kindAt(d, i + 1), pal)));
    p.shape('M-15 10C-4 14 6 14 16 9L17 27C6 32 -6 32 -16 28Z', pal.accent, { ink: 4 });
    p.shape('M2 20C-24 2 -46 12 -40 26C-34 38 -14 32 2 20Z', pal.accent, { ink: 4 });
    p.shape('M2 20C24 2 48 8 44 24C40 36 18 32 2 20Z', pal.accent, { ink: 4 });
  });
}

/** Tall candles in dishes, for a card with no cake. */
export function taper(p: Pen, x: number, y: number, h: number, pal: Palette, i: number) {
  shadow(p, x + 6, y, 62, 11);
  p.line(`M${x + 40} ${y - 16}C${x + 82} ${y - 34} ${x + 84} ${y + 6} ${x + 44} ${y - 4}`, 6);
  p.shape(`M${x - 56} ${y - 24}C${x - 48} ${y + 4} ${x - 20} ${y + 6} ${x} ${y + 6}C${x + 22} ${y + 6} ${x + 48} ${y + 2} ${x + 56} ${y - 24}C${x + 20} ${y - 12} ${x - 20} ${y - 12} ${x - 56} ${y - 24}Z`, pal.accent2, { ink: 5 });
  p.shape(`M${x - 21} ${y - 40}L${x - 21} ${y - 16}C${x - 8} ${y - 10} ${x + 8} ${y - 10} ${x + 21} ${y - 16}L${x + 21} ${y - 40}Z`, pal.accent2, { ink: 4.5 });
  p.place(x, y - 34, 1, p.between(-1.5, 1.5), () => {
    const w = 15;
    glow(p, 2, -h - 16, 66);
    p.shape(`M${-w} 0C${-w - 1} ${-h * 0.4} ${-w + 1} ${-h * 0.8} ${-w} ${-h}C${-6} ${-h - 7} ${8} ${-h - 6} ${w} ${-h + 4}C${w + 1} ${-h * 0.6} ${w} ${-h * 0.3} ${w} 0C5 5 -5 5 ${-w} 0Z`, [CREAM, pal.soft, '#FFE08A'][i % 3], { ink: 5 });
    p.shape(`M${-w - 2} ${-h}C-6 ${-h - 8} 8 ${-h - 7} ${w + 1} ${-h + 3}C${w + 4} ${-h + 34} ${w - 8} ${-h + 34} ${w - 10} ${-h + 20}C${-2} ${-h + 10} -2 ${-h + 52} -9 ${-h + 50}C${-w - 4} ${-h + 48} ${-w - 3} ${-h + 20} ${-w - 2} ${-h}Z`, CREAM, { ink: 4 });
    p.line(`M1 ${-h - 4}C3 ${-h - 10} 1 ${-h - 14} 2 ${-h - 20}`, 4.5, undefined, 0.2);
    p.place(2, -h - 16, 1, p.between(-6, 6), () => flame(p, 66));
  });
}

/* ---------- scenery ---------- */

export function bunting(p: Pen, pal: Palette) {
  const flags = [pal.accent, CREAM, pal.accent2, '#FFC864', pal.hills[1]];
  const strings: [number, number, number, number][] = [[20, 74, 905, 100], [905, 100, 1784, 66]];
  let c = 0;
  for (const [x0, y0, x1, y1] of strings) {
    const at = (t: number) => { const u = 1 - t, cx = (x0 + x1) / 2, cy = Math.max(y0, y1) + 92; return [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]; };
    p.line(`M${x0} ${y0}Q${(x0 + x1) / 2} ${Math.max(y0, y1) + 92} ${x1} ${y1}`, 5);
    for (let i = 0; i < 9; i++) {
      const t = 0.075 + i * 0.106, [x, y] = at(t), [xx, yy] = at(t + 0.01);
      const col = flags[c++ % flags.length], k = c;
      p.place(x, y, 1, (Math.atan2(yy - y, xx - x) * 180) / Math.PI + p.between(-4, 4), () => {
        const path = `M-32 0C-10 4 12 4 33 0C24 26 12 50 ${p.between(-3, 4)} 74C-12 50 -24 26 -32 0Z`;
        p.shape(path, col, { ink: false, loose: 1 });
        p.inside(path, () => {
          const on = col === CREAM ? pal.accent : CREAM;
          if (k % 3 === 0) for (const [a, b] of [[-12, 14], [11, 14], [0, 34], [-1, 54]]) p.shape(ell(a, b, 4.6), on, { ink: false, loose: 0.3 });
          else if (k % 3 === 1) p.line('M-30 16L30 16M-24 32L24 32', 5, on, 0.6, 0.9);
        });
        p.line(path, 4.5);
      });
    }
  }
  p.shape(ell(905, 98, 9), pal.accent, { ink: 4 });
}

function house(p: Pen, x: number, y: number, w: number, h: number, wall: string, roof: string, kind: 0 | 1 | 2) {
  p.place(x, y, 1, p.between(-1.5, 1.5), () => {
    const a = w / 2;
    if (kind !== 1) p.shape(`M${a * 0.35} ${-h - 34}L${a * 0.37} ${-h - 62}L${a * 0.72} ${-h - 62}L${a * 0.7} ${-h - 10}Z`, roof, { ink: 3.6, loose: 0.6 });
    p.shape(`M${-a} 4L${-a} ${-h}L${a} ${-h}L${a} 4Z`, wall, { ink: 4 });
    p.shape(`M${-a - 11} ${-h + 3}L${kind === 1 ? -a * 0.55 : -3} ${-h - 46}L${kind === 1 ? a * 0.55 : 4} ${-h - 47}L${a + 11} ${-h + 1}Z`, roof, { ink: 4 });
    const win = (cx: number, cy: number) => {
      p.shape(`M${cx - 8} ${cy - 10}L${cx + 8} ${cy - 10}L${cx + 8} ${cy + 9}L${cx - 8} ${cy + 9}Z`, '#FFD77A', { ink: 3, loose: 0.5 });
      p.line(`M${cx} ${cy - 10}L${cx} ${cy + 9}`, 2.4, undefined, 0.2);
    };
    win(-a * 0.5, -h * 0.62); win(a * 0.5, -h * 0.62);
    p.shape(`M-8 4L-8 ${-h * 0.34}C-4 ${-h * 0.48} 4 ${-h * 0.48} 8 ${-h * 0.34}L8 4Z`, roof, { ink: 3.2, loose: 0.4 });
    if (kind === 1) {
      p.shape('M-19 -9L19 -10L19 11L-19 11Z'.replace(/(-?\d+) (-?\d+)/g, (_, i, j) => `${i} ${Number(j) - h - 20}`), CREAM, { ink: 3, loose: 0.4 });
      p.line(`M-18 ${-h - 28}L0 ${-h - 17}L18 ${-h - 29}`, 2.6, undefined, 0.2);
    }
  });
}

function tree(p: Pen, x: number, y: number, h: number, c: string) {
  p.line(`M${x} ${y + 4}L${x + 1} ${y - h * 0.5}`, 5);
  p.shape(`M${x - h * 0.24} ${y - h * 0.4}C${x - h * 0.36} ${y - h * 0.8} ${x - h * 0.1} ${y - h * 1.04} ${x} ${y - h}C${x + h * 0.2} ${y - h * 1.02} ${x + h * 0.34} ${y - h * 0.7} ${x + h * 0.24} ${y - h * 0.4}C${x + h * 0.1} ${y - h * 0.26} ${x - h * 0.12} ${y - h * 0.26} ${x - h * 0.24} ${y - h * 0.4}Z`, c, { ink: 4 });
  p.line(`M${x - 2} ${y - h * 0.4}L${x - h * 0.1} ${y - h * 0.58}M${x + 1} ${y - h * 0.5}L${x + h * 0.1} ${y - h * 0.68}`, 2.6, undefined, 0.4);
}

export const TABLE = 900;

export function backdrop(p: Pen, d: Design, pal: Palette) {
  const wave = (y: number, a: number) => `M-20 ${y}C300 ${y - a} 520 ${y + a} 900 ${y + a * 0.2}C1240 ${y - a * 0.8} 1500 ${y + a * 0.7} 1830 ${y - a * 0.3}L1830 1220L-20 1220Z`;
  p.paint('M-20 -20L1830 -20L1830 1220L-20 1220Z', pal.sky[0]);
  [235, 440, 620, 755].forEach((y, i) => {
    const a = [26, -30, 24, -18][i];
    p.paint(wave(y, a), pal.sky[i + 1], undefined, 5);
    // Dry-brush strokes that drag one colour into the next.
    for (let k = 0; k < 9; k++) {
      const x = p.between(0, 1650), yy = y + p.between(-34, -6), len = p.between(110, 330);
      p.line(`M${x} ${yy}C${x + len * 0.3} ${yy - 5} ${x + len * 0.7} ${yy + 5} ${x + len} ${yy}`, p.between(5, 11), pal.sky[i + 1], 1.5, 0.8);
    }
  });
  p.paint(ell(1300, 560, 372, 360), pal.sun, 0.5, 6);
  p.paint(ell(1300, 566, 312, 304), pal.sun, 0.95, 5);

  if (d.palette === 'dusk' || d.palette === 'berry') {
    for (const [x, y, r] of [[1000, 250, 15], [1690, 300, 17], [1590, 215, 10], [1060, 390, 9], [1722, 470, 11], [968, 520, 8], [1180, 195, 8]])
      p.place(x, y, r / 10, p.between(-15, 15), () => p.shape('M0 -13C2 -4 4 -2 12 0C4 2 2 4 0 13C-2 4 -4 2 -12 0C-4 -2 -2 -4 0 -13Z', '#FFFBEA', { ink: false, loose: 0.5 }));
  } else {
    for (const [x, y, s] of [[1046, 296, 0.8], [1655, 262, 1], [1690, 480, 0.6]])
      p.place(x, y, s, 0, () => {
        const c = 'M-78 20C-104 14 -98 -16 -66 -14C-60 -46 -14 -50 -2 -24C16 -44 54 -32 52 -8C84 -12 94 16 68 21C20 26 -36 25 -78 20Z';
        p.shape(c, '#FFFDF3', { ink: false }); p.line('M-66 -14C-60 -46 -14 -50 -2 -24C16 -44 54 -32 52 -8M-30 6C-18 -2 -8 0 0 8', 3.6, undefined, 1, 0.6);
      });
    p.line('M1090 200C1098 190 1106 190 1112 200C1118 189 1128 189 1136 198M1150 238C1156 230 1162 230 1167 238C1172 230 1180 230 1186 237', 4);
  }

  p.shape('M-20 838C160 762 330 800 520 832C760 868 930 800 1180 818C1420 836 1600 782 1830 812L1830 960L-20 960Z', pal.hills[0], { ink: 4.5 });
  p.line('M60 838C120 816 170 812 230 822M1610 832C1660 822 1700 822 1740 828', 3.4, undefined, 1, 0.5);
  tree(p, 92, 836, 78, pal.leaf); tree(p, 140, 826, 56, pal.leaf);
  house(p, 236, 846, 74, 54, CREAM, pal.accent, 0);
  p.shape('M-20 880C200 838 420 852 640 870C900 890 1200 850 1830 868L1830 980L-20 980Z', pal.hills[1], { ink: 4.5 });
  house(p, 410, 882, 112, 60, '#FFE6C2', '#8F1D45', 1);
  house(p, 540, 884, 66, 50, CREAM, pal.accent2, 2);
  tree(p, 318, 880, 66, pal.leaf); tree(p, 618, 884, 72, pal.leaf); tree(p, 1748, 878, 84, pal.leaf);

  // Table
  const t = TABLE;
  const cloth = `M-20 ${t + 8}C400 ${t - 6} 900 ${t + 10} 1830 ${t - 4}L1830 1220L-20 1220Z`;
  p.shape(cloth, pal.cloth, { ink: false, off: [0, 0] });
  p.inside(cloth, () => {
    for (let x = -190; x < 1900; x += 190) p.paint(`M${900 + (x - 900) * 0.8} ${t - 20}L${900 + (x + 84 - 900) * 0.8} ${t - 20}L${x + 95} 1230L${x} 1230Z`, pal.stripe, 0.5);
    for (const [y, h] of [[t + 34, 20], [t + 104, 34], [t + 206, 50]]) p.paint(`M-20 ${y}C500 ${y - 6} 1200 ${y + 8} 1830 ${y}L1830 ${y + h}C1200 ${y + h + 7} 500 ${y + h - 6} -20 ${y + h}Z`, pal.stripe, 0.36);
  });
  p.line(`M-20 ${t + 8}C400 ${t - 6} 900 ${t + 10} 1830 ${t - 4}`, 6);
}

/** Tiny flecks and fibres over everything, so flat colour reads as printed paper. */
export function grain(p: Pen): string {
  const bits = (n: number, a: number, b: number) => {
    let d = '';
    for (let i = 0; i < n; i++) {
      const x = Math.round(p.rand() * 1800), y = Math.round(p.rand() * 1200), r = p.between(a, b);
      d += `M${x} ${y}l${r.toFixed(1)} ${(r * p.between(-0.4, 0.5)).toFixed(1)}l${(-r * 0.4).toFixed(1)} ${(r * 0.8).toFixed(1)}z`;
    }
    return d;
  };
  let fibres = '';
  for (let i = 0; i < 90; i++) {
    const l = p.between(10, 34);
    fibres += `M${Math.round(p.rand() * 1800)} ${Math.round(p.rand() * 1200)}q${(l / 2).toFixed(1)} ${p.between(-7, 7).toFixed(1)} ${l.toFixed(1)} ${p.between(-6, 6).toFixed(1)}`;
  }
  return `<path d="${bits(1100, 1.8, 4.4)}" fill="${p.ink}" opacity=".13"/><path d="${bits(1200, 2, 5.4)}" fill="#fff" opacity=".42"/><path d="${fibres}" fill="none" stroke="#fff" stroke-width="1.5" opacity=".32"/>`;
}
