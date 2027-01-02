# Flow recap: the landing page's promises, answered for every stock (EXEC UD1184)

The user, 2027-01-03, of two pictures of the landing page (Money Flow; the largest buyers and what they paid): "Kita tidak mau dianggap fraud. Artinya adalah ya pertanyaan-pertanyaan seperti ini harus bisa dijawab oleh user", then "Kita mulai dari mockup dulu saja."
**This folder is a mockup. Nothing of the site, the engine or the database is changed by it.**

| File | What |
|---|---|
| `mockup_v1.html` | every screen in one file: the Terminal with the card in Broker activity (A) or behind an icon of its own (B), the page of all stocks, on a phone, the AI Screener's answers, what the card says where an answer is not there |
| `mockup_v2.html` | after the user's words on v1: the Terminal by B alone, for shares alone; a chosen box without a line, in the soft shadow; five more ways to show the state (`src/looks.js`), each on every screen |
| `mockup_v3.html` | the one agreed for the money flow: the fourth way, two words (the user: "4") |
| `mockup_v4.html` | **with Trade flow** (the user, 2027-01-03: "Boleh sekalian nggak buat bagian untuk trade flow? [...] Kita buat separate page dan taruh di flow recap juga kotak merah"): a part of its own under the brokers in the Terminal's panel, and a page of its own of all stocks. "sudah OK basically" |
| `mockup_v5.html` | **after "hanya untuk KPI cards di rapihkan lagi, overall design juga di polish"** (the user, 2027-01-03, with the skills ui-ux-pro-max and setup-ui-ux-skills): the boxes in two sides, one scale of type, one height of controls |
| `mockup_v6.html` | **ten ways to show the figures over the list** (the user, 2027-01-03: "Minta opsi deh, 10 opsi untuk display KPI card-nya. Bebas desainnya tidak perlu pakai desain edge"): a gallery, and each in its page; a choice in the card leaves the card where it is |
| `mockup_v7.html` | **way 10, the names first, without what reads as made by an AI** (the user, 2027-01-03, of its picture: "versi yang saya screenshot bagus, tapi strip hijau dan merahnya terlalu terlihat AI made"): three ways, A cards, B one panel, C three rows |
| `mockup_v8.html` | **way A, and the pointer over both charts of the card** (the user, 2027-01-03: "A. yang saya kotakin merah jangan lupa hoverstate"). The build is held against this one |
| `src/gen.js` | 64 stocks, 14 brokers, 300 days, all made up from a seed, and the rules: the six states of the money flow (`phase`) and the three answers since a day (`recap`). One file for every screen |
| `src/rules.ts` | the Terminal's own functions of Trade Flow · Net Ratio, bundled by `build.mjs`: the mockup works nothing of it out by a rule of its own |
| `src/page.js`, `page.html`, `trade.html` | the two pages of all stocks, one code |
| `src/kpi.js`, `kpi.css` | the figures over the list, the names first, as cards (the other ways stand in `mockup_v6.html` and `mockup_v7.html`) |
| `src/card.js`, `card.css` | the card. `{...}` in its texts is a place the program fills: figures and broker names are never written by the AI |
| `src/freeze.mjs`, `src/ai.mjs` | the real Terminal and the real AI Screener opened offline on these stocks and written down as HTML |
| `src/check.mjs` | the mockup used as a person would; its figures counted again from the trades, another way |

Made again: `node src/freeze.mjs W && node src/ai.mjs W && node src/build.mjs W mockup_v8.html && node src/check.mjs mockup_v8.html W` (`check.mjs ... W kpi` and `... W rest`: its two parts side by side) (W: any folder; the lab builds of the Terminal and the AI Screener must be there).

## The rules, and what they give on the real trades (160 broker days to 2026-12-23)

- **Money flow** is the Terminal's FL34 over 20 days: net buying of the institutional brokers less that of the retail ones, in % of the value traded. Its band: the average of the 120 days before, one standard deviation each way.
- **Six states, each stock in exactly one.** Strong buying, strong selling: outside the band on its own side of nothing. Buying fades, selling eases: back inside since it was outside, not yet on the other side. Buying, selling: never outside since it changed sides. Of the 95 stocks that trade Rp 10B a day or more and
  have a state: 22, 13, 9, 21, 13, 17. 94 stocks have too few days, 2 of them busy.
- **Who is buying:** the three largest net buyers by shares since the start day, the Terminal's Loaders. **What did they pay:** the average of all they bought since (FL18). **Are they still in:** what is left of the most they held since. Three months unless another start is chosen, the same for all three.
- **Who has left stands in a line of its own.** Of the three largest by net buying 3% hold less than half of their most, for whoever sells falls off that list; of the three that held most at some time it is 20% (864 each).
- One pass over every stock took 1.3 s for three periods, so the figures need no AI.

## Trade flow (v4)

- **The indicator** is the Terminal's FL58, Trade Flow · Net Ratio, view Imbalance (EXEC UD1172): aggressive buys less aggressive sells in % of both; the colour's strength is the money against the stock's own last 100 days (large: the top 20%, usual: the upper half, small: the lower half); a dot where the net is more than 2 standard deviations from its average of the 100 days before. It tells who is in more of a hurry and never who they are.
- **Read on the beta over 5 days, data to 2026-12-23, of the 92 stocks that trade Rp 10B a day or more** (the connector's `screen`, FL58, FL905 and FL34): buyers ahead 25, sellers ahead 67; within 5% of even 22; outside the normal range 4; on the side of the money flow (over the same 5 days) 42, on the other side 50, of which 37 with institutions ahead of retail and sellers in more of a hurry.
- **So** a stock stands in one of six by who is ahead and how much money, and the dot is a mark beside it, for a group of 4 in 92 tells little; and the card says in words whether the money flow points the same way, for two parts that disagree more often than not would read as a mistake. Under 5% the sentence says "Almost even".
- **5 days** unless another is chosen, as in the user's picture. The Terminal opens the indicator at 1 day, so the card always names its days.
- Changed of v3 on the way: both parts bear their name ("Money flow", "Trade flow"); a broker among the three largest buyers that has sold more than half of it stands in the card once, no longer a second time under "Bought a lot, sold more than half since" (RX in KLBF); the five other ways of v2 and v3 are gone from the file.

## What v5 changes of v4

- **The boxes over the list.** Six boxes said "Buyers ahead" and "Sellers ahead" three times each and pressed the figure into the line of its name. Now two cards, one a side: its total and its part of the stocks, its three kinds, and the same counts as one line in the chart's colours. A side can be chosen whole; a kind as before. The same on both pages. Narrow: the figure over its name, the finer words in the hint.
- **One scale of type** on the pages and the card (22, 18, 14, 12.5, 12, 11; 10.5 for the months under a chart and the AI mark), every control of the row 32 px high, the page's sizes from the design system's tokens.
- **The card beside the list** ends where the list ends, on a whole line, never with a part's name alone at its foot; a soft edge says that there is more. On the Trade flow page the days are chosen once, over the list (on a phone in the card).
- **The card of Trade flow**: its three colours are named where they stand, a line shows how much of both was bought and sold, amounts bear "Rp".
- The words of a row stand on one line; a box under the pointer stands out less than a chosen one; the months' letters are whole.
- The two skills were read against EDGE's own design system, which wins where they differ (their floor of 12 px for small text, 14 px for a table's cells). No profile file (`.ux-profile.md`) was written: EDGE's rules stand in `.claude/skills/edge-design-system`.

## What v6 changes of v5

- **A choice in the card pulled it to its top** (the user, 2027-01-03, of the trade flow's days: "saya langsung di-scroll ke atas"). Cause, measured: the card is drawn whole for every choice, and a new card starts at its top, without the keyboard's focus; so it was for every choice in it (the days of the trade flow, 1M 3M 6M, the start day), on both pages and on a phone: what was pressed moved by 52 to 474 px.
  Now one function (`card.js` `keep`) draws it again and puts back what was scrolled to, the place of what was pressed and the focus; the card gets no shorter while the same stock is open. What is pressed moves by 0 px on every screen. **The build is to keep this rule for any panel that is drawn again whole**, and `check.mjs` measures it.
- Its foot no longer stays empty once it is scrolled; the mark "AI" stands behind words the AI wrote, no longer behind the program's own for another start.
- **Ten ways** for the figures over the list: 1 one bar pulled by two sides (proposed), 2 a sentence, 3 a heatmap, 4 a square a stock, 5 the last 60 days, 6 columns up and down, 7 blocks of colour, 8 tabs, 9 a board, 10 the names first. Each says the same counts, narrows the list, shows what is chosen, and fits 1440, 1152 and 390.

## What v7 changes of v6

- **The figures over the list: the names first.** Gone: the green and red strip (the side's colour stands on its name, as in the list), the grey pill around each name, the bold of every figure, "Of 57 stocks". The third part now tells the unusual ones by side, and can be pressed; "4 more" shows them all in the list.
- **A** cards, the nearest to what was chosen; **B** one panel divided by thin lines, its middle wider; **C** three rows on the lines of the list, the lowest and with the most names (proposed).
- As many names as there is room for, measured and not by the width of the screen. What is pressed there narrows the list and leaves the counts as they are; so the button "Unusual only" over the list is gone, the third part does it.
- On the Flow recap page the third part is "Just changed": the stocks that went into another state within 5 days.

## What v8 changes of v7

- **The figures over the list: A**, the cards, alone. The gallery and the choice above it are gone.
- **The pointer over a chart** (CHART_INTERACTIONS.md C1): a dashed line on the day, its date as a chip on the months' row, a box beside the line. Trade flow: who is ahead, how much money, the imbalance, the net, "Unusual" under a dot. Money flow: the state of that day, the flow, its normal high and low.
- **Both charts stand on the same day**, for they are read against one another; the box is the pointed chart's alone. In the Terminal the same day is to stand on the price chart too, both ways, as Institutional vs Retail does (`terminal/src/app/instRetail.ts` `crosshairAt`, `onCross`); the mockup's price chart is a picture.
- A finger: a touch shows the day and it stays until another place is touched; the card scrolls as before. The small charts in the list have none: a press on the row opens the card.
- Rules for the build: the box ends above the months' row, so it never covers the date; nothing of the card moves; use `shared/chart-zoom.ts` `axHover`, not a second one.

## The checklist (docs/known-slop/CHECKLIST.md), run 2027-01-03 by the author

| Line | Result |
|---|---|
| Probe at 1152, 1280, 1366, 1440, 1536, 390, 360, light and dark; the card in the Terminal; the special cases | 0 failing |
| KS-40 equal gaps, KS-03 whole rows, KS-08 nothing sideways | pass at 1440, 1366, 1280, 1152 and dark (`check.mjs`) |
| One stock the same everywhere | pass: Terminal A and B, page, phone, AI answer, and a count by hand over 3 months, 6 months and a day of one's own |
| KS-15 and on (real figures, server, accounts) | not applicable to a mockup |
| v4: trade flow counted again by hand (sums, the place of the money by sorting, the range by its definition) | pass: 64 stocks over 1, 5, 10 and 20 days; its bars in the indicator's colours and its dots, bar by bar |
| v4: the same in the Terminal, on both pages and on a phone; boxes, rows and "Unusual only" over each of the four spans | pass |
| v4: the Terminal at 1440 x 900, the size of the user's picture | both flows whole, nothing to scroll; on a lower screen the panel scrolls |
| v4: the probe on both pages at 1536, 1440, 1366, 1280, 1152, 390, 360 and dark, the Terminal's card, the special cases | 0 failing |
| v5: `check.mjs`, 74 checks: all of v4's, the two sides, equal lines in a row, one height of controls, the card no longer than the list | pass |
| v5: the probe as for v4 | 0 failing |
| v6: `check.mjs`, 93 checks: all of v5's; each of the ten on both pages and a phone; a choice leaves the card where it is, five screens | pass |
| v6: the probe on the pages, the gallery at 1440, 1152, 390, 360 and dark, the Terminal's card | 0 failing |
| v7: `check.mjs`, 85 checks: the three ways on both pages and a phone, every press, "more", a name opened; the rest as before | pass |
| v7: the probe on the pages and the gallery at 1440, 1366, 1152, 390, 360 and dark | 0 failing |
| KS-46 nothing that only decorates | pass |
| v8: `check.mjs`, 86 checks: on every bar of both charts the box against the figures counted another way, the same day on both, the box and the date inside the chart and not over one another, nothing of the card moves, gone when the pointer leaves, a finger | pass |
| v8: the probe on the pages at 1440, 1366, 1152, 390, 360, dark, the special cases and the Terminal's card | 0 failing |
