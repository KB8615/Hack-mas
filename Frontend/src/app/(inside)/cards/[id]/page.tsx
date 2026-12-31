import type { Metadata } from 'next';
import { Studio } from '../Studio';

export const metadata: Metadata = { title: 'A card' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <Studio key={id} cardId={id} />; }
