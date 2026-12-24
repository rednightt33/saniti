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
