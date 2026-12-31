import assert from 'node:assert/strict';
import { test } from 'node:test';
import { artFor, startFrom } from '../src/lib/design.ts';
import { readDate, readList } from '../src/lib/lists.ts';
import { firstName, isPretend, stampFor } from '../src/lib/words.ts';

test('dates in the ways people write them', () => {
  for (const s of ['14 March 1990', '14th March 1990', 'March 14, 1990', '14 Mar 1990', '1990-03-14', '14/03/1990', '14.3.1990']) assert.deepEqual(readDate(s), { d: 14, m: 3, y: 1990 }, s);
  assert.deepEqual(readDate('29 Feb'), { d: 29, m: 2, y: null });
  assert.deepEqual(readDate('3 Sept'), { d: 3, m: 9, y: null });
  for (const s of ['', '31 April', '14 Ma', '40/1', 'soon', '13/13/1990']) assert.equal(readDate(s), null, s);
});
test('a plain list, a list with headings, and lines that cannot be read', () => {
  const a = readList('Pip Nettle, 14 March 1990, likes owls\nOona Fig: 2 May\nTess, March 3, 1988\nNobody, sometime\n');
  assert.deepEqual(a.found.map((f) => [f.name, f.birthDay, f.birthMonth, f.birthYear, f.notes]), [['Pip Nettle', 14, 3, 1990, ['likes owls']], ['Oona Fig', 2, 5, null, []], ['Tess', 3, 3, 1988, []]]);
  assert.equal(a.missed.length, 1);
  const b = readList('\uFEFFEmail,Name,Birthday,Notes,Relationship\r\npip@example.com,"Nettle, Pip",1990-03-14,"owls; tea",Friend\r\n');
  assert.deepEqual(b.found[0], { name: 'Nettle, Pip', relationship: 'Friend', email: 'pip@example.com', birthDay: 14, birthMonth: 3, birthYear: 1990, notes: ['owls', 'tea'] });
  assert.deepEqual(readList(''), { found: [], missed: [] });
});
test('a first sketch follows the notes, but not the warnings', () => {
  const p = (...notes: string[]) => ({ name: 'Aunt Pip Nettle', notes: notes.map((text) => ({ id: text, text })) }) as any;
  assert.equal(startFrom(p('Loves lemon cake')).design.flavour, 'lemon');
  assert.equal(startFrom(p('Allergic to strawberries')).design.flavour, 'blueberry');
  assert.equal(startFrom(p()).design.toName, 'Aunt Pip');
});
test('small helpers', () => {
  assert.equal(firstName('Professor Quillfeather'), 'Professor Quillfeather');
  assert.equal(firstName('Bixby Thimblewick'), 'Bixby');
  assert.ok(isPretend('a@example.com') && isPretend('a@b.example.org') && !isPretend('a@myexample.com') && !isPretend(null));
  assert.ok([...'abcdefgh'].every((k) => { const n = stampFor({ id: k, notes: [] }); return n >= 0 && n < 24; }));
  assert.equal(stampFor({ id: 'x', notes: [{ text: 'Mad about owls' }] }), 22);
  assert.equal(artFor({ field: 'centrepiece', value: 'cake' }), 'supply/centrepiece-cake');
  assert.equal(artFor({ field: '../x', value: 'y' }), null);
});
