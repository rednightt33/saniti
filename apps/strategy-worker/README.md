# strategy-worker: which setup is a coin near to, right now (EXEC-STRATEGY-ENGINE)

A private service that reads each watched ticker's 5-minute candles and says, on every closed one, how near the ticker is to each trading setup of `setups.json`, its signals, and where a
trade's own prices end it. It computes only: it has no database, sends no message and knows no balance or person. edge-bff (`apps/edge-bff/app/strategy.py`) is its one caller: it stores the
signals and the paper trades, sizes them, holds the limits and the pause and tells Telegram. The page is `apps/edge-bff/strategy_monitor`. The figures in plain Indonesian: `STRATEGY_FORMULAS.md`.

**Deployed in `dev`** since 2026-12-27, for the beta alone (RAILWAY_CHANGELOG.md): "Deploy" below holds the steps of S3, each with the user's go.

The strategies of the AI traders on the same table (UD1120) are not judged here: their conditions are those of the asset-indicator-worker, whose `POST /v1/setups` answers in the shape of `/v1/exchange`; edge-bff asks both and makes one table of them.

## What it does

- **Candles** (`src/files.ts`, `src/live.ts`): the published 5m parts of the asset (one or two months) through terminal-api, and the live ones of `Redis-Assets`, joined by their links: the published ones win, and a hole
  takes nothing after it. Higher timeframes are summed from 5m on UTC days (`src/bars.ts`). Only closed candles are read; the running one gives a trade's entry price (its open does not change) and the price shown.
- **A reading** (`src/engine.ts`): everything is computed again from the candles whenever a closed one is new or was corrected, so a restart loses nothing. The stage at a candle never reads a later one (`tests/engine.test.ts`).
- **How near, the score** (`src/nearness.ts`): against the ticker's own last 30 days (UD961).
- **Trades** (`src/trades.ts`): the end of a trade is read from its stored prices alone, also when its signal is no longer found.

## A setup

What a setup needs before its first rule is written, the mistakes made so far and how it is known to be done: `SETUP_ONBOARDING.md` (repository root). Here are the steps.

One entry of `setups.json`; `src/setups.ts` checks it at the start and names what is wrong. Two kinds of condition (UD991): a **trigger** is met once and stays met, one after another; an **active** one (`"active": true`) must hold on the
signal's own candle and may stop holding before it. `order: "sequence"`: the first trigger opens the standby (`at_least` events, at most `gap` candles between two; `standby_hours` after the last), the other triggers follow in the order written.
Once they are all met, the signal is the first candle on which every active condition holds; it is waited for `wait_hours` after the last trigger, then the chain starts again (one trigger alone: after its newest event). A trigger counts by the close of its own candle: an hour that ended before the trigger in front of it is no answer to it. `order: "together"`: every condition is active. Two to ten conditions.
An example, B then C in order while A and D must be active: the setup `mixed` of `tests/made-up.ts`. A condition is one step, or `any` of several chains of steps. The kinds are the entries of `KINDS` (`src/kinds.ts`); a step may be met on the
candle that met the one before it only with `same_candle`, and before its turn only with `early` (the second trigger's). A setup that needs more candles than are always held (28 days at the start of a month: `HELD_DAYS`, each kind's
`history`, its hours of waiting) is refused at the start.

**A new setup or ticker** is data:
1. Measure it first on real candles of that ticker (`scripts/parity.ts` shows how). Merah A, C, D and E are measured on HYPE alone; an early version of the red-dot idea lost money on ten other coins.
2. Add the setup, or the ticker under `watch`. A changed rule of a setup raises its `version`: stored signals name theirs.
3. `npm test`; `python3 scripts/strategy_formulas_doc.py --write` and its explanation. The page needs nothing: its row is one bar of the setup's own steps, whatever their number and kind (`strategy_monitor/src/steps.ts`; look check part `kinds`).
4. A new kind is one function in `KINDS` with its words (the indicator's name, three letters for a narrow bar, what it waits for; `reads`, the key of the indicator it computes, gives the page its whole name from the Terminal's list; a name that could be read as another indicator of that list, as "Stochastic" for Stochastic RSI, fails `tests/engine.test.ts`, ERRORS M1569), its distance, `holds` when it can be the first trigger, the candles it needs (`history`), and its tests, in both directions.

**A strategy of an AI trader** (UD1120; the user 2026-12-31: "Untuk sekarang kalau mau nambah strategi, lewat AI kamu secara manual OK, nnt buat saja prosedurnya"). The user names it, or asks which; an agent adds it, with the user's go for that strategy and its coins. It is data: no deploy.
Each step is `scripts/strategy/ai_strategy.sh '<params>' <log>` from the repository root (a job on orc-test-runner that uses edge-bff's own rules, `app/strategy_added.py`):
1. `{"mode": "SHOW", "trader": "claude-1", "name": "tembus_20hari_ramai"}`: what EDGE counted of the newest version on every coin, one nobody counted yet included. The name is the one its AI gave it (`ai_trader.strategy.name`; the page writes it with spaces).
2. Show the user the coins with trades, won, average win, average loss, a trade, its 95% range and the profit factor, and which are Strong or Enough (`STRATEGY_FORMULAS.md` section 9); say so when the average win is under twice the average loss. The user picks the coins and the name on the table (18 letters at most).
3. `{"mode": "ADD", "trader": ..., "name": ..., "version": <the one shown>, "coins": ["ETH"], "title": "..."}`. It is refused, with the reason, on a coin with fewer than 5 trades, past 60 rows on the table, for a rule that goes in by a waiting order or whose stop or target follows a line, or when its AI has written another version since.
   The last lines say what the engine makes of it: every coin judged, none that "cannot be judged".
4. Look at the page: its rows stand within a minute. It opens Paper trades at 2% risk; the user changes that, or makes it signals only, in Trading settings.
5. Record it: EXEC.md EXEC-STRATEGY-ENGINE (the user's words, coins, figures) and DATABASE_CHANGELOG.md (a row of `edge_bff.strategy_added`).

Other coins or another name: ADD again with the version that stands there. The AI's newer version: `{"mode": "REMOVE", "setup": "ai_354"}` (open trades keep their stop and target), then ADD. What stands there: `{"mode": "LIST"}`.
The page's own way ("+ Setups" on the AI Trader tab, mockup v13) is built and shut (`strategy_added.WINDOW`) until its phase comes (FUTURE_PLAN.md).

**A strategy from a file** (UD1170, the user 2027-01-01, with ten of their own research for HYPE): `scripts/strategy/rules/rp_<number>.json` holds `setup` (`rp_` and the number), `trader` and `name` (whose, and what the research calls it), `version`, `title` (18 letters at most), `remark` (what the page writes beside it, 60 at most), `hold_hours`, `coins` and
`entry`, a rule as `apps/asset-indicator-worker/src/alarm.ts` reads it (`side`, `timeframe`, `conditions`, `setup`, `stop_atr`, `target_atr`, `risk_pct`, `one_at_a_time`: `strategy`, one trade of it a coin, or `coin`, one of all its trader's); `hold_hours` from 1 to 720. No key stands twice in one place. What may stand on the table and with what risk is the user's to say.
1. Write the file; `cd apps/asset-indicator-worker && node ... --test tests/setups.test.ts` reads every one of them, and where the research hands in candles and trades, `verification/strategy_monitor/rp/match.ts` has to find the same trades. A rule that needs what the engine does not have is a change of the engine, deployed before the rows: edge-bff takes no row whose
   rule uses a field the running engine does not name (`fields` of `POST /v1/setups`; the row says it cannot be judged).
2. `scripts/strategy/ai_strategy.sh '{"mode": "SHOW_OWN", "files": ["rp_1"]}' <log>`: what EDGE counts of it on its coins. Show the user its figures as in step 2 above.
3. `{"mode": "ADD_OWN", "files": ["rp_1"]}`: counted again and put on the table. A number stands for one rule for good: a rule that changes takes the next free number and its next `version`, after `{"mode": "REMOVE", "setup": "rp_1"}`. Its title, remark and coins may change under the same number.
4. Look at the page, and record it as above.

**What stands beside a strategy** (UD1177): its one sentence is `apps/edge-bff/catalog/strategy_about.json` (a strategy of an AI trader under `ai:<its AI's name for it>`, so a new version keeps it); its tab Thesis is `catalog/strategy_thesis.json`, for the user's own research alone, and stands where a text is. The ways out are never written there: the page makes them from the rule.
Its tab Stats needs its trades on past candles in `edge_bff.strategy_past`, one row for each strategy, version and coin: ADD and ADD_OWN write it themselves. `{"mode": "PAST", "dry": true}` counts every strategy on the table and prints it beside the figures the table shows; without `dry` it is written (`"setups": ["rp_1"]` for some). The asset-indicator-worker has to tell how a trade ended
(`ends`, below the version of UD1177 it does not and the job says so). Merah is of the other engine: `scripts/past.ts` counts it on a file of KuCoin candles, and `scripts/strategy/ai_strategy.sh '{"mode": "PAST_FILE", "files": ["merah"]}' <log> <folder>` writes `<folder>/merah.json`.

**A stop or a target a person moved** (UD1179): `POST /api/strategy/v1/levels` `{id, stop, target}` of an open paper trade. The engines know nothing of it: edge-bff asks the same trade once under each pair of levels it has had, each from the candle it holds from (`strategy.py` `legs_of`, `asks_of`, `answer_of`), and once more as the rule alone has it (`r<number>`).
`edge_bff.strategy_trades` keeps the levels of the rule; `strategy_moves` holds what they were moved to; `strategy_rule_trades` holds the rule's own trade wherever the two part. A new check of whether Paper takes a signal (`Keeper.skip`, `Keeper.passed`) reads its trades from `world` (`REAL` or `RULED`) and never from the table itself, or Original is not what it says any more:
`tests/test_strategy_moves.py` `test_original_is_paper_as_if_nobody_had_moved_anything` walks the same market twice and fails.

An edge-bff from before UD1170 is put back only when no `rp_` trade runs (`edge_bff.strategy_trades`, status entering or open): it knows `ai_` alone as added, and nobody would watch the stop of the others.

A ticker whose market closes (an IDX stock) is refused with the reason: a standby in hours has no meaning there yet.

## Routes

JSON; every route except `/health` needs `x-strategy-worker-key`.

| Route | Body | Answer |
|---|---|---|
| `GET /health` | | the sources, and per ticker its candles, the newest one's age, a hole, an error, the time of a reading, the memory |
| `POST /v1/exchange` | `{since, trades: [{id, ticker, setup, version, signal_t, extreme, atr, held}]}` | `{tickers, rows, signals, trades: [{id, entry?, end?}], setups}` |
| `POST /v1/bars` | `{ticker, to}` | 28 days of candles, ending at `to` or now |
| `POST /v1/chart` | `{ticker, setup, to, trade?}` | the panes, their strips, the marks and the levels over them; no setting of EDGE Volatile (UD666). `trade: true`: of a setup that is watched no longer the candles alone |

## Configuration

`STRATEGY_WORKER_KEY`, `TERMINAL_URL`, `TERMINAL_PROXY_KEY`, `STRATEGY_FILE_ORIGIN`, `ASSET_REDIS_URL` (the read-only user), optional `PORT`, `STRATEGY_TICK_SECONDS` (5) and `STRATEGY_REFRESH_SECONDS` (300): `src/config.ts`. edge-bff:
`STRATEGY_WORKER_URL` and `STRATEGY_WORKER_KEY`, on the beta alone.

## Run and test

- `npm test`: the engine against the research script's own reading on made-up markets, no look-ahead, 30 days against the whole history, two setups from data alone, a price over 80,000 and one under 0.001, holes, a silent source, a restart, the API.
- `node --import ../backtest-worker/loader/register.mjs scripts/parity.ts <candles.json>`: real candles against `HYPEUSDT_STRATEGIES.md` 8.1. On 2026-12-27, KuCoin: 50, 99, 73 and 31 trades and $194.02, $182.28, $189.45, $186.58, all equal to the document.
- With edge-bff and its database: `apps/edge-bff/tests/test_strategy.py`; with the shell and the page in a browser: `tests/test_strategy_browser.py`; the page alone: `strategy_monitor/tests/look/check.mjs`.

## What it costs

Measured 2026-12-27 in a sandbox, 61 days of one ticker's candles, four setups: 80 ms of a processor per closed candle (288 a day) and 154 MB of memory. The heap is capped at 256 MB (`Dockerfile`). On Railway the first minutes: 165 MB, 290 ms for a reading.

## Deploy

Service `strategy-worker` (`33442a6f-d6a7-40da-8e9e-e7f21c69d03f`) since 2026-12-27, private network only, one replica, `/health`, never asleep, the beta alone. Not connected to GitHub: after the user's confirmation, from a commit that contains the latest `origin/main`, run `apps/strategy-worker/deploy.sh`
from the repository root. Then `verification/strategy_monitor/s3/run_check.sh <log>`: its answer for HYPE against the same reading over Postgres-Assets' own candles (VERDICT PASS). Its variables are references but its own key and the plain addresses (RAILWAY_CHANGELOG.md 2026-12-27); the terminal-api account is migration
`20261227_110`. Taking a setup or a ticker out of `setups.json`: first let its open paper trades end (Trades tab), since a trade of a ticker the engine no longer reads cannot be followed (edge-bff logs `strategy_trade_unfollowed`); a signal not bought yet is written as "setup taken off". Before the live site gets the tab: a service of its own or this one locked to `live` (LIVE_PROMOTION.md section 1b; `scripts/engine_lock.py` lists it under `OWN`).
