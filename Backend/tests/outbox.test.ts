import assert from 'node:assert/strict';
import { test } from 'node:test';
import { simpleParser } from 'mailparser';
import { compose, NotSent } from '../src/mailer.ts';
import { asha, JUDGE, letter, shop } from './helpers.ts';

test('a letter goes out only after approval, once, with its card', async () => {
  const s = await shop(), v = await s.signIn();
  const { l } = await letter(v);
  assert.equal(l.status, 'draft');
  assert.equal((await v('POST', `/outbox/${l.id}/send`)).body.error.code, 'needs_approval');
  assert.equal((await v('POST', `/outbox/${l.id}/approve`, {})).status, 422);
  assert.equal((await v('POST', `/outbox/${l.id}/approve`, { contentHash: '0'.repeat(64) })).body.error.code, 'letter_changed');
  assert.equal((await v('POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash })).body.status, 'approved');
  assert.equal(s.fake.sent.length, 0);
  const sent = (await v('POST', `/outbox/${l.id}/send`)).body;
  assert.equal(sent.status, 'sent');
  assert.equal(s.fake.sent.length, 1);
  assert.equal(s.fake.sent[0].to, asha.email);
  assert.equal(s.fake.sent[0].card!.png.subarray(1, 4).toString(), 'PNG');
  assert.match(s.fake.sent[0].card!.alt, /Happy birthday, Asha/);
  assert.equal((await v('POST', `/outbox/${l.id}/send`)).status, 409);
  assert.equal((await v('POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash, send: true })).status, 409);
  assert.equal((await v('PATCH', `/outbox/${l.id}`, { subject: 'x' })).status, 409);
  assert.equal(s.fake.sent.length, 1);
});
test('changing the recipient, subject, message or card cancels approval', async () => {
  const s = await shop(), v = await s.signIn();
  const { p, card, l } = await letter(v);
  const other = (await v('POST', '/cards', { personId: p.id, design: { candles: 9 } })).body;
  const edits: [string, string, object][] = [
    ['PATCH', `/outbox/${l.id}`, { recipientEmail: 'new@mail.local.in' }], ['PATCH', `/outbox/${l.id}`, { subject: 'New' }],
    ['PATCH', `/outbox/${l.id}`, { message: 'New' }], ['PATCH', `/cards/${card.id}`, { design: { candles: 7 } }],
    ['PATCH', `/outbox/${l.id}`, { cardId: other.id }], ['PATCH', `/outbox/${l.id}`, { cardId: null }],
  ];
  for (const [m, path, body] of edits) {
    const seen = (await v('GET', `/outbox/${l.id}`)).body;
    assert.equal((await v('POST', `/outbox/${l.id}/approve`, { contentHash: seen.contentHash })).body.status, 'approved');
    assert.equal((await v(m, path, body)).status, 200);
    const after = (await v('GET', `/outbox/${l.id}`)).body;
    assert.equal(after.status, 'draft', JSON.stringify(body)); assert.equal(after.approvedAt, null);
    assert.equal((await v('POST', `/outbox/${l.id}/send`)).status, 409);
    assert.equal((await v('POST', `/outbox/${l.id}/approve`, { contentHash: seen.contentHash, send: true })).body.error.code, 'letter_changed');
  }
  // Deleting the card counts as a change; saving the same words does not.
  await v('PATCH', `/outbox/${l.id}`, { cardId: other.id });
  let seen = (await v('GET', `/outbox/${l.id}`)).body;
  await v('POST', `/outbox/${l.id}/approve`, { contentHash: seen.contentHash });
  assert.equal((await v('PATCH', `/outbox/${l.id}`, { subject: seen.subject })).body.status, 'approved');
  await v('DELETE', `/cards/${other.id}`);
  assert.equal((await v('GET', `/outbox/${l.id}`)).body.status, 'draft');
  assert.equal(s.fake.sent.length, 0);
});
test('even a tampered row is not sent if it differs from what was approved', async () => {
  const s = await shop(), v = await s.signIn();
  const { l } = await letter(v);
  await v('POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash });
  await s.db.query(`update outbox set recipient_email = 'thief@mail.local.in' where id = $1`, [l.id]);
  assert.equal((await v('POST', `/outbox/${l.id}/send`)).status, 409);
  await assert.rejects(s.db.query(`update outbox set status='sending', approved_session=null where id=$1`, [l.id]));
  assert.equal(s.fake.sent.length, 0);
});
test('ten sends at once deliver one email', async () => {
  const s = await shop({ mailer: (f) => ({ send: async (e) => { await new Promise((r) => setTimeout(r, 30)); return f.send(e); } }) });
  const v = await s.signIn();
  const { l } = await letter(v);
  await v('POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash });
  const all = await Promise.all(Array.from({ length: 10 }, () => v('POST', `/outbox/${l.id}/send`)));
  assert.equal(all.filter((r) => r.status === 200).length, 1);
  assert.equal(s.fake.sent.length, 1);
});
test('failures: certain ones can be retried, doubtful ones say so and keep the same key', async () => {
  let mode: 'refuse' | 'vanish' | 'ok' = 'refuse';
  const keys: string[] = [];
  const s = await shop({ limits: { emailsPerVisitorPerDay: 2 }, mailer: (f) => ({ send: async (e) => { keys.push(e.key); if (mode === 'refuse') throw new NotSent('Closed.'); if (mode === 'vanish') throw new Error('timeout'); return f.send(e); } }) });
  const v = await s.signIn();
  const { l } = await letter(v);
  const go = async (more = {}) => (await v('POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash, send: true, ...more })).body;
  for (let i = 0; i < 3; i++) { const r = await go(); assert.equal(r.status, 'failed'); assert.equal(r.mayHaveBeenSent, false); }
  mode = 'vanish';
  const r = await go();
  assert.equal(r.status, 'failed'); assert.equal(r.mayHaveBeenSent, true);
  assert.equal((await v('POST', `/outbox/${l.id}/send`)).status, 409, 'a retry needs a fresh approval');
  mode = 'ok';
  assert.equal((await go()).error.code, 'may_have_been_sent', 'and a clear decision to send again');
  // Editing it, or a certain failure later, does not erase the doubt.
  await v('PATCH', `/outbox/${l.id}`, { subject: 'Other' });
  await v('PATCH', `/outbox/${l.id}`, { subject: l.subject });
  assert.equal((await go()).error.code, 'may_have_been_sent');
  mode = 'refuse';
  const again = await go({ sendAgain: true });
  assert.equal(again.mayHaveBeenSent, true); assert.match(again.problem, /earlier try/);
  mode = 'ok';
  const done = await go({ sendAgain: true });
  assert.equal(done.status, 'sent'); assert.equal(done.mayHaveBeenSent, false);
  assert.equal(new Set(keys).size, 1);
});
test('a send interrupted by a crash is flagged, never repeated', async () => {
  const s = await shop(), v = await s.signIn();
  const { l } = await letter(v);
  await v('POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash });
  await s.db.query(`update outbox set status='sending', sending_at=$2 where id=$1`, [l.id, s.clock.now]);
  assert.equal((await v('GET', '/outbox')).body.letters[0].status, 'sending');
  s.clock.now = new Date(s.clock.now.getTime() + 11 * 60_000);
  const after = (await v('GET', '/outbox')).body.letters[0];
  assert.equal(after.status, 'failed'); assert.equal(after.mayHaveBeenSent, true);
  assert.equal(s.fake.sent.length, 0);
});
test('daily caps: per visitor, across judges, and for everyone', async () => {
  const s = await shop({ limits: { emailsPerVisitorPerDay: 2, emailsAllJudgesPerDay: 3, emailsPerDay: 4 } });
  const post = async (v: any) => { const { l } = await letter(v); const r = await v('POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash, send: true }); return r.status === 200 ? r.body.status : r.body.error.code; };
  const a = await s.signIn(JUDGE), b = await s.signIn(JUDGE), o = await s.signIn();
  assert.deepEqual([await post(a), await post(a), await post(a)], ['sent', 'sent', 'email_limit']);
  assert.deepEqual([await post(b), await post(b)], ['sent', 'email_limit']);
  assert.deepEqual([await post(o), await post(o)], ['sent', 'email_limit'], 'refused judge tries did not eat the owner\'s share');
  assert.equal(s.fake.sent.length, 4);
  s.clock.now = new Date(s.clock.now.getTime() + 86_400_000);
  assert.equal(await post(a), 'sent');
});
test('pretend addresses and missing addresses cannot be approved', async () => {
  const s = await shop(), v = await s.signIn(JUDGE);
  const seeded = (await v('GET', '/outbox')).body.letters[0];
  assert.equal((await v('POST', `/outbox/${seeded.id}/approve`, { contentHash: seeded.contentHash })).body.error.code, 'pretend_address');
  const p = (await v('POST', '/people', { ...asha, email: null })).body;
  const l = (await v('POST', '/outbox', { personId: p.id, subject: 'x', message: 'y' })).body;
  assert.equal((await v('POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash })).body.error.code, 'no_address');
  assert.equal((await v('PATCH', `/outbox/${l.id}`, { subject: 'a\r\nBcc: b@c.de' })).body.subject, 'a Bcc: b@c.de');
});

test('letters keep their paragraphs, from people and from the agent, all the way into the email', async () => {
  const messy = '  Dear Asha,  \r\n \t \r\n\r\n\r\nHave a   lovely day.\nEat cake.\n\nLove,\nLata \n\n ', tidy = 'Dear Asha,\n\nHave a lovely day.\nEat cake.\n\nLove,\nLata';
  let token = '';
  const s = await shop({ sprite: (f) => ({ chat: (r) => { token = r.agentToken; return f.chat(r); } }) }), v = await s.signIn();
  const { l, p } = await letter(v, { subject: 'Happy\n\nbirthday', message: messy });
  assert.deepEqual([l.message, l.subject], [tidy, 'Happy birthday']);
  assert.equal((await v('PATCH', `/outbox/${l.id}`, { message: `${messy}!` })).body.message, `${tidy}\n\n!`);
  await v('POST', '/chat', { text: 'hi' });
  const as = { authorization: `Bearer ${token}` };
  const g = (await s.call('POST', '/api/agent/outbox', { personId: p.id, subject: 'Hi', message: messy }, as)).body;
  assert.equal(g.message, tidy);
  assert.equal((await s.call('PATCH', `/api/agent/outbox/${g.id}`, { message: 'A\n\n\n\nB' }, as)).body.message, 'A\n\nB');
  const full = (await v('PATCH', `/outbox/${g.id}`, { message: messy })).body;
  assert.equal((await v('POST', `/outbox/${g.id}/approve`, { contentHash: full.contentHash, send: true })).body.status, 'sent');
  const mail = await simpleParser(await compose(s.fake.sent.at(-1)!, 'wick@mail.local.in'));
  assert.equal(mail.text!.trim(), tidy);
  assert.equal((String(mail.html).match(/<p /g) ?? []).length, 3);
  assert.match(String(mail.html), /Have a lovely day\.<br>Eat cake\.<\/p>/);
});
