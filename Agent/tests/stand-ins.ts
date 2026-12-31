// The real backend on localhost, beside pretend versions of the Sprites gateway, Gemini and Box.
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { RealSprite } from '../../Backend/src/real-sprite.ts';
import { designSchema } from '../../Backend/src/postcard/options.ts';
import { toPng } from '../../Backend/src/postcard/png.ts';
import { renderCard } from '../../Backend/src/postcard/render.ts';
import { shop } from '../../Backend/tests/helpers.ts';
import type { Part } from '../src/gemini.ts';

const listen = async (s: Server) => { await new Promise<void>((r) => s.listen(0, '127.0.0.1', r)); return `http://127.0.0.1:${(s.address() as AddressInfo).port}`; };

/** One pretend Gemini answer: parts, or an HTTP error. Functions see the request first. */
export type Turn = Part[] | { status: number; error: object } | { empty: true };
export type Script = (Turn | ((request: any) => Turn))[];
export const call = (name: string, args: Record<string, unknown> = {}): Part => ({ functionCall: { id: `id-${name}`, name, args }, thoughtSignature: `sig-${name}` });
export const spent = (quotaId: string): Turn => ({ status: 429, error: { status: 'RESOURCE_EXHAUSTED', message: 'quota', details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId }] }] } });

export interface Entry { id: string; type: 'file' | 'folder'; name: string; parent: string; bytes: Buffer; created_at: string }

/** Adds the one backend endpoint that is proposed but not built: GET /agent/cards/:id/card.png. */
export const withCardPictures = (app: (r: Request) => Promise<Response>) => async (req: Request) => {
  const url = new URL(req.url);
  if (!url.pathname.endsWith('/card.png') || !url.pathname.startsWith('/api/agent/')) return app(req);
  const res = await app(new Request(url.href.replace(/\/card\.png$/, ''), { headers: req.headers }));
  if (!res.ok) return res;
  const { design } = (await res.json()) as { design: unknown };
  return new Response(toPng(renderCard(designSchema.parse(design)).svg) as BodyInit, { headers: { 'content-type': 'image/png' } });
};

export const serve = (app: (r: Request) => Promise<Response>) => createServer(async (req, res) => {
  const body = req.method === 'GET' ? undefined : (Readable.toWeb(req) as ReadableStream);
  const out = await app(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body, duplex: 'half' } as RequestInit));
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
});

export async function town(o: { pictures?: boolean; limits?: object } = {}) {
  const gemini = { script: [] as Script, seen: [] as any[] };
  const box: Entry[] = [];
  let next = 100;
  const madeAt = new Map<string, number>();
  const gateway = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = Buffer.concat(chunks), url = new URL(req.url!, 'http://x');
    const json = (status: number, data: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
    const add = (e: Omit<Entry, 'id' | 'created_at'>) => {
      const old = box.find((b) => b.parent === e.parent && b.name === e.name);
      // Like the real Box: a name that is still being made is locked, and does not say by what.
      if (old && old.type === 'folder' && Date.now() - (madeAt.get(old.id) ?? 0) < 40) return json(409, { code: 'name_temporarily_reserved' });
      if (old) return json(409, { code: 'item_name_in_use', context_info: { conflicts: old.type === 'folder' ? [{ id: old.id }] : { id: old.id, sha1: hash(old.bytes) } } });
      const made = { ...e, id: String(next++), created_at: new Date(Date.UTC(2027, 0, 1, 0, 0, next)).toISOString() };
      box.push(made);
      madeAt.set(made.id, Date.now());
      const shown = { id: made.id, name: made.name, size: made.bytes.length, sha1: hash(made.bytes) };
      json(201, e.type === 'file' ? { entries: [shown] } : shown);
    };
    if (req.headers.authorization) return json(400, { code: 'no_authorization_here' });
    if (url.pathname === '/list') return json(200, { connections: [{ provider: 'gemini', gateway_base_url: `${at.gateway}/g` }, { provider: 'box', gateway_base_url: `${at.gateway}/b` }] });
    if (url.pathname.startsWith('/g/')) {
      const request = JSON.parse(body.toString());
      gemini.seen.push(request);
      const step = gemini.script.shift();
      if (!step) return json(500, { error: { status: 'SCRIPT_ENDED' } });
      const turn = typeof step === 'function' ? step(request) : step;
      if ('status' in turn) return json(turn.status, { error: turn.error });
      return json(200, { candidates: ['empty' in turn ? { finishReason: 'MALFORMED_FUNCTION_CALL' } : { content: { role: 'model', parts: turn }, finishReason: 'STOP' }] });
    }
    if (url.pathname === '/b/2.0/folders') { const { name, parent } = JSON.parse(body.toString()); return add({ type: 'folder', name, parent: parent.id, bytes: Buffer.alloc(0) }); }
    if (url.pathname === '/b/upload/files/content') {
      const form = await new Response(body, { headers: { 'content-type': req.headers['content-type']! } }).formData();
      const { name, parent } = JSON.parse(form.get('attributes') as string);
      return add({ type: 'file', name, parent: parent.id, bytes: Buffer.from(await (form.get('file') as File).arrayBuffer()) });
    }
    const items = /^\/b\/2\.0\/folders\/(\d+)\/items$/.exec(url.pathname), content = /^\/b\/2\.0\/files\/(\d+)\/content$/.exec(url.pathname);
    if (items) return json(200, { entries: box.filter((b) => b.parent === items[1]).map((b) => ({ type: b.type, id: b.id, name: b.name, size: b.bytes.length, created_at: b.created_at })) });
    const file = content && box.find((b) => b.id === content[1]);
    if (file) { res.writeHead(200); return res.end(file.bytes); }
    json(404, { code: 'not_found' });
  });
  const hash = (b: Buffer) => createHash('sha1').update(b).digest('hex');
  const pathOf = (e: Entry): string => { const up = box.find((b) => b.id === e.parent); return up ? `${pathOf(up)}/${e.name}` : e.name; };
  const at = { gateway: await listen(gateway), backend: '', agent: '' };
  const data = await mkdtemp(join(import.meta.dirname, 'tmp-'));
  process.env.MAW_GATEWAY_LIST = `${at.gateway}/list`;
  process.env.MAW_DATA_DIR = data;

  const { server: agent } = await import('../src/server.ts');
  at.agent = await listen(agent);
  const wick = new RealSprite(at.agent, 'a-pretend-fly-token');
  let agentToken = '';
  const s = await shop({ sprite: () => ({ chat: (r) => { agentToken = r.agentToken; return wick.chat(r); } }), limits: { chatsPerMinute: 1000, chatsPerVisitorPerDay: 1000, chatsPerDay: 1000, ...o.limits } });
  const backend = serve(o.pictures === false ? s.app : withCardPictures(s.app));
  at.backend = await listen(backend);
  process.env.MAW_BACKEND_URL = at.backend;

  return {
    ...s, gemini, box, at, wick, lastToken: () => agentToken,
    /** Sends a chat message with a planned set of Gemini answers. */
    say: async (v: any, text: string, ...script: Script) => {
      gemini.script = script; gemini.seen = [];
      const r = await v('POST', '/chat', { text });
      return { ...r, text: r.body.text as string, code: r.body.error?.code, left: gemini.script.length };
    },
    path: pathOf,
    close: async () => { for (const x of [gateway, agent, backend]) { x.close(); x.closeAllConnections(); } await rm(data, { recursive: true, force: true }); },
  };
}
