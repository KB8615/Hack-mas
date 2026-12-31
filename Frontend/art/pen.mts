/**
 * The site is drawn with the same pen as the postcards. This file adds what a web page needs:
 * named parts that can move, and a way to save each drawing as a file.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ell, Pen, seeded } from '../../Backend/src/postcard/ink.ts';
import { INK, palettes } from '../../Backend/src/postcard/palettes.ts';

export { ell, INK, palettes, seeded };
export const C = {
  ink: INK, dusk: '#8E8BEA', deep: '#6F69C4', mist: '#E9E4FF', fire: '#FFB067', coral: '#FF7A66', cream: '#FFF6E3', paper: '#FFF8EC',
  berry: '#8F1D45', berry2: '#B23A63', pine: '#2F7561', gold: '#FFC864', hot: '#FFF1B8', wax: '#FFDFAC', peach: '#FFD9C2', kraft: '#E9B67C', kraft2: '#CF935B',
};

export class SitePen extends Pen {
  /** A part that can move. It turns about (ox, oy), given in the drawing's own numbers at that moment. */
  part(cls: string, ox: number, oy: number, draw: () => void) {
    const [x, y] = (this as any).at(ox, oy) as [number, number];
    this.out.push(`<g class="${cls}" style="transform-origin:${x.toFixed(1)}px ${y.toFixed(1)}px">`);
    draw();
    this.out.push('</g>');
  }
  poly(points: [number, number][], fill: string, o = {}) { this.shape('M' + points.map((p) => p.join(' ')).join('L') + 'Z', fill, o); }
  rect(x: number, y: number, w: number, h: number, fill: string, o = {}) { this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, o); }
  dot(x: number, y: number, r: number, fill: string, o: object = { ink: false, loose: 0.4 }) { this.shape(ell(x, y, r), fill, o); }
}

const OUT = join(import.meta.dirname, '../public/art');
let files = 0, bytes = 0;
export function sheet(name: string, box: [number, number, number, number], draw: (p: SitePen) => void, o: { css?: string; stretch?: boolean; slice?: string } = {}) {
  const p = new SitePen(seeded(`site:${name}`), INK, 'a' + name.replace(/\W/g, ''));
  draw(p);
  const style = o.css ? `<style>${o.css.replace(/\s*\n\s*/g, '')}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${box[2]}" height="${box[3]}"${o.stretch ? ' preserveAspectRatio="none"' : o.slice ? ` preserveAspectRatio="${o.slice}"` : ''}>${style}${p.defs.length ? `<defs>${p.defs.join('')}</defs>` : ''}${p.out.join('')}</svg>`;
  const file = join(OUT, `${name}.svg`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, svg);
  files++; bytes += svg.length;
}
export const total = () => `${files} drawings, ${Math.round(bytes / 1024)} KB`;
