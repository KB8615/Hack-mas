/**
 * Lettering. Text is shaped with HarfBuzz and drawn as outlines, so a card looks
 * the same on screen, in print and as a PNG, on machines without our fonts.
 * It also means no visitor-typed text is ever written into the drawing as markup.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import bidiFactoryModule from 'bidi-js';
import * as hb from 'harfbuzzjs';

// The package's types describe a default export that its ES module build does not nest.
const bidi = (bidiFactoryModule as unknown as () => Bidi)();

interface Bidi { getEmbeddingLevels(text: string, direction?: 'ltr' | 'rtl'): { levels: Uint8Array } }

const FONT_FILES = {
  fraunces: 'Fraunces_700Bold_Italic.ttf',
  caveat: 'Caveat_700Bold.ttf',
  caveatNote: 'Caveat_600SemiBold.ttf',
  brush: 'CaveatBrush_400Regular.ttf',
  londrina: 'LondrinaSolid_400Regular.ttf',
  patrick: 'PatrickHand_400Regular.ttf',
  shantell: 'ShantellSans_500Medium.ttf',
  kalam: 'Kalam_400Regular.ttf',
  kalamBold: 'Kalam_700Bold.ttf',
  bengali: 'BalooDa2_600SemiBold.ttf',
  gurmukhi: 'BalooPaaji2_600SemiBold.ttf',
  gujarati: 'BalooBhai2_600SemiBold.ttf',
  tamil: 'BalooThambi2_600SemiBold.ttf',
  telugu: 'BalooTammudu2_600SemiBold.ttf',
  kannada: 'BalooTamma2_600SemiBold.ttf',
  malayalam: 'BalooChettan2_600SemiBold.ttf',
  odia: 'BalooBhaina2_600SemiBold.ttf',
  arabic: 'BalooBhaijaan2_600SemiBold.ttf',
  hebrew: 'NotoSansHebrew_600SemiBold.ttf',
  thai: 'Mali_600SemiBold.ttf',
  japanese: 'Yomogi_400Regular.ttf',
  chinese: 'ZCOOLKuaiLe_400Regular.ttf',
  korean: 'Gaegu_700Bold.ttf',
  emoji: 'NotoEmoji_500Medium.ttf',
  sans: 'NotoSans_500Medium.ttf',
} as const;
export type FontKey = keyof typeof FONT_FILES;

/** Tried in order after the chosen style when a character is missing. */
const FALLBACKS: FontKey[] = [
  'kalam', 'bengali', 'gurmukhi', 'gujarati', 'tamil', 'telugu', 'kannada', 'malayalam', 'odia',
  'arabic', 'hebrew', 'thai', 'sans', 'japanese', 'chinese', 'korean', 'emoji',
];

let fontDir: string | undefined;
function findFontDir(): string {
  if (fontDir) return fontDir;
  const guesses = [
    process.env.MAW_FONT_DIR,
    join(dirname(fileURLToPath(import.meta.url)), '../../assets/fonts'),
    join(process.cwd(), 'assets/fonts'),
    join(process.cwd(), 'Backend/assets/fonts'),
    join(process.cwd(), '../Backend/assets/fonts'),
  ];
  for (const g of guesses) if (g && existsSync(join(g, FONT_FILES.caveat))) return (fontDir = g);
  throw new Error('Card fonts not found. Set MAW_FONT_DIR to Backend/assets/fonts.');
}

interface Face { font: hb.Font; upem: number; has: Set<number>; glyphs: Map<number, Seg[]> }
interface Seg { t: string; v: number[] }
const faces = new Map<FontKey, Face>();
function face(key: FontKey): Face {
  let f = faces.get(key);
  if (!f) {
    const hbFace = new hb.Face(new hb.Blob(readFileSync(join(findFontDir(), FONT_FILES[key]))));
    f = { font: new hb.Font(hbFace), upem: hbFace.upem, has: new Set(hbFace.collectUnicodes()), glyphs: new Map() };
    faces.set(key, f);
  }
  return f;
}

function glyph(f: Face, id: number): Seg[] {
  let g = f.glyphs.get(id);
  if (!g) {
    g = [];
    for (const m of f.font.glyphToPath(id).matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
      g.push({ t: m[1], v: (m[2].match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number) });
    }
    f.glyphs.set(id, g);
  }
  return g;
}

const IGNORABLE = /[\u00AD\u034F\u061C\u200B-\u200F\u2060-\u2064\uFE00-\uFE0F\uFEFF]|[\u{E0100}-\u{E01EF}]/u;
const NEUTRAL = /^[\p{Script=Common}\p{Script=Inherited}]+$/u;
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;
const NO_SPACE_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const NO_LINE_START = /^[\p{Pe}\p{Pf}\p{Po}ー々…]/u;
const SCRIPTS = ['Latin', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Tamil', 'Telugu', 'Kannada',
  'Malayalam', 'Oriya', 'Arabic', 'Hebrew', 'Thai', 'Hiragana', 'Katakana', 'Han', 'Hangul', 'Cyrillic', 'Greek']
  .map((s) => [s, new RegExp(`\\p{Script=${s}}`, 'u')] as const);
/** Letters in these scripts join up, so they must never be nudged one by one. */
const JOINED = /[\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}]/u;

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
const words = new Intl.Segmenter('en', { granularity: 'word' });

export function graphemeCount(s: string): number {
  let n = 0;
  for (const _ of graphemes.segment(s)) n++;
  return n;
}

const visible = (g: string) => [...g].filter((c) => !IGNORABLE.test(c)).map((c) => c.codePointAt(0)!);
const covers = (key: FontKey, g: string) => { const h = face(key).has; return visible(g).every((c) => h.has(c)); };

interface Item { start: number; end: number; font: FontKey; script: string }

function itemise(text: string, chain: FontKey[], missing: Set<string>): Item[] {
  const items: Item[] = [];
  for (const { segment, index } of graphemes.segment(text)) {
    const prev = items.at(-1);
    const end = index + segment.length;
    const neutral = NEUTRAL.test(segment);
    if (prev && neutral && !EMOJI.test(segment) && prev.font !== 'emoji' && covers(prev.font, segment)) { prev.end = end; continue; }
    const isEmoji = EMOJI.test(segment) && !/^[\p{Script=Han}]/u.test(segment);
    const order = isEmoji ? (['emoji', ...chain] as FontKey[]) : chain;
    let font = order.find((k) => covers(k, segment));
    if (!font) {
      if (visible(segment).length) missing.add(segment);
      font = prev?.font ?? chain[0];
    }
    const script = neutral ? (isEmoji ? 'Emoji' : 'Common') : (SCRIPTS.find(([, re]) => re.test(segment))?.[0] ?? 'Other');
    if (prev && prev.font === font && (prev.script === script || script === 'Common')) prev.end = end;
    else if (prev && prev.font === font && prev.script === 'Common') { prev.end = end; prev.script = script; }
    else items.push({ start: index, end, font, script });
  }
  return items;
}

interface Shaped { glyphs: { f: Face; id: number; x: number; y: number; cluster: number; adv: number; ch: string }[]; width: number }

/** Shape one line and put its pieces in visual order. Units are ems. */
function shapeLine(text: string, chain: FontKey[], missing: Set<string>, rtl: boolean): Shaped {
  const out: Shaped = { glyphs: [], width: 0 };
  if (!text) return out;
  const { levels } = bidi.getEmbeddingLevels(text, rtl ? 'rtl' : 'ltr');
  const runs: (Item & { level: number })[] = [];
  for (const it of itemise(text, chain, missing)) {
    let s = it.start;
    for (let i = it.start + 1; i <= it.end; i++) {
      if (i === it.end || levels[i] !== levels[s]) { runs.push({ ...it, start: s, end: i, level: levels[s] }); s = i; }
    }
  }
  const top = Math.max(...runs.map((r) => r.level));
  for (let lvl = top; lvl > 0; lvl--) {
    for (let i = 0; i < runs.length; i++) {
      if (runs[i].level < lvl) continue;
      let j = i;
      while (j + 1 < runs.length && runs[j + 1].level >= lvl) j++;
      runs.splice(i, j - i + 1, ...runs.slice(i, j + 1).reverse());
      i = j;
    }
  }
  for (const r of runs) {
    const f = face(r.font);
    const buf = new hb.Buffer();
    buf.addText(text, r.start, r.end - r.start);
    buf.guessSegmentProperties();
    buf.setDirection(r.level % 2 ? hb.Direction.RTL : hb.Direction.LTR);
    buf.setFlags(hb.BufferFlag.REMOVE_DEFAULT_IGNORABLES);
    hb.shape(f.font, buf);
    const pos = buf.getGlyphPositions();
    buf.getGlyphInfos().forEach((g, i) => {
      const p = pos[i];
      // Glyph 0 is the "missing" box. Skip it; the caller is told through `missing`.
      if (g.codepoint !== 0) {
        out.glyphs.push({ f, id: g.codepoint, x: out.width + p.xOffset / f.upem, y: p.yOffset / f.upem, cluster: g.cluster, adv: p.xAdvance / f.upem, ch: text.slice(g.cluster, g.cluster + 2) });
        out.width += p.xAdvance / f.upem;
      }
    });
  }
  return out;
}

export interface TextStyle {
  font: FontKey;
  /** Tried before the shared fallbacks, for example a bolder Hindi in headlines. */
  also?: FontKey[];
  /** Line height as a multiple of size. Scripts with tall marks get a little more. */
  leading: number;
  tracking?: number;
}
export interface Box { x: number; y: number; w: number; h: number }
export interface FitOptions {
  max: number;
  min: number;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'middle' | 'bottom';
  maxLines?: number;
  /** Per-letter wobble, 0 to 1. */
  bounce?: number;
  rand?: () => number;
}
export interface Line { x: number; baseline: number; width: number }
export interface TextBlock {
  /** SVG path data. Digits, spaces and path letters only. */
  d: string;
  size: number;
  leading: number;
  lines: Line[];
  bounds: { x0: number; y0: number; x1: number; y1: number };
  missing: string[];
  trimmed: boolean;
  /** How much more room the closest two lines need so that no tail touches a letter below. Zero when clear. */
  crowding: number;
}

function breakable(text: string): string[] {
  const parts: string[] = [];
  let cur = '';
  for (const { segment } of words.segment(text)) {
    const afterSpace = /\s$/.test(cur);
    const loose = NO_SPACE_SCRIPT.test(segment) || NO_SPACE_SCRIPT.test(cur.slice(-1));
    if (cur && !/^\s/.test(segment) && (afterSpace || (loose && !NO_LINE_START.test(segment)))) { parts.push(cur); cur = ''; }
    cur += segment;
  }
  if (cur) parts.push(cur);
  return parts;
}

/** Marks above and below the letters need more air between lines. */
export const TALL = /[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Oriya}\p{Script=Arabic}\p{Script=Thai}]/u;

export function fitText(raw: string, box: Box, given: TextStyle, o: FitOptions): TextBlock {
  const style = TALL.test(raw) ? { ...given, leading: Math.max(1.24, given.leading) } : given;
  const first = [style.font, ...(style.also ?? [])];
  const chain = [...first, ...FALLBACKS.filter((f) => !first.includes(f))];
  const missing = new Set<string>();
  const tracking = style.tracking ?? 0;
  const widths = new Map<string, number>();
  const width = (s: string) => {
    const t = s.trimEnd();
    let w = widths.get(t);
    if (w === undefined) {
      const sh = shapeLine(t, chain, missing, false);
      widths.set(t, (w = sh.width + tracking * sh.glyphs.length));
    }
    return w;
  };
  const paras = raw.split('\n').map((p) => ({ text: p, parts: breakable(p) }));

  /** Greedy wrap at `limit` ems. Returns null when a word had to be cut and cutting is not allowed. */
  const wrap = (limit: number, cut: boolean): string[] | null => {
    const lines: string[] = [];
    for (const p of paras) {
      let cur = '';
      for (const part of p.parts) {
        if (width(cur + part) <= limit) { cur += part; continue; }
        if (cur) { lines.push(cur); cur = ''; }
        if (width(part) <= limit) { cur = part; continue; }
        if (!cut) return null;
        for (const { segment } of graphemes.segment(part)) {
          if (cur && width(cur + segment) > limit) { lines.push(cur); cur = ''; }
          cur += segment;
        }
      }
      lines.push(cur);
    }
    return lines;
  };

  const maxLines = o.maxLines ?? 99;
  let size = o.max;
  let lines: string[] | null = null;
  let trimmed = false;
  const fits = (l: string[] | null, s: number) => !!l && l.length <= maxLines && l.length * s * style.leading <= box.h;
  const step = Math.max(1, (o.max - o.min) / 28);
  for (const cut of [false, true]) {
    for (size = o.max; size >= o.min - 0.01; size -= step) {
      lines = wrap(box.w / size, cut);
      if (fits(lines, size)) break;
      lines = null;
    }
    if (lines) break;
  }
  if (!lines) {
    size = o.min;
    const room = Math.max(1, Math.min(maxLines, Math.floor(box.h / (size * style.leading))));
    lines = wrap(box.w / size, true)!.slice(0, room);
    let last = [...graphemes.segment(lines[room - 1] ?? '')].map((g) => g.segment);
    while (last.length && width(last.join('').trimEnd() + '…') > box.w / size) last = last.slice(0, -1);
    lines[room - 1] = last.join('').trimEnd() + '…';
    trimmed = true;
  } else if (lines.length > 1) {
    // Balance: the narrowest width that keeps the same number of lines avoids a lonely last word.
    let lo = (box.w / size) * 0.5, hi = box.w / size;
    for (let i = 0; i < 9; i++) {
      const mid = (lo + hi) / 2;
      const t = wrap(mid, false);
      if (t && t.length <= lines.length) hi = mid; else lo = mid;
    }
    lines = wrap(hi, false) ?? lines;
  }

  const step2 = size * style.leading;
  const total = lines.length * step2;
  const y0 = o.valign === 'bottom' ? box.y + box.h - total : o.valign === 'middle' ? box.y + (box.h - total) / 2 : box.y;
  const rand = o.rand ?? (() => 0.5);
  const out: string[] = [];
  const res: TextBlock = { d: '', size, leading: style.leading, lines: [], bounds: { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, missing: [], trimmed, crowding: 0 };
  // Lowest and highest ink in every narrow column of each line.
  const COL = 6, floors: Map<number, number>[] = [], roofs: Map<number, number>[] = [];
  const n = (v: number) => String(Math.round(v * 10) / 10);

  lines.forEach((line, li) => {
    const text = line.trimEnd();
    // Each line follows its own first strong letter: Arabic and Hebrew read from the right.
    const rtl = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(text);
    const sh = shapeLine(text, chain, missing, rtl);
    const w = (sh.width + tracking * sh.glyphs.length) * size;
    const align = o.align ?? (rtl ? 'right' : 'left');
    const x = align === 'center' ? box.x + (box.w - w) / 2 : align === 'right' ? box.x + box.w - w : box.x;
    const baseline = y0 + li * step2 + step2 * 0.5 + size * 0.3;
    res.lines.push({ x, baseline, width: w });
    const bounce = JOINED.test(text) ? 0 : (o.bounce ?? 0);
    const floor = new Map<number, number>(), roof = new Map<number, number>();
    floors.push(floor); roofs.push(roof);
    let cluster = -1, dy = 0, rot = 0;
    sh.glyphs.forEach((g, i) => {
      if (g.cluster !== cluster) {
        cluster = g.cluster;
        dy = (rand() - 0.5) * size * 0.075 * bounce;
        rot = (rand() - 0.5) * 0.085 * bounce;
      }
      const s = size / g.f.upem;
      const ox = x + (g.x + tracking * i) * size, oy = baseline - g.y * size + dy;
      const cx = (g.adv * size) / 2, cos = Math.cos(rot), sin = Math.sin(rot);
      let lx = NaN, ly = NaN;
      for (const seg of glyph(g.f, g.id)) {
        let str = seg.t;
        if (seg.t === 'M') lx = NaN;
        for (let k = 0; k < seg.v.length; k += 2) {
          const px = seg.v[k] * s - cx, py = -seg.v[k + 1] * s;
          const X = ox + cx + px * cos - py * sin, Y = oy + px * sin + py * cos;
          if (X < res.bounds.x0) res.bounds.x0 = X;
          if (X > res.bounds.x1) res.bounds.x1 = X;
          if (Y < res.bounds.y0) res.bounds.y0 = Y;
          if (Y > res.bounds.y1) res.bounds.y1 = Y;
          const steps = Number.isNaN(lx) ? 0 : Math.ceil(Math.abs(X - lx) / COL);
          for (let j = 0; j <= steps; j++) {
            const t = steps ? j / steps : 1, col = Math.round((t === 1 ? X : lx + (X - lx) * t) / COL), at = t === 1 ? Y : ly + (Y - ly) * t;
            floor.set(col, Math.max(floor.get(col) ?? -Infinity, at));
            roof.set(col, Math.min(roof.get(col) ?? Infinity, at));
          }
          lx = X; ly = Y;
          str += (k ? ' ' : '') + n(X) + ' ' + n(Y);
        }
        out.push(str);
      }
    });
  });
  const gap = 6 + size * 0.06;
  for (let i = 1; i < roofs.length; i++) for (const [col, high] of roofs[i]) for (const c of [col - 2, col - 1, col, col + 1, col + 2]) {
    const low = floors[i - 1].get(c);
    if (low !== undefined) res.crowding = Math.max(res.crowding, low + gap - high);
  }
  res.d = out.join('');
  res.missing = [...missing];
  return res;
}
