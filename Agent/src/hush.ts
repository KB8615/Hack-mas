/**
 * Notes such as "do not mention the hedge". The model is told to stay silent, but likes to joke about it,
 * so its cards and letters are also trimmed here.
 */
const RULE = /\b(?:do not|don['’]t|never|avoid|no)\s+(?:ever\s+)?(?:mention(?:ing)?|talk(?:ing)? about|bring(?:ing)? up|speak(?:ing)? of|joke about|joking about)\s+([^.;,!?\n]+)/giu;
const SMALL = new Set(['the', 'her', 'his', 'and', 'old', 'new', 'any', 'all', 'for', 'our', 'you', 'was', 'has', 'had', 'she', 'him', 'its', 'who', 'how', 'why', 'not', 'too', 'yet', 'day', 'about', 'their', 'that', 'this', 'with', 'from', 'have', 'been', 'again', 'ever', 'card', 'letter', 'birthday', 'anything', 'anyone', 'please', 'when', 'what', 'they', 'them', 'your', 'into', 'over', 'near', 'around']);

/** The words to keep quiet about, taken from somebody's notes. */
export function hushWords(notes: string[]): string[] {
  return [...new Set(notes.flatMap((n) => [...n.matchAll(RULE)]).flatMap((m) => m[1].toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) ?? []).filter((w) => !SMALL.has(w)))];
}

const says = (text: string, words: string[]) => {
  const all: string[] = text.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];
  return words.some((w) => all.some((x) => x === w || x === `${w}s` || `${x}s` === w));
};

/** Takes out the parts of a text that name a hushed thing. Lines and everything else stay as they were. */
export function hush(text: string, words: string[]): string {
  if (!words.length || !says(text, words)) return text;
  return text.split('\n').map((line) => {
    if (!says(line, words)) return line;
    return line.split(/(?<=[.!?…])\s+/u).flatMap((sentence) => {
      if (!says(sentence, words)) return [sentence];
      const kept = sentence.split(/(?<=[,;:])\s+|\s+[-–—]\s+/u).filter((part) => !says(part, words)).join(' ').replace(/[\s,;:]+$/u, '');
      if (kept.split(/\s+/u).length < 3) return [];
      return [`${kept[0].toUpperCase()}${kept.slice(1)}${/[.!?…]$/u.test(kept) ? '' : '.'}`];
    }).join(' ');
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
