// Wick's keepsake box, in Box. Every visitor has their own folder, and nothing here
// can name another's: the key comes from a token the backend has already accepted.
//   Wick's keepsake box / visitor-<key> / Lists / birthdays.txt
//                                       / Cards / Asha / Card for Asha 1a2b3c4d.png
import { BoxError, downloadFile, folderNamed, listFolder, sha1, uploadFile, type BoxItem } from './box.ts';

const ROOT = "Wick's keepsake box";
export const MAX_LIST = 100_000;

/** Box refuses slashes, hidden characters, trailing dots and very long names. */
const boxName = (s: string, fallback: string) =>
  s.normalize('NFC').replace(/[\\/:*?"<>|\p{C}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '').trim() || fallback;

/** Folder ids by path. Promises, so that two people asking at once share one request instead of racing to make the same folder. */
const found = new Map<string, Promise<string>>();
function once(path: string, make: () => Promise<string>): Promise<string> {
  let id = found.get(path);
  if (!id) {
    if (found.size > 500) found.clear();
    id = make();
    found.set(path, id);
    id.catch(() => found.delete(path));
  }
  return id;
}
const shelf = (visitorKey: string, name: 'Lists' | 'Cards') =>
  once(`${visitorKey}/${name}`, async () => folderNamed(name, await once(visitorKey, async () => folderNamed(`visitor-${visitorKey}`, await once('', () => folderNamed(ROOT))))));

/** Saves a finished card in the person's folder. The same picture is never kept twice. */
export async function keepCard(visitorKey: string, personName: string, png: Uint8Array): Promise<{ name: string; alreadyKept: boolean }> {
  const who = boxName(personName, 'Someone special');
  const folder = await folderNamed(who, await shelf(visitorKey, 'Cards'));
  const name = `Card for ${who} ${sha1(png).slice(0, 8)}.png`;
  try {
    await uploadFile(name, png, 'image/png', folder);
    return { name, alreadyKept: false };
  } catch (e) {
    if (e instanceof BoxError && e.nameTaken) return { name, alreadyKept: true };
    throw e;
  }
}

/** Saves a birthday list or notes that the visitor handed over. */
export async function saveList(visitorKey: string, name: string, text: string): Promise<{ name: string }> {
  const bytes = new TextEncoder().encode(text);
  const ext = /\.(txt|csv|md)$/i.exec(name)?.[0].toLowerCase() ?? '.txt';
  const stem = boxName(name.replace(/\.[a-z0-9]{1,5}$/i, ''), 'Birthday list');
  const folder = await shelf(visitorKey, 'Lists');
  // The second name is for a different list with the same name.
  for (const full of [`${stem}${ext}`, `${stem} ${sha1(bytes).slice(0, 8)}${ext}`]) {
    try {
      await uploadFile(full, bytes, 'text/plain', folder);
      return { name: full };
    } catch (e) {
      if (!(e instanceof BoxError && e.nameTaken)) throw e;
      if (e.existing?.sha1 === sha1(bytes)) return { name: full };
    }
  }
  return { name: `${stem} ${sha1(bytes).slice(0, 8)}${ext}` };
}

const newestFirst = (a: BoxItem, b: BoxItem) => Date.parse(b.created_at ?? '') - Date.parse(a.created_at ?? '') || 0;
const files = (items: BoxItem[]) => items.filter((i) => i.type === 'file').sort(newestFirst);

/** One list, by name or the newest. */
export async function openList(visitorKey: string, name?: string): Promise<{ name: string; text: string; others: string[] } | { missing: true; others: string[] }> {
  const all = files(await listFolder(await shelf(visitorKey, 'Lists')));
  const wanted = name?.toLowerCase();
  const pick = wanted ? all.find((f) => f.name.toLowerCase() === wanted) ?? all.find((f) => f.name.toLowerCase().includes(wanted)) : all[0];
  const others = all.filter((f) => f !== pick).map((f) => f.name).slice(0, 10);
  if (!pick) return { missing: true, others };
  if ((pick.size ?? 0) > MAX_LIST || !/\.(txt|csv|md)$/i.test(pick.name)) throw new Error('unreadable list');
  return { name: pick.name, text: new TextDecoder().decode(await downloadFile(pick.id)), others };
}

/** What the website shows on the keepsake screen. */
export async function look(visitorKey: string): Promise<{ lists: string[]; cards: { person: string; files: string[] }[] }> {
  const [lists, people] = await Promise.all([shelf(visitorKey, 'Lists').then(listFolder), shelf(visitorKey, 'Cards').then(listFolder)]);
  const folders = people.filter((i) => i.type === 'folder').slice(0, 30);
  return {
    lists: files(lists).map((f) => f.name),
    cards: await Promise.all(folders.map(async (f) => ({ person: f.name, files: files(await listFolder(f.id)).map((x) => x.name) }))),
  };
}
