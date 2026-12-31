import type { Metadata } from 'next';
import { Counter } from './Counter';

export const metadata: Metadata = { title: 'Ask Wick' };
export default function Page() { return <Counter />; }
