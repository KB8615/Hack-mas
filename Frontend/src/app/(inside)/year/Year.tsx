'use client';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { api, put, useApi, wordsFor } from '@/lib/api';
import type { Person, Reminder, Upcoming } from '@/lib/types';
import { firstName, inDays, list, lower, MONTHS, possessive } from '@/lib/words';
import { Art, Btn, BtnLink, Say, Stamp, Trouble, Waiting, Wick } from '@/ui/bits';

const noted = (p: Person) => (p.notes.length ? `You noted: ${list(p.notes.slice(0, 2).map((n) => lower(n.text.replace(/[.\s]+$/, ''))))}.` : '');

export function Year() {
  const { data: up, error } = useApi<Upcoming>('/upcoming');
  const { data: rem } = useApi<{ reminders: Reminder[] }>('/reminders');
  if (!up) return <main id="main" tabIndex={-1} className="place"><div className="table"><div className="wrap">{error ? <Trouble>{error.message}</Trouble> : <Waiting>Stringing up the bunting…</Waiting>}</div></div></main>;

  const next = up.year[0], today = up.today;
  const day = Number(up.date.slice(8)), month = Number(up.date.slice(5, 7));
  // Near the end of a month, what is left of it says little, so the next one is shown instead.
  const ending = day > 24, shown = ending ? (month % 12) + 1 : month;
  const later = (ending ? up.year.filter((p) => p.next.inDays < 62 && Number(p.next.date.slice(5, 7)) === shown) : up.month).filter((p) => !up.week.some((w) => w.id === p.id));
  return (
    <main id="main" tabIndex={-1} className="place year">
      <div className="horizon">
        <div className="wrap">
          <Hero next={next} today={today} />
          <Garland people={up.year} start={month} />
        </div>
      </div>
      <div className="table"><div className="wrap counter">
        <Slip title="This week" tone="" empty="A quiet week. I have been alphabetising the stamps." people={up.week} />
        <Slip title={ending ? `Coming up in ${MONTHS[shown - 1]}` : `This month: ${MONTHS[shown - 1]}`} tone="paper-mist" empty={`Nobody else in ${MONTHS[shown - 1]}.`} people={later} />
        <Pinned reminders={rem?.reminders ?? []} />
      </div></div>
    </main>
  );
}

function Hero({ next, today }: { next?: Person; today: Person[] }) {
  if (!next) return (
    <div className="hero">
      <div><h1>The bunting is up. <em>Who is it for?</em></h1><p className="hero-line">Add the first birthday and Wick will keep it.</p><div className="row"><BtnLink href="/people?add">Add somebody</BtnLink><BtnLink kind="quiet" href="/keepsakes">Bring a list</BtnLink></div></div>
      <Wick mood="dozing" size={210} />
    </div>
  );
  const it = today.length > 0;
  const title: ReactNode = today.length > 1 ? <>{list(today.map((p) => firstName(p.name)))} have a birthday <em>today</em>!</>
    : it ? <>It’s <em>{possessive(firstName(next.name))}</em> birthday today!</>
    : <><em>{possessive(firstName(next.name))}</em> birthday is {next.next.when}</>;
  return (
    <div className="hero">
      <div>
        <h1>{title}</h1>
        <p className="hero-line">{[next.next.turning ? `${it ? 'Turning' : `${firstName(next.name)} will be`} ${next.next.turning}.` : '', noted(next)].filter(Boolean).join(' ')}</p>
        <div className="row"><BtnLink href={`/cards/new?for=${next.id}`}>Make {firstName(next.name)} a card</BtnLink><BtnLink kind="quiet" href={`/people/${next.id}`}>Open {possessive(firstName(next.name))} page</BtnLink></div>
      </div>
      <div className="host"><Say>{it ? 'Quick, before the cake goes!' : next.next.inDays < 7 ? 'Not long now. Shall we get the paints out?' : `Plenty of time: ${next.next.inDays} days.`}</Say><Wick mood={it ? 'party' : next.next.inDays > 30 ? 'dozing' : 'idle'} size={190} /></div>
    </div>
  );
}

/** The next twelve months on a string, starting with this one. */
function Garland({ people, start }: { people: Person[]; start: number }) {
  const nearest = people[0]?.id;
  return (
    <section className="garland" aria-labelledby="garland"><h2 id="garland" className="sr">The year in birthdays</h2>
      {[0, 6].map((from) => <ol key={from} start={from + 1}>{Array.from({ length: 6 }, (_, k) => {
        const i = from + k;
        const m = ((start - 1 + i) % 12) + 1, here = people.filter((p) => Number(p.next.date.slice(5, 7)) === m), big = here.some((p) => p.id === nearest);
        return (
          <li key={m} className={`flag${big ? ' flag-next' : ''}${here.length ? '' : ' flag-quiet'}`}>
            <div className="flag-cloth" style={{ backgroundImage: `url(/art/flag-${i % 6}.svg)`, animationDelay: `${-i * 0.7}s` }}><h3><abbr title={MONTHS[m - 1]}>{MONTHS[m - 1].slice(0, 3)}</abbr></h3></div>
            {here.length > 0 && <ul>{here.map((p) => <li key={p.id}><Link href={`/people/${p.id}`} className="hang"><b>{Number(p.next.date.slice(8))}</b> <span>{firstName(p.name)}</span><span className="sr">, {p.next.when}</span></Link></li>)}</ul>}
          </li>
        );
      })}</ol>)}
    </section>
  );
}

function Slip({ title, people, empty, tone }: { title: string; people: Person[]; empty: string; tone: string }) {
  return (
    <section className={`paper ${tone} slip-list`}>
      <h2>{title}</h2>
      {people.length === 0 ? <p className="hand soft">{empty}</p> : (
        <ul>{people.map((p) => (
          <li key={p.id}><Stamp who={p} size={52} />
            <div><Link href={`/people/${p.id}`} className="who">{p.name}</Link>
              <p className="soft">{p.next.inDays < 7 ? `${p.next.weekday}, ${inDays(p)}` : `${p.next.weekday} ${Number(p.next.date.slice(8))} ${MONTHS[Number(p.next.date.slice(5, 7)) - 1]}`}{p.next.turning ? `. Turning ${p.next.turning}` : ''}</p>
              {p.notes.slice(0, 2).map((n) => <p key={n.id} className="hand">{n.text}</p>)}
            </div></li>
        ))}</ul>
      )}
    </section>
  );
}

function Pinned({ reminders }: { reminders: Reminder[] }) {
  const [wrong, setWrong] = useState('');
  const fresh = reminders.filter((r) => !r.read), done = reminders.length - fresh.length;
  const read = async (id: string) => {
    setWrong('');
    try { const r = await api<Reminder>('POST', `/reminders/${id}/read`); put('/reminders', { reminders: reminders.map((x) => (x.id === id ? r : x)) }); } catch (e) { setWrong(wordsFor(e)); }
  };
  return (
    <section className="paper paper-butter slip-list pinned" aria-labelledby="pinned">
      <h2 id="pinned">Notes from Wick</h2>
      <Trouble>{wrong}</Trouble>
      {fresh.length === 0 ? <p className="hand soft">{done ? 'All read. I will leave a new note when somebody’s day comes near.' : 'I leave a note here a week before, a day before, and on the day.'}</p> : (
        <ul>{fresh.map((r) => (
          <li key={r.id}><div><h3>{r.title}</h3><p className="hand note-body">{r.kind === 'person' ? r.body.slice(r.title.length + 1).trim() : r.body}</p>
            <Btn kind="text" onClick={() => void read(r.id)}>Got it<span className="sr">: {r.title}</span></Btn></div></li>
        ))}</ul>
      )}
      <Art name="pencil" w={110} h={26} className="pencil" />
    </section>
  );
}
