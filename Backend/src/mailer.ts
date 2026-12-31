/**
 * The post van. Sends letters a person approved, and the owner's own reminders.
 * Nothing in here logs addresses, words or credentials, and no error it throws contains them.
 */
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import type { ConnectionOptions } from 'node:tls';
import MailComposer from 'nodemailer/lib/mail-composer';
import SMTPConnection from 'nodemailer/lib/smtp-connection';
import { z } from 'zod';

export interface Email {
  /** The same key means the same letter. It becomes the message's id, which helps an inbox spot a repeat. */
  key: string;
  to: string;
  subject: string;
  text: string;
  card?: { png: Buffer; alt: string };
}
export interface Mailer {
  /**
   * Resolves only once the letter is accepted for delivery. Throws `NotSent` only when
   * certain that nothing went out. Any other error means it may have been sent.
   */
  send(e: Email): Promise<void>;
}
/** Nothing was sent, for certain. The message is safe to show to a person. */
export class NotSent extends Error { override name = 'NotSent'; }
/** The letter was handed over but nobody confirmed it. */
export class MaybeSent extends Error { override name = 'MaybeSent'; }

/** Remembers letters instead of posting them. For tests and local work. */
export class FakeMailer implements Mailer {
  sent: Email[] = [];
  async send(e: Email) { this.sent.push(e); }
}
/** Used when real email is not switched on, so a hosted site can never pretend it sent something. */
export class NoMailer implements Mailer {
  async send() { throw new NotSent('The post van is not connected yet, so nothing was sent.'); }
}

const oneAddress = z.email().max(254);
const CONTROL = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const FILE = 'birthday-card.png', CID = 'birthday-card@make-a-wish';

/** The finished message: plain text, the same words as HTML with the card in place, and the card as a file. */
export async function compose(e: Email, from: string): Promise<Buffer> {
  // Cleaned long before this point. Checked again here because this is the last door.
  if (!oneAddress.safeParse(e.to).success) throw new NotSent('That email address does not look right, so nothing was sent.');
  if (CONTROL.test(e.subject) || !oneAddress.safeParse(from).success) throw new NotSent('The letter could not be addressed safely, so nothing was sent.');
  const words = e.text.split(/\n{2,}/).map((p) => `<p dir="auto" style="margin:0 0 16px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  const picture = e.card ? `<img src="cid:${CID}" width="600" alt="${esc(e.card.alt)}" style="display:block;width:100%;max-width:600px;height:auto;margin:0 0 24px;border:0">` : '';
  const id = createHash('sha256').update(e.key).digest('hex').slice(0, 40);
  const mail = new MailComposer({
    from: { name: 'Make a Wish', address: from },
    to: { name: '', address: e.to },
    subject: e.subject,
    messageId: `<${id}@${from.split('@')[1]}>`,
    text: e.card ? `${e.text}\n\n(Your birthday card is attached: ${FILE})` : e.text,
    html: `<!doctype html><html><head><meta charset="utf-8"><title>${esc(e.subject)}</title></head><body style="margin:0;background:#FFF8EC;color:#2A1B45;font:18px/1.6 Georgia,serif"><div style="max-width:600px;margin:0 auto;padding:24px">${picture}${words}</div></body></html>`,
    attachments: e.card ? [{ filename: FILE, content: e.card.png, contentType: 'image/png', cid: CID, contentDisposition: 'attachment' as const }] : [],
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return mail.compile().build();
}

export interface Post { host: string; port: number; tls?: ConnectionOptions; /** Whole journey, in milliseconds. */ patience?: number }
const GMAIL: Post = { host: 'smtp.gmail.com', port: 465 };

export class GmailMailer implements Mailer {
  private user: string;
  private pass: string;
  private post: Post;
  /** `post` is changed only by tests, to reach a stand-in server on this computer. */
  constructor(user: string, pass: string, post: Post = GMAIL) { this.user = user; this.pass = pass; this.post = post; }

  async send(e: Email): Promise<void> {
    let raw: Buffer;
    try { raw = await compose(e, this.user); } catch (x) { throw x instanceof NotSent ? x : new NotSent('The letter could not be put together, so nothing was sent.'); }

    const patience = this.post.patience ?? 40_000;
    const conn = new SMTPConnection({
      host: this.post.host, port: this.post.port, secure: true, name: '[127.0.0.1]', logger: false,
      connectionTimeout: Math.min(10_000, patience), greetingTimeout: Math.min(10_000, patience), dnsTimeout: Math.min(10_000, patience), socketTimeout: Math.min(25_000, patience),
      tls: { minVersion: 'TLSv1.2', ...this.post.tls },
    });
    // The library starts reading the letter only after the server agrees to take it.
    // Until then, nothing can have been sent.
    let handedOver = false;
    const letter = new Readable({ read() { handedOver = true; this.push(raw); this.push(null); } });

    await new Promise<void>((resolve, reject) => {
      let over = false;
      const finish = (problem?: unknown) => {
        if (over) return;
        over = true;
        clearTimeout(clock);
        if (problem === undefined) { conn.quit(); resolve(); return; }
        conn.close();
        reject(judge(problem, handedOver));
      };
      const clock = setTimeout(() => finish(new Error('too slow')), patience);
      // Stays attached: a late network error must not bring the server down.
      conn.on('error', finish);
      conn.on('end', () => finish(new Error('closed')));
      conn.connect((x) => {
        if (x) return finish(x);
        conn.login({ user: this.user, pass: this.pass }, (y) => {
          if (y) return finish(y);
          if (over) return;
          conn.send({ from: this.user, to: [e.to], size: raw.length }, letter, (z) => finish(z ?? undefined));
        });
      });
    });
  }
}

/** Turns a mail server's failure into one of two honest answers. */
export function judge(problem: unknown, handedOver: boolean): NotSent | MaybeSent {
  const p = (problem ?? {}) as { code?: string; command?: string; responseCode?: number; response?: string };
  const reply = p.responseCode ?? 0;
  const refused = reply >= 400 && reply < 600;
  // After handing the letter over, only the server's own "no" to that letter is proof.
  if (handedOver && !(p.code === 'EMESSAGE' && p.command === 'DATA' && refused)) return new MaybeSent('No confirmation after handing the letter over.');
  if (p.code === 'EAUTH' || p.code === 'ENOAUTH') return new NotSent('Gmail did not accept the post office\'s sign-in, so nothing was sent.');
  if (reply === 421 || reply === 450 || reply === 452 || /\b[45]\.(4\.5|7\.28|2\.1)\b/.test(p.response ?? '')) return new NotSent('Gmail is not taking more post right now, so nothing was sent. Please try again later.');
  if (p.command === 'RCPT TO') return new NotSent('Gmail would not take a letter for that address, so nothing was sent. Please check it.');
  if (refused) return new NotSent('Gmail turned this letter away, so nothing was sent.');
  return new NotSent('We could not reach Gmail, so nothing was sent.');
}

export class SettingsError extends Error {}

/** Real email needs three things on purpose: MAIL_MODE=gmail, the account, and its app password. */
export function chooseMailer(env: Record<string, string | undefined>): Mailer {
  const mode = env.MAIL_MODE || (env.NODE_ENV === 'production' ? 'off' : 'fake');
  // Set by Node's test runner. Tests can never post real letters, whatever else is set.
  if (env.NODE_TEST_CONTEXT) return new FakeMailer();
  if (mode === 'gmail') return gmailFromEnv(env);
  if (mode === 'fake') return env.NODE_ENV === 'production' ? new NoMailer() : new FakeMailer();
  if (mode === 'off') return new NoMailer();
  throw new SettingsError('Backend settings need attention: MAIL_MODE must be gmail, fake or off.');
}
export function gmailFromEnv(env: Record<string, string | undefined>): GmailMailer {
  const user = (env.GMAIL_USER ?? '').trim();
  // Google shows app passwords in groups of four with spaces between.
  const pass = (env.GMAIL_APP_PASSWORD ?? '').replace(/\s+/g, '');
  if (!oneAddress.safeParse(user).success) throw new SettingsError('Backend settings need attention: GMAIL_USER must be the full Gmail address.');
  if (!/^[a-z]{16}$/i.test(pass)) throw new SettingsError('Backend settings need attention: GMAIL_APP_PASSWORD must be the 16-letter app password from Google, not the normal password.');
  return new GmailMailer(user, pass);
}
