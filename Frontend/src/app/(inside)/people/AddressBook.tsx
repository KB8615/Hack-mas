'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { api, forgetAll, put, refresh, useApi, useBusy, wordsFor } from '@/lib/api';
import type { Card, Letter, Note, Person } from '@/lib/types';
import { dayMonth, firstName, inDays, possessive } from '@/lib/words';
import { Art, Ask, Btn, BtnLink, Field, Stamp, Trouble, Waiting } from '@/ui/bits';
import { Place } from '@/ui/Place';
import { PersonForm } from './PersonForm';

export function AddressBook({ id }: { id?: string }) {
  const router = useRouter();
  const adding = useSearchParams().has('add');
  const { data, error } = useApi<{ people: Person[] }>('/people');
  const [find, setFind] = useState('');
  const people = [...(data?.people ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const shown = people.filter((p) => `${p.name} ${p.relationship} ${p.notes.map((n) => n.text).join(' ')}`.toLowerCase().includes(find.trim().toLowerCase()));
  const person = people.find((p) => p.id === id);
  const right = !!id || adding;

  return (
    <Place cloth="lilac" title={<>The people <em>you love</em></>} mood={person?.next.inDays === 0 ? 'party' : 'idle'}
      says={person ? person.next.inDays === 0 ? `${possessive(firstName(person.name))} birthday is today!` : person.notes.length ? `${firstName(person.name)}? I have ${person.notes.length === 1 ? 'a note' : `${person.notes.length} notes`} about them.` : `Tell me something about ${firstName(person.name)}. I collect small facts.` : 'Everybody gets a page, and a stamp of their own.'}>
      <Trouble>{error?.message}</Trouble>
      <div className={`book${right ? ' book-open' : ''}`}>
        <section className="paper page-left" aria-labelledby="names">
          <div className="book-head"><h2 id="names">Everybody</h2><BtnLink kind="quiet" href="/people?add">Add somebody</BtnLink></div>
          {people.length > 5 && <Field label="Look somebody up">{(p) => <input {...p} type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="A name, or a note like ‘cake’" />}</Field>}
          {!data ? <Waiting>Turning the pages…</Waiting> : people.length === 0 ? <p className="hand soft">The first page is blank, which is my favourite kind. Who shall we start with?</p> : shown.length === 0 ? <p className="hand soft">Nobody by that name or note.</p> : (
            <ul className="names">{shown.map((p) => <li key={p.id}><Link href={`/people/${p.id}`} aria-current={p.id === id ? 'page' : undefined}><Stamp who={p} size={42} /><span><b>{p.name}</b><span className="soft">{dayMonth(p)}, {inDays(p)}</span></span></Link></li>)}</ul>
          )}
        </section>
        <section className="paper page-right" aria-label={person ? person.name : adding ? 'Add somebody' : 'A page'}>
          {right && <Link href="/people" className="back">Back to everybody</Link>}
          {adding && !id ? <><h2>Somebody new</h2><PersonForm onDone={(p) => router.push(`/people/${p.id}`)} onCancel={() => router.push('/people')} /></>
            : person ? <Page key={person.id} person={person} />
            : id && data ? <p className="hand">That page is not in the book any more.</p>
            : id ? <Waiting>Finding the page…</Waiting>
            : <div className="page-blank"><Art name="ink-pot" w={150} h={162} /><p className="hand">Pick a name to open their page.</p></div>}
        </section>
      </div>
    </Place>
  );
}

function Page({ person }: { person: Person }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [gone, setGone] = useState(false);
  const [trouble, setTrouble] = useState('');
  const [busy, run] = useBusy();
  const { data } = useApi<{ cards: Card[] }>('/cards');
  const cards = data?.cards.filter((c) => c.personId === person.id) ?? [];
  const first = firstName(person.name);

  if (edit) return <><h2>{possessive(first)} details</h2><PersonForm person={person} onDone={() => setEdit(false)} onCancel={() => setEdit(false)} /></>;
  const letter = () => run(async () => {
    setTrouble('');
    try {
      const l = await api<Letter>('POST', '/outbox', { personId: person.id, cardId: cards[0]?.id ?? null, subject: `Happy birthday, ${first}!`.slice(0, 120), message: `Happy birthday, ${first}!` });
      await refresh('/outbox'); router.push(`/outbox?letter=${l.id}&edit`);
    } catch (e) { setTrouble(wordsFor(e)); }
  });
  return (
    <>
      <div className="page-top"><Stamp who={person} size={104} />
        <div><h2>{person.name}</h2>{person.relationship && <p className="soft">{person.relationship}</p>}
          <p className="page-day">{dayMonth(person)}{person.birthYear ? ` ${person.birthYear}` : ''}</p>
          <p>{person.next.inDays === 0 ? 'That is today!' : `${person.next.weekday}, ${inDays(person)}.`}{person.next.turning ? ` Turning ${person.next.turning}.` : ''}</p>
          <p className="soft">{person.email ?? 'No email address yet'}</p></div></div>
      <Notes person={person} />
      <Trouble>{trouble}</Trouble>
      <div className="row"><BtnLink href={`/cards/new?for=${person.id}`}>Make a card</BtnLink><Btn kind="quiet" onClick={() => void letter()} busy={busy}>Write a letter</Btn></div>
      {cards.length > 0 && <div className="page-cards"><h3>Cards for {first}</h3><ul className="card-row">{cards.map((c) => <li key={c.id}><Link href={`/cards/${c.id}`}><img src={`/api/cards/${c.id}/card.svg?${Date.parse(c.updatedAt)}`} width={210} height={140} alt={`Card: ${[c.design.headline, c.design.toName].filter(Boolean).join(', ')}`} loading="lazy" /></Link></li>)}</ul></div>}
      <div className="row page-small"><Btn kind="text" onClick={() => setEdit(true)}>Change details</Btn><Btn kind="text" onClick={() => setGone(true)}>Take out of the book</Btn></div>
      <Ask open={gone} title={`Take ${person.name} out of the book?`} yes={`Take ${first} out`} busy={busy} onNo={() => setGone(false)}
        onYes={() => void run(async () => { try { await api('DELETE', `/people/${person.id}`); forgetAll(); router.push('/people'); } catch (e) { setGone(false); setTrouble(wordsFor(e)); } })}>
        <p>Their page, notes and unsent letters go too. This cannot be undone. Any cards you made stay in the drawer.</p>
      </Ask>
    </>
  );
}

function Notes({ person }: { person: Person }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Note | null>(null);
  const [trouble, setTrouble] = useState('');
  const [busy, run] = useBusy();
  const keep = (work: () => Promise<Person>, then?: () => void) => run(async () => {
    setTrouble('');
    try { const p = await work(); await refresh('/people', '/upcoming'); put(`/people/${p.id}`, p); then?.(); } catch (e) { setTrouble(wordsFor(e)); }
  });
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) { setTrouble('Write a few words first.'); return; }
    void (editing ? keep(() => api('PATCH', `/people/${person.id}/notes/${editing.id}`, { text }), () => { setEditing(null); setText(''); }) : keep(() => api('POST', `/people/${person.id}/notes`, { text }), () => setText('')));
  };
  return (
    <div className="notes"><h3>Good to know</h3>
      {person.notes.length > 0 && <ul>{person.notes.map((n) => (
        <li key={n.id} className="note-tag"><button type="button" className="hand" onClick={() => { setEditing(n); setText(n.text); document.getElementById('note')?.focus(); }}>{n.text}<span className="sr">. Change this note</span></button>
          <button type="button" className="note-off" disabled={busy} onClick={() => void keep(() => api('DELETE', `/people/${person.id}/notes/${n.id}`), () => { if (editing?.id === n.id) { setEditing(null); setText(''); } })}><svg viewBox="0 0 20 20" width="15" aria-hidden="true"><path d="M4 4.6C8 8 12 12 16.4 16M15.8 4C12 8 8 12 4.2 16.2" stroke="currentColor" strokeWidth="2.6" fill="none" strokeLinecap="round" /></svg><span className="sr">Remove note: {n.text}</span></button></li>
      ))}</ul>}
      <form onSubmit={add} className="note-add">
        <div className="field"><label htmlFor="note" className="sr">{editing ? 'Change the note' : 'A new note'}</label><input id="note" className="hand" value={text} onChange={(e) => { setText(e.target.value); setTrouble(''); }} maxLength={300} placeholder="Buy flowers, likes owls…" autoComplete="off" /></div>
        <Btn type="submit" kind="quiet" busy={busy}>{editing ? 'Save note' : 'Add note'}</Btn>
        {editing && <Btn kind="text" onClick={() => { setEditing(null); setText(''); }}>Leave it as it was</Btn>}
      </form>
      <Trouble>{trouble}</Trouble>
    </div>
  );
}
