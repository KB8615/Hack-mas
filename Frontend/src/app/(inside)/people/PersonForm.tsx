'use client';
import { type FormEvent, useState } from 'react';
import { api, ApiError, put, refresh, useBusy, wordsFor } from '@/lib/api';
import type { Person } from '@/lib/types';
import { daysIn, MONTHS } from '@/lib/words';
import { Btn, Field, Trouble } from '@/ui/bits';

export function PersonForm({ person, onDone, onCancel }: { person?: Person; onDone: (p: Person) => void; onCancel?: () => void }) {
  const [f, setF] = useState({ name: person?.name ?? '', relationship: person?.relationship ?? '', email: person?.email ?? '', birthDay: person ? String(person.birthDay) : '', birthMonth: person ? String(person.birthMonth) : '', birthYear: person?.birthYear ? String(person.birthYear) : '', note: '' });
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [trouble, setTrouble] = useState('');
  const [busy, run] = useBusy();
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setWrong({ ...wrong, [k]: '' }); };

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, bad: Record<string, string> = {};
    if (!f.name.trim()) bad.name = 'Who is it? A name is all I need.';
    if (!f.birthMonth) bad.birthMonth = 'Which month?';
    if (!f.birthDay) bad.birthDay = 'Which day?';
    if (f.birthYear && !/^\d{4}$/.test(f.birthYear)) bad.birthYear = 'Four numbers, like 1987, or leave it empty.';
    setTrouble('');
    const show = (w: Record<string, string>) => { setWrong(w); setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid]')?.focus()); };
    if (Object.keys(bad).length) return show(bad);
    const body = { name: f.name, relationship: f.relationship, email: f.email.trim() || null, birthDay: Number(f.birthDay), birthMonth: Number(f.birthMonth), birthYear: f.birthYear ? Number(f.birthYear) : null };
    void run(async () => {
      try {
        const p = person ? await api<Person>('PATCH', `/people/${person.id}`, body) : await api<Person>('POST', '/people', { ...body, notes: f.note.trim() ? [f.note] : [] });
        put(`/people/${p.id}`, p);
        await refresh('/people', '/upcoming');
        onDone(p);
      } catch (x) {
        if (x instanceof ApiError && Object.keys(x.fields).length) show({ ...x.fields, ...(x.fields.email ? { email: 'That does not look like an email address.' } : {}), ...(x.fields['notes.0'] ? { note: x.fields['notes.0'] } : {}) });
        else setTrouble(wordsFor(x));
      }
    });
  };

  return (
    <form onSubmit={save} className="person-form" noValidate>
      <Trouble>{trouble}</Trouble>
      <Field label="Name" error={wrong.name}>{(p) => <input {...p} value={f.name} onChange={on('name')} maxLength={80} autoComplete="off" />}</Field>
      <Field label="Who are they to you?" optional error={wrong.relationship}>{(p) => <input {...p} value={f.relationship} onChange={on('relationship')} maxLength={60} placeholder="Neighbour, cousin, best friend…" autoComplete="off" />}</Field>
      <fieldset className="date"><legend className="label">Birthday</legend>
        <Field label="Day" error={wrong.birthDay}>{(p) => <select {...p} value={f.birthDay} onChange={on('birthDay')}><option value="">Day</option>{Array.from({ length: daysIn(Number(f.birthMonth) || 1) }, (_, i) => <option key={i}>{i + 1}</option>)}</select>}</Field>
        <Field label="Month" error={wrong.birthMonth}>{(p) => <select {...p} value={f.birthMonth} onChange={on('birthMonth')}><option value="">Month</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>}</Field>
        <Field label="Year" optional error={wrong.birthYear}>{(p) => <input {...p} inputMode="numeric" maxLength={4} value={f.birthYear} onChange={on('birthYear')} autoComplete="off" />}</Field>
      </fieldset>
      <Field label="Email" optional error={wrong.email} hint="Only used if you ask Wick to post them a card. The AI never sees it.">{(p) => <input {...p} type="email" value={f.email} onChange={on('email')} autoComplete="off" />}</Field>
      {!person && <Field label="Something to remember" optional error={wrong.note}>{(p) => <input {...p} className="hand" value={f.note} onChange={on('note')} maxLength={300} placeholder="Likes blueberry cake" autoComplete="off" />}</Field>}
      <div className="row"><Btn type="submit" busy={busy}>{person ? 'Save these details' : 'Add to the book'}</Btn>{onCancel && <Btn kind="quiet" onClick={onCancel}>Never mind</Btn>}</div>
    </form>
  );
}
