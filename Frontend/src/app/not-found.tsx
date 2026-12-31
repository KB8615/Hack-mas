import type { Metadata } from 'next';
import { BtnLink, Say, Wick } from '@/ui/bits';

export const metadata: Metadata = { title: 'Lost in the post' };
export default function NotFound() {
  return <main className="lost"><h1>This page got <em>lost in the post</em></h1><div className="host"><Say>I looked under the parcels and everything.</Say><Wick mood="oops" size={200} /></div><BtnLink href="/year">Back to the post office</BtnLink></main>;
}
