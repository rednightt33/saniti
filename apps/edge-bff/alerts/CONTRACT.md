# EDGE alerts: the contract

EXEC-TERMINAL-ALERTS (go user 2026-12-17: "Go 1A 2A"). The decisions this contract follows are recorded there and in the
pending-decisions register (UD324-UD337). Mockups: `verification/terminal_api/alerts/` (ALERTS_MOCKUP.html, the
dialog; TERMINAL_RIGHT_PANELS_MOCKUP.html, the Terminal's rail and panels; ALERTS_PAGE_MOCKUP.html, the page).

This file says what each part owns and what crosses between them. A change here is a change of the contract: the parts
change with it in the same commit.

## 1. The parts

| Part | Owns | Never does |
|---|---|---|
| edge-bff (`app/alerts.py`) | the tables (section 4), the public routes (section 5), the plan limits, the log, the email outbox rows, the stream to open pages | compute a condition |
| alert-worker (`apps/alert-worker`, private) | evaluating the active alerts it was handed on new bars: the shared condition grammar (`apps/edge-bff/screener/src/core`), drawing geometry (`apps/edge-bff/shared/alert-geometry.ts`), triggers | read or write PostgreSQL; reach edge-bff; send an email; know a person |
| Terminal (`apps/edge-bff/terminal`) | the dialog, the entry points, the rail and the Watchlist and Alerts panels | decide a limit (the server answers) |
| Alerts page (`apps/edge-bff/alerts`) | the full list, bulk actions, the log, CSV | |
| shell (`static/index.html`) | the toast, the browser notification, the sound, on any EDGE page | |

The worker follows the backtest worker's pattern (`apps/backtest-worker`): market data only through terminal-api and
its presigned files, live bars from the Redis of `idx-redis-worker` with the read-only user (`EDGE_LIVE_REDIS_URL`,
D-1 A), and a private HTTP API that edge-bff calls with a key (`ALERT_WORKER_URL`, `ALERT_WORKER_KEY`; section 5).

## 2. An alert

```jsonc
{
  "alert_id": "a_…",                 // server-made
  "name": "ANTM trend line break",  // 1-120 chars; default made from the conditions, with parameters (7A)
  "message": "{{ticker}}, {{interval}} crossed the trend line at {{close}}", // 0-1000 chars, placeholders (section 2.4)
  "ticker": "ANTM",                  // an IDX code ^[A-Z0-9]{1,12}$, or an instrument of the asset door CLASS:CODE ("CRYPTO:BTC"; EXEC-COIN-ALERTS)
  "timeframe": "1D",                 // 5m, 15m, 1h, 4h, 1D, 1W, 1M, and 30m on a coin; a Flow condition makes it "1D" (daily broker data)
  "conditions": [ … ],               // 1-5, all on the same bar (AND); section 2.1
  "trigger": "bar",                  // once | bar | bar_close | minute (3B; default bar)
  "expires_at": null,                // ISO time or null (open-ended); End of day = 23:59 WIB of the day
  "notify": { "toast": true, "browser": true, "email": false, "telegram": false, "sound": "chime" }, // sound null = off; telegram may be left out (false; section 8)
  "status": "active",                // active | paused | triggered (once only, fired) | expired
  "created_at": "…", "updated_at": "…", "last_fired_at": null, "revision": 1
}
```

### 2.1 A condition

One of three kinds. Every kind reads the alert's ticker on the alert's timeframe.

**On a coin (EXEC-COIN-ALERTS, the user 2026-12-30: "supaya alert worker juga bisa mendeteksi kripto dan indikator-indikator futures yang ada di kripto"):**
- its candles are UTC's: a day ends at 00:00 UTC, a week with its Sunday; there is no market hour, no IHSG and no broker, so a Flow reference and `vs_index` are refused by name;
- a series may be a futures indicator: `{"kind": "contract", "indicator": "DV05", "output": "long_beyond", "params": {...}}`, with the settings it has on the chart, its Reference line and "Read by" included. What can be read of
  each is one list for the window and the worker (`terminal/src/app/lab/deriv/alertOutputs.ts`): 17 of the 21. Not: All vs Top Traders (a day late), and Loaders and the two Inventories (a period, not a candle). A figure drawn below zero is told as the size it is;
- an alert with a futures indicator reads whole candles alone (`reads_contract` of `/v1/validate`): closed, and with what its formula asks for: the trades up to 150 seconds after the close, open interest and accounts up to 15 minutes; what never comes is unknown and not
  taken from the candle before (ERRORS M1765). The triggers offered are Once only and Once per bar close; `bar` fires at the close, `minute` is refused (M1777);
- a sum since the first candle that is loaded (the futures CVD shown as Cumulative; OBV, PVT, ADL, NVI, PVI) has no fixed height below 1D: a number or a drawing beside it is refused, how far it moves and its own line are not (M1769);
- the indicators are lab items (`allow.py` REFERENCES `contract`): the beta's admin holds them, no plan does. The Alerts page's build has no lab item's name: `src` carries the figure in words (`says`, `out`; M1775);
- of a breakout (`DV21`; EXEC-BREAKOUT-ALERTS, the user 2026-12-31: "Oke, tambah alert juga") each thing that happens is an event of the candle on which it is known: `new_up`, `strong_up` (as many supports as the mark, counted on the
  breakout's own candle), `held_up`, `failed_up`, `retest_up`, and the same with `_dn`. Only a strong one reads the supports, so only it waits for open interest (while that support is on); one that ends on the very candle another
  begins is told there (ERRORS M1833);
- `{{ticker}}` reads BTC, the time of a candle is said in UTC, and the exchange's "delayed about 10 minutes" is not said.

**The lab indicators of a share (EXEC-BREAKOUT-ALERTS):** `{"kind": "contract", "indicator": "FL902", "output": "new_up", "params": {...}}`, of the same list: FL901 Exhaustion, FL902 Breakout Quality, FL903 Absorption (`terminal/src/app/lab/shares`), on the
beta's admin alone as the futures ones. Of its settings an alert keeps those that change a figure (the registry's `drawn` are left out).
- the Trade Flow indicators FL58 to FL62 (EXEC-TRADE-FLOW-IND UD641, the user 2027-01-02: "bangun jg untuk trade flow") are of the same list and the same form (`"indicator": "FL58", "output": "net"`), made from their entries in
  `flowRegistry.json` (`needs` trade_flow): each drawn line, its sides beyond a level (`zone_1`, `zone_2`), and `value_above`, `value_below`, `value_out` against the chosen Reference line. Net Ratio has `imb`, `share`, `net`, `buy`, `sell`, and its line is
  the Flow share's in that view and the net's in the others (`lab/shares/tradeFlow.ts`). The chart's `plot`, colours and money settings are no setting of an alert; as a `{"kind": "flow"}` reference the five stay refused;
- what the prices alone tell (FL902 `new_`, `held_`, `failed_`, `retest_`) is read when the candle has closed, on 1D, 1W and 1M; the worker answers `reads_contract: true`, so `minute` is refused; a running day is never judged;
- what reads the brokers and HAKA/HAKI (every output of FL901, FL903 and FL58 to FL62, FL902 `strong_`) is a Flow alert: `reads_flow: true`, 1D, `once` or `bar`. The two files of a day are published apart: its day counts once both are there, however late the
  second is, and it fires with that day as its data date. A stock with no day that has both is refused when the alert is made;
- refused with the reason: a mark its switches cannot reach (the brokers' own support is never known of no broker, nor of all of them), chosen brokers without one, another timeframe, a coin.

- **`test`**: `{ "kind": "test", "test": <Test> }`, a test of the shared condition grammar
  (`screener/src/core/contract.ts` `Test`: value, state, event with `within: 1`, window, and the A1 additions: the event
  operator `crosses` (either way) and the test kind `channel`). The sixteen conditions of the dialog map onto it:

  | Dialog | Grammar |
  |---|---|
  | Crossing / Crossing Up / Crossing Down | event `crosses` / `crosses_above` / `crosses_below`, `within: 1` |
  | Greater Than / Less Than | state `gt` / `lt` |
  | Above By / Below By (EXEC-ALERT-LINE-GAP) | value `ge` X / `le` −X on transform `gap` of the line, `args` `{unit: price \| pct \| sd, base: close \| high \| low \| open, length: N}` (N for `sd` only, 5-250, 20); offered only on a price field against a line on the price scale |
  | Above or Below By (UD545) | value `outside` −X′ and X′ on the same transform `gap`, X above 0; `outside` is past its bounds, so X′ is the last number below X (alertModel.ts `justBelow`) and exactly X fires, as for Above By |
  | a price against a Flow line's Deviation band (UD548) | the same transform `gap` in `sd` (`length` the band's length) against `+sd` for the upper band, `-sd` for the lower: Crossing, Crossing Up and Down an event, Greater and Less Than a state, the four channels `of` the gap between `-sd` and `sd`. It equals the drawn band on every bar (dialog-contract.test.ts); words "Upper band (2 std dev)", "bands (2 std dev over 60 bars)" (shared/alert-words.ts `bandWords`, read back by `bandTestOf`) |
  | a Flow value against its own Reference line (UD545) | event on the output `<series>_above`, `<series>_below` or, for a Standard deviation band, `<series>_out` (terminal calc/flow.ts `withRefTests`) `crosses_above` 0.5 ("Starts"), or the streak window ("Holds for"); `params` with `ref` and the numbers of that line. `value` and `target` of the firing are the series and the line it is past, not 0 and 1 |
  | Entering / Exiting / Inside / Outside Channel | `channel` with `op` `enters` / `exits` / `inside` / `outside`, `upper` and `lower` each a series or a value |
  | Moving Up / Moving Down (units) | value `ge` X / `le` −X on transform `change` with `bars` N |
  | Moving Up % / Moving Down % | value `ge` X / `le` −X on transform `change_pct` with `bars` N; offered only on a series whose unit stays above zero (6A, from the registry `unit`) |
  | a signal (EDGE, candle pattern, Flow flag) | event on the output `crosses_above` 0.5, `within: 1` ("Appears") |
  | a state that lasts | window `streak` N on state `gt` 0.5 ("Holds for N bars"); "Starts" = the signal case |
  | a category changes | transform `category_change` / `in_categories` (From … To …) |

  An indicator in a condition follows the indicator's settings on the chart (UD464 nomor 5, the user 2026-12-19: "alert should
  stick to value"; replacing 7A/7B; EXEC-ALERT-LAYOUTS L1). A condition names the chart's indicator each of its sources was
  read from: `src: [{at, iid, layout_id?}]`, `at` the source's place in the condition ("test.signal.lhs", "subject"), `iid`
  the indicator's id on the chart (16 lowercase hexadecimal digits, kept with its settings in `ml.ind.v1`; a pane
  indicator's is its pane's id), `layout_id` the layout it is in (absent: the chart without a layout). It is edge-bff's
  alone: edge-bff checks it (each place an indicator or Flow source of the condition, each once, at most 8), keeps it
  through the worker's normalization and leaves it out of the worker's check and feed. When that indicator's settings
  change on a page of that layout, the Terminal sends the alert the new settings (PATCH conditions: the settings the source
  holds, each the indicator's now; the default name and message with the new title), on every ticker; the worker reads
  the alert anew. A copy of the layout, or another tab, never sends its own settings back on an unrelated save (only an
  indicator whose settings changed on that page is followed). Removing the indicator asks first and deletes its alerts;
  deleting the layout counts and deletes them with its drawings' (LAYOUT_ALERTS). An alert made before L1 (no `src`) keeps
  the parameters it was made with. A test against a Reference line (UD545) follows the line too: another kind of line comes
  with its own numbers; a line switched off leaves the alert on the one it was made with (alertModel.ts `followedRef`).

  `drawing.height: [k, b]` (ERRORS M2073), of a line drawn in an indicator's pane (`set_id` `pane_...`): the figure stands at k (1 or -1) times itself plus b there. What was sold is drawn below zero (`[-1, 0]`), a part of a hundred
  around its middle (`[1, -50]`); absent, at itself. The worker compares at that height and tells `{{value}}` and `{{target}}` as the figure. The window offers only the figures the pane draws in the view it is set to.

  `src[].bands: true` (UD548) says that the condition's Std dev amount and length are the indicator's Deviation bands: edge-bff
  takes it on the `.of` place of a `gap` in `sd` and on a Flow value's own test (`value_above`, `value_below`, `value_out`;
  EXEC UD1173: the STD band Institutional vs Retail Net is drawn with, held as `ref` sd with the band's look-back, which the
  alert then follows in place of the chosen Reference line) (`app/alerts.py` `checked_src`), and a change of the bands on the chart
  sends the alert their new numbers (alertModel.ts `followed`, `rebanded`); absent, the numbers are the person's own and stay.
  Bands switched off, or longer or shorter than an alert can measure (5-250), leave the alert on the ones it has.

  Which condition the dialog opens on is derived, never listed by indicator: `price_levels` (the outputs that are a price
  level) and `one_way` (a line that holds the bar's own high or low, which the grammar refuses to cross in either direction)
  in `shared/alert-output-kinds.json`, written from the grammar's own table and compared with it by
  `tests/test_alert_output_kinds.py`. Checked for 29 indicators in the real dialog by
  `verification/terminal_api/alerts/from_indicator_check.mjs`.

  The parameters are the page's own settings of that indicator (ERRORS M1026). A setting that only draws it (Plot, the
  line's contrast colour, Total) is left out by the worker, derived from the registries (conditions.ts `onlyDraws`); one that
  changes a value and is not taken, or an unknown one, is refused by name. A start date that follows the chart's view is sent
  as the date in use, and stays (flowIndicators.ts `alertParams`): scrolling the chart changes no alert.

  The worker checks a test with the grammar's binding (every reference resolved, its parameters completed and capped, the
  sides' units comparable, the channel's and the cross's own rules), not with the Screener's catalog of offered forms, and
  binds it for one stock (`BindContext.oneStock`): the output-type rules of OPERATORS.md section 4 (no value test on lots
  per transaction or a price level, no cross of lots against a fixed number) keep a screen of many stocks comparable and
  are not applied to one stock's alert (the user 2026-12-17: the thirteen conditions on the indicators, the Alpha and the
  Flow indicators). A universe attribute, a cross-section value or rank is refused (a screen-date value), as a Flow entry
  with no per-bar value. A parameter's choices are the registry's own, the ones the chart computes (`oneStock` in the
  grammar's limits and the registry's `ParamOptions`, EXEC-ALERT-LAYOUTS L7, ERRORS M908 A-01): the Screener's narrowing
  of them (P17 a, VWAP without Session) is for a screen and is not applied to an alert, so VWAP Session reads as on the
  chart. The dialog builds its tests from `apps/edge-bff/terminal/src/app/alertModel.ts`;
  `apps/alert-worker/tests/dialog-contract.test.ts` checks that every test it can build passes the worker.

- **`drawing`**: `{ "kind": "drawing", "subject": <Side>, "op": <op>, "drawing": <DrawingRef> }`. The subject is a price
  field (`{kind:"price", field:"close"}`, the dialog's default) or a series of the place the drawing is on (a pane's
  indicator output, a Flow output). The drawing's value per bar comes from its geometry (section 3). Ops:
  `crosses`, `crosses_above`, `crosses_below`, `gt`, `lt` for a line; `enters`, `exits`, `inside`, `outside` for a
  channel, rectangle or price range; `crosses` with `level` for a fib retracement; `target_hit`, `stop_hit` for a long
  position.

  `DrawingRef = { "set_id": "chart" | "flow" | "pane_<16 hex>", "drawing_id": "…", "level"?: 0.618, "layout_id"?: "lay_<32 hex>" }`.

  The alert follows the drawing (decision 5): edge-bff reads the drawing's current geometry whenever the worker asks for
  the alert, so moving the drawing moves the alert. Removing the drawing removes the alert: the Terminal asks first ("This
  drawing is used in an alert. Remove it anyway?"), and the server removes the alerts of every drawing a
  `PUT /api/v1/terminal/drawings/{ticker}/{set_id}` no longer holds, so the rule holds from any client.

  Per layout (EXEC-REFINE-17DEC RF36, UD500 A): `layout_id` is the layout the drawing is in (absent: the drawings kept
  without a layout, every alert made before). It is edge-bff's alone: the worker's normalized condition may leave it out,
  and edge-bff keeps the given one. Every read of the drawing (the check of a new alert, the geometry handed to the
  worker, the kinds the Alerts page names, the feed) goes through one resolution, `apps/edge-bff/app/drawing_sets.py`
  `resolve`: the layout's own set, else (a layout saved before RF36) the set kept without a layout, else gone. An alert
  made on a drawing a layout shows from the kept set makes that set the layout's own first (a copy). An alert made before
  RF36 names no layout and stays on the kept set (register UD502 B, the user 2026-12-19: "B: alert tetap pada gambar lama
  yang tidak terikat layout, dan tandanya hilang dari layout yang sudah mengubah gambar itu."): a layout's save never deletes
  or changes it, and its mark shows in a layout only while that layout still shows the kept set. Deleting a layout deletes its drawings and, once the person confirms (409
  `LAYOUT_ALERTS`, then `alerts=delete`), the alerts that read them; an alert on a layout deleted by older code reads its
  drawing as gone.

  A line on a pane follows the pane's settings (user 2026-12-17): the alert stores the pane's series as it is set
  (`subject`), and the Terminal sends the new subject whenever the pane's
  settings change (`PATCH /api/v1/alerts/{id}` with the new conditions); the line's level stays.

### 2.2 Triggers

| trigger | fires |
|---|---|
| `once` | the first bar the conditions hold; the alert becomes `triggered` |
| `bar` | at most once per bar, also on the live bar (the conditions read the bar as it is at that moment) |
| `bar_close` | when a bar closes with the conditions holding |
| `minute` | every minute while the conditions hold on the live bar |

A Flow condition reads daily broker data: the dialog offers `once` and `bar` only, and `bar` means at most once per data
day (2A of the dialog's derived rules). An alert that reads both the ticker's bars and broker data (a price against a Flow
line: `reads_flow` and `reads_bars`) is daily with `once` or `bar` too, and is read on the live bar against the Flow values
as last published, then again when the day's broker data is out (EXEC-ALERT-LINE-GAP decisions 6 and 7; `engine.ts`
intraday path): `bar` fires once per candle, so the evening re-check fires only where the day's candle has not. Broker data that arrives for several days at once is checked day by day, in order,
each firing naming its data date (UD329 2A).

The first reading of an alert (no state yet) judges the price now (UD470 B, the user 2026-12-19: "langsung lah"; "A harusnya
alert langsung bunyi, B tidak"): a bar that is still forming fires when its conditions hold now (once, bar, minute); with no
bar forming (the market closed), the newest closed candle fires once at once when it already meets every condition
(`at_creation: true` on the firing, dated by that candle, sent as any firing, whatever trigger); a Flow alert its newest
data date the same. Older candles and data dates never fire. A line that starts after the newest candle has no value on
it, so nothing fires until a candle reaches it. An edit that changes the definition is a new first reading; a candle that
already fired fires again when it holds (ERRORS M1763: it was silent for the rest of a week on a weekly alert): every edit and every turning on begins an `arm` in the state (`{v: 1, arm}`), the firing id is `alert_id:arm:bar`
(`alert_id:bar` without one), applied once, and a firing whose `arm` is not the alert's is dropped. Where the source cannot say what the price is now (its writer silent for 2 minutes, a gap, Redis away), the first reading waits and no
forming bar is judged; what has closed is (M1762). A bar that fired while it was forming does not fire again at its close (once, bar, minute); a bar whose conditions
held only at its close fires then. once per minute fires again on the forming bar after 60 seconds.

**A price that only touched it** (UD1071, the user 2026-12-30: "Ok agree"; `apps/alert-worker/src/touch.ts`). The engine reads the last price about every 15 seconds; one that reached the level and came back in between is seen by the candle's high and low.
`once`, `bar` and `minute` count it: where the conditions do not hold at the last price they are judged, all of them, at the highest and the lowest price of the candle, for the candle the alert began in only at what came after (`state.began`), for `minute` at what
came since the reading before. A crossing within the candle counts too: up when the price was at or below the line since then and is above it now. It is for a condition that compares the last price (`close`: with a number, a line, a drawing, or how far it moved); an
indicator, a signal, a volume and a futures figure are read at the last price as before, and `bar_close` at the close alone. The firing carries `values.touch: true` and `values.close` is the price that was reached ("Reached 97,520" in a message).

### 2.3 Expiry, late bars, corporate actions

- `expires_at` passed: status `expired`, nothing fires after it.
- Bars the worker missed (a restart, a deploy) are checked when it comes back; a firing for a bar that closed up to 60
  minutes before is sent with `late: true`; older ones are written to the log only (UD330 3A). `late` starts 5 minutes
  after the bar's close (a reading every 15 seconds checks a closed bar within a minute); a bar closed more than 24 hours
  before is passed over, and one reading fires at most 50 times for an alert (a long outage does not flood the log).
- A split, bonus share, rights issue or suspension does not pause an alert (UD331 4B).

### 2.4 Values read only at the latest date

A Flow output whose broker groups are today's classification (`flow-kinds.json` `current_only`: FL34, FL56, FL57) has
no value on earlier sessions in the shared grammar (the point-in-time guard, UD185), so a cross read from history would
never fire. The worker keeps each such subject's value as it read it on its last evaluation (per alert, with the data
date) and compares the new value with that one: yesterday's value with yesterday's classification. The first evaluation
after an alert is made has no earlier value and cannot fire a cross.

An output with no server computation (FL49, FL50: not in the Screener's engine) is refused when an alert is made on it,
naming the outputs that can be used; FL52 is refused with the pointer to FL23 (the same formula, as in the Backtest).

The Flow indicators that choose their brokers with later data (FL18, FL19, FL20, FL23, FL44, FL45, FL51) are read, as
the Backtest reads them, in their point-in-time versions (`apps/backtest-worker/src/pit/`): each bar's value is the one
the data up to that bar gave, so a cross compares yesterday's value as yesterday's data gave it; at the newest bar it is
the Terminal's own value. Their references take the point-in-time parameters and outputs (an anchor or start date;
`value` / `total` / `cost`, `cohort_changed`), which the dialog fills from the indicator's settings on the chart. Every basic
condition takes them, a distance from the line and how far it moved included (`apps/alert-worker/src/pit.ts`, ERRORS M2069);
one counted from a day before the stock has broker data counts from that data's first day, as the chart does. Loaders (FL51)
is offered no alert (EXEC UD1173).

### 2.5 Message placeholders

`{{ticker}}`, `{{interval}}`, `{{close}}`, `{{value}}` (the first condition's subject), `{{target}}` (its other side or
line), `{{time}}` (the bar's time in words with its clock: "Wed 30 Dec, 10:30 WIB", a coin's "10:30 UTC"), `{{name}}`. The dialog shows them as chips. A placeholder a firing has no value
for is written as "—".

## 3. Drawing geometry (`apps/edge-bff/shared/alert-geometry.ts`)

One pure module, used by the worker (the firing) and the Terminal (the dialog's "now 9,860"):

- A point `{time, price}` is placed on the bar of the alert's timeframe that holds its time (the Terminal's own rule:
  `onDailyCandles` / `onIntradayCandles` in `terminal/src/app/drawings.ts`).
- A trend line, ray or extended line is extended per bar (2A): its value at bar i is linear in the bar index between its
  two points' bars; a weekend or holiday is not a bar.
- A horizontal line or ray is its price; a ray starts at its point's bar.
- A parallel channel: its two lines (upper, lower) by the same rule; a rectangle and a price range: their top and bottom,
  only between their two times unless extended.
- A fib retracement: the price of the chosen level between its two points.
- A long position: its target and stop prices from the bar of its entry point to the bar of its second point (the box's
  right edge; UD348 C, the user 2026-12-18), NaN after it; without a second point, on to the last bar. The dialog says the
  edge's date ("Read up to the box's right edge, Fri 26 Dec").

## 4. Tables (migrations under `database/migrations/`, expand-only)

- `edge_bff.alerts`: one row per alert (section 2), with `owner_key`, `site` (the site it was made on), `conditions`
  jsonb, `revision`, `next_check`; an index on (owner_key) and on (status, ticker, timeframe) for the worker's feed.
- `edge_bff.alert_events`: the log, one row per firing or not-sent notice: `alert_id`, `owner_key`, `fired_at`,
  `bar_time`, `data_date` (Flow), `late`, `message`, `values` jsonb, `sent` jsonb (toast, browser, email: sent |
  no_page | muted_schedule | deferred | stopped | email_limit | email_failed | too_late | plan_ended | plan_item (an item its conditions read is no longer in the plan,
  ERRORS M1415); `deliver_at`: a
  firing that read broker data (a data date) while the owner's schedule was closed is held, its channels `deferred` and
  `deliver_at` the schedule's next opening (`next_open`: Market hours the next weekday's 08:45, Custom its next day's
  `from`; UD467, the user 2026-12-19), and edge-bff's alert loop (`deliver_due`, every exchange) sends it then, judged at
  that moment (`stopped` when its alert is no longer active, held again when its schedule changed), gives it a new
  `event_id` so the stream sends it, and sets `deliver_at` to the moment it went; the stream leaves a held row out until
  then; a once alert stops when it reached the person; an email is `sent` when queued and turns
  `email_failed`, `email_suppressed` or `email_expired` when its outbox row ends unsent, check round r2 D-06), `read_at`.
  The stream's rows also carry `show` (check round r2 D-01): whether the firing is still within the hour it is delivered
  in (`deliverable`, UD330 3A); the shell toasts and notifies only then. Purged after 90 days (UD335 8A) by edge-bff's hourly
  housekeeping. Every row the log route and the stream send carries `data_words`, the data the firing read in one wording
  ("Broker data of Wed 16 Dec", "15m bar of 10:30" on the day it fired, "15m bar of Wed 09 Dec, 10:15" before, " · late"; `app/alerts.py` `data_words`, ERRORS M847),
  which the toast, the browser notification, the email and the page's Log show as given.
- `edge_bff.alert_settings`: per owner: default notify, the schedule (`24/7`, `market_hours`, or custom days and hours),
  the last right panel opened.
- `edge_bff.telegram_links`, `telegram_link_codes`, `telegram_outbox` (`20261223_010`): the Telegram channel, section 8.
- Plan rights (`20261217_011`): `terminal.alerts` (make alerts), `terminal.alerts_max` (Paid 25, every alert counted,
  UD336 1A) and `terminal.alert_emails_day` (Paid 20; a number of the plan, so it changes without code). The admin's `*`
  holds the flag without a number, so the beta has no cap (user 2026-12-17). The Alerts page's tab rights (`20261217_013`,
  A8): `alerts.view` for every plan holding `terminal.alerts` (Paid), `alerts.teaser` for the visitors' and the default
  plan (UD336 3A), derived from the rows.
- Line alerts (`20261218_030`, UD465, the user 2026-12-18: "tetap 25 yang basic, maksimal 5 diantaranya jenis baru"):
  `terminal.line_alerts_max` (Paid 5, within the 25, every status counted). An alert is a line alert (`alerts.line_alert`)
  when the worker's reading says it reads a price's distance from a line (`line_gap`: Above By / Below By, the transform
  `gap`) or both the ticker's bars and broker data (`reads_flow` and `reads_bars`: read on the live bar against the latest
  Flow line). edge-bff writes it at every create and every edit of what is read (`line_alert_of`); an alert that becomes
  one past the number is refused 403 LIMIT_REACHED with `details.limit` `terminal.line_alerts_max`; an edit of one held
  is not. `GET /api/v1/alerts` answers `line_held` and `limits.line_alerts` beside `held` and `limits.alerts`.

## 5. Routes

Public (session; writes with the CSRF header, the `/api/v1/terminal/layouts` way):

| Route | Does |
|---|---|
| `GET /api/v1/alerts?ticker=&status=` | the account's alerts and its limits |
| `POST /api/v1/alerts` | create (403 LIMIT_REACHED at the plan's number, naming it; 403 CAPABILITY_REQUIRED naming the field when a condition reads an indicator, a Flow indicator or a pattern the account does not hold, before the worker is asked: `app/allow.py` `outside`, ERRORS M1415; a change of the conditions and a resume are held to it too) |
| `GET/PATCH/DELETE /api/v1/alerts/{id}` | read; change any field but the ticker (the dialog's Save, a pause or resume; a change of conditions, timeframe or trigger is read by the worker first and starts the alert afresh); delete |
| `POST /api/v1/alerts/bulk` | pause, resume, delete many; `telegram_on` turns the Telegram channel on for them (409 TELEGRAM_NOT_LINKED without a chat) |
| `GET/DELETE /api/v1/alerts/telegram`, `POST /api/v1/alerts/telegram/link`, `POST /api/v1/alerts/telegram/test` | the account's Telegram chat (section 8) |
| `GET /api/v1/alerts/log?days=&ticker=`, `POST /api/v1/alerts/log/read`, `GET /api/v1/alerts/log.csv` | the log |
| `GET /api/v1/alerts/stream` | server-sent events of the account's firings (`event: fired`, the log row with `sent`, the alert's `sound` and `data_words`), for the shell's toast, browser notification and sound (`static/edge-app.js` alertNotices: a toast for `sent.toast` = sent, and for `sent.browser` = sent on the tab being looked at (UD468 A), a browser notification for `sent.browser` = sent whether EDGE is seen or not (UD468 B), the sound with either; only rows with `show`, check round r2 D-01) |
| `GET/PUT /api/v1/alerts/settings` | notification defaults, schedule, last panel |

An active alert that is not being checked now carries `not_checked: {why, since, message?}` (ERRORS M1767; the reasons: apps/alert-worker/src/market.ts `Blind`, and `engine` when the worker has not answered for 3 minutes; one that passes by itself is told
after 3 minutes). The stream takes `?n=1` from a browser that may show notifications; without it a browser channel is logged `no_permission` and spends no Once only alert (M1774).

Private, edge-bff to the alert-worker (the backtest worker's way: edge-bff is the client, the worker reaches nothing;
the key in `x-alert-worker-key`, never logged):

| Route | Does |
|---|---|
| `POST /v1/validate` `{ticker, timeframe, conditions}` | `{ok: true, reads_flow, reads_bars, reads_contract, line_gap, conditions}` (normalized: parameters complete, no geometry), or `{ok: false, error: {code, field, message, details?}}` naming the fix; edge-bff refuses the alert with it (422 INVALID_CONDITION). A drawing condition carries `geometry`, the drawing as saved now (edge-bff `with_geometry`), so its op is checked against the drawing's kind; an output whose kind is `none` in `shared/alert-output-kinds.json` and a Flow indicator whose data this worker does not load (`needs`: the trade flow) are refused, as the dialog does not offer them (ERRORS M1415); edge-bff checks the normalized conditions again and stores only their own fields |
| `POST /v1/exchange` `{site, version, alerts \| null, acks}` | every ALERT_EXCHANGE_SECONDS: the site's active alerts in evaluation form when they changed (`version`; drawing conditions carry the drawing as saved now), the firing ids applied since the last call; answers `{firings: [{firing_id, alert_id, bar_time, data_date?, late, log_only?, at_creation?, values, state}], states: {alert_id: state}, revs: {alert_id: revision}, resend}`; each feed alert carries its `revision` (EXEC-ALERT-LAYOUTS L3). edge-bff applies each firing once (unique `firing_id`); the worker hands a firing again until it is acknowledged (at most 5,000 wait per site, 500 per answer); `resend` asks for the full feed (a restarted worker). A `log_only` firing is written to the log with every channel `too_late`, nothing sent (2.3) |
| `GET /health` | open: `{ok, live, live_source: {ok_at, failed_at, failing}, sites: {beta, live: {alerts, unreadable, pending}}, last_cycle, last_cycle_at, cycle_budget_ms, slow_cycles, slow_since}`: `slow_cycles` the readings in a row over `cycle_budget_ms` (ALERT_CYCLE_BUDGET_MS, 5000; 0 after one within it), `slow_since` when that run began (ISO, else null). The beta's edge-bff reads it every minute and tells Telegram (`app/alert_health.py`, EXEC-ALERT-LINE-GAP step 7) |

The worker (`apps/alert-worker`, README there) holds the feed in memory and reads every alert every ALERT_EVAL_SECONDS
(15): the published bars of its (ticker, timeframe) from terminal-api, the live bars from Redis joined by their links,
the conditions on every bar, the trigger. An alert's state is the worker's while its definition (conditions without the
geometry, timeframe, trigger) stays the same, edge-bff's when it changed or the worker has none. The worker hands a state
with the revision it holds (`revs`) and edge-bff saves it only onto that revision; a feed that brings a new revision of the
same definition (an edit of the name, the message, the notices) makes the worker hand its state again, so a state dropped
for an edit that overlapped the exchange is never lost (ERRORS M996). A worker that sends no `revs`: edge-bff keeps the
older guard (a state is not saved onto an alert edited after the exchange began).

## 6. Limits and email

- Alerts per account: the plan's number (Paid 25); the admin none.
- Alert emails per person per day (WIB day): the plan's number (Paid 20); the admin none. A firing past it is shown as
  toast and browser notification and logged "Email not sent: daily limit".
- No shared cap (UD347 C, the user 2026-12-18): only each person's limit above; the Resend quota that sign-in codes and MFA
  also use is weighed with EDGE's Resend plan (UD337).
- A "once only" alert stops when a notice reached the person (UD346 B): a toast or a browser notification sent while one of
  their EDGE pages had the stream open (a browser notification: in a browser that allows it), or an email or a Telegram message queued (one that ends unsent for a reason that passes turns the alert on again, ERRORS M1774); one muted by the schedule, over the day's email limit or with no
  page open reads on; one none of whose channels can ever send (no channel on, an email with no address, a plan that ended)
  stops on its firing.
- Emails go through the existing outbox (`app/mailer.py` `enqueue`, purpose `alert`), so the suppression list, retries
  and the Resend webhook apply as to every EDGE email.
- Browser notifications only while an EDGE tab is open (UD332 5A); Web Push and webhooks come later.

## 7. The pages (A6, A8)

- The Terminal: the dialog, the entry points and the right rail's Alerts panel (A6).
- The Alerts page (`apps/edge-bff/alerts`, A8): the account's alerts and log, the notification settings; New alert and Edit
  open the Terminal's one dialog through the session key `edge-alert-open` (`shared/edge-session.ts` STORAGE).
- Every page of the shell: the toast, the browser notification, the sound and the red dot of the Alerts tab.
- The plain-language rules for people: `ALERTS_RULES.md` (repository root).

## 8. Telegram (EXEC-ALERT-TELEGRAM, the user 2026-12-23: UD543 A, UD544 A)

The channel `telegram` beside toast, browser and email. The channels have one list: `CHANNELS` in `app/alerts.py` and in
`shared/alert-words.ts` (`tests/test_alerts.py` compares them). Code: `app/telegram_alerts.py`; the pages' part
`shared/telegram-link.ts` and `.css`; migration `20261223_010`.

- **The bot.** A bot of its own, never the operations bot. A site has the channel only with `TELEGRAM_ALERT_BOT_TOKEN` in its
  variables: without it `available` is false, the pages show nothing of Telegram and the sender does not start. A chat may be
  written to only by the bot it pressed Start in, so the beta and the live site have a bot each, and every row names its bot
  (the number before the token's colon). At its start edge-bff asks the bot's name (getMe) and sets its webhook to
  `<origin>/api/v1/hooks/telegram/alerts` (setWebhook, `message` and `my_chat_member` only).
- **A second bot, one code (EXEC-STRATEGY-ENGINE UD970, the user 2026-12-27).** What a bot is for is its `Purpose`: `ALERTS`, or
  `SIGNALS`, the strategy signals' bot (`TELEGRAM_STRATEGY_BOT_TOKEN`). It has a link, a webhook
  (`/api/v1/hooks/telegram/signals`) and words of its own, is linked from the Strategy Monitor (`/api/strategy/v1/telegram`), and
  leaves the alerts' link and defaults alone. A further bot is a further `Purpose` and its entry in `hooks.HOOK_ROUTES`.
- **The webhook** is in `hooks.HOOK_ROUTES`: it takes a call only with the header `X-Telegram-Bot-Api-Secret-Token` that
  setWebhook was given, an HMAC of the token (no second secret to keep). Private chats only; the reply goes in the webhook's
  answer.
- **Linking.** `POST …/telegram/link` answers `{url, expires_at}`: `https://t.me/<bot>?start=<code>`, a random code of 43
  characters kept as its SHA-256, one per account, 10 minutes, once. The page shows it as a QR and a button and reads
  `GET …/telegram` every 2.5 s until the chat is linked. Start with the code binds the chat to the account that asked: one
  chat per account and bot, one account per chat (the newer link wins), and the bot answers with the account's name so a
  wrong account is seen. A link turns `telegram` on in the saved defaults of new alerts; alerts made before keep theirs
  (`telegram_on`). `/stop` or Disconnect removes the link; the account's removal removes it with its codes and messages.
- `GET …/telegram`: `{available, link: null | {name, username, status: linked | blocked, linked_at}}`, never the chat's id.
  `POST …/telegram/test` sends one line at once (409 TELEGRAM_NOT_LINKED, TELEGRAM_BLOCKED; 502 TELEGRAM_NOT_SENT; one in 10 s).
- **Sending.** A firing whose alert has `telegram` on follows the schedule, the lateness, the plan's end and the held firings
  as the email does (sections 4 and 6), then becomes a row of `telegram_outbox` in the firing's own transaction (key:
  account and firing id, so a firing handed twice is one message). The sender takes every waiting row of one account 3
  seconds after the first, so the alerts of one round go as one message (UD544 A; at most 100, 20 named, the rest counted):
  one alert: ticker and name, the message, what was read, the data's date, "Open chart"; several: a list with each reading,
  "Open Alerts". What was read is `values.label` with `values.value` when the subject has a name (the worker's
  `readingLabel`: "RSI 28.6"), else the close.
- **Failing.** 429 waits what Telegram asks, without counting a try; 403 (the person blocked the bot) marks the link
  `blocked` until they unblock it or link again; any other failure is tried again after 5, 30 and 120 s; an hour old is not
  sent. The log's `sent.telegram` is `sent` when queued and is corrected to `telegram_failed`, `telegram_expired`,
  `telegram_blocked` or `telegram_not_linked` when the row ends unsent (the email's way, D-06).
- **Kept.** A row's text is emptied when it ends; the hourly housekeeping (the live instance) removes ended rows after 30
  days and dead codes. No limit of messages per person yet: the pilot is the admin's (the plan's right and number are asked
  before the live site).
- Checks: `tests/test_telegram_alerts.py` (a stand-in of Telegram), `terminal/tests/telegramLink.test.ts`,
  `verification/terminal_api/alerts/telegram_pairs.mjs` (the agreed mockup beside the build, every state and interaction).
