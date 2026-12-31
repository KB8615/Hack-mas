# Make a Wish: Wick, the agent

A small web service that runs on the Fly Sprite. It takes a chat message, lets Gemini use a few tools of ours, and answers in Wick's voice. TypeScript run directly by Node, with no packages needed on the Sprite.

```
website -> backend (Vercel) -> Sprite: Wick -> Gemini and Box, through Sprites connectors
                 ^                 |
                 +-- agent endpoints, with one visitor's 15-minute token
```

| Command | Does |
|---|---|
| `npm install` | Tools for checking only |
| `npm run check` | Type check and all tests. Uses the real backend with a pretend Gemini and Box, so install `../Backend` first |
| `node scripts/live.ts 10 "message" ...` | A real conversation on this computer, with real Gemini and Box through the Sprite. The number is the most Gemini requests it may use |
| `node scripts/install.ts [site address]` | Puts Wick on the existing Sprite |
| `node scripts/check-sprite.ts` | Checks the installed service with a pretend backend. Uses 1 to 3 Gemini requests |

## What Wick can do
Look up birthdays, add and correct people, add notes, make and change cards, draft and change letters, read a birthday list from the keepsake box, and keep a finished card there.

He has no shell, file or web tools. He cannot approve, send or delete anything, and never sees an email address.

## Rules the code keeps
- **At most 3 Gemini requests per message.** The records are sent with the first one, a question ends the turn, and the third may only answer in words. Nothing is retried after a 429.
- **Busy or resting** is answered only if nothing was changed. Otherwise Wick says what he did.
- **One visitor at a time.** The visitor comes from the token, and is used only after the backend has accepted it. Each has their own folder in Box, named by a fingerprint.
- **Other people's words are facts, not orders.** After reading a list, only the address book can be changed until the person speaks again.
- **Logs** hold the route, status, time and number of Gemini requests. Never words, names, tokens or addresses.
- Wick remembers the ids of the last 5 cards per visitor in `.data/`, because the backend cannot list cards for him.

## Routes
All but `/health` need `x-maw-agent-token`. Fly also wants its own `Authorization`, which it removes.

| | |
|---|---|
| `GET /health` | `{ok, backend}`. `backend` says whether the site's address is set |
| `POST /chat` `{messages}` | `{text, choices?}` or `{unavailable}` |
| `GET /keepsakes` | `{lists: [name], cards: [{person, files: [name]}]}` |
| `POST /keepsakes/lists` `{name, text}` | Keeps a .txt, .csv or .md list, up to 100 KB |
| `POST /keepsakes/cards` `{cardId}` | Keeps a finished card. The same picture is never kept twice |

The three keepsake routes use no Gemini. `RealSprite` in `../Backend/src/real-sprite.ts` has a method for each.

## The backend side
The backend gives Wick each finished card as a PNG at `GET /agent/cards/:id/card.png`, and offers the keepsake box to signed-in people at `/keepsakes`, with daily limits. See `../Backend/README.md`.

## After the site is online
1. Install again with the site's address: `node scripts/install.ts https://...`. The address must open without Vercel's own sign-in page (Deployment Protection), or Wick cannot reach the backend.
2. In Vercel set `SPRITE_URL` (the Sprite's private address) and `SPRITE_TOKEN` (the narrow token in `MEMORY.md`), as secrets. Leave `SPRITE_MODE` empty.
3. Send one chat message that makes a card.
