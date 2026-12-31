/**
 * Proves the hosted build stands on its own. It builds the site with only the files Vercel would
 * trace, copies them to an empty temporary folder far from node_modules, starts them with production
 * settings and a real Postgres connection string, and walks through the main journey.
 * No email can leave: MAIL_MODE is off, which is also what a hosted site does without Gmail settings.
 */
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { PGlite } from '../../Backend/node_modules/@electric-sql/pglite/dist/index.js';
import { PGLiteSocketServer } from '../../Backend/node_modules/@electric-sql/pglite-socket/dist/index.js';

const here = join(import.meta.dirname, '..');
const env = { ...process.env, MAW_STANDALONE: '1', NEXT_TELEMETRY_DISABLED: '1' };
if (!process.argv.includes('--no-build')) {
  const b = spawnSync(process.execPath, ['node_modules/next/dist/bin/next', 'build'], { cwd: here, env, encoding: 'utf8' });
  if (b.status) { console.error(b.stdout, b.stderr); process.exit(1); }
  console.log('built');
}
const freePort = () => new Promise<number>((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => ok(port)); }); });

const box = mkdtempSync(join(tmpdir(), 'make-a-wish-'));
let site: ChildProcess | undefined;
const pg = new PGLiteSocketServer({ db: await PGlite.create(), port: await freePort(), host: '127.0.0.1', maxConnections: 10 } as any);
let log = '';
try {
  // Links are made again inside the copy, so nothing can reach back into the real project.
  const from = join(here, '.next/hosted/standalone'), links: [string, string][] = [];
  cpSync(from, box, { recursive: true, filter: (f) => {
    if (lstatSync(f).isSymbolicLink()) {
      const real = realpathSync(f), inside = relative(from, real);
      links.push([relative(from, f), inside.startsWith('..') ? relative(join(here, '..'), real) : inside]);
      return false;
    }
    return !/[\\/]\.env/.test(f);
  } });
  for (const [at, to] of links) { mkdirSync(dirname(join(box, at)), { recursive: true }); symlinkSync(join(box, to), join(box, at), 'junction'); }
  cpSync(join(here, '.next/hosted/static'), join(box, 'Frontend/.next/hosted/static'), { recursive: true });
  cpSync(join(here, 'public'), join(box, 'Frontend/public'), { recursive: true });
  await pg.start();
  const port = await freePort(), secret = () => randomBytes(30).toString('base64url');
  const judge = secret(), base = `http://localhost:${port}`;
  const dbPort = (pg as any).server.address().port;
  site = spawn(process.execPath, ['server.js'], {
    cwd: join(box, 'Frontend'),
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, NODE_ENV: 'production', PORT: String(port), HOSTNAME: 'localhost', APP_SECRET: secret(), CRON_SECRET: secret(), OWNER_PASSWORD: secret(), JUDGE_PASSWORD: judge, DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${dbPort}/postgres`, NEXT_TELEMETRY_DISABLED: '1' },
  });
  site.stdout!.on('data', (d) => { log += d; }); site.stderr!.on('data', (d) => { log += d; });
  for (let i = 0; ; i++) { try { if ((await fetch(`${base}/api/health`)).ok) break; } catch { /* not up yet */ } if (i > 60 || site.exitCode !== null) throw new Error('The site did not start.'); await new Promise((r) => setTimeout(r, 250)); }

  let cookie = '', bad = 0;
  const say = (what: string, ok: unknown, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more ? ` (${more})` : ''}`); if (!ok) bad++; };
  const call = async (method: string, path: string, body?: unknown) => {
    const t = performance.now();
    const r = await fetch(`${base}/api${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const raw = Buffer.from(await r.arrayBuffer());
    return { r, raw, ms: Math.round(performance.now() - t), get body() { return JSON.parse(raw.toString()); } };
  };
  say('signed-out visitors are turned away', (await call('GET', '/me')).r.status === 401);
  const inn = await call('POST', '/session', { password: judge });
  const set = inn.r.headers.get('set-cookie') ?? '';
  say('sign in, with a secure host-only cookie', inn.r.status === 201 && set.startsWith('__Host-wish=') && set.includes('Secure'));
  cookie = set.split(';')[0];
  say('people from Postgres', (await call('GET', '/people')).body.people.length === 10);
  const p = await call('POST', '/cards/preview', { message: 'नमस्ते, happy birthday', palette: 'garden' });
  say('card preview (fonts and WebAssembly)', p.body.svg?.includes('<svg') && !p.body.missingCharacters.length, `${p.ms} ms, ${Math.round(p.raw.length / 1024)} KB`);
  const card = (await call('GET', '/cards')).body.cards[0];
  const png = await call('GET', `/cards/${card.id}/card.png`);
  say('card PNG (native part)', png.raw.subarray(1, 4).toString() === 'PNG', `${png.ms} ms, ${Math.round(png.raw.length / 1024)} KB`);
  say('print page', (await call('GET', `/cards/${card.id}/print?paper=a4`)).raw.includes('@page'));
  const chat = await call('POST', '/chat', { text: 'Hello Wick' });
  say('chat says Wick is away, because no Sprite is set', chat.r.status === 503 && chat.body.error.code === 'wick_away');
  say('the keepsake box says it is not connected, and keeps nothing', (await call('GET', '/keepsakes')).body.error?.code === 'box_not_connected' && (await call('POST', '/keepsakes/cards', { cardId: card.id })).r.status === 503);
  const letter = (await call('GET', '/outbox')).body.letters[0];
  say('a pretend address is refused', (await call('POST', `/outbox/${letter.id}/approve`, { contentHash: letter.contentHash, send: true })).body.error?.code === 'pretend_address');
  const mine = (await call('PATCH', `/outbox/${letter.id}`, { recipientEmail: 'someone@not-a-real-place.dev' })).body;
  const sent = (await call('POST', `/outbox/${letter.id}/approve`, { contentHash: mine.contentHash, send: true })).body;
  say('without Gmail settings nothing is sent, and it says so', sent.status === 'failed' && !sent.mayHaveBeenSent, sent.problem);
  for (const path of ['/', '/year', '/people', '/cards', '/wick', '/outbox', '/keepsakes']) {
    const r = await fetch(base + path, { headers: { cookie }, redirect: 'manual' });
    if (path === '/' || process.argv.includes('--pages')) say(`page ${path}`, r.status === 200 || (path === '/' && r.status === 307), String(r.status));
  }
  if (bad) process.exitCode = 1;
  if (bad) console.log(log);
} catch (e) { console.error(e, log); process.exitCode = 1; } finally {
  site?.kill();
  await new Promise((r) => setTimeout(r, 400));
  await pg.stop();
  rmSync(box, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
process.exit();
