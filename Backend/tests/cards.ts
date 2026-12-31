import assert from 'node:assert/strict';
import { seeded } from '../src/postcard/ink.ts';
import * as o from '../src/postcard/options.ts';
import { toPng } from '../src/postcard/png.ts';
import { renderCard, SAFE, SIGN_GAP } from '../src/postcard/render.ts';

const ALLOWED = new Set(['svg', 'title', 'desc', 'defs', 'clipPath', 'path', 'rect', 'g']);
/** The drawing holds only plain drawing tags, whatever was typed. */
export function safe(svg: string) {
  for (const [, tag] of svg.matchAll(/<\/?([a-zA-Z]+)/g)) assert.ok(ALLOWED.has(tag), tag);
  // The description holds the words, escaped. Everything else must be pure drawing.
  const words = svg.match(/<desc[^>]*>([^<]*)<\/desc>/)![1];
  assert.doesNotMatch(words, /[<>"']|&(?!#\d+;)/);
  assert.doesNotMatch(svg.replace(words, ''), /NaN|undefined|Infinity|\son\w+=|href|<g[^>]*><\/g>/);
  assert.equal((svg.match(/</g) ?? []).length, (svg.match(/>/g) ?? []).length);
}
const texts = ['', 'Jo', 'Happy birthday', 'जन्मदिन मुबारक हो', 'سالگرہ مبارک', 'お誕生日おめでとう', 'สุขสันต์วันเกิด', 'W'.repeat(40), 'Wolfeschlegelsteinhausenbergerdorff', 'O\'Brien 👩‍🍳🎂', 'பிறந்தநாள்', 'יום הולדת שמח'];
const long = ['', 'Short.', 'Thank you for every scarf, every story and every second helping. The garden is behaving, the kettle is on, and there is a chair by the window with your name on it whenever you like. Come soon.', 'One\nTwo\nThree\nFour\nFive\nSix', 'साल मीठा हो। '.repeat(9), 'supercalifragilisticexpialidocious'.repeat(5)];
/** Mixed cards: text stays inside its area, clear of the picture and of itself, and the cards draw. */
export function sweep(seed: string, count: number) {
  const rand = seeded(seed);
  const pick = <T>(l: readonly T[]) => l[Math.floor(rand() * l.length)];
  for (let i = 0; i < count; i++) {
    const centrepiece = pick(o.CENTREPIECES);
    const d = { palette: pick(o.PALETTES), lettering: pick(o.LETTERINGS), centrepiece, flavour: pick(o.FLAVOURS), candles: Math.floor(rand() * (o.MAX_CANDLES[centrepiece] + 1)), flowers: pick(o.FLOWERS), wick: rand() < 0.5, bunting: rand() < 0.5, headline: pick(texts), toName: pick(texts), message: pick(long), fromName: pick(texts) };
    const r = renderCard(d), why = JSON.stringify(d), { area, headline, message, from } = r.text;
    assert.deepEqual(r.missingCharacters, [], why);
    for (const b of [headline, message, from]) if (b?.d) {
      assert.ok(b.bounds.x0 >= SAFE && b.bounds.x1 <= 975, `sideways ${b.bounds.x0} ${b.bounds.x1} ${why}`);
      assert.ok(b.bounds.y0 >= (d.bunting ? 180 : SAFE), `top ${b.bounds.y0} ${why}`);
      assert.ok(b.bounds.y1 <= area.y + area.h + 26, `bottom ${b.bounds.y1} ${why}`);
      assert.ok(b.size >= 29, why);
    }
    if (d.message.length < 200 && !d.message.includes('super') && !d.message.includes('साल') && d.headline.length < 30 && d.toName.length < 30) assert.ok(!message?.trimmed, `trimmed ${why}`);
    if (headline?.d && message?.d) assert.ok(message.bounds.y0 > headline.bounds.y1 - 12, `overlap ${why}`);
    if (d.wick && from?.d) assert.ok(from.bounds.x1 < 800 || from.bounds.y1 < 710, `flame ${why}`);
    if (headline) assert.equal(headline.crowding, 0, `headline lines touch ${why}`);
    if (message?.d && from?.d) assert.ok(from.bounds.y0 - message.bounds.y1 >= SIGN_GAP - 4, `signature too close ${from.bounds.y0 - message.bounds.y1} ${why}`);
    if (r.bouquet) assert.ok(r.bouquet.x1 <= 1742, `flowers leave the picture ${r.bouquet.x1} ${why}`);
    safe(r.svg);
    if (i % 8 === 0) assert.ok(toPng(r.svg, 450).length > 5000);
  }
}
