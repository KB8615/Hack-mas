import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AddressBook } from './AddressBook';

export const metadata: Metadata = { title: 'Address book' };
export default function Page() { return <Suspense><AddressBook /></Suspense>; }
