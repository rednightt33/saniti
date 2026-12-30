# Audit 1, accuracy: the full evidence (2026-12-30)
Scripts in this folder: mine.py (figures from raw 5-minute rows), tech.py (EDGE technicals, RSI, Stochastic, EMA from their words), tv.py (TradingView), trapq.py (2-day trap), rule.py and misc.py
(colour against the sentence, OI change, liquidations), sim.ts (a day replayed live; look-ahead), seen.ts (Y/N edges, sentences). dump.ts writes what the page's engine gives (d/*_eng.json).
Data: published files of 2026-12-30 (through 29 Dec 23:55 UTC), d/ and m/.

## Matched
- TradingView candles: 619 figures (open, high, low, close, some volume) of PEPE 1h, XMR 15m (Kraken), RAY 5m, DATA 4h (Bybit), BTC 4h, LIT 1h (Bybit), HYPE 1D: 0 off.
- RSI, Stochastic, EMA distance against TradingView's own calculation: PEPE, DATA, BTC, LIT, worst difference 3e-9; HYPE 1D 0.03 RSI points (longer history with KuCoin's).
- Futures and spot figures recomputed from raw 5-minute rows, rolled up to 15m, 1h, 4h, HYPE PEPE XMR CVX DATA, without the 2-day trap: 1,333,746 comparisons (each figure under
  four line settings, so about 333,000 distinct figures), 1,262 off. Explained: 5 minutes nobody traded in (CVX 26 Dec 02:05, checked: TradingView's hour volume equals the other eleven, so the page is right;
  DATA one candle, not checked), my shorter warm-up at 4h, and what looks like rounding of tiny PEPE figures (worst 0.05 %).
  989,012 colours, 326 off: finding "sentence" below (my rule was the sentence) and ties at 100 %.
- 13-odd thousand to 19,656 candles each of the EDGE technicals, 8 coins, 5 timeframes: 0 off (Extract 3 of 17,626 and Stochastic's first two candles, both at the start of the file).
  Structure V2: 331 of 334 resistances are the high of an earlier local top.
- A whole day by live 5-minute rows against the published file: 97,056 figures, 0 figures and 0 colours off (HYPE PEPE XMR CVX DATA).
- Y "up to N ago": 20,000 random cases and 180 real cells, 0 wrong.
- Units: PEPE open interest 1.91598e13 coins = 19,159.8M contracts of 1,000 (TradingView 19,158.5M); futures volume of the hour $2.540M both; DATA's contract DATAIPUSDT trades at DATA's price (median -0.11 %).

## 2-day trap, exact (5-minute rows) against page, Long %
```
HYPE 5m days 3 n 866 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 71.9 page 71.9
HYPE 5m days 2 n 865 median pp 0.04 p90 2.8 max 15.5 >5pp: 3% other side of 50: 5 | last: mine 66.8 page 66.8
HYPE 15m days 3 n 496 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 71.9 page 71.9
HYPE 15m days 2 n 496 median pp 1.23 p90 6.1 max 15.4 >5pp: 12% other side of 50: 12 | last: mine 66.8 page 66.7
HYPE 1h days 3 n 424 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 71.9 page 71.9
HYPE 1h days 2 n 377 median pp 2.56 p90 7.9 max 20.5 >5pp: 23% other side of 50: 18 | last: mine 66.8 page 51.6
PEPE 5m days 3 n 866 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 43.1 page 43.1
PEPE 5m days 2 n 865 median pp 0.0 p90 0.3 max 1.6 >5pp: 0% other side of 50: 3 | last: mine 18.1 page 18.1
PEPE 15m days 3 n 496 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 43.1 page 43.1
PEPE 15m days 2 n 496 median pp 1.53 p90 6.5 max 13.3 >5pp: 18% other side of 50: 8 | last: mine 18.1 page 13.6
PEPE 1h days 3 n 424 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 43.1 page 43.1
PEPE 1h days 2 n 377 median pp 2.18 p90 6.8 max 17.8 >5pp: 19% other side of 50: 9 | last: mine 18.1 page 23.9
XMR 5m days 3 n 553 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 38.1 page 38.1
XMR 5m days 2 n 553 median pp 3.38 p90 8.3 max 11.7 >5pp: 39% other side of 50: 48 | last: mine 21.9 page 21.9
XMR 15m days 3 n 400 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 38.1 page 38.1
XMR 15m days 2 n 400 median pp 1.35 p90 8.2 max 15.9 >5pp: 16% other side of 50: 7 | last: mine 21.9 page 22.0
XMR 1h days 3 n 400 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 38.1 page 38.1
XMR 1h days 2 n 353 median pp 3.06 p90 7.9 max 18.1 >5pp: 25% other side of 50: 21 | last: mine 21.9 page 22.1
CVX 5m days 3 n 462 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 84.3 page 84.3
CVX 5m days 2 n 462 median pp 0.05 p90 3.3 max 7.4 >5pp: 5% other side of 50: 0 | last: mine 72.3 page 72.3
CVX 15m days 3 n 388 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 84.3 page 84.3
CVX 15m days 2 n 388 median pp 1.22 p90 5.1 max 31.5 >5pp: 11% other side of 50: 10 | last: mine 72.3 page 72.3
CVX 1h days 3 n 400 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 84.3 page 84.3
CVX 1h days 2 n 353 median pp 1.64 p90 9.3 max 31.7 >5pp: 23% other side of 50: 12 | last: mine 72.3 page 71.1
DATA 5m days 3 n 817 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 31.6 page 31.6
DATA 5m days 2 n 816 median pp 0.06 p90 1.1 max 7.0 >5pp: 1% other side of 50: 0 | last: mine 4.5 page 4.5
DATA 15m days 3 n 495 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 31.6 page 31.6
DATA 15m days 2 n 495 median pp 1.83 p90 21.9 max 30.9 >5pp: 27% other side of 50: 32 | last: mine 4.5 page 5.1
DATA 1h days 3 n 424 median pp 0.0 p90 0.0 max 0.0 >5pp: 0% other side of 50: 0 | last: mine 31.6 page 31.6
DATA 1h days 2 n 377 median pp 2.73 p90 12.9 max 28.1 >5pp: 29% other side of 50: 17 | last: mine 4.5 page 5.3
```

## A day replayed live
```
CVX A a whole day by live rows vs the published file: compared 18240 figures off 0 colours off 0

CVX B Selling absorbed 5m            "–" at 0 of 288 looks; candles 254: coloured while running 3, coloured at the close 3, colour gone by the close 0
CVX B Shorts liquidated 15m          "–" at 0 of 288 looks; candles 95: coloured while running 0, coloured at the close 0, colour gone by the close 0
CVX B Longs liquidated 15m           "–" at 0 of 288 looks; candles 95: coloured while running 1, coloured at the close 1, colour gone by the close 0
CVX B Long/Short Trap 15m            "–" at 0 of 288 looks; candles 95: coloured while running 14, coloured at the close 13, colour gone by the close 1
CVX B Short Accounts 1h              "–" at 23 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
CVX B Funding Rate 1h                "–" at 0 of 288 looks; candles 24: coloured while running 5, coloured at the close 3, colour gone by the close 2
CVX B OI change 1h                   "–" at 0 of 288 looks; candles 24: coloured while running 9, coloured at the close 8, colour gone by the close 1
CVX B Resistance distance 1h         "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
CVX B EDGE Volatile 1h               "–" at 0 of 288 looks; candles 24: coloured while running 1, coloured at the close 0, colour gone by the close 1
CVX B EDGE Price Action 1h           "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
CVX B EDGE Extract 1h                "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
CVX B EDGE Stochastic 1h             "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
CVX B Stochastic 1h                  "–" at 0 of 288 looks; candles 24: coloured while running 5, coloured at the close 4, colour gone by the close 1
CVX B RSI 1h                         "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
CVX B Price vs EMA 20 15m            "–" at 0 of 288 looks; candles 95: coloured while running 3, coloured at the close 3, colour gone by the close 0
CVX B Price vs EMA 20 1h             "–" at 0 of 288 looks; candles 24: coloured while running 1, coloured at the close 1, colour gone by the close 0
CVX B Price vs EMA 20 4h             "–" at 0 of 288 looks; candles 6: coloured while running 0, coloured at the close 0, colour gone by the close 0
CVX B Short Accounts 5m              "–" at 227 of 288 looks; candles 254: coloured while running 33, coloured at the close 149, colour gone by the close 1
CVX B Short Accounts 15m             "–" at 88 of 288 looks; candles 95: coloured while running 58, coloured at the close 58, colour gone by the close 2
CVX B Long Accounts 5m               "–" at 227 of 288 looks; candles 254: coloured while running 33, coloured at the close 149, colour gone by the close 1
CVX B Long/Short Z-Score 5m          "–" at 288 of 288 looks; candles 254: coloured while running 0, coloured at the close 0, colour gone by the close 0
CVX B Positions opened 5m            "–" at 0 of 288 looks; candles 254: coloured while running 13, coloured at the close 13, colour gone by the close 0
CVX B Top traders long 1h            "–" at 288 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
CVX B Selling absorbed 1h            "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
CVX B Longs liquidated 1h            "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
CVX C only-if-also dv_short_interest 1h beside a 5m column: 254 candles; true as it stood: 0 ; true when looked back on: 0 ; appeared later: 0 ; vanished later: 0
CVX C only-if-also ema 1h beside a 5m column: 254 candles; true as it stood: 46 ; true when looked back on: 43 ; appeared later: 5 ; vanished later: 8
DATA A a whole day by live rows vs the published file: compared 19728 figures off 0 colours off 0

DATA B Selling absorbed 5m            "–" at 0 of 288 looks; candles 284: coloured while running 5, coloured at the close 5, colour gone by the close 0
DATA B Shorts liquidated 15m          "–" at 0 of 288 looks; candles 96: coloured while running 3, coloured at the close 3, colour gone by the close 0
DATA B Longs liquidated 15m           "–" at 0 of 288 looks; candles 96: coloured while running 4, coloured at the close 4, colour gone by the close 0
DATA B Long/Short Trap 15m            "–" at 0 of 288 looks; candles 96: coloured while running 54, coloured at the close 47, colour gone by the close 7
DATA B Short Accounts 1h              "–" at 24 of 288 looks; candles 24: coloured while running 17, coloured at the close 14, colour gone by the close 3
DATA B Funding Rate 1h                "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
DATA B OI change 1h                   "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
DATA B Resistance distance 1h         "–" at 0 of 288 looks; candles 24: coloured while running 3, coloured at the close 2, colour gone by the close 1
DATA B EDGE Volatile 1h               "–" at 0 of 288 looks; candles 24: coloured while running 3, coloured at the close 2, colour gone by the close 1
DATA B EDGE Price Action 1h           "–" at 0 of 288 looks; candles 24: coloured while running 1, coloured at the close 1, colour gone by the close 0
DATA B EDGE Extract 1h                "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
DATA B EDGE Stochastic 1h             "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
DATA B Stochastic 1h                  "–" at 0 of 288 looks; candles 24: coloured while running 11, coloured at the close 8, colour gone by the close 3
DATA B RSI 1h                         "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
DATA B Price vs EMA 20 15m            "–" at 0 of 288 looks; candles 96: coloured while running 5, coloured at the close 3, colour gone by the close 2
DATA B Price vs EMA 20 1h             "–" at 0 of 288 looks; candles 24: coloured while running 3, coloured at the close 2, colour gone by the close 1
DATA B Price vs EMA 20 4h             "–" at 0 of 288 looks; candles 6: coloured while running 0, coloured at the close 0, colour gone by the close 0
DATA B Short Accounts 5m              "–" at 280 of 288 looks; candles 284: coloured while running 2, coloured at the close 110, colour gone by the close 1
DATA B Short Accounts 15m             "–" at 96 of 288 looks; candles 96: coloured while running 27, coloured at the close 22, colour gone by the close 7
DATA B Long Accounts 5m               "–" at 280 of 288 looks; candles 284: coloured while running 2, coloured at the close 110, colour gone by the close 1
DATA B Long/Short Z-Score 5m          "–" at 288 of 288 looks; candles 284: coloured while running 0, coloured at the close 0, colour gone by the close 0
DATA B Positions opened 5m            "–" at 0 of 288 looks; candles 284: coloured while running 15, coloured at the close 15, colour gone by the close 0
DATA B Top traders long 1h            "–" at 288 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
DATA B Selling absorbed 1h            "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
DATA B Longs liquidated 1h            "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
DATA C only-if-also dv_short_interest 1h beside a 5m column: 284 candles; true as it stood: 71 ; true when looked back on: 80 ; appeared later: 9 ; vanished later: 0
DATA C only-if-also ema 1h beside a 5m column: 284 candles; true as it stood: 52 ; true when looked back on: 54 ; appeared later: 6 ; vanished later: 4
HYPE A a whole day by live rows vs the published file: compared 19920 figures off 0 colours off 0

HYPE B Selling absorbed 5m            "–" at 0 of 288 looks; candles 288: coloured while running 7, coloured at the close 7, colour gone by the close 0
HYPE B Shorts liquidated 15m          "–" at 0 of 288 looks; candles 96: coloured while running 3, coloured at the close 3, colour gone by the close 0
HYPE B Longs liquidated 15m           "–" at 0 of 288 looks; candles 96: coloured while running 4, coloured at the close 4, colour gone by the close 0
HYPE B Long/Short Trap 15m            "–" at 0 of 288 looks; candles 96: coloured while running 25, coloured at the close 15, colour gone by the close 10
HYPE B Short Accounts 1h              "–" at 24 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
HYPE B Funding Rate 1h                "–" at 0 of 288 looks; candles 24: coloured while running 6, coloured at the close 6, colour gone by the close 0
HYPE B OI change 1h                   "–" at 0 of 288 looks; candles 24: coloured while running 9, coloured at the close 8, colour gone by the close 1
HYPE B Resistance distance 1h         "–" at 0 of 288 looks; candles 24: coloured while running 12, coloured at the close 10, colour gone by the close 2
HYPE B EDGE Volatile 1h               "–" at 0 of 288 looks; candles 24: coloured while running 9, coloured at the close 7, colour gone by the close 2
HYPE B EDGE Price Action 1h           "–" at 0 of 288 looks; candles 24: coloured while running 2, coloured at the close 2, colour gone by the close 0
HYPE B EDGE Extract 1h                "–" at 0 of 288 looks; candles 24: coloured while running 2, coloured at the close 2, colour gone by the close 0
HYPE B EDGE Stochastic 1h             "–" at 0 of 288 looks; candles 24: coloured while running 5, coloured at the close 4, colour gone by the close 1
HYPE B Stochastic 1h                  "–" at 0 of 288 looks; candles 24: coloured while running 10, coloured at the close 8, colour gone by the close 2
HYPE B RSI 1h                         "–" at 0 of 288 looks; candles 24: coloured while running 7, coloured at the close 5, colour gone by the close 2
HYPE B Price vs EMA 20 15m            "–" at 0 of 288 looks; candles 96: coloured while running 17, coloured at the close 14, colour gone by the close 3
HYPE B Price vs EMA 20 1h             "–" at 0 of 288 looks; candles 24: coloured while running 8, coloured at the close 6, colour gone by the close 2
HYPE B Price vs EMA 20 4h             "–" at 0 of 288 looks; candles 6: coloured while running 2, coloured at the close 2, colour gone by the close 0
HYPE B Short Accounts 5m              "–" at 288 of 288 looks; candles 288: coloured while running 0, coloured at the close 66, colour gone by the close 0
HYPE B Short Accounts 15m             "–" at 96 of 288 looks; candles 96: coloured while running 26, coloured at the close 25, colour gone by the close 4
HYPE B Long Accounts 5m               "–" at 288 of 288 looks; candles 288: coloured while running 0, coloured at the close 66, colour gone by the close 0
HYPE B Long/Short Z-Score 5m          "–" at 288 of 288 looks; candles 288: coloured while running 0, coloured at the close 0, colour gone by the close 0
HYPE B Positions opened 5m            "–" at 0 of 288 looks; candles 288: coloured while running 33, coloured at the close 33, colour gone by the close 0
HYPE B Top traders long 1h            "–" at 288 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
HYPE B Selling absorbed 1h            "–" at 0 of 288 looks; candles 24: coloured while running 2, coloured at the close 1, colour gone by the close 1
HYPE B Longs liquidated 1h            "–" at 0 of 288 looks; candles 24: coloured while running 1, coloured at the close 1, colour gone by the close 0
HYPE C only-if-also dv_short_interest 1h beside a 5m column: 288 candles; true as it stood: 19 ; true when looked back on: 33 ; appeared later: 15 ; vanished later: 1
HYPE C only-if-also ema 1h beside a 5m column: 288 candles; true as it stood: 7 ; true when looked back on: 7 ; appeared later: 0 ; vanished later: 0
PEPE A a whole day by live rows vs the published file: compared 19920 figures off 0 colours off 0

PEPE B Selling absorbed 5m            "–" at 0 of 288 looks; candles 288: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE B Shorts liquidated 15m          "–" at 0 of 288 looks; candles 96: coloured while running 2, coloured at the close 2, colour gone by the close 0
PEPE B Longs liquidated 15m           "–" at 0 of 288 looks; candles 96: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE B Long/Short Trap 15m            "–" at 0 of 288 looks; candles 96: coloured while running 36, coloured at the close 30, colour gone by the close 6
PEPE B Short Accounts 1h              "–" at 24 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE B Funding Rate 1h                "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE B OI change 1h                   "–" at 0 of 288 looks; candles 24: coloured while running 3, coloured at the close 3, colour gone by the close 0
PEPE B Resistance distance 1h         "–" at 0 of 288 looks; candles 24: coloured while running 1, coloured at the close 1, colour gone by the close 0
PEPE B EDGE Volatile 1h               "–" at 0 of 288 looks; candles 24: coloured while running 1, coloured at the close 0, colour gone by the close 1
PEPE B EDGE Price Action 1h           "–" at 0 of 288 looks; candles 24: coloured while running 1, coloured at the close 1, colour gone by the close 0
PEPE B EDGE Extract 1h                "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE B EDGE Stochastic 1h             "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE B Stochastic 1h                  "–" at 0 of 288 looks; candles 24: coloured while running 8, coloured at the close 5, colour gone by the close 3
PEPE B RSI 1h                         "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE B Price vs EMA 20 15m            "–" at 0 of 288 looks; candles 96: coloured while running 8, coloured at the close 3, colour gone by the close 5
PEPE B Price vs EMA 20 1h             "–" at 0 of 288 looks; candles 24: coloured while running 1, coloured at the close 0, colour gone by the close 1
PEPE B Price vs EMA 20 4h             "–" at 0 of 288 looks; candles 6: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE B Short Accounts 5m              "–" at 288 of 288 looks; candles 288: coloured while running 0, coloured at the close 62, colour gone by the close 0
PEPE B Short Accounts 15m             "–" at 96 of 288 looks; candles 96: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE B Long Accounts 5m               "–" at 288 of 288 looks; candles 288: coloured while running 0, coloured at the close 62, colour gone by the close 0
PEPE B Long/Short Z-Score 5m          "–" at 288 of 288 looks; candles 288: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE B Positions opened 5m            "–" at 0 of 288 looks; candles 288: coloured while running 8, coloured at the close 8, colour gone by the close 0
PEPE B Top traders long 1h            "–" at 288 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE B Selling absorbed 1h            "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE B Longs liquidated 1h            "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
PEPE C only-if-also dv_short_interest 1h beside a 5m column: 288 candles; true as it stood: 0 ; true when looked back on: 0 ; appeared later: 0 ; vanished later: 0
PEPE C only-if-also ema 1h beside a 5m column: 288 candles; true as it stood: 53 ; true when looked back on: 57 ; appeared later: 8 ; vanished later: 4
XMR A a whole day by live rows vs the published file: compared 19248 figures off 0 colours off 0

XMR B Selling absorbed 5m            "–" at 0 of 288 looks; candles 274: coloured while running 4, coloured at the close 4, colour gone by the close 0
XMR B Shorts liquidated 15m          "–" at 0 of 288 looks; candles 96: coloured while running 3, coloured at the close 3, colour gone by the close 0
XMR B Longs liquidated 15m           "–" at 0 of 288 looks; candles 96: coloured while running 1, coloured at the close 1, colour gone by the close 0
XMR B Long/Short Trap 15m            "–" at 0 of 288 looks; candles 96: coloured while running 18, coloured at the close 16, colour gone by the close 2
XMR B Short Accounts 1h              "–" at 24 of 288 looks; candles 24: coloured while running 11, coloured at the close 8, colour gone by the close 3
XMR B Funding Rate 1h                "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B OI change 1h                   "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B Resistance distance 1h         "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B EDGE Volatile 1h               "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B EDGE Price Action 1h           "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B EDGE Extract 1h                "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B EDGE Stochastic 1h             "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B Stochastic 1h                  "–" at 0 of 288 looks; candles 24: coloured while running 3, coloured at the close 2, colour gone by the close 1
XMR B RSI 1h                         "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B Price vs EMA 20 15m            "–" at 0 of 288 looks; candles 96: coloured while running 3, coloured at the close 2, colour gone by the close 1
XMR B Price vs EMA 20 1h             "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B Price vs EMA 20 4h             "–" at 0 of 288 looks; candles 6: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B Short Accounts 5m              "–" at 262 of 288 looks; candles 274: coloured while running 5, coloured at the close 48, colour gone by the close 1
XMR B Short Accounts 15m             "–" at 92 of 288 looks; candles 96: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B Long Accounts 5m               "–" at 262 of 288 looks; candles 274: coloured while running 5, coloured at the close 48, colour gone by the close 1
XMR B Long/Short Z-Score 5m          "–" at 288 of 288 looks; candles 274: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B Positions opened 5m            "–" at 0 of 288 looks; candles 274: coloured while running 12, coloured at the close 12, colour gone by the close 0
XMR B Top traders long 1h            "–" at 288 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR B Selling absorbed 1h            "–" at 0 of 288 looks; candles 24: coloured while running 1, coloured at the close 0, colour gone by the close 1
XMR B Longs liquidated 1h            "–" at 0 of 288 looks; candles 24: coloured while running 0, coloured at the close 0, colour gone by the close 0
XMR C only-if-also dv_short_interest 1h beside a 5m column: 274 candles; true as it stood: 0 ; true when looked back on: 0 ; appeared later: 0 ; vanished later: 0
XMR C only-if-also ema 1h beside a 5m column: 274 candles; true as it stood: 8 ; true when looked back on: 14 ; appeared later: 7 ; vanished later: 1
```
## OI change and liquidations
```
BTC OI change 1h column shows 0.2 ; change of the last hour 0.11 ; opposite sign in 39% of 412 | liq 15m short: non-zero 363 of 496, coloured 5, smallest coloured $1,087,025; liq 15m long: non-zero 332 of 496, coloured 7, smallest coloured $1,344,521; 
HYPE OI change 1h column shows 7.61 ; change of the last hour 0.12 ; opposite sign in 42% of 412 | liq 15m short: non-zero 111 of 496, coloured 6, smallest coloured $8,156; liq 15m long: non-zero 142 of 496, coloured 9, smallest coloured $19,417; 
PEPE OI change 1h column shows -2.72 ; change of the last hour 0.33 ; opposite sign in 41% of 412 | liq 15m short: non-zero 122 of 496, coloured 5, smallest coloured $6,267; liq 15m long: non-zero 157 of 496, coloured 5, smallest coloured $38,658; 
XMR OI change 1h column shows 0.78 ; change of the last hour -0.46 ; opposite sign in 40% of 388 | liq 15m short: non-zero 80 of 400, coloured 2, smallest coloured $6,578; liq 15m long: non-zero 80 of 400, coloured 4, smallest coloured $4,305; 
CVX OI change 1h column shows 2.21 ; change of the last hour -1.0 ; opposite sign in 39% of 388 | liq 15m short: non-zero 2 of 388, coloured 1, smallest coloured $573; liq 15m long: non-zero 13 of 388, coloured 3, smallest coloured $7; 
RAY OI change 1h column shows -2.03 ; change of the last hour 0.14 ; opposite sign in 41% of 412 | liq 15m short: non-zero 26 of 496, coloured 7, smallest coloured $20; liq 15m long: non-zero 36 of 496, coloured 8, smallest coloured $741; 
LIT OI change 1h column shows -5.33 ; change of the last hour -0.05 ; opposite sign in 36% of 412 | liq 15m short: non-zero 74 of 496, coloured 8, smallest coloured $1,294; liq 15m long: non-zero 85 of 496, coloured 11, smallest coloured $2,099; 
DATA OI change 1h column shows 0.52 ; change of the last hour 0.14 ; opposite sign in 38% of 412 | liq 15m short: non-zero 4 of 495, coloured 4, smallest coloured $5; liq 15m long: non-zero 15 of 495, coloured 12, smallest coloured $5; 
```
## Colour against the sentence, first columns, 200 newest candles (taker rows here use 300 instead of 100: ignore them)
```
BTC
    Funding Rate 1h: said 10 of 125, not coloured 0, coloured but not said 0
    OI change 1h: said 1 of 113, not coloured 0, coloured but not said 0
    Trap Long % 15m (2 days): said 28 of 197, not coloured 0, coloured but not said 0
    Futures Buyers 1h: said 23 of 125, not coloured 4, coloured but not said 0 e.g. 17 ago v=-8.029 line -7.684..7.512
    CVD Futures 1h: said 16 of 325, not coloured 0, coloured but not said 0
    HAKA/HAKI futures 1h: said 2 of 25, not coloured 1, coloured but not said 3 e.g. 1 ago v=2.809 line -2.156..2.205
    HAKA/HAKI futures 5m: said 53 of 467, not coloured 24, coloured but not said 20 e.g. 3 ago v=-2.536 line -2.094..1.936
HYPE
    Funding Rate 1h: said 6 of 125, not coloured 0, coloured but not said 0
    OI change 1h: said 10 of 113, not coloured 0, coloured but not said 0
    Trap Long % 15m (2 days): said 28 of 197, not coloured 0, coloured but not said 0
    Futures Buyers 1h: said 16 of 125, not coloured 3, coloured but not said 0 e.g. 0 ago v=-9.642 line -9.102..7.555
    CVD Futures 1h: said 23 of 325, not coloured 0, coloured but not said 0
    HAKA/HAKI futures 1h: said 0 of 25, not coloured 0, coloured but not said 1 e.g. 16 ago v=-1.871 line -2.281..1.832
    HAKA/HAKI futures 5m: said 49 of 467, not coloured 30, coloured but not said 21 e.g. 1 ago v=-2.529 line -2.173..1.837
PEPE
    Funding Rate 1h: said 32 of 125, not coloured 0, coloured but not said 0
    OI change 1h: said 16 of 113, not coloured 0, coloured but not said 0
    Trap Long % 15m (2 days): said 41 of 197, not coloured 0, coloured but not said 0
    Futures Buyers 1h: said 22 of 125, not coloured 6, coloured but not said 0 e.g. 1 ago v=8.854 line -10.25..8.473
    CVD Futures 1h: said 22 of 325, not coloured 0, coloured but not said 0
    HAKA/HAKI futures 1h: said 2 of 25, not coloured 1, coloured but not said 2 e.g. 14 ago v=2.221 line -2.433..1.992
    HAKA/HAKI futures 5m: said 45 of 467, not coloured 20, coloured but not said 28 e.g. 3 ago v=-2.184 line -1.997..2.082
XMR
    Funding Rate 1h: said 6 of 101, not coloured 1, coloured but not said 0 e.g. 25 ago v=1.578 line 5.138..10.95
    OI change 1h: said 0 of 89, not coloured 0, coloured but not said 0
    Trap Long % 15m (2 days): said 23 of 101, not coloured 0, coloured but not said 0
    Futures Buyers 1h: said 14 of 101, not coloured 2, coloured but not said 0 e.g. 45 ago v=9.476 line -8.369..8.851
    CVD Futures 1h: said 18 of 301, not coloured 0, coloured but not said 0
    HAKA/HAKI futures 1h: said 0 of 1, not coloured 0, coloured but not said 0
    HAKA/HAKI futures 5m: said 18 of 154, not coloured 0, coloured but not said 0
CVX
    Funding Rate 1h: said 3 of 101, not coloured 1, coloured but not said 0 e.g. 13 ago v=2.797 line 10.95..10.95
    OI change 1h: said 21 of 89, not coloured 0, coloured but not said 0
    Trap Long % 15m (2 days): said 4 of 89, not coloured 0, coloured but not said 0
    Futures Buyers 1h: said 10 of 101, not coloured 0, coloured but not said 1 e.g. 98 ago v=17.62 line -16.79..17.95
    CVD Futures 1h: said 21 of 301, not coloured 0, coloured but not said 0
    HAKA/HAKI futures 1h: said 0 of 1, not coloured 0, coloured but not said 0
    HAKA/HAKI futures 5m: said 3 of 63, not coloured 0, coloured but not said 0
RAY
    Funding Rate 1h: said 2 of 125, not coloured 2, coloured but not said 0 e.g. 123 ago v=9.489 line 10.95..10.95
    OI change 1h: said 15 of 113, not coloured 0, coloured but not said 0
    Trap Long % 15m (2 days): said 32 of 197, not coloured 0, coloured but not said 0
    Futures Buyers 1h: said 11 of 125, not coloured 1, coloured but not said 3 e.g. 50 ago v=-12.88 line -12.68..11.56
    CVD Futures 1h: said 17 of 325, not coloured 0, coloured but not said 0
    HAKA/HAKI futures 1h: said 2 of 25, not coloured 2, coloured but not said 0 e.g. 1 ago v=2.464 line -2.004..1.896
    HAKA/HAKI futures 5m: said 40 of 450, not coloured 18, coloured but not said 24 e.g. 18 ago v=2.946 line -1.77..2.138
LIT
    Funding Rate 1h: said 3 of 125, not coloured 3, coloured but not said 0 e.g. 5 ago v=4.356 line 10.95..10.95
    OI change 1h: said 5 of 113, not coloured 0, coloured but not said 0
    Trap Long % 15m (2 days): said 52 of 197, not coloured 0, coloured but not said 0
    Futures Buyers 1h: said 22 of 125, not coloured 2, coloured but not said 7 e.g. 10 ago v=13.92 line -11.34..13.41
    CVD Futures 1h: said 18 of 325, not coloured 0, coloured but not said 0
    HAKA/HAKI futures 1h: said 4 of 25, not coloured 0, coloured but not said 0
    HAKA/HAKI futures 5m: said 42 of 465, not coloured 0, coloured but not said 0
DATA
    Funding Rate 1h: said 0 of 125, not coloured 0, coloured but not said 0
    OI change 1h: said 0 of 113, not coloured 0, coloured but not said 0
    Trap Long % 15m (2 days): said 51 of 196, not coloured 0, coloured but not said 0
    Futures Buyers 1h: said 19 of 125, not coloured 8, coloured but not said 1 e.g. 54 ago v=23.12 line -15.51..16.52
    CVD Futures 1h: said 12 of 325, not coloured 0, coloured but not said 0
    HAKA/HAKI futures 1h: said 0 of 25, not coloured 0, coloured but not said 0
    HAKA/HAKI futures 5m: said 44 of 418, not coloured 0, coloured but not said 0
```

## Not covered
ETH, GRAM and PUMP (same code, files not opened). BTC, RAY and LIT: technicals and colours only, not the raw contract rows. Live timing of the real page. The live replay has 5-minute steps, so movement inside 5 minutes is not in it.
