import { daysIn, MONTHS } from './words.ts';

export interface Found { name: string; relationship: string; email: string | null; birthDay: number; birthMonth: number; birthYear: number | null; notes: string[] }
export interface Missed { line: string; why: string }

const monthNo = (s: string) => { const i = MONTHS.findIndex((m) => s.length >= 3 && m.toLowerCase().startsWith(s.toLowerCase().replace(/\.$/, '').replace(/^sept$/i, 'sep'))); return i < 0 ? 0 : i + 1; };

/** Reads "14 March 1990", "March 14", "1990-03-14" and "14/03/1990" (day first). */
export function readDate(raw: string): { d: number; m: number; y: number | null } | null {
  const s = raw.trim().replace(/(\d)(st|nd|rd|th)\b/i, '$1');
  let d = 0, m = 0, y = 0, x: RegExpMatchArray | null;
  if ((x = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) [y, m, d] = x.slice(1).map(Number);
  else if ((x = s.match(/^--?(\d{1,2})-(\d{1,2})$/))) [m, d] = x.slice(1).map(Number);
  else if ((x = s.match(/^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{4}))?$/))) { d = Number(x[1]); m = Number(x[2]); y = Number(x[3] ?? 0); }
  else if ((x = s.match(/^(\d{1,2})[\s-]+(?:of\s+)?([A-Za-z]+)\.?(?:[\s,-]+(\d{4}))?$/))) { d = Number(x[1]); m = monthNo(x[2]); y = Number(x[3] ?? 0); }
  else if ((x = s.match(/^([A-Za-z]+)\.?\s+(\d{1,2})(?:[\s,]+(\d{4}))?$/))) { m = monthNo(x[1]); d = Number(x[2]); y = Number(x[3] ?? 0); }
  if (m < 1 || m > 12 || d < 1 || d > daysIn(m)) return null;
  return { d, m, y: y || null };
}

function cells(line: string, by: string): string[] {
  const out: string[] = [];
  let cur = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c; }
    else if (c === '"' && !cur.trim()) { quoted = true; cur = ''; } else if (c === by) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  return [...out, cur.trim()];
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COLUMNS: [keyof Row, RegExp][] = [['name', /^(full )?name$/i], ['date', /^(birth ?day|birth ?date|date( of birth)?|dob|when)$/i], ['who', /^(relationship|relation|who)$/i], ['email', /^e-?mail( address)?$/i], ['note', /^notes?$/i]];
interface Row { name?: string; date?: string; who?: string; email?: string; note?: string }

/** One person to a line. With a heading row the columns can be in any order; without one it is name, date, then notes. */
export function readList(text: string): { found: Found[]; missed: Missed[] } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/).filter((l) => l.trim()).slice(0, 500);
  const by = ['\t', ';', ','].find((c) => lines.filter((l) => l.includes(c)).length > lines.length / 2) ?? ',';
  const head = cells(lines[0] ?? '', by).map((h) => COLUMNS.find(([, re]) => re.test(h))?.[0]);
  const named = head.includes('name') && head.includes('date');
  const found: Found[] = [], missed: Missed[] = [];
  for (const line of named ? lines.slice(1) : lines) {
    const c = cells(line, by), r: Row = {}, notes: string[] = [];
    if (named) head.forEach((h, i) => { if (h && c[i]) { if (h === 'note') notes.push(c[i]); else r[h] = c[i]; } });
    else {
      // "Name: 14 March" and "Name - 14 March" are common in plain notes.
      const loose = c.length === 1 ? line.match(/^(.+?)\s*(?::|\s[-–—]\s)\s*(.+)$/) : null;
      const [name, ...rest] = loose ? [loose[1], loose[2]] : c;
      r.name = name;
      for (let i = 0; i < rest.length; i++) {
        const v = rest[i];
        if (!r.date && readDate(`${v}, ${rest[i + 1] ?? ''}`) && /^\d{4}$/.test(rest[i + 1] ?? '')) { r.date = `${v}, ${rest[++i]}`; continue; }
        if (!r.date && readDate(v)) r.date = v; else if (!r.email && EMAIL.test(v)) r.email = v; else if (v) notes.push(v);
      }
    }
    const day = r.date ? readDate(r.date) : null;
    if (!r.name) missed.push({ line, why: 'I could not find a name.' });
    else if (!day) missed.push({ line, why: 'I could not read a date.' });
    else found.push({ name: r.name.slice(0, 80), relationship: (r.who ?? '').slice(0, 60), email: r.email && EMAIL.test(r.email) ? r.email : null, birthDay: day.d, birthMonth: day.m, birthYear: day.y, notes: notes.flatMap((n) => n.split(/\s*;\s*/)).filter(Boolean).slice(0, 20).map((n) => n.slice(0, 300)) });
  }
  return { found, missed };
}
