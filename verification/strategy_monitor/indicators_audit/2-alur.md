# Audit 2: the flow of the data, from the source to the screen, and what happens when it stops
Read on 2026-12-30, 08:58 to 09:45 UTC. Code: branch claude/indicator-board at 4e5e72810 (beta: 99bacb777). Nothing of the repository or of the running system was changed.
Paths: L = apps/edge-bff/terminal/src/app/lab/board/, S = apps/edge-bff/strategy_monitor/src/board/.

## The road and its clock (UTC; WIB = +7)
| Hop | When | What the logs of 25 to 30 December show | When it fails | Who is told |
|---|---|---|---|---|
| TradingView -> asset-price-cron -> Postgres | 00:10, again 00:50 | six nights, each ended 00:17 to 00:19, 486 of 486 coins, no failed, no hole | the 00:50 run takes what failed; read back up to 24 days | Telegram: the daily message; "prices late" by 09:00 WIB |
| Binance and TradingView streams -> asset-derivative-feed -> Postgres, Redis | each 5 minutes, +12 to +70 s; the running candle at most 1 s | 13 rounds in every hour since 28 Dec (one restart, 30 Dec 07:08); 4 lost lines, reopened | fills back 5 days; taker figures stay empty until Binance's file | Telegram after 2 min (Binance), 20 min (readings), 15 min (database), 5 min (service gone) |
| Binance's files of the day before | spot 02:47 to 03:47; futures 08:47 | 29 and 30 Dec: 0 % off for close, volume, taker | waited for, asked again 30 days | log only |
| TradingView -> asset-redis-worker -> Redis (5-minute prices) | seconds | 486 of 486 ready; 30 reconnects since 27 Dec 08:12, 2 s each; nightly check 0 candles missing of about 200,000, 28 to 30 Dec | reads 75 h again at each connect | Telegram after 60 s for all, 15 min for an exchange. NOT for one coin |
| asset-publisher -> bucket | cron minute 35 (starts :35 to :39) | the day's files complete at 01:07, 01:08, 01:10, 01:11, 01:12 on 26 to 30 Dec, a coin at a time from 00:38; corrections 03:3x, 04:3x, 09:3x; one run skipped for the loader (27 Dec 21:37); one run cut off by an installation (30 Dec 05:58 to 06:00), made good at 06:06 | next hour | Telegram: late after 3 h, failed |
| terminal-api, edge-bff -> page | on opening; again after 12 h | see "the first use" | tries after 4, 15, 60 s, then not again | nobody |
| Redis -> edge-bff -> page | stream; contracts every 10 s | see below | stream asked again after 30 s | the pill |

## Findings
See the final message for the ranking; the evidence of each:

### F1 a page opened after the futures service died says "Live" for ever
stall3.mjs, stall3.log, stall3_8428.png. Server: `at` null (edge-bff's answer once the heartbeat key, which lives 60 s, is gone: live_prices.py `derivatives` -> _int_or_none(None)), rows end at 09:09 UTC. Page opened 09:23:19, read 09:26:54:
pill "Live, 16:26 WIB" green, no title, no warning. HYPE Funding 1h -17.2 % (coloured) where the healthy page beside it had -15.9 %; OI change -9.18 % for -8.15 %; BTC OI change -14.77 % for -14.57 %. 5m and 15m cells: a dash, no reason given.
Same with /live/derivatives answering 503 from the start (stall.json E_503): 14 minutes, "Live", every futures cell a dash.
Cause: L feed.ts:106 `if (a.at) this.heard = ...`; S index.ts:81 `deaf = !!heard && ...`: never heard counts as fine.

### F2 one coin stops and the page says "Live"
stall.mjs, stall.json. B: only HYPE's prices stop at 09:06:21; 13 minutes later "Live, 16:19 WIB", HYPE's prices, RSI, EMA unchanged, its 15m column still of the 09:00 candle ($164.69K where the others began a new one at 09:15).
C: only HYPE's contract rows stop at 09:04:59 while the service lives: 14 minutes later "Live"; Short Accounts, Funding (-17.2 %, coloured), OI change (-9.18 %) unchanged; the healthy pages had -16.1 % and -8.62 %. It ends only with the candle: an hour at 1h, 4 hours at 4h, a day at 1D.
Cause: S frame.ts:27 `priced` is the newest candle of ANY coin; `heard` is the service's heartbeat; L derivativeRows `lay`:113 measures "old" against the coin's own newest row, so a coin whose every row stops is never old. About.live is made (S sheet.ts about) and shown nowhere.
Not seen in production in the days read (refused=0, unanswered=0).

### F3 the page does not read what the server already says
edge-bff sends every 15 s `ping {worker, live}`, and `worker: null` when nothing was written for 90 s (live_prices.py AssetHub.read_worker, ERRORS M1523). L door.ts:42 reads only snapshot, bars, end. The Terminal reads it and also closes a stream silent for 50 s (terminal/src/data/liveFeed.ts SILENT_MS); the board has neither.
A stream that hangs (stall.json A): "Live" for 362 s, then "Prices late, last 16:05 WIB", and the stream is never asked for again while the tab stays open (1 stream asked in 14 min).

### F4 "EDGE tries again" when it does not
stall.json G: CVX's files failed for 120 s and were back at 123 s; at 838 s the row is still all dashes under "The history of CVX could not be read. EDGE tries again." Tries: 0, 4, 19, 79 s; the next is after 12 hours. L feed.ts:62 (AGAIN_MS), S table.ts:36, 54, index.ts detail.

### F5 the session ends
stall.json F, stall2.log F2. "Live" for 3 min, "Futures late" at 181 s, "Prices late" at 362 s after the end; nothing says that you are signed out. Signed in again elsewhere: the futures resume, the prices do not until another tab is opened and left (stall2.log). L door.ts:42 (`signed_out` -> null: never again), feed.ts listen.

### F6 a file with the day's candles but not the day's contract rows
Reached with the real publisher on a scratch PostgreSQL (yt/test_year.py test_the_feed_stopped_before_midnight): contract rows end 23:00, next run writes a short file whose candles end 30 Dec 23:55 and contract 29 Dec 23:55, `through` 30 Dec 00:00.
On the page's own engine (sim2.mjs scenario 4): that day's contract cells are empty in every timeframe and what is counted over days is wrong: longs at a loss 734,935 for 6,729,046, with no word (hole said false). It lasts until the page reads its files again, up to 12 h.
Cause: apps/asset-publisher/board.py:24 (CANDLES_SQL has no upper end) and L coin.ts:55 begin(), :78 reach(): `from` is taken from the candles alone. Never happened in the days read.

### F7 quiet coins
The page draws on price candles. CVX had no spot trade in 17.1 % of the 5-minute slots of the last 3 days (longest run 30 minutes), DATA 5.7 %, XMR 4.4 %, RAY 2.0 %: then the 5m cell "now" is of the last candle that traded, and futures trades in between are not shown until the next spot trade (gaps.py).
Also CVX's and XMR's last 5-minute candle of the 29th was not 23:55, so begin() takes a whole day more from the live service: one `since` for all coins (feed.ts:92), so each opening reads a day more of all eleven. Right, only heavier (sim 5: 0 off).

### F8 yesterday's open-interest figures are revised once, at about 16:37 WIB
Live open interest is TradingView's; Binance's own file replaces it the next day. first/ against files/ (BTC, XMR, CVX, 29 Dec; corr.ts, page's own engine): taker flow, liquidations, funding, prices 0 changed. OI Flow at 1h: mean gap 0 to 21 % of its size, one candle -1.001 live, -0.407 after (CVX);
Trap 15m: most 1.35 points, XMR 3 of 26 coloured candles another colour; OI change 1h: mean gap 1 to 4 %, no colour changed. No time shift between the two sources (best match at shift 0). Nothing on the page says today's are provisional.

## The first use on the beta (item 6)
http rows of edge-bff, 08:45 to 09:25. Worker fetched 08:54:46.6; 11 bundle requests 08:54:47.3 to 47.5, all 200, 157 to 348 ms. Then eight streams one after the other between 08:54:49.9 and 08:54:59.2 (0.3 to 2.8 s each, 56 + 186 + 249 + 387 + 456 + 594 + 181 KB), the last held 12.4 s (733 KB): the stream is made again each time another coin's files arrive (feed.ts soon(), 250 ms), 2.84 MB for what one stream gives in 0.7. The last file came about 12.5 s after the tab opened (sandbox: 2 s). 5 contract questions in the first 20 s.
Then 08:57:04 to 08:57:16, 08:57:44 to 08:57:54, 08:57:54 to 08:58:09: a new stream at each return to the tab, 10 to 18 KB. All 200, no 429, 503. After 08:58:09 no contract question: nothing is asked while it is hidden, as designed.
No stream of the tab lived long enough to see the 10-minute renewal; charts' streams of the same route do (600,016 to 600,033 ms). The rows carry no query string, so streams of 08:53 to 08:54:35 cannot be told from the Terminal's.

## The 09:37 run, watched
Planning 09:37:18, published 09:38:18, 10 coins (not RAY: its file of the 29th had not come). BTC, XMR and CVX read again (first/ holds the files before): agg2.py 0 off, same end, same candles; the top traders of the 29th now there.

## Checked and right
- 11 short files: sha256, size and key equal the manifest; through 30 Dec 00:00 UTC for all; no duplicate, no hole in any contract timeframe; candle holes only where the coin did not trade; last candle right in each timeframe; no null but `tp` of the last day (Binance's file of the 29th was read at 08:47, after the 07:39 run), spot of coins without it, and the first 3 days of a contract.
- 108,931 figures of 15m, 1h, 4h and 1D of the last 3 days, summed again from the 5 minutes of the same file (agg.py): 0 off.
- 70,904 figures of BTC, CVX, XMR against the longer files (5m, 1h): 0 off.
- The seam (sim.mjs, the page's own Feed and Coin on made-up data, two coins): 4.8 million figures against the truth, 0 off: opened before the files land, at new year too; open from 30 Dec 08:45 to 2 Jan 12:00; files one and two days late; hidden 1 h, 13 h over midnight, 3 days; price files a day behind. No candle twice, missing or in part. Files three days late: a hole, and the page says so.
- The turn of the year with the real publisher (yt/test_year.py), nights of 30 Dec to 4 Jan: parts 2026-12/2027-01 (5m), 2026-10/2027-01 (15m), 2026-07/2027-01 (30m), 2026-01/2027-01 (1h), 2024-01 (4h); short file full (866, 496, 424, 406) and equal to the longer ones each night. The price table has its 2027 partition; the derivative tables have none to make.
- Open interest or the account ratio alone stops: the figure stays 15 to 20 minutes, then a dash (the limit by the code, OLD_STEPS; seen on the page: still there after 14 minutes).
- Server restart: new prices after 30.6 s. Tab hidden 90 s: 0 requests, first new price 0.5 s after.
