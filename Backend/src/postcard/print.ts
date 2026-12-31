import { HEIGHT, WIDTH } from './render.ts';

export const PAPERS = ['card', 'a4', 'letter'] as const;
export type Paper = (typeof PAPERS)[number];

/**
 * A page that prints at exactly 6 x 4 inches. "card" is for 6 x 4 paper. "a4" and "letter"
 * centre the card with cutting marks and an eighth of an inch of spare paper colour around it.
 */
export function printPage(svg: string, paper: Paper): string {
  const sheet = paper === 'a4' ? { w: 297, h: 210, size: 'A4 landscape', u: 'mm' } : paper === 'letter' ? { w: 11, h: 8.5, size: 'letter landscape', u: 'in' } : null;
  const bleed = 37.5;
  const art = sheet ? svg.replace(`viewBox="0 0 ${WIDTH} ${HEIGHT}" width="6in" height="4in"`, `viewBox="${-bleed} ${-bleed} ${WIDTH + bleed * 2} ${HEIGHT + bleed * 2}" width="6.25in" height="4.25in"`) : svg;
  const marks = sheet
    ? `<svg class="marks" viewBox="0 0 7 5" width="7in" height="5in" aria-hidden="true"><path d="M.5 0V.3M6.5 0V.3M.5 4.7V5M6.5 4.7V5M0 .5H.3M6.7 .5H7M0 4.5H.3M6.7 4.5H7" stroke="#2A1B45" stroke-width=".008"/></svg>` : '';
  const page = sheet ? `${sheet.size}` : '6in 4in';
  const box = sheet ? `width:${sheet.w}${sheet.u};height:${sheet.h - (paper === 'a4' ? 0.5 : 0.02)}${sheet.u}` : 'width:6in;height:3.99in';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Birthday postcard</title><style>
@page{size:${page};margin:0}*{box-sizing:border-box}html,body{margin:0;background:#fff}
main{position:relative;${box};display:flex;align-items:center;justify-content:center;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}
main>svg{display:block;flex:none}.marks{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}
@media screen{body{background:#E9E4FF;min-height:100vh;display:grid;place-items:center}main{background:#fff;box-shadow:0 6px 24px #2a1b4533}}
</style></head><body><main>${art}${marks}</main></body></html>`;
}
