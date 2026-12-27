# Flow indicators FL01-FL62: formulas and conventions (EXEC-TERMINAL-FLOW-IND, EXEC-TERMINAL-IND-EDIT)

The contract is `FLOW_INDICATORS_SPEC.xlsx` (names, parameters, defaults, ranges; user decisions of 2026-10-30, sheet
`Keputusan`). This file states each formula exactly, with the conventions the spreadsheet leaves to the implementation,
so that the Terminal (`apps/edge-bff/terminal/src/calc/flow.ts`) and an independent recomputation give the same numbers.
Later the Screener and the Backtest use the same module on the same raw data.

## 1. Data

- **Broker rows** (published broker files, Feature 05): per session date `d`, broker `b`, investor type `i`
  (`Foreign`/`Domestic`), board `m` (`Regular`, `Nego`, `Cash` = Feature 05 `Tunai`), buy and sell value `bv`, `sv` (IDR),
  buy and sell lots `bl`, `sl` (1 lot = 100 shares; odd lots as fractions), buy and sell transactions `bf`, `sf`.
- **Candles**: the chart's sessions (daily), or weeks or months (a weekly or monthly candle sums the rows of its
  sessions). Every "day", "session" or "N days" below means a candle of the chart's timeframe (user 2026-10-30: "2-3 OK").
- **Prices** per candle: close, volume (shares). **Insider rows**: events with `family` = `INSIDER`, `action` BUY or SELL,
  `value` (IDR), date `d`. **Broker classification**: `ref/brokers` `classification` (Institutional-heavy, Retail-heavy,
  Mixed, Niche).
- **Candle with data**: a candle with at least one broker row (any board, any investor). A candle without data (before
  the first broker date, after the last, or a session the source misses) gives null for every flow output; it is never 0.
  FL27, FL28 (prices) and FL31 (insider events) do not read broker rows: they follow the price candles.

## 2. Shared conventions

- **Filter**: a row counts when its board is in the chosen boards and its investor type in the chosen investor types
  (default: all). "All investors" denominators use the board filter only.
- **Window** `W` (the indicator's rolling days / days / sessions parameter): the candles `t-W+1 .. t`. A value at `t`
  needs `t` to be a candle with data and `t-W+1` not before the first candle with data; otherwise null. Sums over the
  window add the rows of its candles with data.
- **Ratio**: null when the denominator is 0 or null. A sum that needs `bf`/`sf` is null when a row in it has none.
- **Cohort** (the broker group an indicator measures):
  - `Selected brokers`: the chosen broker codes. **Typed list** (EXEC-FL-UPDATE, the user 2026-12-15, UD267 = A,
    UD268 = B; `apps/edge-bff/shared/broker-entries.ts`): an entry may carry its investor type (`AK:F`, `AK:D`, `AK:FD`)
    or name a group (`@inst:F`, `@retail:FD`: the brokers the current classification calls Institutional-heavy or
    Retail-heavy, as FL34's lists); a list holds brokers or groups, each once. A member counts only the rows of its own
    investor types (on the chosen boards). In a typed list the Investor type row does not apply: the investors of the
    market totals (the denominators of FL03, FL04, FL05, FL13, FL14, FL38, and of FL07, FL11, FL21 with the filter's
    denominator) are the types the list holds (all `F` = the foreign market, a mix = both). A concentration (FL13, FL14,
    FL38) counts each member as one participant. A legacy list (codes only) reads as before: each code takes the
    Investor type row, and its typed form (`toTyped`) gives the same numbers (tests/calc/flow_typed.test.ts). The same
    entries name FL23's and FL52's lines (one line per entry, a group the sum of its brokers) and FL57's chosen list.
  - `All brokers`: every broker (only where the scope offers it).
  - `Top-N cohort` (user decisions B3, B4, "Top 3 for all"): at each candle `t`, the brokers are ranked by their score
    over the indicator's window ending at `t`, with the filter; score = net buy `Σ(bv-sv)` (default), gross buy `Σbv`,
    or net sell `Σ(sv-bv)`. Only brokers with score > 0 are eligible; the N highest are taken (ties: broker code A-Z).
    The cohort is recomputed at every candle ("Hitung ulang tiap hari").
  - **Side picks the cohort** (EXEC-TERMINAL-IND-EDIT K1, K2, R1; user 2026-11-05): on an indicator with a Side (FL01-FL05,
    FL08, FL13, FL14, FL33) Rank is Net or Gross and the side says who: the Buy line's Top-N are the top buyers by
    net buy `Σ(bv-sv)` or gross buy `Σbv`, the Sell line's the top sellers by net sell `Σ(sv-bv)` or gross sell `Σsv`.
    A saved "net sell" rank reads as Net. Selected brokers and all brokers are the same on both sides. Indicators
    without a Side keep Rank = net buy, gross buy or net sell (who is ranked).
  - Frozen Top-N (FL18-FL20, user 2026-10-30: "yes pakai kelompok broker tetap untuk ketiganya"): ranked once over the
    candles from the anchor to the last candle with data, then kept for every candle. The ranking sees candles after `t`
    (it is the cohort of the whole period on the chart): a Backtest or a Screener rule must not read it as known at `t`
    (Reviewer A, A8, 2026-10-30).
- **Bandar** (user 2026-10-30): the N largest net buyers by net buy (IDR) over the indicator's window, recomputed every
  candle; the bandar sellers are the N largest net sellers by `Σ(sv-bv)` (eligible when > 0). Default N = 3.
- **Percentile** (mid-rank): `P = 100 x (count(v < x) + 0.5 x count(v = x)) / count`, over the non-null values `v` of
  the same series at the `baseline` candles before `t` (`t` itself excluded). Null when `x` is null, when fewer than
  `baseline` candles precede `t` since the series' first non-null value, or when none of them is non-null.
- **Change line** (EXEC-TERMINAL-IND-EDIT; FL11, FL34): `change_t = value_t - value_(t-lag)`, in the value's unit
  (percentage points for a %); `lag` = 1, 5 or 20 candles, or (FL11) the rolling days, so the two periods do not
  overlap. Null when either value is null.
- **Z-score** (U1, FL37): `z = (x - M) / SD` over the same non-null history as the percentile (the `baseline` candles
  before `t`, ready under the same rule); `M` its mean, `SD` its sample standard deviation (`n - 1`, as Feature_06
  `stddev_samp`); null with fewer than 2 values or `SD = 0`.
- **Reference line** (UD186, the user 2026-12-10; EXEC-FL-SD-REF, the user 2026-12-15; `calc/flow.ts` `refOf`, `refRead`):
  every indicator whose registry entry has the parameter `ref` (`scripts/build_flow_registry.py` `ref_params`, 33 today),
  for each of its own series (its outputs other than `change`, `upper`, `lower`, `band`, `zero`). **Average** (`ref_avg`
  n, default 20; FL14 10): the mean of the last n values up to `t`, `t` included. **Percentile** (`ref_pct` q, default 90,
  over `ref_window` n, default 40): the q-th percentile of the last n values up to `t`, `t` included, linear between the
  closest ranks (Excel `PERCENTILE.INC`). **Standard deviation** (`ref_sd` k, default 1, over `ref_sd_len` n, default 120;
  UD282 "Pakai 1 SD 120 sesi"): two lines, `M ± k x SD` of the n values BEFORE `t` (`t` itself not counted: the user,
  "tidak"), `M` their mean, `SD` their population standard deviation (`n`), the formula of FL34's STD band (`pastBand`,
  its k = 1); a value is outside the band when it is above `M + k SD` or below `M - k SD` beyond the float tolerance
  `1e-9 x max(1, |M|)` (a constant series is inside its zero-width band). Every line is null until n values (a band: n
  values before `t`) without a gap are there; a gap starts the count again. Where each value stands, the outputs
  `computeFlow` adds while a line is chosen (the Screener's and the Backtest's conditions "Above the Average line",
  "Below the Percentile line", "Outside the SD band", ...): `<series>_above` (1 above the line, a band's upper line),
  `<series>_below` (1 below the line, a band's lower line), and for a band `<series>_out` (1 outside on either side), 0
  where not, null where the value or the line is missing. The Terminal draws the line (a band: `+k SD (n)` and `−k SD (n)`
  in one colour) and, with the contrast switch, every candle above the line, or outside the band on either side ("atas
  bawah"), in the contrast colour and the others grey; it reads the values as the chart shows them (after the "No trades"
  rule), the Screener and the Backtest `computeFlow`'s.
- **Default anchor** (FL18-FL20, FL23): the first visible candle; the values follow the chart's view.
- **Defaults**: a parameter the caller leaves out takes its default in the registry (`flowRegistry.json`, from
  `Parameter_Terminal`), never a fallback inside a formula (`computeFlow`; Reviewer A, A4).
- **Candles without a price**: the candles are the price dates. A broker session on a date the price table lacks is not
  on any candle, and windows that span such a date reach one session further back per missing date (Reviewer A, A1).
  The one known gap, 2026-09-17 and 2026-09-18 for almost every stock (ERRORS_AND_SOLUTIONS M238), was filled on
  2026-10-31 (EXEC-PRICE-GAP-0917); the rule stays for any later gap.
- **Default brokers of FL23 and FL52, and of the right panel's Broker inventory** (`auto_c` and `panel`; EXEC-INV-AUTO and
  EXEC-TERMINAL-INV-UI, user 2026-12-07 "B, B", "Opsi B: FL23 juga diubah"; until then FL23's were the two largest net
  buyers and the largest net seller, EXEC-BROKER-INV-PANEL option C; "4 + 3" from 2026-12-07 until the user's "1A OK" of
  the same day, UD150): the rule "3 + 2" of
  `apps/edge-bff/terminal/src/calc/invPick.ts`, one implementation for the Terminal and the Backtest. Over a period of
  sessions, on the indicator's boards and investors: the pool is the 20 brokers with the largest `Σ(bv+sv)`; each pool
  broker's Corr. is the Broker P&L page's (UD142 definition A, BROKER_PNL_FORMULAS.md 6b: the Pearson correlation of the
  session's close return `close_d / close_(d-1) - 1` with the broker's net value that session over the stock's traded
  value that session, `Σ bv` of every row of the chosen boards, all investors; the net value sums over its investor sides
  net lots x the net side's average price x 100; NaN under 20 sessions); the choice is the 3 pool brokers with the
  highest positive Corr. that bought on net (`Σ(bv-sv) > 0`), then the 2 largest net sellers of the pool, the pool's next
  largest net buyers filling places left (after the movers); at most 5 (`PICK_MAX`); ties by broker code. Every broker
  comes from the pool (UD150, the user 2026-12-07: "20 broker teraktif saja"). The lists grow to `LIST_MAX` 7 (the
  panel, FL23) or 10 (FL52) as the view moves ("2B"). **Auto-pick** (the user 2026-12-07, "4 OK"): a switch on the panel
  and FL52's box (`data/invPick.ts` `autoOn`, `autoOff`): off, the list stays as it is when the view moves (no broker
  added, none rotated out); on again, the added and dismissed brokers are cleared and the rule's of the view added
  (`repick`), the user's own brokers first. The user's own edits (×, Keep, a pick) leave it on. A broker the rule added
  carries a circled A beside its code; a click on the A keeps it (the user's). The period: FL23 from the first visible
  candle to the last candle with data (calc/flow.ts `autoInventoryBrokers`; in the Terminal the sessions in view as the
  view last settled), FL52 the sessions in view or from a date picked on the chart to the last broker session, the
  panel the sessions in view.
- **The lists keep the user's brokers and add the rule's** (EXEC-TERMINAL-INV-UI, user 2026-12-07: "Tetap hormati daftar
  tersimpan + kalau bergeser ... will auto add", "1. A", "2. B", "A, ketiganya"; `src/data/invPick.ts` `growList`): in
  the right panel (at most 7), FL23 (7) and FL52 (10) the brokers the user put on the list (a pick, the filter, Settings,
  a saved layout or preset) are never removed by the rule; each time the view settles (500 ms after it stops moving,
  or 1 s after the last move while a pointer is still held, `src/app/viewFollow.ts`) or a period is picked, the rule's brokers of that period not yet on the list are added,
  marked "auto", and stay (they accumulate) until the cap; on a full list (user 2026-12-07, "Opsi B: broker 'auto' yang
  paling lama diganti oleh broker baru dari kriteria. Broker tersimpan tidak pernah tersentuh") the oldest added broker
  the rule did not choose again leaves for each new one (an added broker chosen again stays; a saved one never leaves),
  so the panel follows the chart; a broker the user takes off (×) is not added again to that list; a click on the "auto" mark keeps the broker (it joins the user's list); Auto takes the added brokers off (and
  forgets the ones taken off) and adds the rule's brokers of the period again. In an indicator's parameters `brokers` is
  the saved list (the token while there is none) and `brokers_auto` `{t: ticker, add, off}` the added and dismissed ones
  of that ticker. An FL23 saved before this rule (its list the old 2 + 1 choice frozen when it was added, recognised by
  having no `brokers_auto`) becomes the rule's list once on opening (user 2026-12-07, "Opsi B: saat dibuka, ubah sekali
  menjadi otomatis"; `convertFrozen`). The Backtest's FL23 has no such list: `auto_c` is chosen again each day from its start to that day
  (point in time); named brokers are used as named.
  Charts saved earlier keep `top3_net_buy_20`:
  the three largest net buyers by `Σ(bv-sv)` (all boards, all investors) over the last 20 candles with data, as the Broker inventory panel picks them.
- **Default lists of FL34** (`class:Institutional-heavy`, `class:Retail-heavy`): the brokers of that classification in
  `ref/brokers`.

## 3. Formulas

`C` = the cohort at `t`; `A` = every broker; sums over the window `W` ending at `t` with the filter unless stated.
`BL(X) = Σ bl`, `SL(X) = Σ sl`, `BV(X) = Σ bv`, `SV(X) = Σ sv`, `BF(X) = Σ bf`, `SF(X) = Σ sf` over the brokers `X`.
`TBV` = `BV(A)` with the board filter only (all investors) unless the denominator option says otherwise. Side `Both`
draws the Buy and the Sell line in one panel.

| Id | Name | Output(s) | Formula |
|---|---|---|---|
| FL01 | Transaction Size · Lot | buy, sell | Buy `BL(C)/BF(C)`; Sell `SL(C)/SF(C)` (lots per transaction) |
| FL02 | Transaction Size · Value | buy, sell | Buy `BV(C)/BF(C)`; Sell `SV(C)/SF(C)` (IDR per transaction) |
| FL03 | Share · Volume | buy, sell | Buy `100 BL(C)/BL(A)`; Sell `100 SL(C)/SL(A)`; `A` with the same filter |
| FL04 | Share · Transactions | buy, sell | Buy `100 BF(C)/BF(A)`; Sell `100 SF(C)/SF(A)`; `A` with the same filter |
| FL05 | Transaction Size · vs Market | buy, sell | Buy `(BL(C)/BL(A)) / (BF(C)/BF(A))`; Sell with `SL`, `SF`; `A` same filter |
| FL06 | Transaction Size · Buy/Sell Ratio | ratio | `(BL(C)/BF(C)) / (SL(C)/SF(C))` |
| FL07 | Share · Market Volume | share | `100 BL(C) / BL(A)`; `A`: board filter, all investors (default) or board and investor filter |
| FL08 | Transaction Size · Percentile | pct | percentile (baseline) of `x = BL(C)/BF(C)` (Side Buy) or `SL(C)/SF(C)` (Sell), window `W` |
| FL09 | Block Money Candidate | flag | 1 when all hold, else 0 (null when one input is null): FL08 Buy (same cohort, filter, `W`, baseline) >= pct threshold; FL05 Buy >= ratio threshold; FL07 >= participation threshold; FL11 > net-flow threshold; and, if chosen, FL10 >= imbalance threshold. Drawn as a mark under the candle where 1. Inside FL09, FL07 and FL11 always use the board-only denominator (FL09 has no denominator option) |
| FL10 | Transactions · Buy/Sell Imbalance | imbalance | `(BF(C)-SF(C)) / (BF(C)+SF(C))` |
| FL11 | Net Flow / Turnover Ratio | value, change | `100 (BV(C)-SV(C)) / TBV`, `TBV` = every investor's gross buy on the chosen boards (one denominator, to-do 7); change line (shared conventions) |
| FL12 | Net Buy Persistence · Cohort | persistence | `100 x` (candles `k` in the window with `BV_k(C)-SV_k(C) > 0`) / `W`; `C` ranked over the window; a candle without a row of `C` is not a buy candle |
| FL13 | Concentration HHI · Gross | buy, sell | Buy `Σ_(b in C) (m(b)/m(A))^2`, `m` = `BL` (unit Lot) or `BV` (Rupiah); Sell with `SL`/`SV`; `A` every broker with the filter; `C` = every broker (default), selected brokers or Top-N ranked over the window (side picks the cohort); the Top-N is ranked in Rupiah (net or gross) whatever the unit: the unit changes the measure, not who is ranked; a cohort with no member (no seller among the top N, no selected broker in the data) has no value, not 0 |
| FL14 | Concentration HHI · Buy − Sell | asym | FL13 Buy of the top buyers − FL13 Sell of the top sellers (same scope, unit, filter, window; K2). Its old `avg` option (the mean of the last 10 `asym`, EXEC-FLOW-NEW-3) became the Terminal's reference line, Average 10 by default (UD186, the user 2026-12-10: "go with A"; a saved layout with `avg` on opens with it, CHK1210-A4-5) |
| FL15 | Concentration Top-N · Gross Buy | share | `100 x` (sum of the N largest `m(b)`) / `m(A)`, `m` = `BL` (unit Lot) or `BV` (Rupiah); with "minus the even share": `- 100 x N'/k`, `N'` = brokers taken, `k` = brokers with `m(b) > 0` |
| FL16 | Concentration Top-N · Net Buy | share | `n_b = BV(b)-SV(b)` (Rupiah) or `BL(b)-SL(b)` (Lot, its own sign); `100 x` (sum of the N largest positive `n_b`) / (sum of all positive `n_b`); with "minus the even share": `- 100 x N'/k`, `k` = brokers with `n_b > 0` |
| FL17 | Buy VWAP · Rolling | vwap | `BV(C) / (100 BL(C))` (IDR per share), on the price axis |
| FL18 | Buy VWAP · Anchored | vwap | frozen `C`; sums from the anchor to `t`: `BV(C) / (100 BL(C))`; null before the anchor |
| FL19 | Implied Cost · Anchored | cost | frozen `C`, from the anchor, `Q`, `K` start at 0; per candle `q = BL_k(C)-SL_k(C)`: if `q > 0`: if `Q <= 0` then `K = max(Q+q,0) x BV_k(C)/BL_k(C)` else `K += q x BV_k(C)/BL_k(C)`; if `q < 0` and `Q > 0`: `K = K x max(Q+q,0)/Q`; then `Q += q`. Output `K/(100 Q)` when `Q > 0`, else null (user 2026-10-30, "1 pakai A": the rule for an inventory at or below 0, which the spreadsheet leaves open) |
| FL20 | Implied Cost · Distance % | dist | `100 (close / FL19 - 1)` |
| FL21 | Flow Percentile · vs Turnover | pct | percentile (baseline 250) of `x = 100 m(C) / TBV`, `m` = net `BV-SV` (default), gross buy `BV` or gross sell `SV` (to-do 10); `TBV` = every investor's gross buy on the chosen boards |
| FL22 | Broker Buy Breadth | breadth | `n_b = BV(b)-SV(b)` over the window with the filter; active = brokers with any `bv` or `sv` > 0 in it; `100 x` (active with `n_b > 0`) / active; "Number of brokers" (U6): the count of active brokers with `n_b > 0` |
| FL23 | Broker Inventory | one line per broker, total | per chosen broker (and, when "Show cohort total", their sum): from the start candle, Lot: cumulative `Σ(bl-sl)`, Value: cumulative `Σ(bv-sv)`; Daily: the candle's own `bl-sl` or `bv-sv`; null before the start. At most 7 brokers are drawn (more are ignored; 5 until EXEC-TERMINAL-INV-UI, 2026-12-07); a code without rows in the data draws 0. Default `auto_c`: the 3 + 2 rule (above) |
| FL24 | Top Brokers · % | balance | `100 (NB + NS) / TBV(filter)`; `NB` = sum of `BV-SV` of the N bandar buyers, `NS` = sum of `BV-SV` (negative) of the N bandar sellers, over the window; `TBV(filter) = BV(A)` with the filter; reference lines 6, 10, -6, -10 |
| FL25 | Top Brokers · Rupiah | net | `NB + NS` (IDR) |
| FL26 | Net Flow Streak | streak | per candle net `n_k = BV_k(C)-SV_k(C)` (`C` ranked over the last `limit` candles); `s_t = s_{t-1}+1` if `n_t > 0` and `s_{t-1} > 0`, `1` if `n_t > 0` otherwise; `s_{t-1}-1` if `n_t < 0` and `s_{t-1} < 0`, `-1` if `n_t < 0` otherwise; 0 on a candle with data where `n_t = 0` (no row of the cohort or the filter); null on a candle without data, after which the count starts again; capped at `±limit` |
| FL27 | Silent Accumulation | flag | 1 when `SMA(volume,recent)_t / SMA(volume,baseline)_{t-recent} >= volume x` and `100 |close_t/close_{t-recent} - 1| <= max move`; drawn as a mark under the candle; and two optional marks (to-do 18), each candle alone, every board and investor: `net` = 1 when `Σ n_b` of the N largest net buyers / `Σ |n_b|` of the N largest net sellers `>= X`; `gross` = 1 when `Σ bv` of the N largest gross buyers / `Σ sv` of the N largest gross sellers `>= X` (N, X per trigger; null when the sellers' sum is 0); a side with fewer than N brokers adds the ones it has |
| FL28 | Average Daily Value | adv | `SMA(close x volume, sessions)` (IDR) |
| FL29 | Top Brokers · Accumulation Days | value, balance | `100 x` (candles in the last `days` whose own one-candle FL24 (N, filter) is above the threshold) / `days`; a candle without broker data in the window counts as not above; `balance` (to-do 12) = `100 x Σ_k (NB_k + NS_k) / Σ_k TBV_k` over the days, each candle's own bandar, a candle without data adding 0 to both |
| FL30 | Crossing Share | share | `100 BV(Nego+Cash) / BV(all boards)`, investor filter on both |
| FL31 | Insider Net Change | net | sum of insider BUY `value` minus SELL `value` with `d` in the window's candles (IDR); 0 when none |
| FL32 | Activity Spike | buy, sell | `X_t(A) / mean(X_k(A), k = t-baseline .. t-1)`, `X` = transactions `BF`/`SF` (default), value `BV`/`SV` or lots `BL`/`SL` by the measure, Buy or Sell by the side (Both = two lines); filter; null without the full baseline; a candle without broker data inside the baseline adds 0 to the mean (divisor stays `baseline`); only the transactions measure needs the counts |
| FL33 | Transaction Size · Change % | buy, sell | `100 ((ΣV/ΣF over the last recent candles) / (ΣV/ΣF over the baseline candles before them) - 1)`, `V`, `F` = the value and transactions of each candle's own cohort `C_k` (every broker by default; Top-N of that candle: top buyers for Buy, top sellers for Sell, to-do 4); Buy `BV`/`BF`, Sell `SV`/`SF`; filter |
| FL34 | Institutional vs Retail Net | value, change | `100 (BV-SV of the institutional brokers − BV-SV of the retail brokers) / BV(A)`, filter; defaults: Institutional-heavy and Retail-heavy of `ref/brokers`; a broker in both lists is refused; change line (shared conventions) |
| FL35 | Net Buy Persistence · Top Buyer | persistence | the broker with the largest positive `BV-SV` over the window (frozen for that window); `100 x` (candles in the window where its `BV_k-SV_k > 0`) / `days`; a candle without data counts as not a buy candle; null when no broker has a positive net in the window |
| FL36 | Share · Market Value (Buy + Sell) | share | `100 (BV(C)+SV(C)) / (2 TBV)` |
| FL37 | Net Flow Percentile · Rupiah | pct | percentile (baseline 250) of `BV(C)-SV(C)` over the net window; or (U1) its z-score in the same history (shared conventions) |
| FL38 | Concentration HHI · Net Buy | hhi | `n_b = BV(b)-SV(b)` (Rupiah) or `BL(b)-SL(b)` (Lot); `Σ_(b in C) (max(n_b,0) / Σ positive n)^2`; `C` = every net buyer (default), selected brokers or Top-N (net buy or gross buy) over the window; the Top-N is ranked in Rupiah (net or gross) whatever the unit: the unit changes the measure, not who is ranked; a cohort with no member (no seller among the top N, no selected broker in the data) has no value, not 0 |
| FL39 | Buy VWAP · Rolling · Distance % | dist | `100 (close / FL17 - 1)` with FL39's cohort, filter and window; defaults as FL17 (20 candles, every board; to-do 16) |
| FL40 | Activity Spike · Balance | value | FL32 Buy spike / FL32 Sell spike, same measure (transactions, value or lots), baseline and filter (default investor Foreign: for all investors it is always 1); reference lines 0.5, 1, 2 |
| FL41 | Net Flow / Average Turnover | value | `100 (BV(C)-SV(C)) / (W x mean(TBV_k, k = t-N .. t-1))` over the window `W`, `TBV_k` = every investor's gross buy on the chosen boards on candle `k` (0 without data); null when fewer than `N` candles precede `t` since the first data |
| FL42 | Buy VWAP · Rolling · Daily Top-N | value | `Σ_k BV(C_k, k) / (100 Σ_k BL(C_k, k))` over the window, `C_k` = the N largest net buyers of candle `k` alone (candles without data skipped); null when a candle with data has fewer than N net buyers |
| FL43 | Sell VWAP · Rolling | value | `SV(C) / (100 SL(C))`, the cohort, filter and window as FL17 |
| FL44 | Sell VWAP · Anchored | value | frozen `C` as FL18; from the anchor to `t`: `SV(C) / (100 SL(C))`; null before the anchor |
| FL45 | Buy VWAP · Anchored · Distance % | value | `100 (close / FL18 - 1)` with FL18's anchor, frozen cohort and filter |
| FL46 | Flow Ratio | value | `100 N / D`; each side: its measure (gross buy `BV`, gross sell `SV`, net buy `BV-SV`, net sell `SV-BV`) of its cohort (every broker, selected brokers or Top-N ranked over the window by net buy, net sell, gross buy or gross sell) on its own board and investor filter; one unit for both (Rupiah `bv/sv`, Lot `bl/sl`, Transactions `bf/sf`) and one window; null when `D <= 0`. Refused (each with a message naming the side and the fix, and the rule with a right and a wrong example in the dialog): a net measure of every broker over both investor types (always 0); the same numerator and denominator, or gross buy against gross sell of every broker over both investor types on the same boards (always 100); selected brokers without a broker; no investor type or no board. Default: gross buy of the Top-3 (Foreign) over gross buy of every broker (the mock-up's first example) |
| FL47 | Net Buy Intensity | value | `100 Σ_b max(BV(b)-SV(b), 0) / BV(A)` over the window (default 5), every broker on the filter; or its percentile in the same history (baseline 252) |
| FL48 | Top Brokers · Imbalance | value | each broker's net `n_b = BV(b)-SV(b)` over the window first; `B` = Σ of the N largest positive `n_b`, `S` = Σ `|n_b|` of the N largest negative; `(B - S) / (B + S)` or `B / S`; null unless N brokers on each side |
| FL49 | Foreign × Domestic · Daily Quadrant | value | the F×D map's point over the window (EXEC-FLOW-NEW-3): the N largest net buyers and N largest net sellers by `BV-SV` of all investors; `x = 100 Σ (BV_F-SV_F) / TBV`, `y = 100 Σ (BV_D-SV_D) / TBV` over those 2N brokers, `TBV` = every broker's buy value (board filter); value = the quadrant code of `fdShown(x, y)` (0 both up, 1 domestic absorbing, 2 foreign absorbing, 3 both down, 4-8 a part flat under 0.005); null when `TBV <= 0` |
| FL50 | Foreign × Domestic · Rotation | foreign, domestic, verdict | `x`, `y` as FL49 (formula locked 2026-11-08), shown with two decimals that add up to `verdict = x + y` (`fdShown`) = Top brokers' verdict; default rolling 5 candles, Top 3, Regular; verdict line an option |
| FL51 | Loaders | per broker (cost line) + box | over the candles `s..e` (default the first and last candle in view; or a range picked on the chart): `n_b = BL-SL` (boards, investors); loaders = the 3 largest positive `n_b`, sellers = the 2 largest negative; cost A = `BV / (100 BL)` since `s`, B = FL19's implied cost of the broker's own position (`Q`, `K` as FL19, null when `Q <= 0`); distance `100 (close_e' / cost - 1)`, `close_e'` the last close with broker data in the period; buy days = candles with `n_b,k > 0` of the candles with broker data; share = `100 Σ loaders n_b / Σ max(n_b, 0)`; the cost line is the running cost from `s`; option E (2026-11-08): Show `side` (loaders / sellers / both) and Top N `top` (3, 5, 10): N loaders, N sellers (both sides: at most 5), the share over the N loaders shown. Since 2026-12-26 (UD658, `terminal/src/data/loadersView.ts`, the Terminal only) the same rows in four views: per price, a broker's day is `n_b,k` at the day's average price of its side (`BV/(100 BL)` on a net-buy day, `SV/(100 SL)` on a net-sell day), its lots added per round price step, the net-buy days of a broker with `n_b > 0`, the net-sell days of one with `n_b < 0`; per day, `n_b,k`; a zone runs from the lowest to the highest cost of its brokers, its line the cost of all of them read as one broker (Avg buy: `Σ BV / (100 Σ BL)`); a group of the user's is its brokers read as one broker by this same row, buy days included |
| FL52 | Broker Inventory · Price Chart | per broker | FL23 cumulative net position (`view` cum, no total) of its own list of up to 10 brokers, from the first candle in view (or a date picked on the chart), lots or Rupiah; drawn on the price pane's right axis, each code at its line's end. The list: the user's saved brokers plus the brokers the 3 + 2 rule adds for each period it reads (In view: the sessions in view as the view settles; Select on chart: the picked date to the last broker session), on its boards and investors, at most 10 lines (EXEC-TERMINAL-INV-UI, above); in the box an added broker carries its "auto" mark (click: Keep), × takes a broker off for good, Auto chooses the added ones again. calc/flow.ts FL23 draws at most 7 brokers, so the Terminal computes a longer FL52 list 7 at a time (`inventoryInChunks`). |
| FL53 | EDGE Frequency Analyzer | fa, average, pctl, above_avg, above_pctl | `FA = multiplier x V / F^3`; `V` = the lots bought of every broker on the chosen boards x 100 (shares), `F` = their buy transactions (each trade once, on its buy side), both summed over the candle first; null without a broker row, with a row that has no count, or with `F = 0`. `average` = SMA of the last `avg` values; `pctl` = the `pct`-th percentile of the last `pct_window` values, `t` included, null until all are there; `above_*` = 1 when FA is above that line |
| FL54 | EDGE Block Frequency Anomaly | fa, average, spike, fa_spike, z_spike, vol_z, fa_ratio | FA and `V` as FL53; `average` = SMA(FA, `average_length`); `fa_spike` = FA > `average x accumulation_multiplier`; `vol_z = (V - SMA(V, z_length)) / SD(V, z_length)`, `z_spike` = `vol_z > z_threshold`; `spike` = the one the Spike Method names, or both; `fa_ratio` = FA / `average` |
| FL55 | Foreign Strength | value, zero | `Σ(bv - sv)` in Rupiah of investor type Foreign, every broker, the chosen boards, over the last `window` candles (default 50) |
| FL56 | Broker Strength | value, zero | the same of one broker group (institutional or retail: today's classification or the user's own list) and the chosen investor types; an empty list has no value |
| FL57 | Group Activity Bubbles | net, shown | `net = Σ(bl - sl)` of the group on candle `t` (an investor type, a broker group or a chosen list, whose entries may carry their type), lots; `shown` = 1 when `net` is not 0 and: Relative, `|net|` is at least the value at rank `floor((100 - X) N / 100)` (from 0, smallest first) of the `|net|` of the `N` candles with a value before `t`; Minimum lots, `|net| >= min_lots`; No threshold, always. Null until `N` earlier values are there (Relative) |

## 4. The Trade Flow indicators FL58-FL62 (EXEC-TRADE-FLOW-IND, lab since 2026-12-24)

They read another dataset than the broker rows: the stock's **trade flow** (`trade_flow`, from
`public."IDX_Stock_Flow_Daily"`). Per session it holds the Rupiah `B`, `S`, the lots `BL`, `SL` and the number of trades
`BF`, `SF` of the aggressive buys and the aggressive sells: a trade is an aggressive buy when the buy order came after
the sell order it met (the buyer took the offer), an aggressive sell the other way round. Regular board, the whole day
(the opening and closing auctions included), from 2023-09-01. From 2023-09-01 to 2024-02-06 the source holds only part of
the day, or no row, for 31 to 38 of the published stocks a month (2,151 stock-dates; every date from 2024-02-07 is whole):
a value whose window reaches into those months reads what the source has (ERRORS M1417; what to do with them is the user's
question UD804). There is no broker, market board or investor type choice.
The formulas are in `apps/edge-bff/terminal/src/calc/flow.ts` (released 2026-12-27, EXEC-LIVE-PARITY stage 3); the study they come from is
`verification/stockbit_intraday_flow/README.md` ("Indicator candidates") and `indicator_study/`.

Shared rules:
- A candle of a week or a month sums the sessions inside it. A candle without a trade flow row has no value, and a value
  whose window would start before the stock's first candle with trade flow has no value either.
- Inside a window a candle without trade flow adds nothing; in Unexplained Move (FL61), which pairs each candle's price change with its
  trade flow, it counts as `x = 0` beside its real price change `y`, so the window keeps its candles. A ratio whose divisor is 0 has no value. A missing count
  (`BF` or `SF` null) leaves every window that reads it without a value.
- Every value at candle `t` reads candle `t` and earlier ones only (the Backtest's look-ahead gate computes each of them
  on data cut at `t`).
- Each has the Reference line of every Flow indicator on its main line (section 2): off, an average, a percentile or
  standard deviations of its own history.
- The Terminal, the Backtest and the Screener compute the same formula. The Screener holds the newest 60 sessions, so it
  opens Unexplained Move at a baseline of 55 instead of 60 (5 + 55 = 60, `screener/src/core/flowmetrics.ts`
  `catalogParams`); at the same settings the three give the same value (ERRORS M1404). A stock that did not trade on one of
  the 60 sessions has fewer candles than 60 and no value there; the cell says so (user question UD808).

| Id | Name | Outputs | Formula |
|---|---|---|---|
| FL58 | Trade Flow · Net Ratio | value, slow | `100 Σ(B-S) / Σ(B+S)` over the last `Sessions` candles (default 5), in %; `slow` the same over `Slow line over (sessions)` (default 20) |
| FL59 | Trade Flow · Up-Day Net | value (Up days), down (Down days) | the net ratio over the last `Sessions` candles (default 20) counting only the candles that closed above the close before them (`value`), and only those that closed below it (`down`); a candle whose close equals the close before it, or without a close before it, is in neither; no value while the window holds no such candle with a trade |
| FL60 | Trade Flow · Price Gap | value | per candle `g = (B/BL) / (S/SL) - 1` (the average price the aggressive buyers paid over the average price the aggressive sellers got; a candle needs Rupiah and lots on both sides; the lots are as traded, and before a weekly or monthly candle sums them they are put on one share basis at each split or bonus share inside the history, `shared/price-basis.ts` `tradedSteps`, so a candle that holds one does not mix two, ERRORS M1401); the value is `100 Σ g (B+S) / Σ (B+S)` over the last `Sessions` candles (default 20), in % |
| FL61 | Trade Flow · Unexplained Move | value, zone | per candle `x = (B-S)/(B+S)` (0 without a trade) and `y = 100 (close/close before - 1)` limited to ±35 (0 where a close is missing). The line `y = a + b x` is fitted by least squares on the `F` candles before the candle (`F` = `Baseline sessions`, default 60), and the candle's residual is `y - (a + b x)` (none while `x` did not vary). The value is the sum of the last `W` residuals (`W` = `Sum over (sessions)`, default 5) over `(the sample standard deviation of y over the last F candles) x sqrt(W)`: in standard deviations. `zone` (the Terminal's colours only) is 1 at or above `+Highlight beyond`, 2 at or below its negative, else 0 |
| FL62 | Trade Flow · Ticket Size Ratio | value | `(ΣB / ΣBF) / (ΣS / ΣSF)` over the last `Sessions` candles (default 20): the Rupiah per aggressive buy trade over the Rupiah per aggressive sell trade, in x |

Checked against the study's own code on 8 real stocks (outside Git, `tests/calc/trade_flow_parity.test.ts` with
`TRADE_FLOW_PARITY_DIR`): every value equal to a relative 1e-9 (FL61 1e-6) on more than 300 sessions each.
