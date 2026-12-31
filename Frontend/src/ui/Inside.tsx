'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { api, forgetAll, refresh, useApi, wordsFor } from '@/lib/api';
import type { Letter, Me, PostMode } from '@/lib/types';
import { Art, Btn, Waiting } from './bits';

const Post = createContext<PostMode>('off');
export const usePost = () => useContext(Post);

const ROOMS = [
  ['year', 'The year', 'Year'], ['people', 'Address book', 'People'], ['cards', 'Card table', 'Cards'], ['wick', 'Ask Wick', 'Wick'], ['outbox', 'Outbox', 'Outbox'], ['keepsakes', 'Keepsakes', 'Keep'],
] as const;

export function Inside({ post, children }: { post: PostMode; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { data: me, error, refresh: again } = useApi<Me>('/me');
  const { data: out } = useApi<{ letters: Letter[] }>(me ? '/outbox' : null);
  const waiting = out?.letters.filter((l) => l.status !== 'sent' && l.status !== 'sending').length ?? 0;
  const [say, setSay] = useState('');

  // After moving to another room, the keyboard and screen reader start at its top.
  const before = useRef(path);
  useEffect(() => { if (before.current !== path) { before.current = path; document.getElementById('main')?.focus({ preventScroll: true }); } }, [path]);

  const leave = async () => { try { await api('DELETE', '/session'); } catch { /* already out */ } forgetAll(); router.push('/'); };
  const zones = Intl.supportedValuesOf?.('timeZone') ?? [];

  return (
    <Post value={post}>
      <a href="#main" className="skip btn btn-quiet">Skip to the page</a>
      <header className="signpost"><div className="wrap">
        <Link href="/year" className="sign">Make a Wish</Link>
        <nav aria-label="Rooms"><ul>{ROOMS.map(([to, name, short]) => (
          <li key={to}><Link href={`/${to}`} aria-current={path.startsWith(`/${to}`) ? 'page' : undefined}>
            <Art name={`icon/${to}`} w={32} h={32} eager /><span className="long">{name}</span><span className="short">{short}</span>
            {to === 'outbox' && waiting > 0 && <span className="count">{waiting}<span className="sr"> waiting</span></span>}
          </Link></li>
        ))}</ul></nav>
      </div></header>
      {me ? children : <main id="main" className="place"><div className="table"><div className="wrap">{error ? <div role="alert"><p className="trouble">{error.message}</p><Btn kind="quiet" onClick={() => void again()}>Try again</Btn></div> : <Waiting>Lighting the lamps…</Waiting>}</div></div></main>}
      <footer className="foot"><div className="wrap">
        {me && <label>The clock on the wall says{' '}
          <select value={me.timeZone} onChange={async (e) => { try { await api('PATCH', '/me', { timeZone: e.target.value }); await refresh('/me', '/upcoming', '/people'); setSay('The clock is set.'); } catch (x) { setSay(wordsFor(x)); } }}>
            {[...new Set([me.timeZone, ...zones])].map((z) => <option key={z} value={z}>{z.replaceAll('_', ' ')}</option>)}
          </select></label>}
        <span role="status">{say}</span>
        <Btn kind="text" onClick={() => void leave()}>Blow out the candle and leave</Btn>
      </div></footer>
    </Post>
  );
}
