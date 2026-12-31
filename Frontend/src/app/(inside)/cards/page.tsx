import type { Metadata } from 'next';
import { Drawer } from './Drawer';

export const metadata: Metadata = { title: 'Card table' };
export default function Page() { return <Drawer />; }
