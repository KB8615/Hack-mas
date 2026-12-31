'use client';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

export class ApiError extends Error {
  status: number; code: string; fields: Record<string, string>;
  constructor(status: number, code: string, message: string, fields: { path: string; message: string }[] = []) {
    super(message);
    this.status = status; this.code = code; this.fields = Object.fromEntries(fields.map((f) => [f.path, f.message]));
  }
}

/** Every failure becomes a sentence that can be shown to a person. */
export async function api<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${path}`, { method, signal, headers: body === undefined ? undefined : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError(0, 'offline', 'The line to the post office is down. Please check your connection and try again.');
  }
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const e = data?.error;
    if (r.status === 401 && e?.code === 'signed_out') { forgetAll(); if (location.pathname !== '/') location.assign('/'); }
    throw new ApiError(r.status, e?.code ?? 'oops', e?.message ?? 'Something went wrong behind the counter. Please try again.', e?.fields);
  }
  return data as T;
}
export const wordsFor = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');

/* A small shared cache: two parts of a page asking for the same thing share one answer. */
interface Entry { data?: unknown; error?: ApiError; loading?: Promise<void> }
const shelf = new Map<string, Entry>();
const ears = new Set<() => void>();
const tell = () => { for (const f of ears) f(); };
const listen = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };

function load(path: string): Promise<void> {
  const old = shelf.get(path);
  if (old?.loading) return old.loading;
  const loading = api('GET', path).then(
    (data) => { shelf.set(path, { data }); tell(); },
    (error) => { shelf.set(path, { data: shelf.get(path)?.data, error }); tell(); },
  );
  shelf.set(path, { ...old, loading });
  return loading;
}
export function useApi<T>(path: string | null): { data?: T; error?: ApiError; refresh: () => Promise<void> } {
  const entry = useSyncExternalStore(listen, () => (path ? shelf.get(path) : undefined), () => undefined);
  useEffect(() => { if (path) void load(path); }, [path]);
  const refresh = useCallback(() => (path ? load(path) : Promise.resolve()), [path]);
  return { data: entry?.data as T | undefined, error: entry?.error, refresh };
}
/** After a change: put a known answer on the shelf, and ask again for anything it may have altered. */
export function put(path: string, data: unknown) { shelf.set(path, { data }); tell(); }
export async function refresh(...prefixes: string[]) {
  await Promise.all([...shelf.keys()].filter((k) => prefixes.some((p) => k === p || k.startsWith(`${p}/`) || k.startsWith(`${p}?`))).map(async (k) => {
    await shelf.get(k)?.loading;
    await load(k);
  }));
}
export function forgetAll() { shelf.clear(); tell(); }

export function useBusy(): [boolean, <T>(work: () => Promise<T>) => Promise<T>] {
  const [n, set] = useState(0);
  const run = useCallback(async <T,>(work: () => Promise<T>) => { set((x) => x + 1); try { return await work(); } finally { set((x) => x - 1); } }, []);
  return [n > 0, run];
}
