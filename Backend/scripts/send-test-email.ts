/**
 * Sends exactly one real email with a sample card. For the owner to run by hand:
 * it asks for the address, asks for a clear yes, and keeps neither.
 */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { z } from 'zod';
import { gmailFromEnv, NotSent, SettingsError } from '../src/mailer.ts';
import { toPng } from '../src/postcard/png.ts';
import { renderCard } from '../src/postcard/render.ts';

const stop = (why: string): never => { console.log(why); process.exit(1); };
if (!process.stdin.isTTY) stop('Please run this yourself in a terminal window. Nothing was sent.');
const env = join(import.meta.dirname, '../.env');
if (existsSync(env)) process.loadEnvFile(env);
let mailer;
try { mailer = gmailFromEnv(process.env); } catch (e) { stop(`${e instanceof SettingsError ? e.message : 'The Gmail settings could not be read.'} They belong in Backend/.env. Nothing was sent.`); }

const ask = createInterface({ input: process.stdin, output: process.stdout });
const to = (await ask.question('Which address should get the one test email? ')).trim();
if (!z.email().max(254).safeParse(to).success) stop('That does not look like one email address. Nothing was sent.');
const yes = (await ask.question(`Send one real email to ${to}? Type SEND to go ahead: `)).trim();
ask.close();
if (yes !== 'SEND') stop('Nothing was sent.');

const card = renderCard({ palette: 'dusk', lettering: 'storybook', centrepiece: 'cake', flavour: 'blueberry', candles: 5, bunting: true, toName: 'you', message: 'This is a practice card from the birthday post office. The cake is drawn, sadly.', fromName: 'Wick' });
console.log('Posting it now. This can take up to 40 seconds.');
try {
  await mailer!.send({
    key: `practice:${randomUUID()}`, to, subject: 'A practice card from Make a Wish',
    text: 'Hello!\n\nThis is a test from the birthday post office. If you can see a card with a blueberry cake, the post is working.\n\nWick',
    card: { png: toPng(card.svg), alt: 'A hand-drawn birthday card with a blueberry cake, five candles and Wick the candle.' },
  });
  console.log('Gmail accepted it. Please check the inbox, and the spam folder. The card should show in the message and be attached as a file.');
} catch (e) {
  if (e instanceof NotSent) stop(e.message);
  stop('We could not confirm it. It may still have been sent, so check the inbox before trying again.');
}
