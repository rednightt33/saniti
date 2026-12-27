# What the new Screener's service answers (EXEC-SCREENER-SIMPLE stage 2)

Caller: edge-bff only, on the private network. Every `/v1` call sends `x-screener-table-key`; `x-screener-owner`
(16 characters of 0-9 a-f, the owner's tag) gives each person a budget of their own. Who may use the Screener and its
beta indicators, and what a plan may do there (ready-made screens, own filters, stocks shown, conditions, saved screens), is decided by
edge-bff before it asks and on the answer (`apps/edge-bff/app/screener2_rights.py`); this service knows no accounts.

| Route | Answer |
|---|---|
| `GET /health` | `{ok, why?, checked_at, unread, behind_s, table, published_at, calculating, failures, last_error, rss_mb}`, no key. `ok` is false, with the reasons in `why`, when the publication could not be read for 15 minutes, a newer one has waited for 45, or three rounds in a row failed (`src/server.ts` `BLIND_MS`, `BEHIND_MS`, `ROUNDS`); edge-bff watches it (`app/table_health.py`) |
| `GET /ready` | 200 once a table is open, else 503, no key |
| `GET /v1/catalog` | what the page draws its choices from: `id` (of its content), `shape` (of what the places of its settings mean, whatever they are called), `timeframes`, `indicators`, `presets`, `radar`, `missing` (`src/page-catalog.ts`) |
| `GET /v1/meta?liquid=0\|1&radar_day=0..19` | `catalog` (the id above), `table`, `timeframes` that can be asked, `frames` (per shorter one: the newest day `through`, `per_year` candles, the `window` kept), `day_only` (the indicators read by the day only, with the reason), dates of the data (`price`, `broker`, `broker_from`, `trade`, `radar_date`, `published`), `total`, how many stocks per index, group, sector and industry, `brokers`, `stale`, `brk`, Radar counts per list and level (`liquid=1`: liquid stocks only), `waiting`: the series no stock has a figure of |
| `POST /v1/screen` | an *ask* → `{table, rows, match, near, eligible, total, need, pass}`: first the stocks that match, then those one condition short of several (`near`; one condition, or "any", has none) |
| `POST /v1/counts` | a list of at most 100 asks → how many stocks match each |
| `POST /v1/why` | `{ticker, ask}` → that stock's row, or null |
| `GET /v1/find?q=` | up to 8 `[ticker, name]` |
| `GET /v1/ai` | the DuckDB file: `{file, bytes, path, table}` |
| `GET`, `HEAD /v1/ai/<file>` | the file, whole or a part (`Range`) |

**An ask.** `{logic: "all" | "any" | "some", need, conds: [...], uni: {...}, shape?}`. With the `shape` of the catalog its settings were chosen from, an ask of another catalog is refused
(409 `CATALOG_CHANGED`) instead of being read with other settings. A condition:

| Field | Meaning |
|---|---|
| `id` | its own name in the request |
| `i`, `f` | an indicator and one of its filters, as `catalog.json` names them |
| `op` | number: `gt` `lt` `bt` (between) `no` (not in) `xu` `xd` (crosses above, below); line: `ab` `be` `xu` `xd`; signal: `in` |
| `v`, `v2` | the numbers, in the unit the catalog shows (`Rp B` = billions) |
| `n` | for a crossing or a signal: within the last `n` candles of `tf` (trading days on `daily`), 1 (the last one) to 20 |
| `sh` | 0 the value, 5 or 10 its change over that many candles of `tf` |
| `p` | the settings: the place of each choice, from 0; one left out is the catalog's default. A setting with `len` in the catalog is how far back the indicator looks ("SMA length"); the page puts it with the value (UD926) |
| `tf` | the candles it reads: `daily` (or left out), `4h`, `1h`, `15m`. Refused for an indicator of `meta.day_only` |
| `br`, `two`, `pick` | the broker of "One broker", the second length of a line pair, the choice of a signal that has several |

`uni`: `idx sec ind grp` (lists, [] for all), `cap` [from, to] in Rp T, `adv` in Rp B, `price`, `stale` and `brk` (true: leave
those stocks out), `liquid`, `radar_day` (how many result days before the Radar's newest its lists are read: 0 the
newest; the prices and conditions stay of the newest day) and `radar` {list: pick}. A pick is `{l, near?, run?}`: `l` the level; `near` true for the near misses (one condition short, and not found the
result day before) in place of the stocks found; `run` `"2"` to `"99"` for those found that many result days in a row or more, `"new"` for their first day, `""` for any number, and none with `near`. A level
alone (`{"S1": "Standard"}`) is the stocks found. `meta` gives `radar_days` (the newest first, up to 20), `radar` (the stocks found on the day asked for, by list and level) and `radar_more` (`near`, `new`, `2`, `3`, `5`).

**A row** beside its cells: `t name sector industry last chg adv cap note met near radar`, and the page's usual columns: `d5` (the change over 5 days, %), `vol` (today's volume over the average of the 20 days before), `line` (the newest
31 closes, each a letter of 64 levels: `apps/edge-bff/screener2/src/line.ts`) and `d30` (the change over those 30 days, %; null for a stock listed for less). `note` says what is odd about the stock: no trade on the newest day, a price
break, and, where a condition reads them, its own broker data or candles that end before the others' (`late` gives their last days, `{broker, "1h", ...}`). `d5` and `vol` are figures of the table (I17, `vol_ratio`).

**A cell** (`rows[].cells[id]`): `ok`, `v` (the figure today in the catalog's unit; of a line, how far the first side is from
the second), `ago` (candles of `tf` since the crossing or the signal), `na: 1` when the stock has no figure.

Rules:
1. One bar per stock: its last one on or before the publication's price date; a Flow figure is read at the stock's last
   day with broker data, as the current Screener does.
2. A signal counts while its state is on, or on the day it happened, whichever is nearer.
3. Figures are kept in single precision (seven digits); a typed number is compared in it too. A figure equal to the limit in
   its first six digits may fall on the other side than in the Terminal's own arithmetic. A change (`sh`) is as exact as the
   two figures it is the difference of.
4. "One broker" in a stock that broker did not trade in the window: the figure the formula gives then, often 0, as in the
   Terminal and the current Screener; not "no figure".
5. A shorter timeframe is read at the stock's last candle, never at one still open, and `meta.frames` says the newest day of each; a stock whose candles end earlier says so in `note`: the files come after the close. Only the newest
   1,500 candles of a stock are published, so a setting that counts from the start of a longer period is refused (VWAP of the year on `1h` and `15m`).
   A figure scaled to a year uses the candles a year of its timeframe (Historical Volatility), as the Terminal does.
6. A table is replaced whole. A question is answered from one table, never from two.
7. A refusal is `{error: {code, message, field?}}`, EDGE's shape for a worker: 400 `INVALID_SCREEN`, where `field` is the place (`conds[2].v`) and `message`
   says what is wrong and what to send; 400 `INVALID_JSON`, `INVALID_OWNER`; 401 `KEY_REJECTED`, 404 `NOT_FOUND`, 409 `CATALOG_CHANGED`, 413 `REQUEST_TOO_LARGE`, 429 `RATE_LIMITED`
   and 503 `SCREENER_NOT_READY` (both with `retry-after`).
8. `meta.waiting` names what has no figure in this table: a series whose data does not go back far enough, and an indicator whose settings the table was made
   with differ from the catalog's (a new release, its table still being calculated).
9. Two sides of a line a billionth apart are equal: neither above nor below, and nothing crossed (`src/calc.ts` `even`).
