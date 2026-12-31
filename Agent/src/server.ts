import { createServer, type IncomingMessage } from 'node:http';
import { keepCard, look, MAX_LIST, saveList } from './keepsakes.ts';
import { Office, OfficeError } from './office.ts';
import { chat, type Message } from './wick.ts';

const CHAT_DEADLINE = 45_000; // the backend stops waiting at 50 seconds

class Refusal extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

async function readJson(req: IncomingMessage, max: number): Promise<any> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > max) throw new Refusal(413, 'too big');
    chunks.push(c as Buffer);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (data && typeof data === 'object') return data;
  } catch { /* answered below */ }
  throw new Refusal(400, 'bad request');
}

function messagesIn(data: any): Message[] {
  const list = data.messages;
  const ok = Array.isArray(list) && list.length > 0 && list.length <= 40 && list.at(-1)?.author === 'person'
    && list.every((m) => (m?.author === 'person' || m?.author === 'wick') && typeof m.text === 'string' && m.text.length <= 4000);
  if (!ok) throw new Refusal(400, 'bad request');
  return list.map(({ author, text }) => ({ author, text }));
}

/** Fly lets only our token through to here. Then every route needs a visitor's token, which the backend checks. */
export const server = createServer(async (req, res) => {
  const started = Date.now(), seen = { requests: 0 };
  const path = new URL(req.url ?? '/', 'http://wick').pathname;
  const answer = (status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
    // No words, names or tokens in the log.
    console.log(JSON.stringify({ route: `${req.method} ${path.slice(0, 20)}`, status, ms: Date.now() - started, gemini: seen.requests || undefined }));
  };
  try {
    if (req.method === 'GET' && path === '/health') return answer(200, { ok: true, backend: Boolean(process.env.MAW_BACKEND_URL) });
    const token = req.headers['x-maw-agent-token'];
    if (typeof token !== 'string' || !/^[\w~.-]{20,400}$/.test(token)) throw new Refusal(401, 'token needed');
    const office = new Office(process.env.MAW_BACKEND_URL, token);

    if (req.method === 'POST' && path === '/chat') {
      return answer(200, await chat(office, messagesIn(await readJson(req, 256_000)), seen, AbortSignal.timeout(CHAT_DEADLINE)));
    }
    if (path === '/keepsakes' || path.startsWith('/keepsakes/')) {
      const visitorKey = async () => { await office.ask('GET', '/upcoming'); return office.visitorKey; };
      if (req.method === 'GET' && path === '/keepsakes') return answer(200, await look(await visitorKey()));
      if (req.method === 'POST' && path === '/keepsakes/lists') {
        const { name, text } = await readJson(req, MAX_LIST * 2);
        if (typeof name !== 'string' || typeof text !== 'string' || !text.trim() || Buffer.byteLength(text) > MAX_LIST) throw new Refusal(400, 'bad request');
        return answer(201, await saveList(await visitorKey(), name, text));
      }
      if (req.method === 'POST' && path === '/keepsakes/cards') {
        const { cardId } = await readJson(req, 1000);
        if (typeof cardId !== 'string' || !/^[0-9a-f-]{36}$/.test(cardId)) throw new Refusal(400, 'bad request');
        const { personId } = await office.ask('GET', `/cards/${cardId}`);
        const name = personId ? (await office.ask('GET', `/people/${personId}`)).name : '';
        return answer(201, await keepCard(office.visitorKey, name, await office.cardPicture(cardId)));
      }
    }
    throw new Refusal(404, 'not found');
  } catch (e) {
    const status = e instanceof Refusal ? e.status : e instanceof OfficeError && [401, 404].includes(e.status) ? e.status : 502;
    // Messages can hold a private address, so only the kind of error is logged.
    const x = e as { name?: string; status?: number; code?: string; cause?: { code?: string } };
    if (status === 502) console.error(JSON.stringify({ trouble: x.constructor?.name ?? x.name, status: x.status, code: x.code ?? x.cause?.code }));
    if (!res.headersSent) answer(status, { error: e instanceof Refusal ? e.message : 'not available' });
  }
});

if (import.meta.main) server.listen(Number(process.env.PORT ?? 8080), '0.0.0.0', () => console.log('Wick is at the counter.'));
