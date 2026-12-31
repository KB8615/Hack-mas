import type { Metadata } from 'next';
import { Keepsakes } from './Keepsakes';

export const metadata: Metadata = { title: 'Keepsakes' };
export default function Page() { return <Keepsakes />; }
