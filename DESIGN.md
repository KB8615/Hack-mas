# Make a Wish: design notes

## The idea
A little birthday post office at dusk, run by **Wick**, a small candle. Wick remembers everyone's birthday, keeps notes about them, and makes and posts their cards.

It should feel like a place someone drew and looks after, not a dashboard. Status: direction and Wick approved by the owner on 31 Dec 2026.

## Inspiration
From fly.io and fly.io/hackmas we borrow the mood only:
- Lavender skies that warm to firelight near the horizon
- Rough, uneven ink outlines with loose colour fills
- A warm serif headline with one italic, underlined phrase
- Small jokes and props tucked into scenes

**Do not copy** Fly's characters, balloon, logo, illustrations or commercial headline font. All artwork here is original.

## Wick
- A short, slightly lopsided cream candle with a wax drip like a fringe, dot eyes, thin ink arms and a tiny postbag.
- The flame shows the mood:

| State | Flame and pose |
|---|---|
| Idle | Slow flicker, sorting letters |
| Thinking | Flame leans and curls |
| Birthday today | Tall flame, arms up |
| Email sent | Waves after a paper plane |
| Nothing coming up | Small flame, dozing on the postbag |
| Something went wrong | Flame puffs to smoke, sheepish look |

- Voice: kind, brief, a bit funny. Says "Asha's birthday is on Friday. You noted blueberry cake." Never says "1 upcoming event found".

## Colour (starting values; check contrast while building)
| Name | Hex | Use |
|---|---|---|
| Plum ink | `#2A1B45` | Text and outlines |
| Dusk | `#8E8BEA` | Sky, large shapes |
| Lavender mist | `#E9E4FF` | Soft backgrounds |
| Firelight | `#FFB067` | Glow, flames, highlights |
| Coral | `#FF7A66` | Main buttons, with plum text for contrast |
| Cream paper | `#FFF8EC` | Cards and letters |
| Berry | `#8F1D45` | Ribbon, small accents |
| Pine | `#1F5B4C` | Leaves, success |

## Type
- Headlines: **Fraunces** (soft, with italics)
- Reading text and controls: **Bricolage Grotesque**
- Handwritten notes and card messages only: a legible handwriting face, chosen by comparing options on a real card

Load fonts through the project, not a global install.

## Drawing style
- Hand-written SVG with uneven strokes, slightly misaligned fills and light paper grain.
- One ink colour and similar line weights everywhere, so all pieces look drawn by one person.
- No emoji as illustrations, stock icon sets, glass panels or generic card grids.

## Screens
1. **Front window (landing):** the post office at dusk with Wick at the counter. Visitors enter the password here.
2. **The year (home):** twelve months strung as bunting, with a flag per birthday. The nearest birthday is largest. "This week" and "This month" are letters on the counter.
3. **A person:** an address-book page with handwritten tags such as "likes blueberry cake" and "buy flowers".
4. **Card table (postcard studio):** the card in the middle, supplies around it. Choices: colours, lettering, cake or cupcake, candles, flowers, message. The card updates immediately. Print or send from here.
5. **Talk to Wick (chat):** notes passed over the counter. Wick asks about card choices with drawn, tappable options as well as text.
6. **Outbox:** letters waiting for approval, showing the exact recipient, subject and card. Clear **Approve and send** and **Not yet** buttons.

7. **Keepsake box:** a ribboned box on Wick's shelf, backed by Box. Drop in a birthday list or notes; finished cards are kept in a folder per person.

## Postcards
- Landscape 6 x 4 in, with a safe margin so printers don't clip the art.
- Built from a fixed library of hand-drawn pieces using validated choices. The AI never writes raw SVG.
- One card, three outputs: SVG on screen, print layout, PNG for email.

## Motion
Flame flicker, bunting sway, card settling on the table, stamp landing when sent. Short and quiet. Turned off when the visitor prefers reduced motion.

## Accessibility and small screens
- Everything works by keyboard, with visible focus and real labels.
- Meaning never depends on colour or Wick's expression alone.
- On phones, the bunting becomes a vertical string and card supplies move below the card.

## Decided while building the site (31 Dec 2026)
- **One pen.** Every picture on the site is drawn by the postcards' own pen (`Frontend/art`) and saved as an SVG file. Movement lives inside each file, so pages stay light. Do not add pictures made any other way.
- **Handwriting face:** Shantell Sans, the same one the cards use for messages. It is only for Wick's words, notes and card messages.
- **A room** is a strip of dusk and hills, then a gingham tablecloth with the work on it. Coral cloth for cards and post, lilac for people and keepsakes. Wick stands on the cloth's edge, bottom right of the hills, and says one useful thing. Keep that side of the hills clear.
- **Paper, buttons and boxes** use stretched pen-drawn frames, never plain CSS borders. Coral is the main button, green moves a card towards the post, cream is everything else.
- **Everybody has a stamp,** chosen from their notes where it can be (an owl for someone mad about owls), otherwise from their id.
- **A new card starts from the notes:** "You noted likes blueberry cake, so I started there." Notes about allergies or dislikes are ignored.
- **The year** starts with this month. In the last week of a month, the counter shows the next month instead of an almost empty one.
- **Card table:** the card stays in view while the supplies scroll beside it. On phones it sticks to the top.
- **Added colours:** sage `#9CC7B2` and pink `#F7A9B5` flags, butter paper `#FFF0C2`, wood `#D98E5B`.
- **Honesty in Wick's voice:** practice post says it is practice, and anything not connected says so. After a real send, a note says the letter may be in spam. It never says "delivered", because all we know is that Gmail accepted it.
- **Keepsakes:** call it "Wick's shelf in Box", never the visitor's own account, because judges cannot open it. Nothing touches Box until somebody taps.
- **Front window:** the words sit beside the post office above 1100 px and over it below that. They must never touch the roof, lamps or postbox.
