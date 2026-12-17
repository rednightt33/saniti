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
  "ticker": "ANTM",                  // terminal-api's ticker rule ^[A-Z0-9]{1,12}$
  "timeframe": "1D",                 // 5m, 15m, 1h, 4h, 1D, 1W, 1M; a Flow condition makes it "1D" (daily broker data)
  "conditions": [ … ],               // 1-5, all on the same bar (AND); section 2.1
  "trigger": "bar",                  // once | bar | bar_close | minute (3B; default bar)
  "expires_at": null,                // ISO time or null (open-ended); End of day = 23:59 WIB of the day
  "notify": { "toast": true, "browser": true, "email": false, "sound": "chime" }, // sound null = off
  "status": "active",                // active | paused | triggered (once only, fired) | expired
  "created_at": "…", "updated_at": "…", "last_fired_at": null, "revision": 1
}
```

### 2.1 A condition

One of three kinds. Every kind reads the alert's ticker on the alert's timeframe.

- **`test`**: `{ "kind": "test", "test": <Test> }`, a test of the shared condition grammar
  (`screener/src/core/contract.ts` `Test`: value, state, event with `within: 1`, window, and the A1 additions: the event
  operator `crosses` (either way) and the test kind `channel`). The thirteen conditions of the dialog map onto it:

  | Dialog | Grammar |
  |---|---|
  | Crossing / Crossing Up / Crossing Down | event `crosses` / `crosses_above` / `crosses_below`, `within: 1` |
  | Greater Than / Less Than | state `gt` / `lt` |
  | Entering / Exiting / Inside / Outside Channel | `channel` with `op` `enters` / `exits` / `inside` / `outside`, `upper` and `lower` each a series or a value |
  | Moving Up / Moving Down (units) | value `ge` X / `le` −X on transform `change` with `bars` N |
  | Moving Up % / Moving Down % | value `ge` X / `le` −X on transform `change_pct` with `bars` N; offered only on a series whose unit stays above zero (6A, from the registry `unit`) |
  | a signal (Alpha, candle pattern, Flow flag) | event on the output `crosses_above` 0.5, `within: 1` ("Appears") |
  | a state that lasts | window `streak` N on state `gt` 0.5 ("Holds for N bars"); "Starts" = the signal case |
  | a category changes | transform `category_change` / `in_categories` (From … To …) |

  An indicator in a `test` keeps the parameters it was made with (7B); the chart changing them later does not change
  the alert.

- **`drawing`**: `{ "kind": "drawing", "subject": <Side>, "op": <op>, "drawing": <DrawingRef> }`. The subject is a price
  field (`{kind:"price", field:"close"}`, the dialog's default) or a series of the place the drawing is on (a pane's
  indicator output, a Flow output). The drawing's value per bar comes from its geometry (section 3). Ops:
  `crosses`, `crosses_above`, `crosses_below`, `gt`, `lt` for a line; `enters`, `exits`, `inside`, `outside` for a
  channel, rectangle or price range; `crosses` with `level` for a fib retracement; `target_hit`, `stop_hit` for a long
  position.

  `DrawingRef = { "set_id": "chart" | "flow" | "pane_<16 hex>", "drawing_id": "…", "level"?: 0.618 }`.

  The alert follows the drawing (decision 5): edge-bff reads the drawing's current geometry from
  `edge_bff.terminal_drawings` whenever the worker asks for the alert, so moving the drawing moves the alert. Removing the
  drawing removes the alert: the Terminal asks first ("This drawing is used in an alert. Remove it anyway?"), and the
  server removes the alerts of every drawing a `PUT /api/v1/terminal/drawings/{ticker}/{set_id}` no longer holds, so the
  rule holds from any client.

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
day (2A of the dialog's derived rules). Broker data that arrives for several days at once is checked day by day, in order,
each firing naming its data date (UD329 2A).

### 2.3 Expiry, late bars, corporate actions

- `expires_at` passed: status `expired`, nothing fires after it.
- Bars the worker missed (a restart, a deploy) are checked when it comes back; a firing for a bar that closed up to 60
  minutes before is sent with `late: true`; older ones are written to the log only (UD330 3A).
- A split, bonus share, rights issue or suspension does not pause an alert (UD331 4B).

### 2.4 Values read only at the latest date

A Flow output whose broker groups are today's classification (`flow-kinds.json` `current_only`: FL34, FL56, FL57) has
no value on earlier sessions in the shared grammar (the point-in-time guard, UD185), so a cross read from history would
never fire. The worker keeps each such subject's value as it read it on its last evaluation (per alert, with the data
date) and compares the new value with that one: yesterday's value with yesterday's classification. The first evaluation
after an alert is made has no earlier value and cannot fire a cross.

An output with no server computation yet (FL49, FL50, FL51, FL52: not in the Screener's engine) is refused when an
alert is made on it, naming the outputs that can be used.

### 2.5 Message placeholders

`{{ticker}}`, `{{interval}}`, `{{close}}`, `{{value}}` (the first condition's subject), `{{target}}` (its other side or
line), `{{time}}` (the bar's time, WIB), `{{name}}`. The dialog shows them as chips. A placeholder a firing has no value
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
- A long position: its target and stop prices from the bar of its entry point.

## 4. Tables (migrations under `database/migrations/`, expand-only)

- `edge_bff.alerts`: one row per alert (section 2), with `owner_key`, `site` (the site it was made on), `conditions`
  jsonb, `revision`, `next_check`; an index on (owner_key) and on (status, ticker, timeframe) for the worker's feed.
- `edge_bff.alert_events`: the log, one row per firing or not-sent notice: `alert_id`, `owner_key`, `fired_at`,
  `bar_time`, `data_date` (Flow), `late`, `message`, `values` jsonb, `sent` jsonb (toast, browser, email: sent |
  muted_schedule | email_limit | email_failed), `read_at`. Purged after 90 days (UD335 8A) by edge-bff's hourly
  housekeeping.
- `edge_bff.alert_settings`: per owner: default notify, the schedule (`24/7`, `market_hours`, or custom days and hours),
  the last right panel opened.
- Plan rights (`20261217_011`): `terminal.alerts` (make alerts), `terminal.alerts_max` (Paid 25, every alert counted,
  UD336 1A) and `terminal.alert_emails_day` (Paid 20; a number of the plan, so it changes without code). The admin's `*`
  holds the flag without a number, so the beta has no cap (user 2026-12-17). The Alerts page's tab rights (`alerts.view`
  for Paid, `alerts.teaser` for a visitor and a Free account, UD336 3A) come with the page (A8).

## 5. Routes

Public (session; writes with the CSRF header, the `/api/v1/terminal/layouts` way):

| Route | Does |
|---|---|
| `GET /api/v1/alerts?ticker=&status=` | the account's alerts and its limits |
| `POST /api/v1/alerts` | create (403 LIMIT_REACHED at the plan's number, naming it) |
| `GET/PATCH/DELETE /api/v1/alerts/{id}` | read; change any field but the ticker (the dialog's Save, a pause or resume; a change of conditions, timeframe or trigger is read by the worker first and starts the alert afresh); delete |
| `POST /api/v1/alerts/bulk` | pause, resume, delete many |
| `GET /api/v1/alerts/log?days=&ticker=`, `POST /api/v1/alerts/log/read`, `GET /api/v1/alerts/log.csv` | the log |
| `GET /api/v1/alerts/stream` | server-sent events of the account's firings, for the shell's toast, browser notification and sound |
| `GET/PUT /api/v1/alerts/settings` | notification defaults, schedule, last panel |

Private, edge-bff to the alert-worker (the backtest worker's way: edge-bff is the client, the worker reaches nothing;
the key in `x-alert-worker-key`, never logged):

| Route | Does |
|---|---|
| `POST /v1/validate` `{ticker, timeframe, conditions}` | `{ok: true, reads_flow, conditions}` (normalized), or `{ok: false, error: {code, field, message}}` naming the fix; edge-bff refuses the alert with it (422 INVALID_CONDITION) |
| `POST /v1/exchange` `{site, version, alerts \| null, acks}` | every ALERT_EXCHANGE_SECONDS: the site's active alerts in evaluation form when they changed (`version`; drawing conditions carry the drawing as saved now), the firing ids applied since the last call; answers `{firings: [{firing_id, alert_id, bar_time, data_date?, late, values, state?}], states: {alert_id: state}, resend?}`. edge-bff applies each firing once (unique `firing_id`); the worker hands a firing again until it is acknowledged; `resend` asks for the full feed (a restarted worker) |

## 6. Limits and email

- Alerts per account: the plan's number (Paid 25); the admin none.
- Alert emails per person per day (WIB day): the plan's number (Paid 20); the admin none. A firing past it is shown as
  toast and browser notification and logged "Email not sent: daily limit".
- Shared guard: alert emails stop for the day before they reach the Resend quota that sign-in codes and MFA also use; its
  value follows EDGE's Resend plan (UD337), set as a variable of edge-bff.
- Emails go through the existing outbox (`app/mailer.py` `enqueue`, purpose `alert`), so the suppression list, retries
  and the Resend webhook apply as to every EDGE email.
- Browser notifications only while an EDGE tab is open (UD332 5A); Web Push, Telegram and webhooks come later.
