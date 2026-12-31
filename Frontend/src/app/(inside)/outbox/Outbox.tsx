'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { api, ApiError, put, refresh, useApi, useBusy, wordsFor } from '@/lib/api';
import type { Card, Letter } from '@/lib/types';
import { firstName, isPretend, sayTime } from '@/lib/words';
import { Art, Ask, Btn, BtnLink, Field, type Mood, Trouble, Waiting, Wick } from '@/ui/bits';
import { usePost } from '@/ui/Inside';
import { Place } from '@/ui/Place';

const STATE: Record<Letter['status'], string> = { draft: 'Waiting for you', approved: 'Approved, not posted yet', sending: 'On its way', sent: 'Posted', failed: 'Came back' };
const state = (l: Letter, practice: boolean) => (l.status === 'failed' && l.mayHaveBeenSent ? 'May have arrived' : l.status === 'sent' && practice ? 'Posted, in practice' : STATE[l.status]);

export function Outbox() {
  const q = useSearchParams(), router = useRouter();
  const post = usePost();
  const { data, error } = useApi<{ letters: Letter[] }>('/outbox');
  const letters = data?.letters ?? [];
  const waiting = letters.filter((l) => l.status !== 'sent'), sent = letters.filter((l) => l.status === 'sent');
  const id = q.get('letter');
  const letter = letters.find((l) => l.id === id);
  const [news, setNews] = useState<{ mood: Mood; says: string } | null>(null);
  useEffect(() => { setNews(null); }, [id]);

  const row = (l: Letter) => (
    <li key={l.id}><Link href={`/outbox?letter=${l.id}`} scroll={false} aria-current={l.id === id ? 'true' : undefined} className="envelope">
      <span className="env-to hand">{l.personName ?? l.recipientEmail ?? 'Nobody yet'}</span><span className="env-subject">{l.subject}</span>
      <span className={`env-state state-${l.status}`}>{state(l, post === 'practice')}{l.draftedBy === 'agent' && l.status === 'draft' ? ', written by Wick' : ''}</span>
    </Link></li>
  );
  return (
    <Place title={<>Nothing leaves <em>without you</em></>} mood={news?.mood ?? (data && !waiting.length ? 'dozing' : 'idle')} live
      says={news?.says ?? (!data ? 'Let me check the tray.' : waiting.length ? `${waiting.length === 1 ? 'One letter is' : `${waiting.length} letters are`} waiting. Read it, then tell me to post it.` : 'The tray is empty. I shall rest my wick.')}>
      <Trouble>{error?.message}</Trouble>
      <div className={`sorting${id ? ' sorting-open' : ''}`}>
        <div className="tray">
          <h2>To approve</h2>
          {!data ? <Waiting /> : waiting.length ? <ul>{waiting.map(row)}</ul> : <div className="tray-empty"><p className="hand">No letters waiting.</p><BtnLink kind="quiet" href="/cards/new">Make a card to send</BtnLink></div>}
          {sent.length > 0 && <><h2>{post === 'practice' ? 'Posted, in practice' : 'Posted'}</h2><ul>{sent.map(row)}</ul></>}
        </div>
        <div className="desk">
          {id && <Link href="/outbox" className="back" scroll={false}>Back to the tray</Link>}
          {letter ? <Sheet key={letter.id} letter={letter} startEditing={q.has('edit')} onNews={setNews} onAside={() => router.push('/outbox', { scroll: false })} />
            : id && data ? <div className="paper"><p className="hand">That letter is not in the tray any more.</p></div>
            : data && letters.length > 0 && <div className="desk-blank"><Art name="envelope" w={250} h={167} /><p className="hand">Open an envelope to read it.</p></div>}
        </div>
      </div>
    </Place>
  );
}

function Sheet({ letter: l, startEditing, onNews, onAside }: { letter: Letter; startEditing: boolean; onNews: (n: { mood: Mood; says: string }) => void; onAside: () => void }) {
  const post = usePost();
  const [edit, setEdit] = useState(startEditing && l.status !== 'sent');
  const [checked, setChecked] = useState(false);
  const [bin, setBin] = useState(false);
  const [trouble, setTrouble] = useState('');
  const [flying, setFlying] = useState(false);
  const [busy, run] = useBusy();
  const said = useRef<HTMLHeadingElement>(null);
  const who = l.personName ? firstName(l.personName) : 'them';
  const pretend = isPretend(l.recipientEmail);
  const set = (x: Letter) => { put(`/outbox/${x.id}`, x); return refresh('/outbox'); };

  const after = async (x: Letter) => {
    await set(x);
    if (x.status === 'sent') {
      setFlying(true);
      onNews({ mood: 'sent', says: post === 'practice' ? 'And… off it goes! Only practice post, so nothing really left.' : 'And off it goes! Mind the wind, little one.' });
      setTimeout(() => said.current?.focus(), 60);
    } else if (x.status === 'failed') { setChecked(false); onNews({ mood: 'oops', says: x.mayHaveBeenSent ? 'I handed it over, but nobody waved back.' : 'It came straight back. Nothing was sent.' }); }
  };
  const fail = async (e: unknown) => {
    setTrouble(wordsFor(e));
    onNews({ mood: 'oops', says: 'Hm. That one did not go.' });
    // The letter on screen may be out of date, so fetch the true one.
    if (e instanceof ApiError && e.code !== 'offline') await refresh('/outbox');
  };
  // The hash belongs to exactly the letter drawn on this sheet, so a newer version can never be approved unread.
  const approve = () => run(async () => {
    setTrouble(''); onNews({ mood: 'thinking', says: 'Licking the envelope…' });
    try { await after(await api<Letter>('POST', `/outbox/${l.id}/approve`, { contentHash: l.contentHash, send: true, ...(l.mayHaveBeenSent ? { sendAgain: true } : {}) })); } catch (e) { await fail(e); }
  });
  const sendNow = () => run(async () => { setTrouble(''); try { await after(await api<Letter>('POST', `/outbox/${l.id}/send`)); } catch (e) { await fail(e); } });
  const takeBack = () => run(async () => { try { await set(await api<Letter>('POST', `/outbox/${l.id}/unapprove`)); onNews({ mood: 'idle', says: 'Taken back. It stays here with me.' }); } catch (e) { await fail(e); } });

  if (edit) return <EditLetter letter={l} onDone={() => setEdit(false)} />;
  const open = l.status === 'draft' || l.status === 'failed';
  const canPost = open && l.recipientEmail && !pretend && (!l.mayHaveBeenSent || checked);
  return (
    <article className={`paper letter${l.status === 'sent' ? ' letter-sent' : ''}`} aria-labelledby="subject">
      {l.status === 'sent' && <Art name="postmark" w={140} h={140} className={`postmark${flying ? ' postmark-land' : ''}`} />}
      {flying && <Art name="plane" w={130} h={92} className="plane" />}
      <dl>
        <div><dt>To</dt><dd>{l.personName && <b>{l.personName}</b>} <span className="address">{l.recipientEmail ?? 'No address yet'}</span></dd></div>
        <div><dt>Subject</dt><dd><h2 id="subject" ref={said} tabIndex={-1}>{l.subject}</h2></dd></div>
      </dl>
      {/* Gmail accepting a letter is all we know, so this never says it arrived. */}
      {l.status === 'sent' && post === 'real' && <p className="spam-note hand">Gmail has taken it from me. I’m new on this round, so <b>it may be in the spam folder</b>. If it is, marking it “Not spam” helps the next one find its way.</p>}
      <p className="words">{l.message}</p>
      {l.cardId ? <figure><img key={l.contentHash} src={`/api/cards/${l.cardId}/card.svg?${l.contentHash.slice(0, 12)}`} width={600} height={400} alt="The card that goes with this letter" /><figcaption className="soft">This card goes in the letter, and comes as a picture to keep. {open && <Link href={`/cards/${l.cardId}`}>Change the card</Link>}</figcaption></figure>
        : <p className="soft no-card">{l.status === 'sent' ? 'No card went with this one.' : 'There is no card with this letter.'}</p>}

      {l.status === 'sent' ? (
        <div className="sent-line"><Wick mood={flying ? 'sent' : 'idle'} size={92} /><p>{post === 'practice' ? 'Posted in practice' : 'Posted'}{l.sentAt ? ` on ${sayTime(l.sentAt)}` : ''}.{post === 'practice' ? ' This is a practice post office, so no email really left.' : ''}</p></div>
      ) : l.status === 'sending' ? <p className="hand">On its way. This can take a minute. If it stays here, I will ask you to check whether it arrived.</p> : (
        <div className="decide">
          <Trouble>{trouble}</Trouble>
          {l.problem && <p className="problem">{l.problem}</p>}
          {open && (!l.recipientEmail || pretend) && <TryIt letter={l} pretend={pretend} who={who} onSaved={set} />}
          {open && l.mayHaveBeenSent && !pretend && <label className="tick"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} /><span>I have checked, and it did not arrive. Send it again.</span></label>}
          {post === 'off' && <p className="soft">The post van is not connected yet, so letters cannot leave from here. You can still print or save the card.</p>}
          {l.status === 'approved' ? <div className="row"><Btn onClick={() => void sendNow()} busy={busy}>Post it now</Btn><Btn kind="quiet" onClick={() => void takeBack()} busy={busy}>Not yet</Btn></div> : (
            <>
              {canPost && <p>{post === 'practice' ? <>Practice post: this only pretends to send to <b className="address">{l.recipientEmail}</b>.</> : <>This sends a real email to <b className="address">{l.recipientEmail}</b>.</>}</p>}
              <div className="row">
                {canPost && <Btn onClick={() => void approve()} busy={busy}>{busy ? 'Posting…' : l.mayHaveBeenSent ? 'Approve and send again' : 'Approve and send'}</Btn>}
                <Btn kind="quiet" onClick={() => { onNews({ mood: 'idle', says: 'No hurry. It is safe here.' }); onAside(); }} disabled={busy}>Not yet</Btn>
                <Btn kind="text" onClick={() => setEdit(true)} disabled={busy}>Change something</Btn>
                <Btn kind="text" onClick={() => setBin(true)} disabled={busy}>Tear it up</Btn>
              </div>
            </>
          )}
        </div>
      )}
      <Ask open={bin} title="Tear up this letter?" yes="Tear it up" busy={busy} onNo={() => setBin(false)} onYes={() => void run(async () => { try { await api('DELETE', `/outbox/${l.id}`); await refresh('/outbox'); onAside(); } catch (e) { setBin(false); await fail(e); } })}><p>The letter goes for good. Its card stays in your drawer.</p></Ask>
    </article>
  );
}

/** Pretend people cannot get post, so whoever is visiting is invited to be the reader. */
function TryIt({ letter, pretend, who, onSaved }: { letter: Letter; pretend: boolean; who: string; onSaved: (l: Letter) => Promise<void> }) {
  const post = usePost();
  const [to, setTo] = useState('');
  const [wrong, setWrong] = useState('');
  const [busy, run] = useBusy();
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!to.trim() || isPretend(to.trim())) { setWrong(to.trim() ? 'That is a pretend address too. Try one you can open.' : 'Which address shall I put on it?'); return; }
    void run(async () => { try { await onSaved(await api<Letter>('PATCH', `/outbox/${letter.id}`, { recipientEmail: to.trim() })); } catch (x) { setWrong(x instanceof ApiError && x.fields.recipientEmail ? 'That does not look like an email address.' : wordsFor(x)); } });
  };
  return (
    <form onSubmit={save} className="try-it" noValidate>
      <h3>{pretend ? `${who} is only pretend. Want to be ${who}?` : `Where does ${who} get their post?`}</h3>
      {pretend && <p>{post === 'real' ? 'Type your own email address and the card really arrives.' : 'Type your own email address to try the next step.'} It goes on this letter only.</p>}
      <div className="try-row"><Field label={pretend ? 'Your own email address' : 'Email address'} error={wrong || undefined}>{(p) => <input {...p} type="email" autoComplete="email" value={to} onChange={(e) => { setTo(e.target.value); setWrong(''); }} />}</Field><Btn type="submit" kind="green" busy={busy}>Put it on the envelope</Btn></div>
    </form>
  );
}

function EditLetter({ letter: l, onDone }: { letter: Letter; onDone: () => void }) {
  const { data } = useApi<{ cards: Card[] }>('/cards');
  const [f, setF] = useState({ recipientEmail: l.recipientEmail ?? '', subject: l.subject, message: l.message, cardId: l.cardId ?? '' });
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [trouble, setTrouble] = useState('');
  const [busy, run] = useBusy();
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setWrong({ ...wrong, [k]: '' }); };
  const cards = [...(data?.cards ?? [])].sort((a, b) => Number(b.personId === l.personId) - Number(a.personId === l.personId));
  const save = (e: FormEvent) => {
    e.preventDefault(); setTrouble('');
    void run(async () => {
      try {
        const x = await api<Letter>('PATCH', `/outbox/${l.id}`, { subject: f.subject, message: f.message, cardId: f.cardId || null, ...(f.recipientEmail.trim() && f.recipientEmail.trim() !== l.recipientEmail ? { recipientEmail: f.recipientEmail.trim() } : {}) });
        put(`/outbox/${x.id}`, x); await refresh('/outbox'); onDone();
      } catch (x) { if (x instanceof ApiError && Object.keys(x.fields).length) setWrong({ ...x.fields, ...(x.fields.recipientEmail ? { recipientEmail: 'That does not look like an email address.' } : {}) }); else setTrouble(wordsFor(x)); }
    });
  };
  return (
    <form onSubmit={save} className="paper letter-edit" noValidate>
      <h2>Write to {l.personName ?? 'them'}</h2><Trouble>{trouble}</Trouble>
      <Field label="To" error={wrong.recipientEmail}>{(p) => <input {...p} type="email" value={f.recipientEmail} onChange={on('recipientEmail')} autoComplete="off" />}</Field>
      <Field label="Subject" error={wrong.subject}>{(p) => <input {...p} value={f.subject} onChange={on('subject')} maxLength={120} autoComplete="off" />}</Field>
      <Field label="Letter" error={wrong.message}>{(p) => <textarea {...p} rows={7} value={f.message} onChange={on('message')} maxLength={2000} />}</Field>
      <Field label="Card" error={wrong.cardId}>{(p) => <select {...p} value={f.cardId} onChange={on('cardId')}><option value="">No card</option>{cards.map((c) => <option key={c.id} value={c.id}>{[c.design.headline, c.design.toName].filter(Boolean).join(', ') || 'A card with no words'} ({c.design.palette})</option>)}</select>}</Field>
      <div className="row"><Btn type="submit" busy={busy}>Save the letter</Btn><Btn kind="quiet" onClick={onDone}>Leave it as it was</Btn></div>
    </form>
  );
}
