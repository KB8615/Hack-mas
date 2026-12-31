import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hush, hushWords } from '../src/hush.ts';
import { Shelf, showPerson, Toolbox } from '../src/tools.ts';

test('notes that say what to avoid are understood, and other notes are left alone', () => {
  assert.deepEqual(hushWords(['Likes blueberry cake', 'Do not mention the hedge']), ['hedge']);
  assert.deepEqual(hushWords(["Don't bring up her old job"]), ['job']);
  assert.deepEqual(hushWords(['No nuts', 'Never forgets a birthday']), []);
});
test('the hushed thing goes, winks included, and the rest stays', () => {
  const h = (s: string) => hush(s, ['hedge']);
  assert.equal(h("I saved the corner piece of blueberry cake just for you, and mum's the word on the hedge."), 'I saved the corner piece of blueberry cake just for you.');
  assert.equal(h('Happy birthday!\n\nThere is blueberry cake waiting, and no mention of the hedge today. Come at four.'), 'Happy birthday!\n\nThere is blueberry cake waiting. Come at four.');
  assert.equal(h('Not a word about hedges!'), '');
  assert.equal(h('A hedgehog says hello, and so do we.'), 'A hedgehog says hello, and so do we.');
  assert.equal(hush('Happy birthday, Juniper!', []), 'Happy birthday, Juniper!');
});
test('cards and letters leave it out, unless the person asks for it', async () => {
  const sent: any[] = [];
  const office: any = { visitorKey: 'hush-test', ask: async (_m: string, _p: string, body: any) => { sent.push(body); return { id: 'letter', personName: 'Juniper', status: 'draft', cardId: null, ...body }; } };
  const draft = async (said: string) => {
    const shelf = new Shelf();
    showPerson(shelf, { id: 'x', name: 'Juniper', birthDay: 1, birthMonth: 1, when: 'soon', next: { date: '', inDays: 1 }, notes: [{ text: 'do not mention the hedge' }] });
    await new Toolbox(office, shelf, said).run('draft_letter', { person: 'p1', subject: 'Hello', message: 'Have a lovely day, and sorry about the hedge.' });
    return sent.at(-1).message;
  };
  assert.equal(await draft('Write Juniper a letter'), 'Have a lovely day.');
  assert.equal(await draft('Say sorry about the hedge'), 'Have a lovely day, and sorry about the hedge.');
});
