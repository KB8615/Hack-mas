import { z } from 'zod';
import { graphemeCount } from './text.ts';

export const PALETTES = ['dusk', 'firelight', 'garden', 'berry', 'lemon', 'seaside'] as const;
export const LETTERINGS = ['storybook', 'handwritten', 'brush', 'poster'] as const;
export const CENTREPIECES = ['cake', 'cupcake', 'none'] as const;
export const FLAVOURS = ['blueberry', 'strawberry', 'chocolate', 'lemon'] as const;
export const FLOWERS = ['none', 'daisies', 'poppies', 'tulips', 'marigolds', 'lavender', 'mixed'] as const;
export const MAX_CANDLES = { cake: 20, cupcake: 5, none: 5 } as const;
export const LIMITS = { headline: 40, toName: 40, message: 200, fromName: 40 } as const;

/** Control characters, and the invisible marks that can reorder or hide text. */
const HIDDEN = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u2028\u2029\u202A-\u202E\u2066-\u2069\uFFF9-\uFFFB]/g;
/** More than three stacked marks is decoration gone wrong, not a language. */
const STACKED = /(\p{M}{3})\p{M}+/gu;

/** `lines` keeps line breaks. "paragraphs" also keeps one blank line between paragraphs. */
export function cleanText(s: string, lines: boolean | 'paragraphs' = false): string {
  let t = s.normalize('NFC').replace(/\r\n?/g, '\n').replace(HIDDEN, ' ').replace(STACKED, '$1');
  t = lines ? t.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, lines === 'paragraphs' ? '\n\n' : '\n') : t.replace(/\s+/g, ' ');
  return t.trim();
}

const text = (max: number, lines = false) =>
  z.string().max(max * 12).transform((s) => cleanText(s, lines)).refine((s) => graphemeCount(s) <= max, { error: `Please keep this to ${max} characters.` });

export const designSchema = z
  .strictObject({
    palette: z.enum(PALETTES).default('dusk'),
    lettering: z.enum(LETTERINGS).default('storybook'),
    centrepiece: z.enum(CENTREPIECES).default('cake'),
    flavour: z.enum(FLAVOURS).default('blueberry'),
    candles: z.int().min(0).max(MAX_CANDLES.cake).default(3),
    flowers: z.enum(FLOWERS).default('none'),
    wick: z.boolean().default(true),
    bunting: z.boolean().default(false),
    headline: text(LIMITS.headline).default('Happy birthday'),
    toName: text(LIMITS.toName).default(''),
    message: text(LIMITS.message, true).refine((s) => s.split('\n').length <= 6, { error: 'Please use at most 6 lines.' }).default(''),
    fromName: text(LIMITS.fromName).default(''),
  })
  .superRefine((d, ctx) => {
    const max = MAX_CANDLES[d.centrepiece];
    if (d.candles > max) ctx.addIssue({ code: 'custom', path: ['candles'], message: `There is room for ${max} candles here.` });
  });

export type Design = z.infer<typeof designSchema>;
export type DesignInput = z.input<typeof designSchema>;

/** For building the card table and for telling the agent what it may choose. */
export const optionsGuide = {
  palette: {
    dusk: 'Lavender sky warming to firelight', firelight: 'Peach and ember', garden: 'Soft greens and cream',
    berry: 'Pinks and wine red', lemon: 'Butter yellow and coral', seaside: 'Pale teal and sand',
  },
  lettering: {
    storybook: 'Warm italic serif', handwritten: 'Quick, natural handwriting',
    brush: 'Rounded brush letters', poster: 'Chunky cut-paper capitals and lowercase',
  },
  centrepiece: { cake: 'Two-tier cake on a stand', cupcake: 'One big cupcake', none: 'No cake: a parcel, flowers or candles instead' },
  flavour: { blueberry: 'Blueberries', strawberry: 'Strawberries', chocolate: 'Chocolate icing and cherries', lemon: 'Lemon slices' },
  flowers: { none: 'No flowers', daisies: 'Daisies', poppies: 'Poppies', tulips: 'Tulips', marigolds: 'Marigolds', lavender: 'Lavender', mixed: 'A bit of everything' },
  extras: { wick: 'Wick the candle, holding the post', bunting: 'A string of flags along the top' },
  maxCandles: MAX_CANDLES,
  textLimits: LIMITS,
} as const;
