import type { Person } from './types.ts';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const daysIn = (m: number) => (m === 2 ? 29 : [4, 6, 9, 11].includes(m) ? 30 : 31);
const TITLES = /^(professor|prof|dr|doctor|mr|mrs|ms|miss|mx|sir|madam|aunt|auntie|uncle|grandma|grandpa|captain)\.?$/i;
export function firstName(name: string): string {
  const [a, b] = name.trim().split(/\s+/);
  return b && TITLES.test(a) ? `${a} ${b}` : a;
}
export const dayMonth = (p: { birthDay: number; birthMonth: number }) => `${p.birthDay} ${MONTHS[p.birthMonth - 1]}`;
export const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
export const possessive = (n: string) => `${n}${/s$/i.test(n) ? '’' : '’s'}`;
export const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
export const inDays = (p: Person) => (p.next.inDays === 0 ? 'today' : p.next.inDays === 1 ? 'tomorrow' : `in ${p.next.inDays} days`);
const MEANT: [RegExp, number][] = [[/\bowl/i, 22], [/marigold|orange/i, 6], [/dais/i, 0], [/popp(y|ies)/i, 2], [/tulip/i, 4], [/blueberr/i, 10], [/strawberr/i, 12], [/cherr/i, 14], [/lavender|purple/i, 8], [/letter|post/i, 20], [/house|home|moved/i, 16], [/candle/i, 18]];
/** Everybody's stamp follows what was noted about them. With no hint, it is picked from their id, so it never changes. */
export function stampFor(p: { id: string; notes: { text: string }[] }): number {
  for (const n of p.notes) for (const [re, at] of MEANT) if (re.test(n.text)) return at;
  let h = 2166136261;
  for (let i = 0; i < p.id.length; i++) h = Math.imul(h ^ p.id.charCodeAt(i), 16777619);
  return ((h >>> 0) >>> 7) % 24;
}
/** Addresses nobody can receive mail at. The backend has the final say. */
export const isPretend = (email: string | null) => !!email && /(^|[.@])(example\.(com|org|net)|example|test|invalid|localhost)$/i.test(email);
export function sayTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true, timeZone }).format(new Date(iso));
}
