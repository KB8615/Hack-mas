/** `npm run dev`: the same handler the site will use, on http://localhost:8787. */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { Readable } from 'node:stream';

const root = join(import.meta.dirname, '..');
process.chdir(root);
if (!existsSync('.env')) {
  const secret = (n: number) => randomBytes(n).toString('base64url');
  const fill: Record<string, string> = { APP_SECRET: secret(36), CRON_SECRET: secret(24), OWNER_PASSWORD: secret(12), JUDGE_PASSWORD: secret(12), SPRITE_MODE: 'fake' };
  writeFileSync('.env', readFileSync('.env.example', 'utf8').replace(/^([A-Z_]+)=.*$/gm, (all, k: string) => (fill[k] ? `${k}=${fill[k]}` : all)), { mode: 0o600 });
  console.log('Made Backend/.env with fresh practice passwords. Open that file to see them.');
}
process.loadEnvFile('.env');
const { handle } = await import('./index.ts');
const port = Number(process.env.PORT || 8787);

createServer(async (req, res) => {
  try {
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
    headers.delete('x-vercel-forwarded-for');
    headers.set('x-real-ip', req.socket.remoteAddress ?? 'local');
    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : (Readable.toWeb(req) as ReadableStream);
    const out = await handle(new Request(`http://${req.headers.host ?? `localhost:${port}`}${req.url}`, { method: req.method, headers, body, duplex: 'half' } as RequestInit));
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(port, '127.0.0.1', () => console.log(`The post office is open at http://localhost:${port}/api/health`));
