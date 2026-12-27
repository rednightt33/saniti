# Block money: brokers that buy or sell in steps (study, 2026-12-24)

The user's idea (FUTURE_PLAN.md, BLOCK-MONEY): a filter for stocks where a broker's inventory line is a staircase (flat for
days, a large jump one way, flat again), block money in minus out. Nothing is built; this folder is the rule as tried and its
evidence. The rows are market data and stay outside Git (`BLOCK_DIR`).

## The rule as tried (`blk.py`)

Per broker, stock and day, Regular board, net value (buy minus sell, every investor type):

- **Normal day of the stock:** the median of its daily Regular value over the 60 sessions before the day.
- **Step day:** |net| is at least 5 % of the normal day and at least Rp 1 bn.
- **Quiet day:** |net| is at most 1 % of the normal day (a day without a trade is quiet).
- **Staircase broker** in a window of N sessions: at least one step day, at least 50 % of the days quiet, and at least 80 % of
  its whole net movement (the sum of |net|) on its step days.
- **Block money of a stock** in the window: the step-day nets of its staircase brokers, summed: in, out and net (rupiah).

A day is judged from the sessions before it only, so the figure of day t uses data up to t.

## Why this form

A first form compared a day with the broker's own median day (10 times). On the user's example (MIKA, broker ZP, October
2021 to March 2022) it missed the plain steps of November and December 2021: the 60 sessions before them were busy, so the
median was high. The stock's normal day does not move with the broker's own regime.

## Evidence (author only)

- **The user's example:** ZP in MIKA is a staircase in the 60-session windows ending 2021-12-30, 2022-01-31 and 2022-03-18
  (quiet 52 to 60 %, 87 to 88 % of the movement on 14 to 19 step days). The large retail brokers of the same stock are not
  (quiet 7 to 38 %). In the window ending 2022-04-22, where ZP buys almost every day for three weeks, ZP is not (quiet 43 %).
- **Every stock, 60 sessions to 2026-12-23:** 44,516 broker-stock pairs, 5,157 with a step day, 534 staircases in 205 of 852
  stocks. By the stock's normal day: under Rp 1 bn 52, Rp 1-5 bn 83, Rp 5-50 bn 336, Rp 50 bn and more 63.
- **Another period, 60 sessions to 2026-09-30:** 637 staircases in 218 stocks; 64 of the 70 brokers found in December are found
  there too, and the brokers found most are the same. Brokers active in 200 stocks or more that serve retail are found in none.
- **Design values:** quiet 40/50/60 % by movement 70/80/90 % gives 930 to 225 pairs; the movement share matters most (837,
  534, 258 at quiet 50 %). Windows of 20 and 120 sessions to 2026-12-23: 354 and 664 pairs.
- **By eye:** the inventory lines of 14 found pairs and 6 others, drawn from the rows: the found ones are flat with jumps, the
  others move a little every day.

## A case the rule does not find (the user's second example, 2026-12-24)

The user showed AALI with the inventory lines of ZP and BK, 2024-06-25 to 2025-05-22 (218 sessions), and asked whether the rule
finds them. It does not: neither broker is a staircase over the whole period, nor in any window of 60 sessions (176 end dates)
or 120 sessions (116). The rows read (`pull_one.py`) give the picture's lines: ZP +Rp 16.2 bn, BK +Rp 18.7 bn.

- **The rupiah floor.** The stock's normal day is Rp 1.9 to 6.6 bn, so a step of Rp 1 bn is a quarter of a day, not 5 %. Days at
  the floor or above: ZP 19 with 46 % of its movement, BK 9 with 32 % (80 % is needed).
- **Quiet days.** ZP traded on 212 of the 218 sessions: 23 % of its days are quiet, BK 40 % (50 % is needed).
- **Each part switched:** without the floor BK is a staircase on 15 of the 176 end dates and ZP on none (quiet 47 % at most).
  Without the floor the whole market's list of 60 sessions to 2026-12-23 goes from 534 pairs to 8,647 (6,942 in stocks under
  Rp 1 bn a day, a median step net of Rp 52 million), so the floor cannot simply leave.
- **Against other brokers of the same stock:** by day ZP moves as the large retail brokers do (the top tenth of its days carry
  48 % of its movement, theirs 40 and 42 %; its net is 21 % of its movement, theirs 25 and 21 %), and by blocks of five sessions
  too (34 % against 33 and 34 %). BK differs more (net 49 % of movement). Drawn at the same eleven months, the retail brokers'
  lines also show flat stretches and steep ones.
- **The class:** the rule judges flat and jump by day against the stock's daily value and a rupiah floor; a long view of a thin
  stock shows stairs by weeks against the broker's own total. Stocks with a normal day under Rp 5 bn (683 of 852, 135 of the 534
  pairs), long windows and brokers that trade every day fall on this side. Asked to the user (UD631): what marks these two as
  block money.

## The rule by stretches and the neutral list (the user's drawings, 2026-12-24)

The user drew the detection as three measures: **A** the height of a broker's net jump, **B** how long the line stays flat
after it, **C** how far it moves while flat, in % of A. Two kinds: a very tall A with a short B, and a small A with a long B.
B is not fixed: it comes from the distribution of proven cases, and the proven cases are the ones the user marks on a neutral
list ("Tandai daftar netral", "Siapkan daftarnya"). Nothing is judged yet; no curve is derived.

- **`neutral.py`** lists every jump without a pass rule, from the 2026 rows already read (236 sessions): an anchor day with a net
  of 5 % of the stock's normal day or more, joined by the days beside it of the same sign and a quarter of its size or more
  (across one smaller day at most); A is the net change over the jump; kept when A is 10 % of the normal day or more in a stock
  with a normal day of Rp 1 bn or more. Per jump: the flat sessions after and before it while the inventory stays within 10, 20
  and 30 % of A, and the largest drift after 5, 10 and 20 sessions. Result: 115,968 jumps in 470 stocks; 100,861 with 60
  sessions before and 30 after.
- **The sample to mark:** 48 jumps, two from each of 24 cells (A small 10-30 %, middle 30-100 %, tall 100 % and more of the
  normal day; flat after at 20 %: 0-1, 2-5, 6-14, 15 sessions and more; normal day under or from Rp 5 bn), seed 20261224, 48
  stocks, 27 brokers, shown in a random order without its cell. Six reference cards: the two largest jumps of ZP in MIKA and
  of ZP and BK in AALI, inside the periods the user showed.
- **`neutral_page.py`** writes the marking page (one inventory line per jump, 60 sessions before and 40 after, two buttons, the
  answer as one line); **`neutral_page_check.mjs`** checks it in a browser at 1440, 1152, 390 and 360 px (no sideways scroll, no
  card or text cut, charts of a row on one line, buttons 36 px, the answer line follows the marks): all pass. The page and the
  sample hold market data and stay in `BLOCK_DIR`.
- **Next, on the user's marks:** the B needed per size of A and the width C, from the marked jumps; then the test the user
  ordered for later (AALI, MIKA, the December list, retail brokers as the contrast).

## Not covered, open

- A run of step days in a row inside a window that is mostly quiet is counted (the user 2026-12-24, after checking the list in
  the Terminal: "Benar, hitung beruntun"). A broker that buys or sells large on most days of the window (a long steep rise) is
  not found: fewer than half its days are quiet.
- The five design values come from one example and the market's distribution; they are parameters.
- A stock with fewer than 60 sessions has no normal day and is not judged. Negotiated and cash boards are not read.
- Not tested: whether the figure says anything about later prices.
