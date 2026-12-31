/** The hosted-Postgres path, using the real `pg` driver over a socket. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { configFromEnv } from '../src/config.ts';
import { openHostedDb } from '../src/db.ts';
import { JUDGE, letter, shop } from './helpers.ts';

test('the same schema and flow work through a connection string', async () => {
  const server = new PGLiteSocketServer({ db: await PGlite.create(), port: 0, host: '127.0.0.1' });
  await server.start();
  const port = (server as any).server?.address()?.port;
  const url = `postgres://postgres:postgres@127.0.0.1:${port}/postgres`;
  const db = await openHostedDb(url, 1);
  try {
    const s = await shop({ db }), v = await s.signIn(JUDGE);
    const { l } = await letter(v);
    assert.equal((await v('POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash, send: true })).body.status, 'sent');
    assert.equal((await v('GET', '/people')).body.people.length, 11);
    await assert.rejects(db.tx(async (q) => { await q.query('delete from people'); throw new Error('undo'); }));
    assert.equal((await v('GET', '/people')).body.people.length, 11);
  } finally { await db.close(); await server.stop(); }
});
test('settings are checked at the start', () => {
  assert.throws(() => configFromEnv({}), /APP_SECRET.*OWNER_PASSWORD.*JUDGE_PASSWORD.*CRON_SECRET/);
  const same = 'the-same-password';
  assert.throws(() => configFromEnv({ APP_SECRET: 'x'.repeat(32), CRON_SECRET: 'y'.repeat(16), OWNER_PASSWORD: same, JUDGE_PASSWORD: same }), /different/);
});
