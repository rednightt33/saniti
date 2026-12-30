# Audit 5: useful, misleading, as asked? (Indicators tab, 99bacb777, checked 2026-12-30)

Data: the 11 published short files of 2026-12-30 (through 00:00 UTC), page's own engine (coin.ts, cell.ts, sheet.ts, model.ts FIRST) bundled with esbuild.
Scripts in code/: sim.ts (replay of 28-29 Dec UTC in 5-minute steps, 576 moments x 11 x 17 cells), an.py, an2.py, an3.py (figures), long.ts (HYPE's long files), flow.ts (OI flow, funding words),
place2.ts (sort and rank of BTC's $5.74M), serve-real.mjs + look.cjs, look2.cjs (built page on the real files; 29 Dec played as today; port 8451, stopped).
Pictures: real_1920.png, sort_longs.png, phone.png. In the pictures, dashes of XMR/LIT/RAY/CVX/DATA and CVX "31 Dec 04:00" come from a fault of MY test server (coins with missing price candles), since fixed; not of the page.

## 1. Asked against there
| Wish (owner's words) | What the page does | Verdict |
|---|---|---|
| "Row = ticker / Kolom = indicator", tab terpisah | 11 x 17, timeframe chip per column; column menu "Candles 5m..1D" (tried) | met |
| settings per column and per coin | menu "Change for: All tickers / PEPE only" (tried), settings window "Applies to + One ticker" | met |
| "Saya tidak mau HTML kita dummy": setting dan rumus Terminal | formulas and registry imported (columns.ts, cell.ts), not copied | met; first values differ from the Terminal: Trap 2 days and Long % (Terminal 3 days, USDT), OI Change % with percentile (Terminal Level, average) |
| "Hijau pekat artinya kondisi ekstrim" | full colour = extreme on the running candle; but green or red by kind; the picked cell is filled dark whatever its age (board.css:28), so PEPE Stochastic 56.4 of 3 candles ago is solid red (phone.png) | partly |
| Y/N, "1 sessions ago, 5 sessions ago ... on column level atau on specific cell level" | "Y up to: Now 1 3 5 10", in column and cell menu (tried) | met; the age itself is not in the cell |
| Price Structure V2, "jarak ... ke resistance / support in %", "100 candle terakhir", SD; "Tetap satu kolom" | Show Resistance/Support, 2 SD of 100 candles (menu tried) | met; reading problem F6 |
| Price Action "default is up" | Direction Up / Down / Both, default Up | met |
| Extract bull or bear | BULL/BEAR, coloured when new | met; age of the word not said (median 38 h) |
| "EMA ... across time frame. Stochastic juga, RSI juga" | EMA has 15m, 1h, 4h; Stochastic and RSI start with 1h only; more are added in "Add indicator" (one column per timeframe) | partly (first table) |
| compact, low load, sortable | 17 columns fit in 1920; header sort, "Sort by most extreme" | partly: sort wrong for one family (F1); 24 cells coloured at a usual moment |
| add tickers | Add ticker, "Price only" for coins without contract | met |
| chart beside it as in Pattern Scan | chart and lists under the table, with draggable borders (as mock-up v17) | met as agreed |
| "di fill aja ... fontnya putih"; no hover | done | met |
| "nanti juga untuk saham" | engine has 8 technical columns apart; stage 6 not begun | not yet |
| "Kalau bisa jangan lewat backend lagi" | all figures computed in the browser; still two light live routes in edge-bff and /bundle (EXEC says so) | met as far as possible |

Not asked for: Latest, 24h map, "Only if also", Own colours, Reset table, Show last close, Coloured only, percent rank "Higher than x% of the last 300".
Limits/defaults not in EXEC's limits table: OI change is over 12 candles; Trap 2 days; funding shown per year; Price Action by wick, level A or B; figure cells keep colour 3 candles and that is not in their right-click menu, only under "Show table options".

## 2. Measurements
```
A. closed candles, whole short file (all 11 coins)
col|tf|candles|extreme% (hi/lo)|lit with keep3 %|episodes per coin per day|median ep len (candles)|p90
Selling absorbed|5m|5430|0.7 (0.7/0.0)|2.7|2.02|1|1
Shorts liquidated|15m|1951|2.9 (2.9/0.0)|11.1|2.61|1|1
Longs liquidated|15m|1951|4.5 (4.5/0.0)|14.5|3.44|1|2
Long/Short Trap|15m|1951|16.5 (11.3/5.2)|25.5|3.69|2|10
Short Accounts|1h|1316|20.5 (6.6/13.9)|25.6|0.53|4|25
Funding Rate|1h|1316|6.9 (0.0/6.9)|13.1|0.57|2|5
OI change|1h|1316|7.6 (3.6/4.0)|12.0|0.44|2|10
Resistance distance|1h|3145|7.1 (4.8/2.4)|11.4|0.44|2|8
EDGE Volatile|1h|3186|6.7 (2.9/3.8)|13.3|0.63|2|6
EDGE Price Action|1h|3186|6.6 (6.6/0.0)|22.8|1.43|1|2
EDGE Extract|1h|3186|2.5 (1.6/0.9)|7.7|0.49|1|2
EDGE Stochastic|1h|3186|7.3 (4.6/2.7)|9.2|0.17|7|18
Stochastic|1h|3186|33.1 (14.2/18.8)|53.5|1.78|3|11
RSI|1h|3186|9.4 (5.1/4.3)|16.5|0.66|2|8
Price vs EMA 20|15m|3821|7.5 (3.1/4.3)|15.8|3.24|2|4
Price vs EMA 20|1h|3186|6.2 (2.9/3.3)|12.4|0.57|2|6
Price vs EMA 20|4h|3024|7.9 (2.9/5.0)|16.4|0.20|2|5

B. replay with the page code: 576 moments (every 5 min, 28-29 Dec UTC)
lit of 187: median 24, p10 15, p90 45, min 7 max 52; of them extreme now median 12 (p10 4 p90 33); just before median 12
tickers with a coloured cell of 11: median 10.0 min 4 share of moments all 11: 0.2152777777777778
per ticker lit:  [ 0.  2.  6. 12.]
Selling absorbed 5m lit% 4.0 now% 1.0 tickers lit median 0 max 3
Shorts liquidated 15m lit% 10.1 now% 1.7 tickers lit median 0 max 9
Longs liquidated 15m lit% 9.5 now% 2.1 tickers lit median 0 max 6
Long/Short Trap 15m lit% 22.8 now% 14.3 tickers lit median 3 max 5
Short Accounts 1h lit% 26.2 now% 18.2 tickers lit median 3 max 5
Funding Rate 1h lit% 12.7 now% 6.5 tickers lit median 1 max 4
OI change 1h lit% 19.7 now% 15.3 tickers lit median 2 max 5
Resistance distance 1h lit% 12.5 now% 9.3 tickers lit median 1 max 5
EDGE Volatile 1h lit% 11.0 now% 5.6 tickers lit median 1 max 3
EDGE Price Action 1h lit% 17.2 now% 2.8 tickers lit median 1 max 5
EDGE Extract 1h lit% 1.5 now% 1.1 tickers lit median 0 max 2
EDGE Stochastic 1h lit% 6.4 now% 6.0 tickers lit median 0 max 3
Stochastic 1h lit% 57.4 now% 35.8 tickers lit median 7 max 10
RSI 1h lit% 10.5 now% 6.6 tickers lit median 1 max 4
Price vs EMA 20 15m lit% 12.1 now% 4.7 tickers lit median 1 max 6
Price vs EMA 20 1h lit% 11.1 now% 5.4 tickers lit median 1 max 4
Price vs EMA 20 4h lit% 6.2 now% 4.7 tickers lit median 0 max 2

C. extreme on the running candle at some 5-minute step, and not at the close (2 days; 15m,1h,4h)
Shorts liquidated 15m candles 2112; extreme at some step 60 (2.8%); at close 60 (2.8%); vanished 0 = 0% of the signals; of the 5-min steps lit 'now' 0% on a candle that closed unlit
Longs liquidated 15m candles 2112; extreme at some step 82 (3.9%); at close 82 (3.9%); vanished 0 = 0% of the signals; of the 5-min steps lit 'now' 0% on a candle that closed unlit
Long/Short Trap 15m candles 2112; extreme at some step 415 (19.6%); at close 351 (16.6%); vanished 64 = 15% of the signals; of the 5-min steps lit 'now' 8% on a candle that closed unlit
Short Accounts 1h candles 528; extreme at some step 98 (18.6%); at close 76 (14.4%); vanished 22 = 22% of the signals; of the 5-min steps lit 'now' 11% on a candle that closed unlit
Funding Rate 1h candles 528; extreme at some step 62 (11.7%); at close 47 (8.9%); vanished 15 = 24% of the signals; of the 5-min steps lit 'now' 13% on a candle that closed unlit
OI change 1h candles 528; extreme at some step 88 (16.7%); at close 82 (15.5%); vanished 6 = 7% of the signals; of the 5-min steps lit 'now' 4% on a candle that closed unlit
Resistance distance 1h candles 528; extreme at some step 93 (17.6%); at close 74 (14.0%); vanished 19 = 20% of the signals; of the 5-min steps lit 'now' 8% on a candle that closed unlit
EDGE Volatile 1h candles 528; extreme at some step 99 (18.8%); at close 71 (13.4%); vanished 28 = 28% of the signals; of the 5-min steps lit 'now' 12% on a candle that closed unlit
EDGE Price Action 1h candles 528; extreme at some step 44 (8.3%); at close 43 (8.1%); vanished 1 = 2% of the signals; of the 5-min steps lit 'now' 0% on a candle that closed unlit
EDGE Extract 1h candles 528; extreme at some step 33 (6.2%); at close 21 (4.0%); vanished 12 = 36% of the signals; of the 5-min steps lit 'now' 17% on a candle that closed unlit
EDGE Stochastic 1h candles 528; extreme at some step 66 (12.5%); at close 60 (11.4%); vanished 6 = 9% of the signals; of the 5-min steps lit 'now' 2% on a candle that closed unlit
Stochastic 1h candles 528; extreme at some step 258 (48.9%); at close 205 (38.8%); vanished 53 = 21% of the signals; of the 5-min steps lit 'now' 10% on a candle that closed unlit
RSI 1h candles 528; extreme at some step 100 (18.9%); at close 78 (14.8%); vanished 22 = 22% of the signals; of the 5-min steps lit 'now' 10% on a candle that closed unlit
Price vs EMA 20 15m candles 2112; extreme at some step 203 (9.6%); at close 152 (7.2%); vanished 51 = 25% of the signals; of the 5-min steps lit 'now' 17% on a candle that closed unlit
Price vs EMA 20 1h candles 528; extreme at some step 86 (16.3%); at close 66 (12.5%); vanished 20 = 23% of the signals; of the 5-min steps lit 'now' 10% on a candle that closed unlit
Price vs EMA 20 4h candles 132; extreme at some step 8 (6.1%); at close 7 (5.3%); vanished 1 = 12% of the signals; of the 5-min steps lit 'now' 0% on a candle that closed unlit

D. age of a lit cell in hours (second day)
5m share of lit cells that are older (ago>0): 75% ago dist [0.2519685  0.25984252 0.24409449 0.24409449]
15m share of lit cells that are older (ago>0): 58% ago dist [0.41821346 0.20475638 0.19605568 0.18097448]
1h share of lit cells that are older (ago>0): 40% ago dist [0.60433972 0.1430751  0.13290388 0.1196813 ]
4h share of lit cells that are older (ago>0): 24% ago dist [0.75757576 0.         0.         0.24242424]

E. columns together: phi of lit-side (closed candles aligned, lit now) and share
EDGE Volatile 1h ~ Price vs EMA 20 1h: r 0.94; when A is extreme B is too 93%, reverse 96%
EDGE Volatile 1h ~ Price vs EMA 20 4h: r 0.84; when A is extreme B is too 78%, reverse 92%
Price vs EMA 20 1h ~ Price vs EMA 20 4h: r 0.81; when A is extreme B is too 76%, reverse 87%
EDGE Volatile 1h ~ RSI 1h: r 0.78; when A is extreme B is too 85%, reverse 72%
RSI 1h ~ Price vs EMA 20 1h: r 0.77; when A is extreme B is too 70%, reverse 85%
Resistance distance 1h ~ EDGE Stochastic 1h: r -0.76; when A is extreme B is too 63%, reverse 97%
RSI 1h ~ Price vs EMA 20 4h: r 0.75; when A is extreme B is too 64%, reverse 89%
EDGE Stochastic 1h ~ Price vs EMA 20 4h: r 0.69; when A is extreme B is too 62%, reverse 79%
Resistance distance 1h ~ Price vs EMA 20 4h: r -0.68; when A is extreme B is too 49%, reverse 97%
Resistance distance 1h ~ EDGE Volatile 1h: r -0.66; when A is extreme B is too 53%, reverse 87%
Resistance distance 1h ~ Price vs EMA 20 1h: r -0.63; when A is extreme B is too 48%, reverse 84%
EDGE Volatile 1h ~ EDGE Stochastic 1h: r 0.61; when A is extreme B is too 65%, reverse 61%
Resistance distance 1h ~ RSI 1h: r -0.61; when A is extreme B is too 52%, reverse 73%
EDGE Stochastic 1h ~ Price vs EMA 20 1h: r 0.58; when A is extreme B is too 56%, reverse 63%

F. co-lighting per ticker vs chance (each column shifted in time at random)
P(ticker has >=4,5,6,7,8 lit): observed [np.float64(0.207), np.float64(0.134), np.float64(0.103), np.float64(0.078), np.float64(0.054)] columns independent [0.248 0.128 0.058 0.023 0.007]
1h technical columns, closed candles, whole short file (~290 h x 11)
hours 3186
Resistance distance 1h ~ EDGE Volatile 1h: r -0.41; B lit when A lit 41% (base 7%), A when B 43% (base 7%)
Resistance distance 1h ~ RSI 1h: r -0.44; B lit when A lit 51% (base 9%), A when B 38% (base 7%)
Resistance distance 1h ~ Price vs EMA 20 1h: r -0.39; B lit when A lit 37% (base 6%), A when B 42% (base 7%)
EDGE Volatile 1h ~ Stochastic 1h: r 0.39; B lit when A lit 87% (base 33%), A when B 18% (base 7%)
EDGE Volatile 1h ~ RSI 1h: r 0.51; B lit when A lit 60% (base 9%), A when B 43% (base 7%)
EDGE Volatile 1h ~ Price vs EMA 20 1h: r 0.88; B lit when A lit 85% (base 6%), A when B 92% (base 7%)
EDGE Stochastic 1h ~ RSI 1h: r 0.35; B lit when A lit 40% (base 9%), A when B 31% (base 7%)
EDGE Stochastic 1h ~ Price vs EMA 20 4h: r 0.42; B lit when A lit 27% (base 3%), A when B 67% (base 7%)
Stochastic 1h ~ RSI 1h: r 0.46; B lit when A lit 24% (base 9%), A when B 85% (base 33%)
Stochastic 1h ~ Price vs EMA 20 1h: r 0.38; B lit when A lit 16% (base 6%), A when B 87% (base 33%)
RSI 1h ~ Price vs EMA 20 1h: r 0.49; B lit when A lit 39% (base 6%), A when B 60% (base 9%)
RSI 1h ~ Price vs EMA 20 4h: r 0.43; B lit when A lit 24% (base 3%), A when B 77% (base 9%)
of the 8 stretched-price columns lit at once: share of hours with >=1,3,4,5,6: [np.float64(0.435), np.float64(0.094), np.float64(0.055), np.float64(0.03), np.float64(0.011)]
by chance >=4,5,6 [0.0031 0.0002 0.    ]

Resistance distance
negative (price already above):18.9% ; of the red Near cells negative 76% (n=74) green Far n 150

Selling absorbed cells reading 0
null 0.2% zero 78.4% above zero not extreme 21.4%
f2 zero 71.0% null 0.0% min 0.0 max 4011011.06445
f3 zero 64.7% null 0.0% min -6957040.877 max 0.0
smallest coloured liquidation per coin (USDT)
f2 {'BTC': 1087025, 'ETH': 766586, 'HYPE': 8156, 'XMR': 6578, 'GRAM': 5, 'PEPE': 6267, 'PUMP': 13497, 'LIT': 1294, 'RAY': 20, 'CVX': 573, 'DATA': 5}
f3 {'BTC': 1344521, 'ETH': 606886, 'HYPE': 19417, 'XMR': 4305, 'GRAM': 621, 'PEPE': 38658, 'PUMP': 29665, 'LIT': 2099, 'RAY': 741, 'CVX': 7, 'DATA': 5}
zero-liquidation candles per coin % {'BTC': 23, 'ETH': 26, 'HYPE': 60, 'XMR': 77, 'GRAM': 83, 'PEPE': 55, 'PUMP': 53, 'LIT': 79, 'RAY': 92, 'CVX': 95, 'DATA': 93}

Latest rows in the last 24h (onsets, all 17 columns)
244 {'Selling absorbed 5m': 26, 'Shorts liquidated 15m': 26, 'Longs liquidated 15m': 30, 'Long/Short Trap 15m': 37, 'Short Accounts 1h': 8, 'Funding Rate 1h': 7, 'OI change 1h': 8, 'Resistance distance 1h': 8, 'EDGE Volatile 1h': 6, 'EDGE Price Action 1h': 13, 'EDGE Extract 1h': 5, 'EDGE Stochastic 1h': 4, 'Stochastic 1h': 27, 'RSI 1h': 4, 'Price vs EMA 20 15m': 28, 'Price vs EMA 20 1h': 4, 'Price vs EMA 20 4h': 3}

per coin extreme rate, closed, contract columns
Selling absorbed {'BTC': 0, 'ETH': 0, 'HYPE': 1, 'XMR': 0, 'GRAM': 1, 'PEPE': 1, 'PUMP': 1, 'LIT': 1, 'RAY': 1, 'CVX': 0, 'DATA': 1}
Shorts liquidated {'BTC': 3, 'ETH': 3, 'HYPE': 3, 'XMR': 2, 'GRAM': 4, 'PEPE': 3, 'PUMP': 4, 'LIT': 4, 'RAY': 4, 'CVX': 1, 'DATA': 2}
Longs liquidated {'BTC': 4, 'ETH': 5, 'HYPE': 5, 'XMR': 4, 'GRAM': 7, 'PEPE': 3, 'PUMP': 3, 'LIT': 6, 'RAY': 4, 'CVX': 3, 'DATA': 6}
Long/Short Trap {'BTC': 14, 'ETH': 17, 'HYPE': 14, 'XMR': 23, 'GRAM': 7, 'PEPE': 21, 'PUMP': 10, 'LIT': 26, 'RAY': 16, 'CVX': 3, 'DATA': 26}
Short Accounts {'BTC': 44, 'ETH': 0, 'HYPE': 0, 'XMR': 15, 'GRAM': 10, 'PEPE': 0, 'PUMP': 10, 'LIT': 44, 'RAY': 27, 'CVX': 7, 'DATA': 64}
Funding Rate {'BTC': 8, 'ETH': 10, 'HYPE': 5, 'XMR': 5, 'GRAM': 15, 'PEPE': 25, 'PUMP': 4, 'LIT': 0, 'RAY': 0, 'CVX': 2, 'DATA': 0}
OI change {'BTC': 1, 'ETH': 2, 'HYPE': 8, 'XMR': 0, 'GRAM': 0, 'PEPE': 13, 'PUMP': 24, 'LIT': 4, 'RAY': 12, 'CVX': 21, 'DATA': 0}
funding: values now {'BTC': 6.6641699999999995, 'ETH': -5.83197, 'HYPE': -44.01681, 'XMR': 10.950000000000001, 'GRAM': -3.09228, 'PEPE': -7.359495, 'PUMP': 8.03292, 'LIT': 10.950000000000001, 'RAY': 10.950000000000001, 'CVX': 10.950000000000001, 'DATA': 10.950000000000001}
share funding exactly 10.95 (normal): 0.5828267477203647
--- HYPE long files (5m and 15m months, 1h year, 4h years)
Selling absorbed|5m|7952 candles|extreme 0.6%|lit with keep 3 2.3%
Shorts liquidated|15m|8240 candles|extreme 3.2%|lit with keep 3 10.7%
Longs liquidated|15m|8240 candles|extreme 3.7%|lit with keep 3 11.5%
Long/Short Trap|15m|8240 candles|extreme 16.4%|lit with keep 3 25.1%
Short Accounts|1h|8312 candles|extreme 19.5%|lit with keep 3 26.6%
Funding Rate|1h|8312 candles|extreme 5.7%|lit with keep 3 10.2%
OI change|1h|8312 candles|extreme 11.9%|lit with keep 3 18.6%
Resistance distance|1h|8312 candles|extreme 11.5%|lit with keep 3 17.5%
EDGE Volatile|1h|8312 candles|extreme 7.7%|lit with keep 3 15.0%
EDGE Price Action|1h|8312 candles|extreme 6.4%|lit with keep 3 21.6%
EDGE Extract|1h|8312 candles|extreme 2.9%|lit with keep 3 9.4%
EDGE Stochastic|1h|8312 candles|extreme 10.6%|lit with keep 3 12.6%
Stochastic|1h|8312 candles|extreme 37.7%|lit with keep 3 59.0%
RSI|1h|8312 candles|extreme 8.9%|lit with keep 3 15.7%
Price vs EMA 20|15m|8240 candles|extreme 7.6%|lit with keep 3 15.3%
Price vs EMA 20|1h|8312 candles|extreme 7.1%|lit with keep 3 14.8%
Price vs EMA 20|4h|4115 candles|extreme 7.4%|lit with keep 3 14.4%
colours opened g closed r defaults {"plot":"Histogram","by":"Price direction","unit":"% of OI","roll":1,"ref":"Percentile","ref_avg":20,"ref_pct":95,"ref_sd":2,"ref_len":300,"legend":"Show"}
{
  candles: 9862,
  openedExtreme: 515,
  ofThemShortBuildup: 253,
  closedExtreme: 496,
  ofThemShortCovering: 202,
  fundingCandles: 1316,
  fundingSaysUnusual: 111,
  butNotColoured: 20,
  ex: 'XMR 1.5778949999999998 <b>Longs pay shorts</b> · under the normal rate · <b class="down">unusually low</b>'
}
BTC 15m candle 29 Dec 08:00Z: $5.74M { ago: 0, side: 1 } Lower than 99%
XMR $0, RAY $0, CVX $0, DATA $0, PUMP $466, GRAM $530, LIT $1,994, HYPE $4,277, PEPE $10.13K, ETH $575.54K, BTC $5.74M
```
Limits: contract columns rest on 2 days (5m, 15m) to 5 days (1h) x 11 coins; HYPE's year agrees within a few points. Vanishing is measured at 5-minute steps, so it is an undercount. Kept 4h rows of B-E rest on two days.

## 3. Findings: see the hand-back; cause lines
F1 sheet.ts:40-43 (place), :45-47 (value) read s.v; formulas.ts:134 long:under(long) is negative; words.ts figureText writes the absolute value. Same: trap_l, took_s, close_l, sell.
F2 model.ts:53 {show:'Change %'} with registry change_len 12; columns.ts:66 name 'OI change'.
F3 model.ts:34-38 inksOf; index.ts legend.
F4 sheet.ts extreme/keep; table.ts fill (f1/f2); board.css:28.
F5 cell.ts one(): percentile of a window that is mostly zeros is 0 or a few dollars.
F6 cell.ts percent(x, C) for resistance, below zero once passed; model.ts SIDES Far/Near.
F7 lists.ts/sheet.ts:63-66.
as set (keep 3): cells lit median 24 (p10 15, p90 45); tickers with a colour median 10 of 11, min 4
keep 0: cells lit median 12 (p10 4, p90 33); tickers with a colour median 7 of 11, min 2
keep 3 without Stochastic: cells lit median 18 (p10 9, p90 38); tickers with a colour median 8 of 11, min 4
keep 0 without Stochastic: cells lit median 8 (p10 3, p90 27); tickers with a colour median 5 of 11, min 1
share of coloured cells whose printed figure is not extreme (figure columns only): 41%
Extract: age of the last BULL/BEAR in hours: median 38.0 p90 111.59999999999991 max 254
Stochastic beyond 20/80 33%, 10/90 8%, 5/95 1%
