# Stockbit Trade Flow and Broker Flow, per minute: what can be read (BBCA, 2026-12-24)

The user 2026-12-24: "Coba kamu identifikasi apakah kamu bisa menarik data, mungkin kita mulai BBCA dulu, historically."
Read-only probe, about 230 requests, nothing stored. Addresses read from the public code of the two web widgets
(`tradebook-chart/1.4.1`, `broker-flow/1.5.1`). The token stays in memory (`sb.py`).

| | Trade Flow | Broker Flow |
|---|---|---|
| Address | `GET /order-trade/trade-book/chart` | `GET /order-trade/running-trade/chart/{symbol}` |
| Parameters | `symbol`, `date`, `time_interval=1m` | `from`, `to` (same date: per minute; a range: one point a date), `investor_type` (ALL, DOMESTIC, FOREIGN), `market_board` (REGULAR, NEGOTIATION, CASH), `broker_code` repeated, **at most 7** |
| Points a date | 335 (09:00-16:14) | 335 |
| Fields | price; cumulative buy and sell value, lots, frequency; net; `big_money_*` | price OHLC; per broker the cumulative net value and net lots |
| First date with data, BBCA | 2025-01-02 (472 dates); `big_money_*` 2026-07-01 | 2023-09-01 (792 dates) |

- **Trap:** before 2023-09-01 Broker Flow answers 200 with 335 points that are all 0 (dates back to 2020-01-02), then 500.
  `period` overrides `from`/`to` (it returns the newest date). A loader must reject an all-zero date.
- **Reconciled with Feature 05, Regular board:** Trade Flow buy + sell value equals the broker table's traded value on 4 of 4 dates;
  Broker Flow's last point equals the net value of the 7 largest brokers on 4 of 4 dates, the 3 largest on 40 of 40 sampled
  dates (2023-09-01 to 2026-12-23), and the Foreign net of 2 brokers. Trade Flow filled on 30 of 30 sampled dates.
- **Not verified:** how Stockbit decides that a trade is a buy or a sell and the big-money threshold; other symbols' first
  dates; the request limit over thousands of requests (12 requests at 3 at once took 3.6 s, none refused).

## Trade Flow as one row a stock and date (the user 2026-12-24: "kalau tradeflow daily saja gimana, per saham, 5 tahun kebelakang")

- **Five years do not exist:** no stock tested has a value before 2025-01-02 (2024-12-30 empty for 6 of 6 stocks that traded).
- **From 2026-07-01:** `from`/`to` with `time_interval=1d` gives every date in one request (at most 366 days), **cumulative
  over the range**: a date's value is the difference from the date before. BBCA, 124 dates: buy + sell equals Feature 05's
  Regular value on 124 of 124, and 4 dates equal the single-day read, buy and sell apart.
- **2025-01-02 to 2026-06-30:** a range is refused ("data is only available since 2026-07-01"); only a single date at 1m, whose last
  point is the day's total. AADI, BBRI, GOTO, BREN, CDIA, ABDA, ZATA, BUMI equal the broker table where they traded.
- **Speed:** 3 at once 5.2 requests a second, none refused; 6 at once already gave 429.

## The whole market for one date (the user 2026-12-24: "apakah harus per saham di tariknya? coa cari tahu apakah bisa per date saja")

**Yes:** `GET /order-trade/top-stock` with `start` = `end` = the date, `value_type=VALUE_TYPE_GROSS`, `investor_type=INVESTOR_TYPE_ALL`,
`market_type=MARKET_TYPE_REGULER`, `page` 1, 2, ... (100 rows a page). `top_buy` holds each stock's buy and `top_sell` its sell (value,
lots, average price, frequency, foreign value). `market_day.py` reads one date and compares it with Feature 05.

- **The same figures as Trade Flow:** BBCA, ANTM, BBRI, GOTO, ZATA on 2025-06-04, buy and sell each equal.
- **History: from 2023-09-01** (792 dates), longer than the Trade Flow widget (2025-01-02). Before it 400 "data is only available
  since 2023-09-01". Five years do not exist here either.
- **Every stock against Feature 05 (Regular, buy + sell = traded value):** 2024-06-05 857 of 857, 2025-03-12 866 of 866,
  2026-04-15 894 of 894, 2026-12-23 857 of 857. In September 2023 about 21-26 small stocks a date are missing or partial
  (2023-09-01, 09-04, 09-20), 0.001-0.008 % of the value; from which date it is whole is not known yet.
- **Trap:** 12 pages are not always enough (2026-04-15 needs more): read until both lists are empty.
- **Speed:** 12-15 requests, about 3 s a date at 3 at once; the whole history is about 9,500 requests, about 40 minutes.
- **Not usable per date:** Trade Flow takes one symbol a request; `/order-trade/market-mover` ignores a date (newest day, 100 stocks),
  and its `net_buy`/`net_sell` hold the two sides the other way round.
- `start` to `end` over several dates gives one total for the range (at most 360 days), not a row a date.

## Two definitions of the day's flow: with or without the opening and closing auctions (2026-12-24)

The user's screen (web Trade Flow, BBRI, 2026-12-21) showed buy 258 B and sell 420.3 B against 283.79 B and 471.83 B here. The
cause is the widget's setting: `data_mode=TRADE_BOOK_DATA_MODE_EXCLUDE_PRE` and `..._EXCLUDE_POST` (both, repeated parameter) give
exactly 258.0 / 420.3. The pre-opening holds 13.78 / 20.75 B and the closing 12.01 / 30.78 B of that date. The full day is the
figure that equals Feature 05's traded value.
Which source can leave the auctions out: Trade Flow can, for a range from 2026-07-01 (one request a stock) and for a single date
from 2025-01-02 (one request a stock and date); `top-stock` (the whole market per date) ignores `data_mode`, so it always gives the
full day.

## Without the auctions, the whole market for one date (the user 2026-12-24: "cari cara agar bisa tarik juga per hari, tapi exclude pre dan post, agar nilainya persis spt layar saya")

The user locked the full day per date from 2023-09-01 ("ini kita lock dulu"). For the second version:

- **No single read gives it:** `top-stock` ignored every option tried (`data_mode` under four names, `mode`, session and
  exclude flags, clock times); the trade-book table ignores `data_mode` too.
- **It is computed:** the full day (`top-stock`) minus the raw trades of the pre-opening and the closing from
  `GET /order-trade/running-trade` (`date`, `order_by=RUNNING_TRADE_ORDER_BY_TIME`, `limit` at most 100, `sort` ASC for the
  pre-opening until 09:00:00, DESC for the closing until before 15:50:00, next page = `trade_number` of the last row,
  Regular = `market_board` RG, side = `action`). Other cursors and clock filters are ignored.
- **Proof, 2026-12-21:** BBRI, GOTO, BREN, ANTM, CDIA, ZATA equal the widget's figure to the rupiah, buy and sell; no
  stock of 859 falls below zero (`without_auctions_proof.py`).
- **Cost:** 217 + 283 pages, 118 s and 151 s side by side: about 2.5 minutes a date. **History: from 2025-10-01**
  (2025-09-30 is empty).
- **How a trade gets its side:** the order that came later (the larger order number) is the side; 200 of 200 trades of the
  auctions and 80 of 80 of the regular session (ZATA, AADI, CDIA).
- **Trap, the chart address (`trade-book/chart`):** after heavy use on 2026-12-24 (about 1,000 good reads and a faulty
  script of this session that repeated a refused request for five minutes) it answered **200 "Successfully loaded" with no
  rows**; later 2-3 filled answers a minute. Suspected: a quota; not confirmed. An empty answer is never "no trade": check it against
  `top-stock`. The range of one date needs `date` and `1m`; `from` = `to` with `1d` is refused.

## The flow by investor type, a stock and date (the user 2026-12-24: "Maksudnya untuk trade flow. Apakah bisa dipecah per ticker dan per investor type? Per hari juga.")

- **Not from `top-stock`:** with `investor_type` FOREIGN or DOMESTIC it returns the investor's **total** buying and selling
  (whoever came first), equal to Feature 05, not the flow. BBRI 2026-12-21: FOREIGN "buy" 344.1 B is more than the whole
  flow buy, 283.8 B. Domestic plus foreign equals the flow on 15 of 859 stocks. Never store it as flow. The trade-book table ignores
  `investor_type`.
- **Not derivable from the totals:** foreign totals plus the flow only bound the foreign flow; its net sign is certain for 84 of
  680 stocks on that date.
- **Exact from the raw trades:** `running-trade` with `action_type=RUNNING_TRADE_ACTION_TYPE_BUY` and
  `investor_type=RUNNING_TRADE_INVESTOR_TYPE_FOREIGN_BUY` (and the SELL pair) returns only trades whose later order was
  foreign. Domestic = total flow minus foreign. AADI 2026-12-21: foreign 6.25278 + domestic 11.330405 = flow buy 17.583185 B;
  8.58598 + 19.7488625 = flow sell 28.3348425 B, against every trade of the day (`investor_split.py`).
- **Cost read that way:** more than 2,600 pages a date (foreign later orders, 2026-12-21). History only from 2025-10-01.

### Faster, still exact: read the foreign PASSIVE trades and subtract (the user 2026-12-24: "Coba cari tahu lagi gimana caranya bisa dipecahin")

Foreign flow buy = total foreign buying (Feature 05) minus foreign buying whose seller came later (`action_type` SELL with
`investor_type` FOREIGN_BUY); the sell side mirrors it. No symbol is needed: one date, all stocks, cut into clock windows
(`time_range.start`, `time_range.end`, "HH:MM") that run side by side (`investor_split_day.py`).

- **Measured 2026-12-21, the whole market:** 170,679 trades, 1,954 requests (116 refused with 429 and repeated), 457 s with 3 at once.
  The raw-trade address takes about 4-5 requests a second; other addresses are not slowed by it (the full-day pull ran beside it
  without a 429).
- **Proof:** CDIA, GOTO, ANTM read directly equal the subtraction, buy and sell (6 of 6), AADI too; 0 impossible results
  in 1,114 codes (`investor_split_day_check.py`).
- **Tried and not used:** a larger page (always 100 rows). `running-trade/group` gives a ready total for one stock and is exact by side
  (AADI flow buy 17.583185), but its investor filter keeps whole order groups holding both kinds (9.54 B against the true
  6.25 B), at least one symbol is required and 200 are refused. The smallest part per stock saves 26 % of the trades at best. Only trades from
  Rp 10 million: 76 s, but the net of the foreign flow changes sign on 41 of 680 stocks; from Rp 50 million 18 s and 50 of 680.

## The full-day pull against Feature 05 (`reconcile_full_day.py`, 2026-12-24)

792 dates, 855,468 stock-dates (Regular board, 2023-09-01 to 2026-12-23), buy + sell of the flow against the broker table:

- **Value:** equal on every stock-date after 2024-02-06 except one (AMRTDRCZ5A, 2025-11-14, Rp 200,000). From 2023-09-01 to
  2024-02-06, 411 are missing and 2,567 differ; the worst date's gap is 0.018 % of its value (2023-11-14).
- **Lots:** 2024-06-05, 2025-06-10 and others: 1 to 39 four-letter stocks a date have the same value and frequency but other lots.
  The table's lots are mostly whole multiples of Stockbit's (RAJA 5, CUAN 10, DSSA 25, CYBR 2, PBSA 2; SGER 3.57), the pattern of
  a split or bonus share: the broker table holds adjusted lots, `top-stock` the lots as traded. Suspected, not yet matched with the
  corporate actions. A flow table must state its lot basis; value is not affected.
- **Frequency:** in the samples read (2024-06-05, 2026-02-10) it differs because the broker table has none (NULL) for warrants
  and other codes over four letters.

## The foreign flow of every date (`pull_investor_flow.py`, started 2026-12-24)

One file a date with, for every code, the foreign flow buy and sell and the foreign passive buy and sell (value, lots, trades);
domestic = the full-day flow minus foreign. A date is stored only when no row has a wrong side or investor, the foreign totals
equal the full-day file's, every result lies between 0 and the stock's flow, and three stocks read directly equal the
subtraction. It resumes, waits for a new token after a 401, and lets a running Stockbit round go first.
A stock whose trades all have one aggressor side has no row for the other side in `top-stock`, so the full-day file's `foreign_value` is blank there
although foreigners may have traded (BRNA and TBMS, 2026-12-23; 0 to 2 stocks a date on four dates): a blank is "not given", never 0.
The raw trades of 2026-05-06 all carry value 0: a trade's value is then price x lots x 100, the same figure on every other date
read (ERRORS M1523).
The time windows of the date being read are kept in `OUT_DIR_windows/` until it is written, so a stopped date goes on where it was
(ERRORS M1524).
The source can answer with an empty list for trades that exist (since 2026-12-27): an empty answer counts only when questions that must
have trades are answered around it, else the pull waits. A date whose three direct reads cannot be made is not written, its windows
stay, and a later round checks it from them (ERRORS M1525).
**Finished 2026-12-27 at 258 dates, 2025-11-27 to 2026-12-23** (the user: "Cukup 258 tanggal", UD820): `running-trade` then answered about
4 questions a minute, and a date needs about 3,200. 2025-10-01 to 2025-11-26 (41 dates) has no foreign split: "not given", never 0.
All 258 checked (`check_investor_flow.py`, 330,286 stock-dates): the value differs from the broker table by Rp 1,014,000 at most, in
Rp 2,937 trillion. The files are kept under `backup/stockbit_investor_flow/` of the bucket `terminal-display` (258, read back equal);
`backup_investor_flow.py restore DIR` brings them back.

**Into the table (prepared 2026-12-27, not applied, UD821):** migration `20261227_110` and `load_investor_flow.py`, one table with the
total; domestic is computed there. Domestic passive buying = the total's sell side minus foreign passive buying (each trade has one buyer).
**What a raw trade also holds** (read 2026-12-27, one trade of 2026-12-23): time, price, the broker code of buyer and seller with the investor type,
and both order numbers. So who took the offer by broker, who absorbed whom, and the size of a whole order cut into many trades can be
computed, but only from the raw trades; the pull kept none of these, and about 3,200 requests a date for the foreign passive trades alone are far above
today's limit. **From the 258 files:** on stock-days of Rp 10 billion or more with a foreign net of 5 % or more of the value, foreign net
and foreign aggressive net point opposite ways on 1,938 of 24,741 (7.8 %).

## The pulled foreign flow, cross-checked (the user 2026-12-25: "lakukan pengecekan untuk data yang sudah diinjak so far")

144 dates (2026-06-02 to 2026-12-23), 182,414 stock-dates: 124,390 of stocks (four letters), 58,024 of warrants and other codes.
Read-only; nothing loaded. `check_investor_flow.py` (16 s) and `check_investor_direct.py` (9 minutes beside the pull).

- **Same total as the indicators:** the foreign files hold exactly the stock-dates of `IDX_Stock_Flow_Daily`; the published
  files equal that table (the Screener's 60 sessions, 51,585 rows; BBCA and TPIA 2026 of the Terminal, 144 dates each): 0 different.
- **Against the broker table (its own investor type, not used by the pull for its flow):** foreign buying and selling (flow plus
  passive) and domestic buying and selling (total minus foreign) equal it to the rupiah on 124,357 of 124,357 stocks' dates it holds
  (foreign buying Rp 630.40 tn, selling 698.88; domestic 1,210.99 and 1,142.51). Trades equal but for RELF 2026-07-10, lots but
  for 168 dates that differ by one ratio on all sides (the split basis above). Warrants: 28,457 compared, 1 differs
  (MAPADRCU6A 2026-07-27, domestic selling). Both exceptions are the broker table's own (ERRORS M1522).
- **Not comparable:** 33 stock-dates the broker table lacks (MKNT 14, BUAT 11, ANDA 7, WSKT 1: UD811) and the warrants after 2026-08-31.
- **No value below 0** in any of the six parts (foreign and domestic, buy, sell and passive; value, lots, trades).
- **Every trade read again without a filter and sorted here:** 27 of 27 stock-dates, 76,204 trades (24 spread over the dates, 3 large:
  TPIA 23,702 trades, MDKA, BDKR): total, foreign and domestic, buy and sell, value, lots and trades all equal. This is the only check of
  who came last for the DOMESTIC side; the broker table cannot show it. The pull's own direct check reads 3 stocks a date.
- **Average price inside the day's range:** 63 of 122,589 stock-dates outside, all with an adjusted price history (dividends), none
  with whole prices.

**The copy (UD819, the user 2026-12-25: "ok boleh"):** `backup_investor_flow.py save DIR` puts the dates the copy lacks into the private
bucket `terminal-display`, `backup/stockbit_investor_flow/` (outside `v1/`, the only part the publisher cleans and terminal-api serves),
and reads all of it back; run it after each round of the pull. On a new machine: `backup_investor_flow.py restore DIR`, then the pull goes
on from there (it also needs the full-day files: `pull_full_day.py`, about 40 minutes). 2026-12-25: 144 files saved, a full restore identical.

## Indicator candidates from the full-day flow (`indicator_study/`, asked 2026-12-24)

The user: "Propose ke saya 5 indikator yang bisa kita build dengan data trade flow yang sudah ada", then "Nama Indikator | Rumus |
Apa artinya | Dari sisi mana indikator ini bisa dipakai. Pikirkan baik2, feel free to research dulu if needed". Read from the
full-day files (792 dates, 2023-09-01 to 2026-12-23, four-letter codes) joined with `Price_Stock_Indonesia_IDX` (Daily). The
foreign split is not used. Nothing is in the database; nothing is built.

How it was tested (`s1` to `s9`, about a minute together; `FLOW_STUDY_DIR` a work folder outside Git, `FLOW_FULL_DIR` the files):
each value on day t uses data up to t only; the later return is bought at the next open and sold at the close 5 or 20 sessions
on, less the same day's average of the group; rank correlation (IC) per date on dates 5 or 20 sessions apart, t = mean / standard
error; stocks with a 20-session average traded value of Rp 5 bn or more (139,232 stock-dates, 574 stocks), then Rp 1-5 bn and
Rp 50 bn or more. About 20 variants were tried, so a t of 2 to 3 may be luck. No costs.

| Candidate | Formula | 5 sessions (>= Rp 5 bn) | 20 sessions | Other tiers |
|---|---|---|---|---|
| Net ratio, N sessions | sum(B - S) / sum(B + S) | same-day rank correlation with the return 0.44; later return IC +0.006, t 0.8 (N 20) | IC +0.030, t 1.6; fifths -1.27 % to +0.62 % | none |
| Net ratio on up days, 20 | the same over the days that closed higher | IC +0.031, t 4.8; positive in 7 of 7 half-years; t 5.1 after the past returns, the plain net ratio and size are removed | IC +0.064, t 4.1; fifths -1.60 % to +1.35 % | Rp 1-5 bn: t 4.3 after controls at 5, reversed raw at 20; Rp 50 bn+: none |
| Net ratio on down days, 20 | the same over the days that closed lower | t 0.5 | t 0.3 | none |
| Price gap, 20 | value-weighted mean of (buy average / sell average - 1) of each day | IC -0.053, t -5.5; negative in 7 of 7 half-years; t -5.4 after tick size, volatility and size are removed | IC -0.070, t -3.5 (t -5.1 after controls) | Rp 1-5 bn t -2.7 (-3.5); Rp 50 bn+ t -3.8 (-2.1) |
| Unexplained move, 5 | sum of (return - a - b x net ratio), a and b from the stock's previous 60 sessions, over the 60-session volatility | IC -0.019, t -2.4; t -4.3 after the past returns and volatility are removed; against its own 120 sessions t -3.5 | none (t -0.4) | Rp 1-5 bn t -2.4; Rp 50 bn+ t -1.2 |
| Ticket size ratio, 20 | (sum B / sum buy trades) / (sum S / sum sell trades) | IC +0.022, t 2.7; by year +0.032, +0.027, +0.020, +0.024 | t 1.8 | none; against its own past none |
| Divergence, 20 | rank of the cumulative net in 20 sessions less the rank of the close | IC +0.033, t 3.7, but the fifths are flat and its extremes fall (z >= 1.5: -0.94 %) | t 1.8 | mixed |
| Net by trade count, value net less count net, 5-less-20 change, positive days of 10, close against the buy or sell average | | t under 2.5, signs change between tiers | | |

Read: the flow explains the day's price and by itself says little about the next weeks. Two readings hold in every half-year:
buyers who lift on rising days (later returns higher) and a wide gap between what the aggressive buyers pay and what the
aggressive sellers get (later returns lower). A price that ran further than its flow gives some back within a week. The gap is
taken per day (buy lots and sell lots of the same day), so a split does not move it.

**Mockup (the user 2026-12-24: "Mockup kelima indikator", "Pakai template seperti di terminal"):** the five proposals drawn as
panes of the real Terminal, BBRI and BBCA, Daily, real rows to 2026-12-23 (`indicator_study/mock_export.py`, then
`mock_terminal.mjs` on a scratch build; its header says how). Pictures only, kept outside Git (market data). Drawn: Net Ratio as
5-session bars with the 20-session line; Up-Day Net with its Down-Day mirror; Price Gap with the stock's own 120-session median;
Unexplained Move grey inside +-1.5 and coloured beyond; Ticket Size Ratio around 1x. The pane titles and the legend are the
Terminal's own row, cloned; the settings, alerts and filters of a built indicator are not there.

**The mockup as HTML (the user 2026-12-24: "mockup in HTML"):** `indicator_study/mock_html.mjs` writes one file a stock
(about 1 MB, no network): the Terminal's own markup, stylesheet and fonts, the chart library, every value the real Terminal's
charts drew, and `mock_html_runtime.js`, which draws them again with the five panes. The charts follow the pointer (one line
through every pane and the Flow Timeline, the legends with that day's values), zoom with the wheel, move with a drag, stretch on
an axis; the Flow Timeline folds; the toolbar's buttons do not work. `mock_html_check.mjs` (offline, 1440x1530, 1440x900,
1152x800, 1920x1080): no error, no request, five equal panes of 88 px or more with each legend row at its pane's top, no
sideways scroll, the top legend and 440 formatted values equal to the Terminal's own, every scale's range within 0.4 % of the
Terminal's, the chart library's logo in the price pane; BBRI and BBCA pass. The files stay outside Git (market data).
