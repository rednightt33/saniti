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
