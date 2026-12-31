import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@/styles/fonts.css';
import '@/styles/site.css';
import '@/styles/year.css';
import '@/styles/rooms.css';

export const metadata: Metadata = {
  title: { default: 'Make a Wish', template: '%s · Make a Wish' },
  description: 'A little birthday post office at dusk. Wick remembers the dates, draws the cards, and posts them when you say so.',
  robots: { index: false },
  icons: { icon: '/art/icon/wick.svg' },
};
export const viewport: Viewport = { themeColor: '#B3AFF6', width: 'device-width', initialScale: 1 };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
