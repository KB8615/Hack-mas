/**
 * Letters: draft -> approved -> sending -> sent, or failed.
 * The rules live here and in the table's own checks. The AI has no say in them.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { designKey } from './cards.ts';
import type { Config } from './config.ts';
import { giveBack, take, type Db, type Queryable, type Row } from './db.ts';
import { iso, todayIn } from './dates.ts';
import { HttpError, notFound, safeError, sha256 } from './http.ts';
import { emailField, line } from './people.ts';
import { cleanText } from './postcard/options.ts';
import { type Mailer, NotSent } from './mailer.ts';
import { toPng } from './postcard/png.ts';
import { describe, renderCard } from './postcard/render.ts';

const MAX_LETTERS = 300;
const STUCK_AFTER = 10 * 60_000;
const message = z.string().max(4000).transform((s) => cleanText(s, 'paragraphs')).refine((s) => s.length > 0 && s.length <= 2000, { error: 'Please write between 1 and 2,000 characters.' });
const subject = line(120).refine((s) => s.length > 0, { error: 'The letter needs a subject.' });
const agentFields = { subject, message, cardId: z.uuid().nullable() };
export const agentDraft = z.strictObject({ personId: z.uuid(), ...agentFields, cardId: agentFields.cardId.default(null) });
export const agentEdit = z.strictObject(agentFields).partial();
export const personDraft = agentDraft.extend({ recipientEmail: emailField.optional() });
export const personEdit = z.strictObject({ ...agentFields, recipientEmail: emailField }).partial();
export const approval = z.strictObject({ contentHash: z.string().length(64), send: z.boolean().default(false), sendAgain: z.boolean().default(false) });

const JOINED = `select o.*, c.design, p.name as person_name from outbox o
  left join cards c on c.visitor_id = o.visitor_id and c.id = o.card_id
  left join people p on p.visitor_id = o.visitor_id and p.id = o.person_id`;

/** Covers everything the reader will receive: who, subject, words and card. */
export const contentHash = (r: Row) => sha256(JSON.stringify([r.recipient_email, r.subject, r.message, r.card_id, designKey(r.design ?? null)]));

export function showLetter(r: Row) {
  return {
    id: r.id, personId: r.person_id, personName: r.person_name, recipientEmail: r.recipient_email, subject: r.subject, message: r.message,
    cardId: r.card_id, status: r.status, draftedBy: r.drafted_by, contentHash: contentHash(r),
    approvedAt: r.approved_at, sentAt: r.sent_at, problem: r.problem, mayHaveBeenSent: r.uncertain, updatedAt: r.updated_at,
  };
}
export type Letter = ReturnType<typeof showLetter>;

async function row(q: Queryable, visitor: string, id: string, lock = false): Promise<Row> {
  const [r] = await q.query(`${JOINED} where o.visitor_id = $1 and o.id = $2${lock ? ' for update of o' : ''}`, [visitor, id]);
  if (!r) throw notFound('That letter');
  return r;
}
export const getLetter = async (q: Queryable, visitor: string, id: string) => showLetter(await row(q, visitor, id));
export async function listLetters(q: Queryable, visitor: string, now: Date) {
  await markStuck(q, now, visitor);
  return (await q.query(`${JOINED} where o.visitor_id = $1 order by o.created_at desc, o.id`, [visitor])).map(showLetter);
}

/** If the server stopped halfway through a send, we cannot know what happened. Say so, and never retry alone. */
export async function markStuck(q: Queryable, now: Date, visitor?: string) {
  await q.query(`update outbox set status='failed', uncertain=true, problem='The post office lost track of this one. Check whether it arrived before sending again.', updated_at=$1
    where status='sending' and sending_at < $2 and ($3::uuid is null or visitor_id = $3::uuid)`, [now, new Date(now.getTime() - STUCK_AFTER), visitor ?? null]);
}

async function mustOwnCard(q: Queryable, visitor: string, card: string | null | undefined) {
  if (card && !(await q.query('select 1 from cards where visitor_id=$1 and id=$2', [visitor, card])).length) throw notFound('That card');
}

export async function draftLetter(q: Queryable, visitor: string, d: z.output<typeof personDraft>, by: 'person' | 'agent', now: Date): Promise<Letter> {
  const [p] = await q.query('select email from people where visitor_id=$1 and id=$2', [visitor, d.personId]);
  if (!p) throw notFound('That person');
  await mustOwnCard(q, visitor, d.cardId);
  const [{ n }] = await q.query('select count(*)::int as n from outbox where visitor_id = $1', [visitor]);
  if (n >= MAX_LETTERS) throw new HttpError(409, 'full', 'The outbox is full.');
  const id = randomUUID();
  await q.query(`insert into outbox (id, visitor_id, person_id, card_id, recipient_email, subject, message, drafted_by, created_at, updated_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,
    [id, visitor, d.personId, d.cardId, d.recipientEmail ?? p.email, d.subject, d.message, by, now]);
  return getLetter(q, visitor, id);
}

/** Any real change cancels the approval, whoever makes it. */
export async function editLetter(q: Queryable, visitor: string, id: string, e: z.output<typeof personEdit>, now: Date): Promise<Letter> {
  await mustOwnCard(q, visitor, e.cardId);
  const r = await row(q, visitor, id, true);
  if (r.status === 'sending' || r.status === 'sent') throw new HttpError(409, 'already_posted', 'That letter has already left the counter.');
  const next = { recipient_email: e.recipientEmail ?? r.recipient_email, subject: e.subject ?? r.subject, message: e.message ?? r.message, card_id: e.cardId === undefined ? r.card_id : e.cardId };
  if (next.recipient_email === r.recipient_email && next.subject === r.subject && next.message === r.message && next.card_id === r.card_id) return showLetter(r);
  await q.query(`update outbox set recipient_email=$3, subject=$4, message=$5, card_id=$6, status=case when status='failed' then 'failed' else 'draft' end,
      approved_hash=null, approved_at=null, approved_session=null, updated_at=$7 where visitor_id=$1 and id=$2`,
    [visitor, id, next.recipient_email, next.subject, next.message, next.card_id, now]);
  return getLetter(q, visitor, id);
}
export async function removeLetter(q: Queryable, visitor: string, id: string) {
  const r = await row(q, visitor, id, true);
  if (r.status === 'sending' || r.status === 'sent') throw new HttpError(409, 'already_posted', 'That letter has already left the counter.');
  await q.query('delete from outbox where visitor_id=$1 and id=$2', [visitor, id]);
}

const PRETEND = /(^|[.@])(example\.(com|org|net)|example|test|invalid|localhost)$/i;

/**
 * `session` is the signed-in person's session. `seen` is the hash of what was on their
 * screen, so a letter changed a moment earlier cannot be approved unseen. A letter that may
 * already have arrived needs `sendAgain` too, so nobody repeats it without meaning to.
 */
export async function approveLetter(db: Db, visitor: string, session: string, id: string, seen: string, sendAgain: boolean, now: Date): Promise<Letter> {
  await db.tx(async (q) => {
    const r = await row(q, visitor, id, true);
    if (r.status === 'sending' || r.status === 'sent') throw new HttpError(409, 'already_posted', 'That letter has already left the counter.');
    if (!r.recipient_email) throw new HttpError(422, 'no_address', 'This letter needs an email address first.');
    if (PRETEND.test(r.recipient_email)) throw new HttpError(422, 'pretend_address', 'This is a pretend person with a pretend address. Put in an address you can open to try it for real.');
    const hash = contentHash(r);
    if (hash !== seen) throw new HttpError(409, 'letter_changed', 'This letter has changed since you opened it. Please read it again.');
    if (r.uncertain && !sendAgain) throw new HttpError(409, 'may_have_been_sent', 'This letter may already have arrived. Check first, then choose to send it again.');
    await q.query(`update outbox set status='approved', approved_hash=$3, approved_at=$4, approved_session=$5, problem=null, updated_at=$4 where visitor_id=$1 and id=$2`, [visitor, id, hash, now, session]);
  });
  return getLetter(db, visitor, id);
}
export async function unapproveLetter(q: Queryable, visitor: string, id: string, now: Date): Promise<Letter> {
  await q.query(`update outbox set status='draft', approved_hash=null, approved_at=null, approved_session=null, updated_at=$3 where visitor_id=$1 and id=$2 and status='approved'`, [visitor, id, now]);
  return getLetter(q, visitor, id);
}

export async function sendLetter(db: Db, mailer: Mailer, cfg: Config, who: { visitor: string; role: 'owner' | 'judge' }, id: string, now: Date): Promise<Letter> {
  const { visitor, role } = who;
  const day = iso(todayIn(cfg.timeZone, now));
  const later = new Date(now.getTime() + 3 * 86_400_000);
  const allowances: [string, number][] = [[`email:visitor:${visitor}`, cfg.limits.emailsPerVisitorPerDay]];
  if (role === 'judge') allowances.push(['email:judges', cfg.limits.emailsAllJudgesPerDay]);
  allowances.push(['email:all', cfg.limits.emailsPerDay]);

  // Claim it. Only one request can move a letter from approved to sending.
  const claimed = await db.tx(async (q) => {
    const r = await row(q, visitor, id, true);
    if (r.status === 'sent' || r.status === 'sending') throw new HttpError(409, 'already_posted', 'That letter has already left the counter.');
    if (r.status !== 'approved' || !r.approved_session || r.approved_hash !== contentHash(r)) throw new HttpError(409, 'needs_approval', 'Someone needs to read and approve this letter first.');
    for (const [key, cap] of allowances) if (!(await take(q, key, day, cap, later))) throw new HttpError(429, 'email_limit', "That is all the post we can send today. The letter is safe here until tomorrow.");
    await q.query(`update outbox set status='sending', sending_at=$3, sent_design=$4, updated_at=$3 where visitor_id=$1 and id=$2`, [visitor, id, now, r.design ? JSON.stringify(r.design) : null]);
    return r;
  });

  try {
    let card;
    if (claimed.design) {
      const d = claimed.design;
      try { card = { png: toPng(renderCard(d).svg), alt: [describe(d), [d.headline, d.toName].filter(Boolean).join(', '), d.message, d.fromName && `From ${d.fromName}`].filter(Boolean).join(' ') }; }
      catch { throw new NotSent('The card could not be drawn, so nothing was sent.'); }
    }
    await mailer.send({ key: `${id}:${claimed.approved_hash}`, to: claimed.recipient_email, subject: claimed.subject, text: claimed.message, card });
    await db.query(`update outbox set status='sent', sent_at=$3, uncertain=false, problem=null, updated_at=$3 where visitor_id=$1 and id=$2 and approved_hash=$4 and (status='sending' or (status='failed' and uncertain))`, [visitor, id, now, claimed.approved_hash]);
  } catch (e) {
    const certain = e instanceof NotSent;
    if (certain) for (const [key] of allowances) await giveBack(db, key, day);
    await db.query(`update outbox set status='failed', uncertain=$3, problem=$4, updated_at=$5 where visitor_id=$1 and id=$2 and status='sending'`,
      // A doubt from an earlier try stays, even if this try certainly failed.
      [visitor, id, !certain || claimed.uncertain, certain ? e.message + (claimed.uncertain ? ' An earlier try may still have arrived.' : '') : 'We could not confirm that this one was sent. Check whether it arrived before sending again.', now]);
    if (!certain) console.error('A send could not be confirmed:', safeError(e));
  }
  return getLetter(db, visitor, id);
}
