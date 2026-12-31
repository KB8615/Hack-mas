import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, birthdayIn, iso, nextBirthday, sayWhen, todayIn, weekday } from '../src/dates.ts';
import { upcoming, type Person } from '../src/people.ts';
import { dueReminders } from '../src/reminders.ts';

const day = (s: string) => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
const at = (name: string, m: number, d: number, today: string): Person => {
  const n = nextBirthday(m, d, day(today));
  return { id: name, name, relationship: '', email: null, birthMonth: m, birthDay: d, birthYear: 1990, notes: [], next: { date: iso(n.on), weekday: '', inDays: n.inDays, when: sayWhen(n.on, day(today)), turning: n.on.y - 1990 } };
};

test('today depends on the time zone', () => {
  const t = new Date('2026-12-31T19:00:00Z');
  assert.equal(iso(todayIn('Asia/Kolkata', t)), '2027-01-01');
  assert.equal(iso(todayIn('UTC', t)), '2026-12-31');
  assert.equal(iso(todayIn('Pacific/Kiritimati', t)), '2027-01-01');
  // Clocks going forward or back must not add or lose a day.
  assert.equal(iso(todayIn('America/New_York', new Date('2027-03-14T06:59:00Z'))), '2027-03-14');
  assert.equal(iso(todayIn('America/New_York', new Date('2027-11-07T04:30:00Z'))), '2027-11-07');
});
test('birthdays wrap round the end of the year', () => {
  assert.deepEqual(nextBirthday(1, 2, day('2026-12-30')), { on: day('2027-01-02'), inDays: 3 });
  assert.equal(nextBirthday(12, 31, day('2027-01-01')).inDays, 364);
  assert.equal(nextBirthday(12, 31, day('2026-12-31')).inDays, 0);
  assert.equal(iso(addDays(day('2026-12-31'), 1)), '2027-01-01');
});
test('29 February is kept on the 28th in ordinary years', () => {
  assert.equal(iso(nextBirthday(2, 29, day('2027-02-01')).on), '2027-02-28');
  assert.equal(iso(nextBirthday(2, 29, day('2027-03-01')).on), '2028-02-29');
  assert.equal(nextBirthday(2, 29, day('2028-02-28')).inDays, 1);
  assert.equal(iso(birthdayIn(2100, 2, 29)), '2100-02-28');
  assert.equal(iso(birthdayIn(2000, 2, 29)), '2000-02-29');
});
test('weekdays', () => {
  assert.equal(weekday(day('2027-01-04')), 1);
  assert.equal(weekday(day('2027-01-03')), 7);
  assert.equal(sayWhen(day('2027-01-08'), day('2027-01-04')), 'on Friday');
  assert.equal(sayWhen(day('2027-01-05'), day('2027-01-04')), 'tomorrow');
});
test('upcoming groups', () => {
  const now = '2026-12-29';
  const u = upcoming([at('a', 12, 29, now), at('b', 1, 3, now), at('c', 12, 31, now), at('d', 1, 5, now), at('e', 12, 28, now)], day(now));
  assert.deepEqual(u.today.map((p) => p.name), ['a']);
  assert.deepEqual(u.week.map((p) => p.name).sort(), ['a', 'b', 'c']);
  assert.deepEqual(u.month.map((p) => p.name).sort(), ['a', 'c']);
  assert.equal(u.year.length, 5);
});
test('reminders: right stage, and late rather than lost', () => {
  const keys = (today: string) => dueReminders([at('a', 1, 14, today)], day(today)).map((r) => r.key);
  assert.deepEqual(keys('2027-01-04'), ['month:2027-01']);
  assert.deepEqual(keys('2027-01-07'), ['month:2027-01', 'person:a:2027-01-14:7']);
  assert.deepEqual(keys('2027-01-10'), ['month:2027-01', 'person:a:2027-01-14:7']);
  assert.deepEqual(keys('2027-01-13'), ['month:2027-01', 'week:2027-01-11', 'person:a:2027-01-14:1']);
  assert.deepEqual(keys('2027-01-14'), ['month:2027-01', 'week:2027-01-11', 'person:a:2027-01-14:0']);
  assert.deepEqual(keys('2027-01-15'), []);
  assert.deepEqual(dueReminders([], day('2027-01-04')), []);
});
