'use client';
import { Btn, Say, Wick } from '@/ui/bits';

export default function Broken({ reset }: { error: Error; reset: () => void }) {
  return <main className="lost"><h1>Something <em>fell off the shelf</em></h1><div className="host"><Say>Sorry about that. Your cards and letters are safe.</Say><Wick mood="oops" size={200} /></div><Btn onClick={reset}>Try again</Btn></main>;
}
