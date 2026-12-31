import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Queryable, Row } from './db.ts';
import { daysInMonth, iso, nextBirthday, sayWhen, weekdayName, type Day } from './dates.ts';
import { HttpError, notFound } from './http.ts';
import { cleanText } from './postcard/options.ts';

export const line = (max: number) => z.string().max(max * 4).transform((s) => cleanText(s)).refine((s) => s.length <= max, { error: `Please keep this to ${max} characters.` });
const noteText = line(300).refine((s) => s.length > 0, { error: 'A note needs some words.' });
export const emailField = z.string().trim().max(254).pipe(z.email());
const fields = {
  name: line(80).refine((s) => s.length > 0, { error: 'Who is it for? Please add a name.' }),
  relationship: line(60),
  email: z.union([z.literal('').transform(() => null), z.null(), emailField]),
  birthMonth: z.int().min(1).max(12),
  birthDay: z.int().min(1).max(31),
  birthYear: z.int().min(1900).max(2200).nullable(),
};
export const newPerson = z.strictObject({ ...fields, relationship: fields.relationship.default(''), email: fields.email.default(null), birthYear: fields.birthYear.default(null), notes: z.array(noteText).max(20).default([]) });
export const editPerson = z.strictObject(fields).partial();
export const newNote = z.strictObject({ text: noteText });

const MAX_PEOPLE = 500, MAX_NOTES = 50;

function checkDate(m: number, d: number, y: number | null, today: Day) {
  const bad = (message: string) => new HttpError(422, 'invalid', 'Some details need another look.', { fields: [{ path: 'birthDay', message }] });
  if (d > daysInMonth(m, y ?? undefined)) throw bad('That date does not exist.');
  if (y !== null && iso({ y, m, d }) > iso(today)) throw bad('That birthday is in the future.');
}

export interface Person {
  id: string; name: string; relationship: string; email: string | null;
  birthMonth: number; birthDay: number; birthYear: number | null;
  notes: { id: string; text: string }[];
  next: { date: string; weekday: string; inDays: number; when: string; turning: number | null };
}

function shape(r: Row, notes: Row[], today: Day): Person {
  const n = nextBirthday(r.birth_month, r.birth_day, today);
  return {
    id: r.id, name: r.name, relationship: r.relationship, email: r.email,
    birthMonth: r.birth_month, birthDay: r.birth_day, birthYear: r.birth_year,
    notes: notes.filter((x) => x.person_id === r.id).map((x) => ({ id: x.id, text: x.body })),
    next: { date: iso(n.on), weekday: weekdayName(n.on), inDays: n.inDays, when: sayWhen(n.on, today), turning: r.birth_year === null ? null : n.on.y - r.birth_year },
  };
}

/** Soonest birthday first. */
export async function listPeople(q: Queryable, visitor: string, today: Day): Promise<Person[]> {
  const rows = await q.query('select * from people where visitor_id = $1', [visitor]);
  const notes = await q.query('select * from notes where visitor_id = $1 order by created_at, id', [visitor]);
  return rows.map((r) => shape(r, notes, today)).sort((a, b) => a.next.inDays - b.next.inDays || a.name.localeCompare(b.name));
}
export async function getPerson(q: Queryable, visitor: string, id: string, today: Day): Promise<Person> {
  const [r] = await q.query('select * from people where visitor_id = $1 and id = $2', [visitor, id]);
  if (!r) throw notFound('That person');
  return shape(r, await q.query('select * from notes where visitor_id = $1 and person_id = $2 order by created_at, id', [visitor, id]), today);
}
export async function addPerson(q: Queryable, visitor: string, p: z.output<typeof newPerson>, today: Day, now: Date): Promise<string> {
  checkDate(p.birthMonth, p.birthDay, p.birthYear, today);
  const [{ n }] = await q.query('select count(*)::int as n from people where visitor_id = $1', [visitor]);
  if (n >= MAX_PEOPLE) throw new HttpError(409, 'full', 'The address book is full.');
  const id = randomUUID();
  await q.query('insert into people (id, visitor_id, name, relationship, email, birth_month, birth_day, birth_year, created_at, updated_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)',
    [id, visitor, p.name, p.relationship, p.email, p.birthMonth, p.birthDay, p.birthYear, now]);
  for (const [i, text] of p.notes.entries()) await insertNote(q, visitor, id, text, new Date(now.getTime() + i));
  return id;
}
export async function changePerson(q: Queryable, visitor: string, id: string, e: z.output<typeof editPerson>, today: Day, now: Date) {
  const [r] = await q.query('select * from people where visitor_id = $1 and id = $2 for update', [visitor, id]);
  if (!r) throw notFound('That person');
  const pick = <T>(v: T | undefined, old: T) => (v === undefined ? old : v);
  const m = pick(e.birthMonth, r.birth_month), d = pick(e.birthDay, r.birth_day), y = pick(e.birthYear, r.birth_year);
  checkDate(m, d, y, today);
  await q.query('update people set name=$3, relationship=$4, email=$5, birth_month=$6, birth_day=$7, birth_year=$8, updated_at=$9 where visitor_id=$1 and id=$2',
    [visitor, id, pick(e.name, r.name), pick(e.relationship, r.relationship), pick(e.email, r.email), m, d, y, now]);
}
export async function removePerson(q: Queryable, visitor: string, id: string) {
  // Letters that have not gone out leave with the person. Sent ones stay as a record.
  await q.query(`delete from outbox where visitor_id = $1 and person_id = $2 and status in ('draft','approved')`, [visitor, id]);
  const gone = await q.query('delete from people where visitor_id = $1 and id = $2 returning id', [visitor, id]);
  if (!gone.length) throw notFound('That person');
}
async function insertNote(q: Queryable, visitor: string, person: string, text: string, now: Date) {
  const id = randomUUID();
  await q.query('insert into notes (id, visitor_id, person_id, body, created_at) values ($1,$2,$3,$4,$5)', [id, visitor, person, text, now]);
  return id;
}
export async function addNote(q: Queryable, visitor: string, person: string, text: string, now: Date) {
  const [r] = await q.query('select (select count(*)::int from notes where visitor_id = $1 and person_id = $2) as n from people where visitor_id = $1 and id = $2', [visitor, person]);
  if (!r) throw notFound('That person');
  if (r.n >= MAX_NOTES) throw new HttpError(409, 'full', 'That page has no room for another note.');
  return insertNote(q, visitor, person, text, now);
}
export async function changeNote(q: Queryable, visitor: string, person: string, id: string, text: string | null) {
  const done = text === null
    ? await q.query('delete from notes where visitor_id=$1 and person_id=$2 and id=$3 returning id', [visitor, person, id])
    : await q.query('update notes set body=$4 where visitor_id=$1 and person_id=$2 and id=$3 returning id', [visitor, person, id, text]);
  if (!done.length) throw notFound('That note');
}

export interface Upcoming { today: Person[]; week: Person[]; month: Person[]; year: Person[] }
/** Week: today and the six days after. Month: what is left of this calendar month. Year: the next twelve months. */
export function upcoming(people: Person[], today: Day): Upcoming {
  const month = iso(today).slice(0, 7);
  return {
    today: people.filter((p) => p.next.inDays === 0),
    week: people.filter((p) => p.next.inDays < 7),
    month: people.filter((p) => p.next.date.startsWith(month)),
    year: people,
  };
}
