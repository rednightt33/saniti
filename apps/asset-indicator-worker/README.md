# asset-indicator-worker: every EDGE indicator of a coin, per timeframe, right now (EXEC-AI-TRADER stage 1)

A private service that holds, for every coin with a perpetual contract, a **sheet**: each indicator of the Terminal's two registries but the chart patterns (I01-I67 and DV01-DV17) on 5m, 15m, 1h, 4h and 1D, read on closed
candles and set beside the coin's own last 30 days. It is what an AI trader reads before it decides; nothing in it decides. It has no database, places no order and calls no model.

**Deployed in `dev`** since 2026-12-27 (RAILWAY_CHANGELOG.md): private, `asset-indicator-worker.railway.internal:8080`. The `ai-gateway` and the `ai-trader-engine` ask it. "Deploy" below holds how it was put there.

## What it does

- **Which coins** (`src/server.ts`, `src/live.ts` `withContract`): every asset of the door that trades all day and has recorded 5 minutes of a contract in Redis-Assets, asked once an hour. A new coin joins by itself.
- **Which indicators** (`src/catalog.ts`): the registries' but the chart patterns (`LEFT_OUT`; the user 2026-12-28: "pattern scan kita takeout dulu entirely"), 84, with the Terminal's defaults and its two that follow the candles (the anchor of VWAP, the candles of a year). A new indicator of a registry is in the next sheet; a new output of a
  contract's indicator that nobody described is read as a figure and fails `tests/catalog.test.ts` until it is.
- **The values** (`src/compute.ts`): the Terminal's own formulas, called as its page calls them, on the files a chart opens with (`src/files.ts`) and the live candles laid over them by the page's rules (`src/live.ts`;
  the contract by `terminal/src/data/derivativeRows.ts`, the pure part of the page's module). A formula that fails is named in the sheet and empties only itself.
- **A reading** (`src/read.ts`): the value and the one before it, its rank in the window (30 days, at least 180 candles; equal values counted half), how many candles in a row it has risen or fallen, the last guide it crossed. A price level is
  read by how far the price stands from it, a running sum by its change over 20 candles, a state by how long it has stood, a flag by how long ago it was on. A line that never moves in the window is a setting and is left out.
- **Beside its own last candles** (`src/relative.ts`; the user 2026-12-28: "bukan hanya value raw indikator, tapi relativitivtynya juga"): every figure with the average of its last 20, how many standard deviations it stands from the mean of its last 100, and its percentile among them, by the chart's own rule for a Reference line
  (`terminal/src/app/lab/deriv/formulas.ts` `measure`; `tests/relative.test.ts` holds them equal). The windows and the line are the registry's defaults (300 for Funding, Liquidations, Long/Short, Trap and Absorption) and nobody can change them; a figure outside the line its chart draws is named as such.
- **What the contract's indicators mean** (`src/means.ts`): what each measures, what high and low mean, and what it is counted from; a new one without an entry fails `tests/catalog.test.ts`.
- **Alarms** (`src/alarm.ts`): conditions on any output, judged at the close of a candle. One rule for the candle that just closed and for every one of the past, so a rehearsal counts what will ring. Every close is judged in turn, the last six also for a reader that was away. A condition may read a longer timeframe or another coin (`placeOf`): the last candle that had closed by then; a crossing there stays true until that timeframe's next close. A close is judged once every candle its conditions read has come; a coin that did not trade is waited for 120 seconds. While the live candles have a hole nothing is judged. The figure beside a condition may be another coin's (`than.ticker`), read at the candle that opened at the same moment; where that coin has none there is no number. The hour and the day of the week are no condition (the user 2026-12-30): they are only shown.
- **A figure that is missing** (ERRORS M1744): a rule is judged on the numbers of its own candle. Where one is not there the close says `known: false`, unless another condition is false anyway: the rule stands as it stood, live and in every count of the past. The sheet goes on showing the last value with its age, and marks it `missing`.
- **The contract once a candle** (`src/room.ts` `lay`): its open interest and accounts follow its price by up to 70 seconds (`apps/asset-derivative-feed`), so its newest 5 minutes count when they are whole, or after 120 seconds; until then its readings are those of the candle before, and the frame says until when they reach. Before, each candle was computed three times.
  A computation lets the server answer every 25 ms: the longest silence of a close went from 1.9 to 0.27 seconds, and a five-minute cycle of 11 coins from 18.7 to 14.4 seconds of processor (a sandbox, 2026-12-28, the user: "ya").
- **Late and old** (`src/room.ts` `clock`): each frame says when its candle closed and whether it is fresh, the contract apart from the candles; a pair nobody traded has no candle and is not late (`quiet`; ERRORS M1713): it is told so where another coin has a newer candle, the coin's contract goes on, and the contract's feed knows of no trade on spot; a reading that is behind says by how many candles. A candle whose last 5 minutes of the contract have not
  come is not summed from the others.
- **What stands out** (`src/sheet.ts`): the figures in the outer 2 % of their window, and of each indicator the most telling flag that began in the last 2 candles, or ended. Only an indicator's own figure stands there (`src/catalog.ts` `aside`, from the registry's order and its word for an output): bands and slow averages drawn beside it were "unusual" on up to 60 % of all
  candles. Now an indicator is named on 6 % of them (it was 9 %; BTC, ETH and PUMP, 2026-12-28), and one family stands there together: the text says so. An amount written below zero is ranked by its size.

Two indicators are not read per candle: DV12 (Futures & Spot Loaders) counts a period and stands above the sheet for 7 and 30 days, DV17 draws the large ones of DV16. DV20 (Exhaustion) and DV21 (Breakout Quality) count figures that stand in the sheet by themselves and are not told a second time. Average Daily Range (I34) stands in the daily frame alone.

## Routes

GET but the two of the alarms; every route except `/health` needs `x-indicator-worker-key`. `as=text` answers in words, for a model.

| Route | Answer |
|---|---|
| `/health` | the sources, and per coin and timeframe the candles, their age, a hole, the time of a computation, the formulas that failed; the memory |
| `/v1/catalog` | the indicators and how each output is read; `marks`: the conditions EDGE itself calls unusual (`MARKS`), from which the AI traders' gateway knows an extreme |
| `/v1/became?tickers=A,B&tf=15m` | what became very unusual at the newest close of each coin and was not at the one before (`src/sheet.ts` `became`): an indicator's own figure 3 deviations or past percentile 99 or 1 of its own last candles, or a flag that marks an extreme; `waits` while the contract of that close is not there. What calls an AI trader for a coin it holds |
| `/v1/map[?as=text]` | every coin: its changes, what stands out per timeframe, and `heard_at`, the end of the newest 5 minutes anything of it came for (a coin nobody trades has no candle, and is not late) |
| `/v1/price?ticker=CRYPTO:BTC` | the price of this moment, read anew from Redis: that of a sheet is as old as the candle or the contract's figure that came last. The engine goes in at it |
| `/v1/sheet?ticker=CRYPTO:BTC[&tf=1h,4h][&as=text]` | the whole sheet |
| `/v1/unusual?tf=15m` | what can stand outside its own habit (`MARKS` of `src/catalog.ts`, made from the catalog: its flags, its reference lines, the two ends of a figure with none), how often it begins on a day over all coins (counted once a day, a timeframe at a time and behind the rehearsals, from the start on; none until then) and the coins it is so for now |
| `POST /v1/check` `{alarms}` | at most 200 alarms at the newest close of each of their coins that can be judged, and at those since `after`: true or not, which conditions, the numbers they compare; `waits`: a later close is on its way (`ai-trader-engine`, every 10 seconds) |
| `POST /v1/rehearse` `{alarm, quiet_seconds}` | how often it would have rung in the candles held, by coin and by day (`ai-gateway`); one at a time |
| `/v1/history?ticker=&tf=&keys=[&candles=]` | every candle held with up to 12 indicators at their close, as columns, for a test of an idea on the past (the `ai-gateway`). Where older candles than those held exist the first 1,500 are left out: a formula that began there does not have the chart's value yet. An output known only a day later (the top traders) is not in it |
| `/v1/past?ticker=&tf=[&keys=][&since=&until=]` | the published past as compressed CSV, for a test of an idea (the `ai-gateway`): the files of a chart, 15m of months, 1h of up to two years, 4h of six, 1D of all there is, until the last published day. With `since` (and `until`, days) the older files too, from where price and contract are both there (`/health` `reach`), read from 1,500 candles or 30 days before it, so that the first value is settled; at most 105,408 candles a file (a year of 5m, three of 15m; measured 2026-12-30 with all 82 indicators under the heap of the Dockerfile: 106,000 in 30 s, 585 MB at its peak; 245,000 end it). 61,000 hours of BTC with 6 indicators: 1.7 s, 293 MB, 3.7 MB. `src/past.ts` runs as a process of its own, one at a time: what it takes is given back, and the sheets and alarms do not wait. 17,500 candles with 12 indicators: 0.8 s of processor, 235 MB at its peak, 2 MB (a sandbox, 2026-12-29). All 82 at once: 5.5 s, 378 MB, one question where parts of twelve were seven (about 11 s together). `/health` says per timeframe how many candles it gives (`past`) |
| `POST /v1/replay` `{ticker, timeframe, rules: [{id, entry, hours}], cost_pct, least_reward}` | what entry rules (at most 40, all of that timeframe) would have made on every candle there is of a coin: `{rules: [{id, since, until, fine, trades: [[when, percent]]} or {id, error}]}` (`src/replay.ts`). With `grid: {stops, times}` (in ATR, and targets in times the stop) also `grid`: of each trade what every pair of them made in R after costs on the same entry, and last the rule's own. An entry with `enter: {line?, away_atr?, within}` goes in by an order at that line, or so many ATR from the close, on the first candle that touches it within so many candles; `signals` then says how often its moment came. From `fine` on, where the coin's 5-minute candles begin, a trade is followed as live: in 5 minutes after the close, out on 5-minute candles; before that in at the close itself. Judged by the function that judges the alarms live; for the statistics beside an AI's own (`ai-trader-engine`). A process of its own, in one queue with `/v1/past`: 503 `NOT_COUNTED` when it fails, `BUSY` or 404 `STARTING` when it should be asked again |
| `/v1/then?ticker=&at=&tf=` | every reading of a coin as it stood at a moment of the weeks held, from the candles before it alone (the `ai-trader-engine`, of trades that ended) |
| `POST /v1/setups` `{rules: [{id, version, name, coins, entry, hours}], trades, since}` | the AI traders' strategies its owner put on the Setups table of the Strategy Monitor (`edge-bff`, every few seconds; EXEC-STRATEGY-ENGINE UD1120, `src/setups.ts`): of each on each coin how near its conditions are, its score of the last 24 hours, the signals of the closes since `since`, and where the prices ended the running paper trades. At most 60 rules of 20 coins; `errors` names a rule that cannot be read on a coin, the others stand. The strategy-worker's `/v1/exchange` has the same shape |
| `POST /v1/setups/bars` `{ticker, to}`, `POST /v1/setups/chart` `{rule, ticker, to, trade}` | the 5-minute candles of a coin, and the panes, lines, levels and marks of such a rule on it |

**What a condition of an alarm can say** (`src/alarm.ts`; since 2026-12-29 the entry rule of an AI trader's strategy is such an alarm). A figure now, against a level, its average, its deviations or its percentile. Or as it stands: over its last candles (`over`: change, the same in percent, sum, mean, min, max, place; that too may stand beside its own past, so that six candles of liquidations above their 90th percentile are an anomaly an AI counts itself), against another figure (`than`: some candles `before`, or at the candle of the setup, or so many before that one), true at any or at several of the last candles (`within`, `times`), or in the place of another (`or`; `by` says which of them was true). `setup` holds what had to be true first, all of it at one candle, on one of those before; it may have a `setup` of its own, so that a flush, the bounce after it and the failure of that are one rule. One judge reads them for the close that just came and for every close of the past, so what a rehearsal counts is what rings; it counts from the first close where all the rule looks back over is held. As many values of the outputs an alarm reads as it looks back over (`reach`) stay in memory beside the sheet, and an answer is kept until a figure changes: a hundred rules on two coins take 3 ms a question and 1 MB. Replayed over 60 days (`verification/ai_trader/signals/`), 232 of 232 entries of eight strategies in use rang at their own candle; the alarms the AIs had set by hand rang on time for 82 of 236.

## Configuration

`INDICATOR_WORKER_KEY`, `TERMINAL_URL`, `TERMINAL_PROXY_KEY`, `INDICATOR_FILE_ORIGIN`, `ASSET_REDIS_URL` (the read-only user), optional `PORT`, `INDICATOR_TICK_SECONDS` (5) and `INDICATOR_REFRESH_SECONDS` (300): `src/config.ts`.

## How much history

A sheet keeps its window and 3,000 candles before it. Measured 2026-12-28 on Binance's BTC, HYPE and PEPE in all five timeframes: from 1,500 candles on, every output was that of the whole history (up to 17,856 candles) to 1 in a million, but the
sums and indexes that count from the first candle (OBV, PVT, ADL, CVD, NVI, PVI), which is why those are read by their change. `tests/history.test.ts` holds it.

## Tests

`npm test` (72): the catalog against the registries, the readings, the independence of the history and of the price's unit, the joins, and the service end to end on made-up terminal-api, bucket and Redis (a late contract, a corrected candle, Redis
gone or refusing, files gone or damaged, a coin that joins later, the key, wrong questions).

Outside them, 2026-12-28, by the author: 17 values (RSI, EMA, SMA, MACD, ATR, Bollinger, Stochastic, CCI, ADX, MFI, CMF, Williams %R, Historical Volatility, open interest, net taker volume, long accounts) against an own calculation in Python on real candles of three coins,
15m, 1h and 4h, 50 candles each: equal to 1 in 10^11. **Not done**: against the chart on the beta with the live data (after the deploy), funding rate and liquidations on real data (Binance's public files have neither for these days).

## What it costs

The replay of entry rules (measured 2026-12-30 on dev's files, `verification/ai_trader/replay/`): about 5 s of processor to read one coin and timeframe with its indicators and 0.2 to 2.5 s a rule, up to 570 MB while it runs (19 rules on 70,000 hours of BTC), given back when it ends. 108 strategies once a day and 120 changed ones a day: about $1.4 a month. What it reads from the bucket is free.

The Setups table's strategies (`src/setups.ts`, measured 2026-12-31 in a sandbox): 1 to 2 MB of heap for 15 rows and 3 MB for 60, the most it takes (`MOST_ROWS`; edge-bff refuses to add more); 0.9 to 2 s of processor for 15 rows when it starts, 8 to 19 ms for a question between two closes. Nothing is computed where no rule is asked for. What is held of a coin and timeframe is held once for all rules, the outputs they read alone and as bare numbers; before (ERRORS M1872) some fifty rows of real rules ended the process under the heap below. What of a rule is judged is `src/alarm.ts`, as live and as in the replay: `tests/setups.test.ts` holds a signal and a trade of the table equal to those of the replay.

On Railway with 11 coins (2026-12-27, the 13 minutes from 22:02 UTC): 296 MB on average (238 to 368) and 0.11 of a processor, about $5 a month (RAM $10 per GB, processor $20 per vCPU and month); the version before took 518 MB and 0.13, about $7.5.

The comparisons and the alarms (measured 2026-12-28 in a sandbox, `verification/ai_trader/alarms/load.ts`): 100 alarms of five conditions on 11 coins take 5.4 ms a question, 0.05% of a processor at one every 10 seconds, whoever sets them, for they read figures that are there already; setting one takes 0.3 to 2 seconds of processor, once.

**Leaner since 2026-12-28** (the user: "setuju dengan penghematan, pattern scan kita takeout dulu entirely"). Side by side with the version before, 11 coins, a sandbox: 592 to 307 MB on average, 12.6 to 9.0 s of processor per 5-minute candle. What it took:
- The contract's rows were two thirds of all that is kept: they are held as columns of numbers and laid out as rows only for a timeframe whose contract changed (`src/room.ts` `pack`, `rowsOf`, `contractMark`).
- An indicator is read as soon as it is computed and its values let go (`src/compute.ts` `read`): half of the processor went to clearing memory that held all of them at once.
- The chart patterns are out: 40 % of the time of the formulas.
- The heap is capped at 256 MB and cleared by one thread (`Dockerfile`). The version before dies under that cap. 77 MB of it is kept with 11 coins, 6.5 MB a coin: room for about 20 (measured 2026-12-28: at 25 a close takes over a minute, at 30 the process dies), so no more than 20 join (`MOST_COINS`); those left out are named in the log and in `/health`.

Every other piece of the sheets is the same: 13,113 at nine moments of a moving market, none differs.

## Deploy

A new private service in `dev`, not connected to GitHub. Each step with the user's confirmation:
1. A service account of terminal-api: a migration as `20261227_110_terminal_strategy_worker_account.sql` (`asset-indicator-worker@terminal.local`) and `TERMINAL_SERVICE_KEY_ASSET_INDICATOR_WORKER` on terminal-api, which redeploys it. It must be an unlimited caller: the contract's files are answered to no other.
2. The service with its variables (its own key; the others as references), then `apps/asset-indicator-worker/deploy.sh` from a commit that contains the latest `origin/main`.
3. `verification/ai_trader/stage1/run_check.sh <log>`: its figures against the same formulas over the database's rows. Again after every deploy.
4. `.railway/railway.ts`, PROJECT_CONTEXT.md and RAILWAY_CHANGELOG.md. `scripts/engine_lock.py` lists it as the beta's own: since UD1120 (2026-12-31) the beta's edge-bff asks it for the strategies on the Setups table, and the live site does not.
