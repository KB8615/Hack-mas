import { createHash, createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export class HttpError extends Error {
  status: number;
  code: string;
  extra?: Record<string, unknown>;
  constructor(status: number, code: string, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.status = status; this.code = code; this.extra = extra;
  }
}
export const notFound = (what = 'That') => new HttpError(404, 'not_found', `${what} could not be found.`);

const SAFE_HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'cache-control': 'private, no-store' };
export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...SAFE_HEADERS, ...headers } });
}
export function file(body: string | Uint8Array, type: string, headers: Record<string, string> = {}): Response {
  return new Response(body as BodyInit, { headers: { 'content-type': type, 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'", ...SAFE_HEADERS, ...headers } });
}

const MAX_BODY = 64 * 1024;
export async function readBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.output<T>> {
  if (!/^application\/json\b/i.test(req.headers.get('content-type') ?? '')) throw new HttpError(415, 'json_only', 'Please send JSON.');
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (req.body) for await (const c of req.body as unknown as AsyncIterable<Uint8Array>) {
    size += c.byteLength;
    if (size > MAX_BODY) throw new HttpError(413, 'too_big', 'That is too much to send at once.');
    chunks.push(c);
  }
  let data: unknown;
  try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'bad_json', 'That JSON could not be read.'); }
  return check(schema, data);
}
export function check<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  throw new HttpError(422, 'invalid', 'Some details need another look.', { fields: r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
}

/** What went wrong and where, without the message, which could quote someone's address or words. */
export function safeError(e: unknown): string {
  const x = (e ?? {}) as { name?: string; code?: unknown; stack?: string };
  const where = (x.stack ?? '').split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 6).join('\n');
  return `${x.name ?? 'Error'}${typeof x.code === 'string' ? ` ${x.code}` : ''}${where ? `\n${where}` : ''}`;
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const sameSecret = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

/** Each kind of token has its own key, so one can never pass for another. */
export class Signer {
  private secret: string;
  constructor(secret: string) { this.secret = secret; }
  private mac(kind: string, body: string) {
    const key = Buffer.from(hkdfSync('sha256', this.secret, 'make-a-wish', kind, 32));
    return createHmac('sha256', key).update(body).digest('base64url');
  }
  sign(kind: string, body: string) { return `${body}.${this.mac(kind, body)}`; }
  open(kind: string, token: string): string | null {
    const at = token.lastIndexOf('.');
    if (at < 1) return null;
    const body = token.slice(0, at);
    return sameSecret(token.slice(at + 1), this.mac(kind, body)) ? body : null;
  }
}

const EMAIL = /[^\s@<>()[\]",;:]+@[^\s@<>()[\]",;:]+\.[^\s@<>()[\]",;:]+/gu;
/** Email addresses never go to the AI model, wherever they were typed. */
export function hideEmails<T>(value: T): T {
  if (typeof value === 'string') return value.replace(EMAIL, '[email address kept private]') as T;
  if (Array.isArray(value)) return value.map(hideEmails) as T;
  if (value && typeof value === 'object' && !(value instanceof Date)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, hideEmails(v)])) as T;
  return value;
}
