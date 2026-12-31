// One short check of the installed service, through its private address, sending the same headers the backend sends.
// Needs `node scripts/install.ts http://localhost:8799` first. Uses 1 to 3 Gemini requests. Prints no addresses or tokens.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { devNull } from 'node:os';
import { join } from 'node:path';
import { optionsGuide } from '../../Backend/src/postcard/options.ts';
import { fly, SPRITE } from './fly.ts';

const here = import.meta.dirname, data = join(here, '../.data'), id = '00000000-0000-4000-8000-000000000001';
mkdirSync(data, { recursive: true });
writeFileSync(join(data, 'options.json'), JSON.stringify(optionsGuide));
copyFileSync(join(here, '../../Backend/samples/06-lemon-parcel.png'), join(data, 'card.png'));
const url = /https:\/\/[^\s/]+/.exec(await fly('sprites', 'url', SPRITE))![0];
/**
 * flyctl adds the owner's sign-in itself, so this script never holds it. It wants a path of Fly's own first, so that is
 * a harmless read, and curl then visits ours. Reading only: curl would send a POST to both.
 */
const visit = async (path: string, visitor = true) => {
  const out = await fly('sprites', 'api', `/v1/sprites/${SPRITE}`, '-o', devNull, url + path, '-o', '-', '-m', '40', '-H', 'accept: application/json', '-w', ' %{http_code}\n',
    ...(visitor ? ['-H', `x-maw-agent-token: sprite-check~${Date.now()}.pretend-token`] : []));
  return out.split('\n').at(-1)!.replaceAll(url, '<address>');
};

console.log('stranger:', (await fetch(`${url}/health`, { headers: { accept: 'application/json' }, redirect: 'manual' })).status);
await fly('sprites', 'file', 'push', join(data, 'options.json'), join(data, 'card.png'), `${SPRITE}:/tmp/`);
const backend = fly('sprites', 'exec', '-s', SPRITE, '--no-port-forward', '--timeout', '25s', '--', 'node', '--input-type=module', '-e', readFileSync(join(here, 'pretend-backend.mjs'), 'utf8')).catch(() => {});
await new Promise((r) => setTimeout(r, 4000));
const timed = async (name: string, job: Promise<unknown>) => { const t = Date.now(); console.log(`${name}:`, await job.catch((e) => e.message), `(${Date.now() - t} ms)`); };
// Side by side, to keep the Sprite awake for less time.
await Promise.all([timed('health', visit('/health', false)), timed('no visitor token', visit('/keepsakes', false)), timed('look in the box', visit('/keepsakes'))]);
// Posting is checked from inside the Sprite, because of the note above.
console.log(await fly('sprites', 'exec', '-s', SPRITE, '--no-port-forward', '--timeout', '30s', '--', 'node', '--input-type=module', '-e', `
  for (const [path, body] of [['/chat', { messages: [{ author: 'person', text: 'When is the birthday of Priya?' }] }], ['/keepsakes/cards', { cardId: '${id}' }]]) {
    const r = await fetch('http://127.0.0.1:8080' + path, { method: 'POST', headers: { 'x-maw-agent-token': 'sprite-check~' + Date.now() + '.pretend-token' }, body: JSON.stringify(body) });
    console.log(path, r.status, await r.text());
  }`));
await backend;
