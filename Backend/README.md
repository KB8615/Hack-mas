# Make a Wish: backend

The birthday post office's back room: people, cards, letters, reminders, and the postcard artist.
TypeScript run directly by Node 24. No build step.

## Start

```
cd Backend
npm install
npm run dev
```

The first run makes `.env` with fresh practice passwords and a local Postgres in `.data/`. Everything, including npm's cache, stays in this folder. The server is at http://localhost:8787/api.

| Command | Does |
|---|---|
| `npm run check` | Type check and all tests |
| `npm run smoke` | Walks the main journey over HTTP. Needs `npm run dev` running |
| `node scripts/send-test-email.ts` | Sends one real email. Asks for the address and for a clear yes. Uses the two Gmail settings and ignores `MAIL_MODE` |
| `npm run samples` | Redraws `samples/*.png` |
| `node scripts/sheet.ts <folder>` | Contact sheets of awkward combinations, to check by eye |

## Settings

All are described in [.env.example](.env.example). `APP_SECRET`, `OWNER_PASSWORD`, `JUDGE_PASSWORD` and `CRON_SECRET` are required everywhere, and `DATABASE_URL` in production. With `DATABASE_URL` set, the same tables are created in that database on first use. `MAW_FONT_DIR` can point to `assets/fonts` if it is not found by itself.

## Email

Letters go through Gmail's mail server over TLS (port 465) with a Google app password. To switch it on, set all three: `MAIL_MODE=gmail`, `GMAIL_USER` and `GMAIL_APP_PASSWORD`. The password alone does nothing, and tests always use a stand-in. Without `MAIL_MODE`, local work only pretends to send, and a hosted site says the post van is not connected.

Each email has plain text, the same words with the card shown in place, and the card attached as a PNG. The code is in [src/mailer.ts](src/mailer.ts).

When a send fails, the answer is one of two:
- **Nothing was sent.** Gmail was unreachable, refused the sign-in or address, or turned the letter away. The daily allowance is given back.
- **It may have been sent.** The letter was handed over, but no answer came back. It waits for a person, who must check and then approve again with `sendAgain: true`.

Nothing is retried by itself, except that an owner's reminder that certainly failed goes out at the next daily check, if it still makes sense then. Logs never hold addresses, words or credentials.

## Mounting in Next.js

```ts
// app/api/[...path]/route.ts
import { handle } from '@make-a-wish/backend';
export const runtime = 'nodejs';
export const maxDuration = 60; // a slow send can take 40 seconds
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
```

Not yet tried, because the frontend does not exist. Expect to need, in `next.config`:
- `transpilePackages: ['@make-a-wish/backend']`, and TypeScript's `allowImportingTsExtensions`
- `serverExternalPackages: ['@resvg/resvg-js', 'harfbuzzjs', '@electric-sql/pglite', 'pg', 'nodemailer']` (native and WebAssembly parts)
- `outputFileTracingRoot` at the project root, and `outputFileTracingIncludes` for `Backend/assets/fonts/**` and `harfbuzzjs/dist/*.wasm`

The daily check is `GET /api/cron/daily`. For about 8 am India time the Vercel schedule is `30 2 * * *` (UTC).

## Endpoints

All under `/api`. JSON in and out. Errors look like `{ "error": { "code", "message", "fields"? } }`, and messages are written to be shown to people.

### For signed-in people (cookie)

| | |
|---|---|
| `POST /session` `{password}` | Sign in. The password decides owner or judge. Each judge sign-in makes a new copy of the pretend people, kept 14 days |
| `DELETE /session` | Sign out |
| `GET, PATCH /me` | Role, `timeZone`, today's date |
| `GET, POST /people` | `name, relationship, email, birthMonth, birthDay, birthYear, notes[]`. Year and email are optional |
| `GET, PATCH, DELETE /people/:id` | |
| `POST /people/:id/notes`, `PATCH, DELETE /people/:id/notes/:noteId` | `{text}` |
| `GET /upcoming` | `today`, `week` (today and six more days), `month` (rest of this month), `year` (everyone, soonest first) |
| `GET /reminders`, `POST /reminders/:id/read` | |
| `GET, POST /cards` | `{personId?, design}` |
| `GET, PATCH, DELETE /cards/:id` | A design edit may name only what changes |
| `GET /cards/:id/card.svg`, `card.png`, `print?paper=card\|a4\|letter` | PNG is 1800 x 1200. `?download` saves it |
| `POST /cards/preview` | A design in, `{svg, trimmed, missingCharacters}` out. Saves nothing |
| `GET, POST /outbox`, `GET, PATCH, DELETE /outbox/:id` | `{personId, cardId?, subject, message, recipientEmail?}` |
| `POST /outbox/:id/approve` `{contentHash, send?, sendAgain?}` | `contentHash` comes from the letter that was on screen. `sendAgain: true` is needed when `mayHaveBeenSent` is true |
| `POST /outbox/:id/send`, `unapprove` | |
| `GET, POST /chat` | `{text}` in, `{author, text, choices?, at, cardId?}` out. `cardId` is the card made or changed while Wick was answering. It is not kept in the history. See [When Wick cannot chat](#when-wick-cannot-chat) |
| `GET /keepsakes`, `POST /keepsakes/lists`, `POST /keepsakes/cards` | See [The keepsake box](#the-keepsake-box) |

Open to all: `GET /health`, `GET /postcard-options`.

### For the agent (short-lived token)

Each chat request hands the Sprite a token that works for one visitor for 15 minutes. `/agent/upcoming`, `/agent/people` (`?name=`), `/agent/people/:id`, `/agent/people/:id/notes`, `/agent/postcard-options`, `/agent/cards`, `/agent/cards/:id`, `/agent/cards/:id/card.png`, `/agent/outbox`, `/agent/outbox/:id`.

It can read, add and edit people, add notes, make and edit cards, and draft letters. It cannot approve, send, delete, or see or set an email address. It gets `hasEmail` instead, and addresses typed into notes, letters or chat are blanked out.

### For the daily check (`Authorization: Bearer CRON_SECRET`)

`GET /cron/daily` returns `{nothingDue, remindersWritten, reminderEmailsSent, problems}`. It never uses the Sprite.

## When Wick cannot chat

`POST /chat` can answer with these codes. Each `message` is in Wick's voice, ready to show.

| Status and code | Means | The site should |
|---|---|---|
| `429 chat_busy` | Too many chats this minute, from everyone together | Keep the text in the box and offer to try again in a minute |
| `429 chat_visitor_limit` | This visitor has used today's chats | Close the chat box. Everything else still works |
| `429 chat_resting` | Everyone's chats for today are used up. Wick is resting | The same, with Wick asleep |
| `503 wick_away` | The Sprite could not be reached, or something else broke | Offer to try again |

- After a `429`, the message is not kept in the chat history and no daily allowance is used. After `wick_away` both are.
- The chat day starts at midnight Pacific, as Gemini's does. That is 1:30 pm in India in winter and 12:30 pm in summer, so don't write "tomorrow". Email limits still follow `TIME_ZONE`.
- The caps assume at most 3 Gemini requests per chat.

## The keepsake box

| Route | Answer |
|---|---|
| `GET /keepsakes` | `200 {lists: [name], cards: [{person, files: [name]}], practice}`, newest files first |
| `POST /keepsakes/lists` `{name, text}` | `201 {name, practice}`. The name can differ from the one sent, so show this one |
| `POST /keepsakes/cards` `{cardId}` | `201 {name, alreadyKept: false, practice}`, or `200` with `alreadyKept: true` |

`practice: true` means the local stand-in (`SPRITE_MODE=fake`) answered and **nothing is in Box**. The site must say so.

| Status and code | Means |
|---|---|
| `422 invalid`, `413 too_big` | The name (1 to 120 characters) or list was not accepted. A list is plain text, up to 30,000 bytes, not characters |
| `404 not_found` | Not a card of this visitor's |
| `503 box_not_connected` | No Sprite is set up |
| `429 box_visitor_limit` | This visitor has used today's 20 |
| `429 box_resting` | Everyone's 200 for today are used up |
| `502 box_trouble` | The Sprite or Box failed or took too long. A save may still have worked. Trying again is safe, because the same thing is never kept twice |

- **Every call wakes the Sprite, which costs money, and looking counts too.** Load `/keepsakes` only when the person opens that screen. After a save, add the returned name to the list instead of loading it again.
- Only the first four rows cost no allowance. A failure does cost, because the Sprite was woken. The day follows `TIME_ZONE`.
- A call can take up to 40 seconds.

## Rules the backend keeps

- **Approval.** A letter is sent only if a signed-in person approved exactly this recipient, subject, message and card. Any change cancels it.
- **No double sends.** One request can claim a letter. If a send cannot be confirmed, the letter is marked `failed` with `mayHaveBeenSent: true`, and only a person can decide to send it again.
- **Pretend people.** `example.com` and similar addresses cannot be approved, so nothing bounces. A judge puts in an address of their own to try sending.
- **Caps.** Emails: per visitor, all judges together, and everyone, per day. Chats: 20 per visitor and 150 in total per day, and 5 in any 60 seconds for everyone together. Keepsake box: 20 per visitor and 200 in total per day.
- **Letters keep their paragraphs.** One blank line between paragraphs is kept, in the plain and HTML email. Extra blank lines and stray spaces are tidied away. Subjects stay on one line.
- **Reminders.** A monthly list, a weekly list, and one each at 7 days, 1 day and on the day. 29 February is kept on 28 February in ordinary years. Owner reminder emails go only to `OWNER_REMINDER_EMAIL` and need no approval. Judges see theirs on the site only.

## Connecting the real Sprite

The Sprite only chats and looks after the keepsake box. [src/real-sprite.ts](src/real-sprite.ts) reaches it once `SPRITE_URL` and `SPRITE_TOKEN` are both set. Without them a hosted site says Wick has stepped out. See [../Agent/README.md](../Agent/README.md).

`chat()` returns one of these, which are also the JSON the agent should answer with:

| Answer | When | The site gets |
|---|---|---|
| `{ "text", "choices"? }` | Wick replied | The reply |
| `{ "unavailable": "busy" }` | Gemini answered 429 for its limit per minute, or it is unclear which limit | `chat_busy` |
| `{ "unavailable": "resting" }` | Gemini answered 429 for its limit per day | `chat_resting` |

Anything else, such as a timeout or a wrong answer, must be thrown and becomes `wick_away`.

- Answer `unavailable` only if the agent changed nothing for this message, because the person is invited to ask again. If it already made a card, say, and then met a 429, it should reply with plain words about what it did.
- Do not wait and retry a 429 on the Sprite. That keeps it awake, which costs money.
- `resting` is not remembered. Later chats still ask the Sprite, at most 5 a minute.

## The postcard artist

`src/postcard/` turns checked choices into SVG. The same choices always draw the same card.
- `options.ts` choices and limits, `palettes.ts` colours, `ink.ts` the wobbly pen, `art.ts` the drawings, `text.ts` lettering, `render.ts` composition.
- Lettering is drawn as outlines, so cards need no fonts on the viewer's side, and typed text never becomes markup.
- Scripts tested: Latin, Greek, Cyrillic, Devanagari, Bengali, Gurmukhi, Tamil, Arabic and Urdu, Hebrew, Thai, Japanese, Chinese, and emoji. Fonts for Gujarati, Telugu, Kannada, Malayalam, Odia and Korean are also included.
- `trimmed` and `missingCharacters` tell the site when to warn the writer.

Fonts are in `assets/fonts`, each with its SIL Open Font License beside it.
