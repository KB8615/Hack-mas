import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as o from '../src/postcard/options.ts';
import { INK, palettes } from '../src/postcard/palettes.ts';
import { toPng } from '../src/postcard/png.ts';
import { printPage } from '../src/postcard/print.ts';
import { renderCard, SAFE, WIDTH } from '../src/postcard/render.ts';
import { safe } from './cards.ts';
import { shop } from './helpers.ts';

const HOSTILE = ['</desc><script>alert(1)</script>', '"><image href="http://x.test/a.png" onload="x()"/>', '&#60;b&#62; &amp; <!-- -->', ']]><!ENTITY x "y">', "';drop table people;--", '\u202Eevil\u202C\u0000\u0007', 'Z\u0351\u0352\u0353\u0354\u0355\u0356\u0357'];

test('hostile text stays text', () => {
  for (const t of HOSTILE) {
    const r = renderCard({ headline: t.slice(0, 40), toName: t.slice(0, 40), message: t, fromName: t.slice(0, 40) });
    safe(r.svg);
    assert.ok(toPng(r.svg, 300).length > 1000);
    safe(printPage(r.svg, 'a4').match(/<svg[^]*<\/svg>/)![0].replace(/ aria-hidden="true"/g, ''));
  }
});
test('choices are checked: nothing unknown gets through', () => {
  for (const bad of [{ palette: 'url(#x)' }, { candles: 21 }, { candles: 1.5 }, { candles: -1 }, { centrepiece: 'cupcake', candles: 6 }, { svg: '<svg/>' }, { message: 'x'.repeat(201) }, { headline: 'x'.repeat(41) }, { message: 'a\n'.repeat(8) }, { wick: 'yes' }, { message: 'e' + '\u0301'.repeat(5000) }])
    assert.equal(o.designSchema.safeParse(bad).success, false, JSON.stringify(bad).slice(0, 60));
});
test('the same choices always give the same card, and typing does not move the picture', () => {
  assert.equal(renderCard({ toName: 'A' }).svg, renderCard({ toName: 'A' }).svg);
  const art = (s: string) => s.split('<g clip-path')[1].slice(0, 20000).replace(/w[0-9a-f]{8}/g, '');
  assert.equal(art(renderCard({ toName: 'A' }).svg), art(renderCard({ toName: 'B', message: 'Hello' }).svg));
});
test('ink is readable on every sky', () => {
  const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const [name, p] of Object.entries(palettes)) for (const sky of [...p.sky, p.sun]) assert.ok((lum(sky) + 0.05) / (lum(INK) + 0.05) >= 7, `${name} ${sky}`);
});
test('unknown characters are reported, not drawn as boxes', () => {
  assert.deepEqual(renderCard({ message: 'Hi \u{13000}' }).missingCharacters, ['\u{13000}']);
});
test('over the API: SVG, full-size PNG and print page', async () => {
  const v = await (await shop()).signIn();
  const c = (await v('POST', '/cards', { design: { toName: '<script>' } })).body;
  const svg = await v('GET', `/cards/${c.id}/card.svg`), png = await v('GET', `/cards/${c.id}/card.png`), page = await v('GET', `/cards/${c.id}/print?paper=a4`);
  assert.match(svg.headers.get('content-security-policy')!, /default-src 'none'/);
  safe(svg.body.toString());
  assert.equal(png.body.readUInt32BE(16), WIDTH); assert.equal(png.body.readUInt32BE(20), 1200);
  assert.match(page.body.toString(), /@page\{size:A4 landscape/);
  assert.equal((await v('GET', `/cards/${c.id}/print?paper=x`)).status, 422);
  const pre = (await v('POST', '/cards/preview', { candles: 2 })).body;
  assert.match(pre.svg, /^<svg/); assert.equal(pre.trimmed, false);
  assert.equal((await v('PATCH', `/cards/${c.id}`, { design: { centrepiece: 'cupcake', candles: 9 } })).status, 422);
});
test('every flower choice stays inside the picture beside every centrepiece', () => {
  for (const flowers of o.FLOWERS) for (const centrepiece of o.CENTREPIECES) for (const palette of o.PALETTES) for (const candles of [0, 3, 5]) {
    const { bouquet } = renderCard({ flowers, centrepiece, palette, candles });
    if (bouquet) assert.ok(bouquet.x1 <= 1742 && bouquet.y0 >= SAFE, `${flowers} ${centrepiece} ${palette} ${candles} ${bouquet.x1}`);
  }
});
test('headline lines never touch, in every lettering', () => {
  for (const lettering of o.LETTERINGS) for (const [headline, toName] of [['Twenty wishes', 'Imran'], ['Happy birthday', 'Billy'], ['Jolly good day', 'Kfjgqy'], ['Happy birthday', 'Aunty Rosalind Featherstonehaugh'], ['Glory, joy, gypsy jigs', 'Åsa Édith Ñhlbk']])
    for (const message of ['', 'Take a very deep breath.']) assert.equal(renderCard({ lettering, headline, toName, message }).text.headline!.crowding, 0, `${lettering} ${headline} ${toName}`);
});
