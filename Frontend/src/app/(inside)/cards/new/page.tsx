import type { Metadata } from 'next';
import { Studio } from '../Studio';

export const metadata: Metadata = { title: 'A new card' };
export default async function Page({ searchParams }: { searchParams: Promise<{ for?: string | string[] }> }) {
  const who = (await searchParams).for;
  return <Studio key={String(who)} personId={typeof who === 'string' ? who : undefined} />;
}
