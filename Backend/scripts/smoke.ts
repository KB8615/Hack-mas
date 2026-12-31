/** The main journey over real HTTP, against a running `npm run dev`. */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

process.loadEnvFile(join(import.meta.dirname, '../.env'));
if (process.env.MAIL_MODE === 'gmail') { console.log('MAIL_MODE is gmail. This walk-through sends a letter to a made-up address, so set it to fake first.'); process.exit(1); }
const base = process.env.SMOKE_URL ?? `http://localhost:${process.env.PORT || 8787}`;
let cookie = '';
async function go(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(`${base}/api${path}`, { method, headers: { ...(cookie && { cookie }), ...(body !== undefined && { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const json = res.headers.get('content-type')?.includes('json');
  console.log(String(res.status), method, path.replace(/[0-9a-f-]{36}/g, ':id'));
  return { status: res.status, type: res.headers.get('content-type'), body: json ? await res.json() as any : Buffer.from(await res.arrayBuffer()) as any };
}
assert.equal((await go('GET', '/people')).status, 401);
assert.equal((await go('POST', '/session', { password: 'wrong' })).status, 401);
assert.equal((await go('POST', '/session', { password: process.env.JUDGE_PASSWORD })).body.role, 'judge');
const p = (await go('POST', '/people', { name: 'Practice Person', birthMonth: 2, birthDay: 29, email: `practice-${randomBytes(3).toString('hex')}@mail.local.in`, notes: ['Likes blueberry cake'] })).body;
const up = (await go('GET', '/upcoming')).body;
console.log('   today:', up.today.map((x: any) => x.name).join(', '), '| this week:', up.week.length, '| this month:', up.month.length, '| all:', up.year.length);
const c = (await go('POST', '/cards', { personId: p.id, design: { toName: 'Practice', flavour: 'blueberry', candles: 4, message: 'Hello over real HTTP.' } })).body;
for (const [f, type] of [['card.svg', 'image/svg+xml'], ['card.png', 'image/png'], ['print?paper=a4', 'text/html']]) { const r = await go('GET', `/cards/${c.id}/${f}`); assert.equal(r.status, 200); assert.ok(r.type!.startsWith(type)); }
const l = (await go('POST', '/outbox', { personId: p.id, cardId: c.id, subject: 'Happy birthday', message: 'From the practice post office.' })).body;
assert.equal((await go('POST', `/outbox/${l.id}/send`)).status, 409);
assert.equal((await go('POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash })).body.status, 'approved');
assert.equal((await go('POST', `/outbox/${l.id}/send`)).body.status, 'sent');
assert.equal((await go('POST', `/outbox/${l.id}/send`)).status, 409);
console.log('   Wick says:', (await go('POST', '/chat', { text: 'Who is next?' })).body.text);
console.log('   daily check:', JSON.stringify((await go('GET', '/cron/daily', undefined, { authorization: `Bearer ${process.env.CRON_SECRET}` })).body));
assert.equal((await go('DELETE', '/session')).status, 200);
assert.equal((await go('GET', '/people')).status, 401);
console.log('All good.');
