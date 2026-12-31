'use client';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { api, ApiError, put, refresh, useApi, useBusy, wordsFor } from '@/lib/api';
import { CHOICES, LIMITS, MAX_CANDLES, nameOf, plain, startFrom } from '@/lib/design';
import type { Card, Design, Letter, Person } from '@/lib/types';
import { firstName } from '@/lib/words';
import { Art, Ask, Btn, Field, type Mood, Trouble, Waiting } from '@/ui/bits';
import { Place } from '@/ui/Place';

export function Studio({ cardId, personId }: { cardId?: string; personId?: string }) {
  const { data: card, error } = useApi<Card>(cardId ? `/cards/${cardId}` : null);
  const { data: book, error: noBook } = useApi<{ people: Person[] }>('/people');
  const wrong = error ?? noBook;
  if (!book || (cardId && !card)) return <Place title={<>The <em>card table</em></>}>{wrong ? <Trouble>{wrong.message}</Trouble> : <Waiting>Laying out the paper…</Waiting>}</Place>;
  const person = book.people.find((p) => p.id === (card ? card.personId : personId));
  const start = card ? { design: card.design } : person ? startFrom(person) : { design: plain };
  return <Table people={book.people} first={start.design} because={'because' in start ? start.because : undefined} firstPerson={person?.id ?? ''} card={card} />;
}

interface Drawn { url: string; trimmed: boolean; missing: string[] }

function Table({ people, first, because, firstPerson, card }: { people: Person[]; first: Design; because?: string; firstPerson: string; card?: Card }) {
  const router = useRouter();
  const [d, setD] = useState(first);
  const [who, setWho] = useState(firstPerson);
  const [saved, setSaved] = useState<{ id: string; key: string } | null>(card ? { id: card.id, key: JSON.stringify([card.design, card.personId ?? '']) } : null);
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const [drawing, setDrawing] = useState(true);
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [trouble, setTrouble] = useState('');
  const [news, setNews] = useState<{ mood: Mood; says: ReactNode } | null>(null);
  const [paper, setPaper] = useState('a4');
  const [bin, setBin] = useState(false);
  const [busy, run] = useBusy();
  const whoBox = useRef<HTMLSelectElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const person = people.find((p) => p.id === who);
  const now = JSON.stringify([d, who]), dirty = saved?.key !== now;
  const set = (change: Partial<Design>) => { setD((old) => { const x = { ...old, ...change }; return { ...x, candles: Math.min(x.candles, MAX_CANDLES[x.centrepiece]) }; }); setNews(null); };

  // Draw again shortly after each change. An older drawing never replaces a newer one.
  const key = JSON.stringify(d), url = useRef('');
  useEffect(() => {
    const stop = new AbortController();
    setDrawing(true);
    const t = setTimeout(async () => {
      try {
        const r = await api<{ svg: string; trimmed: boolean; missingCharacters: string[] }>('POST', '/cards/preview', JSON.parse(key), stop.signal);
        if (stop.signal.aborted) return;
        const next = URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' })), old = url.current;
        const img = new Image(); img.src = next; await img.decode().catch(() => {});
        if (stop.signal.aborted) return URL.revokeObjectURL(next);
        url.current = next;
        setDrawn({ url: next, trimmed: r.trimmed, missing: r.missingCharacters }); setWrong({}); setTrouble(''); setDrawing(false);
        if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
      } catch (e) {
        if (stop.signal.aborted) return;
        setDrawing(false);
        if (e instanceof ApiError && Object.keys(e.fields).length) setWrong(e.fields); else setTrouble(wordsFor(e));
      }
    }, 160);
    return () => { clearTimeout(t); stop.abort(); };
  }, [key]);
  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current); url.current = ''; }, []);
  useEffect(() => { if (!dirty || (!saved && now === JSON.stringify([first, firstPerson]))) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f); }, [dirty, saved, now, first, firstPerson]);

  const save = async (): Promise<string> => {
    if (saved && !dirty) return saved.id;
    const body = { personId: who || null, design: d };
    const c = saved ? await api<Card>('PATCH', `/cards/${saved.id}`, body) : await api<Card>('POST', '/cards', body);
    setSaved({ id: c.id, key: now });
    put(`/cards/${c.id}`, c);
    if (!saved) window.history.replaceState(null, '', `/cards/${c.id}`);
    void refresh('/cards'); void refresh('/outbox');
    return c.id;
  };
  const act = (work: (id: string) => Promise<void> | void) => void run(async () => {
    setTrouble('');
    try { await work(await save()); } catch (e) { if (e instanceof ApiError && Object.keys(e.fields).length) { setWrong(e.fields); setTrouble('Something on the card needs another look.'); } else setTrouble(wordsFor(e)); setNews({ mood: 'oops', says: 'Oh. A blot. Have a look at the note on the table.' }); }
  });
  const print = () => act((id) => new Promise<void>((done) => {
    const f = frame.current!;
    const ready = () => { f.contentWindow?.focus(); f.contentWindow?.print(); done(); };
    f.onload = ready; f.src = `/api/cards/${id}/print?paper=${paper}&t=${Date.now()}`;
    setTimeout(done, 15_000);
  }));
  const download = () => act((id) => { const a = document.createElement('a'); a.href = `/api/cards/${id}/card.png?download`; a.download = 'birthday-card.png'; a.click(); setNews({ mood: 'party', says: 'One picture, still warm. It is in your downloads.' }); });
  const post = () => act(async (id) => {
    const name = firstName(person!.name);
    const l = await api<Letter>('POST', '/outbox', { personId: who, cardId: id, subject: [...`${d.headline || 'Happy birthday'}, ${name}!`].slice(0, 120).join(''), message: `Dear ${name},\n\n${d.message || 'There is a card for you with this letter.'}${d.fromName ? `\n\nWith love from ${d.fromName}` : ''}` });
    await refresh('/outbox'); router.push(`/outbox?letter=${l.id}`);
  });

  const says = news?.says ?? (drawing ? 'Dipping the brush…' : because && !saved ? `You noted “${because}”, so I started there.` : drawn?.trimmed ? 'That is a lot of love for one small card. I had to trim the end.' : person ? `This is coming along. ${firstName(person.name)} will like it.` : 'Change anything you like. I will keep up.');
  const text = (k: keyof typeof LIMITS) => ({ value: d[k], onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value }), maxLength: LIMITS[k] });
  const max = MAX_CANDLES[d.centrepiece];

  return (
    <Place title={saved ? nameOf(d) : person ? <>A card for <em>{firstName(person.name)}</em></> : <>A <em>new card</em></>} mood={news?.mood ?? (drawing ? 'thinking' : 'idle')} says={says}>
      <div className="studio">
        <div className="easel-side"><div className="easel">
          <figure className={`card-now${drawing ? ' card-drawing' : ''}`}>{drawn ? <img src={drawn.url} width={900} height={600} alt={`Your card so far: ${nameOf(d)}`} /> : <div className="card-wait"><Waiting>Drawing…</Waiting></div>}</figure>
        </div>
        <div className="finish">
          <Trouble>{trouble}</Trouble>
          <div className="row">
            <Btn onClick={() => act(() => setNews({ mood: 'party', says: 'Kept! It is in the drawer.' }))} busy={busy} disabled={!!saved && !dirty}>{saved && !dirty ? 'Kept in the drawer' : saved ? 'Keep these changes' : 'Keep this card'}</Btn>
            <Btn kind="green" onClick={() => { if (person) return post(); setNews({ mood: 'oops', says: 'Who shall I send it to? Choose somebody first.' }); whoBox.current?.focus(); }} busy={busy}>Put it in an envelope</Btn>
            <Btn kind="quiet" onClick={download} busy={busy}>Save as a picture</Btn>
            <span className="print"><label htmlFor="paper" className="sr">Paper size</label><span className="field"><select id="paper" value={paper} onChange={(e) => setPaper(e.target.value)}><option value="a4">A4 paper</option><option value="letter">Letter paper</option><option value="card">6 × 4 in card</option></select></span><Btn kind="quiet" onClick={() => void print()} busy={busy}>Print</Btn></span>
            {saved && <Btn kind="text" onClick={() => setBin(true)}>Throw it away</Btn>}
          </div>
        </div>
        </div>
        <div className="choosing">
        <div className="who-for paper">
          <Field label="Who is it for?">{(p) => <select {...p} ref={whoBox} value={who} onChange={(e) => { setNews(null); const x = people.find((y) => y.id === e.target.value); setWho(e.target.value); if (x && (!d.toName || d.toName === (person && firstName(person.name)))) set({ toName: firstName(x.name).slice(0, 40) }); }}><option value="">Nobody in the book</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}</Field>
          {person && person.notes.length > 0 && <ul className="reminded hand" aria-label={`Your notes about ${person.name}`}>{person.notes.slice(0, 4).map((n) => <li key={n.id}>{n.text}</li>)}</ul>}
        </div>
        <div className="supplies">
          <Pick field="palette" title="Colours" d={d} set={set} />
          <Pick field="centrepiece" title="In the middle" d={d} set={set} />
          {d.centrepiece !== 'none' && <Pick field="flavour" title="Flavour" d={d} set={set} />}
          <fieldset className="pick candles"><legend>Candles</legend>
            <div className="stepper"><Btn kind="quiet" onClick={() => set({ candles: d.candles - 1 })} disabled={d.candles <= 0} aria-label="One candle fewer">−</Btn>
              <output aria-live="polite">{d.candles}<span className="sr"> candles</span></output>
              <Btn kind="quiet" onClick={() => set({ candles: d.candles + 1 })} disabled={d.candles >= max} aria-label="One more candle">+</Btn>
              <span className="candle-row" aria-hidden="true">{Array.from({ length: d.candles }, (_, i) => <Art key={i} name="supply/candle" w={20} h={50} />)}</span></div>
            <p className="hint">Room for {max}.</p>
          </fieldset>
          <Pick field="flowers" title="Flowers" d={d} set={set} />
          <fieldset className="pick"><legend>And also</legend><div className="pots">
            {([['wick', 'Wick'], ['bunting', 'Bunting']] as const).map(([k, name]) => <label key={k} className="pot"><input type="checkbox" checked={d[k]} onChange={(e) => set({ [k]: e.target.checked })} /><Art name={`supply/${k}`} w={84} h={73} /><span>{name}</span></label>)}
          </div></fieldset>
          <Pick field="lettering" title="Lettering" d={d} set={set} />
        </div>
        <div className="writing paper">
          <h2>What it says</h2>
          <Field label="Greeting" error={wrong.headline}>{(p) => <input {...p} {...text('headline')} />}</Field>
          <Field label="Their name" error={wrong.toName}>{(p) => <input {...p} {...text('toName')} />}</Field>
          <Field label="Message" optional error={wrong.message} hint={`${LIMITS.message - d.message.length} letters left`}>{(p) => <textarea {...p} {...text('message')} rows={4} className="hand" />}</Field>
          <Field label="From" optional error={wrong.fromName}>{(p) => <input {...p} {...text('fromName')} />}</Field>
          {drawn && drawn.missing.length > 0 && <p className="wrong">I have no lettering for {drawn.missing.join(' ')}, so I left it out.</p>}
          {drawn?.trimmed && <p className="wrong">Some words did not fit and end in “…”. A shorter message would show in full.</p>}
        </div>
        </div>
      </div>
      <iframe ref={frame} title="The card, ready to print" className="print-frame" tabIndex={-1} aria-hidden="true" />
      <Ask open={bin} title="Throw this card away?" yes="Throw it away" busy={busy} onNo={() => setBin(false)} onYes={() => void run(async () => { try { await api('DELETE', `/cards/${saved!.id}`); void refresh('/outbox'); setSaved(null); await refresh('/cards').catch(() => {}); router.push('/cards'); } catch (e) { setBin(false); setTrouble(wordsFor(e)); } })}><p>Any letter it was going in will lose its card. This cannot be undone.</p></Ask>
    </Place>
  );
}

function Pick<K extends keyof typeof CHOICES>({ field, title, d, set }: { field: K; title: string; d: Design; set: (c: Partial<Design>) => void }) {
  return (
    <fieldset className={`pick pick-${field}`}><legend>{title}</legend><div className="pots">
      {CHOICES[field].map(([v, name]) => (
        <label key={v} className="pot"><input type="radio" name={field} value={v} checked={d[field] === v} onChange={() => set({ [field]: v })} /><Art name={`supply/${field}-${v}`} w={84} h={field === 'palette' ? 62 : field === 'lettering' ? 50 : 73} /><span>{name}</span></label>
      ))}
    </div></fieldset>
  );
}
