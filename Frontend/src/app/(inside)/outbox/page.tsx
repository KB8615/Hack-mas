import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Outbox } from './Outbox';

export const metadata: Metadata = { title: 'Outbox' };
export default function Page() { return <Suspense><Outbox /></Suspense>; }
