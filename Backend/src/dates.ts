/**
 * Birthdays are calendar days, not moments, so everything here works on plain
 * year/month/day values. A time zone matters only for deciding what "today" is.
 */
export interface Day { y: number; m: number; d: number }

export function todayIn(timeZone: string, now: Date): Day {
  const parts = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { y: get('year'), m: get('month'), d: get('day') };
}

export const isTimeZone = (tz: string) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };
export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInMonth = (m: number, y?: number) => (m === 2 ? (y === undefined || isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);

const serial = (x: Day) => Math.round(Date.UTC(x.y, x.m - 1, x.d) / 86_400_000);
export const daysBetween = (a: Day, b: Day) => serial(b) - serial(a);
export function addDays(x: Day, n: number): Day {
  const t = new Date((serial(x) + n) * 86_400_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
export const iso = (x: Day) => `${String(x.y).padStart(4, '0')}-${String(x.m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`;
/** Monday is 1, Sunday is 7. */
export const weekday = (x: Day) => ((serial(x) + 3) % 7) + 1;

/** 29 February is kept on 28 February in years that do not have it. */
export const birthdayIn = (y: number, m: number, d: number): Day => ({ y, m, d: Math.min(d, daysInMonth(m, y)) });

export function nextBirthday(m: number, d: number, today: Day): { on: Day; inDays: number } {
  let on = birthdayIn(today.y, m, d);
  if (daysBetween(today, on) < 0) on = birthdayIn(today.y + 1, m, d);
  return { on, inDays: daysBetween(today, on) };
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const weekdayName = (x: Day) => WEEKDAYS[weekday(x) - 1];

/** "today", "tomorrow", "on Friday", "on 14 January". */
export function sayWhen(on: Day, today: Day): string {
  const n = daysBetween(today, on);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n > 1 && n < 7) return `on ${weekdayName(on)}`;
  return `on ${on.d} ${MONTHS[on.m - 1]}`;
}
