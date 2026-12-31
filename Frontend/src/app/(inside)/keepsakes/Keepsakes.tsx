'use client';
import Link from 'next/link';
import { type DragEvent, useState } from 'react';
import { api, ApiError, refresh, useApi, useBusy, wordsFor } from '@/lib/api';
import { nameOf } from '@/lib/design';
import { type Found, readList } from '@/lib/lists';
import type { Card, KeptCard, KeptList, Person, Shelf } from '@/lib/types';
import { dayMonth, firstName } from '@/lib/words';
import { Art, Btn, BtnLink, Field, type Mood, Trouble, Waiting } from '@/ui/bits';
import { Place } from '@/ui/Place';

/** Every call to Box wakes the Sprite, which costs money and has a daily limit. So nothing here asks until somebody taps. */
const SHUT = ['box_not_connected', 'box_visitor_limit', 'box_resting'];
/** Copies confirmed since the site was opened, by card and version, so an edited card can be kept again. */
const confirmed = new Map<string, KeptCard>();
const version = (c: Card) => `${c.id} ${c.updatedAt}`;

/**
 * Finished cards by person, Wick's shelf in Box, and lists brought in.
 * The shelf belongs to the post office, not to the visitor, so its contents are shown here.
 */
export function Keepsakes() {
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [since, setSince] = useState<string[]>([]);
  const [shut, setShut] = useState('');
  const [boxTrouble, setBoxTrouble] = useState('');
  const [asking, setAsking] = useState('');
  const { data, error } = useApi<{ cards: Card[] }>('/cards');
  const { data: book } = useApi<{ people: Person[] }>('/people');
  const [news, setNews] = useState<{ mood: Mood; says: string } | null>(null);
  const cards = data?.cards ?? [];
  const folders = [...Map.groupBy(cards, (c) => c.personId ?? '')].map(([id, list]) => ({ id, list, name: book?.people.find((p) => p.id === id)?.name ?? 'Cards for nobody yet' })).sort((a, b) => Number(!a.id) - Number(!b.id) || a.name.localeCompare(b.name));
  const kept = (name: string) => { if (shelf && !shelf.lists.includes(name) && !shelf.cards.some((c) => c.files.includes(name))) setSince((x) => [...new Set([...x, name])]); };
  const failed = (e: unknown) => { const m = wordsFor(e); if (e instanceof ApiError && SHUT.includes(e.code)) setShut(m); else setBoxTrouble(m); setNews({ mood: 'oops', says: 'The box is being difficult. There is a note beside it.' }); };
  const look = async () => {
    setAsking('look'); setBoxTrouble(''); setNews({ mood: 'thinking', says: 'Fetching the steps. It is a high shelf.' });
    try { setShelf(await api<Shelf>('GET', '/keepsakes')); setSince([]); setNews({ mood: 'idle', says: 'There. That is everything on the shelf.' }); } catch (e) { failed(e); } finally { setAsking(''); }
  };
  const keep = async (c: Card) => {
    setAsking(c.id); setBoxTrouble(''); setNews({ mood: 'thinking', says: 'Wrapping it in tissue paper…' });
    try {
      const r = await api<KeptCard>('POST', '/keepsakes/cards', { cardId: c.id });
      confirmed.set(version(c), r); kept(r.name);
      setNews({ mood: r.practice ? 'idle' : 'party', says: r.practice ? 'Kept, but only in practice. Nothing went to Box.' : r.alreadyKept ? 'That very card is already on the shelf.' : 'A copy is on the shelf, safe and sound.' });
    } catch (e) { failed(e); } finally { setAsking(''); }
  };
  return (
    <Place cloth="lilac" title={<>Things <em>worth keeping</em></>} mood={news?.mood ?? 'idle'} says={news?.says ?? 'Every card gets a folder. Every folder gets a name.'} live>
      <Trouble>{error?.message}</Trouble>
      <div className="shelf">
        <section className="kept" aria-labelledby="kept">
          <div className="kept-head"><div className="gift" aria-hidden="true"><Art name="box" w={210} h={134} eager /><Art name="box-lid" w={210} h={120} className="lid" eager /></div>
            <div><h2 id="kept">Finished cards</h2><p>{cards.length ? `${cards.length === 1 ? 'One card' : `${cards.length} cards`}, sorted by person.` : 'Nothing in here yet.'}</p>
              <div className="box-note"><p><b>Wick’s shelf in Box.</b> A second home for the things worth keeping. The shelf belongs to the post office, so look at it from here.</p>
                {shut ? <p role="alert" className="problem">{shut}</p> : <Btn kind="quiet" onClick={() => void look()} busy={asking === 'look'} disabled={!!asking}>{asking === 'look' ? 'Looking…' : shelf ? 'Look again' : 'Look on the shelf'}</Btn>}
                <Trouble>{boxTrouble}</Trouble></div></div></div>
          {shelf && <Shelved shelf={shelf} since={since} />}
          {!data ? <Waiting>Untying the ribbon…</Waiting> : !cards.length ? <BtnLink href="/cards/new">Make the first card</BtnLink> : (
            <ul className="folders">{folders.map((f) => (
              <li key={f.id || 'none'} className="folder"><h3>{f.name}</h3>
                <ul>{f.list.map((c) => <li key={c.id}><Link href={`/cards/${c.id}`}><img src={`/api/cards/${c.id}/card.svg?${Date.parse(c.updatedAt)}`} width={210} height={140} alt={nameOf(c.design)} loading="lazy" /></Link><a href={`/api/cards/${c.id}/card.png?download`} download="birthday-card.png">Save picture<span className="sr">: {nameOf(c.design)}</span></a>
                  <KeepOne kept={confirmed.get(version(c))} busy={asking === c.id} off={!!asking || !!shut} name={nameOf(c.design)} onKeep={() => void keep(c)} /></li>)}</ul></li>
            ))}</ul>
          )}
        </section>
        <Bring people={book?.people ?? []} ready={!!book} onNews={setNews} shut={!!shut} onKept={kept} onShut={setShut} />
      </div>
    </Place>
  );
}

function KeepOne({ kept, busy, off, name, onKeep }: { kept?: KeptCard; busy: boolean; off: boolean; name: string; onKeep: () => void }) {
  if (kept) return <p className="kept-mark">{kept.practice ? 'Practice copy only' : 'Copy kept in Box'}</p>;
  return <Btn kind="text" onClick={onKeep} busy={busy} disabled={off}>{busy ? 'Keeping…' : 'Keep a copy in Box'}<span className="sr">: {name}</span></Btn>;
}

function Shelved({ shelf, since }: { shelf: Shelf; since: string[] }) {
  const empty = !shelf.lists.length && !shelf.cards.some((c) => c.files.length);
  return (
    <section className="paper shelved" aria-labelledby="shelved">
      <h2 id="shelved">{shelf.practice ? 'On the practice shelf' : 'On Wick’s shelf in Box'}</h2>
      {shelf.practice && <p>This is only pretend. Nothing here is in Box, and it is forgotten when the site stops.</p>}
      {empty && !since.length && <p className="hand soft">Bare boards, for now.</p>}
      {shelf.cards.filter((c) => c.files.length).map((c) => <div key={c.person}><h3>{c.person}</h3><ul>{c.files.map((f) => <li key={f}>{f}</li>)}</ul></div>)}
      {shelf.lists.length > 0 && <div><h3>Birthday lists</h3><ul>{shelf.lists.map((f) => <li key={f}>{f}</li>)}</ul></div>}
      {since.length > 0 && <div><h3>Added since you looked</h3><ul>{since.map((f) => <li key={f}>{f}</li>)}</ul></div>}
    </section>
  );
}

const same = (a: Found, p: Person) => a.name.trim().toLowerCase() === p.name.toLowerCase() && a.birthDay === p.birthDay && a.birthMonth === p.birthMonth;

function Bring({ people, ready, onNews, shut, onKept, onShut }: { people: Person[]; ready: boolean; shut: boolean; onKept: (name: string) => void; onShut: (why: string) => void; onNews: (n: { mood: Mood; says: string }) => void }) {
  const [text, setText] = useState('');
  const [skip, setSkip] = useState<Set<number>>(new Set());
  const [title, setTitle] = useState('');
  const [toBox, setToBox] = useState(false);
  const [over, setOver] = useState(false);
  const [trouble, setTrouble] = useState('');
  const [busy, run] = useBusy();
  const { found, missed } = readList(text);
  const known = found.map((f) => people.some((p) => same(f, p)));
  const chosen = found.filter((_, i) => !known[i] && !skip.has(i));

  const open = async (file?: File) => {
    setTrouble('');
    if (!file) return;
    if (file.size > 200_000 || !/\.(csv|tsv|txt)$/i.test(file.name)) { setTrouble('I can read .csv and .txt files, up to 200 KB. You could also paste the list.'); return; }
    setText(await file.text()); setTitle(file.name); setSkip(new Set());
  };
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void open(e.dataTransfer.files[0]); };
  const add = () => run(async () => {
    setTrouble('');
    const added = new Set<Found>();
    let problem = '';
    for (const f of chosen) { try { await api('POST', '/people', f); added.add(f); } catch (e) { problem ||= `${f.name}: ${wordsFor(e)}`; } }
    await refresh('/people', '/upcoming');
    if (problem) { setTrouble(`I added ${added.size} of ${chosen.length}. ${problem}`); onNews({ mood: 'oops', says: 'Some of those smudged on the way in.' }); return; }
    const inBook = !added.size ? '' : added.size === 1 ? `${firstName(chosen[0].name)} is in the book now.` : `${added.size === 2 ? 'Both' : `All ${added.size}`} are in the book now.`;
    let onShelf = '';
    if (toBox && !shut) {
      onNews({ mood: 'thinking', says: `${inBook} Now for the shelf…`.trim() });
      try {
        const r = await api<KeptList>('POST', '/keepsakes/lists', { name: title || `Birthday list, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, text });
        onKept(r.name); onShelf = r.practice ? 'The list was kept in practice only. Nothing went to Box.' : 'The list is on my shelf in Box.';
      } catch (e) {
        // The people are safely in. The list stays in the box above, so keeping it can be tried again.
        const why = e instanceof ApiError && e.fields.text ? e.fields.text : wordsFor(e);
        if (e instanceof ApiError && SHUT.includes(e.code)) onShut(why);
        setTrouble(`${inBook ? `${inBook} But the list is not on the shelf. ` : ''}${why}`); onNews({ mood: 'oops', says: inBook || 'That list would not go on the shelf.' });
        return;
      }
    }
    setText(''); setTitle(''); setToBox(false); setSkip(new Set());
    onNews({ mood: 'party', says: [inBook, onShelf].filter(Boolean).join(' ') });
  });
  return (
    <section className={`paper paper-butter bring${over ? ' bring-over' : ''}`} aria-labelledby="bring" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
      <h2 id="bring">Bring a birthday list</h2>
      <p>Drop a file here, choose one, or paste it. One person to a line.</p>
      <label className="file"><input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} /><span className="btn btn-quiet">Choose a file</span></label>
      <Field label="Or paste it here" hint="Dates like 14 March 1990, 1990-03-14 or 14/03/1990, with the day first.">{(p) => <textarea {...p} rows={5} className="hand" value={text} onChange={(e) => { setText(e.target.value); setTitle(''); setSkip(new Set()); setTrouble(''); }} placeholder={'Pip Nettle, 14 March 1990, likes owls\nOona Fig, 2 May'} />}</Field>
      <Trouble>{trouble}</Trouble>
      {text.trim() && ready && (
        <div className="read-back"><h3>{found.length ? 'I read this as' : 'I could not read any birthdays there'}</h3>
          {found.length > 0 && <ul>{found.map((f, i) => <li key={i}><label className="tick"><input type="checkbox" checked={!known[i] && !skip.has(i)} disabled={known[i]} onChange={(e) => { const s = new Set(skip); if (e.target.checked) s.delete(i); else s.add(i); setSkip(s); }} /><span><b>{f.name}</b>, {dayMonth(f)}{f.birthYear ? ` ${f.birthYear}` : ''}{known[i] ? <span className="soft">. Already in the book</span> : f.notes.length ? <span className="hand">. {f.notes.join('; ')}</span> : ''}</span></label></li>)}</ul>}
          {missed.length > 0 && <div className="missed"><p><b>{missed.length === 1 ? 'One line' : `${missed.length} lines`} I could not read:</b></p><ul>{missed.slice(0, 6).map((m, i) => <li key={i}><q>{m.line.slice(0, 60)}</q> {m.why}</li>)}</ul></div>}
          {found.length > 0 && !shut && <label className="tick"><input type="checkbox" checked={toBox} onChange={(e) => setToBox(e.target.checked)} /><span>Also keep this list on Wick’s shelf in Box, just as it is written above</span></label>}
          <Btn onClick={() => void add()} busy={busy} disabled={!chosen.length && !(toBox && !shut && found.length)}>{!chosen.length && toBox ? 'Keep the list' : chosen.length === 1 ? 'Add this person' : `Add these ${chosen.length} people`}</Btn>
        </div>
      )}
    </section>
  );
}
