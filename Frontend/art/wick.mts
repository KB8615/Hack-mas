/** Wick in six moods. The body matches the one on the postcards. */
import { C, ell, sheet, type SitePen } from './pen.mts';

type Mood = 'idle' | 'thinking' | 'party' | 'sent' | 'dozing' | 'oops';

const P = (pts: string, k: number) => pts.replace(/-?\d+(\.\d+)?/g, (v) => String(Number(v) * k));
export function flame(p: SitePen, h: number, lean = 0) {
  const k = h / 58, s = (d: string) => P(d, k).replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${Number(x) + lean * (Number(y) / h) ** 2} ${y}`);
  p.shape(s('M0 0C-17 -2 -21 -20 -10 -33C-4 -41 1 -47 2 -60C13 -46 23 -31 18 -14C15 -3 9 0 0 0Z'), C.fire, { ink: 4 });
  p.paint(s('M0 -4C-8 -6 -9 -16 -3 -23C0 -27 2 -30 3 -35C9 -26 11 -17 8 -10C6 -5 4 -4 0 -4Z'), C.hot, undefined, 0.8);
}
const BODY = 'M-46 0C-52 -56 -47 -108 -43 -156C-28 -174 30 -176 45 -150C46 -100 54 -52 49 2C22 11 -20 10 -46 0Z';

function bag(p: SitePen) {
  p.line('M45 -72C30 -62 24 -52 24 -40M48 -72C62 -62 66 -52 65 -40', 6, C.berry);
  p.shape('M16 -40C34 -44 54 -44 72 -40C75 -24 75 -8 70 6C52 11 34 10 18 6C14 -8 14 -26 16 -40Z', C.berry, { ink: 4.5 });
  p.shape('M15 -41C34 -46 54 -46 73 -41C68 -24 56 -17 45 -17C32 -17 20 -24 15 -41Z', C.berry2, { ink: 4 });
  p.dot(44, -18, 5, C.hot);
}
const letter = (p: SitePen) => {
  p.shape('M-34 -24L36 -26L38 22L-33 24Z', C.cream, { ink: 4.5, loose: 0.8 });
  p.line('M-33 -23L3 4L36 -25', 4, undefined, 0.6);
  p.shape('M2 12C-10 2 -7 -8 1 -3C8 -9 14 2 2 12Z', C.coral, { ink: 3, loose: 0.3 });
};
const hand = (x: number, y: number) => `M${x} ${y}L${x - 13} ${y - 6}M${x} ${y}L${x - 4} ${y - 16}M${x} ${y}L${x + 9} ${y - 12}`;

export function wick(p: SitePen, mood: Mood) {
  const doze = mood === 'dozing', oops = mood === 'oops', party = mood === 'party';
  p.shape(ell(6, 2, 66, 11), C.ink, { ink: false, opacity: 0.15, loose: 3 });
  const tilt = doze ? 5 : oops ? -3 : 0;
  p.part('hop', 0, 0, () => {
    if (doze) p.line('M-14 -8C-26 0 -40 2 -54 -3M16 -6C30 2 44 4 60 -1', 5.5);
    else p.line(oops ? 'M-14 -36C-12 -22 -8 -14 -8 -3C-12 -1 -18 0 -23 0M16 -36C14 -22 12 -14 12 -3C17 -1 22 0 28 0' : 'M-17 -36C-18 -22 -18 -14 -18 -3C-22 -1 -28 0 -33 0M18 -36C19 -22 20 -14 20 -3C25 -1 30 0 36 0', 5.5);
    p.place(0, doze ? -8 : -30, 1, tilt, () => {
      if (!oops) p.part('glow', 3, -188, () => p.shape(ell(4, party ? -238 : -222, doze ? 34 : party ? 84 : 65, doze ? 32 : party ? 86 : 67), '#FFDDA0', { ink: false, opacity: 0.6, loose: 2 }));
      // Left arm
      if (party) p.part('waveL', -44, -88, () => p.line('M-44 -88C-62 -104 -74 -130 -76 -158' + hand(-76, -158), 6));
      else if (mood === 'sent') p.part('waveL', -44, -84, () => p.line('M-44 -84C-64 -92 -80 -118 -84 -146' + hand(-84, -146), 6));
      else if (mood === 'thinking') p.line('M-45 -70C-60 -60 -74 -64 -76 -74', 6);
      else if (!doze && !oops) p.part('waveL', -44, -78, () => p.line('M-44 -78C-66 -76 -82 -96 -88 -122' + hand(-88, -122), 6));
      p.shape(BODY, C.cream, { ink: false });
      p.paint('M26 -160C34 -100 36 -50 26 6L54 6L52 -150Z', '#F6D3AE', 0.8);
      p.line(BODY, 5.5);
      p.shape('M-44 -154C-28 -176 32 -176 46 -150C49 -134 46 -114 37 -114C28 -114 31 -136 22 -136C13 -136 17 -101 5 -101C-7 -101 -2 -134 -12 -134C-22 -134 -17 -112 -30 -113C-43 -114 -46 -138 -44 -154Z', C.wax, { ink: 4.5, loose: 1 });
      p.line('M2 -168C5 -178 1 -184 3 -194', 5, undefined, 0.3);
      if (oops) {
        p.dot(3, -196, 4, C.coral);
        p.part('smoke', 3, -196, () => {
          p.line('M4 -204C-10 -216 16 -228 4 -242C-6 -254 14 -262 8 -276', 5, '#8C83A8', 1, 0.8);
          p.line('M20 -216C10 -226 28 -236 20 -248', 4, '#8C83A8', 1, 0.5);
        });
      } else p.place(3, -188, 1, doze ? -tilt : 3, () => p.part('flame', 0, 0, () => flame(p, doze ? 34 : party ? 104 : 74, mood === 'thinking' ? 26 : 0)));

      // Face
      const look = mood === 'thinking' ? [3, -4] : oops ? [-4, 3] : [0, 0];
      if (doze) p.line('M-24 -76C-20 -71 -13 -71 -9 -76M10 -78C14 -73 21 -73 25 -78', 4.5, undefined, 0.3);
      else p.part('blink', 0, -79, () => {
        if (party) p.line('M-24 -76C-20 -84 -13 -84 -9 -76M10 -78C14 -86 21 -86 25 -78', 5, undefined, 0.3);
        else for (const [x, y] of [[-16, -78], [17, -80]]) p.shape(ell(x + look[0], y + look[1], 5, 7), C.ink, { ink: false, off: [0, 0], loose: 0.3 });
      });
      if (oops) p.line('M-26 -92C-22 -96 -16 -97 -11 -95M12 -97C17 -99 23 -98 27 -94', 3.5, undefined, 0.3);
      if (mood === 'thinking') p.line('M10 -98C15 -102 21 -102 26 -98', 3.5, undefined, 0.3);
      p.paint(ell(-30, -62, 9, 6), '#FF9A86', 0.85, 0.8);
      p.paint(ell(29, -64, 9, 6), '#FF9A86', 0.85, 0.8);
      if (party || mood === 'sent') p.shape('M-10 -65C-4 -62 6 -63 13 -67C12 -50 -6 -48 -10 -65Z', C.berry, { ink: 4, loose: 0.4 });
      else if (oops) p.line('M-12 -56C-7 -62 -3 -53 2 -58C6 -62 9 -55 13 -59', 4.5, undefined, 0.3);
      else if (mood === 'thinking') p.line('M-4 -58C0 -57 6 -58 9 -61', 4.5, undefined, 0.3);
      else p.line(doze ? 'M-4 -62C-1 -58 4 -58 7 -63' : 'M-9 -63C-4 -52 7 -52 12 -65', 4.5, undefined, 0.4);

      if (!doze) bag(p);
      // Right arm
      if (party) p.part('waveR', 46, -88, () => p.line('M46 -88C64 -104 76 -128 80 -156M80 -156L68 -166M80 -156L82 -172M80 -156L93 -165', 6));
      else if (mood === 'thinking') p.line('M47 -58C62 -46 54 -34 36 -40C28 -43 25 -48 24 -52M24 -52L17 -50M24 -52L20 -58', 5.5);
      else if (mood === 'sent') p.line('M47 -72C60 -64 72 -66 82 -78M82 -78L94 -80M82 -78L90 -90M82 -78L80 -92', 5.5);
      else if (oops) p.line('M-44 -60C-36 -44 -22 -38 -6 -40M47 -62C40 -46 24 -38 2 -40M-6 -40L-2 -34M2 -40L-3 -46', 5.5);
      else if (!doze) {
        p.part('post', 47, -72, () => { p.place(104, -92, 1, 11, () => letter(p)); p.line('M47 -72C58 -62 66 -62 76 -74', 5); });
      } else p.line('M46 -52C58 -44 66 -36 74 -38', 5.5);
    });
    if (doze) p.place(48, 0, 1.12, 4, () => { p.place(0, -6, 1, 0, () => bag(p)); });
  });
  if (doze) for (const [i, x, y, s] of [[1, 62, -176, 0.7], [2, 84, -208, 0.95], [3, 112, -246, 1.25]] as const)
    p.part(`z z${i}`, x, y, () => p.place(x, y, s, -8, () => p.line('M-9 -10L10 -11L-9 10L11 9', 4.5, C.deep, 0.5)));
  if (mood === 'thinking') for (const [i, x, y, r] of [[1, 74, -246, 5], [2, 96, -268, 8], [3, 126, -296, 13]] as const)
    p.part(`z z${i}`, x, y, () => p.shape(ell(x, y, r * 1.2, r), C.cream, { ink: 3.5, loose: 0.5 }));
  if (party) [[-120, -250, C.coral], [-96, -300, C.gold], [-140, -180, C.deep], [118, -262, C.gold], [138, -196, C.coral], [92, -318, C.pine], [-60, -330, C.deep], [58, -338, C.coral], [-150, -110, C.gold], [146, -120, C.deep]].forEach(([x, y, c], i) =>
    p.part(`bit b${i % 4}`, x as number, y as number, () => p.place(x as number, y as number, 1, i * 47, () => p.shape('M-7 -4L7 -5L8 4L-6 5Z', c as string, { ink: 2.6, loose: 0.4 }))));
}

const CSS = `
.flame{animation:fl 1.9s ease-in-out infinite}
@keyframes fl{0%,100%{transform:scale(1) skewX(0)}22%{transform:scale(.95,1.07) skewX(-3deg)}47%{transform:scale(1.04,.94) skewX(2.5deg)}71%{transform:scale(.97,1.05) skewX(4deg)}}
.glow{animation:gl 1.9s ease-in-out infinite}
@keyframes gl{0%,100%{opacity:1}47%{opacity:.74}}
.blink{animation:bl 5.2s infinite}
@keyframes bl{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}
`;
const MORE: Record<Mood, string> = {
  idle: '.waveL{animation:w 4.5s ease-in-out infinite}.post{animation:w2 4.5s ease-in-out infinite}@keyframes w{0%,100%{transform:rotate(0)}50%{transform:rotate(7deg)}}@keyframes w2{0%,100%{transform:rotate(0)}50%{transform:rotate(-6deg)}}',
  thinking: '.flame{animation:th 2.6s ease-in-out infinite}@keyframes th{0%,100%{transform:rotate(3deg) scale(1)}50%{transform:rotate(17deg) scale(1.02,.95)}}.z{animation:po 2.1s infinite;opacity:0}.z2{animation-delay:.35s}.z3{animation-delay:.7s}@keyframes po{0%{opacity:0}25%,75%{opacity:1}100%{opacity:0}}@media(prefers-reduced-motion:reduce){.z{opacity:1}}',
  party: '.hop{animation:hp .95s ease-in-out infinite}@keyframes hp{0%,100%{transform:translateY(0)}45%{transform:translateY(-13px)}}.waveL{animation:pl .95s ease-in-out infinite}@keyframes pl{50%{transform:rotate(-14deg)}}.waveR{animation:pr .95s ease-in-out infinite}@keyframes pr{50%{transform:rotate(14deg)}}.bit{animation:bi 2.8s ease-in infinite}.b1{animation-delay:.6s}.b2{animation-delay:1.3s}.b3{animation-delay:2s}@keyframes bi{0%{transform:translateY(-22px) rotate(0);opacity:0}18%{opacity:1}100%{transform:translateY(80px) rotate(200deg);opacity:0}}',
  sent: '.waveL{animation:pl .7s ease-in-out infinite}@keyframes pl{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(16deg)}}',
  dozing: '.hop{animation:br 3.8s ease-in-out infinite}@keyframes br{50%{transform:scale(1.015,.982)}}.z{animation:zz 3.8s infinite;opacity:0}.z2{animation-delay:.6s}.z3{animation-delay:1.2s}@keyframes zz{0%{opacity:0;transform:translate(-5px,8px)}35%,65%{opacity:1}100%{opacity:0;transform:translate(6px,-12px)}}@media(prefers-reduced-motion:reduce){.z{opacity:1}}',
  oops: '.smoke{animation:sm 3.4s ease-in-out infinite}@keyframes sm{0%,100%{transform:translateY(3px) skewX(-4deg);opacity:.65}50%{transform:translateY(-7px) skewX(6deg);opacity:1}}',
};
export function drawWicks() {
  for (const m of ['idle', 'thinking', 'party', 'sent', 'dozing', 'oops'] as Mood[]) {
    sheet(`wick-${m}`, [-160, -350, 320, 372], (p) => wick(p, m), { css: CSS + MORE[m] });
    // For people who prefer reduced motion. Not every browser passes that wish on to a picture's own styles.
    sheet(`wick-${m}-still`, [-160, -350, 320, 372], (p) => wick(p, m));
  }
}
