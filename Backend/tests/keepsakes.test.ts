import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { RealSprite } from '../src/real-sprite.ts';
import type { KeepsakeBox } from '../src/sprite.ts';
import { JUDGE, letter, shop } from './helpers.ts';

/** A pretend real box that counts how often the Sprite would have been woken. */
function counted(over: Partial<KeepsakeBox> = {}) {
  const calls: unknown[][] = [];
  const note = <T>(...what: unknown[]) => (answer: T) => { calls.push(what); return answer; };
  const box: KeepsakeBox = {
    practice: false,
    keepsakes: async (t) => note<{ lists: string[]; cards: { person: string; files: string[] }[] }>('look', t)({ lists: ['a.txt'], cards: [{ person: 'Asha', files: ['b.png'] }] }),
    keepList: async (t, name, text) => note<{ name: string }>('list', t, name, text)({ name: `${name}.txt` }),
    keepCard: async (t, id) => note<{ name: string; alreadyKept: boolean }>('card', t, id)({ name: 'c.png', alreadyKept: calls.length > 0 }),
    ...over,
  };
  return { box, calls };
}
const code = (r: { status: number; body: any }) => `${r.status} ${r.body.error?.code ?? 'ok'}`;

test('the three keepsake routes, with a fresh token for this visitor', async () => {
  const { box, calls } = counted(), s = await shop({ box }), v = await s.signIn(), { card } = await letter(v);
  let r = await v('POST', '/keepsakes/cards', { cardId: card.id });
  assert.equal(r.status, 201); assert.deepEqual(r.body, { name: 'c.png', alreadyKept: false, practice: false });
  r = await v('POST', '/keepsakes/cards', { cardId: card.id });
  assert.equal(r.status, 200); assert.equal(r.body.alreadyKept, true);
  const text = 'Asha, 8 January\r\n\r\n\tलता, 3 March\n';
  r = await v('POST', '/keepsakes/lists', { name: ' Family  list ', text });
  assert.equal(r.status, 201); assert.deepEqual(r.body, { name: 'Family list.txt', practice: false });
  assert.deepEqual(calls[2].slice(2), ['Family list', text], 'the list itself is not tidied');
  r = await v('GET', '/keepsakes');
  assert.equal(r.status, 200); assert.deepEqual(r.body, { lists: ['a.txt'], cards: [{ person: 'Asha', files: ['b.png'] }], practice: false });
  const [{ id }] = await s.db.query('select id from visitors');
  for (const c of calls) {
    assert.equal(String(c[1]).split('~')[0], id);
    assert.equal((await s.call('GET', '/api/agent/people', undefined, { authorization: `Bearer ${c[1]}` })).status, 200);
  }
  assert.equal((await s.call('GET', '/api/keepsakes')).status, 401);
  assert.equal((await s.call('GET', '/api/keepsakes', undefined, { authorization: `Bearer ${calls[0][1]}` })).status, 401, 'the agent cannot use this door');
  assert.equal((await v('POST', '/keepsakes/cards', { cardId: card.id }, { origin: 'https://elsewhere.example' })).status, 403);
});

test('a visitor cannot keep or fetch another\'s card, and trying wakes nobody', async () => {
  const { box, calls } = counted(), s = await shop({ box, limits: { keepsakesPerVisitorPerDay: 1 } });
  const a = await s.signIn(JUDGE), b = await s.signIn(JUDGE), A = await letter(a), B = await letter(b);
  assert.equal(code(await b('POST', '/keepsakes/cards', { cardId: A.card.id })), '404 not_found');
  assert.equal(calls.length, 0);
  assert.equal(code(await b('POST', '/keepsakes/cards', { cardId: B.card.id })), '201 ok', 'and it used up no allowance');

  const token = calls[0][1] as string, as = { authorization: `Bearer ${token}` };
  const own = await s.call('GET', `/api/agent/cards/${B.card.id}/card.png`, undefined, as);
  assert.equal(own.status, 200); assert.equal(own.headers.get('content-type'), 'image/png');
  assert.deepEqual(own.body, (await b('GET', `/cards/${B.card.id}/card.png`)).body);
  assert.equal((await s.call('GET', `/api/agent/cards/${A.card.id}/card.png`, undefined, as)).status, 404);
  assert.equal((await s.call('GET', `/api/agent/cards/${B.card.id}/card.png`)).status, 401);
  s.clock.now = new Date(s.clock.now.getTime() + 16 * 60_000);
  assert.equal((await s.call('GET', `/api/agent/cards/${B.card.id}/card.png`, undefined, as)).status, 401);
});

test('unreadable lists are refused before anything is spent', async () => {
  const { box, calls } = counted(), s = await shop({ box, limits: { keepsakesPerVisitorPerDay: 1 } }), v = await s.signIn();
  const send = (name: unknown, text: unknown) => v('POST', '/keepsakes/lists', { name, text });
  for (const [name, text] of [['', 'x'], ['x', ''], ['x', ' \n '], ['x', 'a\u0000b'], ['x', 'a'.repeat(30_001)], ['x', 'é'.repeat(15_001)], ['x', 7], ['x'.repeat(121), 'x']]) assert.equal(code(await send(name, text)), '422 invalid', String(name).slice(0, 9));
  assert.equal(code(await send('x', 'a'.repeat(70_000))), '413 too_big');
  assert.equal(code(await v('POST', '/keepsakes/cards', { cardId: 'nonsense' })), '422 invalid');
  assert.equal(calls.length, 0);
  // The longest list, where every character needs two bytes in JSON, still fits through the door.
  assert.equal(code(await send('x'.repeat(120), 'a' + '\n'.repeat(29_999))), '201 ok');
});

test('limits: per visitor and for everyone, even all at once', async () => {
  const { box, calls } = counted(), s = await shop({ box, limits: { keepsakesPerVisitorPerDay: 4, keepsakesPerDay: 6 } });
  const a = await s.signIn(JUDGE), b = await s.signIn(JUDGE);
  const first = (await Promise.all(Array.from({ length: 10 }, () => a('GET', '/keepsakes')))).map(code);
  assert.deepEqual([first.filter((x) => x === '200 ok').length, first.filter((x) => x === '429 box_visitor_limit').length], [4, 6]);
  const then = (await Promise.all(Array.from({ length: 4 }, () => b('GET', '/keepsakes')))).map(code);
  assert.deepEqual([then.filter((x) => x === '200 ok').length, then.filter((x) => x === '429 box_resting').length], [2, 2]);
  assert.equal(calls.length, 6);
  s.clock.now = new Date(s.clock.now.getTime() + 86_400_000);
  assert.equal(code(await a('GET', '/keepsakes')), '200 ok');
});

test('no Sprite, and a Sprite in trouble, are told apart and never look like success', async () => {
  const none = await shop({ box: null }), v = await none.signIn(), { card } = await letter(v);
  for (const r of [await v('GET', '/keepsakes'), await v('POST', '/keepsakes/lists', { name: 'x', text: 'x' }), await v('POST', '/keepsakes/cards', { cardId: card.id })]) assert.equal(code(r), '503 box_not_connected');

  let answer = [502, '{"error":"not available"}'] as [number, string];
  const sprite = createServer((_q, r) => { r.writeHead(answer[0], { 'content-type': 'application/json' }); r.end(answer[1]); });
  await new Promise<void>((r) => sprite.listen(0, '127.0.0.1', r));
  const logs: string[] = [], real = console.error;
  console.error = (...x) => { logs.push(x.join(' ')); };
  try {
    const s = await shop({ box: new RealSprite(`http://127.0.0.1:${(sprite.address() as AddressInfo).port}`, 'pretend') }), w = await s.signIn(), mine = await letter(w);
    const all = async () => [await w('GET', '/keepsakes'), await w('POST', '/keepsakes/lists', { name: 'Secret name', text: 'Secret words' }), await w('POST', '/keepsakes/cards', { cardId: mine.card.id })].map(code);
    const trouble = Array(3).fill('502 box_trouble');
    assert.deepEqual(await all(), trouble);
    answer = [404, '{}']; assert.deepEqual(await all(), trouble);
    answer = [200, '{"ok":true}']; assert.deepEqual(await all(), trouble, 'an answer that makes no sense is not success');
    answer = [200, 'hello']; assert.deepEqual(await all(), trouble);
    sprite.closeAllConnections(); await new Promise((r) => sprite.close(r));
    assert.deepEqual(await all(), trouble);
  } finally { console.error = real; sprite.close(); }
  assert.doesNotMatch(logs.join('\n'), /Secret/);
});

test('the practice box says so, and keeps each visitor apart', async () => {
  const s = await shop(), a = await s.signIn(JUDGE), b = await s.signIn(JUDGE), { card } = await letter(a);
  const one = (await a('POST', '/keepsakes/cards', { cardId: card.id })).body, two = await a('POST', '/keepsakes/cards', { cardId: card.id });
  assert.match(one.name, /^Card for Asha [0-9a-f]{8}\.png$/);
  assert.deepEqual([one.alreadyKept, one.practice, two.status, two.body.alreadyKept], [false, true, 200, true]);
  assert.deepEqual((await a('POST', '/keepsakes/lists', { name: 'Family', text: 'x' })).body, { name: 'Family.txt', practice: true });
  assert.deepEqual((await a('GET', '/keepsakes')).body, { lists: ['Family.txt'], cards: [{ person: 'Asha', files: [one.name] }], practice: true });
  assert.deepEqual((await b('GET', '/keepsakes')).body, { lists: [], cards: [], practice: true });
});

test('a chat reply names the card Wick just made, and only then', async () => {
  let make = false;
  const s = await shop({ sprite: () => ({ chat: async ({ agentToken }) => {
    s.clock.now = new Date(s.clock.now.getTime() + 1000);
    if (make) await s.call('POST', '/api/agent/cards', { design: {} }, { authorization: `Bearer ${agentToken}` });
    return { text: 'Hello.' };
  } }) }), v = await s.signIn();
  await letter(v);
  s.clock.now = new Date(s.clock.now.getTime() + 1000);
  assert.equal((await v('POST', '/chat', { text: 'hi' })).body.cardId, undefined);
  make = true;
  const { cardId } = (await v('POST', '/chat', { text: 'a card' })).body;
  assert.equal(cardId, (await v('GET', '/cards')).body.cards[0].id);
});
