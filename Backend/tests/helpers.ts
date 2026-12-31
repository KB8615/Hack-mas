import { createApp } from '../src/app.ts';
import type { Config } from '../src/config.ts';
import { openLocalDb, type Db } from '../src/db.ts';
import { FakeMailer, type Mailer } from '../src/mailer.ts';
import { FakeSprite, type KeepsakeBox, type Sprite } from '../src/sprite.ts';

export const OWNER = 'owner-password-for-tests', JUDGE = 'judge-password-for-tests', CRON = 'cron-secret-for-tests';
export const limits = { emailsPerVisitorPerDay: 3, emailsAllJudgesPerDay: 25, emailsPerDay: 40, chatsPerVisitorPerDay: 20, chatsPerDay: 150, chatsPerMinute: 5, keepsakesPerVisitorPerDay: 20, keepsakesPerDay: 200, signInTriesPer15Min: 5, judgeVisitsPerHour: 100 };

export async function shop(o: { now?: string; sprite?: (f: FakeSprite) => Sprite; box?: KeepsakeBox | null; mailer?: (f: FakeMailer) => Mailer; config?: Partial<Config>; limits?: Partial<Config['limits']>; db?: Db } = {}) {
  const db = o.db ?? (await openLocalDb());
  const clock = { now: new Date(o.now ?? '2027-01-04T04:00:00Z') };
  const fake = new FakeMailer();
  const wick: FakeSprite = new FakeSprite(async (p, t) => (await app(new Request(`http://localhost${p}`, { headers: { authorization: `Bearer ${t}` } }))).json());
  const config: Config = { appSecret: 'x'.repeat(40), ownerPassword: OWNER, judgePassword: JUDGE, cronSecret: CRON, timeZone: 'Asia/Kolkata', production: false, ownerReminderEmail: '', ...o.config, limits: { ...limits, ...o.limits } };
  const app = createApp({ db, sprite: o.sprite?.(wick) ?? wick, box: o.box === undefined ? wick : o.box ?? undefined, mailer: o.mailer?.(fake) ?? fake, config, now: () => new Date(clock.now) });
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app(new Request(`http://localhost${path}`, { method, headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }));
    const type = res.headers.get('content-type') ?? '';
    return { status: res.status, headers: res.headers, body: type.includes('json') ? await res.json() as any : Buffer.from(await res.arrayBuffer()) as any };
  };
  const signIn = async (password = OWNER) => {
    const r = await call('POST', '/api/session', { password });
    const cookie = r.headers.get('set-cookie')!.split(';')[0];
    return Object.assign((method: string, path: string, body?: unknown, h: Record<string, string> = {}) => call(method, `/api${path}`, body, { cookie, ...h }), { cookie });
  };
  return { db, clock, fake, app, call, signIn, config };
}
export type Visitor = Awaited<ReturnType<Awaited<ReturnType<typeof shop>>['signIn']>>;

export const asha = { name: 'Asha', relationship: 'Sister', email: 'asha@mail.local.in', birthMonth: 1, birthDay: 8, birthYear: 1990, notes: ['Likes blueberry cake'] };
export async function letter(v: Visitor, extra: object = {}) {
  const p = (await v('POST', '/people', asha)).body;
  const card = (await v('POST', '/cards', { personId: p.id, design: { toName: 'Asha' } })).body;
  const l = (await v('POST', '/outbox', { personId: p.id, cardId: card.id, subject: 'Happy birthday', message: 'Hello!', ...extra })).body;
  return { p, card, l };
}
