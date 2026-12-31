/** Places: the sky, the street with the post office, the hills behind the pages, and the tablecloth. */
import { fitText } from '../../Backend/src/postcard/text.ts';
import * as cardArt from '../../Backend/src/postcard/art.ts';
import { C, ell, palettes, sheet, seeded, type SitePen } from './pen.mts';

const D = palettes.dusk;
type FontKey = Parameters<typeof fitText>[2]['font'];
export function words(p: SitePen, text: string, x: number, y: number, w: number, h: number, size: number, o: { font?: FontKey; fill?: string; align?: 'left' | 'center' | 'right'; bounce?: number; deg?: number; echo?: string } = {}) {
  const b = fitText(text, { x: -w / 2, y: -h / 2, w, h }, { font: o.font ?? 'fraunces', leading: 1 }, { max: size, min: 8, align: o.align ?? 'center', valign: 'middle', bounce: o.bounce ?? 0.35, rand: seeded(text) });
  p.place(x, y, 1, 0, () => {
    const [X, Y] = (p as any).at(0, 0), m = (p as any).m as number[];
    const deg = (Math.atan2(m[1], m[0]) * 180) / Math.PI + (o.deg ?? 0), s = Math.hypot(m[0], m[1]);
    const at = `translate(${X.toFixed(1)} ${Y.toFixed(1)}) rotate(${deg.toFixed(1)}) scale(${s.toFixed(3)})`;
    if (o.echo) p.out.push(`<path transform="translate(4 4) ${at}" d="${b.d}" fill="${o.echo}" stroke="${o.echo}" stroke-width="4"/>`);
    p.out.push(`<path transform="${at}" d="${b.d}" fill="${o.fill ?? C.ink}"/>`);
  });
}

export function tree(p: SitePen, x: number, y: number, h: number, c: string) {
  p.line(`M${x} ${y + 4}L${x + 1} ${y - h * 0.5}`, 5);
  p.shape(`M${x - h * 0.24} ${y - h * 0.4}C${x - h * 0.36} ${y - h * 0.8} ${x - h * 0.1} ${y - h * 1.04} ${x} ${y - h}C${x + h * 0.2} ${y - h * 1.02} ${x + h * 0.34} ${y - h * 0.7} ${x + h * 0.24} ${y - h * 0.4}C${x + h * 0.1} ${y - h * 0.26} ${x - h * 0.12} ${y - h * 0.26} ${x - h * 0.24} ${y - h * 0.4}Z`, c, { ink: 4 });
  p.line(`M${x - 2} ${y - h * 0.4}L${x - h * 0.1} ${y - h * 0.58}M${x + 1} ${y - h * 0.5}L${x + h * 0.1} ${y - h * 0.68}`, 2.6, undefined, 0.4);
}
export function house(p: SitePen, x: number, y: number, w: number, h: number, wall: string, roof: string, flat = false) {
  p.place(x, y, 1, p.between(-1.5, 1.5), () => {
    const a = w / 2;
    if (!flat) p.shape(`M${a * 0.35} ${-h - 34}L${a * 0.37} ${-h - 62}L${a * 0.72} ${-h - 62}L${a * 0.7} ${-h - 10}Z`, roof, { ink: 3.6, loose: 0.6 });
    p.shape(`M${-a} 4L${-a} ${-h}L${a} ${-h}L${a} 4Z`, wall, { ink: 4 });
    p.shape(`M${-a - 11} ${-h + 3}L${flat ? -a * 0.55 : -3} ${-h - 46}L${flat ? a * 0.55 : 4} ${-h - 47}L${a + 11} ${-h + 1}Z`, roof, { ink: 4 });
    for (const cx of [-a * 0.5, a * 0.5]) { p.rect(cx - 8, -h * 0.62 - 10, 16, 19, '#FFD77A', { ink: 3, loose: 0.5 }); p.line(`M${cx} ${-h * 0.62 - 10}L${cx} ${-h * 0.62 + 9}`, 2.4, undefined, 0.2); }
    p.shape(`M-8 4L-8 ${-h * 0.34}C-4 ${-h * 0.48} 4 ${-h * 0.48} 8 ${-h * 0.34}L8 4Z`, roof, { ink: 3.2, loose: 0.4 });
  });
}
const star = (p: SitePen, x: number, y: number, r: number) => p.place(x, y, r / 10, p.between(-15, 15), () => p.shape('M0 -13C2 -4 4 -2 12 0C4 2 2 4 0 13C-2 4 -4 2 -12 0C-4 -2 -2 -4 0 -13Z', '#FFFBEA', { ink: false, loose: 0.5 }));

function sky(p: SitePen, W: number, H: number, bands: string[], ys: number[], sun?: [number, number, number]) {
  const wave = (y: number, a: number) => `M-20 ${y}C${W * 0.17} ${y - a} ${W * 0.29} ${y + a} ${W * 0.5} ${y + a * 0.2}C${W * 0.69} ${y - a * 0.8} ${W * 0.83} ${y + a * 0.7} ${W + 30} ${y - a * 0.3}L${W + 30} ${H + 20}L-20 ${H + 20}Z`;
  p.paint(`M-20 -20L${W + 30} -20L${W + 30} ${H + 20}L-20 ${H + 20}Z`, bands[0]);
  ys.forEach((y, i) => {
    p.paint(wave(y, [26, -30, 24, -18][i % 4]), bands[i + 1], undefined, 5);
    for (let k = 0; k < 9; k++) {
      const x = p.between(0, W - 150), yy = y + p.between(-34, -6), len = p.between(110, 330);
      p.line(`M${x} ${yy}C${x + len * 0.3} ${yy - 5} ${x + len * 0.7} ${yy + 5} ${x + len} ${yy}`, p.between(5, 11), bands[i + 1], 1.5, 0.8);
    }
  });
  if (sun) { const [x, y, r] = sun; p.paint(ell(x, y, r * 1.22, r * 1.18), D.sun, 0.45, 6); p.paint(ell(x, y + 6, r, r * 0.98), D.sun, 0.9, 5); }
}

function awning(p: SitePen, x0: number, x1: number, top: number, bottom: number, flare: number, n: number) {
  const w = (x1 - x0) / n, W = (x1 - x0 + flare * 2) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * w, b = x0 - flare + i * W;
    p.shape(`M${a} ${top}L${a + w} ${top}L${b + W} ${bottom}C${b + W * 0.85} ${bottom + 26} ${b + W * 0.15} ${bottom + 26} ${b} ${bottom}Z`, i % 2 ? C.cream : C.coral, { ink: 4, loose: 0.8 });
  }
  p.line(`M${x0 - 4} ${top}L${x1 + 4} ${top}`, 7);
}

function cat(p: SitePen, x: number, y: number, s: number) {
  p.place(x, y, s, 0, () => {
    p.shape('M-62 0C-74 -34 -42 -54 -6 -52C34 -52 66 -36 62 0C30 6 -30 6 -62 0Z', '#5B5390', { ink: 4.5 });
    p.shape('M-58 -6C-84 -10 -92 -34 -80 -42L-82 -60L-66 -50C-60 -53 -52 -53 -46 -50L-32 -58L-34 -40C-24 -28 -34 -6 -58 -6Z', '#5B5390', { ink: 4.5 });
    p.line('M-72 -26C-69 -23 -65 -23 -62 -26M-52 -26C-49 -23 -45 -23 -42 -26', 3.4, C.cream, 0.2);
    p.line('M-59 -18L-56 -16L-53 -18', 3, C.coral, 0.2);
    p.shape('M60 -8C40 10 -10 12 -40 4C-46 0 -40 -8 -30 -5C0 2 30 0 46 -12Z', '#736BAE', { ink: 4 });
    p.line('M0 -48L4 -36M16 -48L20 -35M32 -44L35 -32', 4, '#403A70', 0.4);
  });
}
export function parcelBox(p: SitePen, x: number, y: number, w: number, h: number, c: string, ribbon: string, deg = 0) {
  p.place(x, y, 1, deg, () => {
    p.shape(`M${-w / 2} 0L${-w / 2} ${-h}L${w / 2} ${-h}L${w / 2} 0Z`, c, { ink: 4.5 });
    p.paint(`M${w * 0.28} ${-h}L${w / 2} ${-h}L${w / 2} 0L${w * 0.24} 0Z`, C.ink, 0.1);
    p.shape(`M-7 0L-6 ${-h}L9 ${-h}L8 0Z`, ribbon, { ink: 3.2, loose: 0.5 });
    p.line(`M${-w / 2} ${-h * 0.45}L${w / 2} ${-h * 0.47}`, 7, ribbon, 0.8);
  });
}
function postbox(p: SitePen, x: number, y: number, s: number) {
  p.place(x, y, s, -1.5, () => {
    p.shape(ell(8, 2, 74, 12), C.ink, { ink: false, opacity: 0.18, loose: 3 });
    p.shape('M-48 0L-48 -18L50 -18L50 0Z', '#5E1230', { ink: 5 });
    p.shape('M-42 -18C-44 -80 -43 -140 -42 -190C-40 -214 42 -214 44 -190C46 -130 45 -70 43 -18Z', C.berry2, { ink: 5.5 });
    p.paint('M22 -204C26 -140 26 -80 22 -18L43 -18L45 -196Z', C.berry, 0.7);
    p.shape('M-54 -190C-50 -222 -20 -238 1 -238C24 -238 52 -222 56 -190C20 -184 -20 -184 -54 -190Z', C.berry, { ink: 5.5 });
    p.shape('M-26 -166L28 -168L28 -156L-26 -155Z', C.ink, { ink: 3 });
    p.shape('M-24 -132L26 -133L25 -88L-23 -87Z', C.cream, { ink: 4 });
    p.line('M-14 -120L14 -121M-14 -110L8 -110M-14 -100L16 -101', 3);
    p.place(16, -162, 0.62, 9, () => { p.shape('M-34 -34L36 -36L38 6L-33 8Z', C.cream, { ink: 4 }); p.line('M-33 -33L3 -12L36 -35', 3.5); });
  });
}
function lamp(p: SitePen, x: number, y: number, h: number) {
  p.shape(ell(x, y - h - 26, 96, 96), '#FFE3A8', { ink: false, opacity: 0.42, loose: 4 });
  p.line(`M${x} ${y}L${x + 1} ${y - h}`, 10);
  p.line(`M${x - 18} ${y}L${x + 20} ${y}M${x - 20} ${y - h + 34}L${x + 22} ${y - h + 32}`, 7);
  p.shape(`M${x - 16} ${y - h}L${x - 24} ${y - h - 48}L${x + 26} ${y - h - 48}L${x + 17} ${y - h}Z`, '#FFD77A', { ink: 5 });
  p.shape(`M${x - 32} ${y - h - 46}L${x + 1} ${y - h - 74}L${x + 34} ${y - h - 46}Z`, C.berry, { ink: 5 });
}

export const WICK_SPOT = { x: 1140, y: 566 }; // Where Wick stands on the counter, in the street's numbers.
function office(p: SitePen) {
  // Origin is the middle of the doorstep line.
  const wall = '#FFE6C2';
  p.shape(ell(-30, 34, 470, 56), '#FFC49A', { ink: false, opacity: 0.5, loose: 5 });
  // Chimney
  p.shape('M196 -560L198 -640L252 -642L252 -520Z', C.berry, { ink: 5 });
  p.shape('M186 -636L188 -658L262 -660L262 -638Z', C.berry2, { ink: 5 });
  // Walls
  const face = 'M-330 0L-326 -424L326 -426L332 0Z';
  p.shape(face, wall, { ink: false });
  p.inside(face, () => {
    p.paint('M240 -440L340 -440L340 20L230 20Z', '#F0C39F', 0.6);
    p.paint('M-340 -86L340 -88L340 10L-340 10Z', '#F2B49A', 0.75);
    for (const [x, y] of [[-296, -392], [-276, -376], [274, -372], [250, -388], [-300, -200], [-286, -186], [176, -150], [168, -330], [184, -316], [-250, -130]]) p.line(`M${x} ${y}L${x + 26} ${y - 1}`, 3.4, '#D79A78', 0.6);
    for (let x = -310; x < 330; x += 64) p.line(`M${x} -82L${x + 1} 6`, 3.2, '#C97F6B', 0.6);
  });
  p.line(face, 6);
  p.line('M-328 -87L330 -88', 5);
  // Roof
  const roof = 'M-384 -416L-262 -574L262 -578L386 -418C200 -408 -200 -408 -384 -416Z';
  p.shape(roof, C.berry, { ink: false });
  p.inside(roof, () => {
    for (let r = 0; r < 5; r++) for (let x = -390; x < 400; x += 46) { const y = -562 + r * 33, a = x + (r % 2) * 23; p.line(`M${a} ${y}C${a + 6} ${y + 20} ${a + 38} ${y + 20} ${a + 44} ${y}`, 3.4, '#5E1230', 0.8, 0.85); }
    p.paint('M-400 -600L-230 -600L-330 -400L-420 -400Z', '#B23A63', 0.35);
  });
  p.line(roof, 6);
  // Gable with the round window
  p.shape('M-104 -494L0 -664L106 -496C60 -488 -60 -488 -104 -494Z', wall, { ink: 5.5 });
  p.line('M-124 -482L0 -680L126 -484', 13);
  p.line('M-124 -482L0 -680L126 -484', 6, C.berry2);
  p.shape(ell(0, -556, 40, 40), '#FFD77A', { ink: 5.5 });
  p.shape('M-24 -572L25 -573L26 -540L-24 -539Z', C.cream, { ink: 4, loose: 0.5 }); p.line('M-23 -571L1 -553L25 -572', 3.6, undefined, 0.3);
  // Serving hatch
  const gap = 'M-256 -350L118 -352L120 -138L-256 -136Z';
  p.shape(gap, '#FFC670', { ink: false });
  p.inside(gap, () => {
    p.paint(ell(-90, -210, 170, 130), '#FFE9A8', 0.9, 4);
    // Pigeonholes full of post
    for (const y of [-268, -222, -176]) p.line(`M-262 ${y}L126 ${y - 1}`, 5, '#B96F45', 0.8);
    for (const x of [-206, -156, 24, 74]) p.line(`M${x} -350L${x + 1} -136`, 5, '#B96F45', 0.8);
    const post: [number, number, number, string][] = [[-246, -270, -6, C.cream], [-238, -270, 5, '#C9C4FF'], [-196, -270, 3, C.cream], [-186, -224, -4, C.peach], [-244, -224, 4, C.cream], [-194, -178, 7, C.cream], [-242, -178, -5, '#C9C4FF'], [36, -270, 4, C.cream], [44, -270, -7, C.peach], [86, -270, 5, '#C9C4FF'], [34, -224, -3, C.cream], [84, -224, 6, C.cream], [38, -178, 5, '#C9C4FF'], [88, -178, -5, C.cream]];
    for (const [x, y, d, c] of post) p.place(x, y, 1, d, () => p.shape('M0 -2L0 -26L30 -27L30 -2Z', c, { ink: 3, loose: 0.4 }));
    parcelBox(p, 58, -140, 56, 30, C.kraft, C.coral);
    parcelBox(p, -228, -140, 44, 28, C.kraft, C.deep);
  });
  p.line(gap, 6);
  // Shelf the letters cross
  p.shape('M-236 -112L-222 -76L-206 -112Z', '#B96F45', { ink: 4 }); p.shape('M70 -112L84 -76L100 -112Z', '#B96F45', { ink: 4 });
  p.shape('M-288 -144L148 -146L156 -112L-294 -110Z', '#D98E5B', { ink: 6 });
  p.line('M-270 -128C-200 -132 -120 -124 -40 -128M20 -130L110 -128', 3, '#A35E38', 1, 0.7);
  awning(p, -268, 130, -398, -330, 28, 9);
  // Sign
  p.line('M-190 -424L-190 -470M52 -424L52 -470', 5);
  p.place(-70, -444, 1, -0.8, () => {
    p.shape('M-196 -36L198 -38L202 36L-200 38Z', C.cream, { ink: 6 });
    p.line('M-184 -26L186 -28L190 26L-188 28Z', 2.6, C.berry, 0.8);
    words(p, 'Make a Wish', 0, 1, 360, 60, 58);
  });
  // Door
  p.shape('M172 0L172 -236C178 -290 284 -292 290 -238L290 0Z', C.deep, { ink: 6 });
  p.shape('M196 -156L196 -226C202 -258 262 -258 268 -228L268 -156Z', '#FFD77A', { ink: 4.5 });
  p.line('M232 -250L232 -156M197 -200L267 -201', 4);
  p.shape('M198 -124L266 -125L266 -34L198 -32Z', D.accent2, { ink: 4 });
  p.dot(276, -112, 6.5, C.gold, { ink: 3.6, loose: 0.3 });
  p.place(232, -190, 1, -5, () => { p.line('M-20 -16L0 -34L20 -17', 2.6); p.shape('M-32 -17L33 -18L33 14L-32 15Z', C.cream, { ink: 3.8, loose: 0.5 }); words(p, 'open', 0, -2, 56, 24, 26, { font: 'caveat' }); });
  p.shape('M150 14L152 -2L312 -3L314 14Z', '#C9B6D8', { ink: 5 });
  // Wall lamp by the door
  p.shape(ell(148, -286, 46, 46), '#FFE9A8', { ink: false, opacity: 0.6 });
  p.shape('M136 -270L132 -302L164 -303L160 -270Z', '#FFD77A', { ink: 4 }); p.shape('M126 -301L148 -320L170 -302Z', C.ink, { ink: 3 });
  // Window box
  p.shape('M-250 -52L-10 -54L-16 -18L-244 -16Z', '#D98E5B', { ink: 5 });
  for (let i = 0; i < 6; i++) {
    const x = -224 + i * 38, y = -76 - (i % 2) * 10, c = [C.coral, C.gold, '#F78FA0'][i % 3];
    p.line(`M${x} -52L${x} ${y}`, 5, C.pine, 0.6);
    p.shape(`M${x} -52C${x + 16} -58 ${x + 18} -70 ${x + 12} -76C${x + 2} -72 ${x - 2} -62 ${x} -52Z`, C.pine, { ink: 3, loose: 0.4 });
    for (let k = 0; k < 5; k++) p.dot(x + Math.cos(k * 1.26) * 10, y + Math.sin(k * 1.26) * 10, 8, c, { ink: 2.8, loose: 0.3 });
    p.dot(x, y, 5.5, C.hot, { ink: 2.4, loose: 0.2 });
  }
}
function garland(p: SitePen, x0: number, y0: number, x1: number, y1: number, dip: number, n: number, s: number) {
  const at = (t: number) => { const u = 1 - t, cx = (x0 + x1) / 2, cy = Math.max(y0, y1) + dip; return [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]; };
  p.line(`M${x0} ${y0}Q${(x0 + x1) / 2} ${Math.max(y0, y1) + dip} ${x1} ${y1}`, 4.5);
  const cs = [C.coral, C.cream, C.dusk, C.gold, C.deep];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.75) / (n + 0.5), [x, y] = at(t), [xx, yy] = at(t + 0.01);
    p.place(x, y, s, (Math.atan2(yy - y, xx - x) * 180) / Math.PI + p.between(-5, 5), () => p.shape('M-32 0C-10 4 12 4 33 0C24 26 12 50 2 74C-12 50 -24 26 -32 0Z', cs[i % 5], { ink: 4.2, loose: 1 }));
  }
}
function path(p: SitePen, W: number) {
  const g = `M-930 730C-600 760 -300 716 -20 742C300 720 620 752 900 738C1240 724 1500 748 ${W + 30} 730L${W + 30} 960L-930 960Z`;
  p.shape(g, '#7A74CF', { ink: 5 });
  p.inside(g, () => {
    const way = `M-930 824C-600 850 -300 806 -20 838C300 800 640 832 900 800C1100 778 1500 786 ${W + 30} 806L${W + 30} 960L-930 960Z`;
    p.shape(way, '#F6CDBD', { ink: 4.5 });
    for (let i = 0; i < 90; i++) { const x = p.between(-890, W), y = p.between(826, 884); p.line(`M${x} ${y}C${x + 8} ${y - 8} ${x + 24} ${y - 8} ${x + 32} ${y}`, 3, '#C88F8E', 0.6, 0.8); }
  });
  for (let i = 0; i < 48; i++) { const x = p.between(-890, W), y = p.between(764, 786); p.line(`M${x} ${y}L${x - 6} ${y - 13}M${x + 5} ${y}L${x + 5} ${y - 17}M${x + 10} ${y}L${x + 17} ${y - 12}`, 3.4, '#4E4894', 0.4); }
}

export function drawScenes() {
  sheet('sky', [0, 0, 1800, 1100], (p) => {
    sky(p, 1800, 1100, D.sky, [230, 440, 640, 800], [1220, 560, 330]);
  }, { slice: 'xMidYMax slice' });
  sheet('stars', [0, 0, 1800, 1100], (p) => {
    for (const [x, y, r] of [[60, 60, 12], [700, 46, 9], [690, 190, 11], [880, 80, 14], [1080, 170, 9], [1330, 70, 11], [1560, 130, 17], [1700, 260, 9], [40, 330, 9], [790, 280, 8]]) star(p, x, y, r);
  }, { slice: 'xMidYMax slice' });

  sheet('street', [-900, 0, 3200, 900], (p) => {
    p.shape('M-930 600C-640 560 -300 700 -20 640C160 560 330 600 520 628C760 666 930 600 1180 618C1420 636 1600 582 1830 612C2000 634 2160 590 2330 610L2330 940L-930 940Z', D.hills[0], { ink: 4.5 });
    p.line('M60 640C120 616 170 612 230 622', 3.4, undefined, 1, 0.5);
    tree(p, 66, 640, 84, C.pine); tree(p, 118, 628, 60, C.pine);
    house(p, 214, 642, 78, 56, C.cream, C.coral); house(p, 660, 652, 70, 52, '#FFE6C2', C.dusk); tree(p, 730, 654, 74, C.pine);
    tree(p, -120, 660, 78, C.pine); house(p, -240, 662, 74, 54, C.cream, C.berry); tree(p, -620, 616, 80, C.pine); house(p, -520, 628, 70, 50, '#FFE6C2', C.coral); house(p, 1960, 634, 74, 54, C.cream, C.coral); tree(p, 2060, 622, 78, C.pine);
    p.shape('M-930 690C-600 640 -300 720 -20 700C200 658 420 672 640 690C900 710 1200 670 1830 688C2000 700 2160 670 2330 684L2330 940L-930 940Z', D.hills[1], { ink: 4.5 });
    house(p, 96, 704, 88, 60, '#FFE6C2', C.dusk); house(p, 398, 690, 104, 62, C.cream, C.berry, true); house(p, 536, 700, 72, 54, C.cream, C.coral);
    tree(p, 180, 704, 78, C.pine); tree(p, 314, 694, 92, C.pine); tree(p, 610, 706, 86, C.pine); tree(p, 1766, 712, 150, C.pine);
    tree(p, -60, 712, 92, C.pine); house(p, -360, 708, 96, 60, C.cream, C.dusk, true); tree(p, -460, 706, 80, C.pine); house(p, -740, 690, 84, 58, '#FFE6C2', C.berry); house(p, 1890, 706, 90, 60, '#FFE6C2', C.dusk); tree(p, 2010, 708, 90, C.pine); house(p, 2150, 700, 104, 62, C.cream, C.berry, true);
    path(p, 2300);
    lamp(p, 742, 778, 400); lamp(p, 1690, 778, 400);
    garland(p, 742, 372, 912, 316, 40, 4, 0.62); garland(p, 1690, 372, 1552, 316, 44, 4, 0.62);
    p.place(1230, 742, 1, 0, () => office(p));
    p.shape(ell(876, 790, 90, 12), C.ink, { ink: false, opacity: 0.16 });
    postbox(p, 850, 790, 0.86);
    p.shape(ell(1640, 798, 104, 13), C.ink, { ink: false, opacity: 0.16 });
    parcelBox(p, 1606, 794, 108, 72, C.kraft, C.coral, -1); parcelBox(p, 1692, 796, 66, 50, '#C9C4FF', C.berry2, 2); parcelBox(p, 1618, 722, 78, 46, '#FFE08A', C.deep, 2);
    cat(p, 1622, 674, 0.8);
  });

  // The hills behind the inside pages.
  sheet('hills', [0, 0, 1800, 230], (p) => {
    p.shape('M-20 110C160 40 330 74 520 100C760 134 930 70 1180 88C1420 106 1600 52 1830 82L1830 260L-20 260Z', D.hills[0], { ink: 4.5 });
    tree(p, 96, 106, 70, C.pine); house(p, 210, 116, 70, 50, C.cream, C.coral); tree(p, 1130, 104, 58, C.pine); house(p, 1220, 108, 66, 48, '#FFE6C2', C.dusk);
    p.shape('M-20 170C200 128 420 142 640 160C900 180 1200 140 1830 158L1830 260L-20 260Z', D.hills[1], { ink: 4.5 });
    tree(p, 316, 168, 66, C.pine); house(p, 410, 172, 110, 58, '#FFE6C2', C.berry, true); house(p, 540, 174, 64, 48, C.cream, C.dusk); tree(p, 612, 176, 72, C.pine);
    tree(p, 1400, 164, 80, C.pine); house(p, 1490, 168, 84, 54, C.cream, C.berry); house(p, 1600, 172, 66, 46, '#FFE6C2', C.coral); tree(p, 1680, 170, 64, C.pine);
  }, { slice: 'xMidYMax slice' });
  // The same hills with a clear right-hand side, where Wick stands.
  sheet('hills-room', [0, 26, 1800, 204], (p) => {
    p.shape('M-20 120C160 60 330 90 520 112C760 142 930 84 1180 100C1420 116 1600 72 1830 96L1830 260L-20 260Z', D.hills[0], { ink: 4.5 });
    tree(p, 800, 122, 62, C.pine); house(p, 900, 124, 76, 46, C.cream, C.dusk, true); tree(p, 1010, 110, 74, C.pine); tree(p, 1740, 96, 60, C.pine);
    p.shape('M-20 176C200 134 420 148 640 166C900 184 1200 148 1830 164L1830 260L-20 260Z', D.hills[1], { ink: 4.5 });
    tree(p, 44, 176, 74, C.pine); house(p, 150, 172, 78, 46, C.cream, C.coral); house(p, 300, 164, 112, 58, '#FFE6C2', C.berry, true); tree(p, 404, 164, 66, C.pine); house(p, 640, 178, 68, 46, C.cream, C.berry); tree(p, 708, 178, 58, C.pine);
  }, { slice: 'xMinYMax slice' });
  sheet('dusk-top', [0, 0, 1800, 700], (p) => {
    sky(p, 1800, 700, D.sky, [150, 290, 420, 540]);
    for (const [x, y, r] of [[30, 66, 10], [1200, 44, 13], [1770, 90, 14], [1690, 230, 9]]) star(p, x, y, r);
  }, { slice: 'xMidYMax slice' });

  // Tablecloth, seen from above.
  for (const [name, stripe] of [['cloth', D.stripe], ['cloth-lilac', '#B9B3F2']] as const) sheet(name, [0, 0, 1800, 2400], (p) => {
    p.rect(-30, -30, 1860, 2460, D.cloth, { ink: false });
    for (let x = 40; x < 1800; x += 180) p.paint(`M${x} -30C${x + 5} 800 ${x - 5} 1600 ${x} 2430L${x + 90} 2430C${x + 86} 1600 ${x + 95} 800 ${x + 90} -30Z`, stripe, 0.27, 3);
    for (let y = 60; y < 2400; y += 180) p.paint(`M-30 ${y}C600 ${y - 5} 1200 ${y + 5} 1830 ${y}L1830 ${y + 90}C1200 ${y + 95} 600 ${y + 84} -30 ${y + 90}Z`, stripe, 0.27, 3);
  }, { slice: 'xMidYMin slice' });
  sheet('cloth-edge', [0, 0, 1800, 40], (p) => { p.line('M-20 20C400 10 900 28 1830 16', 6); }, { stretch: true });
  void cardArt;
}
