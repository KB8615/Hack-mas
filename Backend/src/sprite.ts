/** The one doorway to the Sprite, which does the talking and looks after the keepsake box. The real one is in real-sprite.ts. */
import { sha256 } from './http.ts';

export interface Choice { label: string; /** Sent back as the person's next message when tapped. */ say: string; /** Lets the site show a drawing for this option. */ option?: { field: string; value: string | number | boolean } }
export interface ChatRequest {
  /** Lets the agent reach this one visitor's data, for a few minutes. */
  agentToken: string;
  messages: { author: 'person' | 'wick'; text: string }[];
}
export interface ChatReply { text: string; choices?: Choice[] }
/**
 * The AI model's free allowance is used up, so there is no answer.
 * "busy": this minute's. "resting": today's, until midnight Pacific.
 * Return this only if the agent changed nothing for this message, because the person is invited to ask again.
 */
export interface NoReply { unavailable: 'busy' | 'resting' }
/** Any other trouble is thrown, and the site says Wick has stepped out. */
export interface Sprite { chat(r: ChatRequest): Promise<ChatReply | NoReply> }

export interface Keepsakes { lists: string[]; cards: { person: string; files: string[] }[] }
/** Wick's keepsake box, in Box. Each call needs a fresh agent token, which says whose shelf it is. Any trouble is thrown. */
export interface KeepsakeBox {
  /** True for the stand-in, so the site never claims a real copy in Box. */
  readonly practice: boolean;
  keepsakes(agentToken: string): Promise<Keepsakes>;
  keepList(agentToken: string, name: string, text: string): Promise<{ name: string }>;
  keepCard(agentToken: string, cardId: string): Promise<{ name: string; alreadyKept: boolean }>;
}

export type AgentFetch = (path: string, token: string) => Promise<any>;

/** Stands in for the Sprite during development. */
export class FakeSprite implements Sprite, KeepsakeBox {
  readonly practice = true;
  private shelves = new Map<string, Keepsakes>();
  private ask: AgentFetch;
  constructor(ask: AgentFetch) { this.ask = ask; }
  async chat({ agentToken, messages }: ChatRequest): Promise<ChatReply> {
    const said = messages.at(-1)?.text.toLowerCase() ?? '';
    if (/card|postcard/.test(said)) {
      return { text: '(Practice Wick) Lovely. Cake, cupcake or neither?', choices: ['cake', 'cupcake', 'none'].map((v) => ({ label: v === 'none' ? 'Neither' : v[0].toUpperCase() + v.slice(1), say: v === 'none' ? 'Neither, please' : `A ${v}, please`, option: { field: 'centrepiece', value: v } })) };
    }
    const { month } = await this.ask('/api/agent/upcoming', agentToken);
    if (!month.length) return { text: '(Practice Wick) Nobody else has a birthday this month. I shall polish the stamps.' };
    return { text: `(Practice Wick) Coming up: ${month.slice(0, 5).map((p: any) => `${p.name} ${p.when}`).join(', ')}.` };
  }

  /** A pretend box, forgotten when the program stops. */
  private shelf(agentToken: string): Keepsakes {
    const visitor = agentToken.split('~')[0];
    if (!this.shelves.has(visitor)) this.shelves.set(visitor, { lists: [], cards: [] });
    return this.shelves.get(visitor)!;
  }
  async keepsakes(agentToken: string) { return structuredClone(this.shelf(agentToken)); }
  async keepList(agentToken: string, name: string, _text: string) {
    const full = /\.(txt|csv|md)$/i.test(name) ? name : `${name}.txt`, { lists } = this.shelf(agentToken);
    if (!lists.includes(full)) lists.unshift(full);
    return { name: full };
  }
  async keepCard(agentToken: string, cardId: string) {
    const { personId, design } = await this.ask(`/api/agent/cards/${cardId}`, agentToken);
    const person: string = personId ? (await this.ask(`/api/agent/people/${personId}`, agentToken)).name : 'Someone special';
    const name = `Card for ${person} ${sha256(JSON.stringify(design)).slice(0, 8)}.png`, { cards } = this.shelf(agentToken);
    let folder = cards.find((c) => c.person === person);
    if (!folder) cards.push(folder = { person, files: [] });
    const alreadyKept = folder.files.includes(name);
    if (!alreadyKept) folder.files.unshift(name);
    return { name, alreadyKept };
  }
}

/** Used when no Sprite is set up, so a hosted site can never pretend. */
export class NoSprite implements Sprite {
  async chat(): Promise<ChatReply> { throw new Error('No Sprite is set up.'); }
}
