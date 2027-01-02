# Flow recap: the landing page's promises, answered for every stock (EXEC UD1184)

The user, 2027-01-03, of two pictures of the landing page (Money Flow; the largest buyers and what they paid): "Kita tidak mau dianggap fraud. Artinya adalah ya pertanyaan-pertanyaan seperti ini harus bisa dijawab oleh user", then "Kita mulai dari mockup dulu saja."
**This folder is a mockup. Nothing of the site, the engine or the database is changed by it.**

| File | What |
|---|---|
| `mockup_v1.html` | every screen in one file: the Terminal with the card in Broker activity (A) or behind an icon of its own (B), the page of all stocks, on a phone, the AI Screener's answers, what the card says where an answer is not there |
| `mockup_v2.html` | after the user's words on v1: the Terminal by B alone, for shares alone; a chosen box without a line, in the soft shadow; five more ways to show the state (`src/looks.js`), each on every screen |
| `mockup_v3.html` | **the one agreed**: the fourth way, two words (the user: "4"). The build is held against this one |
| `src/gen.js` | 64 stocks, 14 brokers, 300 days, all made up from a seed, and the rules: the six states of the money flow (`phase`) and the three answers since a day (`recap`). One file for every screen |
| `src/card.js`, `card.css` | the card. `{...}` in its texts is a place the program fills: figures and broker names are never written by the AI |
| `src/freeze.mjs`, `src/ai.mjs` | the real Terminal and the real AI Screener opened offline on these stocks and written down as HTML |
| `src/check.mjs` | the mockup used as a person would; its figures counted again from the trades, another way |

Made again: `node src/freeze.mjs W && node src/ai.mjs W && node src/build.mjs W mockup_v3.html && node src/check.mjs mockup_v3.html W` (W: any folder; the lab builds of the Terminal and the AI Screener must be there).

## The rules, and what they give on the real trades (160 broker days to 2026-12-23)

- **Money flow** is the Terminal's FL34 over 20 days: net buying of the institutional brokers less that of the retail ones, in % of the value traded. Its band: the average of the 120 days before, one standard deviation each way.
- **Six states, each stock in exactly one.** Strong buying, strong selling: outside the band on its own side of nothing. Buying fades, selling eases: back inside since it was outside, not yet on the other side. Buying, selling: never outside since it changed sides. Of the 95 stocks that trade Rp 10B a day or more and
  have a state: 22, 13, 9, 21, 13, 17. 94 stocks have too few days, 2 of them busy.
- **Who is buying:** the three largest net buyers by shares since the start day, the Terminal's Loaders. **What did they pay:** the average of all they bought since (FL18). **Are they still in:** what is left of the most they held since. Three months unless another start is chosen, the same for all three.
- **Who has left stands in a line of its own.** Of the three largest by net buying 3% hold less than half of their most, for whoever sells falls off that list; of the three that held most at some time it is 20% (864 each).
- One pass over every stock took 1.3 s for three periods, so the figures need no AI.

## The checklist (docs/known-slop/CHECKLIST.md), run 2027-01-03 by the author

| Line | Result |
|---|---|
| Probe at 1152, 1280, 1366, 1440, 1536, 390, 360, light and dark; the card in the Terminal; the special cases | 0 failing |
| KS-40 equal gaps, KS-03 whole rows, KS-08 nothing sideways | pass at 1440, 1366, 1280, 1152 and dark (`check.mjs`) |
| One stock the same everywhere | pass: Terminal A and B, page, phone, AI answer, and a count by hand over 3 months, 6 months and a day of one's own |
| KS-15 and on (real figures, server, accounts) | not applicable to a mockup |
