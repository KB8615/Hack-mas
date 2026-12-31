import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Queryable, Row } from './db.ts';
import { check, HttpError, notFound, sha256 } from './http.ts';
import { designSchema, type Design } from './postcard/options.ts';

const MAX_CARDS = 300;
export const newCard = z.strictObject({ personId: z.uuid().nullable().default(null), design: designSchema });
/** A card edit may name only the choices that change. The result is checked as a whole. */
export const editCard = z.strictObject({ personId: z.uuid().nullable().optional(), design: z.record(z.string(), z.unknown()).optional() });

export const showCard = (r: Row) => ({ id: r.id, personId: r.person_id, design: r.design as Design, updatedAt: r.updated_at });

async function mustOwnPerson(q: Queryable, visitor: string, person: string | null | undefined) {
  if (person && !(await q.query('select 1 from people where visitor_id=$1 and id=$2', [visitor, person])).length) throw notFound('That person');
}
export async function getCard(q: Queryable, visitor: string, id: string) {
  const [r] = await q.query('select * from cards where visitor_id = $1 and id = $2', [visitor, id]);
  if (!r) throw notFound('That card');
  return showCard(r);
}
export async function addCard(q: Queryable, visitor: string, c: z.output<typeof newCard>, now: Date) {
  await mustOwnPerson(q, visitor, c.personId);
  const [{ n }] = await q.query('select count(*)::int as n from cards where visitor_id = $1', [visitor]);
  if (n >= MAX_CARDS) throw new HttpError(409, 'full', 'The card drawer is full.');
  const id = randomUUID();
  await q.query('insert into cards (id, visitor_id, person_id, design, created_at, updated_at) values ($1,$2,$3,$4,$5,$5)', [id, visitor, c.personId, JSON.stringify(c.design), now]);
  return getCard(q, visitor, id);
}
export async function changeCard(q: Queryable, visitor: string, id: string, e: z.output<typeof editCard>, now: Date) {
  await mustOwnPerson(q, visitor, e.personId);
  const [r] = await q.query('select * from cards where visitor_id=$1 and id=$2 for update', [visitor, id]);
  if (!r) throw notFound('That card');
  const design = e.design ? check(designSchema, { ...r.design, ...e.design }) : r.design;
  await q.query('update cards set design=$3, person_id=$4, updated_at=$5 where visitor_id=$1 and id=$2', [visitor, id, JSON.stringify(design), e.personId === undefined ? r.person_id : e.personId, now]);
  if (designKey(design) !== designKey(r.design)) await cancelApprovals(q, visitor, id, now);
  return getCard(q, visitor, id);
}
export async function removeCard(q: Queryable, visitor: string, id: string, now: Date) {
  await cancelApprovals(q, visitor, id, now);
  if (!(await q.query('delete from cards where visitor_id=$1 and id=$2 returning id', [visitor, id])).length) throw notFound('That card');
}
const cancelApprovals = (q: Queryable, visitor: string, card: string, now: Date) =>
  q.query(`update outbox set status='draft', approved_hash=null, approved_at=null, approved_session=null, updated_at=$3 where visitor_id=$1 and card_id=$2 and status='approved'`, [visitor, card, now]);

/** The same for the same design, whatever order the database returns its fields in. */
export const designKey = (d: Design | null) => (d ? sha256(JSON.stringify(Object.entries(d).sort(([a], [b]) => (a < b ? -1 : 1)))) : '');
