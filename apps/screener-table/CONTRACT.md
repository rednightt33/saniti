# What the new Screener's service answers (EXEC-SCREENER-SIMPLE stage 2)

Caller: edge-bff only, on the private network. Every `/v1` call sends `x-screener-table-key`; `x-screener-owner`
(16 characters of 0-9 a-f, the owner's tag) gives each person a budget of their own. Who may use the Screener and its
beta indicators, and what a plan may do there (ready-made screens, own filters, stocks shown, conditions, saved screens), is decided by
edge-bff before it asks and on the answer (`apps/edge-bff/app/screener2_rights.py`); this service knows no accounts.

| Route | Answer |
|---|---|
| `GET /health` | `{ok, why?, checked_at, unread, behind_s, table, published_at, calculating, failures, last_error, flows: {from, to} \| null, rss_mb}`, no key. `flows`: the broker days a figure can be told between (`dates` below); null until they are made, which is no fault of the Screener's. `ok` is false, with the reasons in `why`, when the publication could not be read for 15 minutes, a newer one has waited for 45, or three rounds in a row failed (`src/server.ts` `BLIND_MS`, `BEHIND_MS`, `ROUNDS`); edge-bff watches it (`app/table_health.py`) |
| `GET /ready` | 200 once a table is open, else 503, no key |
| `GET /v1/catalog` | what the page draws its choices from: `id` (of its content), `shape` (of what the places of its settings mean, whatever they are called), `timeframes`, `indicators`, `presets`, `radar`, `missing` (`src/page-catalog.ts`) |
| `GET /v1/meta?liquid=0\|1&radar_day=0..19` | `catalog` (the id above), `table`, `timeframes` that can be asked, `frames` (per shorter one: the newest day `through`, `per_year` candles, the `window` kept), `day_only` (the indicators read by the day only, with the reason), dates of the data (`price`, `broker`, `broker_from`, `trade`, `radar_date`, `published`), `total`, how many stocks per index, group, sector and industry, `brokers`, `stale`, `brk`, Radar counts per list and level (`liquid=1`: liquid stocks only), `waiting`: the series no stock has a figure of |
| `POST /v1/screen` | an *ask* → `{table, rows, match, near, eligible, total, need, pass}`: first the stocks that match, then those one condition short of several (`near`; one condition, or "any", has none) |
| `POST /v1/counts` | a list of at most 100 asks → how many stocks match each |
| `POST /v1/why` | `{ticker, ask}` → that stock's row, or null |
| `GET /v1/find?q=` | up to 8 `[ticker, name]` |
| `PUT /v1/patterns` | Pattern Scan's newest scans (below) → `{patterns: {timeframe: version}}`; at most 12 MB, taken before the first table too |
| `GET /v1/patterns` | `{patterns: {timeframe: version}}`: the scans held; one kept from before its lines came (UD957) says so in its version, and is sent again |
| `GET /v1/patterns/shapes?p=...&p=...` | up to 60 patterns of an answer, each `timeframe,stock,type,stage,breakout price` → `{versions: {timeframe: version}, shapes: [{from, broke, lines: [[role, bar, price, bar, price], ...]} or null, ...]}` in their order; null for one the newest scan has no more |
| `GET /v1/ask` | what the AI Screener starts with: `on` (a model key is set), `models` (`id`, `name`, `levels`, `level`, `price` {in, out} in US dollars per million tokens or null), `prices_at`, `dates`, `total`, `longest` |
| `POST /v1/ask` | a question → a screen, a question back, or what is not in the data ("The AI Screener") |
| `POST /v1/ask/screen` | an ask → the same screen shape, without the model: a condition taken off |
| `GET /v1/said/form` | for a caller that is a model itself ("A form"): `{schema, rules, answers}`, the fields of a form, the rules to write it by, and each kind of answer of the AI Screener with the route that gives it |
| `GET /v1/said/lists` | `{text}`: every name a form can hold that is no indicator's, the ready-made screens, what is not in the data, its days |
| `GET /v1/said/explain?id=&id=` | `{things: [{id, n, facts}]}`: the catalog's own text of 1 to 3 things |
| `GET /v1/said/find?q=` | indicators by words: without words `{parts: [{part, indicators: [[id, name]]}]}`; with words `{found: [{id, part, line, how}], more?}`, at most 12, a line being the dictionary's: filters, settings, usual range |
| `POST /v1/said` | a form → `{ask, stock?, figures?}`: the request the pages send, checked; nothing is screened yet |
| `POST /v1/figures` | `{stocks: [codes, at most 100], of: figures of a form}` → `{of: [{text, unit, last?, days?}], rows: {code: [number or null, or a list of them]}}`. A figure with `last` (1 to 21) is told on each of its newest so many candles, the newest first; `days` are the market's, the same for every stock (on a shorter timeframe only the day of the newest candle). At most 1,500 numbers at once. A named broker with `last` for one stock at a time (below) |
| `POST /v1/said/totals` | `{ask, figures?, by: "sector" \| "industry"}` → `{by, of: [{text, unit}], groups: [{name, stocks, v: [{plus, minus}]}]}`: the rupiah figures of the ask's conditions, its ranking and `figures`, added up over every stock that matches (the ranking cuts nothing); 400 where none is an amount in rupiah |
| `GET /v1/ai` | the DuckDB file: `{file, bytes, path, table}` |
| `GET`, `HEAD /v1/ai/<file>` | the file, whole or a part (`Range`) |

**A form** (UD979; `src/said.ts`) is what the AI Screener's own model writes (`src/chat.ts` `SCHEMA`), with only what differs from the usual: `{logic?, need?, conditions?, stocks?, rank?, like?}`, and besides `dates` ("2026-03-01..2026-05-31", in a condition, a figure or the ranking; the AI Screener's model does not have it yet), `stock` (the one asked about), `figures` (columns that filter nothing, at most 12) and `preset` (a ready-made screen the rest comes
on top of). An indicator without `f` is its first filter, in `figures`, `rank` and `like` its first number. It is refused by the same rules as the model's, in its own names, with the nearest thing there is. No model is asked: the caller is one. Its `ask` goes to `/v1/ask/screen`, `/v1/ask/days` or `/v1/ask/again`, so edge-bff can hold it against a reader's rights in between.
The caller is the connector of Claude (`apps/edge-bff/app/screener_connector.py`). It can do what the AI Screener can, and stays so (the user 2026-12-28: "connector ini harus berubah selaras dengan kemampuan AI kita di new screener menjawab"): schema, rules, lists and texts are read from the AI Screener's own at every use. So a change of the
AI Screener is made in `chat.ts` alone. A new kind of answer also needs its route in `said.ts` `ANSWERS` and its tool in the connector's `TOOLS`; `tests/said.test.ts` and `apps/edge-bff/tests/test_screener_connector.py` are red without them.

Every field of a form is used or refused, never left out without a word (ERRORS M1555): `tests/said.test.ts` tries each on every filter of every indicator, so a new field, indicator or filter is tried by itself.
**Broker data given out** (the user 2026-12-28: "Saya tidak mau data raw broker summary bisa ditarik melalui konektor"; "Case seperti ini tidak apa" of one broker's days in one stock; "broker X , Y Z, lagi beli saham apa aja within X days harus bisa dijawab"): a named broker's total over some days is told for every stock, over a window or between two days at least 5 trading days apart (`dates`); the same day by day (`last`) for one stock at a time. There is no
table of all brokers of a stock. `tests/service.test.ts` keeps both sides.

**An ask.** `{logic: "all" | "any" | "some", need, conds: [...], uni: {...}, shape?}`. With the `shape` of the catalog its settings were chosen from, an ask of another catalog is refused
(409 `CATALOG_CHANGED`) instead of being read with other settings. A condition:

| Field | Meaning |
|---|---|
| `id` | its own name in the request |
| `i`, `f` | an indicator and one of its filters, as `catalog.json` names them |
| `op` | number: `gt` `lt` `bt` (between) `no` (not in) `xu` `xd` (crosses above, below) `top` `bot` (the first `v` stocks by it, from the highest or the lowest); line: `ab` `be` `xu` `xd`; signal: `in`, or `out`: the stocks that have the signal's figure and did not have it in those candles |
| `v`, `v2` | the numbers, in the unit the catalog shows (`Rp B` = billions) |
| `n` | for a crossing or a signal: within (for `out`: not within) the last `n` candles of `tf` (trading days on `daily`), 1 (the last one) to 20 |
| `w` | of a number, a line or a chart pattern (ERRORS M1555): on any of the newest `w` candles, 1 to 20; a pattern: broken out, or first seen, in them. The cell has the figure of the nearest candle it held on and `ago`. Left out: now. The pages send `n` with every condition, so it does not say this of a number. Refused with a crossing, a signal and `past` (theirs is `n`), a ranking, `avg`, `ref`, and for figures of the newest day alone |
| `sh` | 0 the value, 5 or 10 its change over that many candles of `tf` |
| `g` | conditions with the same short name are joined with one another and count as one, the other way than the screen: any of them where `logic` is "all" or "some", all of them where it is "any" (`apps/edge-bff/shared/screen-parts.ts`; UD946). One alone is no group: its `g` is dropped. `need` and `met` count a group once, and the answer has `groups` {g: how many stocks it holds for} |
| `p` | the settings: the place of each choice, from 0; one left out is the catalog's default. A setting with `len` in the catalog is how far back the indicator looks ("SMA length"); the page puts it with the value (UD926) |
| `tf` | the candles it reads: `daily` (or left out), `4h`, `1h`, `15m`. Refused for an indicator of `meta.day_only` |
| `br`, `two`, `pick` | the broker of "One broker", the second length of a line pair, the choice of a signal that has several |
| `past` | a number against the stock's own past (UD948; `src/past.ts`): `sd` (`v` standard deviations, over 0 to 10, from its average of the days before; `op` `gt` above, `lt` below, `no` outside), `pct` (`v` a percentile, 1 to 99, of its last days) or `avg` (its own average, no `v`). Of how many days, and which filters have it, the catalog says (`f.past`, `f.start` the settings the Terminal starts with). `n`: on any of the newest 1 to 10 days. Not with `sh`, `avg`, `ref` or one broker; in `rank` `sd` and `pct` |
| `among` | of `top` and `bot` (UD972; `v` a whole number, 1 to 500): left out (or `rest`), the stocks that pass the rest of the screen are ranked, whatever joins them, so the screen finds `v` stocks where as many pass; two of them rank the same stocks, and a stock must be among the first of both. `all`: every stock the filters leave is ranked, and it is a condition as any other ("of the 50 most traded, those with an RSI under 40"); needed in a group. Equal figures go by the code; a stock without the figure is not ranked. The answer has `ranked` {condition: how many were ranked}, a stock's cell `at`, its place; with one of the first kind there is no `near`, and `need` in the request does not count it. Not with `avg`, `ref`, the past's `avg`, nor for the days of one stock |
| `avg` | `{k, n}` in place of `v`, for a number with `gt` or `lt`: the average of a group's own figures. `k`: `all`, `idx` `sec` `ind` `grp` (with `n`, a name of `meta`), `own_sec` or `own_ind` (each stock against its own) |

| `dates` | `{from, to}` (UD987; `src/flows.ts`), for net buying (`FL11`, `fnet`, `FL23` of one broker, `FL56`; not the top buyers): what was bought minus sold between two days in place of the window. Any two days from the first published broker day on; they come back as the broker days in them, with `sessions`. One broker: 5 trading days or more. One number: not with `sh`, `w`, `past`, a crossing or an earlier day of `ref`, nor for the days of one stock. Days are the market's: a stock that did not trade on some of them has fewer, where a window goes on counting its own days back |
| `by` | `{v, u}` beside `avg`, `ref` or the past's `avg` (UD986): how far on the side of `op` the figure must be, or further: `u` "" in its own unit, "%" of what it is compared with, "x" so many times it. One formula for the service and the pages (`apps/edge-bff/shared/screen-parts.ts` `edgeOf`, `sideOf`). "%" and "x" are refused of a change and of a figure whose lowest twentieth is below 0 (a share of nothing or less says nothing); a stock whose average is 0 or less is not found by them |
| `ref` | `{t, d}` in place of `v`, for a number with `gt` (as much or more) or `lt` (as little or less): the same figure of the stock `t`, of its newest day (`d` 0) or up to 20 of its trading days before; refused for a figure kept for the newest day only. The stock itself is not found by its own newest figure |

`uni`: `only` (codes of stocks, [] for all), `idx sec ind grp` (lists, [] for all; sectors and industries together are the stocks of any of them, and an industry of a chosen sector narrows that sector: Energy with Coal is coal alone, Infrastructures with Banks is both; every other list narrows further), `cap` [from, to] in Rp T, `adv` in Rp B, `price`, `stale` and `brk` (true: leave
those stocks out), `liquid`, `radar_day` (how many result days before the Radar's newest its lists are read: 0 the
newest; the prices and conditions stay of the newest day) and `radar` {list: pick}. A pick is `{l, near?, run?}`: `l` the level; `near` true for the near misses (one condition short, and not found the
result day before) in place of the stocks found; `run` `"2"` to `"99"` for those found that many result days in a row or more, `"new"` for their first day, `""` for any number, and none with `near`. A level
alone (`{"S1": "Standard"}`) is the stocks found. `radar_min` says in how many of the lists chosen a stock must be: 1 in any, 2 in at least two, `null` (or left out) in every one; a number as large as the lists chosen is `null`. 0 is in none of them.
`not` {only?, idx?, sec?, ind?, grp?} leaves stocks out by name or by a list ("selain bank": `{"ind": ["Banks"]}`); a name that is asked for and left out at once is refused; empty lists are dropped, and `not` with them. `meta` gives `radar_days` (the newest first, up to 20), `radar` (the stocks found on the day asked for, by list and level) and `radar_more` (`near`, `new`, `2`, `3`, `5`).

`rank` `{c, dir: "high" | "low", n}` keeps the first `n` (1 to 100) of the stocks that match, by the figure of the condition `c` (its `op` and `v` are not read); the answer then has `rank` `{v, of, bound}`: the last
stock's figure, how many matched before it, and a round number between the last kept and the next (the same stocks as a condition), and no `near`. An answer with an average of a named group has `avg` `{condition: {v, n}}`.

`like` `{t, d, of: [figures], n}` finds the `n` (1 to 100) stocks nearest to the stock `t`, of the stocks that match, by 1 to 12 figures together (conditions whose `op` and `v` are not read); not with `rank`. Each figure counts as its place among all stocks
today, 0 to 1; the distance is the root of the mean of the squared differences, and `cells.like.v` is 100 less it in percent. A stock without one of the figures is not compared. The answer has `like` `{row, day, v, of}`: the stock compared with, the day and
its figures, and how many were compared; each row has the figures as cells `f1`, `f2` ... An answer with `ref` has `ref` `{condition: {t, v, day, above, bound}}`: the stock's figure, its day, the percent of stocks with less, and a round number that finds the same stocks.

**The days of the figures** (`meta.days`, the market's newest 260; a stock's own places among them in `rows[].pos` where it did not trade each day; `last`: where broker and trade data end): `Screener.dayOf`. A number is kept for 21 days, a line, a signal and the
figures of the newest day alone (price, market cap, rank of return) are not.

**A row** beside its cells: `t name sector industry last chg adv cap note met near radar`, and the page's usual columns: `d5` (the change over 5 days, %), `vol` (today's volume over the average of the 20 days before), `line` (the newest
31 closes, each a letter of 64 levels: `apps/edge-bff/screener2/src/line.ts`) and `d30` (the change over those 30 days, %; null for a stock listed for less). `note` says what is odd about the stock: no trade on the newest day, a price
break, and, where a condition reads them, its own broker data or candles that end before the others' (`late` gives their last days, `{broker, "1h", ...}`). `d5` and `vol` are figures of the table (I17, `vol_ratio`).

**A cell** (`rows[].cells[id]`): `ok`, `v` (the figure today in the catalog's unit; of a line, how far the first side is from
the second), `ago` (candles of `tf` since the crossing or the signal), `na: 1` when the stock has no figure; `lim` the average its own sector or industry has (`avg`), or its own average (`past`); with `past` `v` is how far it stood on the nearest day that met it, `ago` that day; `pat` the patterns of a condition on a chart
pattern, the nearest its breakout first: `{k: type, d: 1 | -1, st: stage, b: breakout, g: target, to: % to the breakout or null, age}`.

**Chart patterns** (EXEC UD929; the user 2026-12-27: "result dari pattern scan diturunkan dalam bentuk table"). Pattern Scan's types are indicators of the catalog (`src/patterns.ts`: `cp_<type>`, and
`cp_any_bullish`, `cp_any_bearish`), a signal whose `pick` is the stage: `forming`, `awaiting`, `confirmed` (In play), `reached`, `active` (the first three). edge-bff (`app/pattern_table.py`) hands over the newest Strict scan of
each timeframe: `{"4h": {version, as_of, finished_at, rows: [[ticker, type, stage, breakout, target, to_breakout, age_bars, [first bar, breakout's bar or null, lines]], ...]}}`, timeframes as Pattern Scan names them (`1D`). They are kept in `patterns.json` on the volume; a type
or a stage not known here is left out. `meta.patterns` says which scan of each timeframe is held. A timeframe never scanned has no figure (`na`).

**The AI Screener** (UD929; `src/ask.ts`, `chat.ts`, `model.ts`, `words.ts`). `POST /v1/ask` `{q, turns: [{q, ask, gone?} | {q, said}], model, level}`: `gone` the chips of what a person took off that screen by hand (`ask` is already without it), said to the model before the question that follows; `q` at most 600 characters, the newest 4 `turns` are read. The model is given
the catalog as a dictionary and writes conditions in its words; `read` turns them into an ask and the check of every ask says what is wrong; a refusal goes back to the model once, with its words. It names no stock and writes no figure.
The answer: `{kind, language, by: {model, name, level, ms, usd, tokens, tries}, refused}` and, by `kind`: `screen` `{note, ask, words: {conds, rank, stocks}, answer, dates}` (`words`: what each condition says, written from the ask, never by
the model; the `head` of two columns that would be the same takes what differs, "Profit or loss, % (YP)"; `st` 1: a state that is on or not, no event of a day; `dates.flow`: the screen reads broker data, so its day is told as well; the Radar's lists of a `radar_min` are one part, `v: "any"`, with its `lists`; `answer` without `near`, and, where no stock matches and there are two parts or more, `loose` `[{k, v, text, n}]`: how many would match with that part taken off, the most first, none where that is 0,
and `alone`: the part the fewest stocks meet by itself), `ask` `{question, choices: [{title, detail}]}`, `days` `{note, stock, ask, words, found}` (`found` `{t, name, days: [{day, ago, chg, since, v}], of, from, to, best?, ref?}`: the days, of the last 21, on which one stock met the conditions, numbers on daily candles only; `chg` that day's price, `since` from its close to the newest, `best` the nearest where no day did),
`stock` `{note, stock, about}` (`src/about.ts`: the presets and Radar lists the stock is in, with how many stocks are, those it is one condition short of, its patterns, the signals of its newest day, and its figures at the edge of the market, 5% on either side; what few stocks have comes first), `cannot` `{missing, note}`, `unread` (two answers that could not be read).
A stock that is not in the table is asked back by the service itself with the nearest codes (`ask`), without a second call. `selected`, at most 600 characters: text a person chose in the conversation, said to the model before the question. A turn may be `{q, stock, ask?}`: an answer about a stock, or its days. Limits: 10 questions a minute of one owner (429 `RATE_LIMITED`), the
day's cost (429 `ASK_BUDGET`, `SCREENER_TABLE_ASK_USD`). The model's own failures are 424, with words for the person: `MODEL_KEY`, `MODEL_BUSY`, `MODEL_TIMEOUT` (60 s in all), `MODEL_UNREACHABLE`, `MODEL_REFUSED`, and `ASK_DISABLED` without a key.
The same question (letters and spaces apart), after the same turns, about the same table is read by the model once: `by.tries` 0 and `by.usd` 0 then, and nothing of the minute's ten is taken. An answer not there after 6 s is asked for once more, of the same model, and the first is taken: `by.level` says with which reasoning. A question of what something means gives `{kind: "explain", items: [{n, text}], plain}` (UD939): at most three things of the catalog (an indicator, a preset, a Radar list, a broker, a chart pattern), each with its name there and that text written again in the question's language by a second, short call; a number or a stock that stands neither in the text nor in the example (a figure of the newest screen in `turns`) is refused once, then `plain` is true and `text` is the catalog's own. A question for what the newest screen of `turns` used ("RSI-nya pakai periode berapa?") gives `items` [] and `used: {ask, words, how: [{n, text}], not: [name]}` (M1510): that screen, the settings of each of its figures, and what was asked about that it does not use; no second call. `POST /v1/ask/again` `{turns: [{kind, ask?, stock?}]}` (1 to 10) gives `{answers}`: each as `/v1/ask` gives it, worked out on the table in use without the model, or `{kind: "gone"}` where its request is no longer taken (edge-bff's search history, UD938). `GET /v1/ask/names` is what a person chooses from with @: `[kind, name, a word about it, other names it is found by]` of every stock (the most traded first), sector, industry, index, group, Radar list, preset, indicator, candle, chart pattern and broker (`src/names.ts`). A question holds them as `@name`; the service finds them again and tells the model what each one is. `POST /v1/ask/days` `{stock, ask}` gives the days of an ask made elsewhere, no model.
A question is neither kept nor logged; the log has its kind, model, time, tokens and cost.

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
