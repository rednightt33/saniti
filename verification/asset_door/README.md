# EXEC-ASSET-DOOR: evidence of the crypto load, 2026-12-24

The user: "Go F0 sampai F2". Service `asset-price-loader`, cutoff 2026-12-24 05:00 UTC, TradingView with the user's token.

| Run | Deployment | Result |
|---|---|---|
| pilot, 10 coins | `74d16660` | 1,063,309 candles, 0 failed |
| all coins | `a34a497a` | 3,078 series in 76.6 minutes, 0 failed (05:48-07:05 UTC) |
| 7 coins found later (ERRORS M1041) | `ed50e5f4` | 42 series in 0.5 minutes, 0 failed; the report below |

- **Stored:** 530 coins of 600; 50,360,996 candles read from the source and 125,141 weeks and months built from days; 6.7 GB.
- **Per timeframe:** 5m 10,563,476; 15m 10,892,682; 30m 14,331,072; 1h 9,687,029; 4h 4,174,964; 1D 711,773; 1W 101,824; 1M 23,317.
- **Weeks and months** equal TradingView's own for five coins (BNB, DAI, CC, NEAR, UNI): 1,562 weeks and 358 months, 0 different. The
  source shows one more, the week and month still open.
- **Verdicts** (`report_20261224.tsv`, one row per coin): PASS 25, NOTE 491, FAIL 14. NOTE is mostly periods without a trade, which the
  source has no candle for. 5 candles with an impossible high or low were left out (BONK, MX, RPL, VVS).
- **Exchanges in use:** Binance 282, KuCoin 80, Bybit 69, Gate 48, Kraken 20, MEXC 13, OKX 10, Bitget 3, HTX 3, Coinbase 1, Crypto.com 1.
  291 coins begin on an older exchange.

**After this report the user took 12 coins out** (USDGO, SPYx, SPYon, QQQon, NVDAon, ELF, POWER, TSLAon, INTCx, MUon, GOOGLon, USDP; UD558, 2026-12-24): 862,990 candles
deleted. Six more the same day (QQQx, MUx, POD, ARDR, TORN, UNP; UD559): 422,241 candles. Then INIT, USDY and MX (UD564): 292,554 candles; 509 coins stay. Their audit (`audit_20261224.md`) took 23 more out (UD566): 486 coins; 42 of them moved to another exchange (UD565). The older 5m-1h history of 276 coins was then filled from Binance's own archive (UD567): 157.9 million candles. How far each history goes now: `depth_20261224.md`. The table, the counts above and the list below are from before that.

## The 14 FAIL

| Coin | Why |
|---|---|
| ELF, SPYx, QQQon, NVDAon, TSLAon, GOOGLon | the preferred exchange hardly trades or its price is 11 to 71 % off; another exchange has the right price (UD558) |
| INIT | the price differs from exchange to exchange by up to 45 % that day; Binance carries most of the trading |
| UNP, TORN, ARDR, POD | one exchange only, thin trading; 23 to 63 % off CoinMarketCap |
| MUx | KuCoin had no trade for 7 days; OKX does (UD558, or the cron's question) |
| USDY | no trade for 30 hours on Bybit; the price is right |
| MX | the first candle of 2018 is unsound and left out |

## Joins between exchanges

- Above 50 %, the older history is not loaded: SUN (Gate, another unit), FET (MEXC, 62 %).
- 2 to 50 %, loaded and flagged: SOL 13.8, ANKR 18.3, USUAL 8.9, STRCx 8.0, BabyDoge 6.7, LCX 3.9, RIVER 3.5, GNO 3.3, YFI 2.8, DATA 2.6,
  PCI 2.1.

## Skipped (70)

- **not on TradingView (or only a DEX pair)** (58): DHN (#210), USD0 (#216), USDAI (#217), MOW (#220), RALLY (#221), D (#231), KOGE (#232), SHFL (#233), CET (#236), JSM (#241), VCNT (#244), BORG (#247), YZY (#254), USDon (#260), EUSX (#262), IVVon (#276), TCENTx (#278), vBUSD (#284), YELLOW (#285), AIAT (#289), lisUSD (#290), NILA (#299), ACA (#308), ELG (#320), YUSD (#341), 牛来 (#371), CUSD (#373), ZANO (#380), BUSD (#389), MNGO (#393), GLEEC (#398), rNVDA (#401), AMPL (#404), LUSD (#414), BIM (#416), USDK (#433), ELMT (#444), eUSD (#446), FELY (#451), VAM (#452), preOPAI (#464), SOGNI (#475), SGOVon (#478), rSPCX (#487), TIT (#493), LUSD (#497), WUSD (#530), MMUI (#546), NVDA (#547), SLT (#566), WHITE (#568), BOLD (#569), SPY (#570), YALA (#578), APTM (#590), TPT (#594), VENOM (#595), LON (#597).
- **on TradingView, but no spot pair in USDT, USD or USDC on the 11 exchanges** (9): JLP (#213), BTSE (#222), USX (#226), RLB (#243), FRXUSD (#259), LBT (#265), ORE (#356), GUSD (#391), NEET (#459).
- **the ticker on TradingView is another coin (its market cap differs)** (3): BLAST (#223), FRAX (#224), ICX (#271).

## The coin list a page shows (2026-12-24)

The user: "siapkan ini saja dulu", on "Daftar koin: nama, logo, dan bursanya". `coin_list.py` writes `coin_list_20261224.csv`: 486 coins,
each with its unique id, name, exchange, pair, earlier exchange and logo.
- Names and exchanges: the manifest. Ids, exchanges and earlier exchanges equal the live database's `report` of 2026-12-24 12:37 UTC on all 486.
- Logos: CoinMarketCap by coin id, 484; 1INCH and FARTCOIN from TradingView (SVG), a plain black square and nearly black at CoinMarketCap
  (the user 2026-12-24: "Pakai logo TradingView"). The images are not in Git (3.9 MB); the script writes them again, 128 x 128,
  18 of them from another size. All were looked at. MAG7Xon and BRAINon share one image.
- 13 codes equal an IDX stock's (`verification/mcap/m0_rows_20261214.json`): APEX, BABY, CHIP, DATA, EDGE, ELSA, LINK, MEGA, MINA, POWR, SAFE,
  STRK, XPIN. A page keys a coin by `asset_id` (`CRYPTO:LINK`), never by its code.
- Nothing is connected: no bucket, terminal-api or page reads it.

## Coins with a Binance USDⓈ-M perpetual (2026-12-26)

`binance_futures_match_20261226.csv`: the 351 of 486 assets (322 coins, 29 tokenized stocks on 20 stock contracts) that have a contract trading on
2026-12-25 or 24, with the archive's first dates. Asked by the user on 2026-12-26 ("Identify saham atau kripto yang listed di Binance"), before any
derivatives data is loaded. Read from asset-publisher's list (`assets/v1/ref/assets.json.gz`, 06:43 UTC) and Binance's public archive; identity checked by
price against CoinMarketCap by `cmc_id`, or against the coin's own Binance spot pair. The futures API (`fapi.binance.com`) answered 451 from the US, so
the official contract status was not read. Traps: a dead contract keeps a daily file with volume 0 (RAY, FTT, SC, DGB, SNT, ORBS, XCN, FUN, AI);
the same ticker can be another coin (ONE); a contract can have another name (RAYSOLUSDT) or a multiplier (1000PEPEUSDT).
