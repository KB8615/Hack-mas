/** Paper, flags, stamps, supplies and small props. */
import { candle, cake, cupcake, flavours, parcel } from '../../Backend/src/postcard/art.ts';
import { designSchema, type Design } from '../../Backend/src/postcard/options.ts';
import type { Palette } from '../../Backend/src/postcard/palettes.ts';
import { C, ell, palettes, sheet, type SitePen } from './pen.mts';
import { flame, wick } from './wick.mts';
import { house, parcelBox, words } from './scenes.mts';

const D = palettes.dusk;
type Kind = 'daisies' | 'poppies' | 'tulips' | 'marigolds' | 'lavender';

export function bloom(p: SitePen, kind: Kind, pal: Palette = D) {
  if (kind === 'daisies') {
    for (let i = 0; i < 11; i++) p.place(0, 0, 1, 9 + (360 / 11) * i, () => p.shape(`M-4 -11C-15 -24 -13 -46 ${p.between(-3, 3)} -48C13 -46 14 -24 4 -11Z`, '#FFFDF4', { ink: 3.6, loose: 0.7 }));
    p.shape(ell(0, 0, 15, 14), '#FFC23D', { ink: 4 });
  } else if (kind === 'poppies') {
    p.shape('M-4 4C-34 -12 -42 -46 -14 -52C8 -56 36 -52 38 -34C38 -14 18 0 -4 4Z', '#E0402F', { ink: 4.5 });
    p.shape('M0 2C-26 -18 -54 -22 -54 4C-54 32 -24 44 2 34C10 22 8 10 0 2Z', '#F2583E', { ink: 4.5 });
    p.shape('M0 2C18 -20 50 -26 54 -2C56 26 28 46 0 36C-8 24 -8 12 0 2Z', '#F2583E', { ink: 4.5 });
    p.shape(ell(0, 2, 11, 10), C.ink, { ink: false, off: [0, 0] });
    for (let i = 0; i < 9; i++) p.shape(ell(Math.cos(i * 0.7) * 18, 2 + Math.sin(i * 0.7) * 16, 2.8), C.ink, { ink: false, off: [0, 0], loose: 0.2 });
  } else if (kind === 'tulips') {
    const c = pal.accent;
    p.shape('M-28 -30C-22 -44 -14 -56 -12 -62C-4 -52 6 -52 13 -63C18 -52 26 -42 30 -30C22 0 -20 0 -28 -30Z', c, { ink: 4.5 });
    p.shape('M-31 -58C-42 -30 -38 6 0 10C-14 -8 -14 -34 -31 -58Z', c, { ink: 4.5 });
    p.shape('M33 -58C42 -30 40 6 0 10C16 -8 14 -34 33 -58Z', c, { ink: 4.5 });
  } else if (kind === 'marigolds') {
    for (const [r, n, c, w] of [[41, 13, '#F58A1F', 4.5], [29, 10, '#FFA52E', 3.5], [17, 8, '#FFBE4A', 3.2], [7, 5, '#F58A1F', 3]] as const) {
      let d = '';
      for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, b = ((i - 0.5) / n) * Math.PI * 2, R = r * p.between(1.18, 1.36); d += i ? `Q${Math.cos(b) * R} ${Math.sin(b) * R} ${Math.cos(a) * r} ${Math.sin(a) * r}` : `M${r} 0`; }
      p.shape(d + 'Z', c, { ink: w, loose: 0.7 });
    }
  } else for (let i = 6; i >= 0; i--) for (const s of i === 6 ? [0] : [-1, 1]) p.shape(ell(s * (13 - i * 1.1) * 0.72, -i * 13 + 26, (13 - i * 1.1) * 0.78, 9.5), s < 0 ? '#8278D8' : '#A79DF0', { ink: 3.2, loose: 0.6 });
}
function sprig(p: SitePen, kind: Kind, x: number, y: number, s: number, deg: number) {
  p.place(x, y, s, deg, () => {
    p.line('M0 4C4 40 -4 70 0 104', 10); p.line('M0 4C4 40 -4 70 0 104', 4.5, C.pine);
    p.shape('M0 92C-30 84 -40 58 -38 40C-16 50 -2 66 0 92Z', C.pine, { ink: 4 });
    if (kind === 'lavender') p.place(0, -6, 1.15, 0, () => bloom(p, kind)); else bloom(p, kind);
  });
}
const design = (d: Partial<Design>) => designSchema.parse(d);

/* ---------- paper ---------- */

function frame(name: string, fill: string, o: { ink?: number; shadow?: boolean; size?: number; r?: number; inkColor?: string } = {}) {
  const S = o.size ?? 240, a = 14, b = S - 18, r = o.r ?? 3, w = o.ink ?? 5;
  const d = `M${a} ${a + r}Q${a} ${a} ${a + r} ${a}L${b - r} ${a}Q${b} ${a} ${b} ${a + r}L${b} ${b - r}Q${b} ${b} ${b - r} ${b}L${a + r} ${b}Q${a} ${b} ${a} ${b - r}Z`;
  sheet(name, [0, 0, S, S], (p) => {
    if (o.shadow !== false) p.shape(d, C.ink, { ink: false, opacity: 0.16, off: [9, 10], loose: 1.4 });
    p.shape(d, fill, { ink: w || false, off: [2.5, 2], loose: 1.2, inkColor: o.inkColor });
  }, { stretch: true });
}

/* ---------- people's stamps ---------- */

const MOTIFS: ((p: SitePen, pal: Palette) => void)[] = [
  (p) => sprig(p, 'daisies', 0, -14, 0.78, -6), (p) => sprig(p, 'poppies', 0, -14, 0.76, 5), (p) => sprig(p, 'tulips', 0, 0, 0.84, -4), (p) => sprig(p, 'marigolds', 0, -14, 0.76, 6), (p) => sprig(p, 'lavender', 2, 0, 0.9, 7),
  (p) => p.place(0, 30, 1.75, -4, () => flavours.blueberry.topping(p)), (p) => p.place(0, 48, 1.7, 6, () => flavours.strawberry.topping(p)), (p) => p.place(-10, 48, 1.55, 0, () => flavours.chocolate.topping(p)),
  (p) => house(p, -2, 46, 62, 48, C.cream, C.coral),
  (p) => { p.place(0, 46, 0.9, 2, () => { p.shape('M-15 0L-15 -56L15 -58L15 0Z', C.cream, { ink: 5 }); p.shape('M-15 -54C-8 -62 10 -62 15 -56C16 -40 8 -36 6 -44C2 -48 0 -30 -6 -34C-10 -40 -16 -38 -15 -54Z', C.wax, { ink: 4 }); p.line('M0 -60L1 -68', 4); p.place(0, -66, 1, 0, () => flame(p, 40)); }); },
  (p) => { p.shape('M-40 -6L42 -8L44 44L-38 45Z', C.cream, { ink: 5 }); p.line('M-39 -4L3 24L42 -7', 4.5); p.shape('M3 34C-10 22 -7 12 2 17C10 11 16 23 3 34Z', C.coral, { ink: 3.4, loose: 0.3 }); p.place(2, -24, 0.4, 0, () => bloom(p, 'daisies')); },
  (p) => { // an owl
    p.shape('M-38 6C-42 -30 -36 -48 -34 -58C-26 -50 -18 -46 0 -46C18 -46 26 -50 34 -58C38 -44 42 -28 38 6C34 40 16 50 0 50C-16 50 -34 40 -38 6Z', '#B98AB8', { ink: 5 });
    p.shape(ell(-15, -18, 15, 15), C.cream, { ink: 4 }); p.shape(ell(16, -18, 15, 15), C.cream, { ink: 4 });
    p.shape(ell(-13, -17, 5.5), C.ink, { ink: false, off: [0, 0] }); p.shape(ell(14, -17, 5.5), C.ink, { ink: false, off: [0, 0] });
    p.shape('M-6 -6L7 -6L1 6Z', C.fire, { ink: 3.4, loose: 0.3 }); p.line('M-16 18C-12 24 -6 24 -2 18M4 18C8 24 14 24 18 18M-6 32C-2 38 4 38 8 32', 3.6, undefined, 0.4);
  },
];
function stampPaper(p: SitePen) {
  let d = 'M-64 -78';
  for (let i = 0; i < 8; i++) d += `Q${-64 + i * 16 + 8} -66 ${-64 + (i + 1) * 16} -78`;
  for (let i = 0; i < 10; i++) d += `Q52 ${-78 + i * 15.6 + 7.8} 64 ${-78 + (i + 1) * 15.6}`;
  for (let i = 0; i < 8; i++) d += `Q${64 - i * 16 - 8} 66 ${64 - (i + 1) * 16} 78`;
  for (let i = 0; i < 10; i++) d += `Q-52 ${78 - i * 15.6 - 7.8} -64 ${78 - (i + 1) * 15.6}`;
  p.shape(d + 'Z', C.ink, { ink: false, opacity: 0.16, off: [6, 7], loose: 0.4 });
  p.shape(d + 'Z', C.paper, { ink: 4, loose: 0.6, off: [1.5, 1.5] });
}

/* ---------- everything ---------- */

export function drawThings() {
  frame('paper', C.paper); frame('paper-mist', '#F3F0FF'); frame('paper-peach', '#FFE9D6'); frame('paper-butter', '#FFF0C2');
  frame('btn', C.coral, { size: 120, r: 9, ink: 5 }); frame('btn-quiet', C.paper, { size: 120, r: 9, ink: 4.5 }); frame('btn-green', '#A9D8BF', { size: 120, r: 9, ink: 5 });
  frame('field', '#FFFDF8', { size: 120, shadow: false, ink: 3.6, r: 5 }); frame('field-on', '#FFFDF8', { size: 120, shadow: false, ink: 5.6, r: 5, inkColor: C.deep });
  frame('photo', '#FFFFFF', { ink: 4 });

  // Loose flecks and fibres, laid over the page so flat colour reads as paper.
  sheet('grain', [0, 0, 700, 700], (p) => {
    const bits = (n: number, a: number, b: number) => { let d = ''; for (let i = 0; i < n; i++) { const r = p.between(a, b); d += `M${Math.round(p.between(8, 690))} ${Math.round(p.between(8, 690))}l${r.toFixed(1)} ${(r * p.between(-0.4, 0.5)).toFixed(1)}l${(-r * 0.4).toFixed(1)} ${(r * 0.8).toFixed(1)}z`; } return d; };
    p.out.push(`<path d="${bits(210, 1, 2.4)}" fill="${C.ink}" opacity=".12"/><path d="${bits(230, 1.2, 3)}" fill="#fff" opacity=".45"/>`);
  });
  sheet('underline', [0, 0, 400, 30], (p) => p.line('M6 14C120 4 280 5 392 13C320 13 200 16 136 24', 7, C.coral), { stretch: true });
  sheet('rule', [0, 0, 600, 12], (p) => p.line('M4 6C150 3 400 9 596 5', 3.2), { stretch: true });
  sheet('chevron', [0, 0, 30, 20], (p) => p.line('M4 5C8 10 12 13 15 16C18 12 22 8 26 4', 4));
  sheet('rope', [0, 0, 1200, 90], (p) => p.line('M-10 8C300 96 900 96 1210 8', 5), { stretch: true });
  sheet('rope-down', [0, 0, 20, 1200], (p) => p.line('M10 -10C5 300 15 800 10 1210', 5), { stretch: true });

  // Month flags
  const cloth: [string, string][] = [[C.coral, C.cream], [C.cream, C.coral], [C.dusk, C.cream], [C.gold, C.cream], ['#9CC7B2', C.cream], ['#F7A9B5', C.cream]];
  cloth.forEach(([c, on], i) => sheet(`flag-${i}`, [0, 0, 180, 190], (p) => {
    const d = 'M12 12C60 18 120 18 168 11C150 70 116 130 91 176C66 130 30 72 12 12Z';
    p.shape(d, C.ink, { ink: false, opacity: 0.16, off: [8, 9] });
    p.shape(d, c, { ink: false, loose: 1.2 });
    p.inside(d, () => {
      if (i % 3 === 0) p.line('M20 96L160 94M20 120L160 118', 9, on, 0.8, 0.9);
      else if (i % 3 === 1) for (const [x, y] of [[62, 90], [90, 86], [118, 90], [76, 112], [104, 112], [90, 136]]) p.dot(x, y, 6, on);
      else p.line('M50 90L62 100L74 90L86 100L98 90L110 100L122 90L134 100M70 118L80 126L90 118L100 126L112 118', 6, on, 0.5, 0.95);
    });
    p.line(d, 5);
  }));
  sheet('tag', [0, 0, 240, 90], (p) => {
    const d = 'M36 12L228 11L230 76L36 78L12 45Z';
    p.shape(d, C.ink, { ink: false, opacity: 0.14, off: [6, 7] }); p.shape(d, C.paper, { ink: 4 }); p.dot(36, 45, 6, C.coral, { ink: 3, loose: 0.3 });
  }, { stretch: true });

  // Stamps for people
  const papers = ['#C9C4FF', '#FFD9C2', '#CFE6CF', '#FFE9A8', '#F8C6D4', '#BEE4E3'];
  MOTIFS.forEach((m, i) => { for (const v of [0, 1]) sheet(`stamps/${i * 2 + v}`, [-74, -88, 150, 178], (p) => {
    stampPaper(p);
    const pane = 'M-47 -60L47 -61L48 60L-47 60Z';
    p.paint(pane, papers[(i + v * 3) % 6], undefined, 1);
    p.inside(pane, () => m(p, D));
  }); });

  // Supplies: colours
  for (const [name, pal] of Object.entries(palettes)) sheet(`supply/palette-${name}`, [0, 0, 150, 110], (p) => {
    p.shape('M12 18Q12 10 20 10L128 9Q137 9 137 18L138 90Q138 99 128 99L20 100Q12 100 12 91Z', C.cream, { ink: 4.5 });
    const pan = 'M22 20L127 19L128 89L22 90Z';
    p.shape(pan, pal.sky[0], { ink: false, off: [0, 0], loose: 0.8 });
    p.inside(pan, () => {
      p.paint('M0 44C50 38 90 50 150 42L150 120L0 120Z', pal.sky[2]); p.paint('M0 60C50 54 90 66 150 58L150 120L0 120Z', pal.sky[4]);
      p.paint(ell(96, 48, 20, 20), pal.sun); p.paint('M0 74C40 62 90 80 150 68L150 120L0 120Z', pal.hills[0]); p.paint('M0 84C50 78 90 88 150 82L150 120L0 120Z', pal.hills[1]);
    });
    p.line(pan, 3.6);
    p.dot(40, 38, 8, pal.accent, { ink: 3, loose: 0.3 });
  });
  for (const [name, font, size] of [['storybook', 'fraunces', 52], ['handwritten', 'caveat', 66], ['brush', 'brush', 60], ['poster', 'londrina', 58]] as const)
    sheet(`supply/lettering-${name}`, [0, 0, 150, 90], (p) => words(p, 'Wish', 75, 44, 146, 80, size, { font, echo: '#FFE3B8', bounce: 0.5 }));

  const pic = (name: string, s: number, x: number, y: number, draw: (p: SitePen) => void, k = 1) => sheet(`supply/${name}`, [0, 0, 150 * k, 130 * k], (p) => p.place(x * k, y * k, s * k, 0, () => draw(p)));
  pic('centrepiece-cake', 0.187, 74, 122, (p) => cake(p, design({ candles: 3 }), D), 2);
  pic('centrepiece-cupcake', 0.2, 74, 118, (p) => cupcake(p, design({ centrepiece: 'cupcake', candles: 1 }), D), 2);
  pic('centrepiece-none', 0.27, 68, 116, (p) => parcel(p, D), 1.6);
  pic('flavour-blueberry', 1.35, 75, 0, (p) => { p.place(-26, 84, 1, -8, () => flavours.blueberry.topping(p)); p.place(24, 86, 1, 10, () => flavours.blueberry.topping(p)); p.place(0, 56, 1, 0, () => flavours.blueberry.topping(p)); });
  pic('flavour-strawberry', 1.5, 75, 104, (p) => { p.place(-14, 0, 1, -12, () => flavours.strawberry.topping(p)); p.place(24, 2, 0.8, 14, () => flavours.strawberry.topping(p)); });
  pic('flavour-chocolate', 1.3, 68, 108, (p) => { p.place(-18, 0, 1, -8, () => flavours.chocolate.topping(p)); p.place(22, 0, 1, 10, () => flavours.chocolate.topping(p)); });
  pic('flavour-lemon', 1.5, 75, 100, (p) => flavours.lemon.topping(p));
  for (const k of ['daisies', 'poppies', 'tulips', 'marigolds', 'lavender'] as Kind[]) pic(`flowers-${k}`, 0.82, 75, k === 'tulips' || k === 'lavender' ? 60 : 48, (p) => { sprig(p, k, 0, 0, 0.92, -4); });
  pic('flowers-mixed', 0.7, 75, 52, (p) => { sprig(p, 'lavender', -42, 8, 0.8, -22); sprig(p, 'poppies', 40, 6, 0.8, 22); sprig(p, 'daisies', 0, 0, 0.95, 0); });
  pic('flowers-none', 1, 75, 66, (p) => { // an empty jug
    p.line('M26 -28C52 -34 54 8 26 10', 11); p.line('M26 -28C52 -34 54 8 26 10', 4.5, C.dusk);
    p.shape('M-28 -44C-26 -30 -40 -16 -40 8C-40 28 -30 40 -22 44C-8 48 10 48 24 44C32 38 40 26 38 8C36 -16 24 -28 28 -44C10 -38 -10 -38 -28 -44Z', C.dusk, { ink: 5 });
    p.line('M-36 2C-12 8 14 8 36 2M-39 16C-12 22 14 22 38 16', 4, C.cream);
  });
  pic('wick', 0.4, 66, 122, (p) => { wick(p, 'idle'); }, 1.6);
  sheet('supply/bunting', [0, 0, 150, 130], (p) => {
    p.line('M4 34Q75 78 146 30', 4.5);
    ([[22, 42, 12], [58, 53, 4], [94, 52, -6], [128, 40, -14]] as const).forEach(([x, y, a], i) => p.place(x, y, 0.62, a, () => p.shape('M-28 0C-10 4 12 4 28 0C22 26 12 50 2 72C-12 50 -22 26 -28 0Z', [C.coral, C.cream, C.dusk, C.gold][i], { ink: 4.2, loose: 0.8 })));
  });
  sheet('supply/candle', [0, 0, 60, 150], (p) => candle(p, 30, 138, 78, 18, C.cream, C.coral, 0));

  // Post
  sheet('envelope', [0, 0, 300, 200], (p) => {
    const d = 'M16 18C100 12 200 14 282 14C286 70 288 130 288 178C200 184 100 184 18 182C14 130 12 70 16 18Z';
    p.shape(d, C.ink, { ink: false, opacity: 0.16, off: [8, 9] }); p.shape(d, C.cream, { ink: 5 });
    p.line('M18 20C70 66 110 92 148 108C190 90 236 60 282 16M20 180C60 146 90 120 116 96M286 176C246 142 216 118 184 94', 4.4);
    p.shape('M150 132C116 104 124 78 148 92C170 76 184 104 150 132Z', C.coral, { ink: 4.4, loose: 0.5 });
  });
  sheet('postmark', [-90, -90, 180, 180], (p) => {
    p.line(ell(0, 0, 76, 75), 5, C.berry); p.line(ell(0, 0, 58, 57), 3.2, C.berry);
    words(p, 'Posted', 0, 2, 104, 60, 42, { fill: C.berry, deg: -8 });
    p.line('M-26 -34C-18 -40 -8 -28 0 -34C8 -40 16 -28 26 -34M-26 36C-18 30 -8 42 0 36C8 30 16 42 26 36', 3.4, C.berry, 0.5);
  });
  sheet('plane', [0, 0, 170, 120], (p) => {
    p.shape('M10 58L156 10L104 104L74 74Z', C.paper, { ink: 5 }); p.shape('M74 74L156 10L66 98Z', '#D8D2F6', { ink: 4.2 }); p.line('M10 58L74 74', 4);
  });
  // Keepsake box: the lid lifts off, so it is drawn separately.
  const lid = 'M-150 -8C-152 -30 -152 -44 -150 -60C-50 -66 60 -66 152 -60C156 -44 156 -28 152 -8C60 -2 -50 -2 -150 -8Z';
  sheet('box-lid', [-180, -190, 360, 205], (p) => {
    p.shape(lid, C.dusk, {}); p.shape('M-20 -64L22 -65L24 -4L-20 -4Z', C.berry, { ink: 4.4 });
    p.shape('M0 -66C-30 -130 -110 -140 -112 -96C-110 -62 -40 -58 0 -66Z', C.berry2, {}); p.shape('M4 -66C30 -134 112 -146 116 -102C116 -64 46 -58 4 -66Z', C.berry2, {});
    p.line('M-14 -72C-36 -92 -60 -104 -84 -104M18 -72C40 -94 62 -108 88 -108', 4); p.shape(ell(2, -70, 20, 17), C.berry, {});
  });
  sheet('box', [-180, -210, 360, 230], (p) => {
    p.shape(ell(10, 2, 160, 16), C.ink, { ink: false, opacity: 0.16 });
    const d = 'M-138 -170L140 -172L132 0L-130 2Z';
    p.shape(d, '#A9A6F4', { ink: false });
    p.inside(d, () => { for (let x = -120; x < 150; x += 40) for (let y = -150; y < 10; y += 40) p.dot(x + ((y / 40) % 2 ? 14 : 0), y, 6, C.cream); p.paint('M90 -180L150 -180L150 10L84 10Z', C.ink, 0.1); });
    p.line(d, 5.5); p.shape('M-20 -171L22 -172L20 2L-18 2Z', C.berry, { ink: 4.4 });
  });
  sheet('folder', [0, 0, 260, 190], (p) => {
    const d = 'M14 40L18 18L96 16L108 36L244 34L246 172L14 174Z';
    p.shape(d, C.ink, { ink: false, opacity: 0.15, off: [8, 9] }); p.shape(d, '#F3CB98', { ink: 5 }); p.line('M16 56L244 53', 3.6, '#B97F4C');
  }, { stretch: true });
  sheet('pencil', [0, 0, 170, 40], (p) => { p.shape('M34 8L150 6L152 30L34 32L8 20Z', C.gold, { ink: 4.4 }); p.shape('M34 8L34 32L8 20Z', C.peach, { ink: 4 }); p.shape('M134 6L152 6L153 30L135 31Z', C.coral, { ink: 4 }); p.dot(11, 20, 3.5, C.ink); });
  sheet('ink-pot', [0, 0, 130, 140], (p) => {
    p.shape('M22 60C12 90 14 122 20 128C50 134 82 134 110 128C116 118 118 88 108 60Z', C.deep, { ink: 5 }); p.shape('M34 40L96 39L98 60L32 61Z', C.cream, { ink: 5 });
    p.shape('M34 88L96 86L97 114L35 115Z', C.cream, { ink: 4 }); p.line('M44 100C52 94 58 106 66 99C72 94 78 104 86 99', 3.4); p.line('M70 42C80 20 96 8 122 4', 5); p.shape('M80 28C84 8 104 -2 126 4C118 22 100 32 80 28Z', '#C9C4FF', { ink: 4 });
  });

  // Signposts for getting about
  const icon = (n: string, draw: (p: SitePen) => void) => sheet(`icon/${n}`, [0, 0, 64, 64], draw);
  icon('year', (p) => { p.line('M2 12Q32 28 62 10', 4); [[15, 18, 12, C.coral], [34, 21, 0, C.gold], [52, 16, -12, C.dusk]].forEach(([x, y, a, c]) => p.place(x as number, y as number, 0.52, a as number, () => p.shape('M-17 0L17 0L1 62Z', c as string, { ink: 3.8, loose: 0.4 }))); });
  icon('people', (p) => { p.shape('M12 8L52 7L53 56L12 57Z', C.berry2, { ink: 4 }); p.shape('M22 18L44 17L44 32L22 33Z', C.cream, { ink: 3.2 }); p.line('M8 18L17 18M8 32L17 32M8 46L17 46', 3.6); });
  icon('cards', (p) => { p.shape('M6 18L56 12L60 46L10 52Z', C.cream, { ink: 4 }); p.shape('M12 22L36 19L39 42L15 45Z', C.dusk, { ink: 3, loose: 0.4 }); p.dot(26, 30, 5, C.gold); p.line('M43 24L53 23M44 32L54 31', 3); });
  icon('wick', (p) => p.place(31, 62, 0.215, 0, () => { p.shape('M-60 0L-56 -152L58 -156L62 0Z', C.cream, { ink: 4 }); p.shape(ell(-20, -80, 9, 13), C.ink, { ink: false, off: [0, 0], loose: 0.1 }); p.shape(ell(24, -82, 9, 13), C.ink, { ink: false, off: [0, 0], loose: 0.1 }); p.line('M-14 -50C-4 -36 10 -36 20 -52', 3.4, undefined, 0.2); p.line('M0 -156L0 -176', 3); p.place(0, -170, 1, 0, () => flame(p, 104)); }));
  icon('outbox', (p) => { p.shape('M10 14L52 12L54 36L11 38Z', C.cream, { ink: 3.8 }); p.line('M11 15L32 28L52 13', 3.2); p.shape('M4 34L16 34L20 42L44 42L48 33L60 33L58 57L6 58Z', C.coral, { ink: 4 }); });
  icon('keepsakes', (p) => { p.shape('M9 28L55 27L53 57L11 58Z', C.dusk, { ink: 4 }); p.shape('M5 18L59 17L59 28L5 29Z', C.dusk, { ink: 4 }); p.shape('M28 18L36 18L36 57L28 58Z', C.berry, { ink: 3 }); p.shape('M32 17C22 2 10 6 14 14C18 19 26 18 32 17Z', C.berry2, { ink: 3.4 }); p.shape('M32 17C42 1 54 5 50 13C46 19 38 18 32 17Z', C.berry2, { ink: 3.4 }); });
  void parcelBox;
}
