import { createHash } from 'node:crypto';
import { gatewayFor } from './gateway.ts';

export type BoxFile = { id: string; name: string; size: number; sha1: string };

export class BoxError extends Error {
  status: number;
  code: string;
  /** What already has this name, when the name is taken. */
  existing?: { id: string; sha1?: string };
  constructor(status: number, code: string, existing?: { id: string; sha1?: string }) {
    super(`Box answered ${status} (${code})`);
    this.status = status;
    this.code = code;
    this.existing = existing;
  }
  /** True when a file with this name is already in the folder. Nothing was overwritten. */
  get nameTaken() {
    return this.status === 409;
  }
}

async function failure(res: Response): Promise<BoxError> {
  const body = (await res.json().catch(() => ({}))) as { code?: string; error?: string; context_info?: { conflicts?: any } };
  const conflicts = body.context_info?.conflicts; // a list for folders, a single thing for files
  return new BoxError(res.status, body.code ?? body.error ?? 'unknown', Array.isArray(conflicts) ? conflicts[0] : conflicts);
}

export const sha1 = (bytes: Uint8Array) => createHash('sha1').update(bytes).digest('hex');

/** Uploads a new file. Folder "0" is the top of the Box account. */
export async function uploadFile(name: string, bytes: Uint8Array, type: string, folderId = '0'): Promise<BoxFile> {
  const base = await gatewayFor('box');
  const form = new FormData();
  // Box needs the attributes before the file.
  form.append('attributes', JSON.stringify({ name, parent: { id: folderId } }));
  form.append('file', new Blob([bytes as Uint8Array<ArrayBuffer>], { type }), name);
  const res = await fetch(`${base}/upload/files/content`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw await failure(res);
  const { entries } = (await res.json()) as { entries: BoxFile[] };
  const { id, size, sha1 } = entries[0];
  return { id, name: entries[0].name, size, sha1 };
}

export async function downloadFile(id: string): Promise<Uint8Array> {
  const base = await gatewayFor('box');
  const res = await fetch(`${base}/2.0/files/${encodeURIComponent(id)}/content`, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw await failure(res);
  return new Uint8Array(await res.arrayBuffer());
}

/** The folder with this name, made if it is not there yet. */
export async function folderNamed(name: string, parentId = '0'): Promise<string> {
  const base = await gatewayFor('box');
  const res = await fetch(`${base}/2.0/folders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, parent: { id: parentId } }),
    signal: AbortSignal.timeout(20_000),
  });
  if (res.ok) return ((await res.json()) as { id: string }).id;
  const e = await failure(res);
  if (e.nameTaken && e.existing) return e.existing.id;
  throw e;
}

export type BoxItem = { type: string; id: string; name: string; size?: number; created_at?: string };
export async function listFolder(id: string): Promise<BoxItem[]> {
  const base = await gatewayFor('box');
  const res = await fetch(`${base}/2.0/folders/${encodeURIComponent(id)}/items?fields=id,type,name,size,created_at&limit=200`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw await failure(res);
  return ((await res.json()) as { entries: BoxItem[] }).entries;
}
