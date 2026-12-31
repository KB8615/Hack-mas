import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NotSent } from '../src/mailer.ts';
import type { ChatRequest } from '../src/sprite.ts';
import { asha, CRON, JUDGE, letter, shop } from './helpers.ts';

async function withAgent(o: Parameters<typeof shop>[0] = {}) {
  let seen: ChatRequest | undefined;
  const s = await shop({ ...o, sprite: (f) => ({ chat: async (r) => { seen = r; return f.chat(r); } }) });
  const enter = async (v: any) => { await v('POST', '/chat', { text: 'hello' }); const t = seen!.agentToken; return (m: string, p: string, b?: unknown) => s.call(m, `/api${p}`, b, { authorization: `Bearer ${t}` }); };
  return { s, enter, seen: () => seen! };
}

test('the agent sees one visitor, and never an email address', async () => {
  const { s, enter, seen } = await withAgent();
  const a = await s.signIn(JUDGE), b = await s.signIn(JUDGE);
  const A = await letter(a, { message: 'Write to me at secret.person@mail.local.in' }), B = await letter(b);
  await a('POST', `/people/${A.p.id}/notes`, { text: 'New address: asha.new@mail.local.in' });
  const g = await enter(a);
  let all = '';
  for (const p of ['/agent/people', '/agent/upcoming', '/agent/outbox', `/agent/people/${A.p.id}`, `/agent/cards/${A.card.id}`]) { const r = await g('GET', p); assert.equal(r.status, 200, p); all += JSON.stringify(r.body); }
  assert.doesNotMatch(all, /@/);
  assert.match(all, /"hasEmail":true/);
  assert.doesNotMatch(all, new RegExp(B.p.id));
  assert.equal((await g('GET', `/agent/people/${B.p.id}`)).status, 404);
  assert.equal((await g('PATCH', `/agent/cards/${B.card.id}`, { design: { candles: 1 } })).status, 404);
  assert.equal((await g('POST', '/agent/outbox', { personId: B.p.id, subject: 'x', message: 'x' })).status, 404);
  await a('POST', '/chat', { text: 'Send it to someone@mail.local.in please' });
  assert.doesNotMatch(JSON.stringify(seen().messages), /someone@/);
});
test('the agent can draft but cannot approve, send, delete, or set an address', async () => {
  const { s, enter, seen } = await withAgent();
  const v = await s.signIn();
  const { p, card } = await letter(v);
  const g = await enter(v);
  const l = (await g('POST', '/agent/outbox', { personId: p.id, cardId: card.id, subject: 'Hi', message: 'Hello' })).body;
  assert.equal(l.status, 'draft'); assert.equal(l.contentHash, undefined);
  const full = (await v('GET', `/outbox/${l.id}`)).body;
  assert.equal(full.draftedBy, 'agent'); assert.equal(full.recipientEmail, asha.email);
  for (const [m, path, body] of [['POST', `/outbox/${l.id}/approve`, { contentHash: full.contentHash }], ['POST', `/outbox/${l.id}/send`], ['GET', '/people'], ['GET', '/outbox'], ['GET', '/cron/daily']] as const) assert.equal((await g(m, path, body)).status, 401, path);
  for (const path of ['approve', 'send', 'unapprove']) assert.equal((await g('POST', `/agent/outbox/${l.id}/${path}`, {})).status, 404);
  assert.equal((await g('DELETE', `/agent/people/${p.id}`)).status, 405);
  assert.equal((await g('POST', '/agent/outbox', { personId: p.id, subject: 'x', message: 'x', recipientEmail: 'z@mail.local.in' })).status, 422);
  assert.equal((await g('PATCH', `/agent/people/${p.id}`, { email: 'z@mail.local.in' })).status, 422);
  // A session cookie holding an agent token is worthless, and so is the reverse.
  assert.equal((await s.call('GET', '/api/people', undefined, { cookie: `wish=${seen().agentToken}` })).status, 401);
  assert.equal((await s.call('GET', '/api/agent/people', undefined, { authorization: `Bearer ${v.cookie.slice(5)}` })).status, 401);
  // An agent edit after approval cancels it.
  await v('POST', `/outbox/${l.id}/approve`, { contentHash: full.contentHash });
  assert.equal((await g('PATCH', `/agent/outbox/${l.id}`, { message: 'Changed' })).body.status, 'draft');
  s.clock.now = new Date(s.clock.now.getTime() + 16 * 60_000);
  assert.equal((await g('GET', '/agent/people')).status, 401, 'tokens run out');
});
test('chat limits and a sleeping Wick', async () => {
  const s = await shop({ limits: { chatsPerVisitorPerDay: 2 } }), v = await s.signIn(JUDGE);
  assert.match((await v('POST', '/chat', { text: 'who is next?' })).body.text, /Juniper/);
  assert.equal((await v('POST', '/chat', { text: 'make a card' })).body.choices.length, 3);
  assert.equal((await v('POST', '/chat', { text: 'again' })).status, 429);
  assert.equal((await v('GET', '/chat')).body.messages.length, 4);
  const t = await shop({ sprite: (f) => ({ chat: async () => { throw new Error('x'); } }) });
  assert.equal((await (await t.signIn())('POST', '/chat', { text: 'hi' })).status, 503);
});

const daily = (s: any) => s.call('GET', '/api/cron/daily', undefined, { authorization: `Bearer ${CRON}` });
test('daily check: protected, never repeats, and says when nothing is due', async () => {
  const s = await shop({ config: { ownerReminderEmail: 'me@mail.local.in' } }), v = await s.signIn();
  assert.equal((await s.call('GET', '/api/cron/daily')).status, 401);
  assert.equal((await v('GET', '/cron/daily')).status, 401);
  assert.deepEqual((await daily(s)).body, { nothingDue: true, remindersWritten: 0, reminderEmailsSent: 0, problems: 0 });
  await v('POST', '/people', asha); // the 8th; today is Monday the 4th
  const runs = await Promise.all([daily(s), daily(s), daily(s)]);
  assert.equal(runs.reduce((n, r) => n + r.body.remindersWritten, 0), 3);
  assert.equal(s.fake.sent.length, 1);
  assert.equal(s.fake.sent[0].to, 'me@mail.local.in');
  assert.match(s.fake.sent[0].text, /Asha's birthday is on Friday\. Turning 37\. You noted: Likes blueberry cake\./);
  assert.equal((await daily(s)).body.nothingDue, true);
  s.clock.now = new Date('2027-01-08T03:00:00Z');
  assert.equal((await daily(s)).body.remindersWritten, 1);
  assert.equal((await v('GET', '/reminders')).body.reminders[0].title, "Asha's birthday is today");
  assert.equal(s.fake.sent.length, 2);
});
test('daily check: judges get no reminder emails, and old visits are cleared away', async () => {
  const s = await shop({ config: { ownerReminderEmail: 'me@mail.local.in' } });
  await s.signIn(JUDGE);
  await daily(s);
  assert.equal(s.fake.sent.length, 0);
  s.clock.now = new Date(s.clock.now.getTime() + 15 * 86_400_000);
  await daily(s);
  for (const t of ['visitors', 'people', 'cards', 'outbox', 'sessions', 'reminders']) assert.equal((await s.db.query(`select count(*)::int n from ${t}`))[0].n, 0, t);
});
test('daily check: a refused reminder email is tried again next time', async () => {
  let open = false;
  const s = await shop({ config: { ownerReminderEmail: 'me@mail.local.in' }, mailer: (f) => ({ send: async (e) => { if (!open) throw new NotSent('Closed.'); return f.send(e); } }) });
  await (await s.signIn())('POST', '/people', asha);
  assert.equal((await daily(s)).body.problems, 1);
  open = true;
  assert.equal((await daily(s)).body.reminderEmailsSent, 1);
  assert.equal((await daily(s)).body.reminderEmailsSent, 0);
});
