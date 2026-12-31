import { createHash } from 'node:crypto';
import * as art from './art.ts';
import { Pen, seeded } from './ink.ts';
import { designSchema, type Design, type DesignInput } from './options.ts';
import { INK, PAPER, palettes } from './palettes.ts';
import { fitText, TALL, type Box, type TextBlock, type TextStyle } from './text.ts';

/** 6 x 4 inches at 300 dots per inch. */
export const WIDTH = 1800;
export const HEIGHT = 1200;
/** Nothing that matters sits closer than a quarter inch to the edge. */
export const SAFE = 75;
/** Clear space between the message and the signature. */
export const SIGN_GAP = 24;

const letterings: Record<Design['lettering'], { head: TextStyle; note: TextStyle; max: number; note_max: number; bounce: number }> = {
  storybook: { head: { font: 'fraunces', also: ['kalamBold'], leading: 1.02 }, note: { font: 'shantell', leading: 1.28 }, max: 140, note_max: 45, bounce: 0.35 },
  handwritten: { head: { font: 'caveat', also: ['kalamBold'], leading: 0.88 }, note: { font: 'caveatNote', leading: 1.06 }, max: 184, note_max: 60, bounce: 0.6 },
  brush: { head: { font: 'brush', also: ['kalamBold'], leading: 0.94 }, note: { font: 'patrick', leading: 1.2 }, max: 166, note_max: 50, bounce: 0.8 },
  poster: { head: { font: 'londrina', also: ['brush', 'kalamBold'], leading: 1, tracking: 0.012 }, note: { font: 'patrick', leading: 1.2 }, max: 162, note_max: 50, bounce: 0.75 },
};

export interface Rendered {
  svg: string;
  /** Letters no bundled font can draw. They are left out, so the person should be told. */
  missingCharacters: string[];
  /** True when text had to be cut with an ellipsis to fit. */
  trimmed: boolean;
  /** Where things landed, for checking the layout. */
  text: { headline?: TextBlock; message?: TextBlock; from?: TextBlock; area: Box };
  /** How far the jug and its flowers reach, when there are any. */
  bouquet?: { x0: number; y0: number; x1: number; y1: number };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function describe(d: Design): string {
  const bits = [
    d.centrepiece === 'none' ? '' : `a ${d.flavour} ${d.centrepiece}`,
    d.candles ? `${d.candles} ${d.candles === 1 ? 'candle' : 'candles'}` : '',
    d.flowers === 'none' ? '' : d.flowers === 'mixed' ? 'mixed flowers' : d.flowers,
    d.wick ? 'Wick the candle' : '',
  ].filter(Boolean);
  return `Hand-drawn birthday postcard${bits.length ? ` with ${bits.join(', ')}` : ''}.`;
}

export function renderCard(input: DesignInput): Rendered {
  const d = designSchema.parse(input);
  const key = JSON.stringify(Object.entries(d).sort(([a], [b]) => (a < b ? -1 : 1)));
  const uid = 'w' + createHash('sha256').update(key).digest('hex').slice(0, 8);
  const pal = palettes[d.palette];
  // The picture's wobble depends on the picture only, so typing a message never makes the cake jump.
  const p = new Pen(seeded([d.palette, d.centrepiece, d.flavour, d.candles, d.flowers, d.wick, d.bunting].join('|')), INK, uid);

  art.backdrop(p, d, pal);
  if (d.bunting) art.bunting(p, pal);

  const flowers = d.flowers !== 'none';
  let bouquet: Rendered['bouquet'];
  const jug = (x: number, y: number, r: number, h: number, count: number, s: number, lean: number) => { bouquet = p.measure(() => art.jug(p, x, y, r, h, count, d, pal, s, lean)); };
  if (d.centrepiece === 'cake') {
    if (flowers) jug(1612, 960, 82, 420, 5, 1, -32);
    p.place(flowers ? 1242 : 1330, 1010, flowers ? 0.92 : 1, 0, () => art.cake(p, d, pal));
  } else if (d.centrepiece === 'cupcake') {
    if (flowers) jug(1612, 968, 74, 446, 5, 1.05, -16);
    p.place(flowers ? 1232 : 1330, 1030, 1.08, 0, () => art.cupcake(p, d, pal));
  } else if (flowers) {
    const x = d.candles > 2 ? 1330 : 1340;
    jug(x, 1010, 268, 640, 9, 1.5, 0);
    const spots = [[1574, 1040, 250], [1096, 1052, 190], [1658, 996, 330], [1480, 1066, 130], [1210, 1074, 110]];
    for (const i of [2, 0, 1, 3, 4]) if (i < d.candles) art.taper(p, spots[i][0], spots[i][1], spots[i][2], pal, i);
  } else {
    const spots = [[1640, 990, 400], [1080, 990, 330], [1545, 960, 500], [1165, 958, 450], [1658, 1050, 210]];
    for (const i of [2, 3, 0, 1]) if (i < d.candles) art.taper(p, spots[i][0], spots[i][1], spots[i][2], pal, i);
    p.place(1340, 1040, 1.08, -1.5, () => art.parcel(p, pal));
    if (d.candles > 4) art.taper(p, spots[4][0], spots[4][1], spots[4][2], pal, 4);
  }

  const post = { x: 292, y: 1022, deg: -6, scale: 0.9 };
  art.envelope(p, post.x, post.y, post.deg, pal, post.scale, !d.toName);
  if (flowers) art.bunch(p, 610, 1030, 76, d, pal);
  if (d.wick) art.wick(p, 868, 1062, 1.18, pal);

  // Lettering
  const L = letterings[d.lettering];
  const top = (d.bunting ? 208 : 118) + (d.bunting && TALL.test(d.headline) ? 22 : 0);
  // Stops above the rooftops, and above Wick's flame when Wick is there.
  const area: Box = { x: 112, y: top, w: 830, h: (d.wick ? 704 : 730) - top };
  const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
  const comma = /\p{Script=Arabic}/u.test(d.headline) ? '،' : cjk.test(d.headline) ? '、' : ',';
  // The name gets a line of its own, so "Happy / birthday, Mira" never happens.
  const headText = [d.headline, d.toName].filter(Boolean).join(d.toName && !/\p{P}$/u.test(d.headline) ? `${comma}\n` : '\n');
  const tail = headText && d.toName && !/\p{P}$/u.test(headText) ? (cjk.test(d.toName) ? '！' : '!') : '';
  const text: Rendered['text'] = { area };
  const letters: string[] = [];
  const bottom = area.y + area.h;
  const fromRoom = d.fromName ? 64 : 0;
  const note = (from: number) => fitText(d.message, { x: area.x + 4, y: from, w: area.w - 30, h: bottom - from - fromRoom }, L.note, { max: L.note_max * (headText ? 1 : 1.5), min: 29, bounce: 0.25, rand: seeded(key + 'note') });
  let y = area.y;
  if (headText) {
    const draw = (share: number) => {
      let leading = L.head.leading;
      for (let turn = 0; ; turn++) {
        const t = fitText(headText + tail, { ...area, h: area.h * share }, { ...L.head, leading }, { max: d.message ? L.max : L.max * 1.18, min: 36, bounce: L.bounce, rand: seeded(key), maxLines: 4 });
        // Open the lines up until no tail touches the letters below it.
        if (!t.crowding || turn === 8) return t;
        leading = t.leading + t.crowding / t.size + 0.005;
      }
    };
    let b = draw(d.message ? 0.54 : 0.78);
    // A long message earns its room from the greeting, a little at a time.
    for (const share of [0.46, 0.38, 0.31, 0.27]) {
      if (!d.message || !note(b.lines.at(-1)!.baseline + b.size * 0.3 + 40).trimmed) break;
      b = draw(share);
    }
    text.headline = b;
    letters.push(`<path d="${b.d}" fill="${pal.echo}" stroke="${pal.echo}" stroke-width="7" stroke-linejoin="round" transform="translate(6 7)"/><path d="${b.d}" fill="${INK}"/>`);
    y = b.lines.at(-1)!.baseline + b.size * 0.3;
    const last = b.lines.at(-1)!, w = Math.min(last.width, 520);
    const at = last.x + (last.x > area.x + 5 ? last.width - w : 0);
    const q = new Pen(seeded(key + 'line'), INK, uid + 'l');
    q.line(`M${at + 4} ${y + 6}C${at + w * 0.3} ${y - 5} ${at + w * 0.7} ${y - 3} ${at + w - 8} ${y + 4}C${at + w * 0.8} ${y + 4} ${at + w * 0.5} ${y + 7} ${at + w * 0.34} ${y + 14}`, 7, pal.accent);
    letters.push(...q.out);
    y += 40;
  }
  if (d.message) {
    const b = note(y);
    text.message = b;
    letters.push(`<path d="${b.d}" fill="${INK}"/>`);
    y = b.lines.at(-1)!.baseline + b.size * 0.42;
  }
  if (d.fromName) {
    const max = Math.min(L.note_max * 1.3, text.message ? text.message.size * 1.45 : Infinity);
    const above = text.message?.bounds.y1 ?? -Infinity;
    const sign = (at: number, size: number) => fitText(d.fromName, { x: area.x + 90, y: at, w: area.w - (d.wick ? 268 : 130), h: 66 }, { ...L.head, leading: 1 }, { max: size, min: 30, align: 'right', maxLines: 1, bounce: 0.3, rand: seeded(key + 'sign') });
    // Measured from ink to ink: a clear breath below the message, but never down among the rooftops.
    // When the message is long the signature gets smaller instead of closer.
    let b: TextBlock;
    for (let size = max; ; size = Math.max(30, size * 0.93)) {
      b = sign(y + 18, size);
      const down = Math.max(0, above + SIGN_GAP - b.bounds.y0);
      const shift = Math.min(down, bottom + 12 - b.bounds.y1);
      if (Number.isFinite(shift) && shift) b = sign(y + 18 + shift, size);
      if (!(b.bounds.y0 - above < SIGN_GAP - 1) || size <= 30) break;
    }
    text.from = b;
    const q = new Pen(seeded(key + 'from'), INK, uid + 'f');
    const l = b.lines[0];
    q.line(`M${l.x - 62} ${l.baseline - b.size * 0.26}C${l.x - 46} ${l.baseline - b.size * 0.36} ${l.x - 34} ${l.baseline - b.size * 0.2} ${l.x - 18} ${l.baseline - b.size * 0.3}`, 5);
    letters.push(...q.out, `<path d="${b.d}" fill="${INK}"/>`);
  }

  if (d.toName) {
    const b = fitText(d.toName, { x: -112, y: -34, w: 158, h: 70 }, { font: 'caveat', leading: 0.9 }, { max: 50, min: 15, align: 'left', valign: 'middle', maxLines: 2 });
    letters.push(`<path transform="translate(${post.x} ${post.y}) rotate(${post.deg}) scale(${post.scale})" d="${b.d}" fill="${INK}"/>`);
  }

  // The painting stops short of the paper's edge, unevenly, the way gouache does.
  const e = new Pen(seeded('edge' + d.palette), INK, uid + 'e');
  e.slip = [0, 0];
  e.shape('M44 46C500 38 1300 50 1756 42C1764 400 1752 800 1758 1156C1300 1164 600 1150 43 1158C38 800 50 400 44 46Z', '#000', { ink: false, loose: 3.4 });
  const edge = e.out[0].match(/ d="([^"]+)"/)![1];

  const said = [(headText + tail).replace('\n', ' '), d.message, d.fromName].filter(Boolean).join(' ');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="6in" height="4in" role="img" aria-labelledby="${uid}t ${uid}d">` +
    `<title id="${uid}t">${esc(describe(d))}</title><desc id="${uid}d">${esc(said)}</desc>` +
    `<defs><clipPath id="${uid}edge"><path d="${edge}"/></clipPath>${p.defs.join('')}</defs>` +
    `<rect x="-60" y="-60" width="${WIDTH + 120}" height="${HEIGHT + 120}" fill="${PAPER}"/>` +
    `<g clip-path="url(#${uid}edge)">${p.out.join('')}${letters.join('')}</g>${art.grain(p)}</svg>`;
  const blocks = [text.headline, text.message, text.from].filter((b) => !!b);
  return { svg, text, bouquet, trimmed: blocks.some((b) => b.trimmed), missingCharacters: [...new Set(blocks.flatMap((b) => b.missing))] };
}
