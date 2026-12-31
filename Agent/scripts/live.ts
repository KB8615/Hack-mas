// A real conversation on this computer: the real backend (with an empty database in memory), the real agent,
// and the real Gemini and Box through the Sprite. Pretend people only.
//   node scripts/live.ts <most Gemini requests> "message" "message" ...
// A message starting with "list:" puts that text in the keepsake box as a birthday list instead.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { RealSprite } from '../../Backend/src/real-sprite.ts';
import { JUDGE, shop } from '../../Backend/tests/helpers.ts';
import { server as agent } from '../src/server.ts';
import { serve, withCardPictures } from '../tests/stand-ins.ts';

const [most, ...messages] = process.argv.slice(2);
const root = join(import.meta.dirname, '../..'), started = Date.now();
const flyctl = (args: string[]) => spawn(join(root, '.tools/flyctl/flyctl.exe'), ['sprites', ...args],
  { env: { ...process.env, FLY_CONFIG_DIR: join(root, '.fly') }, stdio: ['ignore', 'pipe', 'pipe'] });
const tunnel = flyctl(['proxy', '-s', 'make-a-wish', '9100']);
const fly = flyctl(['exec', '-s', 'make-a-wish', '--no-port-forward', '--timeout', '80s', '-e', `MAX_GEMINI=${Number(most)}`, '--', 'node', '--input-type=module', '-e', readFileSync(join(import.meta.dirname, 'relay.mjs'), 'utf8')]);
const relay = new Promise<void>((ok, no) => {
    fly.stdout.on('data', (d) => String(d).includes('relay ready') && ok());
    fly.stderr.on('data', (d) => console.error(String(d).replace(/https?:\/\/\S+/g, '<url>').trim()));
    fly.on('exit', (code) => no(new Error(`flyctl stopped (${code})`)));
  });
const stop = setTimeout(() => { fly.kill(); tunnel.kill(); process.exit(1); }, 95_000);
try {
  process.env.MAW_GATEWAY_LIST = 'http://127.0.0.1:9100/list';
  process.env.MAW_DATA_DIR = join(root, 'Agent/.data/live');
  await new Promise<void>((r) => agent.listen(0, '127.0.0.1', r));
  const wick = new RealSprite(`http://127.0.0.1:${(agent.address() as AddressInfo).port}`, 'not-needed-here');
  let token = '';
  const s = await shop({ now: new Date().toISOString(), limits: { chatsPerMinute: 100 }, sprite: () => ({ chat: (r) => { token = r.agentToken; return wick.chat(r); } }) });
  const backend = serve(withCardPictures(s.app));
  await new Promise<void>((r) => backend.listen(0, '127.0.0.1', r));
  process.env.MAW_BACKEND_URL = `http://127.0.0.1:${(backend.address() as AddressInfo).port}`;
  await relay;
  for (let i = 0; i < 40; i++) { try { await fetch(process.env.MAW_GATEWAY_LIST); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  console.log(`(ready after ${Date.now() - started} ms)`);
  const v = await s.signIn(JUDGE);
  for (const text of messages) {
    if (text.startsWith('list:')) { console.log('  [kept]', (await wick.keepList(token, 'pretend birthdays.csv', text.slice(5).replaceAll('\\n', '\n'))).name); continue; }
    const { status, body } = await v('POST', '/chat', { text });
    console.log(`\nPERSON: ${text}\nWICK (${status}): ${body.text ?? body.error.code}${body.choices ? `\n  [${body.choices.map((c: any) => c.label).join(' | ')}]` : ''}`);
    if (status !== 200) break;
  }
  const people = (await v('GET', '/people')).body.people, cards = (await v('GET', '/cards')).body.cards, letters = (await v('GET', '/outbox')).body.letters;
  console.log('\nPEOPLE:', people.length, people.filter((p: any) => /pretend/i.test(p.name)).map((p: any) => `${p.name} ${p.birthDay}/${p.birthMonth} ${JSON.stringify(p.notes.map((n: any) => n.text))}`));
  console.log('CARDS:', cards.map((c: any) => JSON.stringify(c.design)));
  console.log('LETTERS:', letters.map((l: any) => ({ to: l.personName, subject: l.subject, message: l.message, status: l.status, by: l.draftedBy, hasCard: Boolean(l.cardId) })));
  if (token) console.log('KEEPSAKES:', JSON.stringify(await wick.keepsakes(token)));
  if (cards[0]) writeFileSync(join(root, 'Agent/.data/live-card.png'), (await v('GET', `/cards/${cards[0].id}/card.png`)).body);
} finally { await fetch('http://127.0.0.1:9100/stop').catch(() => {}); clearTimeout(stop); fly.kill(); tunnel.kill(); process.exit(); }
