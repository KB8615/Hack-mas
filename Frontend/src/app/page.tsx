import type { Metadata } from 'next';
import { Window } from './Window';

export const metadata: Metadata = { title: { absolute: 'Make a Wish, a birthday post office' } };
export default function Page() { return <Window />; }
