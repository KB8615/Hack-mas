/** Made-up people for a judge's visit. Dates move with the visit, so there is always something coming up. */
import { addCard } from './cards.ts';
import type { Queryable } from './db.ts';
import { addDays, type Day } from './dates.ts';
import { draftLetter } from './outbox.ts';
import { addPerson } from './people.ts';
import { designSchema } from './postcard/options.ts';

const folk: [string, string, number, number | null, string[]][] = [
  ['Juniper Applewhistle', 'Next-door neighbour', 0, 1958, ['Likes blueberry cake', 'Do not mention the hedge']],
  ['Bixby Thimblewick', 'Best friend', 3, 1994, ['Buy flowers, the orange ones', 'Collects teaspoons']],
  ['Marigold Pumpernickel', 'Aunt', 6, 1967, ['Always calls before 9 am', 'Allergic to nuts']],
  ['Otto Figglebottom', 'Pottery class', 12, null, ['Secretly loves lemon cake']],
  ['Clementine Dewdrop', 'Cousin', 24, 2001, ['Has just moved, ask for the new address']],
  ['Professor Quillfeather', 'Old teacher', 47, 1949, ['Prefers letters to phone calls']],
  ['Tansy Butterbean', 'Colleague', 88, 1989, ['Vegan', 'Purple everything']],
  ['Barnaby Snickerdoodle', 'Brother-in-law', 151, 1985, ['Socks. He really does want socks']],
  ['Wren Marmalade', 'Goddaughter', 233, 2019, ['Mad about owls']],
  ['Hollis Peppercorn', 'Choir', 310, null, []],
];

export async function fillWithDummyPeople(q: Queryable, visitor: string, today: Day, now: Date) {
  const ids: string[] = [];
  for (const [i, [name, relationship, ahead, year, notes]] of folk.entries()) {
    const on = addDays(today, ahead);
    const day = on.m === 2 && on.d === 29 ? 28 : on.d;
    const email = `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`;
    ids.push(await addPerson(q, visitor, { name, relationship, email, birthMonth: on.m, birthDay: day, birthYear: year, notes }, today, new Date(now.getTime() + i * 100)));
  }
  const card = await addCard(q, visitor, {
    personId: ids[0],
    design: designSchema.parse({ palette: 'dusk', lettering: 'storybook', centrepiece: 'cake', flavour: 'blueberry', candles: 5, bunting: true, toName: 'Juniper', message: 'There is blueberry cake, and the corner piece is yours.', fromName: 'Next door' }),
  }, now);
  await draftLetter(q, visitor, { personId: ids[0], cardId: card.id, subject: 'Happy birthday, Juniper!', message: 'Happy birthday, Juniper!\n\nThere is a card for you with this letter, and a real cake on the wall between our gardens.\n\nWith love from next door' }, 'person', now);
}
