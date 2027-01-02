# Liquidation Levels: the mock-up and what was measured before it (EXEC UD1178, 2027-01-02)

Where the exchange would close longs and shorts, for a coin. A copy of the Terminal's own source with one indicator added (`terminal.patch`: `liq.ts` the formula, `liqPaint.ts` the drawing, `liqDef.ts` the settings; `registry_entry.json` its entry), opened with real rows of HYPE and BTC
(Binance's files, 10 June to 26 December 2026). Nothing of it runs anywhere. The rows and the pictures are market data and stay out of Git; the paths name the session's scratch folder.

**The formula.** Every rise of open interest is one long and one short at that row's middle price; every fall takes the same part off all that is open. With leverage L and a margin of 0.5 %: a long goes at entry x (1 - 1/L) / 0.995, a short at
entry x (1 + 1/L) / 1.005. A level ends at the candle that reaches it, or after the days asked. Sizes are relative: no exchange tells anybody's leverage.

**Measured against what was really liquidated** (TradingView's hourly sums of Binance, the source EDGE loads; BTC from 29 May, HYPE and PEPE from 5 April 2026 to 26 December; zones from what was known before each hour):

| Question | Answer | Script |
|---|---|---|
| Do hours that reach zones have more liquidations than the move, the volume and five recent extremes explain? | Yes, a little, on all three coins and both sides (out of sample R2 +0.002 to +0.033) | `w.py` |
| Is Loaders' split (the aggressor alone) the best weight? | No: open interest on both sides is as good or better in 5 of 6; volume, or one weight for every candle, does as well. Where a zone stands says something, how large it is was not shown to | `plac.py`, `w.py` |
| Which leverage shows in the hours? | 50x to 100x; 10x and 25x hardly | `w.py` |
| The same move with and without large zones (median) | BTC 1.41x and 1.27x, PEPE 1.37x and 1.07x, HYPE 1.17x and 0.86x (longs, shorts) | `fin.py` |
| Does a large zone draw the price? | No: reached within a day BTC 32 % and 27 %, a price as far without one 32 % and 27 %; HYPE 46 % and 47 % against 45 % and 48 %; PEPE 46 % and 49 % against 48 % and 48 % (below, above) | `fin.py` |

The first run read the wrong column of the source (the close, not the volume) and was thrown away: a fall and the longs liquidated in it must go together, and did not.

**Checks of the formula:** 100 at 10x gives 90.45 and 109.45; 858 levels at four earlier candles are the same with all later rows cut off; a count written apart (`check.py`) gives the same 299 levels to the last digit, and six more of the last hour, which stand from the next candle on.

**Open for the build:** on a phone the legend covers the upper labels; a zone above the picture is not scaled into view; alerts, the Screener and the AI traders.
