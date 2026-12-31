'use client';
import Link from 'next/link';
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { api, ApiError, put, refresh, useApi, wordsFor } from '@/lib/api';
import { artFor, nameOf } from '@/lib/design';
import type { Card, ChatMessage, Choice, Letter, Upcoming } from '@/lib/types';
import { madeDuring } from '@/lib/made';
import { firstName } from '@/lib/words';
import { Art, Btn, BtnLink, type Mood, Waiting, Wick } from '@/ui/bits';

/** Why Wick cannot answer. Only "busy" and "away" are worth asking again soon. */
type Stop = { code: string; message: string } | null;
const CLOSED = ['chat_visitor_limit', 'chat_resting'];

export function Counter() {
  const { data, error } = useApi<{ messages: ChatMessage[] }>('/chat');
  const { data: up } = useApi<Upcoming>('/upcoming');
  const { data: cards } = useApi<{ cards: Card[] }>('/cards');
  const { data: letters } = useApi<{ letters: Letter[] }>('/outbox');
  const [text, setText] = useState('');
  const [asking, setAsking] = useState('');
  const [stop, setStop] = useState<Stop>(null);
  const [wait, setWait] = useState(0);
  const end = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null);
  const messages = data?.messages ?? [];
  const closed = !!stop && CLOSED.includes(stop.code);

  useEffect(() => { if (!data) return; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; end.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); }, [data, asking, stop, cards, letters]);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);

  const ask = async (words: string) => {
    const t = words.trim();
    if (!t || asking || closed || wait > 0) return;
    setAsking(t); setStop(null); setText('');
    try {
      const reply = await api<ChatMessage>('POST', '/chat', { text: t });
      put('/chat', { messages: [...messages, { author: 'person', text: t, at: reply.at }, reply] });
      await refresh('/chat', '/cards', '/outbox', '/people', '/upcoming');
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'oops';
      setStop({ code, message: wordsFor(e) });
      // After these the backend has not kept the message, so it goes back in the box.
      if (code !== 'wick_away') setText(t); else await refresh('/chat', '/cards', '/outbox', '/people', '/upcoming');
      if (code === 'chat_busy') setWait(60);
    } finally { setAsking(''); if (matchMedia('(pointer: fine)').matches) box.current?.focus(); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); void ask(text); };
  const keys = (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(text); } };

  const mood: Mood = asking ? 'thinking' : stop?.code === 'chat_resting' ? 'dozing' : closed ? 'dozing' : stop ? 'oops' : 'idle';
  const soon = up?.year[0];
  const starters = ['Who has a birthday coming up?', ...(soon ? [`Make a card for ${firstName(soon.name)}`, `What do you know about ${firstName(soon.name)}?`] : [])];
  const last = messages.length - 1;

  return (
    <main id="main" tabIndex={-1} className="place talk">
      <div className="horizon talk-room">
        <div className="wrap talk-in">
          <h1>Ask <em>Wick</em></h1>
          <div className="notes-over" role="log" aria-label="Your talk with Wick" aria-live="polite">
            {!data ? (error ? <p className="trouble">{error.message}</p> : <Waiting>Unlatching the counter…</Waiting>) : (
              <ol>
                <li className="from-wick"><Bubble><p>Hello! I can look up a birthday, jot down a note, start a card or draft a letter. Nothing is posted until you say so.</p></Bubble></li>
                {messages.map((m, i) => (
                  <li key={i} className={`from-${m.author}`}><Bubble mine={m.author === 'person'}><p><span className="sr">{m.author === 'wick' ? 'Wick: ' : 'You: '}</span>{m.text}</p></Bubble>
                    {m.author === 'wick' && <Handed {...madeDuring(messages, i, cards?.cards, letters?.letters)} />}
                    {m.choices && i === last && !asking && !closed && <Choices choices={m.choices} onPick={(c) => void ask(c.say)} off={wait > 0} />}</li>
                ))}
                {asking && <><li className="from-person"><Bubble mine><p>{asking}</p></Bubble></li><li className="from-wick"><Bubble><p className="soft">Hmm, let me think…</p></Bubble></li></>}
                {stop && <li className="from-wick"><Bubble><p>{stop.message}</p></Bubble>
                  {stop.code === 'wick_away' && messages[last]?.author === 'person' && <Btn kind="quiet" onClick={() => void ask(messages[last].text)}>Ask again</Btn>}
                  {closed && <div className="row"><BtnLink kind="quiet" href="/cards/new">Make a card myself</BtnLink><BtnLink kind="quiet" href="/outbox">Go to the outbox</BtnLink></div>}</li>}
              </ol>
            )}
            <div ref={end} />
          </div>
          <Wick mood={mood} size={210} className="talk-wick" />
        </div>
      </div>
      <div className="table talk-table"><div className="wrap">
        {!closed && data && messages.length === 0 && !asking && <ul className="starters" aria-label="Things to ask">{starters.map((s) => <li key={s}><Btn kind="quiet" onClick={() => void ask(s)}>{s}</Btn></li>)}</ul>}
        {closed ? <p className="hand closed-note">The counter is closed for talking just now. Cards, letters and the address book are all still open.</p> : (
          <form onSubmit={submit} className="talk-form">
            <div className="field"><label htmlFor="ask" className="sr">Your note to Wick</label><textarea id="ask" ref={box} className="hand" rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={keys} placeholder="Write Wick a note…" /></div>
            <Btn type="submit" busy={!!asking} disabled={wait > 0 || !text.trim()}>{wait > 0 ? `Ready in ${wait}` : 'Pass it over'}</Btn>
          </form>
        )}
      </div></div>
    </main>
  );
}

function Bubble({ children, mine }: { children: React.ReactNode; mine?: boolean }) { return <div className={`paper bubble hand${mine ? ' paper-mist' : ''}`}>{children}</div>; }

function Choices({ choices, onPick, off }: { choices: Choice[]; onPick: (c: Choice) => void; off: boolean }) {
  return <ul className="choices" aria-label="Choose one">{choices.map((c) => { const art = artFor(c.option); return <li key={c.say}><button type="button" className="pot" disabled={off} onClick={() => onPick(c)}>{art && <Art name={art} w={84} h={73} />}<span>{c.label}</span></button></li>; })}</ul>;
}

/** Cards and letters Wick made or changed while answering, set down on the counter. */
function Handed({ cards: c, letters: l }: { cards: Card[]; letters: Letter[] }) {
  if (!c.length && !l.length) return null;
  return (
    <div className="handed">
      {c.map((x) => <Link key={x.id} href={`/cards/${x.id}`} className="kept-card"><img src={`/api/cards/${x.id}/card.svg?${Date.parse(x.updatedAt)}`} width={300} height={200} alt="" /><span>See “{nameOf(x.design)}” on the card table</span></Link>)}
      {l.map((x) => <Link key={x.id} href={`/outbox?letter=${x.id}`} className="kept-card"><Art name="envelope" w={150} h={100} /><span>Read “{x.subject}” in the outbox</span></Link>)}
    </div>
  );
}
