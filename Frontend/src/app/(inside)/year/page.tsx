import type { Metadata } from 'next';
import { Year } from './Year';

export const metadata: Metadata = { title: 'The year' };
export default function Page() { return <Year />; }
