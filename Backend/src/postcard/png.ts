import { Resvg } from '@resvg/resvg-js';

/** Lettering is already outlines, so the PNG needs no fonts and matches the SVG exactly. */
export function toPng(svg: string, width = 1800): Buffer {
  return Buffer.from(new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: false } }).render().asPng());
}
