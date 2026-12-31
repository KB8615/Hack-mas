import { createHash } from 'node:crypto';

/** The backend said no. `message` is written to be shown to people. */
export class OfficeError extends Error {
  status: number;
  fields?: unknown;
  constructor(status: number, message: string, fields?: unknown) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

/** The post office's back room (the backend), opened for one visitor for a few minutes. */
export class Office {
  private base: string;
  private token: string;
  constructor(base: string | undefined, token: string) {
    const url = base ? new URL(base) : undefined;
    if (!url) throw new Error('MAW_BACKEND_URL is not set');
    const local = ['localhost', '127.0.0.1'].includes(url.hostname);
    if (url.protocol !== 'https:' && !local) throw new Error('MAW_BACKEND_URL must use https');
    this.base = url.origin;
    this.token = token;
  }

  /**
   * Names this visitor's own shelf, on the Sprite and in Box. The visitor id is the first part of the token.
   * Trust it only after the backend has accepted the token, because only the backend can check it.
   */
  get visitorKey() {
    return createHash('sha256').update(this.token.split('~')[0]).digest('hex').slice(0, 16);
  }

  private async send(method: string, path: string, body?: unknown): Promise<Response> {
    const res = await fetch(`${this.base}/api/agent${path}`, {
      method,
      headers: { authorization: `Bearer ${this.token}`, accept: 'application/json', ...(body !== undefined && { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error', // so the token never follows a redirect elsewhere
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return res;
    const { error } = (await res.json().catch(() => ({}))) as { error?: { message?: string; fields?: unknown } };
    throw new OfficeError(res.status, error?.message ?? 'The back room did not answer properly.', error?.fields);
  }
  async ask(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown): Promise<any> {
    return (await this.send(method, path, body)).json();
  }
  /** The finished card as a PNG. Needs the backend endpoint proposed in Agent/README.md. */
  async cardPicture(id: string): Promise<Uint8Array> {
    return new Uint8Array(await (await this.send('GET', `/cards/${id}/card.png`)).arrayBuffer());
  }
}

const EMAIL = /[^\s@<>()[\]",;:]+@[^\s@<>()[\]",;:]+\.[^\s@<>()[\]",;:]+/gu;
/** Email addresses never go to the AI model. The backend hides its own; this covers Box files. */
export const hideEmails = (s: string) => s.replace(EMAIL, '[email address kept private]');
