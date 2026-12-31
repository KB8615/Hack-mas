import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asha, JUDGE, letter, OWNER, shop } from './helpers.ts';

test('sign-in: wrong password, cookie flags, tampering, sign-out, expiry', async () => {
  const s = await shop();
  assert.equal((await s.call('GET', '/api/people')).status, 401);
  assert.equal((await s.call('POST', '/api/session', { password: 'nope' })).status, 401);
  const r = await s.call('POST', '/api/session', { password: OWNER });
  assert.match(r.headers.get('set-cookie')!, /HttpOnly; SameSite=Lax/);
  const v = await s.signIn();
  assert.equal((await v('GET', '/me')).body.role, 'owner');
  assert.equal((await s.call('GET', '/api/me', undefined, { cookie: v.cookie.slice(0, -2) + 'zz' })).status, 401);
  assert.equal((await s.call('GET', '/api/me', undefined, { cookie: v.cookie.split('.')[0] })).status, 401);
  assert.equal((await v('DELETE', '/session')).status, 200);
  assert.equal((await v('GET', '/me')).status, 401);
  const w = await s.signIn();
  s.clock.now = new Date(s.clock.now.getTime() + 15 * 86_400_000);
  assert.equal((await w('GET', '/me')).status, 401);
});
test('cookies are Secure in production', async () => {
  const s = await shop({ config: { production: true } });
  assert.match((await s.call('POST', '/api/session', { password: OWNER })).headers.get('set-cookie')!, /^__Host-wish=.*Path=\/.*; Secure$/);
});
test('sign-in attempts are limited per caller, even all at once', async () => {
  const s = await shop();
  const from = (ip: string, password: string) => s.call('POST', '/api/session', { password }, { 'x-real-ip': ip });
  const all = await Promise.all(Array.from({ length: 20 }, () => from('1.1.1.1', 'guess')));
  assert.equal(all.filter((r) => r.status === 401).length, 5);
  assert.equal(all.filter((r) => r.status === 429).length, 15);
  assert.equal((await from('1.1.1.1', OWNER)).status, 429);
  assert.equal((await from('2.2.2.2', OWNER)).status, 201);
  s.clock.now = new Date(s.clock.now.getTime() + 16 * 60_000);
  assert.equal((await from('1.1.1.1', OWNER)).status, 201);
  for (let i = 0; i < 8; i++) assert.equal((await from('1.1.1.1', OWNER)).status, 201);
});
test('requests from other sites cannot change anything', async () => {
  const s = await shop(), v = await s.signIn();
  const h = { host: 'localhost' };
  assert.equal((await v('POST', '/people', asha, { ...h, origin: 'https://evil.test' })).status, 403);
  assert.equal((await v('POST', '/people', asha, { ...h, 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await v('POST', '/people', asha, { ...h, origin: 'http://localhost', 'sec-fetch-site': 'same-origin' })).status, 201);
  assert.equal((await v('POST', '/people', JSON.stringify(asha), { 'content-type': 'text/plain' })).status, 415);
});
test('every judge gets a separate copy of made-up people', async () => {
  const s = await shop();
  const a = await s.signIn(JUDGE), b = await s.signIn(JUDGE), o = await s.signIn(OWNER);
  const A = (await a('GET', '/people')).body.people, B = (await b('GET', '/people')).body.people;
  assert.equal(A.length, 10);
  assert.equal(A.filter((p: any) => B.some((q: any) => q.id === p.id)).length, 0);
  assert.ok(A.every((p: any) => p.email.endsWith('@example.com')));
  assert.equal((await o('GET', '/people')).body.people.length, 0);
  assert.ok((await a('GET', '/reminders')).body.reminders.length >= 3);
  assert.equal((await a('GET', '/upcoming')).body.today.length, 1);
});
test('nobody can read, change, link to or delete another visitor\'s things', async () => {
  const s = await shop();
  const a = await s.signIn(JUDGE), b = await s.signIn(JUDGE);
  const { p, card, l } = await letter(a);
  const mine = await letter(b);
  const note = p.notes[0].id, reminder = (await a('GET', '/reminders')).body.reminders[0].id;
  const tries: [string, string, unknown?][] = [
    ['GET', `/people/${p.id}`], ['PATCH', `/people/${p.id}`, { name: 'X' }], ['DELETE', `/people/${p.id}`],
    ['POST', `/people/${p.id}/notes`, { text: 'x' }], ['PATCH', `/people/${p.id}/notes/${note}`, { text: 'x' }], ['DELETE', `/people/${p.id}/notes/${note}`], ['PATCH', `/people/${mine.p.id}/notes/${note}`, { text: 'x' }],
    ['GET', `/cards/${card.id}`], ['PATCH', `/cards/${card.id}`, { design: { candles: 1 } }], ['DELETE', `/cards/${card.id}`], ['GET', `/cards/${card.id}/card.svg`], ['GET', `/cards/${card.id}/card.png`], ['GET', `/cards/${card.id}/print`],
    ['POST', '/cards', { personId: p.id, design: {} }], ['PATCH', `/cards/${mine.card.id}`, { personId: p.id }],
    ['GET', `/outbox/${l.id}`], ['PATCH', `/outbox/${l.id}`, { subject: 'x' }], ['DELETE', `/outbox/${l.id}`], ['POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash }], ['POST', `/outbox/${l.id}/unapprove`], ['POST', `/outbox/${l.id}/send`],
    ['POST', '/outbox', { personId: p.id, subject: 'x', message: 'x' }], ['POST', '/outbox', { personId: mine.p.id, cardId: card.id, subject: 'x', message: 'x' }], ['PATCH', `/outbox/${mine.l.id}`, { cardId: card.id }],
    ['POST', `/reminders/${reminder}/read`],
  ];
  for (const [m, path, body] of tries) assert.equal((await b(m, path, body)).status, 404, `${m} ${path}`);
  assert.deepEqual((await a('GET', `/people/${p.id}`)).body, p);
  assert.deepEqual((await a('GET', `/cards/${card.id}`)).body, card);
  assert.deepEqual((await a('GET', `/outbox/${l.id}`)).body, l);
  // The database refuses too, even if the code above it were wrong.
  const other = (await s.db.query('select visitor_id from people where id = $1', [mine.p.id]))[0].visitor_id;
  await assert.rejects(s.db.query('update cards set person_id = $1 where visitor_id = $2', [p.id, other]));
});
test('people: create, read, update, delete and bad input', async () => {
  const s = await shop(), v = await s.signIn();
  const p = (await v('POST', '/people', asha)).body;
  assert.equal(p.next.turning, 37); assert.equal(p.next.when, 'on Friday'); assert.equal(p.notes[0].text, 'Likes blueberry cake');
  const q = (await v('PATCH', `/people/${p.id}`, { birthYear: null, email: '' })).body;
  assert.equal(q.next.turning, null); assert.equal(q.email, null); assert.equal(q.name, 'Asha');
  for (const bad of [{ ...asha, birthMonth: 2, birthDay: 30 }, { ...asha, birthMonth: 2, birthDay: 29, birthYear: 2023 }, { ...asha, birthYear: 2028 }, { ...asha, name: '  ' }, { ...asha, email: 'nope' }, { ...asha, email: 'a@b.co\nBcc: c@d.co' }, { ...asha, extra: 1 }])
    assert.equal((await v('POST', '/people', bad)).status, 422, JSON.stringify(bad));
  assert.equal((await v('POST', '/people', { ...asha, birthMonth: 2, birthDay: 29, birthYear: null })).status, 201);
  assert.equal((await v('POST', '/people', '{')).status, 400);
  assert.equal((await v('POST', '/people', { ...asha, name: 'x'.repeat(70_000) })).status, 413);
  const withNote = (await v('POST', `/people/${p.id}/notes`, { text: 'Buy flowers' })).body;
  assert.equal(withNote.notes.length, 2);
  assert.equal((await v('DELETE', `/people/${p.id}/notes/${withNote.notes[1].id}`)).body.notes.length, 1);
  assert.equal((await v('DELETE', `/people/${p.id}`)).status, 200);
  assert.equal((await v('GET', `/people/${p.id}`)).status, 404);
  assert.equal((await v('GET', `/people/not-an-id`)).status, 404);
  assert.equal((await v('PATCH', '/me', { timeZone: 'Mars/Base' })).status, 422);
  assert.equal((await v('PATCH', '/me', { timeZone: 'America/New_York' })).body.today, '2027-01-03');
});
