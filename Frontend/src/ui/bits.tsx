'use client';
import Link from 'next/link';
import { type ComponentProps, type CSSProperties, type ReactNode, useEffect, useId, useRef } from 'react';
import { stampFor } from '@/lib/words';

export type Mood = 'idle' | 'thinking' | 'party' | 'sent' | 'dozing' | 'oops';

/** Decorative drawings have empty alt text: nearby words always say the same thing. */
export function Art({ name, w, h, className, alt = '', eager }: { name: string; w: number; h: number; className?: string; alt?: string; eager?: boolean }) {
  return <img src={`/art/${name}.svg`} width={w} height={h} alt={alt} className={className} draggable={false} decoding="async" loading={eager ? 'eager' : 'lazy'} />;
}
export const Wick = ({ mood = 'idle', size = 160, className = '' }: { mood?: Mood; size?: number; className?: string }) => (
  <picture key={mood} className={`wick ${className}`} style={{ '--w': `${size}px` } as CSSProperties}>
    <source media="(prefers-reduced-motion: reduce)" srcSet={`/art/wick-${mood}-still.svg`} />
    <Art name={`wick-${mood}`} w={size} h={Math.round(size * 1.1625)} eager />
  </picture>
);
export const Stamp = ({ who, size = 56 }: { who: Parameters<typeof stampFor>[0]; size?: number }) => <Art name={`stamps/${stampFor(who)}`} w={size} h={Math.round(size * 1.187)} className="stamp" />;

export function Say({ children, side = 'right', live }: { children: ReactNode; side?: 'right' | 'left' | 'down'; live?: boolean }) {
  return <div className={`say say-${side}`} role={live ? 'status' : undefined}><svg viewBox="0 0 40 34" aria-hidden="true"><path d="M2 3C14 9 26 12 38 30C22 28 8 24 1 17Z" fill="#FFF8EC" /><path d="M2 3C14 9 26 12 38 30C22 28 8 24 1 17" fill="none" stroke="#2A1B45" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg><div>{children}</div></div>;
}

type BtnProps = { kind?: 'main' | 'quiet' | 'green' | 'text'; busy?: boolean } & ComponentProps<'button'>;
export function Btn({ kind = 'main', busy, children, className = '', disabled, ...p }: BtnProps) {
  return <button type="button" {...p} disabled={disabled || busy} aria-busy={busy || undefined} className={`btn btn-${kind} ${className}`}>{children}</button>;
}
export function BtnLink({ kind = 'main', className = '', ...p }: { kind?: BtnProps['kind'] } & ComponentProps<typeof Link>) {
  return <Link {...p} className={`btn btn-${kind} ${className}`} />;
}

export function Field({ label, hint, error, children, optional }: { label: string; hint?: ReactNode; error?: string; optional?: boolean; children: (p: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode }) {
  const id = useId(), about = error || hint ? `${id}h` : undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}{optional && <span className="soft"> (if you like)</span>}</label>
      {children({ id, 'aria-describedby': about, 'aria-invalid': error ? true : undefined })}
      {(error || hint) && <p id={about} className={error ? 'wrong' : 'hint'}>{error ?? hint}</p>}
    </div>
  );
}
export const Trouble = ({ children }: { children?: ReactNode }) => <div role="alert" className={children ? 'trouble' : 'trouble-none'}>{children}</div>;

/** A question that needs a yes. The browser's own dialog keeps the keyboard inside it. */
export function Ask({ open, title, children, yes, no = 'No, leave it', onYes, onNo, busy }: { open: boolean; title: string; children?: ReactNode; yes: string; no?: string; onYes: () => void; onNo: () => void; busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = ref.current; if (open && !d?.open) d?.showModal(); if (!open && d?.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} className="ask" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onNo(); }}>
      <h2 id={id}>{title}</h2>
      {children}
      <div className="row"><Btn kind="quiet" onClick={onNo} autoFocus>{no}</Btn><Btn onClick={onYes} busy={busy}>{yes}</Btn></div>
    </dialog>
  );
}
export const Waiting = ({ children = 'Fetching the post…' }: { children?: ReactNode }) => <p className="waiting" role="status">{children}</p>;
