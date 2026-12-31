# Make a Wish: website

The birthday post office itself. Next.js, with the backend from `../Backend` answering everything under `/api`.

## Start

```
npm ci --prefix ../Backend
npm ci
npm run dev
```

The first run makes `.env.local` with fresh practice passwords; open that file to see them. Locally, email and chat only pretend, and the data lives in `Frontend/.data`, apart from the backend's own copy. The site is at http://localhost:3000.

| Command | Does |
|---|---|
| `npm run check` | Types, tests, production build, and a look at what the hosted function would carry |
| `npm run hosted` | Runs only the files Vercel would get, in an empty folder, with production settings and a Postgres connection string. Sends nothing. Add `-- --pages` to visit every page too |
| `npm run draw` | Redraws `public/art` from `art/` |

## Hosting on Vercel

- **Root Directory:** `Frontend`, with "Include source files outside of the Root Directory" switched on.
- **Node:** 24.
- `vercel.json` holds the install command (the backend's packages too, with their types) and the daily check at 02:30 UTC.
- Settings are the backend's, in [../Backend/.env.example](../Backend/.env.example).

`next build` warns that the font lookup in `Backend/src/postcard/text.ts` "causes tracing of the whole project". It is expected. `next.config.mts` keeps private files out, and `npm run trace` fails if one ever gets in.

## Where things are

- `src/app/` the front window, and the rooms in `(inside)`. `src/app/api` hands requests to the backend.
- `src/ui/` Wick, paper, buttons and the page frame. `src/lib/` talking to the backend, dates, first sketches, reading birthday lists.
- `art/` the drawing scripts. They use the postcards' own pen, so the site and the cards look drawn by one hand.
- `src/fonts/` Fraunces, Bricolage Grotesque and Shantell Sans, each with its open licence.

## Worth knowing

- **Approving** sends back the `contentHash` of the letter that was on screen. A letter that may already have arrived needs a tick first, which adds `sendAgain: true`.
- **What the post van can do** is worked out on the server from the backend's settings (`src/app/(inside)/layout.tsx`), so practice post is always labelled as practice.
- **Keepsakes** shows saved cards by person and reads birthday lists in the browser. Wick's shelf in Box is asked only when somebody taps: "Look on the shelf", "Keep a copy in Box", or a ticked box when adding a list. Each tap is one call, because each one wakes the Sprite and counts towards a daily limit. A copy is called kept only after the backend says so, and practice copies are labelled.
- **Cards from Wick** appear under the reply he made them in, matched by time (`src/lib/made.ts`, tested against the real backend).
- **Reduced motion:** Wick has a separate still drawing for each mood, because not every browser passes that setting on to a picture's own animation.
