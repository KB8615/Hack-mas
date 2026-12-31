/**
 * What the Next.js app mounts. In app/api/[...path]/route.ts:
 *   import { handle } from '@make-a-wish/backend';
 *   export const runtime = 'nodejs';
 *   export const maxDuration = 60;
 *   export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
 */
import { createApp } from './app.ts';
import { configFromEnv } from './config.ts';
import { openHostedDb, openLocalDb } from './db.ts';
import { safeError } from './http.ts';
import { chooseMailer, SettingsError } from './mailer.ts';
import { spriteFromEnv } from './real-sprite.ts';
import { FakeSprite, NoSprite, type AgentFetch } from './sprite.ts';

type Handle = (req: Request) => Promise<Response>;
let ready: Promise<Handle> | undefined;

async function start(): Promise<Handle> {
  const config = configFromEnv();
  const mailer = chooseMailer(process.env);
  const url = process.env.DATABASE_URL;
  if (!url && config.production) throw new SettingsError('DATABASE_URL is needed in production.');
  const db = url ? await openHostedDb(url) : await openLocalDb(process.env.LOCAL_DB_DIR || '.data/pglite');
  const ask: AgentFetch = async (path, token) => (await app(new Request(`http://localhost${path}`, { headers: { authorization: `Bearer ${token}` } }))).json();
  const wick = process.env.SPRITE_MODE === 'fake' && !config.production ? new FakeSprite(ask) : spriteFromEnv(process.env);
  const app = createApp({ db, sprite: wick ?? new NoSprite(), box: wick, mailer, config });
  return app;
}

export async function handle(req: Request): Promise<Response> {
  ready ??= start();
  try { return await (await ready)(req); } catch (e) {
    ready = undefined;
    console.error('The backend could not start:', e instanceof SettingsError ? e.message : safeError(e));
    return Response.json({ error: { code: 'closed', message: 'The post office is not open yet.' } }, { status: 503 });
  }
}
