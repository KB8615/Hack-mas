import { mkdirSync } from 'node:fs';

export type Row = Record<string, any>;
export interface Queryable { query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]> }
export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const SCHEMA_VERSION = 1;
/**
 * Everything a visitor owns carries visitor_id, and links between tables include it,
 * so the database itself refuses to join one visitor's row to another's.
 */
const SCHEMA = `
create table visitors (
  id uuid primary key,
  role text not null check (role in ('owner','judge')),
  time_zone text not null,
  created_at timestamptz not null,
  expires_at timestamptz
);
create unique index one_owner on visitors (role) where role = 'owner';
create table sessions (
  id_hash text primary key,
  visitor_id uuid not null references visitors on delete cascade,
  created_at timestamptz not null,
  expires_at timestamptz not null
);
create table counters (
  key text not null,
  bucket text not null,
  count int not null,
  expires_at timestamptz not null,
  primary key (key, bucket)
);
create table people (
  id uuid primary key,
  visitor_id uuid not null references visitors on delete cascade,
  name text not null,
  relationship text not null default '',
  email text,
  birth_month int not null check (birth_month between 1 and 12),
  birth_day int not null check (birth_day between 1 and 31),
  birth_year int,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  unique (visitor_id, id)
);
create table notes (
  id uuid primary key,
  visitor_id uuid not null,
  person_id uuid not null,
  body text not null,
  created_at timestamptz not null,
  foreign key (visitor_id, person_id) references people (visitor_id, id) on delete cascade
);
create index notes_person on notes (visitor_id, person_id);
create table cards (
  id uuid primary key,
  visitor_id uuid not null references visitors on delete cascade,
  person_id uuid,
  design jsonb not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  unique (visitor_id, id),
  foreign key (visitor_id, person_id) references people (visitor_id, id) on delete set null (person_id)
);
create table outbox (
  id uuid primary key,
  visitor_id uuid not null references visitors on delete cascade,
  person_id uuid,
  card_id uuid,
  recipient_email text,
  subject text not null,
  message text not null,
  drafted_by text not null check (drafted_by in ('person','agent')),
  status text not null default 'draft' check (status in ('draft','approved','sending','sent','failed')),
  approved_hash text,
  approved_at timestamptz,
  approved_session text,
  sending_at timestamptz,
  sent_at timestamptz,
  sent_design jsonb,
  problem text,
  uncertain boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  foreign key (visitor_id, person_id) references people (visitor_id, id) on delete set null (person_id),
  foreign key (visitor_id, card_id) references cards (visitor_id, id) on delete set null (card_id),
  -- Nothing can be on its way without a signed-in person's approval on record.
  check (status in ('draft','failed') or (approved_hash is not null and approved_at is not null and approved_session is not null))
);
create index outbox_visitor on outbox (visitor_id, created_at);
create table reminders (
  id uuid primary key,
  visitor_id uuid not null references visitors on delete cascade,
  key text not null,
  kind text not null check (kind in ('month','week','person')),
  person_id uuid,
  title text not null,
  body text not null,
  for_day text not null,
  created_at timestamptz not null,
  read_at timestamptz,
  emailed_at timestamptz,
  unique (visitor_id, key),
  foreign key (visitor_id, person_id) references people (visitor_id, id) on delete cascade
);
create table chat_messages (
  id bigserial primary key,
  visitor_id uuid not null references visitors on delete cascade,
  author text not null check (author in ('person','wick')),
  body text not null,
  choices jsonb,
  created_at timestamptz not null
);
create index chat_visitor on chat_messages (visitor_id, id);
create table maw_schema (version int not null);
insert into maw_schema values (${SCHEMA_VERSION});
`;

async function ensureSchema(db: Db) {
  await db.tx(async (q) => {
    await q.query('select pg_advisory_xact_lock(724001)');
    const [{ found }] = await q.query(`select to_regclass('maw_schema') is not null as found`);
    if (found) return;
    for (const s of SCHEMA.replace(/--.*$/gm, '').split(/;\s*\n/)) if (s.trim()) await q.query(s);
  });
}

/** Postgres inside this folder, for development and tests. No path means in memory. */
export async function openLocalDb(path?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  if (path) mkdirSync(path, { recursive: true });
  const pg = await PGlite.create(path);
  const db: Db = {
    query: async (sql, params) => (await pg.query(sql, params as any[])).rows as any,
    tx: (fn) => pg.transaction((t) => fn({ query: async (sql, params) => (await t.query(sql, params as any[])).rows as any })) as any,
    close: () => pg.close(),
  };
  await ensureSchema(db);
  return db;
}

/** Hosted Postgres through a connection string. */
export async function openHostedDb(url: string, max = 3): Promise<Db> {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  pool.on('error', (e) => console.error('Idle database connection dropped:', e.message));
  const db: Db = {
    query: async (sql, params) => (await pool.query(sql, params as any[])).rows,
    async tx(fn) {
      const c = await pool.connect();
      try {
        await c.query('begin');
        const out = await fn({ query: async (sql, params) => (await c.query(sql, params as any[])).rows });
        await c.query('commit');
        c.release();
        return out;
      } catch (e) {
        await c.query('rollback').then(() => c.release(), (bad) => c.release(bad));
        throw e;
      }
    },
    close: () => pool.end(),
  };
  await ensureSchema(db);
  return db;
}

/** Count one use of something. False when the allowance for this bucket is spent. Safe under races. */
export async function take(q: Queryable, key: string, bucket: string, cap: number, expiresAt: Date): Promise<boolean> {
  if (cap <= 0) return false;
  const rows = await q.query(
    `insert into counters (key, bucket, count, expires_at) values ($1,$2,1,$3)
     on conflict (key, bucket) do update set count = counters.count + 1 where counters.count < $4 returning count`,
    [key, bucket, expiresAt, cap],
  );
  return rows.length > 0;
}
/**
 * Take one of `cap` places, each held for `ms`. Unlike a count per clock minute, this never lets
 * two lots through either side of the minute. Places are tried in order, so callers cannot deadlock.
 */
export async function takePlace(q: Queryable, key: string, cap: number, now: Date, ms: number): Promise<boolean> {
  for (let place = 0; place < cap; place++) {
    const rows = await q.query(
      `insert into counters (key, bucket, count, expires_at) values ($1,$2,1,$3)
       on conflict (key, bucket) do update set expires_at = excluded.expires_at where counters.expires_at <= $4 returning count`,
      [key, String(place), new Date(now.getTime() + ms), now],
    );
    if (rows.length) return true;
  }
  return false;
}
export async function giveBack(q: Queryable, key: string, bucket: string) {
  await q.query('update counters set count = greatest(count - 1, 0) where key = $1 and bucket = $2', [key, bucket]);
}
