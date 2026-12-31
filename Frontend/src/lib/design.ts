import type { Design, Person } from './types.ts';
import { firstName, lower } from './words.ts';

/** The backend checks every choice again. These lists only decide what is on the table, and in what order. */
export const CHOICES = {
  palette: [['dusk', 'Dusk'], ['firelight', 'Firelight'], ['garden', 'Garden'], ['berry', 'Berry'], ['lemon', 'Lemon'], ['seaside', 'Seaside']],
  lettering: [['storybook', 'Storybook'], ['handwritten', 'Handwritten'], ['brush', 'Brush'], ['poster', 'Poster']],
  centrepiece: [['cake', 'Cake'], ['cupcake', 'Cupcake'], ['none', 'No cake']],
  flavour: [['blueberry', 'Blueberry'], ['strawberry', 'Strawberry'], ['chocolate', 'Chocolate'], ['lemon', 'Lemon']],
  flowers: [['none', 'No flowers'], ['daisies', 'Daisies'], ['poppies', 'Poppies'], ['tulips', 'Tulips'], ['marigolds', 'Marigolds'], ['lavender', 'Lavender'], ['mixed', 'A mix']],
} as const satisfies { [K in keyof Design]?: readonly (readonly [Design[K], string])[] };
export const MAX_CANDLES = { cake: 20, cupcake: 5, none: 5 } as const;
export const LIMITS = { headline: 40, toName: 40, message: 200, fromName: 40 } as const;

export const plain: Design = { palette: 'dusk', lettering: 'storybook', centrepiece: 'cake', flavour: 'blueberry', candles: 3, flowers: 'none', wick: true, bunting: true, headline: 'Happy birthday', toName: '', message: '', fromName: '' };

const HINTS: [RegExp, Partial<Design>][] = [
  [/blueberr/i, { flavour: 'blueberry' }], [/strawberr/i, { flavour: 'strawberry' }], [/chocolate|cherr/i, { flavour: 'chocolate' }], [/lemon/i, { flavour: 'lemon', palette: 'lemon' }],
  [/cupcake/i, { centrepiece: 'cupcake' }], [/marigold|orange/i, { flowers: 'marigolds' }], [/dais/i, { flowers: 'daisies' }], [/popp(y|ies)/i, { flowers: 'poppies' }], [/tulip/i, { flowers: 'tulips' }], [/lavender|purple/i, { flowers: 'lavender', palette: 'dusk' }],
  [/\bsea\b|beach|ocean|sail/i, { palette: 'seaside' }], [/garden/i, { palette: 'garden' }], [/pink/i, { palette: 'berry' }],
];
/** A first sketch that uses what was noted. Notes that say what to avoid are left alone. */
export function startFrom(p: Person): { design: Design; because?: string } {
  const design: Design = { ...plain, toName: [...firstName(p.name)].slice(0, LIMITS.toName).join('') };
  let because: string | undefined;
  for (const n of p.notes) {
    if (/allerg|hate|dislike|do(es)? not|don.?t|never|no /i.test(n.text)) continue;
    for (const [re, change] of HINTS) if (re.test(n.text)) { Object.assign(design, change); because ??= lower(n.text.replace(/[.\s]+$/, '')); }
  }
  return { design, because };
}
/** A drawing for a choice Wick offers in chat, when there is one. */
export function artFor(o?: { field: string; value: string | number | boolean }): string | null {
  if (!o) return null;
  if (o.field === 'candles') return Number(o.value) > 0 ? 'supply/candle' : null;
  if (o.field === 'wick' || o.field === 'bunting') return o.value ? `supply/${o.field}` : null;
  const known = (CHOICES as Record<string, readonly (readonly [string, string])[]>)[o.field];
  return known?.some(([v]) => v === o.value) ? `supply/${o.field}-${o.value}` : null;
}
export const nameOf = (d: Design) => [d.headline, d.toName].filter(Boolean).join(', ') || 'A card with no words';
