import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AddressBook } from '../AddressBook';

export const metadata: Metadata = { title: 'Address book' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <Suspense><AddressBook id={(await params).id} /></Suspense>; }
