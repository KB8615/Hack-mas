/** Contact sheets of many combinations, for looking over by eye. `node scripts/sheet.ts <folder>` */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DesignInput } from '../src/postcard/options.ts';
import { toPng } from '../src/postcard/png.ts';
import { renderCard } from '../src/postcard/render.ts';
const long = 'Thank you for every scarf, every story and every second helping. The garden is behaving, the kettle is on, and there is a chair by the window with your name on it whenever you like, today or any other day at all, dear.';
const sheets: Record<string, DesignInput[]> = {
  a: [
    { palette: 'berry', centrepiece: 'cupcake', flavour: 'blueberry', candles: 5, flowers: 'lavender', bunting: true, toName: 'Asha', message: long.slice(0, 199), fromName: 'Your friend from the third floor' },
    { palette: 'seaside', centrepiece: 'cake', flavour: 'strawberry', candles: 1, flowers: 'daisies', lettering: 'brush', toName: 'Jo', message: 'Hooray!' },
    { palette: 'lemon', centrepiece: 'none', candles: 5, flowers: 'mixed', lettering: 'handwritten', toName: 'Priya', message: 'Five candles, no cake. We ate it. Sorry.', fromName: 'The mice' },
    { palette: 'firelight', centrepiece: 'none', candles: 5, flowers: 'none', bunting: true, lettering: 'poster', toName: 'Sam', message: '', fromName: 'Us' },
    { palette: 'garden', centrepiece: 'none', candles: 0, flowers: 'tulips', wick: false, lettering: 'storybook', headline: 'Many happy returns', message: 'One\nTwo\nThree\nFour\nFive\nSix', fromName: 'Lee' },
    { palette: 'dusk', centrepiece: 'none', candles: 0, flowers: 'none', wick: false, headline: '', message: 'Only a note, with no greeting at all.' },
  ],
  b: [
    { palette: 'dusk', centrepiece: 'cake', flavour: 'chocolate', candles: 0, flowers: 'lavender', lettering: 'handwritten', bunting: true, headline: 'سالگرہ مبارک', toName: 'زویا', message: 'خدا کرے تمہارا سال کیک جتنا میٹھا ہو (اور Asha کے لیے بھی)', fromName: 'دادی' },
    { palette: 'berry', centrepiece: 'cake', flavour: 'lemon', candles: 16, flowers: 'marigolds', lettering: 'brush', headline: 'お誕生日おめでとう', toName: '桜子', message: 'すてきな一年になりますように。いつもありがとう。ケーキをたくさん食べてね。'.repeat(5), fromName: '健太' },
    { palette: 'seaside', centrepiece: 'cupcake', flavour: 'chocolate', candles: 0, flowers: 'mixed', lettering: 'poster', headline: 'பிறந்தநாள் வாழ்த்துகள்', toName: 'கவிதா', message: 'இந்த ஆண்டு உனக்கு இனிமையாக இருக்கட்டும்.', fromName: 'அம்மா' },
    { palette: 'lemon', centrepiece: 'cake', flavour: 'blueberry', candles: 12, flowers: 'poppies', lettering: 'storybook', headline: 'W'.repeat(40), toName: 'M'.repeat(40), message: 'W'.repeat(200), fromName: 'W'.repeat(40) },
    { palette: 'garden', centrepiece: 'cupcake', flavour: 'strawberry', candles: 2, flowers: 'none', lettering: 'handwritten', headline: 'Wszystkiego najlepszego', toName: 'Żółć Gęślą', message: 'З днем народження! Χρόνια πολλά! 🎂🎉 & <b>"bold"</b>', fromName: "O'Brien 👩‍🍳" },
    { palette: 'firelight', centrepiece: 'none', candles: 3, flowers: 'poppies', lettering: 'brush', bunting: true, headline: 'สุขสันต์วันเกิด', toName: 'מיכל', message: 'शुभकामनाएँ আর শুভেচ্ছা ਅਤੇ ਪਿਆਰ', fromName: '王小明' },
  ],
};
for (const [n, list] of Object.entries(sheets)) {
  const cells = list.map((d, i) => {
    const r = renderCard(d);
    if (r.trimmed || r.missingCharacters.length) console.log(n, i, r.trimmed ? 'trimmed' : '', r.missingCharacters);
    return `<image x="${(i % 2) * 1010}" y="${Math.floor(i / 2) * 676}" width="1000" height="667" href="data:image/png;base64,${toPng(r.svg, 1000).toString('base64')}"/>`;
  });
  writeFileSync(join(process.argv[2], `sheet-${n}.png`), toPng(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2010 2020">${cells.join('')}</svg>`, 2010));
}
