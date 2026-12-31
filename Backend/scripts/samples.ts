/** Draws the sample cards. `node scripts/samples.ts [folder]` */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DesignInput } from '../src/postcard/options.ts';
import { toPng } from '../src/postcard/png.ts';
import { renderCard } from '../src/postcard/render.ts';

const samples: Record<string, DesignInput> = {
  '01-dusk-blueberry-cake': { palette: 'dusk', lettering: 'storybook', centrepiece: 'cake', flavour: 'blueberry', candles: 5, flowers: 'none', wick: true, bunting: true, toName: 'Mira', message: 'Another year of you is the best news in the whole post office. Save me the corner with the most berries.', fromName: 'Your neighbour' },
  '02-firelight-marigolds': { palette: 'firelight', lettering: 'brush', centrepiece: 'cake', flavour: 'chocolate', candles: 11, flowers: 'marigolds', wick: true, toName: 'Dev', message: 'May your year be warm, your tea be strong and your cake never run out.', fromName: 'All of us at home' },
  '03-garden-daisies': { palette: 'garden', lettering: 'handwritten', centrepiece: 'none', candles: 2, flowers: 'daisies', wick: true, toName: 'Leena', message: 'I picked these for you. Well, I drew them. They will last longer this way.', fromName: 'Kabir' },
  '04-berry-cupcake': { palette: 'berry', lettering: 'poster', centrepiece: 'cupcake', flavour: 'strawberry', candles: 1, flowers: 'poppies', wick: false, bunting: true, toName: 'Zoya', message: 'One cupcake, one candle, one very big wish.', fromName: 'Nani' },
  '05-seaside-hindi': { palette: 'seaside', lettering: 'handwritten', centrepiece: 'cupcake', flavour: 'lemon', candles: 3, flowers: 'none', wick: true, headline: 'जन्मदिन मुबारक हो', toName: 'आरव', message: 'तुम्हारा साल नींबू के केक जैसा हो: थोड़ा खट्टा, बहुत मीठा।', fromName: 'दादी' },
  '06-lemon-parcel': { palette: 'lemon', lettering: 'poster', centrepiece: 'none', candles: 4, flowers: 'none', wick: true, headline: 'Special delivery', toName: 'Tomás', message: 'Open with care. Contents: one hug, slightly squashed in the post.', fromName: 'Inés' },
  '07-dusk-twenty-candles': { palette: 'dusk', lettering: 'brush', centrepiece: 'cake', flavour: 'strawberry', candles: 20, flowers: 'mixed', wick: false, headline: 'Twenty wishes', toName: 'Imran', message: 'Take a very deep breath.', fromName: 'Sana & Bilal' },
  '08-garden-tulips-long': { palette: 'garden', lettering: 'storybook', centrepiece: 'cake', flavour: 'lemon', candles: 7, flowers: 'tulips', wick: true, bunting: true, headline: 'Happy birthday', toName: 'Aunty Rosalind Featherstonehaugh', message: 'Thank you for every scarf, every story and every second helping. The garden is behaving, the kettle is on, and there is a chair by the window with your name on it whenever you like.', fromName: 'The whole noisy lot of us' },
};

const dir = process.argv[2] ?? join(import.meta.dirname, '../samples');
mkdirSync(dir, { recursive: true });
for (const [name, design] of Object.entries(samples)) {
  const t = performance.now();
  const r = renderCard(design);
  const png = toPng(r.svg);
  writeFileSync(join(dir, `${name}.png`), png);
  console.log(name, `${Math.round(r.svg.length / 1024)} KB svg`, `${Math.round(png.length / 1024)} KB png`, `${Math.round(performance.now() - t)} ms`, r.trimmed ? 'TRIMMED' : '', r.missingCharacters.join(' '));
}
