import { z } from 'zod';
import { SettingsError } from './mailer.ts';
import type { ChatReply, ChatRequest, KeepsakeBox, NoReply, Sprite } from './sprite.ts';

/** The function may run for 60 seconds, and Wick gives up after 45. */
const CHAT_WAIT = 50_000, BOX_WAIT = 40_000;

const choice = z.object({ label: z.string(), say: z.string(), option: z.object({ field: z.string(), value: z.union([z.string(), z.number(), z.boolean()]) }).optional() });
const reply = z.union([z.object({ unavailable: z.enum(['busy', 'resting']) }), z.object({ text: z.string().min(1).max(4000), choices: z.array(choice).max(20).optional() })]);
const kept = z.object({ name: z.string(), alreadyKept: z.boolean() });
const listed = z.object({ name: z.string() });
const contents = z.object({ lists: z.array(z.string()), cards: z.array(z.object({ person: z.string(), files: z.array(z.string()) })) });

/** The private Sprite where Wick lives. Every method needs a fresh agent token for the visitor. */
export class RealSprite implements Sprite, KeepsakeBox {
  readonly practice = false;
  private url: string;
  private token: string;
  constructor(url: string, token: string) { this.url = url; this.token = token; }

  chat({ agentToken, messages }: ChatRequest): Promise<ChatReply | NoReply> { return this.ask('POST', '/chat', agentToken, reply, CHAT_WAIT, { messages }); }
  /** The keepsake box. None of these use the AI model. */
  keepCard(agentToken: string, cardId: string) { return this.ask('POST', '/keepsakes/cards', agentToken, kept, BOX_WAIT, { cardId }); }
  keepList(agentToken: string, name: string, text: string) { return this.ask('POST', '/keepsakes/lists', agentToken, listed, BOX_WAIT, { name, text }); }
  keepsakes(agentToken: string) { return this.ask('GET', '/keepsakes', agentToken, contents, BOX_WAIT); }

  private async ask<T extends z.ZodType>(method: string, path: string, agentToken: string, shape: T, wait: number, body?: unknown): Promise<z.output<T>> {
    const res = await fetch(this.url + path, {
      method,
      headers: {
        authorization: `Bearer ${this.token}`, // for Fly, which removes it at the door
        'x-maw-agent-token': agentToken, // for Wick
        accept: 'application/json', // so a refused token is a 401, not a sign-in page
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(wait),
    });
    if (!res.ok) { await res.body?.cancel(); throw Object.assign(new Error('The Sprite refused.'), { code: `SPRITE_${res.status}` }); }
    return shape.parse(await res.json());
  }
}

/** Undefined when no Sprite is set up. */
export function spriteFromEnv(env: Record<string, string | undefined>): RealSprite | undefined {
  const url = env.SPRITE_URL?.trim(), token = env.SPRITE_TOKEN?.trim();
  if (!url && !token) return undefined;
  if (!url || !token) throw new SettingsError('SPRITE_URL and SPRITE_TOKEN are needed together.');
  let at: URL;
  try { at = new URL(url); } catch { throw new SettingsError('SPRITE_URL is not a web address.'); }
  if (at.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(at.hostname)) throw new SettingsError('SPRITE_URL must start with https.');
  return new RealSprite(at.origin, token);
}
