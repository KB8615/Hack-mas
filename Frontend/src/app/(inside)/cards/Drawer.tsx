'use client';
import Link from 'next/link';
import { useApi } from '@/lib/api';
import { nameOf } from '@/lib/design';
import type { Card, Person } from '@/lib/types';
import { firstName } from '@/lib/words';
import { Art, Trouble, Waiting } from '@/ui/bits';
import { Place } from '@/ui/Place';

export function Drawer() {
  const { data, error } = useApi<{ cards: Card[] }>('/cards');
  const { data: book } = useApi<{ people: Person[] }>('/people');
  const cards = data?.cards ?? [], soon = book?.people.find((p) => !cards.some((c) => c.personId === p.id));
  return (
    <Place title={<>The <em>card table</em></>} mood={data && !cards.length ? 'thinking' : 'idle'} says={soon ? <>{firstName(soon.name)} has no card yet, and it’s {soon.next.when}. <Link href={`/cards/new?for=${soon.id}`}>Shall we?</Link></> : 'Paints are out, paper is flat. Who is it for?'}>
      <Trouble>{error?.message}</Trouble>
      {!data ? <Waiting>Opening the drawer…</Waiting> : (
        <ul className="drawer">
          <li><Link href="/cards/new" className="blank-card"><Art name="ink-pot" w={86} h={93} /><b>Start a new card</b></Link></li>
          {cards.map((c) => { const p = book?.people.find((x) => x.id === c.personId); return (
            <li key={c.id}><Link href={`/cards/${c.id}`} className="kept-card"><img src={`/api/cards/${c.id}/card.svg?${Date.parse(c.updatedAt)}`} width={420} height={280} alt="" loading="lazy" /><span className="hand">{nameOf(c.design)}{p && <span className="soft"> for {p.name}</span>}</span></Link></li>
          ); })}
        </ul>
      )}
    </Place>
  );
}
