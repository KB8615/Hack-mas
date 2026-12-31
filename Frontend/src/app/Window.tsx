'use client';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { api, forgetAll, useBusy, wordsFor } from '@/lib/api';
import type { Me } from '@/lib/types';
import { Btn, BtnLink, Field, type Mood, Wick } from '@/ui/bits';

/** The front window. The password goes on a slip of paper passed over the counter. */
export function Window() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [wrong, setWrong] = useState('');
  const [mood, setMood] = useState<Mood>('idle');
  const [inside, setInside] = useState(false);
  const [busy, run] = useBusy();

  useEffect(() => { fetch('/api/me').then((r) => (r.ok ? r.json() : null)).then((me: Me | null) => setInside(!!me), () => {}); }, []);

  const enter = (e: FormEvent) => {
    e.preventDefault();
    if (!password) { setWrong('The password goes in here first.'); setMood('oops'); return; }
    setMood('thinking'); setWrong('');
    void run(async () => {
      try { await api('POST', '/session', { password }); forgetAll(); setMood('party'); router.push('/year'); } catch (x) { setWrong(wordsFor(x)); setMood('oops'); }
    });
  };

  return (
    <main className="window">
      <div className="street" aria-hidden="true"><div className="street-art"><img src="/art/street.svg" width={3200} height={900} alt="" /><Wick mood={mood} size={200} /></div></div>
      <div className="window-words">
        <h1>Nobody you love gets <em>forgotten</em>.</h1>
        <p className="lead">This is a little birthday post office. Wick remembers the dates, draws the cards, and posts them when you say so.</p>
        <form onSubmit={enter} className="slip" noValidate>
          {inside ? (
            <><p>You are already on the guest list.</p><BtnLink href="/year">Come in</BtnLink></>
          ) : (
            <>
              <Field label="What’s the password?" error={wrong || undefined}>{(p) => <input {...p} type="password" autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setWrong(''); }} />}</Field>
              <Btn type="submit" busy={busy}>{busy ? 'Finding the key…' : 'Come in'}</Btn>
            </>
          )}
        </form>
      </div>
    </main>
  );
}
