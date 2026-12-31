import { connection } from 'next/server';
import type { ReactNode } from 'react';
import type { PostMode } from '@/lib/types';
import { Inside } from '@/ui/Inside';

/** Mirrors the backend's own rule, so the site never says a letter really went when it only pretended. */
function postMode(): PostMode {
  const hosted = process.env.NODE_ENV === 'production';
  const mode = process.env.MAIL_MODE || (hosted ? 'off' : 'fake');
  return mode === 'gmail' ? 'real' : mode === 'fake' && !hosted ? 'practice' : 'off';
}
export default async function Layout({ children }: { children: ReactNode }) {
  await connection();
  return <Inside post={postMode()}>{children}</Inside>;
}
