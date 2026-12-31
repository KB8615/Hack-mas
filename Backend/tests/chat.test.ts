import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseEnv } from 'node:util';
import { configFromEnv } from '../src/config.ts';
import type { Sprite } from '../src/sprite.ts';
import { JUDGE, shop, type Visitor } from './helpers.ts';

const say = async (v: Visitor) => { const r = await v('POST', '/chat', { text: 'hi' }); return r.status === 200 ? 'ok' : `${r.status} ${r.body.error.code}`; };
const said = async (v: Visitor) => (await v('GET', '/chat')).body.messages.length;
const wait = (s: { clock: { now: Date } }, ms: number) => { s.clock.now = new Date(s.clock.now.getTime() + ms); };
const BUSY = '429 chat_busy', MINE = '429 chat_visitor_limit', RESTING = '429 chat_resting';

test('the chat limits fit the free allowance, in the code and in .env.example', () => {
  const need = { APP_SECRET: 'x'.repeat(32), CRON_SECRET: 'y'.repeat(16), OWNER_PASSWORD: 'owner-password', JUDGE_PASSWORD: 'judge-password' };
  const example = parseEnv(readFileSync(new URL('../.env.example', import.meta.url), 'utf8')) as Record<string, string>;
  for (const env of [need, { ...example, ...need }]) {
    const { chatsPerVisitorPerDay, chatsPerDay, chatsPerMinute } = configFromEnv(env).limits;
    assert.deepEqual([chatsPerVisitorPerDay, chatsPerDay, chatsPerMinute], [20, 150, 5]);
  }
});

test('five chats a minute for everyone, even all at once, and a refusal costs nothing', async () => {
  const s = await shop({ limits: { chatsPerVisitorPerDay: 4, chatsPerDay: 9 } });
  const vs = await Promise.all([s.signIn(JUDGE), s.signIn(JUDGE), s.signIn(JUDGE)]);
  const all = await Promise.all([...Array(12).keys()].map((i) => say(vs[i % 3])));
  assert.equal(all.filter((x) => x === 'ok').length, 5);
  assert.equal(all.filter((x) => x === BUSY).length, 7);
  assert.equal((await Promise.all(vs.map(said))).reduce((a, b) => a + b), 10, 'refused messages are not kept');
  // Had refusals counted, everyone's nine would be spent already.
  wait(s, 60_000);
  const more = [];
  for (const v of [...vs, ...vs, ...vs]) more.push(await say(v));
  assert.equal(more.filter((x) => x === 'ok').length, 4);
  assert.ok(more.includes(RESTING));
});

test('the minute slides, so a new clock minute does not let ten through', async () => {
  const s = await shop({ now: '2027-01-04T04:00:58Z' }), v = await s.signIn();
  for (let i = 0; i < 5; i++) assert.equal(await say(v), 'ok');
  wait(s, 4_000); assert.equal(await say(v), BUSY, 'the clock says 04:01, but only 4 seconds have passed');
  wait(s, 55_999); assert.equal(await say(v), BUSY);
  wait(s, 1); assert.equal(await say(v), 'ok');
});

test('a visitor\'s limit and everyone\'s limit are told apart, and win over "busy"', async () => {
  const s = await shop({ limits: { chatsPerVisitorPerDay: 2, chatsPerDay: 3, chatsPerMinute: 3 } });
  const a = await s.signIn(JUDGE), b = await s.signIn(JUDGE);
  assert.deepEqual([await say(a), await say(a), await say(a)], ['ok', 'ok', MINE]);
  assert.deepEqual([await say(b), await say(b)], ['ok', RESTING]);
  assert.equal(await say(a), MINE);
});

test('the chat day starts at midnight Pacific, in winter and in summer', async () => {
  // 8 hours behind UTC in January, 7 in July. Midnight in India is in the middle of both days.
  for (const [before, after] of [['2027-01-04T07:59:59Z', '2027-01-04T08:00:00Z'], ['2027-07-04T06:59:59Z', '2027-07-04T07:00:00Z']]) {
    const s = await shop({ now: before, limits: { chatsPerVisitorPerDay: 1 } }), v = await s.signIn();
    s.clock.now = new Date(Date.parse(before) - 13.5 * 3_600_000); assert.equal(await say(v), 'ok');
    s.clock.now = new Date(before); assert.equal(await say(v), MINE, 'still the same Pacific day');
    s.clock.now = new Date(after); assert.equal(await say(v), 'ok');
  }
});

test('a busy or resting Gemini reaches the site as the same messages, and costs no daily allowance', async () => {
  let mood: 'busy' | 'resting' | 'fine' = 'busy';
  const sprite: Sprite = { chat: async () => (mood === 'fine' ? { text: 'Hello.' } : { unavailable: mood }) };
  const s = await shop({ sprite: () => sprite, limits: { chatsPerVisitorPerDay: 1, chatsPerDay: 1, chatsPerMinute: 3 } }), v = await s.signIn();
  assert.equal(await say(v), BUSY);
  mood = 'resting'; assert.equal(await say(v), RESTING);
  assert.equal(await said(v), 0);
  mood = 'fine'; assert.equal(await say(v), 'ok');
  assert.equal(await say(v), MINE);

  // The model was asked, so the place in the minute stays taken and the Sprite is left alone.
  let asked = 0;
  const t = await shop({ sprite: () => ({ chat: async () => { asked++; return { unavailable: 'busy' }; } }), limits: { chatsPerMinute: 2 } }), w = await t.signIn();
  for (let i = 0; i < 4; i++) assert.equal(await say(w), BUSY);
  assert.equal(asked, 2);
});

test('any other trouble still says Wick has stepped out', async () => {
  const s = await shop({ sprite: () => ({ chat: async () => { throw new Error('x'); } }) });
  assert.equal(await say(await s.signIn()), '503 wick_away');
});
