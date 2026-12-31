import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const KEEP = 5;
const folder = () => process.env.MAW_DATA_DIR ?? join(import.meta.dirname, '..', '.data');
const file = (visitorKey: string) => join(folder(), `${visitorKey}.json`);

/**
 * Which cards Wick made lately for this visitor, newest first. Ids only.
 * The backend cannot list cards for the agent, so without this "make it pinker" would have nothing to change.
 */
export async function recentCards(visitorKey: string): Promise<string[]> {
  try {
    const ids: unknown = JSON.parse(await readFile(file(visitorKey), 'utf8'));
    return Array.isArray(ids) ? ids.filter((x) => typeof x === 'string').slice(0, KEEP) : [];
  } catch { return []; }
}
export async function rememberCard(visitorKey: string, id: string) {
  const ids = [id, ...(await recentCards(visitorKey)).filter((x) => x !== id)].slice(0, KEEP);
  await mkdir(folder(), { recursive: true });
  const draft = `${file(visitorKey)}.${process.pid}.tmp`;
  await writeFile(draft, JSON.stringify(ids));
  await rename(draft, file(visitorKey));
}
