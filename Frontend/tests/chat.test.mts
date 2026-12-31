/** Runs the real backend in memory, with a Wick who works through the agent's own door as the real one does. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../../Backend/src/app.ts';
import { configFromEnv } from '../../Backend/src/config.ts';
import { openLocalDb } from '../../Backend/src/db.ts';
import { FakeMailer } from '../../Backend/src/mailer.ts';
import { madeDuring } from '../src/lib/made.ts';

test('cards Wick makes or changes are found beside the right reply', async () => {
  const x = 'x'.repeat(40), db = await openLocalDb();
  const config = configFromEnv({ APP_SECRET: x, CRON_SECRET: x, OWNER_PASSWORD: 'owner-practice', JUDGE_PASSWORD: 'judge-practice' });
  let work: (say: (method: string, path: string, body: unknown) => Promise<any>) => Promise<void> = async () => {};
  const pause = () => new Promise((r) => setTimeout(r, 5));
  const app: (r: Request) => Promise<Response> = createApp({
    db, config, mailer: new FakeMailer(),
    sprite: { chat: async ({ agentToken }) => { await pause(); await work(async (method, path, body) => (await app(new Request(`http://localhost/api/agent${path}`, { method, headers: { authorization: `Bearer ${agentToken}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }))).json()); await pause(); return { text: 'Done.' }; } },
  });
  let cookie = '';
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await app(new Request(`http://localhost/api${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }));
    cookie ||= (r.headers.get('set-cookie') ?? '').split(';')[0];
    return r.json();
  };
  try {
    await call('POST', '/session', { password: 'judge-practice' });
    const starter = (await call('GET', '/cards')).cards[0];
    await pause(); await call('POST', '/chat', { text: 'Hello' });
    let id = '';
    work = async (say) => { id = (await say('POST', '/cards', { design: { toName: 'Otto' } })).id; await say('POST', '/outbox', { personId: starter.personId, cardId: id, subject: 'Hi', message: 'One\n\nTwo' }); };
    await call('POST', '/chat', { text: 'A card for Otto' });
    const see = async (i: number) => madeDuring((await call('GET', '/chat')).messages, i, (await call('GET', '/cards')).cards, (await call('GET', '/outbox')).letters);
    assert.deepEqual((await see(1)).cards, []);
    const made = await see(3);
    assert.deepEqual(made.cards.map((c) => c.id), [id]);
    assert.equal(made.letters[0].message, 'One\n\nTwo');
    assert.deepEqual((await see(2)).cards, []);
    work = async (say) => { await say('PATCH', `/cards/${id}`, { design: { candles: 4 } }); };
    await call('POST', '/chat', { text: 'Four candles' });
    assert.deepEqual((await see(5)).cards.map((c) => c.id), [id]);
  } finally { await db.close(); }
});
