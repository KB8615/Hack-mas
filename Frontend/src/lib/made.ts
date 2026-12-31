import type { Card, ChatMessage, Letter } from './types.ts';

/**
 * Cards and letters Wick made or changed while writing reply `i`. The backend stamps the question first,
 * then the work, then the answer, so anything stamped in between is his doing.
 */
export function madeDuring(messages: Pick<ChatMessage, 'author' | 'at'>[], i: number, cards: Card[] = [], letters: Letter[] = []) {
  const from = messages[i - 1], to = messages[i];
  if (to?.author !== 'wick' || from?.author !== 'person') return { cards: [], letters: [] };
  const during = (at: string) => { const t = Date.parse(at); return t >= Date.parse(from.at) && t <= Date.parse(to.at); };
  return { cards: cards.filter((c) => during(c.updatedAt)), letters: letters.filter((l) => l.draftedBy === 'agent' && during(l.updatedAt)) };
}
