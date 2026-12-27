# EDGE backtest — contract and execution rules (schema_version 1)

Source of the types: `src/core/contract.ts`. This file states the rules the types cannot carry. Decisions taken for
the user on 2026-10-26 (they approved steps 1–5 and asked me to decide open points and report them) are marked
**[D-…]**; the list with the alternatives is in section 12, where the decisions the lead took during the review rounds
are marked (lead). User N's change of 2026-10-27 (a portfolio backtests up to 12 stocks the user picks, by searching or
by filtering on sector, industry and the other classifications) is recorded as PF1–PF8; its stock picker is the one
approved departure from the page's 1:1 rule (section 10).

## 1. Parts and ownership

| Part | Path | Owns |
|---|---|---|
| Shared core (pure TS, no DOM, no Node API) | `apps/edge-bff/backtest/src/core/` | registry + parameter validation (`registry.ts`), conditions (`conditions.ts`), signals, ranking, calendar and portfolio exclusions (`signals.ts`), broker flow (`flow.ts`), contract (`contract.ts`), page catalog and templates (`catalog.ts`), data-file decoding (`datafile.ts`), engine (`engine.ts`), statistics and robustness (`stats.ts`, `robustness.ts`), result assembly (`ledger.ts`, `result.ts`), hashes (`hash.ts`), the 20 candlestick patterns (`candles.ts` evaluating `candle-registry.json`; EXEC-SCREENER-FLOW-CANDLES P6: used by the Screener, not offered by the Backtest yet, so no request reads them) |
| Indicator formulas | `apps/edge-bff/terminal/src/calc/indicators.ts`, I61-I68 in `calc/edgeIndicators.ts` beside it, the lab ones in `apps/edge-bff/terminal/src/lab/index.ts` | one function per registry indicator (the released ones in the Terminal module, K1 = C; the lab ones registered by the workers' '@edge-lab'); never copied |
| Worker (Node 22, private) | `apps/backtest-worker/` | HTTP service, request checks, terminal-api client, cache, job runner (worker_threads), catalog endpoint |
| edge-bff (Python) | `apps/edge-bff/app/` | public API `/api/v1/backtests…`, job tables, queue loop, trials, result storage, `/backtest` route |
| Page (Vite + TS) | `apps/edge-bff/backtest/` | UI 1:1 with `backtest.html` (the portfolio stock picker aside, PF7), preview signals, rendering, CSV export |

The worker has **no** Postgres or bucket credentials. It reads market data only through terminal-api (`/bundle` and
the presigned file URLs it returns, `/manifest/{ticker}`, `/reference/{tickers|brokers}`). ORC and `Postgres-E8GM` are
not in the path.

## 2. Market data

*EXEC-BACKTEST-REVAMP (2026-11-15): see section 13.2.*
*EXEC-MULTI-TIMEFRAME (2026-12-07): an intraday `timeframe`, see section 14.2.*

- Datasets: `price` (`d,o,h,l,c,v`), `broker` (`d,b,i,m,bv,sv,bl,sl,bf,sf`; `bf`/`sf` buy and sell transactions since 2026-10-30, read by name), `events` (corporate actions), from
  `POST /api/terminal/v1/bundle {ticker, datasets, packs: true}` (header `x-terminal-proxy-key` with the worker's
  `TERMINAL_PROXY_KEY` **[D-U1]**: since EXEC-MU-RUNTIME T1 (2026-10-28) a reference to terminal-api's
  `TERMINAL_SERVICE_KEY_BACKTEST_WORKER`, the worker's own service account `backtest-worker@terminal.local` with its
  own lock, audit rows and hourly runaway ceilings; until that variable is switched, the gateway key and its account
  `TERMINAL_PROXY_SUBSCRIBER`, quota unlimited for now; both keys get the same answers). Every file is checked
  against its manifest `sha256` and `bytes` before use; a mismatch, a missing file, or a missing dataset is an explicit
  error (`DATA_INTEGRITY`, `DATA_MISSING`), never a fallback (a portfolio leaves out a ticker without published files,
  below).
- What the worker accepts from terminal-api and the bucket: a file or reference URL on `BACKTEST_FILE_ORIGIN` only
  (scheme, host, port; a leading `*.` matches subdomains, as the pages' CSP `https://*.t3.storageapi.dev`), redirects
  refused; any other URL is `DATA_INTEGRITY` and never requested. Bodies are read as streams and dropped at their size:
  a data file at its manifest `bytes` (`DATA_INTEGRITY`), any other body at `BACKTEST_MAX_FILE_BYTES` (a reference file
  `DATA_INTEGRITY`; a terminal-api answer or a bucket error answer `DATA_UNAVAILABLE`). A file never inflates past
  `BACKTEST_MAX_FILE_BYTES` (`DATA_INTEGRITY`; inflating stops there, so a gzip bomb never fills the memory).
- Presigned URLs: a `/bundle` answer's URLs live `expires_in_seconds` (terminal-api `url_ttl_seconds`). The worker
  first asks every ticker's `/bundle` (the manifests decide the exclusions, the limits and `FLOW_DATA_THROUGH`; no file
  is downloaded), then loads each ticker from that answer while its age plus `BACKTEST_HTTP_TIMEOUT_MS` is under the
  lifetime (an answer without a lifetime is too old at once) or while every file it names is in the worker's memory or
  disk cache (no URL is needed; a cached copy that fails its check is downloaded with that answer's URL), else from a
  new answer asked right before the ticker's downloads; a ticker whose file the bucket still refuses with 403 (the URL
  expired) is loaded once more from a new answer. A new answer is the run's data, from a later publish too: its files
  are the ones read (`data_version`) and take the place of the ticker's first ones in the limits (section 3). Every
  answer counts its files in terminal-api (the gateway account's quota, or the service account's hourly ceilings
  `service_*_per_hour`, 429 `service_ceiling_reached`) and writes an audit row, so a ticker costs one answer, two once
  its first one is too old and a file of it is not cached, three with a 403 (review COST-1). A download in flight is
  shared only by callers of the same file and URL. Known limits: the publisher rewrites a changed file under the same
  bucket key, so an answer reused across a publish reads other bytes and fails the run (`DATA_INTEGRITY`); a ticker
  whose new answer is a 404 or lacks a dataset fails the run (`DATA_MISSING`), in a portfolio too;
  `FLOW_DATA_THROUGH` reads the first answers only.
- Portfolio **[D-exclude]**: a picked stock without published files (terminal-api 404, or no file of a dataset the
  run reads; events aside: the publisher writes an events file only for a ticker with events) is left out with
  `DATA_MISSING` (section 4). This is decided on the manifests, before the limits are summed and before any download,
  so its files count in no limit. In single mode it is the run's `DATA_MISSING`. A file a manifest names that the
  bucket does not have (404), or that fails its checks, fails the run in either mode. The engine runs exactly the
  picked stocks (`portfolio.tickers`, the set the hashes carry): each is loaded or left out by the loader, once, and
  `engine.ts` run refuses market data of another set before any signal, as a caller error (`INTERNAL_ERROR`, never a
  result; CWP-1).
- Prices are used exactly as published (no adjusted close); a row without its four prices (`o, h, l, c`) is dropped,
  as the Terminal's `priceRows`. Rows must be strictly increasing by date; a duplicate or unsorted date is
  `DATA_INTEGRITY`. `v` may be null (index): volume conditions on such a series give `INDICATOR_OUTPUT_EMPTY`.
- Broker flow (`flow.ts`, the Terminal's definitions): a ticker's broker coverage runs from its first to its last price
  bar with a broker row. Inside it the daily foreign and broker nets have a value: a session without rows counts 0, and
  a broker without any row on the ticker's bars (it did not trade the ticker) has a net of 0 (`brokerNet`); an n-bar
  sum has one once its window lies inside it (top5 one bar later, the page's rule). Outside it every flow series is
  NaN, so no condition or ranking reads a value there. A flow condition without any value on the ticker's bars up to
  `period.to` (a window longer than the coverage) is `FLOW_OUTPUT_EMPTY` (field `….params.length`); a ticker without
  any broker row on those bars is `FLOW_UNAVAILABLE` (section 4). Whether a code is a broker at all is the request
  check `UNKNOWN_BROKER` (section 3), not the ticker's rows.
- `catalog.flow.data_through`: the newest broker `data_through` of every stock's manifest (terminal-api `/manifest`:
  no file granted, no quota, no audit row); null while flow is off. The publisher writes its date only into the
  manifests of the stocks its run touched, so only the newest one is the broker data's date. A run or a preview that
  reads broker files is refused with `FLOW_DATA_THROUGH` (field `period.to`, the message gives the date) when
  `period.to` is after it, on the manifests before any download: the request's own tickers' manifests first, then the
  other stocks' until one reaches `period.to`, so it is refused exactly when the catalog's date is before `period.to`.
  This replaces the earlier `DATA_UNAVAILABLE` check on the loaded tickers' broker `data_through`. Caching
  **[D-L3]** (replaced 2026-10-27, EXEC-BACKTEST-LOAD K1, user: "Sesi ini, jalankan"): the catalog and the reference
  lists are kept per publication. terminal-api `GET /state` names it (state.json `finished_at`, `price_through`,
  `broker_through`; no file granted, no quota, no audit row; the answer also carries `broker_behind_sessions` and,
  since EXEC-SCREENER (2026-10-28), `xsection`, the screener's cross-sectional file index, which the worker does not
  read: `terminal.ts publication` keeps the three fields named); the worker (`catalog.ts ByPublication`) asks it at
  most every 60 s and builds again only when `finished_at` changed, and `catalog.flow.data_through` is the publication's
  `broker_through` (the newest Feature 05 date of the run, the date that run wrote into the manifests it touched).
  Without `/state` (an older terminal-api, state.json unreadable) nothing is kept and every build asks every stock's
  manifest, as before. The worker builds the catalog at start; edge-bff keeps it 60 s.
- Cache: by file sha256 (content-addressed: the worker's memory and optional disk caches, the page's browser cache
  **[D-P5]**), so a cached file can never belong to another data version; it is checked against its manifest again
  each time it is used, and a damaged copy is never used (the file is downloaded again).
- `data_version` = sha256 over the sorted lines `ticker \t dataset \t file sha256` of every file the run read.
- Indicators and conditions run on the ticker's **full published history** (warm-up before `period.from` uses real
  bars), and the ticker's own bars (no filling). Trading happens only inside the period. Whether a condition's series
  has any value at all (`INDICATOR_OUTPUT_EMPTY`, `FLOW_OUTPUT_EMPTY`, `FLOW_UNAVAILABLE`) is decided on the ticker's
  bars up to `period.to` only, so bars published after the period never decide it (no look-ahead). In a portfolio and
  the signals preview such a condition is false on every bar, as a series is before its first value, and the ticker
  is left out (section 4) only when its entry can then never switch on: fewer entry conditions with a value than the
  entry needs (every one under `all`, one under `any`, `min(at_least, enabled)` under `at_least`); an exit condition
  never leaves it out (review LA-1). So a ticker's trades up to a day, and the slots they take, never depend on its
  bars after that day; in single mode these errors fail the run. A stock left out this way still reaches the
  calendar with its bars (section 4, **[D-PF8]**), so whether it is left out changes no calendar day and no other
  stock's next calendar day (`no_next_bar`). Known limit: a stock the loader leaves out (no published file of a
  dataset the run reads, a stock without broker files in a run that reads them among them) is left out on the
  manifests before any download, so none of its bars is read and it adds no day.

## 3. Request validation (worker `validate.ts`, before any download)

*EXEC-MULTI-TIMEFRAME (2026-12-07): an intraday `timeframe`, see section 14.1.*

*EXEC-BACKTEST-REVAMP (2026-11-15): see section 13.1, 13.4.*

- edge-bff calls the worker's `POST /v1/validate` before it queues a job (`POST /api/v1/backtests`) and relays a
  refusal as it is (422, 424): a refused request never becomes a job **[D-L2]**. The worker checks the request again
  before its 202 on `POST /v1/jobs`, and the job checks the published data again on what it reads.
- Everything outside the page's controls is refused with `{error:{code, field, message}}`; nothing is clamped,
  rounded or silently dropped (registry rule). Every object holds only the fields the page sends (`UNKNOWN_FIELD` with
  the path); edge-bff takes its `client_request_id` out first.
- `period.from <= period.to`, both ISO dates; `to` later than IHSG's last published bar is refused
  (`PERIOD_AFTER_DATA`; at validation from IHSG's manifest, the newest row of its price files); `oos_fraction` 0, 0.2,
  0.3 or 0.4 (the page's select).
- Single: `single.ticker` must be a published ticker of type stock (`UNKNOWN_TICKER`); `benchmark`
  `buy_and_hold | ihsg`.
- Portfolio **[D-PF1, PF2, PF3, PF5]**: `tickers`, the picked stocks (`validate.ts pickedStocks` on `engine.ts
  portfolioTickers`), checked in this order:
  1. a list of 1 to `limits.max_portfolio_tickers` (`BACKTEST_MAX_PORTFOLIO_TICKERS`, at most `engine.ts`
     MAX_PORTFOLIO_TICKERS, 12) distinct strings, else `INVALID_PORTFOLIO` at field `portfolio.tickers`: "… must be
     a list of tickers." (not an array, or an element that is not a string), "… must list at least 1 stock.", "…
     lists N stocks; a portfolio may have at most M." (M is `limits.max_portfolio_tickers`, the limit the catalog
     reports: the worker passes its limits to `validateRun`, so the job and the preview name the same M; CWP-2), "…
     lists X more than once.";
  2. each a published ticker of type stock, else `UNKNOWN_TICKER` at field `portfolio.tickers[i]`, `i` its position
     as sent: "X is not a published stock." (single mode's code and wording; an index, any other type, `''` and a
     lower-case ticker among them: an index is not tradable).

  The order is no part of the request: the worker sorts the stocks (`signals.ts byTicker`, `hash.ts canonicalRequest`)
  before it hashes, records the lineage or runs, so the same set in any order gives the same `request_hash`,
  `variant_hash`, `lineage_key` and result (`meta.duration_ms` aside), and `/v1/validate` answers the sorted
  `tickers` (section 8). `max_positions` 1 to `limits.max_positions` (`BACKTEST_MAX_POSITIONS`, at most `engine.ts`
  MAX_POSITIONS, 12; `INVALID_PORTFOLIO` at `portfolio.max_positions`, "portfolio.max_positions must be a whole number
  from 1 to M." with M `limits.max_positions`, CWP-2), more than the stocks picked included: a slot
  is 1 / `max_positions` of equity whatever the number of stocks (`engine.ts` run, the entries' budget) and an idle
  slot stays cash. `rank_by` `fnet` needs flow. The catalog universes are gone (PF1): `portfolio.universe` is
  `UNKNOWN_FIELD`, and `UNKNOWN_UNIVERSE` is no code any more. A signals preview's `tickers` is checked the same way,
  at fields `tickers` and `tickers[i]` (`validate.ts checkSignalsRequest`).
- Entry: at least one enabled condition (`NO_ACTIVE_CONDITION`); `window_bars` 1–20; `at_least` a whole number ≥ 1
  when the logic is `at_least`, a number under the other logics (`INVALID_ENTRY`).
- Conditions: an id has the page's shape, 1 to 6 characters `[0-9a-z]` (`INVALID_CONDITION`), unique across the entry
  and exit lists (`DUPLICATE_CONDITION_ID`); each list has at most `limits.max_conditions` enabled conditions
  (`LIMIT_EXCEEDED`, `details.limit: max_conditions`). Every condition, enabled or not, is checked for its kind,
  fields, indicator, parameters, operator, outputs and threshold: a disabled one is stored with the job, so it is held
  to the same shape, but it is not evaluated. Price-action thresholds: dip above −1 (a one-day return), volspike at
  least 0 (a volume ratio; `VALUE_OUT_OF_RANGE`); the other price-action types have no `value` (`UNKNOWN_FIELD`), a
  price-action `params` is an object (`INVALID_PARAMS`) and an `op`, when given, one of the type's operators
  (`INVALID_CONDITION`).
- Exit: `take_profit.mode = 'r'` needs `stop.mode` `pct | atr | line` (an R target from an R:R stop is circular,
  `INVALID_EXIT`); `stop.mode = 'rr'` needs `take_profit.mode` `pct | atr`. Numbers must be finite and > 0 where the
  mode uses them; `max_hold_bars` whole ≥ 0. A field the chosen modes do not read is stored with the job and hashed
  into `request_hash` all the same, so it is held to its type, not to the range its mode would check (the page keeps
  what was typed into a field it no longer shows, a cleared input as 0): `exit.atr_length` without an ATR stop or
  target and the numbers of the stop, take-profit and trailing modes not chosen are numbers (`INVALID_EXIT`), and both
  price lines are checked as a line mode checks its line (a registry overlay indicator, one of its price levels, the
  registry's parameters) whichever mode is chosen (review VAL-1). A price level is an output the Screener generator's
  unit probe marks as unit price comparable with close (`core/compare-lag.json` `price_levels`, `core/priceLevels.ts`;
  ERRORS M554): a state such as Supertrend's `direction` or a 0/1 flag such as Inside Bar's `ib` is refused
  (`UNKNOWN_OUTPUT`).
- Flow: enabled flow conditions and `rank_by = 'fnet'` are refused with `FLOW_UNAVAILABLE` while
  `catalog.flow.available` is false. An enabled broker condition's code must be in terminal-api's broker reference list
  (`UNKNOWN_BROKER`, field `….params.broker`). A request reads the broker files when an enabled flow condition (entry
  or exit signals) or `rank_by = 'fnet'` needs them; it is then held to `FLOW_DATA_THROUGH` (section 2), at validation
  too.
- Trade flow (EXEC-TRADE-FLOW-IND, 2026-12-24): a Flow indicator whose registry entry says `"needs": "trade_flow"`
  (FL58-FL62) reads the stock's dataset `trade_flow` (`d,bv,sv,bl,sl,bf,sf`: per session the Rupiah, lots and trades of
  the aggressive buys and sells; yearly files, `datafile.ts tradeFlowDays`). An enabled condition on one is refused with
  `FLOW_UNAVAILABLE` on its `metric` field while the publication has no trade flow (`GET /state` `trade_flow_through`
  null), before any file is read; otherwise the run asks the dataset beside the broker files for every stock it reads
  (the broker indicators of the same run read them). A stock without a trade flow file runs with no value of these
  indicators, as a stock without an events file runs. The files are part of `data_version`.
  Each dataset has its own sessions (ERRORS M1403, 2026-12-25): `catalog.flow.trade_flow_through` is the trade flow's last
  one (`trade_flow_through` of `GET /state`; absent while there is none), beside `data_through` of the broker data, and
  `catalog.flow_indicators[].needs` names the dataset of an indicator that does not read the broker files. A run is
  refused with `FLOW_DATA_THROUGH` when `period.to` is after the last session of a dataset one of its conditions reads
  (`validate.ts checkTradeThrough`, `run.ts checkFlowThrough`; a run on the trade flow alone is not held to the broker
  data's date); a value is taken at the dataset's own sessions, so a session without broker rows does not take a trade
  flow value away; and `FLOW_COVERAGE` (section 13.5) says when the trade flow starts after the period does.
- Flow indicator broker lists (EXEC-FL-UPDATE, the user 2026-12-15): a registry parameter marked `typed`
  (`flowRegistry.json`; the Selected brokers of 30 indicators, FL23's and FL52's brokers, FL57's list) takes entries
  `AK` (legacy, the Investor type row's type), `AK:F`, `AK:D`, `AK:FD` or a group `@inst:F|D|FD`, `@retail:F|D|FD`
  (`apps/edge-bff/shared/broker-entries.ts`, `listProblem`): brokers or groups, never both, each once, a code from the
  broker reference list. A typed list ignores the Investor type row; its members read their own types' rows and the
  market totals the types the list holds (`verification/terminal_api/flow_indicators/FORMULAS.md` section 2). The
  worker's member stretches (`grammar.ts`) read the entry's broker code.
- Costs: fractions in [0, 0.1); `ara_gap_fraction` in (0, 1). Sizing: `capital_idr` ≥ 1; in single mode
  `allocation_fraction` (0, 1], in portfolio mode a number (`INVALID_SIZING`).
- Monte Carlo runs: exactly `limits.monte_carlo_runs` (1000) or 0 (off); `seed` a whole number ≥ 0.
- Found only on the data, after the job was accepted (it ends `FAILED` with the error, section 11):
  `INDICATOR_OUTPUT_EMPTY`, `FLOW_OUTPUT_EMPTY`, `FLOW_UNAVAILABLE` (in single mode; a portfolio reads the condition
  as false or leaves the ticker out, section 2), `UNIVERSE_EMPTY`, `PERIOD_EMPTY`, `PERIOD_BEFORE_DATA`, single
  mode's `DATA_MISSING` (no bar of the ticker inside the period), the download limits and the data errors of
  section 2. The job checks `PERIOD_AFTER_DATA` again on the bars it reads: a last IHSG row without its four prices,
  which the job drops, can be refused there after validation let it through, never the other way round.

Limits **[D-K7b]**: worker variables without a code default, set from the dev E2E; `catalog.limits` reports the ones
the page can act on. The worker's `LIMIT_EXCEEDED` carries `details.limit`, `allowed` and `needed`; the download
limits name the field `single.ticker`, `portfolio.tickers` or, for a preview, `tickers` (`load.ts within`).

| Variable | Bounds | Over it |
|---|---|---|
| `BACKTEST_MAX_DOWNLOAD_BYTES` | manifest bytes of every file a job or preview reads, cached or not (the answer does not depend on the cache); `limits.max_download_bytes` | `LIMIT_EXCEEDED` `max_download_bytes`, on the manifests before any download; again before the downloads of a ticker whose answer is asked again (section 2), and on the files read |
| `BACKTEST_MAX_BROKER_ROWS` | manifest rows of the broker files read; `limits.max_broker_rows` | `LIMIT_EXCEEDED` `max_broker_rows`, when and as `max_download_bytes` |
| `BACKTEST_MAX_CONDITIONS` | enabled conditions per list; `limits.max_conditions` | `LIMIT_EXCEEDED` `max_conditions`, at validation |
| `BACKTEST_MAX_FILE_BYTES` | what one file inflates to; a body that is not a data file | `DATA_INTEGRITY`; a terminal-api or bucket error answer `DATA_UNAVAILABLE` (section 2) |
| `BACKTEST_MAX_RESULT_BYTES` | JSON bytes of a job's result; edge-bff's variable of the same name has the same value | worker: the job ends `FAILED LIMIT_EXCEEDED` `max_result_bytes` before the result is packed; edge-bff: the unpacked result is read as it arrives and never past it, `FAILED LIMIT_EXCEEDED`, nothing stored |
| `BACKTEST_TIMEOUT_SECONDS` | a job, a preview, a validation or a catalog (worker); a job, polling included, a result download, and the relayed calls' wait (+ 30 s) (edge-bff); `limits.timeout_seconds` | `TIMEOUT` (section 11) |

`BACKTEST_MAX_PORTFOLIO_TICKERS` and `BACKTEST_MAX_POSITIONS` do have a code default: the core's ceiling
(`engine.ts` MAX_PORTFOLIO_TICKERS and MAX_POSITIONS, 12 each, **[D-PF2, PF5]**), which they may only lower;
`limits.max_portfolio_tickers` and `limits.max_positions` report them, and over them is `INVALID_PORTFOLIO` at
validation. Measured 2026-10-27, the 12 largest broker files (BBRI TLKM BBCA ASII BMRI ANTM ADRO PGAS BBNI BUMI
BRPT UNVR) hold 2,494,454 rows and 28.4 MB gzip together, far under `BACKTEST_MAX_BROKER_ROWS` (20,000,000 in dev).

## 4. Calendar

*EXEC-MULTI-TIMEFRAME (2026-12-07): an intraday `timeframe`, see section 14.3.*

The result calendar `dates` is the sorted union of the published bar dates of IHSG and of every picked stock whose
bars were read, left out by the engine or not, inside `[from, to]` **[D-K5c, PF8]**: whether a stock is left out is
decided on its bars up to `period.to` (section 2), so it changes no calendar day, and no stock's next calendar day
(`no_next_bar`) depends on it (`engine.ts` run: the calendar of IHSG and every picked stock of `MarketData.tickers`). A
stock the loader leaves out (no published files, section 2) has no bars read and adds no day. A run with stocks the
engine left out therefore equals the run without them when those stocks add no day outside IHSG's calendar, and not
otherwise: a day only a left-out stock has a bar on stays a calendar day (`engine.test.ts`, the two PF8 tests).
Measured by the lead 2026-10-27: `public."Price_Stock_Indonesia_IDX"` has 0 stock bars on a day without an IHSG bar,
so on the published data the calendar is IHSG's and PF8 changes no result. On a day without a bar a ticker cannot
trade; its position is marked at its last close (`flags.stale_mark` on the trade when that happened while held or at
the exit). Signals, "within N bars" windows and `bars_held` count the ticker's own bars.

What the period and the picked stocks become on the data (`engine.ts` run, after the job was accepted):

- Single **[D-period_clip]**: when `period.from` is before the ticker's first published bar and that bar is on or
  before `period.to`, the run starts at that bar, so `dates[0]` is that bar and not `period.from`; the warning
  `PERIOD_CLIPPED` names the ticker and both dates. A portfolio keeps `period.from`. The variant hash keeps the
  requested period (section 7).
- Portfolio **[D-exclude]**: a picked stock whose own data cannot serve the strategy is left out of the run instead
  of failing it: no published files (`DATA_MISSING`, the loader, section 2) or an error of `signals.ts EXCLUDED_CODES`
  (`INDICATOR_OUTPUT_EMPTY`, `FLOW_OUTPUT_EMPTY`: an indicator or flow series the run needs without any value on its
  bars; `FLOW_UNAVAILABLE`: no broker row on its bars), decided on its bars up to `period.to`, and only when its entry
  cannot switch on without that condition (section 2; otherwise the condition is false on every bar and the ticker
  runs). `meta.tickers` lists the tickers that ran; the warning `TICKERS_EXCLUDED` lists the others, sorted by ticker
  (`count`, `tickers`, and `reasons` with each stock's `{ticker, code, field, message}`; the warning's message is a
  plain sentence: how many stocks were left out and how many the run trades). A picked stock without a bar inside the
  period runs without any event. In single mode these errors fail the run; a request error (a parameter, an
  indicator, a field) fails it in either mode.
- Every picked stock left out **[D-L1]**: the run is refused with `UNIVERSE_EMPTY` (field `portfolio.tickers`; the
  message gives the count, the counts by code and the first stock's error), never a cash-only result.
- The calendar is built from IHSG and the picked stocks whose bars were read (above). A period without any calendar
  day is `PERIOD_EMPTY`; a primary benchmark (section 7) without a close on or before `dates[0]` is
  `PERIOD_BEFORE_DATA`, because the benchmark is scaled by its first close (section 7). Both have field `period.from`.

## 5. Signals

*EXEC-BACKTEST-REVAMP (2026-11-15): see section 13.1-13.3.*
*EXEC-MULTI-TIMEFRAME (2026-12-07): an intraday `timeframe`, see section 14.3.*

- Condition series as `conditions.ts` (page semantics, verified formulas). The combined entry state is
  `combineEntry`; the **entry event** is a bar where the combined state switches from false to true on the ticker's
  own bars **[D-E1]**. Only events are orders; a state that stays true does not re-enter after an exit.
- An event on the ticker's bar `j` (close of day t) orders a buy at the open of the **next calendar day**; if the
  ticker has no bar that day the event is skipped with `no_next_bar` (no stale fills).
- Exit signal: `combineExit` of the enabled exit conditions; true on a bar after the entry bar sets a pending sell at
  the ticker's next bar open (that sell waits for the next bar however late; a position is never abandoned).
- Signals preview (`POST /v1/signals`, no backtest, no trial) **[D-L4, PF1]**: the request is `{schema_version,
  tickers, period: {from, to}, entry}`, `tickers` the picked stocks checked as a portfolio's (section 3, fields
  `tickers` and `tickers[i]`); each picked stock's entry events inside `[from, to]` from the run's own code
  (`signals.ts previewRow` = the run's `periodSignals`), one row per stock in ticker order (`run.ts runSignals`), with
  the run's checks and exclusions: a stock without published files, or one an error of `EXCLUDED_CODES` leaves out
  (section 2), is left out and listed in `SignalsPreview.warnings` as the run's `TICKERS_EXCLUDED` (same keys); none
  left is `UNIVERSE_EMPTY` (field `tickers`); a preview that reads broker files is held to `FLOW_DATA_THROUGH` before
  any download, and its download limits name the field `tickers`. A preview never fails where the matching run
  succeeds. Overlapping previews **[D-P8]**: the latest wins (sections 8, 9 and 10).

## 6. Event clock (per calendar day t) **[D-E2, E3, E4, E5, E6]**

*EXEC-MULTI-TIMEFRAME (2026-12-07): an intraday `timeframe`, see section 14.4.*

Before the open (data up to the previous close only): update each held position's trailing level (page
`trailLevel`: pct = peak × (1 − pct), peak starts at the entry fill and then takes each close; chandelier = highest
high of the ticker bars from `max(entry bar, i − length)` to `i − 1` minus `mult × ATR(length)[i−1]`; line = line
value at `i − 1`; a level not below the previous close is inactive (−1); the level only rises).

1. **Open.** For every held position with a bar today, in ticker order:
   `lvl = max(stop, trail)`; if `lvl > 0` and `open ≤ lvl` → sell at `open`, reason `stop_loss` when `lvl = stop`
   else `trailing_stop`; else if `open ≥ target` → `take_profit` at `open`; else if a sell is pending → `exit_signal`
   at `open`. A gap exit fills at the raw open, not at the level (the fill rule below). Phase `open`. Proceeds are cash
   immediately (same auction, sells before buys).
   Then **entries**: candidates = tickers with an entry event on their previous bar (whose date is inside the period),
   not held (`already_held`), not on the last calendar day of the period (`period_end`). Portfolio: liquidity filter
   `SMA20(close × volume)` on the signal bar ≥ `min_avg_value_20d_idr` (`below_min_value`) **[D-K9]**; rank by score
   on the signal bar, highest first; a candidate without a score there (warm-up, a missing input, a zero average
   volume, no flow) after every scored one; ties and unscored candidates by ticker: `adx` = I07 adx (14, 14); `fnet` =
   5-bar foreign net (flow); `vol` = volume ÷ I35 volume SMA(20) of the bar before; `rsi` = −I13 RSI(14) (lowest
   first) **[D-E5 ranking]**.
   Walk the ranked list until the free slots (`max_positions` − held; single = 1) are filled; a candidate that is
   skipped (ARA gap, too little cash) lets the next one in **[D-slots]**; the rest are `no_slot`.
   ARA: skip when `open ≥ previous close × (1 + ara_gap_fraction)` (`ara_open_gap`) **[D-K5a]**.
   Sizing: `equity_now = cash + Σ shares × (open today, else last close)`; budget = `min(cash, equity_now ×
   allocation_fraction)` (single) or `min(cash, equity_now / max_positions)` (portfolio); fill = `open × (1 +
   slippage)`; shares = `floor(budget / (fill × (1 + buy_fee)) / 100) × 100`, less 100 while `fill × shares × (1 +
   buy_fee) > budget` (the formula in exact arithmetic: the rounded division can give a lot one ulp over the budget);
   below 100 → `insufficient_cash`; cost = `fill × shares × (1 + buy_fee)`; cash −= cost. No leverage, shorting,
   fractional shares or rebalancing; unused cash stays cash without interest.
   Initial levels (page `exitLevels`, signal bar `s`): stop pct = fill × (1 − pct); atr = fill − mult ×
   ATR(atr_length)[s] (I30, RMA); line = line value at `s` if finite and below fill, else none; target pct = fill ×
   (1 + pct); atr = fill + mult × ATR[s]; stop rr = fill − (target − fill) / x; risk = fill − stop; target r = fill +
   r × risk (none without a valid stop). ATR is the registry I30 with `smoothing_type: 'RMA'`.
2. **Intraday** (every position still held with a bar today, including the ones bought this open **[D-E3]**):
   `lvl` as above; if `lvl > 0` and `low ≤ lvl` → sell at `min(open, lvl)`; else if `high ≥ target` → sell at
   `max(open, target)`. Both touched in one candle: the stop is taken and `flags.stop_and_target_same_bar` is set
   **[D-E4]**. Phase `intraday`. MAE/MFE take the bar's low/high when the position lives through the intraday phase;
   a position sold at the open takes the raw open (before slippage), the only price it saw that day, instead of the
   bar's range **[D-E5 MAE]**.
3. **Close.** Time exit when `max_hold_bars > 0` and the ticker bars from the entry bar (included) reach it → sell at
   the close (`time_exit`). Exit signal true on today's bar (after the entry bar) → pending sell for the next bar.
   On the last calendar day of the period every open position sells at its (last) close (`end_of_test`). Otherwise
   `peak = max(peak, close)`.
4. **Mark.** equity = cash + Σ shares × close (last close when no bar); exposure = market value ÷ equity.

Cash from an intraday or close sale is usable from the next day's open **[D-E2]**. Exit fills (every phase): fill =
price × (1 − slippage); proceeds = fill × shares × (1 − sell_fee) (the page's sell fee includes the 0.1 % sales tax
**[D-K5d]**); pnl = proceeds − cost; return = pnl ÷ cost. Within one phase the page's priority breaks ties: stop loss
→ trailing stop → take profit → time exit → exit signal. A pending exit signal is filled at the open **before** that
bar's intraday stop/target, so it never takes a price from later in the day **[D-E6]**.

## 7. Results (numbers only; the page owns layout, labels, colours, charts)

*EXEC-MULTI-TIMEFRAME (2026-12-07): an intraday `timeframe`, see section 14.5.*

*EXEC-BACKTEST-REVAMP (2026-11-15): see section 13.5, 13.6.*

All statistics reproduce the page's formulas (`seriesStats`, `tradeStats`, `dsr`, `monteCarlo`, and the tables the
renderers derive: monthly, annual, weekday, rolling Sharpe 126 (window excludes the current return), five deepest
drawdowns, exit reasons, per ticker), so the page shows what `backtest.html` shows for the same ledger.

- `oos.cut` = `floor(n × (1 − fraction))` (page `cut`); in-sample stats when `cut > 20`, out-of-sample when
  `n − cut > 20`; trade split by entry calendar index ≤ cut day.
- Benchmark: single `buy_and_hold` = the ticker's close (as of each calendar day), `ihsg` = IHSG close; portfolio =
  IHSG. Scaled to the capital on the first day. Beta, alpha and correlation are against this primary benchmark.
- Comparison lines (`S.cmp`, up to 2 tickers) are display-only: the page draws them from published closes with the
  shared as-of function in `datafile.ts` **[D-X2]**.
- Monte Carlo: seed from the request (page default 7), LCG of the page; scale = allocation (single) or 1 / max
  positions (portfolio); null with fewer than 3 trades.
- Sensitivity **[D-grid]**: the first enabled entry condition with a numeric threshold (indicator value, dip,
  volspike, flow); xs = base + k × step, k = −2..2, step = max(1, |base_display| × 0.2) in display units
  (`catalog.ts DISPLAY`), rounded to 2 decimals in display units; ys from the stop mode (pct: step 2 %, min 1 %; atr:
  0.5 / 0.5; rr: 0.5 / 0.5; else max hold step 5, min 2). Up to 25 full runs: identical cell requests (one variant
  hash) run once, and a cell equal to the run is the run. A cell whose threshold the condition refuses (section 3; the
  grid can step past it, volspike 1 → −1) is null, not run and not a trial; every other cell is a trial.
  **Yes/no conditions (EXEC-SENSITIVITY-FLAGS, user choice C, 2026-11-24; ERRORS M558 B-2, UD35).** When that
  condition's threshold is compared with a coded output, the threshold is a formality (0.5, 0) and its columns gave the
  same trades while the Deflated Sharpe counted 25 trials; x is then a numeric setting of what it reads (`x_param`
  `setting`, below). Coded is read from the registries, never from a list of ids (`robustness.ts codedSide`): an
  indicator output the Terminal's registry draws as a state or a marker (`indRegistry.json` `outs[].r` `state` or
  `marker`) or that lists categories (today Supertrend's and Parabolic SAR's `direction`, the lab I54-I60 flags and
  states, EDGE KAMA's colour state); a Flow output of kind F, "0/1 signal", in the Screener's `flow-kinds.json` (FL09,
  FL27); a transform with category arguments (`screener-metrics.json` `category_args`: `in_categories`,
  `category_change`), whose setting is that of the indicator it reads (`of`). Any other transform and every other
  output keep the threshold axis. The setting is the first of kind integer or number in its registry's Settings order
  (`backtest-registry.json` params; a Flow indicator's `flowRegistry.json` params of kind int or num, the Terminal's
  drawing options aside) one of whose columns changes the condition on the run's own data (re-check of ERRORS M558
  B-2, 2026-11-25: the first setting whatever the output and its options gave five equal columns where the output does
  not read it, FL27's net and gross triggers reading none of its volume settings, FL09 with chosen brokers no Top N).
  Measured, never listed (`engine.ts columnMoves`, the worker's `GridMoves`): on every stock of the run, the column's
  condition and the run's own are computed as the run does (up to the stock's last bar in the period) and compared on
  the bars the entry reads (from the entry window before the period's first bar to its last bar); a column moves when
  a bar differs or one of the two is refused where the other is not; a setting none of whose four other columns moves
  is passed over for the next one (FL27 net: N brokers of the net trigger; gross: its N brokers; FL09 with chosen
  brokers: Rolling days), and a condition none of whose settings moves is one without a setting (way A, below). The
  worker plans the grid with it and `buildResult` with the same function (`ResultInput.grid_moves`); a plan without it
  (the page's fixture) takes the first setting. Cost: a passed-over setting computes its four columns on every stock
  (FL27 net: 16 more FL27 series per stock, about 56 ms each on 2,500 sessions of 120 brokers); the chosen setting's
  series are the cells' own. The setting is read at the condition's own value (the registry default when it leaves it
  out): xs = base + k × step, k = −2..2, step 20 % of the base, at least 1 for a whole number (so Top N 3 gives 1-5 instead of repeating
  after rounding), rounded to a whole number where the setting is one (six significant digits otherwise; at a base of
  0 its registry step), clamped into its min and max (a value at or below an exclusive min is a null cell). Supertrend
  ATR length 10: 6, 8, 10, 12, 14; EDGE Price Action BUY lookback 30: 18, 24, 30, 36, 42; FL09 Top N 3: 1, 2, 3, 4, 5.
  The cell writes the value into the compared reference's `params` (`x_field`: `params.atr_length`,
  `test.lhs.params.lookback_length`, `test.metric.params.top`, `test.metric.of.params.kama_length`); the run's own
  column keeps the condition as it is, so it is the run. A yes/no condition without a numeric setting (Inside Bar,
  EDGE Divergence), or none of whose settings changes it on the run's data (a flag that never fires), passes x to the
  next enabled entry condition with a numeric threshold, read by the same rule (way A); none: `x_param` `none`, one column at the condition as it is, and only the stop setting varies (5 runs, the run
  one of them). `x_label` is the setting's label in its registry (null for a threshold and `none`). Strategies whose
  first such condition compares a real number are unchanged. The worker checks every column of a test condition with
  the grammar (`run.ts gridAccepts`) and `buildResult` plans the grid with the same check
  (`ResultInput.grid_accepts`), so a column the grammar refuses is null in both. Cost: a setting column of a Flow
  condition computes that Flow series again (up to 4 more series of one indicator; the condition's own budget,
  `max_flow_series`, is checked on the request).
- Trials **[D-K3]** (`hash.ts`): the **lineage key** (the line trials are counted in) is the hash of the strategy's
  shape: the mode; in single mode the ticker (the same strategy on another stock is another line), in portfolio mode
  nothing more: the picked stocks are in the variant, not in the line **[D-PF4]** (picking stocks is selection, so
  another set is another trial of the same line; a single-mode key is the one it was before PF1, a portfolio key is
  not the one of a former universe); the entry logic and the shapes of the enabled entry conditions (kind, indicator
  or type, operator, the output names compared; no numbers or parameters, in any order); the stop, take-profit and
  trailing modes, with the line's indicator and output for a line mode; and, when an exit condition is enabled, the
  exit-signal logic and those conditions' shapes. Every number, the parameters, condition ids, the period and OOS
  share, the benchmark, the ranking and the robustness settings are not in it: changing one is a new variant of the
  same line. The **variant hash** is the hash of what the engine reads, in a canonical form (`variantOf`): a
  request that differs only in what no trade or trial Sharpe depends on is the same trial. Left out: `robustness`
  (Monte Carlo runs, seed, the sensitivity switch), `single.benchmark`, `period.oos_fraction`; condition ids and
  disabled conditions (each list's enabled conditions are compared as a sorted list, a repeated one stays repeated);
  `entry.at_least` unless the logic is `at_least`, and then as min(`at_least`, enabled entry conditions), the number
  `combineEntry` uses (3 with 2 enabled is 2); the exit-signal logic without an enabled exit condition; the numbers of
  the stop, take-profit and trailing modes not chosen, and `exit.atr_length` without an ATR stop or target;
  `sizing.allocation_fraction` in portfolio mode; `costs.ara_gap_fraction` while `skip_ara_open_gap` is off; the
  order of the picked stocks (`canonicalRequest`: the set is kept, so another set is another variant, **[D-PF3,
  PF4]**). The period is kept as requested, so a request that `PERIOD_CLIPPED` starts at the ticker's first bar and
  the same request with `period.from` on that bar (or a period that starts on a day without a bar) give the same
  ledger but two variant hashes, two trials: known limit, a canonical start needs the data calendar, which
  `/v1/validate` does not read, and edge-bff stores the validation's `variant_hash` on the job row.
- Trial count: edge-bff passes the line's prior trials (per owner and lineage key) in their recorded order
  (`recorded_seq`: runs in the order they finished, each run's variants in its order); the run adds its own variant
  and its run cells, one per distinct result (re-check of ERRORS M558 B-2, 2026-11-25; `robustness.ts
  distinctResults`): a cell whose daily equity, value for value, the run or an earlier cell [y][x] gave is the same
  trial whatever its hash (another setting or stop that changed no trade), as an identical cell request (one variant
  hash) is; the run wins. Such a cell is not counted and not in `meta.trials.variants`, so edge-bff does not record it.
  A variant evaluated again takes the latest run's result (current data): the worker's trial set uses this run's value
  (`robustness.ts trialSet`), or, for a hash this run ran and merged into an earlier result, drops the prior entry (its
  result is the one kept), and `edge_bff.backtest_trials` stores it with the kind and request_id and keeps the
  variant's `recorded_seq`. Known limit: a stored trial carries its hash and Sharpe only, so two stored trials of one
  result (recorded before 2026-11-25, or by runs that did not run both) still count twice in later runs. `meta.trials`: `prior` = distinct prior variants, `this_run` = this run's new ones, `total` = all
  distinct trials; `variants` = this run's distinct variants, which edge-bff records. A trial's Sharpe is the full
  run's daily Sharpe (annualised ÷ √252), finite by construction (0 without volatility) **[D-L5]**; edge-bff refuses a
  result whose `meta.trials.variants` has a missing or non-finite Sharpe, a hash that is not sha256 hex, or a repeated
  hash (`RESULT_INVALID`). DSR uses the trials' Sharpe variance when there are ≥ 2 distinct trials, else 1 / n (n
  daily returns, the page's sample rule; `sharpe_variance_from`); distinct trials with equal Sharpes give variance 0,
  so sr0 = 0 and DSR = PSR(0), as the page's `dsr`.
- Warnings (each `message` a plain sentence the page shows as it is, without field or code names; the code and the
  detail fields carry the rest, page review V5): `PERIOD_CLIPPED` (single: the run starts at the ticker's first
  published bar, section 4) **[D-period_clip]**; `TICKERS_EXCLUDED` (portfolio: the picked stocks left out, with
  `count`, `tickers` and `reasons`, section 4) **[D-exclude]**; `SURVIVORSHIP` (portfolio: the stocks are picked from
  today's published list, no delisted stock) **[D-K6]**;
  per-trade `flags.corporate_actions` **[D-K4]**; `PRICE_DISTORTIONS` (EXEC-PRICE-DISTORTION, user 2026-11-24, UD41 A;
  it replaces `ADJUSTED_HISTORY_BOUNDARY`, the period crossing 2026-09-12: the trades whose signal window or holding
  period reads a price distortion, `count` trades, `tickers`) and per-trade `flags.distortions` (`{date, kind}`: `flow`
  a Flow value on the signal bar across an unsettled broker basis; `unadjusted` an action whose ex-date jump is in the
  published history, `uncertain` one from 2026-09-12 on that cannot be measured, `anomaly` a one-day move beyond 35 %
  with no action; the Screener's rule, `screener/src/core/pricecheck.ts`, through `engine.ts priceDistortions`, with
  the window the signal read from the grammar's lookback rule, `Calc.reach`: the Screener's cell-mark rule,
  `screener/src/core/evaluate.ts seriesLookbackStarts`, a recursive output's effective window included, UD55, and the
  class of the setting in use, UD52, and for a local operator each series it reads over the sessions it reads before the
  signal bar, `evaluate.ts lookbackSides`: gap in standard deviations over N sessions reads its line N sessions further
  back than its own first value shows, EXEC-ALERT-LINE-GAP; values are never changed by it); `DATA_GAP` (calendar days without a bar for a held
  or signalled ticker; `count` = distinct (ticker, day) pairs, `tickers`); `ARB_NOT_MODELLED` (stops always fill at
  min(open, level); no lower-limit lock) **[D-K5a]**; `TICK_NOT_MODELLED`.
- Events: per condition and ticker, a `SignalTrack` on the result calendar; entries and exits per ticker; every trade
  points at its entry event (`signal_event`); skipped events with a reason.

## 8. Worker private API (shared secret header `x-backtest-worker-key`)

*EXEC-MULTI-TIMEFRAME (2026-12-07): an intraday `timeframe`, see section 14.6.*

*EXEC-BACKTEST-REVAMP (2026-11-15): see section 13.7.*

- `GET /health` (no key) · `GET /v1/catalog` → `Catalog` (`catalog.ts buildCatalog`) **[D-PF6]**:
  - `tickers`: every row of terminal-api's reference ticker file, `{ticker, name, type, groups}`; `groups` (in place
    of the former `sector`) holds the row's value of every grouping by its key, null when it is unclassified: a value
    that is not a string, `''` or `Undefined` (`terminal.ts classification`; `DATABASE_SCHEMA.md`
    `IDX_Stock_Universe."Sector"`/`"Industry"`: `Undefined` means the source gives no classification, counted apart,
    never as a category of its own).
  - `groupings`: the portfolio picker's filters, one per column of that file other than ticker, name and type, in the
    file's column order (sector and industry since the publisher writes both); derived from the file, never listed in
    the code, so a column the file gains becomes a filter. Each is `{key, values: {value, tickers}[], unclassified}`:
    the values in ticker order (`signals.ts byTicker`) with their number of stocks, and the stocks without a value
    counted in `unclassified` (`catalog.ts groupingsOf`). Only stocks are counted: an index is not tradable.
  - The file must have the columns ticker, name and type (`terminal.ts reference`: a missing one is
    `DATA_INTEGRITY`); sector is no longer required, and a file without a further column gives no grouping.
  - `limits.max_portfolio_tickers` is new. The catalog universes (`universes`) are gone (PF1).
- `POST /v1/validate {request}` → `200 {ok, lineage_key, variant_hash, tickers}` (`tickers` the checked ones: single
  `[ticker]`, a portfolio's picked stocks in ticker order; both hashes of the request in its canonical form, PF3), or
  the error: `validate.ts`, then `FLOW_DATA_THROUGH` and `PERIOD_AFTER_DATA` (field `period.to`) with the job's code,
  field and message, from terminal-api's manifests only (no `/bundle`, no file granted); 424 `DATA_MISSING` (field
  `IHSG.price`) when IHSG has no price file **[D-L2]**.
- `POST /v1/signals {SignalsPreviewRequest}` → `SignalsPreview`, computed while the caller waits on a second thread:
  one preview at a time, the others in arrival order; a preview whose caller disconnects is cancelled, and one whose
  caller leaves while the worker still reads the reference lists is never queued (review V1).
- `POST /v1/jobs {job_id, request, context}` → 202 once `validate.ts` passed (a refused request is 422 and never a
  job); 409 `BUSY` while another job runs; the same `job_id` again is 202 (edge-bff retries a POST whose answer it
  lost). A POST whose caller leaves while the worker reads the reference lists starts no job (review V1): edge-bff,
  which lost the answer, finds the id unknown and hands it over again. One job computes at a time in a worker thread;
  the HTTP thread stays free.
- `GET /v1/jobs/{id}` → `JobStatus`; 404 `UNKNOWN_JOB` for any job but the latest (the worker keeps one job, none
  across a restart).
- `GET /v1/jobs/{id}/result` → 200 gzip JSON (`Content-Encoding: gzip`), as often as it is asked until the next job
  starts; then 410 `RESULT_GONE` for the finished job that newer job replaced, 404 `UNKNOWN_JOB` for any other id;
  409 `NOT_FINISHED` for the latest job unless it is `FINISHED` (a failed or cancelled one too).
- `POST /v1/jobs/{id}/cancel` → 202 `JobStatus`; a running job stops at its next check and ends `CANCELLED` (a result
  that completes after the cancel is dropped); an ended job is left as it is.
- The catalog, a validation, a preview and a job hand-over each read terminal-api's two reference lists
  (`/reference`: one granted file each, counted in the quota, with an audit row); a job and a preview read their data
  as section 2.
- A job, a preview, a validation and the catalog each get `BACKTEST_TIMEOUT_SECONDS` (a preview's and a job
  hand-over's reference lists are read under a limit of their own first): a job over it ends `FAILED TIMEOUT`, a
  synchronous call answers 504 `TIMEOUT`; a job or preview over it has its thread terminated.

## 9. edge-bff public API (session cookie; POST needs CSRF like `/api/v1/runs`)

*EXEC-MULTI-TIMEFRAME (2026-12-07): an intraday `timeframe`, see section 14.1, 14.6.*

*EXEC-BACKTEST-REVAMP (2026-11-15): see section 13.8.*

`GET /api/v1/backtests/catalog` (the worker's `Catalog`, kept 60 s; the last one while the worker does not answer) ·
`POST /api/v1/backtests` (body = request + optional `client_request_id`, edge-bff's submission key, taken out before
the worker sees the request; `/v1/validate` first, its 422/424 relayed as they are **[D-L2]**; then 202 `{request_id,
state, created}`; the same `client_request_id` returns the same job, another request under it 409
`SUBMISSION_CONFLICT`; 429 `QUEUE_FULL` with `BACKTEST_QUEUED_PER_OWNER` jobs queued) · `GET /api/v1/backtests`
(the owner's latest jobs, each `JobStatus` + its request as first sent) · `GET /api/v1/backtests/{id}` (status) ·
`GET /api/v1/backtests/{id}/result` · `GET /api/v1/backtests/{id}/events?ticker=X` · `POST
/api/v1/backtests/{id}/cancel` · `POST /api/v1/backtests/signals` (preview, no trial; body = `SignalsPreviewRequest` +
optional `client_order {page, seq}`, the page's order of its previews, taken out before the worker sees the request;
cancelled at the worker when the page leaves before the answer, never queued there when it leaves while the worker
reads the reference lists, review V1). Off when `BACKTEST_WORKER_URL` is empty (`BACKTEST_DISABLED`, 503). The catalog, validate and signals calls are
relayed on the event loop and wait for the worker's answer up to `BACKTEST_TIMEOUT_SECONDS` + 30 s (connecting 30 s).

Of a request edge-bff reads only its mode, `single.ticker` and `portfolio.tickers`, and it checks none of the fields
the worker checks: the bodies go on as sent. Two rules are its own:

- Submission key **[D-PF3]**: a portfolio's picked stocks are a set, so the same `client_request_id` with the same
  stocks in another order is the same request and returns the existing job (`backtest.py same_request`, in the route
  and in `BacktestStore.submit`): the stocks are compared sorted, a stock listed twice stays listed twice, and every
  other field as sent; another set, or any other changed field, is 409 `SUBMISSION_CONFLICT`. The stored request (and
  what the worker gets) stays the one first sent.
- JSON the contract can carry (`backtest.py loads`): a body with NaN or Infinity, a number beyond a double (`1e400`,
  `-1e999`, which would load as ±inf, or an integer of 400 digits, which the worker's JSON.parse reads as Infinity;
  review V2a), a string UTF-8 cannot encode (a lone surrogate, `"\ud800"`, or the bytes that would encode it; review
  V2b), or nesting deeper than the parser takes is 422 `INVALID_INPUT` on both POST routes, before anything is relayed
  (review V2; it was a 503); such a preview replaces none (below).

Previews **[D-P8]**: at most one per owner is in flight. A newer one ends the one still in flight, whose worker call is
closed and which answers 409 `PREVIEW_REPLACED` (unless its page aborted it first), and goes to the worker once that
one has ended; a preview that answered, failed or whose page left frees its owner's place. A body refused with 422
`INVALID_INPUT` is no preview and replaces none.
Newer is the page's own order where the preview carries it, not the order of arrival (ERRORS M247): two previews a
page sends close together can reach edge-bff swapped (each waits for its session check in the thread pool, and the
network can swap them too), and the older one, which the page had dropped already, ended the newer one, the page's
current settings. `client_order` is `{page, seq}`: `page` an id of the submission key's form, one per page load,
`seq` an integer from 0 to 2^53 - 1 that the page counts up per preview (`live.ts signalsPreview`); anything else is
422 `INVALID_INPUT` at field `client_order`. edge-bff keeps per owner the highest `seq` that arrived of each of the
`PREVIEW_PAGES` (64) pages whose previews arrived last: a preview below it answers 409 `PREVIEW_REPLACED` at once,
replaces none and never reaches the worker; the same `seq` again (a retry) is no older one. Between pages, which share
no order, and for a preview without `client_order`, arrival order decides as before (a page forgotten past the 64 is
such a page).

The loop takes one job at a time (the oldest queued job of an owner with nothing running), hands it to the worker with
the line's prior trials and follows it every poll; it never resubmits. A finished job's result is fetched and split,
then stored in one transaction (a failure stores nothing). The worker answering 404 `UNKNOWN_JOB` or 410
`RESULT_GONE` for the result ends the job `FAILED WORKER_LOST` at once **[D-B1]**, and 3 polls in a row without an
answer end it `WORKER_LOST`. A database failure a retry may mend (psycopg's `OperationalError`: a lost connection, a
timeout, a restart) is no unanswered worker call, so it is not one of the 3 **[D-B2]**: a store that fails so keeps
the fetched result and stores it again at every poll until the job's `BACKTEST_TIMEOUT_SECONDS`, then ends it
`FAILED RESULT_NOT_STORED` (the result is fetched once; the worker keeps it until its next job, which the loop hands
over only after this one ended); every other database call of the loop around a job (the hand-over's job read and
prior trials, the follower's job read and progress, the heartbeat) is made again at the next poll or beat until the
same deadline, which the hand-over and the follower both check before their job read; and an end is made again after
each poll until `EDGE_LEASE_SECONDS` past the deadline (then the follower gives up and reap ends the job). A store
failure no retry mends (any other error: the data, an integrity or schema error) ends the job `FAILED
RESULT_NOT_STORED` at once; a heartbeat that fails so is logged and not made again (its lease is left to expire). The
lease token fences the follower; the lease's expiry only lets reap end a job its follower left, so an expired lease
reap has not taken yet is still renewed by its heartbeat. A follower whose fenced call matches no row (its job read,
progress, store or end; a heartbeat that finds it only stops beating) stops and logs `backtest_lease_lost` once, with
that `step`, whether it held a fetched result (`result_held`) and the job's `state` and `code` read then: reap's
`FAILED WORKER_LOST`, or what an earlier write of the follower committed although the database's answer was lost
(`FINISHED`: the result is stored; or that end).
Each failure is logged (`backtest_result_store_failed`; `backtest_job_store_failed` with its `step`) with the
exception's class and, by `failure_of`, a server error's SQLSTATE only (its text can carry row values) or the first
line of an error of psycopg or libpq itself without the configured password, user, host and database names, URL user
info, `password=` pairs and IP addresses; a connection string that cannot be read logs the class only. The result is read as it arrives and never past `BACKTEST_MAX_RESULT_BYTES` of JSON
(`FAILED LIMIT_EXCEEDED`, nothing stored); a result outside the contract is `FAILED RESULT_INVALID`. An ended job
keeps the worker's final progress (`FINISHED`: `finalizing` 1/1).

Tables (migration `20261026_005_edge_bff_backtest.sql`): `edge_bff.backtest_jobs`, `edge_bff.backtest_results` (gzip
JSON bytea per `(request_id, part)`, kept 30 days), `edge_bff.backtest_trials` (one row per owner, lineage and
variant, never reset; `recorded_seq` gives the recorded order). Grants per table: jobs SELECT/INSERT/UPDATE, results
SELECT/INSERT/DELETE, trials SELECT/INSERT/UPDATE; PUBLIC none. They are documented by the migration (column comments),
the edge-bff README and this section, not in `DATABASE_SCHEMA.md` **[D-D2]**. No market data in these tables. On
ingest edge-bff splits the worker's result into the part `core` (everything except `events.conditions` and
`events.exits`) and one part `events:<ticker>` per ticker (`{conditions, exits}` of that ticker), so the page reads
the lanes of the ticker it shows only (a portfolio has up to `limits.max_portfolio_tickers` stocks; the split predates
PF2, when a universe could hold hundreds). `/result` answers `core` as `BacktestResultCore` (contract.ts), with the
single ticker's `TickerEvents` merged back in single mode (= the worker's
`BacktestResult`); the page asks `/events?ticker=` (`TickerEvents`) for the ticker it shows. 409 `NOT_FINISHED` unless
the job is `FINISHED`, 410 `RESULT_EXPIRED` once the parts are pruned, 404 `EVENTS_NOT_FOUND` for a ticker the run did
not have.

## 10. Page

*EXEC-BACKTEST-REVAMP (2026-11-15): see sections 13.9 and 13.11 (the page port of the user's design file).*

`/backtest` (EDGE tab "Backtest", iframe) → `/backtest-app/`. Markup and CSS of the user's design file, which replaced
`backtest.html` as the 1:1 reference (user 2026-11-15, section 13.11); behaviour in TS modules. Preview signals in the browser with the
shared core on the ticker's published bars (via the existing `/api/terminal/v1` proxy); after a run, markers come from
the result events only. No run at page load
**[D-no-autorun]**; the page opens in its own "Not run yet" state. The synthetic generator and the mock-up engine
exist only in the test fixture build (`?fixture=reference`), checked absent from the production bundle.

- The default period ends on the last day every dataset the request reads is published: `catalog.data_through`, or
  the earlier `catalog.flow.data_through` for a request that reads broker files, and `catalog.flow.trade_flow_through`
  for one that reads the trade flow, while flow is available (`request.ts flowDataRead`, `publishedThrough`).
- Wording that depends on the data source (header, robustness warning, trial label) is the API layer's
  (`BacktestApi`), the renderers are shared **[D-P4]**: live names the published data, the run's `meta.warnings` and
  the per-strategy trial count; the fixture keeps the reference's strings.
- Published files are kept in the Terminal's browser cache **[D-P5]**: IndexedDB `terminal-files` version 1, store
  `files` (keyPath `sha`, index `used`), its least-recently-used limit; only bytes that pass `inflateVerified`; any
  IndexedDB failure means no cache, never a failed page.
- Loading (EXEC-BACKTEST-LOAD, user 2026-10-27: "menu-menu itu yang di sebelah kiri dan di tengah ... bisa ready langsung
  ketika user buka ... Tidak perlu semuanya di loading all at once"): the page asks the catalog and the shown ticker's
  prices at once and draws the builder and the chart without waiting (`app.ts boot`; what answers within 60 ms is used
  for the first render, so the fixture starts as before). Until the catalog answers the page runs on `env.ts
  PROVISIONAL` (no stock, broker, grouping or date; the core's ceilings as limits; flow taken as available): the Ticker
  and broker selects show the current choice and "Loading tickers…" / "Loading brokers…", the picker "Loading stocks…"
  and "Loading sectors and industries…", and Run waits for the catalog. When it answers, its defaults are taken if no
  setting was changed yet, and the builder draws again once no builder field has the focus. The chart draws the candles
  as soon as the prices are there; a flow card's lane and the entry lane wait (no entry marker, the count "…") until
  its broker data is there (`signals.ts prepare`, `flowWait`): the small ring in place of the lane's switch ("<name>:
  loading") and "· loading" after its name where that fits whole (`lanes.ts`; a test card waits so for the worker's
  tracks). One `/bundle` per ticker asks its prices and,
  when a flow card will need them, its broker files (`live.ts bundles`, reused while its URLs are good). Downloads, the
  manifest checks and the decoding run in a Web Worker (`api/load.worker.ts`, `api/load.ts`); the file cache and the
  download with retries are the module the Terminal uses too (`terminal/src/data/rack.ts`, K3).
- Loading ring (EXEC-BACKTEST-SPIN, user 2026-10-27: "S1 dan S2 yes sesuai yang kamu sarankan / S3 - OK ya"): the
  Terminal's ring (`terminal/src/styles/spin.css`, `terminal/src/ui/spin.ts`: one turn in 0.15 s on every device, the
  reduced-motion setting included, user 2026-11-09, ERRORS M420). Until the shown ticker's prices are there the chart is emptied (no candles of another stock under the new
  name) and `#chartLoading` shows the ring with "Loading <TICKER>"; a lane waiting for broker data has the small ring
  in place of its switch; the run note shows the ring with "Loading…" (waiting for the catalog), "Running…" and the job's
  phase. These exist only while the page loads or runs: the settled page is the design's.
- A file download that gets no answer, whose body is cut off on the way, or that the storage host answers 5xx is asked
  again twice (0.5 s, then 1 s), as the worker does (`terminal.ts http`); after that it is `DATA_UNAVAILABLE` "A data
  file could not be downloaded." A refusal (403: the link expired, 404) is answered at once. A whole file that is not
  what its manifest entry says is `DATA_INTEGRITY` and is not asked again (`live.ts fetchFile`, ERRORS M251). An edge-bff
  answer whose body is cut off is `NETWORK` without a status, which the job's status poll asks again (`run.ts`).
- The data source note has no date: live says "Published data · long-only" (`api/texts.ts` `dataNote`), the lead's
  short form, because "Published data to <`catalog.data_through`> · long-only" wraps more than the reference's
  "Synthetic demo data · long-only" (7 lines against 5 at 390 px, 5 against 3 at 480; `api/texts.ts` gives every width
  measured). Since Stage D it is in the view bar, one line (13.11).
- Condition limit: adding a condition, loading a template (entry or exit), duplicating one or switching one on is
  refused when the list would then hold more than `limits.max_conditions` enabled conditions, with the toast "Limit
  reached: at most N active conditions per list." and nothing changed (`reg.ts withinLimit`, called by `builder.ts`
  (the add menu, both template lists, the switch) and `condwin.ts` (add, duplicate, the switches)); a change that
  does not raise the count passes. The worker's `LIMIT_EXCEEDED` `max_conditions` (section 3) stays the rule.
- Run events: the chart asks `/events?ticker=` only for a ticker of the run (`meta.tickers` and the tickers of
  `events.entries`, `picked.ts runTickers`; edge-bff answers any other with 404 `EVENTS_NOT_FOUND`); a picked stock
  the run left out keeps the preview drawing, without a toast (review PAGE-V2).
- Signals preview, latest wins **[D-P8]** (`preview.ts Previews`): a preview in flight whose settings are no longer
  the current ones is aborted at the next redraw, also when the current settings are answered from the page's cache
  of answers or the fresh run's own rows are shown (review PAGE-V4); only the latest answer is drawn. A preview's
  identity ignores the order of the picked stocks (`previewKey`, PF3). Nothing picked: no preview is asked. The live
  API numbers the previews it sends (`client_order`, `live.ts signalsPreview`), so a preview the page dropped never
  ends its newer one at edge-bff (section 9, ERRORS M247).
  - Its warnings are one short toast line (review PAGE-V1; `preview.ts previewNote`): "n stocks left out (see the —
    rows)" for `TICKERS_EXCLUDED`, any other warning by its message, shown only when it differs from the last one
    shown; for this note the toast is as wide as its line, up to the window less the page's side padding
    (`backtest.css .toast.line`; the reference's toast wraps at half the window, two lines on a phone), and every
    other toast keeps the reference's look. Each left-out stock's row shows "—", and its tooltip the error code and
    message (`signals.ts portTable`).
  - 409 `PREVIEW_REPLACED` (another tab of the same owner started a newer preview, section 9) is no error: no toast,
    the table keeps what it drew (the dashes for settings never answered), and the preview is asked again only after
    the next pointer or key action on this page (`signals.ts`: `userAction` on `pointerdown` and `keydown`), never by
    itself, so two tabs never keep replacing each other (review PAGE-V3).
- Portfolio stock picker **[D-PF7]** (user N 2026-10-27; `picker.ts`, its rules in `picked.ts`): in step 1 "Universe &
  period", portfolio mode, the field "Stocks" replaces the reference's Universe select. It uses the reference's own
  styles (`.fld`, `.sel`, `.chips`/`.chip`, `.pill`, `.btn`, a list placed like its add-condition menu); the
  `backtest.css` `.pk-*` rules only lay them out.
  - Search: a combobox (`role="combobox"`, `aria-expanded`, `aria-controls` its listbox, `aria-activedescendant`;
    the focus stays in the box). It lists the stocks whose ticker starts with the text, then those whose name
    contains it, case-insensitive, each part in catalog order (`searchMatches`); a blank text lists nothing. The list
    floats under the box, fixed to the window like the reference's add-condition menu, and shows as many matches as
    fit between the box and the bottom of the window (at least one; one option's height measured), then "N more ·
    type more of the ticker or name"; no match: "No stock matches “…”.". It follows the box when the page scrolls or
    the window resizes, and closes on blur or once the box leaves the panel's view. A picked stock is listed with a
    "Picked" pill, `aria-disabled`, and cannot be added. ArrowDown/ArrowUp move over the stocks that can be added
    (wrapping), Enter adds the active one, Escape closes the list, then clears the text, then does what it does
    elsewhere.
  - Filters: one select per `catalog.groupings` entry, labelled by its key ("Sector", "Industry"): "Any <Grouping>",
    then each value with its count, then "Unclassified (n)" when n > 0 (null in `groups`). A chosen value lists that
    group's stocks (ticker, name, an Add button or a "Picked" pill) under the filters, several groupings combined
    with AND (`groupStocks`), headed "n stocks in this group" with "Add all", which adds the listed stocks in order
    while room remains (`addTickers`); the list is never taller than the visible part of the panel.
  - Picked stocks: removable chips (the company name as their title) and the count "n / max" in a pill, max =
    `limits.max_portfolio_tickers`; none picked: "No stock picked yet. Search for a stock or filter by a group to add
    one." (the picker and the signal table). A chip removed from the keyboard hands the focus to the next chip, or to
    the search box.
  - Limit: a stock past the limit is refused with the toast "Limit reached: at most 12 stocks per portfolio." (the
    condition limit's wording, the number from the catalog); "Add all" adds what fits and toasts for the rest. Run
    with no picked stock is refused with the toast "Add at least one stock" before any request (`run.ts`, as the
    reference's "Add at least one active condition"); the worker's `INVALID_PORTFOLIO` stays the rule. The Max
    positions input's max is `limits.max_positions` (PF5).
  - Default: nothing picked in the live page (no published data names a sample set of stocks; `state.ts
    applyCatalog`). The fixture build picks the reference's "Demo 10" (its ten tickers), and the reference's "Banks"
    is the picked set BBCA, BBRI, BMRI, so the fixture's numeric checks compare the same runs as before.
  - Labels, the reference's patterns with the picked stocks where it names its universe: the step summary
    "BBCA, BBRI, BMRI +2 · max 5 · …" (`picked.ts tickersLabel`: up to three tickers, as the reference's "Banks (BBCA,
    BBRI, BMRI)", then "+n"; "No stock picked" when empty), the context title "<that> · 5 stocks · max 5 positions",
    the results header "Portfolio · 5 stocks · max 5 positions · …".
  - At 390 px the picker is one column (the group selects sit side by side only in the builder opened in the centre),
    without horizontal scroll.
  - The signal table keeps the reference's title "Signals across the universe" and lists the picked stocks; the
    chart always shows one of them (`picked.ts chartTicker`).
  - A picked stock whose bars could not be read (a published stock without price files, which a run leaves out with
    `DATA_MISSING`, or a failed download) is not drawn: its toast is shown once, never on a redraw, and the chart
    shows another picked stock; the chart's ticker select lists only stocks it can draw, the signal table lists every
    picked stock (review PG-1; `signals.ts`). The select and the table do not wait for the chart's bars.
  - A preview that leaves every picked stock out (422 `UNIVERSE_EMPTY`) is the answer of its settings: the one short
    toast line and every row "—" with that error in its tooltip. Any other preview failure is its message in the
    toast once, and the same settings are not asked again until they change; a redraw (a zoom button, a legend chip)
    never asks or toasts (review PG-2; `preview.ts`).
  - The context title is the design's (13.11): the picked stocks by up to three tickers and "+n", "BBCA, BBRI, BMRI +2
    · 5 stocks · max 5 positions" (`builder.ts portfolioTitle`, `picked.ts tickersLabel`). Review PG-3 shortened it to
    the line count of backtest.html's title; the design, the reference since 2026-11-15, names three (M460 item 5).
  - Step 1 in portfolio mode: the picker card, then the reference's first row with its Max positions alone (its
    Universe select is the picker), then the reference's second row (Rank candidates by, Min. avg value) verbatim
    (review PG-4).
  - The limit toast counts in the core's words: "1 stock" when `BACKTEST_MAX_PORTFOLIO_TICKERS` is 1, else "n stocks"
    (review PG-5; `picked.ts limitText`).
- Issuer logos (the user 2026-12-06: "tambahkan company logo di screener dan backtest"; `logos.ts`): the Terminal's
  logo beside a ticker in the picker's search list, group list and chips, the signal table and the trade list. The list
  is the Watchlist's and the Radar's (`shared/issuer-logos.ts`, kept 12 hours under their key), read once after the
  first draw through `BacktestApi.logos` (live: `GET /api/terminal/v1/reference/logos`, then the presigned file it
  names, under the page's `connect-src`); the images come from `/api/terminal/v1/logo/<T>`. A stock without a logo, an
  image that fails, a refused read (a plan without the Terminal) and the example show the stock's first letter in a
  circle. Presentation only: no request, run or result reads it. The design reference has no logo; the 1:1 check sees
  the logo place (a monogram, the fixture having no list unless `?logos=1`) as this agreed change.
- Toasts: the page's own texts keep the reference's toast (a pill centred at `left:50%`, so it wraps at half the
  window). A text the page did not write (an error message from the server or the network, any length) goes through
  `format.ts toastError`: as wide as its line up to the window less the page's side padding (`.toast.line`, as the
  preview's note). A failed run also keeps its message in `#runNote` until the next run, since a toast lasts 2.2 s
  (review PG-6; `run.ts`; the catalog's failure at page load already did, `app.ts`). `tests/toasts.test.mjs` checks
  that no error text reaches the plain `toast()`.

## 11. Errors

*EXEC-MULTI-TIMEFRAME (2026-12-07): an intraday `timeframe`, see section 14.1.*

*EXEC-BACKTEST-REVAMP (2026-11-15): see section 13.4.*

`{error:{code, field?, message?, details?}}`.

- Request 422: the worker's validation codes (section 3), `LIMIT_EXCEEDED` (`details.limit`, `allowed`, `needed`;
  section 3), and edge-bff's `INVALID_INPUT` (a body that is not a JSON object, not JSON, with NaN, Infinity, a
  number beyond a double (an integer too) or a string UTF-8 cannot encode, or nested deeper than the parser takes;
  field `client_request_id` for a bad submission key; section 9). The picked stocks (PF1, PF2): `INVALID_PORTFOLIO`
  at field `portfolio.tickers` (a preview: `tickers`)
  for a list that is not a list of strings, empty, longer than `limits.max_portfolio_tickers` or with a stock twice,
  and at `portfolio.max_positions` over `limits.max_positions`; `UNKNOWN_TICKER` at `portfolio.tickers[i]` (a preview:
  `tickers[i]`) for an entry that is not a published stock; `UNIVERSE_EMPTY` at `portfolio.tickers` (`tickers`) when
  every picked stock is left out (section 4). `UNKNOWN_UNIVERSE` is gone, and `portfolio.universe` (a preview:
  `universe`) is `UNKNOWN_FIELD`; field `client_order` for a bad preview order (section 9). 409 `SUBMISSION_CONFLICT`;
  409 `PREVIEW_REPLACED` (a newer preview of the owner, or of its own page, section 9); 429 `QUEUE_FULL`.
- Data 424: `DATA_MISSING`, `DATA_INTEGRITY`, `DATA_UNAVAILABLE`.
- Service: 503 `BACKTEST_DISABLED`, `BACKTEST_UNAVAILABLE` (the worker unreachable or answering outside its API, a 504
  without the worker's `TIMEOUT` error included), `BACKTEST_NOT_READY` (the tables are missing); 504 `TIMEOUT` relayed
  with the worker's error for the catalog, validate and signals calls (section 9).
- Jobs and results: 404 `BACKTEST_NOT_FOUND`; 409 `NOT_FINISHED`; 410 `RESULT_EXPIRED` (the parts are kept 30 days);
  404 `EVENTS_NOT_FOUND`; 409 `NOT_RUNNING` (cancel of an ended job); 500 `RESULT_INTEGRITY` (a stored part fails its
  sha256).
- A job ends `FAILED` with `JobStatus.error`: the worker's error as it gave it, at the hand-over or while it ran (the
  errors found on the data, section 3; `PERIOD_EMPTY` and `PERIOD_BEFORE_DATA` with field `period.from`, section 4;
  `LIMIT_EXCEEDED` `max_download_bytes`, `max_broker_rows`, `max_result_bytes`; `TIMEOUT` over the worker's
  `BACKTEST_TIMEOUT_SECONDS`; `OUT_OF_MEMORY`, `INTERNAL_ERROR`), or edge-bff's own: `WORKER_LOST` (the worker answers
  404 for the job, 404 or 410 `RESULT_GONE` for its result **[D-B1]**, or no answer 3 times in a row at the hand-over
  or the polls; or reap took the job, whose lease had expired), `TIMEOUT` (over `BACKTEST_TIMEOUT_SECONDS` on edge-bff's
  side; the worker is sent a cancel when it has the job), `LIMIT_EXCEEDED` (the result over
  `BACKTEST_MAX_RESULT_BYTES`, with a message), `RESULT_INVALID` (a result outside the contract, section 7),
  `RESULT_NOT_STORED` (the worker finished, but its result could not be stored: at once for a store failure no retry
  mends, or by `BACKTEST_TIMEOUT_SECONDS` while the database failed in a way a retry may mend; with a message; nothing
  stored, section 9 **[D-B2]**),
  `WORKER_FAILED` (the worker reports `FAILED` without an error), `CAPABILITY_REQUIRED` or `PLAN_EXPIRED` (EXEC-MU-ACCOUNTS
  Phase 3a: the owner's plan no longer holds `backtest.run` when the queued job is dispatched; `details.capability`,
  with a message; the worker is never called). Cancel → `CANCELLED`, without an error.
- Access (EXEC-MU-ACCOUNTS Phase 3a, `verification/edge_multiuser/access_tiers/CONTRACT.md` 8b, D5): 403
  `CAPABILITY_REQUIRED` (or `PLAN_EXPIRED`) in edge-bff's error shape (`app/errors.py`): the catalog, the job list,
  status, result, events and cancel need `backtest.view`; signals and submit need `backtest.run`. The queued jobs per
  owner are `min(plan's backtest.queued_jobs, BACKTEST_QUEUED_PER_OWNER)`.
- Items (EXEC-MU-ACCOUNTS Phase 3b, section 13.12): 403 `CAPABILITY_REQUIRED` in the worker's error shape, `field` the
  JSON path of the item, `details {kind, id, capability}`, for an item outside `context.allow`; from validate, signals and
  a job's hand-over (never a job), and as a job's `FAILED` error when the job thread's own re-check refuses it.

## 12. Decisions taken for the user (2026-10-26; PF1–PF8 and LA-1 2026-10-27)

*EXEC-BACKTEST-REVAMP (2026-11-15): see section 13 (K1-K11).*

| Id | Question | Options | Chosen | Why |
|---|---|---|---|---|
| E1 | Entry from a new event or whenever the state is true | event / state | event | every trade traces to an entry marker (prompt recommendation) |
| E2 | Same-day cash | page order / event clock | clock: open (sells, then buys), intraday, close; intraday/close cash next day | chronologically valid |
| E3 | Stop/TP on the entry bar | no (page) / yes | yes | the day's range after the open fill is real risk |
| E4 | Stop and target in one candle | stop / target / skip | stop + flag | conservative, the prompt forbids inventing a rule; this is the page's own order |
| E5 | Trailing, time exit, MAE/MFE, ranking | page / page with fixes | page rules; ranking on registry I07/I13/I35, a candidate without a score after every scored one (the page's `rankScore` substitutes values instead); MAE/MFE at the raw open for open exits | verified formulas, no look-ahead; a substituted score would rank a candidate on a value it does not have |
| E6 | Pending exit signal vs same-bar stop/TP | page priority / clock | clock | the page sells at prices from later in the day |
| K3 | Trial count | browser / per owner + lineage | per owner + lineage, +1 per distinct variant and per run cell, no reset; variant = what the engine reads (section 7); latest Sharpe per variant, recorded order; a portfolio's picked set in the variant, not in the lineage (PF4) | DSR stays honest across reloads |
| K4 | Mixed adjusted/raw history | flag (D3, TEMPORARY) / reload | D3 flags + warning | data fix belongs to the data layer (plan D1) |
| K5a | ARB/ARA | page ARA rule / dated rule table | page rule (`ara_gap_fraction` 0.2) + `ARB_NOT_MODELLED` warning, TEMPORARY | no sourced rule table exists |
| K5b | Tick rounding | none / round | none + warning, TEMPORARY | meaningless on back-adjusted prices |
| K5c | Gaps / suspensions | shared calendar | union calendar (IHSG and every picked stock whose bars were read, left out or not: PF8), own-bar windows, no fill, flags | real data has holes |
| K5d | Sales tax | in sell fee (page) / separate field | in sell fee | the page has one field |
| K6 | Portfolio universe | demo lists / all + sectors / wait | all + published sectors + `SURVIVORSHIP` warning; replaced 2026-10-27 by picked stocks (PF1), the warning kept | demo lists are synthetic |
| K7b | Limits | — | env-configurable without a code default (section 3 Limits), measured in the dev E2E | — |
| K9 | Liquidity value | close × volume / Σ broker buy | close × volume | the page's definition, needs no broker data |
| K10 | fast < slow | require / follow page | follow page | the page and TradingView accept it |
| U1 | Worker data identity | gateway key / own service key | gateway key via `${{terminal-api.TERMINAL_PROXY_KEY}}`, TEMPORARY; replaced by the own service key via `${{terminal-api.TERMINAL_SERVICE_KEY_BACKTEST_WORKER}}` (EXEC-MU-RUNTIME T1, user 2026-10-28 option A; migration `20261028_100`): the worker's variable is switched after terminal-api accepts the key, and terminal-api keeps accepting the gateway key until a later step removes it from the workers | no terminal-api change while Terminal work ran in parallel; then the worker's grants stop sharing the people's lock, usage and audit, and the gateway key, which a per-owner header must be able to trust (T2), leaves the workers |
| X2 | Benchmark + compare | request field / browser | benchmark in the request; compare lines in the browser | compare lines do not change results |
| slots | ARA/cash skip wastes the slot | page / next candidate | next candidate | slots go to eligible signals |
| grid | Which condition the grid varies | page (legacy cards only) / any numeric threshold | any numeric threshold | registry cards were only excluded by the mock-up |
| no-autorun | Run at page load | yes (mock-up) / no | no | each run is a trial and a job |
| period_end | Entry on the last day | allow / skip | skip | it would close at the same close |
| period_clip | Single: `period.from` before the ticker's first published bar | refuse / start at that bar | start at that bar + `PERIOD_CLIPPED` (lead) | the ticker has no bar, and a buy-and-hold benchmark no value, before it |
| exclude | Portfolio: a picked stock whose own data cannot serve the strategy | fail the run / leave it out | leave it out + `TICKERS_EXCLUDED`: `DATA_MISSING` and `EXCLUDED_CODES`, decided on its bars up to `period.to` (lead); for `EXCLUDED_CODES` only when its entry cannot switch on without the condition, which is otherwise false on every bar (review LA-1) | one stock's data never fails the portfolio's run; bars after the period never decide it, nor bars after a day what it trades up to that day; a left-out stock still reaches the calendar (PF8; section 2 states the loader's limit) |
| L1 | Portfolio: every picked stock left out | cash-only result / refuse | refuse: `UNIVERSE_EMPTY`, field `portfolio.tickers` (preview: `tickers`; `portfolio.universe` and `universe` before PF1) (lead) | no ticker of the strategy was run, so a cash curve would not be its result |
| L2 | When `FLOW_DATA_THROUGH` and `PERIOD_AFTER_DATA` are found | at the job (202, then `FAILED`) / at submit | at submit too: `/v1/validate` checks both on terminal-api's manifests, 422 before queueing (lead) | a job that cannot succeed is never queued; `/manifest` grants no file and counts in no quota |
| L3 | Caching `catalog.flow.data_through` | every call / per publish | per publish if terminal-api's answers mark a publish exactly; none does, so the worker keeps no date and a check stops at the first manifest that reaches its date (lead) | a cache without an exact marker could keep an old date after a publish |
| L4 | Preview on a ticker whose data cannot serve the rule | fail the preview / the run's exclusions | the run's: same code, `TICKERS_EXCLUDED` in `SignalsPreview.warnings`, `UNIVERSE_EMPTY`, `FLOW_DATA_THROUGH` (lead) | a preview never fails where the matching run succeeds |
| L5 | A trial without a finite Sharpe, or a repeated variant | skip and log / refuse | finite by construction (0 without volatility); otherwise `RESULT_INVALID` (lead) | a skipped trial would undercount the line's trials and flatter the DSR |
| D2 | Where the edge_bff backtest tables are documented | `DATABASE_SCHEMA.md` by hand / migration + READMEs | the migration's column comments, the edge-bff README and section 9; `DATABASE_SCHEMA.md` not hand-edited (lead) | it is generated from schema `public` by `scripts/sync_database_schema.py` and rewritten daily by `.github/workflows/database-schema-docs.yml`, which would erase a hand-written section |
| B1 | The worker answers 410 `RESULT_GONE` for a result edge-bff has not stored | retry / end the job | `FAILED WORKER_LOST` at the first such answer, as 404 (lead) | the worker keeps one result until its next job; no later fetch can get it |
| B2 | edge-bff cannot store a result the worker finished (dev E2E 2026-10-27: the database connection lost mid-write 3 times in a row, the job ended `WORKER_LOST` in 4 s) | (a) as before: a failed store counts as an unanswered worker call, 3 then `WORKER_LOST` / (b) keep the fetched result and store it again each poll until `BACKTEST_TIMEOUT_SECONDS`, then `RESULT_NOT_STORED` / (c) (b) and write the parts without psycopg's pipeline mode | (b), for every database call of the loop around a job (hand-over, follower, heartbeat, ends) and only for failures a retry may mend (`OperationalError`; any other store failure ends `RESULT_NOT_STORED` at once); the lease token alone fences the follower, so a lease that expired during the outage is renewed unless reap took the job; the failure's class and SQLSTATE or redacted libpq text logged (`failure_of`); a follower that no longer holds its job logs why once, with the job's state read then (lead 2026-10-27, after two independent reviews) | the worker still holds the result and gets no next job while this one runs, so the job's own deadline bounds the retries; `WORKER_LOST` named the wrong part. (c) answers a suspected cause the logs cannot confirm yet: the new log line is the check |
| P4 | Wording that depends on the data source (header, robustness warning, trial label) | in the renderers / in the API layer | the API layer (`BacktestApi`): live and fixture each supply theirs, the renderers stay shared (lead) | the fixture keeps the reference's strings for the pixel harness; live names published data, the run's warnings and the per-strategy trial count |
| P5 | Browser cache of published files | the page's own / the Terminal's | the Terminal's: IndexedDB `terminal-files` version 1, store `files` (keyPath `sha`, index `used`), its least-recently-used limit; only bytes that pass `inflateVerified`; any IndexedDB failure means no cache, never a failed page (lead) | one content-addressed copy per browser for both tabs |
| P8 | Overlapping signals previews | no limit / a cap with an error / latest wins | latest wins: the page aborts a preview newer settings replaced and draws only the latest; edge-bff keeps at most one preview per owner in flight, a newer one ends the older (409 `PREVIEW_REPLACED`); newer in the page's own order (`client_order`), arrival order between pages (lead; the order after the dev E2E of 2026-10-27, ERRORS M247) | pending previews piled up and held the app (review SEC-1); a cap would show errors to a page that types fast; by arrival, a preview the page had dropped could end its current one |
| bb bxin | Close back inside lower band | exact page op / crosses above | crosses above I27 lower | equal only when a close equals the band exactly |
| LA-1 | Portfolio and preview: a condition whose series has no value on the ticker's bars up to `period.to` (`EXCLUDED_CODES`) | (a) the condition is false on every bar, the ticker left out only when its entry can then never switch on / (b) leave the ticker out on any such condition, the rule before | (a) (lead 2026-10-27): fewer entry conditions with a value than the entry needs (`conditions.ts entryNeed`: every one under `all`, one under `any`, min(`at_least`, enabled) under `at_least`) leaves it out; an exit condition never does (`signals.ts tickerSignals`) | under (b) whether a ticker trades up to a day depended on whether bars after that day exist (adversarial check LA-1); a series is false before its first value anyway |
| PF1 | What a portfolio runs on | keep the catalog universes with a cap / a list of picked stocks | the picked list: `portfolio.tickers` replaces `portfolio.universe` in the request, `tickers` replaces `universe` in the preview, and the catalog's `universes` are gone (`UNKNOWN_UNIVERSE` too) (user N, lead 2026-10-27) | the user picks the stocks, by search or by the groupings' filters; a capped universe would still not be the user's own set |
| PF2 | How many stocks a portfolio picks | — (user N: at most 12) | 1 to 12 distinct published stocks (`engine.ts` MAX_PORTFOLIO_TICKERS); `BACKTEST_MAX_PORTFOLIO_TICKERS` (default 12) may only lower it, `limits.max_portfolio_tickers` reports it and the page reads it there; checked before any download: `INVALID_PORTFOLIO` at `portfolio.tickers` (not a list of strings, empty, too long, a stock twice), `UNKNOWN_TICKER` at `portfolio.tickers[i]` (not a published stock; an index is not tradable) (user N, lead 2026-10-27) | user N's request; the 12 largest broker files hold 2,494,454 rows and 28.4 MB gzip together, far under the dev `BACKTEST_MAX_BROKER_ROWS` (20,000,000) |
| PF3 | The order of the picked stocks | part of the request / not | not: the worker sorts them (`signals.ts byTicker`, `hash.ts canonicalRequest`) before it hashes, records the lineage or runs; edge-bff's submission key compares them as a set (section 9) (lead 2026-10-27) | the same set in any order is the same request, variant and result |
| PF4 | Where the picked stocks count for trials (K3) | the set in the lineage / the set in the variant only | the variant only: the set is in the variant and request hashes, not in the portfolio lineage; single mode keeps its ticker in the lineage, so a single-mode key is unchanged (`hash.ts lineageShape`); a portfolio's key is not the one of a former universe (lead 2026-10-27) | conservative: picking stocks is selection, so another set is another trial of the same strategy line; in the lineage, adding or removing one stock would restart the trial count at 1 |
| PF5 | Most positions | keep 10 / 12 / tied to the number of stocks picked | 12 (`engine.ts` MAX_POSITIONS; `BACKTEST_MAX_POSITIONS` may only lower it, `limits.max_positions`, the page's input max); `max_positions` may exceed the stocks picked: a slot is 1 / `max_positions` of equity, as the reference's "1/N of equity", and an idle slot stays cash (lead 2026-10-27) | a portfolio of 12 stocks can hold each of them; a limit tied to the number picked would change the slot size with the selection |
| PF6 | What the picker filters by | an enumerated sector + industry list / groupings derived from the reference file | derived: every column of terminal-api's ticker reference file but ticker, name and type is a grouping (`groups` per ticker, `groupings` in file order, stocks counted, an index not); null, `''` and `Undefined` are unclassified, counted apart and never a value; sector no longer a required column (lead 2026-10-27) | the picker filters by sector and industry (user N), and the publisher writes both (`ref/tickers`); a column the file gains becomes a filter without a code change; `DATABASE_SCHEMA.md`: `Undefined` is no classification |
| PF7 | The page's portfolio stock picker | the reference's Universe select (1:1) / a picker | the picker (section 10): a search combobox, one select per catalog grouping listing its stocks with an add control (groupings combined with AND), removable chips with "n / max"; the limit toast, Run refused with no stock, nothing picked by default in the live page; the fixture's "Demo 10" and "Banks" as picked sets (user N, lead 2026-10-27) | user N asked for search and group filters; the one approved departure from the 1:1 rule, in the reference's own styles; the server's rule stays authoritative |
| PF8 | Calendar when a stock is left out | the stocks that run / every requested stock with bars | IHSG and every picked stock whose bars were read, left out by the engine or not (`engine.ts` run); a stock the loader leaves out has no bars read (section 2) (lead 2026-10-27) | which stocks trade can no longer change another stock's next calendar day (the last look-ahead path of the adversarial check, the former known limit of section 2); 0 stock bars on a day without an IHSG bar in `public."Price_Stock_Indonesia_IDX"` (lead, 2026-10-27), so published results do not change |

## 13. EXEC-BACKTEST-REVAMP (2026-11-15): one condition language, Flow, point-in-time, rights, look-ahead gate

User decisions in `PLAN.md` BACKTEST-REVAMP and `EXEC.md` EXEC-BACKTEST-REVAMP (K1-K11, the "go" of 2026-11-15). The
sections above stay true for the conditions they describe; this section adds what the revamp changed, each point with
the section it belongs to.

**13.1 Conditions (sections 3, 5).** A fourth condition kind, `{"id","enabled","kind":"test","test":<the Screener's
Test>}`: VALUE, STATE, EVENT or window tests over indicators, bar fields, transforms, patterns and Flow indicators, as
the Screener writes them (`screener/src/core/contract.ts`). It is computed by the worker only
(`apps/backtest-worker/src/grammar.ts`, installed into the core with `conditions.ts installGrammar`; the page answers
`CONDITION_UNAVAILABLE`), with the Screener core's own validation and series (one language, no second implementation):
- per bar with `condition.ts conditionSignal`; EVENT `within` is the condition's own rolling window, and the entry
  rule's `window_bars` does not widen it (`combineEntry` windows = 1); bar 0 is never true, inside a window and an event
  too; a series without a value up to the period's end is `INDICATOR_OUTPUT_EMPTY` (`FLOW_OUTPUT_EMPTY` for Flow);
- refused with the reason (`CONDITION_UNAVAILABLE`): universe attributes, cross-section values and ranks (no per-day
  value without look-ahead), FL31 (insider rows carry the transaction date only), the Screener's own `fnet` and
  `ksei_net` entries, FL52 (use FL23), a point-in-time indicator inside a transform;
- the preview loads IHSG (for `vs_index`), and events and broker rows when a Flow indicator needs them.

The legacy kinds are unchanged except K5 a: price against an output the Screener's lag probe marks (today Donchian's
bands) reads the output's prior bar (`compare-lag.json`, written by the Screener's registry generator; ERRORS M451). 426
legacy indicator forms give the same entry signal in both languages on 8 real tickers and hash as one trial
(`apps/backtest-worker/tests/canonical.test.ts`).

**13.2 Flow indicators (sections 2, 3, 5).** `{"kind":"flow","metric":"FL11","output":...,"params":...}` inside a test.
The 41 clean ones are read on every bar from the stock's whole broker history with the Terminal's formula as it is
(`calc/flow.ts computeFlow` through the Screener's flow series; 526 series equal it), the registry's baselines (nothing
lowered) and today's broker classification on every date (FL34, user decision 5). Data: `datafile.ts brokerColumns`
(about 56 bytes a row, `bf`/`sf` by name, null as NaN), kept only when a Flow reference reads them; the classification
from terminal-api's `brokers` reference. P9 (option A; user 2026-11-16 "A dulu", "opsi A"; ERRORS M450, M458 item 2):
the lots are put on the published prices' basis first (`datafile.ts brokerBasis`, `onPriceBasis`: the events file's
`basis` block, per price-affecting action its factor and status, written by the publisher, `publisher.py broker_basis`;
the lots of every date before a `terms` action are multiplied by its factor, rupiah unchanged; check C1207 B01: a
broker step row, the session a split's or bonus share's broker lots change basis on before its ex date, found in the
data by `publisher.py broker_step` and keyed on that session with the action's factor and `decided`, is read the same
way, so only the lots before it are scaled and a value across it before `decided` takes the traded lots). A broker-price value
(family "Buy VWAP & Implied Cost" or a price unit) is then empty only where its window reads a bar whose basis the
data up to that bar leaves unsettled (`apps/backtest-worker/src/basis.ts`): a bar whose Regular-board broker VWAP is
outside its own low and high (1 %), or an action inside the window whose basis is pending, unresolved, or whose close
was not reloaded after it (price raw). An events file without the block reads its actions as unresolved. Before P9 the
value was also empty before every action dated on or before 2026-09-12, which read the action before it happened (K3 a
as first built). Stage C2 (ERRORS M459): a Flow value on a session without broker rows is empty (as on the data up to it,
whose window ends the session before); a broker a list names is a member from its own first row for the stock on
(computeFlow per stretch of sessions with the same members, the Terminal's own formula); the publisher's basis status
is the nearer of `terms` and `same` for a small action, an action without an ex date is `unresolved` on its annotation
date, and the events stamp holds the decisions (ex, type, factor, status, price) only. User 2026-11-16 "A" (M459 items
1, 9): the publisher decides an action once its 21 days after the ex date have passed (column `decided`; `pending`
before), from its own window only (a rights issue's terms in the VWAP form, so a later action never moves it); the worker
treats an action as undecided on every bar before `decided` whatever the file says, and every Flow value (every family,
the point-in-time ones included) whose window crosses an undecided, unresolved or not-reloaded action is empty; the
per-day guard stays on the broker-price values. The lots before a `terms` action stay scaled (the adjusted history, K4
a, `FLOW_LOTS_RESTATED`). EXEC-PRICE-DISTORTION (user 2026-11-24, UD41 A: "value harus tetap ditampilkan as is dengan
badge"; ERRORS M561): such a value is no longer empty. It is used as computed, from the published columns whatever the
status (so it reads no later decision: the look-ahead gate's Stage C2 case), and its bar is noted (`FlowNotes.distorted`,
`basis.ts basisDistorted`): the trade it opens carries `flags.distortions` kind `flow`, the run `FLOW_BASIS_CHANGE`
(the value used, the trades marked). The notes are per Flow entry: a bar where the window of any output of the computed
entry crosses (at most the ex bar itself more than the output the condition reads).

**13.3 Point-in-time indicators (sections 3, 5).** FL18, FL19, FL20, FL23, FL44, FL45, FL51 (`apps/backtest-worker/src/pit/`,
worker-only, admins only): the brokers chosen again on each candle from the anchor (FL18-FL20, FL44, FL45: `anchor`) or
start (FL23, FL51: `start`) to that candle with the Terminal's own choice, the Terminal's formula for them; FL23 is the
Terminal's `auto_c` chosen each day (K2 a): since EXEC-TERMINAL-INV-UI (user 2026-12-07, "Opsi B: FL23 juga diubah"; "1A
OK" and UD150 the same day) the "3 + 2" rule of `apps/edge-bff/terminal/src/calc/invPick.ts` (of the 20 brokers with the
largest buy + sell value from the start to that candle, the 3 net buyers with the highest positive Corr. of Broker P&L,
then the 2 largest net sellers of those 20, the next net buyers of those 20 filling places left; at most 5), its Corr. on
the closes up to that candle and the close before the start (the brokers named: at most 7, `LIST_MAX`); FL51 the top N loaders (lots-weighted cost, distance, share, one loader by
rank); every value empty for the first 5 sessions with data from the anchor; output `cohort_changed` (0/1). Equal to the
Terminal with named brokers on every candle after the warm-up, and with chosen brokers on the last candle. Forms: VALUE,
STATE, EVENT, window with a point-in-time side, a price, a constant or any other reference, checked by unit.

**13.4 Refusals (section 11).** All 422 with `field` and a message naming the fix:

| Code | When |
|---|---|
| `ANCHOR_REQUIRED` | a point-in-time indicator without its `anchor` / `start` date (or `"view"`) |
| `INVALID_ANCHOR` | not a real date YYYY-MM-DD |
| `ANCHOR_BEFORE_DATA` | before the stock's first broker day (a portfolio leaves the stock out) |
| `RANK_NOT_ALLOWED` | FL19 / FL20 with another rank than `net_buy` |
| `TOP_N_LIMIT` | more than 10 brokers |
| `CONDITION_RESTRICTED` | a point-in-time indicator without the right `flow_point_in_time`, enabled or not, at any depth |
| `CONDITION_UNAVAILABLE` | see 13.1; FL51 `end` |
| `FLOW_BUDGET_EXCEEDED` | more distinct Flow series than `limits.max_flow_series` (default 8) |
| `UNKNOWN_BROKER` | a broker code outside the reference list (every list of kind `brokers`: `brokers`, `num_brokers`, `den_brokers`, FL34 `inst` / `retail`); for a stock, a named broker of a point-in-time indicator without rows up to the period's end, (Stage C refused a named broker of any Flow indicator whose first row is after the period's end; Stage C2, M459: that broker is simply not a member before its first row, so no later row decides a run); a portfolio leaves the stock out |
| `UNKNOWN_FIELD` `context` | a body from the page that carries `context` (edge-bff) |
| `INVALID_CONTEXT` | rights that are not a list of distinct known rights; a malformed `allow` or `limits` (13.12) |

A refusal of the Screener's own validation of a grammar condition (for example `LIMIT_EXCEEDED`, `UNKNOWN_INDICATOR`,
`PARAM_OUT_OF_RANGE`, `METRIC_UNAVAILABLE`) reaches the client with the Screener's code, field, message and `details`
(Stage C, M458), as the Screener's contract lists them.

**13.5 Results (section 7).** New warnings: `PRICES_RESTATED` (K4 a, M449; Stage C2: an action whose basis says the close
carries it, `price` adjusted, or without that reading one on or before the boundary), `FLOW_PRE_2021` (decision 4),
`FLOW_BASIS_CHANGE`, `FLOW_SOURCE_GAP`, `FLOW_ROWS_DROPPED`, `FLOW_CROSSING_BOARDS`, `FLOW_LOTS_RESTATED` (Stage C2: a
`terms` action after the first session the Flow conditions read; the lots before it are on the prices' share basis),
`FLOW_COVERAGE` (ERRORS M1403: the trade flow a condition reads starts after the stock's first session of the period, or the
stock has none; `count`, `tickers`), `FEW_TRADES`, `OOS_STRADDLE`,
`DSR_SAMPLE_RULE`, `ANCHOR_INSIDE_PERIOD`, and `SURVIVORSHIP` in single mode too. The sensitivity grid can vary a grammar
threshold (`x_field`, e.g. `test.value`; 20 % steps of its base, cells the validation refuses are null), and, for a
yes/no condition, the first numeric setting of what it reads whose columns change it on the run's data (`x_param`
`setting`, `x_label`; or `none`, the stop axis only; section 7, EXEC-SENSITIVITY-FLAGS and its re-check of 2026-11-25). K6 a:
`meta.trials.owner {total, days}` and `robustness.deflated_owner`, a deflated Sharpe over the owner's distinct trials of
the last 90 days across every line, beside the line's; the page shows the stricter of the two and says whose trials it
counts (`src/api/adapt.ts strictest`, since 2026-12-24, ERRORS M1107; until then it showed the line's only). `ANCHOR_INSIDE_PERIOD` reads the enabled conditions only.

**13.6 Hashes (section 7).** K7 a: the worker hashes the request's hash form (`apps/backtest-worker/src/canonical.ts`):
parameters completed; a grammar condition equal to an indicator condition written as that condition; `window_bars` only
where a condition reads it; a grammar condition's lineage shape is its test at every depth without numbers
(`hash.ts testShape`). No lineage key changed; 7 of the 20 golden requests changed their variant and request hash once
(partial parameters of the page's Stochastic, Bollinger and Dip cards; `tests/hash-golden-k7a.json`). Stage C (M458):
with grammar conditions only, `window_bars` reads none of them, so it never decides the hash form (they are translated at
their common own window, or not at all); the lineage key is taken over `lineageForm` (each grammar condition that is an
indicator condition at its own window written as one), so one strategy keeps one line however its windows are set; an
indicator condition comparing the price with an output read one bar late (`compare-lag.json`, K5 a: the Donchian bands)
carries `compare_lag: 1` in its hash form, so a run after K5 a is another trial (same line) than one before it; and
`data_version` covers the brokers' classification when a grammar Flow condition reads the broker rows (FL34, `class:`
scopes).

**13.7 Worker API (section 8).** `/v1/validate {request, context}`, `/v1/signals {request, context}` (the bare request
still read: the worker deploys first), `/v1/jobs {job_id, request, context}` with `context {job_id, prior_trials,
owner_trials?, rights?, allow?, limits?}` (`allow` and `limits` in every context from EDGE multi-user Phase 3b, 13.12);
`context.rights` absent = none (fail closed). The catalog adds `flow_indicators` (`access` all
or admin, `available`, `reason`, `date_param`; `defaults` and `filled` for one the grammar computes with the Screener
core, UD306, UD308: the numbers a card opens at, over the whole history, and what a run fills in for a left-out number the
Screener's window lowers) and `limits.max_flow_series`.
`engine_version` covers the Screener core.

**13.8 edge-bff (section 9).** Owner and rights from the session (`app/rights.py`; `EDGE_ADMIN_OWNERS`, default
`EDGE_OWNER`); every worker call carries `context.rights`, a queued job's computed at dispatch; the catalog filtered per
session (the kept one too); result parts joined on `owner_key`. The Screener (K8 b): its anchored and inventory entries
marked `access: admin`, refused by screener-worker without the right, filtered from its catalog per session.

**13.9 Page (section 10).** The page does not compute grammar or point-in-time conditions and no module it imports
reaches `apps/backtest-worker/` (`tests/worker-only.test.mjs`, M456). Stage D (D6): the signals preview takes
`detail: {ticker, exit_signals?}` (one of `tickers`; `exit_signals` checked as a run's `exit.signals`) and answers
`detail` (contract.ts `PreviewDetail`): that ticker's entry conditions, exit signal conditions, entry and exit as tracks on
its own bars inside the period (index 0 its bar on `from`), with the preview's rules (a condition without a value is
false; the error a run would leave the stock out with is `detail.error`). The page draws the conditions it cannot
compute from it.

**13.10 Look-ahead gate.** `.github/workflows/backtest-lookahead.yml` (AGENTS.md "Backtest look-ahead gate"); real data:
`verification/backtest/lookahead/` (BBRI, GOTO, COCO, ALKA: 0 leaks, 2026-11-15; with the publisher's broker basis
2026-11-16: 0 leaks, COCO 799 sessions off the price basis without the factors and 0 with them). The gate also runs a
corporate action: the published world (adjusted prices, lots scaled back by the factor) gives the traded world's signals
on every bar whose window does not cross the action, and the engine on the data cut at t with the basis kept whole.
The cuts are derived from the series checked (re-check of 2026-11-25, `wf_c2fe2424-bf4/screener:recheck2/NEW-1`;
`apps/edge-bff/screener/tests/core/cuts.ts`, shared by the worker's gate files and the Screener's `asof.test.ts`): a
value on bar i that reads bar i+1 differs on the data cut at c only on bar c, and only where the full series changes
(a read clamped to the data) or is not the fill (a shifted array), so each output gets cuts on at least 4 of its change
bars (all when fewer) and on bars of two different values of it, beside the fixed cuts; the engine case adds the days
of the run's signals, entries and exits. A check also fails when one of its series changes in none of its cases (the
gate could not see a later read in it): the 20 candlestick patterns run at each setting's limits and options on every
stock, FL31 reads insider rows, the Screener's gate has a fourth ticker. Self-test: the category transforms and every
pattern read one bar ahead (clamped and shifted) are caught; on the fixed cuts alone 41 of those 44 passed.

**13.11 Page port (section 10; Tahap D, user 2026-11-15 "1 setuju, 2a", 2026-11-16 "Opsi C").** The 1:1 reference is the
user's design file (built on a compiled copy of the page; kept outside the repository, `tests/visual/compare.mjs` takes
its path). Its markup is `index.html`, its style blocks `src/styles/design.css` over the page's own `backtest.css` (one
change: the design's block 4 left `@layer edge-components` open and a stray `}` swallowed the rules after it; the layer
is closed before block 5). The agreed fixes (decision 2a):
- the builder can be closed on a phone and hides nothing it holds (`layout.ts`, the NARROW lane mode);
- the theme follows EDGE: the shell's key `edge-auth-monitor-theme` as the Screener and the Radar read it (`layout.ts
  applyTheme`), a change in another frame arrives as a storage event and redraws the palette, the charts and the
  overview; the design's own theme button is gone;
- the switches keep their contrast in dark mode (`design.css`, the knob on `--bg`);
- the search label of the builder counts the condition window's rows that can be added, "Search N indicators to add"
  (`condwin.ts condWinCount`; a row that says "Not in backtest" is not counted);
- the data source note (`api.texts.dataNote`) is shown in the view bar, one line before Full screen, its whole text as
  its title (`#dataNote`; under the header's title it pushed the header's last rows out of view, M460 item 5);
- the left header over the price chart (`#xsHd`) is built from the page's state (`header.ts`), not by a script that
  copies a hidden row's text; its elements keep the old ids (`ctxTicker`, `ctxTitle`, `ctxPeriod`, `lastRun`,
  `staleTag`); its texts are the design's ("Last run": net return · Sharpe · max drawdown · trades).

Everywhere else the page is the design's, also where the design cuts: the header clips the rows below its buttons (Agent
10 found two Stage D rules that wrapped the chips and scrolled the header without the user's approval: removed, M460
item 5). The formula bar is one row as tall as the design's and shows the chips that fit whole, "+N more" for the rest
(user 2026-11-16 at Gate 3: "2B"; `filterbar.ts fit`, again when the bar's width changes; the design cut them, at 1024
px only "A ADX > 25" was readable); on a phone it wraps and shows them all. On a phone
(600 px or less), under the decision's "hides nothing": the condition window takes the whole screen (the design's is at
least 760 px wide, so its Add buttons, Close and Done were off the screen), its categories a row that scrolls across,
each indicator's row in two or three lines, the strategy panel in the list's place while it is open; the results'
figures two to a row and the comparison box under the equity chart's title (`design.css`, the 600 px block; M460
item 6). A row the page cannot calculate says "Not calculated" (the design's and the builder card's word), a test card
with fields not valid yet "Check fields" (M460 item 7).

Parts: the formula bar above the chart (`filterbar.ts`: the entry rule and the first three active entry conditions as
chips with their lane letter; a setting that differs from its default in blue), the signal chart under the price pane
(`lanes.ts`: one row per entry condition with its letter, colour and name, the days it is true solid and the days it
still counts for the rule's window hatched, the entry row, the trades row, a switch per row, the trades shaded on the
price pane, a crosshair tooltip, the trade table after a run with the values on each trade's signal bar), and the
condition window (`condwin.ts`, replacing the entry workspace):
- its rows are the Backtest presets (`core/catalog.ts` LEGACY) and every entry of the Screener's catalog (`grammar.ts`,
  the Screener's own `entriesOf`). A registry indicator's choice that the page's own card writes exactly (a value, a
  level, an output crossing) makes that card, computed on the page; every other choice makes a card of kind `test`
  (13.1), the Screener's own card, computed by the worker (13.9);
- whether the Backtest can read a row is derived, never listed: the backtest catalog's `grammar_refusals` (the worker's
  reference kinds without a per-day value, `NOT_PER_DAY`), its `flow_indicators` (availability and reason of each Flow
  indicator; the point-in-time ones only in an admin's catalog, `app/rights.py`) and the Screener catalog's own
  availability of the entry; such a row shows "Not in backtest" with that reason;
- a Flow condition has the Backtest's window, the whole history (UD306, UD308, UD311, the user 2026-12-16: "306 307 308
  setuju", "Ok setuju"; ERRORS M796). The Screener's catalog fits a Flow condition to the 60 sessions it holds (K1): FL08,
  FL09 and FL21's built-in baseline opens at 59 and FL37's at 40 for the registry's 250, a Reference line's SD look-back
  at 59 for 120, a "Within" or an operator's length above what the window leaves is refused, an operator opens within half
  of it (FL01's percentile at 29 sessions), a line that reads more than 60 sessions is not offered. The backtest catalog's
  `flow_indicators[]` (the worker's `catalog.ts flowIndicators`, `backtestNumbers`) give per indicator `defaults` (the
  numbers a card opens at: the Screener core's `catalogParams` with no session cap) and `filled` (where the window lowers
  a number other than a Reference line's: what a run takes when the request leaves it out at the default setup). The page
  (`grammar.ts withBacktestDefaults`; again when the backtest catalog answers after the Screener's) opens at `defaults`,
  gives the entry an unbounded window (`sessions` Infinity: the shared `entries.ts`, `operators.ts` and `forms.ts` then
  refuse, leave out and shorten nothing for it; the worker's own limits hold), and states a `filled` number unless the
  card is at its default setup and shows exactly `filled` (`forms.ts flowRef`). The reason: a run fills a left-out number
  as the validation does (the worker's `grammar.ts checkTest`, the core's design window) and computes the filled request,
  so FL08's baseline left out runs at 59 (M796 said 250: measured on another path), and the page's first version
  (commit `1840c73b4`, never deployed) showed 250 while the run took 59. Stated, the number shown is the number run; a
  request saved before (left out) computes and hashes as it did; a card whose number changed is another variant (the
  wires that changed: the four baselines, the Reference lines' look-backs, FL01's operator length 29 -> 60, and the
  conditions newly offered; `tests/flow-defaults.test.ts` lists them). UD310 needs no change of the hash form: it already
  names the numbers the run computes (the worker's `tests/flow-defaults.test.ts`). A backtest catalog without `defaults`
  (an older worker) keeps the Screener's catalog. Checks: the page's `tests/flow-defaults.test.ts` (every Flow condition
  the window offers, at its defaults and at another setup: each number shown is the number the run fills and computes;
  the cards of `1840c73b4` caught; nothing refused or shortened for 60 sessions; every line offered) and the worker's
  `tests/flow-defaults.test.ts` (through the run's own path: left out runs at `filled`, a card as the page sends it runs
  every number it shows, the hash form runs the series of its request);
- side (entry, exit), search, sort, categories, a resizable rail, Customize (a popover), the strategy panel (a tab on a
  phone), and the keyboard as the design: `/` the search, arrows the active row, Enter adds or removes it, Escape closes
  the popover, then the window, and gives the focus back; Tab stays inside the window;
- the condition limit holds as everywhere (`reg.ts withinLimit`); "My metrics" are kept in this browser (`ml.my`, a
  convenience of the viewer, never a setting of a run).

A new indicator's default threshold (`reg.ts regMedian`) is the median of its values on the shown ticker's bars before
the period's start, and only when they hold fewer than 20 values the bars up to the period's end; it never reads a bar
after the period. Checks: `tests/smoke/smoke.mjs` (the condition window, the theme that follows EDGE, every step of the
page on the stub API; in CI, `.github/workflows/backtest-page-smoke.yml`, user "3A"), `tests/visual/compare.mjs` with
`diff.py` (the design against `?fixture=design` at 1440, 1024 and 390 px, light and dark; by hand, the design file is
not in the repository).

**13.12 Plan items and limits on the worker (EDGE multi-user Phase 3b; user go 2026-11-17 "Aman, lanjutkan";
`verification/edge_multiuser/access_tiers/CONTRACT.md` 8b "3b in detail" and "3b follow-up", user decision 2026-11-18,
O3b-1).** Every context (validate, signals, jobs) carries, beside `rights`:
- `allow` `{"indicator", "flow_indicator", "candle_pattern", "screener_metric"}`: each `"*"` (every id, lab included) or
  a list of distinct non-empty ids (possibly empty), the principal's grants edge-bff expands against `releases.json`
  (the indicator and Flow kinds from the Terminal's grants, `terminal.indicator` and `terminal.flow_indicator`: "gate-nya
  adalah terminal", so the Backtest never offers an item the Terminal closes).
  All four kinds are named; another key, a missing kind, `"*"` misspelt or a repeated id is 422 `INVALID_CONTEXT` at
  `context.allow.<kind>`. The worker does not require the list sorted.
- `limits` `{name: whole number}`: the plan's own per-request ceilings, each taken as `min(worker's, plan's)`, never
  more: `max_positions`, `max_portfolio_tickers`, `max_conditions`, `max_flow_series`, `monte_carlo_runs` (at least 1),
  `max_download_bytes` (at least 1), `max_broker_rows` (at least 0), `max_timeframes` (at least 1). Any other name
  (also `timeout_seconds`, `queued_per_owner`, `window_bars`: not per-request limits of the worker) is 422
  `INVALID_CONTEXT` at `context.limits.<name>`. A check then refuses with the plan's value in `details.allowed`
  (`LIMIT_EXCEEDED`, `INVALID_PORTFOLIO`, as section 3). The catalog keeps the worker's own limits.
- `max_timeframes` (EXEC-MULTI-TIMEFRAME UD179 B; UD180 A, the user 2026-12-10: "A") is the one limit edge-bff sends
  today, from the plan's `backtest.max_timeframes` (`app/allow.py WORKER_LIMITS`, migration `20261210_050`; no plan
  holds one yet, the admin's `*` never sends one). The worker has no value of its own (core `Limits.max_timeframes`
  optional; `access.ts applyLimits`): the plan's is the limit. It counts the different timeframes one backtest
  combines, daily as one: the run's own and every condition's, entry and exit, a switched-off condition too (it stays
  in the request, as `allow.timeframe` holds it); a condition that reads the broker data reads daily and counts as
  daily. Above it `checkRequest` and `checkSignalsRequest` (so `/v1/validate`, `/v1/signals`, `/v1/jobs` and the job's
  own re-check) refuse 422 `LIMIT_EXCEEDED` at the condition that brought the first timeframe beyond the limit,
  `details {limit: "max_timeframes", allowed, needed, timeframes: [{timeframe, base, conditions: [ids]}]}`, the message
  naming each timeframe with its conditions and the way out with a right and a wrong example (core `tflimit.ts`,
  shared with the Screener).
- Deploy order: step 1, the worker took both as optional; step 2, edge-bff sends them on every call (`"*"` for every
  kind with the switch off); step 3 (the 3b follow-up), the worker requires `allow`: a body without a context, or a
  context without `allow`, is 422 `INVALID_CONTEXT` at `context.allow`, the message naming how to pass it with a right
  and a wrong example (`access.ts ALLOW_HOW`). A `/v1/signals` body without the `{request, context}` wrapper (the bare
  preview of an edge-bff from before P5) is refused the same way. `limits` stays optional (absent: the worker's).
- `context.served` (UD666; absent: none): the indicators the account has the public face of (`screener/src/core/served.json`). `/v1/validate`,
  `/v1/signals` and `/v1/jobs` refuse a setting or an output the face does not offer, 422 `INVALID_CONDITION` at its place, and the
  sensitivity grid of a run varies no setting of such an indicator (the next axis of the entry, else `x_param` `none`; `run.ts`).
- Internal calls (tests, the look-ahead gate suite: `checkRequest`, `checkSignalsRequest`, `runJob`, `runSignals`
  without `allow`) get every item; only the HTTP layer (`server.ts contextGrants`, `checkJobBody`) reads the context.

An item outside `allow` is **403 `CAPABILITY_REQUIRED`**, `field` the JSON path of the item's id, `details {kind, id,
capability}`, `capability` the family key edge-bff expands for this worker (`access.ts FAMILY` = edge-bff
`app/allow.py FAMILIES`, held by `tests/test_allow.py`): `terminal.indicator:<id>`, `terminal.flow_indicator:<id>` (the
Terminal's grants since the 3b follow-up), `backtest.candle_pattern:<id>`, or `screener.metric:<id>` (a test condition
reads the Screener's metrics). The message names the item and says the plan does not include it, for example
`exit.stop.line.indicator: the indicator I09 is not included in your plan (terminal.indicator:I09); remove it or change
the plan to run this strategy.` (right: a strategy whose items are all in the plan; wrong: a stop on a line the plan
lacks). edge-bff relays it and adds `display_name` (the catalog's, "Terminal indicators: I09").

Where (`apps/backtest-worker/src/validate.ts`, `access.ts`, `grammar.ts testItems`), enabled and switched-off conditions
alike (both are stored with the job):
- `exit.stop.line.indicator` and `exit.trailing.line.indicator`, whatever the stop and trailing modes (`lineItems`,
  checked first, after the request's shape);
- a registry indicator condition's `indicator` (`entry.conditions[i].indicator`, `exit.signals.conditions[i].indicator`);
- every reference of a grammar test at any depth (`...test.metric.indicator`, `...test.rhs.indicator`,
  `...test.signal.lhs.metric`, a window's `...test.test...`, a transform's `of` and `args`): an indicator reference's
  `indicator` (kind `indicator`), a Flow reference's `metric` (`flow_indicator`; a point-in-time version keeps its FL id
  and still needs the right `flow_point_in_time` after it), a pattern's `type` (`candle_pattern` for an id of
  `candle-registry.json`, else `screener_metric`), a cross-section `metric` and a universe `attr` (`screener_metric`;
  then refused anyway as not per day, 13.1);
- the signals preview's `entry.conditions` and `detail.exit_signals.conditions` (that path; its other refusals keep
  `exit.signals.conditions`, as before).
The plan check of a condition list comes before the other checks of its conditions. Not checked by id: a transform's
`fn`, a price field and a rank (no catalog id); the Screener's four transform metrics `hi52`, `lo52`, `rs` and
`vol_ratio` (on the wire they are transforms, with no id). A legacy `price_action` or `flow` card whose `type` is a
catalog id is checked by that id at `...conditions[i].type` (`validate.ts legacyItemKind`, derived from the registries
at load: a `screener-metrics.json` metric id is `screener_metric`, a Flow id of the Screener registry, the Terminal's
FL ids and `fnet`/`ksei_net`, or a card of the core's flow group, `catalog.ts LEGACY` group `flow`, is `flow_indicator`,
a candlestick id `candle_pattern`); today `breakout`, `volspike` and `macross` (`screener.metric:<id>`) and `fnet`,
`broker` and `top5` (`terminal.flow_indicator:<id>`). A job is checked at the hand-over and again on the job thread
(`run.ts runJob`), so a queued job edge-bff dispatches with a narrower `allow` ends `FAILED CAPABILITY_REQUIRED`.

**The built-in options (O3b-1, user decision 2026-11-18).** Some options compute a catalog item without naming its id.
The user's words: "Semua indikator technical sekarang dibuka, ya ditutup potentially hanya indikator yang sifatnya flow
... ADX, RSI, dan sebagainya, pokoknya indikator yang untuk yang technical by nature itu nanti bisa diakses oleh user
berbayar" and "menu yang akan ditutup di terminal adalah menu yang sifatnya flow". So:

| Option | Computes | Gated |
|---|---|---|
| `portfolio.rank_by` `adx` / `vol` / `rsi` | I07 / I35 / I13 (`signals.ts rankScores`) | no: part of the Backtest |
| `portfolio.rank_by` `fnet` | the Screener flow entry `fnet` | yes, by `fnet` at `portfolio.rank_by` (`signals.ts RANK_ITEM`) |
| the legacy `price_action` card `macd` (and `dip`) | I06 (`dip`: the day's return) | no: part of the Backtest |
| the ATR stop, the ATR target, the chandelier trailing stop | I30 (`engine.ts atrParams`) | no: part of the Backtest |
| the legacy `flow` cards `fnet`, `broker`, `top5` | broker data | yes, each by its own id (catalog items, `releases.json`) |

`RANK_ITEM` in `core/signals.ts` names the item each ranking reads (`null` for none); `validate.ts checkRequest` gates
from it, before the broker data is asked for, so a new ranking that reads an item is gated by declaring it there
(`tests/c1-phase3b.test.ts`). A new legacy flow card is a catalog item by its group: edge-bff
`tests/test_releases.py` derives the flow ids from `LEGACY` and fails until `releases.json` lists it.

## 14. EXEC-MULTI-TIMEFRAME (2026-12-07): intraday timeframes

User decisions in `EXEC.md` EXEC-MULTI-TIMEFRAME: the go "A - jalankan" (intraday on the beta now, with the end-of-day
intraday data, and the door for real-time bars), "2A", UD172 B, UD173 B, UD175 B. A request without `timeframe` (or
with `"daily"`) is the request it was before: the same validation, data, numbers and hashes (the golden hash tests, the
engine, result and stats suites and the page's own vitest suite are unchanged). Everything below concerns a request
with an intraday `timeframe`. Code: `core/timekey.ts` (bar keys), `core/frames.ts` (as-of alignment), `core/barsource.ts`
(the real-time door), `core/engine.ts tickerCalc`, `backtest-worker/src/run.ts` (`checkTimeframes`, `groupsOf`,
`marketOf`), `validate.ts timeframesOf`; tests `apps/backtest-worker/tests/intraday.test.ts`, `timeframe.test.ts` and the
look-ahead gate.

**14.1 Request (sections 3, 9).** `timeframe`: `"daily"` or an intraday timeframe the catalog lists (`timeframes`:
`5m`, `15m`, `1h`, `4h`, derived from IHSG's manifest, never a list in code); in `BacktestRequest` and the signals
preview. Each condition may carry its own `timeframe` (UD172 B): the run's (left out) or a higher one, `daily`
included. A condition that reads broker data (a legacy `flow` card, or a test with a Flow reference) is computed on the
daily bars whatever the run (its `timeframe` left out or `daily`). Refusals, each with its field and the way out:
- `INVALID_TIMEFRAME`: a value that is no timeframe (`timeframe`, `<conditions>[i].timeframe`), a condition timeframe
  below the run's, or a broker-reading condition on an intraday timeframe;
- `CAPABILITY_REQUIRED`: an intraday timeframe the plan does not hold (allow kind `timeframe`, family
  `backtest.timeframe`), at `timeframe` or at the condition's `timeframe`. The kind is optional in `context.allow`: an
  edge-bff that predates it sends four kinds and is read as no intraday timeframe (fail closed); `daily` is never gated;
- `TIMEFRAME_UNAVAILABLE`: a timeframe IHSG's manifest does not publish (`run.ts checkTimeframes`, before any
  download), at `timeframe` or at the condition's `timeframe`;
- `PERIOD_AFTER_DATA`: `period.to` after the last session of the run's timeframe on IHSG.

`max_hold_bars`, `window_bars` and the conditions' own windows count bars of the run's timeframe; the Flow parameters
stay in sessions. `period.from`/`period.to` stay dates: every bar of the session `to` is inside the period
(`timekey.ts periodEnd`, `inPeriod`).

**14.2 Data (section 2).** The worker asks `/bundle {ticker, datasets, timeframe}` and reads `datasets.intraday`
(`{timeframe, files, first, last, rows, bars_per_year, timezone, utc_offset_seconds}`; files `t,o,h,l,c,v`, `t` UTC
seconds made into keys on the exchange's clock with `utc_offset_seconds`, `datafile.ts intradaySeries`); a locked
intraday dataset is `DATA_UNAVAILABLE`. The daily `price`, `broker` and `events` datasets come with it, because the
broker data, the corporate actions, the 35 % distortion cap and the daily conditions are per session. A higher timeframe
a condition reads is a bundle of its own (`datasets: []` with that timeframe), asked only when a condition reads it, for
IHSG and each stock. A stock without bars of the run's timeframe is `DATA_MISSING` (field `<ticker>.intraday`): a single
run fails, a portfolio leaves it out. A stock without the bars of a higher timeframe a condition reads gets
`TIMEFRAME_UNAVAILABLE` from that condition: a portfolio leaves it out only when its entry cannot switch on without that
condition (`signals.ts EXCLUDED_CODES`, as section 4), a single run fails. The bars a year (`bars_per_year`) are read once
per run from IHSG's bundle of the run's timeframe (UD175 B: the value of that day; it shifts as sessions are added) and
recorded in `meta.bars_per_year`.

**14.3 Bar keys, calendar and as-of (sections 4, 5).** A daily bar is `YYYY-MM-DD`; an intraday bar is
`YYYY-MM-DDTHH:MM`, its open on the exchange's clock (WIB). The result calendar is the union of the bars of IHSG and the
picked stocks of the run's timeframe inside the period, as section 4. A value of another timeframe is read on a bar of
the run as of its close (`frames.ts alignIndex`, `knownKeys`): an intraday bar is known at its close (`closeKey`: open
plus the timeframe, held to its session's end), a daily bar's price at its session's end (the latest bar of the market or
the stock that session: post-close trades end at 16:10-16:15 on some days), and a value that reads broker data or
corporate actions after its session, so from the first bar of the next session (decision "2A"). A forming bar is never
read: the published files hold completed bars only, and `barsource.ts` (the door for a real-time tail) hands over only
bars whose close is at or before the moment asked. The portfolio's ranking `fnet` and the 20-session average value
(`min_avg_value_20d_idr`) are the daily frame's, read as of; ADX, RSI and the volume ratio are the run's bars'.

**14.4 Event clock (section 6).** The section 6 clock runs per bar of the calendar. Differences:
- an entry signal on the stock's bar `j` buys at the open of the next calendar bar; when the stock has no bar there (no
  trade in that span) it buys at the open of its own next bar of the same session; none left in the session is
  `no_next_bar` (a fill is never carried to another session);
- the auto-rejection gap test (`skip_ara_open_gap`) compares the fill's open with the close of the session before the
  bar's session, not with the previous bar's close (the IDX limits are set on the previous session's close);
- corporate actions and the distortion notes are read on the daily bars and placed on the run's first bar of their
  session;
- the pre-opening auction is not in the intraday bars since 2024-12-09 (ERRORS M315): the first bar's open of a session
  is the first continuous trade, not the auction price.

**14.5 Results (section 7).** `dates` are bar keys. The statistics are per bar of the run, annualised with
`meta.bars_per_year` instead of 252 (UD173 B): CAGR (years = bars / bars a year), volatility, Sharpe, Sortino, alpha;
the rolling Sharpe's window is half the bars a year (the six months of the daily 126); the monthly and annual tables
group by the bar's date; the weekday table takes one value per session (its last). `meta.timeframe` and
`meta.bars_per_year` are present in an intraday result only. Trials: a trial's Sharpe is per bar of its run, so trials
of different timeframes are not comparable: the timeframe is in the variant hash and in the strategy line
(`hash.ts lineageShape`), so `prior_trials` are of one timeframe, and edge-bff's `owner_trials` holds the owner's trials
of the job's timeframe only (`app/backtest.py owner_trials`, `timeframe_of`); `sr0` is annualised with the run's bars a
year. Size, measured 2026-12-07 on synthetic 5m data (`node` in the container, sensitivity and 1,000 Monte Carlo runs
on): one year (17,640 bars) single 0.9 s, peak 244 MB, result 2.2 MB JSON (0.3 MB gzip); a 12-stock portfolio 3.0 s,
peak 416 MB, 5.0 MB (1.4 MB gzip); three years portfolio 10.5 s, peak 837 MB, 15.9 MB (4.3 MB gzip), against
`BACKTEST_MAX_RESULT_BYTES` 32 MiB. The published 5m history is about five months (since July 2026), so the series is
not thinned; it is thinned for the charts only when a timeframe's history would cross the limit (EXEC-MULTI-TIMEFRAME,
carried part).

**14.6 Catalog and access (sections 8, 9).** `GET /v1/catalog` lists `timeframes` `[{timeframe, first, last,
bars_per_year}]` from IHSG's manifest, shortest first. edge-bff keeps in a session's catalog only the timeframes the
worker accepts from that principal (F4a, 2026-12-10, `app/catalog.py timeframes_kept`: the worker's allow `timeframe`,
`'*'` or a list of ids); an entry it keeps that is not released carries its stage as `release` (the admin's lab
timeframes on the beta, which the page names "1h (lab)"). A timeframe is not listed in `releases.json`, so it is lab:
the live site lists none. The worker's `CAPABILITY_REQUIRED` still refuses a request that names one anyway. The plan's
cap on the timeframes one backtest combines is `access.limits` `backtest.max_timeframes` (UD179 B, UD180 A), sent to the
worker as `context.limits.max_timeframes` (`LIMIT_EXCEEDED`, core `tflimit.ts`). terminal-api's `/manifest` names the
intraday timeframes (`intraday`), or `{locked, capability}` for an account without `terminal.dataset:intraday`.

**14.8 The page (F4c, 2026-12-10; `src/timeframes.ts`).** While the catalog lists no intraday timeframe and the
strategy reads none (every plan today, and the live site), the page is the daily page: no Timeframe field, no choice on a
card, its labels in days, its requests without `timeframe` (the page's vitest suite and the daily smoke steps are
unchanged; `tests/timeframes.test.ts`). Otherwise:
- step 1 has a Timeframe field (the run's bars) with the span its bars are published for (`timeframes[].first`, `last`);
  each card has its timeframe in its head, the run's or a higher one, sent as the condition's `timeframe` only when
  higher (`request.ts wire`). A card that reads the broker data or another daily-only reference shows Daily, fixed,
  with the reason (`screener/src/core/dailyonly.ts`, one source with the worker's refusals: `backtest-worker/tests/
  intraday.test.ts` holds the two lists equal). A new run timeframe drops a card's own timeframe that is not above it;
- the plan's cap: a choice that would pass `backtest.max_timeframes` is shown disabled with the reason ("over your plan's
  N timeframes"), and adding, switching on or applying a template that passes it is refused with the same words
  (`reg.ts withinLimit`), counted as the worker counts (core `tflimit.ts`: Daily counts, a switched-off card too, a
  broker-reading card as Daily);
- the chart of an intraday run shows that ticker's bars of the run's timeframe (`/bundle {ticker, datasets: [], packs:
  true, timeframe}`, `live.ts intradayOf`; the times on the exchange's clock, `shared/bar-time.ts`), and every lane is
  the preview's track from the worker (a `Compute` with `workerOnly`): the as-of reading of a card's higher timeframe is
  the worker's (`frames.ts`), never the page's. The page holds one timeframe's bars at a time (`env.ts useTimeframe`: a
  switch drops the other's and a late answer of the old one is dropped). No broker data is loaded for an intraday run;
- labels name their unit: "Max holding (1h bars)", the entry window in 1h bars, a card's length "Bars (1h)" (a Flow
  card keeps sessions); the results header "· 1h bars"; the trade list's Bars and the bar's time ("2026-12-08 10:00",
  `format.ts keyText`; the CSV keeps the keys, columns `entry_bar`, `exit_bar`, `bars`); Risk's per-bar rows (Best bar,
  VaR 95% (1 bar)) and the bars a year that annualise; the comparison lines read the ticker's closes of that timeframe;
- the default end (`publishedThrough`) is the earliest of the data's last day, the broker data's (a run with Flow cards)
  and the last session of the run's timeframe.
Measured 2026-12-10 (`PAGE_PERFORMANCE.md` rule 5; the smoke build, Chromium in the container, 8,400 5m bars per stock,
above the about five months published): Daily to 5m with the chart and lanes drawn 138 ms the first time, 76 ms again;
zoom 81-98 ms; a results tab 68-203 ms (Returns 203, Overview 157; on Daily 152 and 112-117 ms already, ERRORS M631).
Smoke: `tests/smoke/smoke.mjs` steps "intraday:" on `?intraday=1` (1h and 4h bars at the lab stage, a plan of 2
timeframes; in CI, `backtest-page-smoke.yml`).

**14.7 Look-ahead gate (section 13).** `apps/backtest-worker/tests/lookahead.test.ts` runs a synthetic intraday market
(1h bars, the 4h and daily bars they aggregate to, a stock that misses sessions, broker rows per session): every bar of
a run on 1h bars with conditions on 1h, 4h, daily, a breakout, a broker value, a Flow test and a 4h window equals the
value computed on the data cut at that bar (broker rows of the bar's session left out), with self-tests that a daily
value read from the session's first bar and a broker value read at the session's end are caught; whole-run ledgers equal
at session-end cuts.
On real data (F5, 2026-12-10; `verification/backtest/lookahead/real_intraday.ts`, README "2026-12-10, intraday"): 1h,
15m and 5m runs of four stocks against the exchange's real hours, 0 problems (no frame bar read before it is complete,
no value differing on 493 cuts, no whole run differing), every self-test caught. The rule of 14.3 holds a higher bar to
its nominal close, so it is conservative at the exchange's breaks: a morning 4h bar (complete at the 12:00 pause) is
read from the first afternoon bar, a Friday morning 1h bar the same, and on a 5m run the 15:45 15m and 1h bars (complete
at 15:50, the pre-closing auction) from the 16:00 bar: one frame bar later than possible, never earlier (UD183: the user kept the rule on 2026-12-10, "biarkan", option A;
revisited when the real-time door is opened).
Daily runs give what they gave before to the byte (`verification/backtest/golden_daily`, ten requests and their full
results, `origin/main` against the branch).

### 14.9 EXEC-ALPHA-SMI-MTF (2026-12-14): a formula that reads other timeframes (UD252, UD255 A, UD256 A, UD257 A)

- An indicator parameter with `reads_timeframe: true` in `indRegistry.json` (carried into `backtest-registry.json` by
  `build-registry.mjs`) names a timeframe whose bars the formula reads (EDGE SMI Multitimeframe I67: `tf1`-`tf3`,
  `5m`, `15m`, `1h`, `4h` or `daily`). `registry.ts` `readsTimeframes` lists them for a call, `indicatorTimeframes` for a
  whole condition (an indicator condition or any `{kind: 'indicator'}` reference inside a test; an explicit stack, M524).
- Such a formula receives `bars.mtf` (terminal `calc/mtf.ts` `MtfInput`): the Calc's timeframe, the key each of its bars'
  close is known at and the bars of each named timeframe (`Calc.withFrames`, from `meta.frames` in an intraday run or
  `meta.readFrames` in a daily run; `readFrames` never marks a run intraday). The formula puts a value on a bar as of
  that bar's close by the rule of `frames.ts` (a higher timeframe from its nominal close, UD183 and UD256 A; a lower one
  gives its last bar inside the bar, UD255 A); `backtest-worker/tests/mtf_align.test.ts` holds `calc/mtf.ts` equal to
  `frames.ts` and `timekey.ts`. A timeframe not loaded or not published gives no value.
- The worker loads those timeframes for any run, a daily one included (`validate.ts` `timeframesOf` → `checked.frames`,
  `run.ts` `groupsOf` and `marketOf`, `engine.ts` `tickerCalc` builds `readFrames`), requires an intraday one in the
  plan (`timeframe` item) and counts each in `max_timeframes` at the parameter's place (UD257 A).
- The look-ahead gate runs such a formula with stand-in frames derived from the bars it is given (`calc/mtf.ts`
  `probeMtf`): cut at t, the frames are cut at t too.
