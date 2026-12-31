# Make a Wish

**Nobody you love gets forgotten.**

A little birthday post office, run by a candle called Wick. He remembers birthdays, keeps notes like "likes blueberry cake", draws postcards you can print, and drafts birthday emails. Nothing is posted until you say so.

Made for Fly.io's [Hack-mas](https://fly.io/hackmas).

![A birthday postcard drawn by Wick](Backend/samples/01-dusk-blueberry-cake.png)

## Visit the post office

**[kb-does-hack-mas.vercel.app](https://kb-does-hack-mas.vercel.app)**

This is the live website. Hack-mas judges will find its password in my submission. The people inside are pretend, and everything else is real: chat with Wick, make and print a card, or email one to yourself.

## How it fits together

```
you -> website and backend (Vercel) -> Wick (a Fly Sprite) -> Gemini and Box
              |                                                (Sprites connectors)
              +-> Postgres, Gmail
```

| Folder | What it is |
|---|---|
| [Frontend](Frontend/README.md) | The illustrated site, in Next.js |
| [Backend](Backend/README.md) | People, cards, letters, reminders, and the postcard artist, which draws SVG |
| [Agent](Agent/README.md) | Wick: our own small agent, running on a Fly Sprite |

- **The Sprite** wakes when someone talks to Wick or opens the keepsake box, then goes back to sleep.
- **Sprites connectors** hold the Gemini and Box credentials, so those keys never sit on the Sprite.
- **Box** is Wick's keepsake box, for finished cards and birthday lists.

## Rules Wick can't break

- He can draft a letter, but only a signed-in person can approve and send it. The backend enforces this.
- He never sees an email address.
- He has no shell, file or web tools.
- Each visitor gets a separate copy of the pretend people.

## For developers

You do not need this to try Make a Wish: use the live site. To run a practice copy with pretend chat and email, see [Frontend/README.md](Frontend/README.md).

The design is described in [DESIGN.md](DESIGN.md).