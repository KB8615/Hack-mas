import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import * as cards from './cards.ts';
import type { Config } from './config.ts';
import { iso, isTimeZone, todayIn, type Day } from './dates.ts';
import { giveBack, take, takePlace, type Db } from './db.ts';
import { fillWithDummyPeople } from './dummy.ts';
import { check, file, hideEmails, HttpError, json, notFound, readBody, safeError, sameSecret, sha256, Signer } from './http.ts';
import type { Mailer } from './mailer.ts';
import * as letters from './outbox.ts';
import * as people from './people.ts';
import { designSchema, optionsGuide } from './postcard/options.ts';
import { toPng } from './postcard/png.ts';
import { PAPERS, printPage } from './postcard/print.ts';
import { renderCard } from './postcard/render.ts';
import { dailyCheck, showReminder, writeReminders } from './reminders.ts';
import type { ChatReply, KeepsakeBox, Sprite } from './sprite.ts';

export interface Deps { db: Db; sprite: Sprite; /** Left out when no Sprite is set up. */ box?: KeepsakeBox; mailer: Mailer; config: Config; now?: () => Date }

const DAY = 86_400_000;
/** Gemini's free allowance starts afresh at midnight here, so the chat day does too. */
const CHAT_DAY_ZONE = 'America/Los_Angeles';
/** In bytes. The worst a tidy list can do in JSON is double, so this always fits the 64 KB body limit. */
const MAX_LIST = 30_000;
const OWNER_SESSION = 14 * DAY, JUDGE_SESSION = 14 * DAY, AGENT_TOKEN = 15 * 60_000;

type Role = 'owner' | 'judge';
interface Ctx {
  req: Request; url: URL; id: string; id2: string; now: Date;
  visitor: string; role: Role; session: string; timeZone: string; today: Day;
}
type Handler = (c: Ctx) => Promise<Response>;
type Door = 'open' | 'person' | 'agent' | 'cron';
interface Route { method: string; path: RegExp; door: Door; run: Handler }

export function createApp({ db, sprite, box, mailer, config, now = () => new Date() }: Deps) {
  const signer = new Signer(config.appSecret);
  const routes: Route[] = [];
  const on = (door: Door, method: string, path: string, run: Handler) =>
    routes.push({ door, method, run, path: new RegExp(`^/api${path.replace(/:id2?/g, '([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})').replace(/\./g, '\\.')}/?$`) });

  /* ---------- the front door ---------- */

  const isSecure = (c: { url: URL; req: Request }) => config.production || c.url.protocol === 'https:';
  const cookieName = (secure: boolean) => (secure ? '__Host-wish' : 'wish');
  const cookie = (c: Ctx, value: string, ms: number) =>
    `${cookieName(isSecure(c))}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ms / 1000)}${isSecure(c) ? '; Secure' : ''}`;
  const caller = (req: Request) => sha256(`caller:${config.appSecret}:${req.headers.get('x-vercel-forwarded-for') ?? req.headers.get('x-real-ip') ?? 'unknown'}`).slice(0, 32);

  on('open', 'POST', '/session', async (c) => {
    const { password } = await readBody(c.req, z.strictObject({ password: z.string().min(1).max(200) }));
    const who = caller(c.req);
    const bucket = String(Math.floor(c.now.getTime() / (15 * 60_000)));
    const soon = new Date(c.now.getTime() + DAY);
    // Counted before checking, so many guesses at once cannot slip past. A right answer is given back.
    if (!(await take(db, `signin:${who}`, bucket, config.limits.signInTriesPer15Min, soon))) throw new HttpError(429, 'too_many_tries', 'Too many tries. Please wait a quarter of an hour.');
    const owner = sameSecret(password, config.ownerPassword), judge = sameSecret(password, config.judgePassword);
    if (!owner && !judge) throw new HttpError(401, 'wrong_password', 'That is not the password. Have another go.');
    await giveBack(db, `signin:${who}`, bucket);
    const role: Role = owner ? 'owner' : 'judge';
    const sid = randomBytes(32).toString('base64url'), life = owner ? OWNER_SESSION : JUDGE_SESSION;
    if (judge && !(await take(db, `visits:${who}`, String(Math.floor(c.now.getTime() / 3_600_000)), config.limits.judgeVisitsPerHour, soon))) throw new HttpError(429, 'too_many_visits', 'The post office is busy. Please try again in an hour.');
    await db.tx(async (q) => {
      let visitor: string;
      const today = todayIn(config.timeZone, c.now);
      if (owner) {
        await q.query(`insert into visitors (id, role, time_zone, created_at) values ($1,'owner',$2,$3) on conflict do nothing`, [randomUUID(), config.timeZone, c.now]);
        [{ id: visitor }] = await q.query(`select id from visitors where role = 'owner'`) as [{ id: string }];
      } else {
        visitor = randomUUID();
        await q.query(`insert into visitors (id, role, time_zone, created_at, expires_at) values ($1,'judge',$2,$3,$4)`, [visitor, config.timeZone, c.now, new Date(c.now.getTime() + JUDGE_SESSION)]);
        await fillWithDummyPeople(q, visitor, today, c.now);
        await writeReminders(q, visitor, today, c.now);
      }
      await q.query('insert into sessions (id_hash, visitor_id, created_at, expires_at) values ($1,$2,$3,$4)', [sha256(sid), visitor, c.now, new Date(c.now.getTime() + life)]);
    });
    return json({ role }, 201, { 'set-cookie': cookie(c, signer.sign('session', sid), life) });
  });
  on('person', 'DELETE', '/session', async (c) => {
    await db.query('delete from sessions where id_hash = $1', [c.session]);
    return json({ ok: true }, 200, { 'set-cookie': cookie(c, '', 0) });
  });

  async function person(c: Ctx) {
    const name = cookieName(isSecure(c));
    const raw = (c.req.headers.get('cookie') ?? '').split(/;\s*/).find((x) => x.startsWith(`${name}=`))?.slice(name.length + 1);
    const sid = raw && signer.open('session', raw);
    const [s] = sid ? await db.query('select s.id_hash, v.id, v.role, v.time_zone from sessions s join visitors v on v.id = s.visitor_id where s.id_hash = $1 and s.expires_at > $2', [sha256(sid), c.now]) : [];
    if (!s) throw new HttpError(401, 'signed_out', 'Please sign in first.');
    Object.assign(c, { visitor: s.id, role: s.role, session: s.id_hash, timeZone: s.time_zone, today: todayIn(s.time_zone, c.now) });
  }
  async function agent(c: Ctx) {
    const token = /^Bearer (\S+)$/.exec(c.req.headers.get('authorization') ?? '')?.[1];
    const [visitor, until] = (token && signer.open('agent', token))?.split('~') ?? [];
    const [v] = visitor && Number(until) > c.now.getTime() ? await db.query('select id, role, time_zone from visitors where id = $1', [visitor]) : [];
    if (!v) throw new HttpError(401, 'bad_token', 'This token is missing, wrong or out of date.');
    Object.assign(c, { visitor: v.id, role: v.role, timeZone: v.time_zone, today: todayIn(v.time_zone, c.now) });
  }
  const agentToken = (visitor: string, at: Date) => signer.sign('agent', `${visitor}~${at.getTime() + AGENT_TOKEN}`);

  /** Browsers say where a request came from. Anything that changes data must come from our own pages. */
  function sameSite(c: Ctx) {
    if (c.req.method === 'GET') return;
    const from = c.req.headers.get('origin');
    const host = c.req.headers.get('x-forwarded-host') ?? c.req.headers.get('host') ?? c.url.host;
    const site = c.req.headers.get('sec-fetch-site');
    let ok = !site || site === 'same-origin' || site === 'none';
    if (from) try { ok &&= new URL(from).host === host; } catch { ok = false; }
    if (!ok) throw new HttpError(403, 'wrong_place', 'That request came from another site.');
  }

  /* ---------- for people ---------- */

  on('open', 'GET', '/health', async () => { await db.query('select 1'); return json({ ok: true }); });
  on('person', 'GET', '/me', async (c) => json({ role: c.role, timeZone: c.timeZone, today: iso(c.today) }));
  on('person', 'PATCH', '/me', async (c) => {
    const { timeZone } = await readBody(c.req, z.strictObject({ timeZone: z.string().max(60).refine(isTimeZone, { error: 'That time zone is not one we know.' }) }));
    await db.query('update visitors set time_zone = $2 where id = $1', [c.visitor, timeZone]);
    return json({ role: c.role, timeZone, today: iso(todayIn(timeZone, c.now)) });
  });

  const P = { list: (c: Ctx) => people.listPeople(db, c.visitor, c.today), get: (c: Ctx, id = c.id) => people.getPerson(db, c.visitor, id, c.today) };
  on('person', 'GET', '/people', async (c) => json({ people: await P.list(c) }));
  on('person', 'POST', '/people', async (c) => {
    const p = await readBody(c.req, people.newPerson);
    return json(await P.get(c, await db.tx((q) => people.addPerson(q, c.visitor, p, c.today, c.now))), 201);
  });
  on('person', 'GET', '/people/:id', async (c) => json(await P.get(c)));
  on('person', 'PATCH', '/people/:id', async (c) => {
    const e = await readBody(c.req, people.editPerson);
    await db.tx((q) => people.changePerson(q, c.visitor, c.id, e, c.today, c.now));
    return json(await P.get(c));
  });
  on('person', 'DELETE', '/people/:id', async (c) => { await db.tx((q) => people.removePerson(q, c.visitor, c.id)); return json({ ok: true }); });
  on('person', 'POST', '/people/:id/notes', async (c) => { await people.addNote(db, c.visitor, c.id, (await readBody(c.req, people.newNote)).text, c.now); return json(await P.get(c), 201); });
  on('person', 'PATCH', '/people/:id/notes/:id2', async (c) => { await people.changeNote(db, c.visitor, c.id, c.id2, (await readBody(c.req, people.newNote)).text); return json(await P.get(c)); });
  on('person', 'DELETE', '/people/:id/notes/:id2', async (c) => { await people.changeNote(db, c.visitor, c.id, c.id2, null); return json(await P.get(c)); });
  on('person', 'GET', '/upcoming', async (c) => json({ date: iso(c.today), timeZone: c.timeZone, ...people.upcoming(await P.list(c), c.today) }));

  on('person', 'GET', '/reminders', async (c) => json({ reminders: (await db.query('select * from reminders where visitor_id = $1 order by created_at desc, kind desc, title limit 100', [c.visitor])).map(showReminder) }));
  on('person', 'POST', '/reminders/:id/read', async (c) => {
    const [r] = await db.query('update reminders set read_at = coalesce(read_at, $3) where visitor_id = $1 and id = $2 returning *', [c.visitor, c.id, c.now]);
    if (!r) throw notFound('That reminder');
    return json(showReminder(r));
  });

  const drawn = (design: unknown) => {
    const { svg, trimmed, missingCharacters } = renderCard(check(designSchema, design));
    return { svg, trimmed, missingCharacters };
  };
  on('open', 'GET', '/postcard-options', async () => json(optionsGuide));
  on('person', 'POST', '/cards/preview', async (c) => json(drawn(await readBody(c.req, z.record(z.string(), z.unknown())))));
  on('person', 'GET', '/cards', async (c) => json({ cards: (await db.query('select * from cards where visitor_id = $1 order by updated_at desc, id', [c.visitor])).map(cards.showCard) }));
  on('person', 'POST', '/cards', async (c) => { const b = await readBody(c.req, cards.newCard); return json(await db.tx((q) => cards.addCard(q, c.visitor, b, c.now)), 201); });
  on('person', 'GET', '/cards/:id', async (c) => json(await cards.getCard(db, c.visitor, c.id)));
  on('person', 'PATCH', '/cards/:id', async (c) => { const b = await readBody(c.req, cards.editCard); return json(await db.tx((q) => cards.changeCard(q, c.visitor, c.id, b, c.now))); });
  on('person', 'DELETE', '/cards/:id', async (c) => { await db.tx((q) => cards.removeCard(q, c.visitor, c.id, c.now)); return json({ ok: true }); });
  const art = async (c: Ctx) => renderCard((await cards.getCard(db, c.visitor, c.id)).design).svg;
  on('person', 'GET', '/cards/:id/card.svg', async (c) => file(await art(c), 'image/svg+xml; charset=utf-8'));
  on('person', 'GET', '/cards/:id/card.png', async (c) => file(toPng(await art(c)), 'image/png', c.url.searchParams.has('download') ? { 'content-disposition': 'attachment; filename="birthday-card.png"' } : {}));
  on('person', 'GET', '/cards/:id/print', async (c) => file(printPage(await art(c), check(z.enum(PAPERS), c.url.searchParams.get('paper') ?? 'card')), 'text/html; charset=utf-8'));

  const L = { get: (c: Ctx) => letters.getLetter(db, c.visitor, c.id) };
  on('person', 'GET', '/outbox', async (c) => json({ letters: await letters.listLetters(db, c.visitor, c.now) }));
  on('person', 'POST', '/outbox', async (c) => { const b = await readBody(c.req, letters.personDraft); return json(await db.tx((q) => letters.draftLetter(q, c.visitor, b, 'person', c.now)), 201); });
  on('person', 'GET', '/outbox/:id', async (c) => json(await L.get(c)));
  on('person', 'PATCH', '/outbox/:id', async (c) => { const b = await readBody(c.req, letters.personEdit); return json(await db.tx((q) => letters.editLetter(q, c.visitor, c.id, b, c.now))); });
  on('person', 'DELETE', '/outbox/:id', async (c) => { await db.tx((q) => letters.removeLetter(q, c.visitor, c.id)); return json({ ok: true }); });
  on('person', 'POST', '/outbox/:id/approve', async (c) => {
    const b = await readBody(c.req, letters.approval);
    const l = await letters.approveLetter(db, c.visitor, c.session, c.id, b.contentHash, b.sendAgain, c.now);
    return json(b.send ? await letters.sendLetter(db, mailer, config, c, c.id, c.now) : l);
  });
  on('person', 'POST', '/outbox/:id/unapprove', async (c) => json(await letters.unapproveLetter(db, c.visitor, c.id, c.now)));
  on('person', 'POST', '/outbox/:id/send', async (c) => json(await letters.sendLetter(db, mailer, config, c, c.id, c.now)));

  const said = (r: any) => ({ author: r.author as 'person' | 'wick', text: r.body as string, choices: r.choices ?? undefined, at: r.created_at });
  const history = async (visitor: string, n: number) => (await db.query('select * from (select * from chat_messages where visitor_id = $1 order by id desc limit $2) t order by id', [visitor, n])).map(said);
  on('person', 'GET', '/chat', async (c) => json({ messages: await history(c.visitor, 100) }));
  const DO_IT_YOURSELF = 'You can still make and send cards yourself.';
  const chatLimits = {
    busy: () => new HttpError(429, 'chat_busy', 'One moment, please! I have a queue at the counter. Ask me again in a minute.'),
    visitor: () => new HttpError(429, 'chat_visitor_limit', `We have had a lovely long chat, and my wick needs trimming. I can talk with you again after midnight in California. ${DO_IT_YOURSELF}`),
    resting: () => new HttpError(429, 'chat_resting', `So many visitors today! I have burned low and am resting until midnight in California. ${DO_IT_YOURSELF}`),
  };
  on('person', 'POST', '/chat', async (c) => {
    const { text } = await readBody(c.req, z.strictObject({ text: z.string().trim().min(1).max(1000) }));
    const day = iso(todayIn(CHAT_DAY_ZONE, c.now)), later = new Date(c.now.getTime() + 3 * DAY);
    const mine = `chat:${c.visitor}`, all = 'chat:all';
    // A refusal undoes everything here, so it costs nobody any allowance and leaves no message behind.
    // Daily limits come first: "ask again in a minute" would be untrue on a spent day.
    const asked = await db.tx(async (q) => {
      if (!(await take(q, mine, day, config.limits.chatsPerVisitorPerDay, later))) throw chatLimits.visitor();
      if (!(await take(q, all, day, config.limits.chatsPerDay, later))) throw chatLimits.resting();
      if (!(await takePlace(q, 'chat:minute', config.limits.chatsPerMinute, c.now, 60_000))) throw chatLimits.busy();
      const [m] = await q.query(`insert into chat_messages (visitor_id, author, body, created_at) values ($1,'person',$2,$3) returning id`, [c.visitor, hideEmails(text), c.now]);
      return m.id;
    });
    let reply: ChatReply;
    try {
      const r = await sprite.chat({ agentToken: agentToken(c.visitor, c.now), messages: (await history(c.visitor, 20)).map(({ author, text }) => ({ author, text })) });
      if ('unavailable' in r) {
        // The same as a refusal above, except that the place in this minute stays taken: the model was asked.
        await db.tx(async (q) => {
          await giveBack(q, mine, day);
          await giveBack(q, all, day);
          await q.query('delete from chat_messages where visitor_id = $1 and id = $2', [c.visitor, asked]);
        });
        throw r.unavailable === 'resting' ? chatLimits.resting() : chatLimits.busy();
      }
      reply = r;
    } catch (e) {
      if (e instanceof HttpError) throw e;
      console.error('Chat failed:', safeError(e));
      throw new HttpError(503, 'wick_away', 'Wick has stepped out for a moment. You can still make and send cards yourself.');
    }
    const [r] = await db.query(`insert into chat_messages (visitor_id, author, body, choices, created_at) values ($1,'wick',$2,$3,$4) returning *`, [c.visitor, reply.text, reply.choices ? JSON.stringify(reply.choices) : null, now()]);
    // The card he drew or changed while answering, so the site can show it.
    const [made] = await db.query('select id from cards where visitor_id = $1 and updated_at >= $2 order by updated_at desc, id limit 1', [c.visitor, c.now]);
    return json({ ...said(r), cardId: made?.id ?? undefined });
  });

  /* ---------- the keepsake box. Every call wakes the Sprite, so each is counted ---------- */

  /** Everything that can be checked without the Sprite must be checked before this. */
  async function openBox<T extends object>(c: Ctx, trouble: string, use: (box: KeepsakeBox, token: string) => Promise<T>): Promise<T & { practice: boolean }> {
    if (!box) throw new HttpError(503, 'box_not_connected', 'My keepsake box is not here yet, so I cannot keep or fetch anything. Your cards are safe on the card table.');
    const day = iso(todayIn(config.timeZone, c.now)), later = new Date(c.now.getTime() + 3 * DAY);
    await db.tx(async (q) => {
      if (!(await take(q, `box:${c.visitor}`, day, config.limits.keepsakesPerVisitorPerDay, later))) throw new HttpError(429, 'box_visitor_limit', 'We have opened the keepsake box a great many times today. Let us give its hinges a rest until tomorrow.');
      if (!(await take(q, 'box:all', day, config.limits.keepsakesPerDay, later))) throw new HttpError(429, 'box_resting', 'So many keepsakes today! The box is shut until tomorrow. Your cards are safe on the card table.');
    });
    try { return { ...(await use(box, agentToken(c.visitor, c.now))), practice: box.practice }; } catch (e) {
      console.error('The keepsake box failed:', safeError(e));
      throw new HttpError(502, 'box_trouble', trouble);
    }
  }
  // An answer can be lost after Box has kept something, so these do not say that nothing was kept.
  const unsure = 'I could not make sure that went into the keepsake box. Please try again. I never keep the same thing twice.';
  const newList = z.strictObject({
    name: people.line(120).refine((s) => s.length > 0, { error: 'What shall I call this list?' }),
    text: z.string().refine((s) => s.trim().length > 0, { error: 'This list is empty.' })
      .refine((s) => Buffer.byteLength(s) <= MAX_LIST, { error: 'This list is too long for me. Please keep it under 30 KB, or split it in two.' })
      .refine((s) => !/[\u0000-\u0008\u000E-\u001F]/.test(s), { error: 'I can only read plain text lists.' }),
  });
  on('person', 'GET', '/keepsakes', async (c) => json(await openBox(c, 'The lid of my keepsake box is stuck. Please try again in a moment.', (b, t) => b.keepsakes(t))));
  on('person', 'POST', '/keepsakes/lists', async (c) => {
    const { name, text } = await readBody(c.req, newList);
    return json(await openBox(c, unsure, (b, t) => b.keepList(t, name, text)), 201);
  });
  on('person', 'POST', '/keepsakes/cards', async (c) => {
    const { cardId } = await readBody(c.req, z.strictObject({ cardId: z.uuid() }));
    await cards.getCard(db, c.visitor, cardId);
    const kept = await openBox(c, unsure, (b, t) => b.keepCard(t, cardId));
    return json(kept, kept.alreadyKept ? 200 : 201);
  });

  /* ---------- for the agent: one visitor, no addresses, no approving, no sending, no deleting ---------- */

  const forAgent = {
    person: ({ email, ...p }: people.Person) => hideEmails({ ...p, hasEmail: email !== null, when: p.next.when }),
    letter: ({ recipientEmail, contentHash: _h, ...l }: letters.Letter) => hideEmails({ ...l, hasEmail: recipientEmail !== null }),
    card: (x: { id: string; personId: string | null; design: unknown }) => hideEmails({ ...x }),
  };
  on('agent', 'GET', '/agent/upcoming', async (c) => {
    const u = people.upcoming(await P.list(c), c.today);
    return json({ date: iso(c.today), today: u.today.map(forAgent.person), week: u.week.map(forAgent.person), month: u.month.map(forAgent.person) });
  });
  on('agent', 'GET', '/agent/people', async (c) => {
    const find = (c.url.searchParams.get('name') ?? '').toLowerCase();
    return json({ people: (await P.list(c)).filter((p) => p.name.toLowerCase().includes(find)).slice(0, 100).map(forAgent.person) });
  });
  on('agent', 'GET', '/agent/people/:id', async (c) => json(forAgent.person(await P.get(c))));
  on('agent', 'POST', '/agent/people', async (c) => {
    const p = await readBody(c.req, people.newPerson.omit({ email: true }));
    return json(forAgent.person(await P.get(c, await db.tx((q) => people.addPerson(q, c.visitor, { ...p, email: null }, c.today, c.now)))), 201);
  });
  on('agent', 'PATCH', '/agent/people/:id', async (c) => {
    const e = await readBody(c.req, people.editPerson.omit({ email: true }));
    await db.tx((q) => people.changePerson(q, c.visitor, c.id, e, c.today, c.now));
    return json(forAgent.person(await P.get(c)));
  });
  on('agent', 'POST', '/agent/people/:id/notes', async (c) => { await people.addNote(db, c.visitor, c.id, (await readBody(c.req, people.newNote)).text, c.now); return json(forAgent.person(await P.get(c)), 201); });
  on('agent', 'GET', '/agent/postcard-options', async () => json(optionsGuide));
  on('agent', 'GET', '/agent/cards/:id', async (c) => json(forAgent.card(await cards.getCard(db, c.visitor, c.id))));
  on('agent', 'GET', '/agent/cards/:id/card.png', async (c) => file(toPng(await art(c)), 'image/png'));
  const withDrawing = (x: Awaited<ReturnType<typeof cards.getCard>>) => { const { trimmed, missingCharacters } = drawn(x.design); return { ...forAgent.card(x), trimmed, missingCharacters }; };
  on('agent', 'POST', '/agent/cards', async (c) => { const b = await readBody(c.req, cards.newCard); return json(withDrawing(await db.tx((q) => cards.addCard(q, c.visitor, b, c.now))), 201); });
  on('agent', 'PATCH', '/agent/cards/:id', async (c) => { const b = await readBody(c.req, cards.editCard); return json(withDrawing(await db.tx((q) => cards.changeCard(q, c.visitor, c.id, b, c.now)))); });
  on('agent', 'GET', '/agent/outbox', async (c) => json({ letters: (await letters.listLetters(db, c.visitor, c.now)).slice(0, 50).map(forAgent.letter) }));
  on('agent', 'POST', '/agent/outbox', async (c) => { const b = await readBody(c.req, letters.agentDraft); return json(forAgent.letter(await db.tx((q) => letters.draftLetter(q, c.visitor, b, 'agent', c.now))), 201); });
  on('agent', 'PATCH', '/agent/outbox/:id', async (c) => { const b = await readBody(c.req, letters.agentEdit); return json(forAgent.letter(await db.tx((q) => letters.editLetter(q, c.visitor, c.id, b, c.now)))); });

  /* ---------- once a day ---------- */

  on('cron', 'GET', '/cron/daily', async (c) => {
    await letters.markStuck(db, c.now);
    return json(await dailyCheck(db, mailer, config.ownerReminderEmail, c.now));
  });

  return async function handle(req: Request): Promise<Response> {
    try {
      const url = new URL(req.url);
      const hits = routes.filter((r) => r.path.test(url.pathname));
      if (!hits.length) throw notFound('That page');
      const route = hits.find((r) => r.method === req.method);
      if (!route) return json({ error: { code: 'wrong_method', message: 'That is not something this page does.' } }, 405, { allow: [...new Set(hits.map((r) => r.method))].join(', ') });
      const [, id = '', id2 = ''] = route.path.exec(url.pathname)!;
      const c = { req, url, id, id2, now: now() } as Ctx;
      if (route.door === 'person' || route.door === 'open') sameSite(c);
      if (route.door === 'person') await person(c);
      if (route.door === 'agent') await agent(c);
      if (route.door === 'cron' && !sameSecret(req.headers.get('authorization') ?? '', `Bearer ${config.cronSecret}`)) throw new HttpError(401, 'bad_token', 'This door is for the daily check.');
      return await route.run(c);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: { code: e.code, message: e.message, ...e.extra } }, e.status);
      console.error('Unexpected error:', safeError(e));
      return json({ error: { code: 'oops', message: 'Something went wrong behind the counter.' } }, 500);
    }
  };
}
