# Audit 4: memory and load of the Indicators tab (2026-12-30, 08:58 to 10:10 UTC)

## Servers, billed memory (railway.memory.byte_seconds, MB, mean of a UTC day)
| service | 23 | 24 | 25 | 26 | 27 | 28 | 29 Dec | after (09:00-09:30 UTC, 30 Dec) |
|---|---|---|---|---|---|---|---|---|
| edge-bff | 535 | 284 | 175 | 176 | 168 | 182 | 233 | 194 (179 in 08:30-09:00) |
| terminal-api | 346 | 322 | 262 | 281 | 294 | 260 | 300 | 238 |
| asset-publisher | - | - | 13.9 | 4.3 | 9.3 | 5.5 | 4.8 | runs only for minutes; 138-143 while it runs (highest hourly reading on 29 Dec 134) |
| asset-redis-worker | - | (121, part of a day) | 189 | 184 | 202 | 217 | 216 | 208 |
| asset-derivative-feed | - | - | - | (part) | 75 | 83 | 83 | 80 |
| Redis-Assets | - | (41, part) | 63 | 67 | 69 | 72 | 72 | 70 (a daily saw of 65 to 79, the same before) |
| Postgres-Assets | - | 510 | 381 | 282 | 891 | 381 | 395 | 310; 298 after the publisher's run of 09:38 |
edge-bff was started 12 or more times that day by several sessions; each start begins at 110-150 MB and creeps to 170-260 with or without the tab
(12cdb835, without the tab: 248 -> 268 between 00:00 and 03:10; a881a36c, without the tab: 149 -> 212 in 8 minutes). terminal-api and asset-publisher were installed again by EXEC-AI-TRADER
(05:56/07:40 and 05:57/06:00), so their "after" is both works. Postgres-Assets' peaks of that day (2.0 GB 00:50-01:15, 1.6 GB 03:28, 2.0 GB 05:55) stand on the daily run and other sessions' runs; none on the short files.

## The one real opening (iPhone, http rows; a row's time is its end)
08:54:46.7 worker 585,592 B; script 872,085; style 157,068 (08:53:21); 11 /bundle 2.5-3.5 KB each.
live/bars, eight streams in 22 s: 55,958 185,820 249,292 387,129 456,315 594,310 180,648 732,988 = 2,842,460 B.
live/derivatives: 49,226 218,807 554,824 174,869 17,441 = 1,015,167 B; then 16.3-17.8 KB each 10 s, 29-38 ms.
Later short streams: 10,677 B in 10.2 s, 10,168 in 14.9 s, 18,288 in 12.4 s: 0.4-0.9 KB/s without their snapshots.
edge-bff 169.4 MB (08:52) -> 182.7 (08:56), 184 (08:59), 195 (09:15, no tab open since 08:58).

## The publisher
| run | coins | files | MB | rows read | s |
|---|---|---|---|---|---|
| 29 Dec 09:38 (before) | 10 | 60 | 29.76 | 388,558 | 74.1 |
| 30 Dec 09:38 (after) | 10 | 70 | 32.37 | 419,383 | 82.4 |
Nothing new: 13.5-15.1 s in 40+ runs before, 14.3 and 14.7 s after. Deleted 10 minutes later: 70 keys, 0 left; the bucket holds exactly 11 board-all files at 09:50 (21 at 09:43).
Postgres-Assets 313.7 -> 393.8 (09:36) -> 297.8 (09:40): cache given back ("evicted": true).

## edge-bff on this machine (srv/rig.py: app/live_prices.py unchanged, real Redis, 11 coins, sizes as the real ones: poll 17.9 KB here, 16.4 there)
load.txt, cyc.txt, cyc2.txt, dead.txt, dead2.txt. One question 3.7 ms; from yesterday 00:00 67 ms, 721 KB; a stream opened 72 ms, 813 KB; a renewal of 2 candles still 57 ms (HGETALL of three days, all parsed, live_prices.py:617).
2,000 questions: 72.0 -> 72.0 MB. 500 streams opened and closed: 72.5 -> 72.5. 60 openings of one person: 60 -> 70 MB, flat. 5 tabs opened in the same second 74 -> 100; 20: 100 -> 182, not given back, and not more in 8 further rounds (167-182).
Holding: 0 / 1 / 5 / 20 tabs 1.98 / 2.34 / 2.78 / 2.73 % of a core. Closed: 0 streams, 0 series at once. A client that never reads: gone at the deadline (40 s in the test, 600 s real). Only one whose buffers are full (40 KB/s, 80 times the real rate) outlives it, with 66 bars held, no growth. A seventh stream: 429, Retry-After 30.

## Browser (web/t*.mjs, output beside them as .txt)
A day: t2.txt, clock x60, 26 h, 4,462 pictures: worker heap after a forced collection 46 -> 79 (6 h) -> 70-90, last 77 MB; page 3.9 -> 4.5; DOM nodes 5,425 -> 5,288; listeners 182 -> 182.
200 times: another tab 57 -> 48 MB; another cell 48; another timeframe 60. 50/100/200/300 settings: 68/110/145/65 MB (sheet.ts:22 empties at 3,000 entries).
t5.txt, t5slow.txt, t5b.txt: does it keep up (about 6 changed candles a second).
| table | a picture, this machine | busy | a picture, page and worker threads at a quarter core | busy | worker heap |
|---|---|---|---|---|---|
| first 17 columns | 37 ms | 7% | 102 ms | 21% | 48-52 MB |
| 30 columns | 54 ms | 11% | 213 ms | 40% | 59-66 MB |
| RSI 1h 15 instead of 14, one file part a coin | 288 ms | 52% | 4.7 s | 91% | 225-258 MB |
| the same, both parts a chart opens | 1.6 s | 81% | 6.8 s (most 8.9) | 99% | 406-421 MB |
| EMA 1h 200, one part | 382 ms | 58% | - | - | 247 MB |
| Trap 15m, percentile of 1,000 | 200 ms | 42% | 3.7 s | 85% | 180-212 MB |
t4.txt: that Trap column's setting changed 31 times: 209 -> 590 MB. t3real.txt: EMA 200 on five timeframes 345 MB, the columns removed again 372 MB.
files/rsi.ts: RSI 15, RSI 21, EMA 21, EMA 50 on HYPE 1h: figure from the 424 candles of the short file against 8,712: at most 1.9e-7 apart over 24 hours, no colour different; EMA 100 1.1e-3, none; EMA 200 0.14, one colour.
Sizes (bucket): 1h contract files of 2025 and 2026 for the 11 coins 11.9 MB; HYPE 1h: contract 1,043 KB, prices 292 KB.
t6.txt: files at once 1 stream, 3,555 KB; one every 700 ms 7 streams, 8 questions, 5,273 KB; CVX without live rows: 1,658 KB a minute against 195.
t7.txt: a stream silent for 4 minutes with its connection open: 0 new streams, "Prices late"; another tab and back: opened again.
CVX's published file: last 5-minute candle 29 Dec 23:40, so Coin.from = 29 Dec 00:00; DATA, HYPE, LIT, RAY 30 Dec 00:00.

## Limits of this
The archive part of the 1h files in t5b is HYPE's 2026 file moved a year back. Every coin has HYPE's file in the "real" runs. Chromium, not Safari. The quarter core is a thread quota, not a phone.
