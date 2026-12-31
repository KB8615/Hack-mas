/** The real Gmail code, talking to a stand-in mail server on this computer. Nothing leaves it. */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, test } from 'node:test';
import { simpleParser } from 'mailparser';
import { SMTPServer, type SMTPServerOptions } from 'smtp-server';
import { chooseMailer, compose, FakeMailer, GmailMailer, judge, MaybeSent, NoMailer, NotSent, type Email, type Post } from '../src/mailer.ts';
import { renderCard } from '../src/postcard/render.ts';
import { toPng } from '../src/postcard/png.ts';
import { letter, shop } from './helpers.ts';

const USER = 'office@mail.local.in', PASS = 'abcdefghijklmnop', TO = 'reader@mail.local.in';
const png = toPng(renderCard({ toName: 'Asha' }).svg, 300);
const email: Email = { key: 'k1', to: TO, subject: 'Happy birthday, आशा 🎂', text: 'Hello <b>you</b> & "co"\nSecond line\n\nबधाई हो', card: { png, alt: 'A card: "Hi" <there>' } };
const servers: SMTPServer[] = [];
after(() => { for (const s of servers) s.close(); });

const no = (code: number, message: string) => Object.assign(new Error(message), { responseCode: code });
async function office(o: SMTPServerOptions = {}, post: Partial<Post> = {}, pass = PASS) {
  const got: { raw: Buffer; to: string[]; from: string; secure: boolean }[] = [];
  const server = new SMTPServer({
    secure: true, logger: false, closeTimeout: 200, authMethods: ['PLAIN', 'LOGIN'],
    onAuth: (a, _s, done) => (a.username === USER && a.password === PASS ? done(null, { user: USER }) : done(no(535, `5.7.8 Bad password for ${a.username}`))),
    onData: (stream, session, done) => {
      const parts: Buffer[] = [];
      stream.on('data', (c: Buffer) => parts.push(c));
      stream.on('end', () => { got.push({ raw: Buffer.concat(parts), to: session.envelope.rcptTo.map((r) => r.address), from: (session.envelope.mailFrom as any).address, secure: session.secure }); done(); });
    },
    ...o,
  });
  server.on('error', () => {});
  servers.push(server);
  const port = await new Promise<number>((r) => { const s = server.listen(0, '127.0.0.1', () => r((s.address() as any).port)); });
  return { got, server, mailer: new GmailMailer(USER, pass, { host: '127.0.0.1', port, tls: { rejectUnauthorized: false }, patience: 3000, ...post }) };
}
/** Whatever goes wrong, what we keep must not repeat private things. */
function quiet(e: unknown) {
  const all = JSON.stringify(e, Object.getOwnPropertyNames(e as object)) + String((e as Error).cause);
  for (const x of [USER, PASS, TO, 'Hello', 'Bad password']) assert.ok(!all.includes(x), `error repeats ${x}`);
  return true;
}
const certain = (re: RegExp) => (e: unknown) => { assert.ok(e instanceof NotSent, String(e)); assert.match(e.message, re); return quiet(e); };
const doubtful = (e: unknown) => { assert.ok(e instanceof MaybeSent, String(e)); return quiet(e); };

test('the letter arrives with plain text, words in HTML, and the card shown and attached', async () => {
  const { got, mailer } = await office();
  await mailer.send(email);
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].from, got[0].to, got[0].secure], [USER, [TO], true]);
  const m = await simpleParser(got[0].raw, { skipImageLinks: true });
  assert.equal(m.subject, email.subject);
  assert.equal((m.to as any).text, TO); assert.equal(m.from!.value[0].name, 'Make a Wish'); assert.equal(m.cc, undefined); assert.equal(m.bcc, undefined);
  assert.match(m.text!, /Hello <b>you<\/b> & "co"\nSecond line\n\nबधाई हो/);
  const html = m.html as string;
  assert.doesNotMatch(html, /<b>|<there>|<script/);
  assert.match(html, /Hello &#60;b&#62;you/);
  assert.equal(m.attachments.length, 1);
  const a = m.attachments[0];
  assert.equal(a.filename, 'birthday-card.png'); assert.equal(a.contentType, 'image/png'); assert.equal(a.contentDisposition, 'attachment');
  assert.ok(html.includes(`src="cid:${a.cid}"`)); assert.ok(a.content.equals(png));
  // Our computer's name stays out of it, and the same letter keeps the same id.
  assert.match(m.messageId!, /^<[0-9a-f]{40}@mail\.local\.in>$/);
  assert.equal((await simpleParser(await compose({ ...email, text: 'x' }, USER))).messageId, m.messageId);
  await mailer.send({ ...email, card: undefined });
  assert.equal((await simpleParser(got[1].raw)).attachments.length, 0);
});
test('headers cannot be smuggled in', async () => {
  const { got, mailer } = await office();
  for (const bad of [{ to: `${TO}\r\nBcc: x@mail.local.in` }, { to: `${TO}, x@mail.local.in` }, { to: `"A" <${TO}>` }, { to: 'group: a@mail.local.in;' }, { to: '' }, { subject: 'Hi\r\nBcc: x@mail.local.in' }, { subject: 'Hi\nX: y' }, { subject: 'a\u2028b' }, { subject: 'a\u0000b' }])
    await assert.rejects(mailer.send({ ...email, ...bad }), certain(/nothing was sent/));
  assert.equal(got.length, 0);
  await mailer.send({ ...email, text: 'Hi\r\n.\r\nMAIL FROM:<x@mail.local.in>\r\n\r\nBcc: x@mail.local.in' });
  assert.equal(got.length, 1);
  assert.deepEqual(got[0].to, [TO]);
  assert.equal((await simpleParser(got[0].raw)).bcc, undefined);
});
test('certain failures: sign-in, address, full, turned away, unreachable, untrusted', async () => {
  await assert.rejects((await office({}, {}, 'wrongwrongwrongw')).mailer.send(email), certain(/sign-in/));
  await assert.rejects((await office({ onRcptTo: (a, _s, d) => d(no(550, `5.1.1 No such user ${a.address}`)) })).mailer.send(email), certain(/that address/));
  await assert.rejects((await office({ onMailFrom: (_a, _s, d) => d(no(550, '5.4.5 Daily limit exceeded')) })).mailer.send(email), certain(/not taking more post/));
  const refuse = (code: number, m: string): SMTPServerOptions => ({ onData: (s, _x, d) => { s.resume(); s.on('end', () => d(no(code, m))); } });
  await assert.rejects((await office(refuse(552, '5.7.0 Blocked'))).mailer.send(email), certain(/turned this letter away/));
  await assert.rejects((await office(refuse(451, '4.3.0 Try later'))).mailer.send(email), certain(/nothing was sent/));
  await assert.rejects(new GmailMailer(USER, PASS, { host: '127.0.0.1', port: 1, patience: 2000 }).send(email), certain(/could not reach/));
  const plain = await office({}, { tls: {} });
  await assert.rejects(plain.mailer.send(email), certain(/could not reach/), 'a certificate we do not trust gets no password');
  assert.equal(plain.got.length, 0);
});
test('doubtful failures: silence or a dropped line after the letter is handed over', async () => {
  const quietOne = await office({ onData: (s) => { s.resume(); } }, { patience: 700 });
  await assert.rejects(quietOne.mailer.send(email), doubtful);
  let dropped: SMTPServer | undefined;
  const drop = await office({ onData: (s) => { s.resume(); s.on('end', () => { for (const c of (dropped as any).connections) c._socket.destroy(); }); } });
  dropped = drop.server;
  await assert.rejects(drop.mailer.send(email), doubtful);
  // The same silence before the letter is handed over is a certain failure.
  await assert.rejects((await office({ onRcptTo: () => {} }, { patience: 700 })).mailer.send(email), certain(/could not reach/));
});
test('judging: only a clear "no" to the letter itself counts once it is handed over', () => {
  for (const p of [{ code: 'ECONNECTION', command: 'CONN' }, { code: 'ETIMEDOUT', command: 'CONN' }, { code: 'ECONNECTION', command: 'CONN', responseCode: 421 }, { code: 'EMESSAGE', command: 'DATA', responseCode: 354 }, new Error('x'), undefined]) assert.ok(judge(p, true) instanceof MaybeSent);
  assert.ok(judge({ code: 'EMESSAGE', command: 'DATA', responseCode: 550 }, true) instanceof NotSent);
  assert.ok(judge({ code: 'ECONNECTION', command: 'CONN' }, false) instanceof NotSent);
});
test('real email needs a deliberate setting, and tests can never have it', () => {
  const creds = { GMAIL_USER: USER, GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop' };
  assert.ok(process.env.NODE_TEST_CONTEXT, 'the test runner marks itself');
  assert.ok(chooseMailer({ ...process.env, ...creds, MAIL_MODE: 'gmail' }) instanceof FakeMailer);
  assert.ok(chooseMailer({}) instanceof FakeMailer);
  assert.ok(chooseMailer(creds) instanceof FakeMailer, 'credentials alone change nothing');
  assert.ok(chooseMailer({ ...creds, NODE_ENV: 'production' }) instanceof NoMailer);
  assert.ok(chooseMailer({ NODE_ENV: 'production', MAIL_MODE: 'fake' }) instanceof NoMailer);
  assert.ok(chooseMailer({ ...creds, MAIL_MODE: 'gmail' }) instanceof GmailMailer);
  for (const bad of [{ MAIL_MODE: 'gmail' }, { ...creds, MAIL_MODE: 'gmail', GMAIL_APP_PASSWORD: 'my-normal-passw0rd' }, { MAIL_MODE: 'GMAIL!' }]) assert.throws(() => chooseMailer(bad), (e: Error) => !e.message.includes('my-normal') && /settings/.test(e.message));
});
test('whole journey: approve, send over SMTP once, and nothing private in the logs', async (t) => {
  const lines: string[] = [];
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) t.mock.method(console, m, (...a: unknown[]) => { lines.push(a.map(String).join(' ')); });
  const secret = `secret-${randomBytes(4).toString('hex')}`;
  const { got, mailer } = await office();
  const s = await shop({ mailer: () => mailer }), v = await s.signIn();
  const { l } = await letter(v, { recipientEmail: TO, message: secret });
  const all = await Promise.all([1, 2, 3].map(() => v('POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash, send: true })));
  assert.equal(all.filter((r) => r.status === 200 && r.body.status === 'sent').length, 1);
  assert.equal(got.length, 1);
  const silent = await office({ onData: (x) => { x.resume(); } }, { patience: 700 });
  const s2 = await shop({ mailer: () => silent.mailer }), v2 = await s2.signIn();
  const b = (await letter(v2, { recipientEmail: TO, message: secret })).l;
  const r = (await v2('POST', `/outbox/${b.id}/approve`, { contentHash: b.contentHash, send: true })).body;
  assert.equal(r.status, 'failed'); assert.equal(r.mayHaveBeenSent, true);
  assert.ok(lines.length > 0, 'the doubt itself is logged');
  for (const x of [TO, USER, PASS, secret]) assert.ok(!lines.join('\n').includes(x));
});
