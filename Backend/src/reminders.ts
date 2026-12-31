import { randomUUID } from 'node:crypto';
import type { Db, Queryable, Row } from './db.ts';
import { addDays, iso, MONTHS, sayWhen, todayIn, weekday, type Day } from './dates.ts';
import { safeError } from './http.ts';
import { listPeople, type Person } from './people.ts';
import { type Mailer, NotSent } from './mailer.ts';

/** Days ahead at which one person gets a reminder of their own. */
export const STAGES = [7, 1, 0];

export interface Due { key: string; kind: 'month' | 'week' | 'person'; personId: string | null; title: string; body: string }

const noted = (p: Person) => (p.notes.length ? ` You noted: ${p.notes.slice(0, 3).map((n) => n.text.replace(/[.\s]+$/, '')).join('; ')}.` : '');
const row = (p: Person) => `${Number(p.next.date.slice(8))} ${MONTHS[Number(p.next.date.slice(5, 7)) - 1]}: ${p.name}${p.next.turning ? `, turning ${p.next.turning}` : ''}.${noted(p)}`;
const many = (n: number, one: string) => (n === 1 ? `one ${one}` : `${n} ${one}s`);

/**
 * What should exist by today. Pure and written from templates. If a day was missed
 * the reminder still appears late, because this asks "which should exist?", not "which start today?".
 */
export function dueReminders(people: Person[], today: Day): Due[] {
  const out: Due[] = [];
  const month = iso(today).slice(0, 7);
  const inMonth = people.filter((p) => p.next.date.startsWith(month));
  if (inMonth.length) out.push({ key: `month:${month}`, kind: 'month', personId: null, title: `${MONTHS[today.m - 1]}: ${many(inMonth.length, 'birthday')}`, body: inMonth.map(row).join('\n') });

  const toSunday = 7 - weekday(today);
  const inWeek = people.filter((p) => p.next.inDays <= toSunday);
  if (inWeek.length) out.push({ key: `week:${iso(addDays(today, 1 - weekday(today)))}`, kind: 'week', personId: null, title: `This week: ${many(inWeek.length, 'birthday')}`, body: inWeek.map(row).join('\n') });

  for (const p of people) {
    const stage = STAGES.filter((s) => p.next.inDays <= s).at(-1);
    if (stage === undefined) continue;
    const on = addDays(today, p.next.inDays);
    const title = `${p.name}'s birthday is ${sayWhen(on, today)}`;
    out.push({ key: `person:${p.id}:${p.next.date}:${stage}`, kind: 'person', personId: p.id, title, body: `${title}.${p.next.turning ? ` Turning ${p.next.turning}.` : ''}${noted(p)}` });
  }
  return out;
}

export async function writeReminders(q: Queryable, visitor: string, today: Day, now: Date): Promise<number> {
  let made = 0;
  for (const r of dueReminders(await listPeople(q, visitor, today), today)) {
    const rows = await q.query(
      `insert into reminders (id, visitor_id, key, kind, person_id, title, body, for_day, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (visitor_id, key) do nothing returning id`,
      [randomUUID(), visitor, r.key, r.kind, r.personId, r.title, r.body, iso(today), now]);
    made += rows.length;
  }
  return made;
}

export const showReminder = (r: Row) => ({ id: r.id, kind: r.kind, personId: r.person_id, title: r.title, body: r.body, date: r.for_day, read: r.read_at !== null });

export interface DailyResult { nothingDue: boolean; remindersWritten: number; reminderEmailsSent: number; problems: number }

/** Runs once a day. Safe to run again: it never repeats a reminder. The Sprite is not involved and stays asleep. */
export async function dailyCheck(db: Db, mailer: Mailer, ownerEmail: string, now: Date): Promise<DailyResult> {
  const res: DailyResult = { nothingDue: true, remindersWritten: 0, reminderEmailsSent: 0, problems: 0 };
  await db.query('delete from visitors where expires_at < $1', [now]);
  await db.query('delete from sessions where expires_at < $1', [now]);
  await db.query('delete from counters where expires_at < $1', [now]);
  for (const v of await db.query('select id, role, time_zone from visitors')) {
    try {
      const today = todayIn(v.time_zone, now);
      res.remindersWritten += await db.tx((q) => writeReminders(q, v.id, today, now));
      if (v.role !== 'owner' || !ownerEmail) continue;
      // Claimed before sending, so two checks at once cannot both send. A list that failed yesterday can
      // still go today, but "is tomorrow" cannot.
      const claimed = await db.query(`update reminders set emailed_at = $2 where visitor_id = $1 and emailed_at is null and (for_day = $3 or (kind <> 'person' and for_day >= $4)) returning *`, [v.id, now, iso(today), iso(addDays(today, -2))]);
      if (!claimed.length) continue;
      const order = { person: 0, week: 1, month: 2 } as Record<string, number>;
      claimed.sort((a, b) => order[a.kind] - order[b.kind] || (a.title < b.title ? -1 : 1));
      const first = claimed[0];
      res.nothingDue = false;
      try {
        await mailer.send({
          key: `reminder:${claimed.map((c) => c.id).sort()[0]}`, to: ownerEmail,
          subject: claimed.length === 1 ? first.title : `${first.title}, and more from Wick`,
          text: `Hello from the birthday post office.\n\n${claimed.map((c) => (c.kind === 'person' ? c.body : `${c.title}\n${c.body}`)).join('\n\n')}\n\nWick`,
        });
        res.reminderEmailsSent++;
      } catch (e) {
        res.problems++;
        if (e instanceof NotSent) await db.query('update reminders set emailed_at = null where id = any($1::uuid[])', [claimed.map((c) => c.id)]);
      }
    } catch (e) {
      res.problems++;
      console.error('Daily check failed for one visitor:', safeError(e));
    }
  }
  if (res.remindersWritten) res.nothingDue = false;
  return res;
}
