# Chart patterns: what the industry calls valid

EXEC-CHART-PATTERNS. The user 2026-12-15: "Untuk setiap pattern yg mau di tes, harus di jalankan research dulu agar tahu
standard industry pattern tsb dikatakan valid gimana." Before a pattern is put to a verification round, its standard is
written here with its sources, and the engine's rules and the verifiers' brief are compared with it.

How to read this file:
- Research by sub-agents on the web, 2026-12-15, kept close to what they reported. **Read directly** = the page was
  opened. **[2nd]** = a secondary summary of the source. **[recall]** = the model's memory of a book that was not opened:
  check it against the book before a rule is locked on it.
- A number that is repeated online without a traceable source is marked "widely repeated, unsourced".
- Nothing here was measured on our data; our own measurements are in EXEC.md.

## 1. Flag, Pennant, High Tight Flag

Verification: read directly: StockCharts ChartSchool, TradingView support pages (Bullish Flag, Bearish Pennant). Not
read directly: thepatternsite.com (403), Investopedia; Bulkowski's figures are from search snippets of his pages and one
secondary summary [2nd]. Edwards & Magee, Murphy and O'Neil were not opened ([recall]). Nothing found from the CMT
curriculum.

### Bull Flag / Bear Flag (mirror images)

| Row | Rule | Source |
|---|---|---|
| Pole | Sharp advance or decline on heavy volume, may contain gaps; from the first support/resistance break to the flag's high/low. No minimum percent. | StockCharts |
| | "Unusually steep", lasting several days; no straight-line run means no flag, only congestion. | Bulkowski (snippets) |
| Consolidation | Small rectangle between two parallel lines, sloping against the pole. | StockCharts |
| | Duration 1-12 weeks, ideally 1-4; 8-12 weeks "debatable". | StockCharts |
| | Under 3 weeks; longer is a rectangle or channel. | Bulkowski [2nd] |
| | 1-3 weeks; in downtrends often 1-2 weeks. | Murphy [recall] |
| | Suspect beyond 3 weeks; must break within 4. | Edwards & Magee [recall] |
| | Retracement: no fixed ratio; "Max Rollback" is a user input (percent of the pole), no default published. | TradingView |
| | "38.2% / 50% maximum retracement": widely repeated, unsourced. | n/a |
| | Touches: no count; price stays inside the lines. TradingView uses 5 points on 5/5 pivots. | StockCharts; TradingView |
| Volume | Falls during the flag: 74% of up-breakout flags, 77% of down. | Bulkowski [2nd] |
| | Must diminish until the breakout. | Edwards & Magee [recall] |
| Breakout | Break of the flag's resistance (bull) or support (bear); volume expansion adds validity. No percent filter. | StockCharts |
| | A bar CLOSE beyond the line, not intrabar; no close may cross the flag line between points 2 and 5. | TradingView |
| Target / failure | Pole length projected from the break. | StockCharts; TradingView; Edwards & Magee |
| | Pole height added to the flag's bottom (bull). | Bulkowski (snippet) |
| | Fails (bull): breaks the lower line; a flag low exceeds Max Rollback; or, after the breakout, falls below the lowest flag low before the target. | TradingView |
| Statistics | Break-even failure 44% (bull) / 45% (bear); average move 9% up / 8% down to the short-term swing; 46% meet the target. US stocks; period not confirmed. | Bulkowski (snippet + [2nd]) |

### Bull Pennant / Bear Pennant

| Row | Rule | Source |
|---|---|---|
| Pole | As flags. | StockCharts; Edwards & Magee |
| Consolidation | Small symmetrical triangle, converging lines, slope usually neutral. | StockCharts |
| | The sole difference from a flag: converging rather than parallel boundaries. | Edwards & Magee (snippet) |
| | Duration 1-12 weeks, ideally 1-4. | StockCharts |
| | 3 weeks or less; longer is a symmetrical triangle or wedge. | Bulkowski [2nd] |
| Volume | Trends down 86% of the time. | Bulkowski [2nd] |
| Breakout | As flags; close-based. Direction 57% up, 43% down. | StockCharts; TradingView; Bulkowski [2nd] |
| Target / failure | Pole height from the breakout. Fails (bear): breaks the upper line first, or breaks down then rises above point 5 before the target. | StockCharts; TradingView |
| Statistics | Break-even failure 54% both directions; average move 7% up / 6% down; target met 35% up / 32% down (more than 1,600 trades, bull market). | Bulkowski (snippet, [2nd]) |

### High Tight Flag (the nearest documented form of a "one-pullback" flag)

| Row | O'Neil (How to Make Money in Stocks) [recall] | Bulkowski |
|---|---|---|
| Pole | About 100-120% in 4-8 weeks. | At least 90% in 2 months or less; his study averaged 36 calendar days. |
| Consolidation | Sideways 3 to 5 weeks; corrects no more than 10-20% (book) or 10-25% (IBD articles). | No required shape or length; flags 10-29 calendar days wide did well. |
| Volume | Not confirmed. | Receding volume gives the best performance. |
| Breakout | Not confirmed. | A close above the highest peak in the pattern. |
| Target / failure | None stated. | Half the pole height is the practical target; worst from a steep downtrend. |
| Statistics | None. | 33% failure in his study (14% never broke out, 19% gained under 5%); updated [2nd]: 39% average rise, 15% break-even failure, 82% reach the half-height target. |

No named source defines a "one-pullback flag" as a pattern of its own.

### Where the sources disagree

- Maximum duration: 3 weeks (Bulkowski, Murphy) against 4 weeks (Edwards & Magee) against 12 weeks, 8 "practical" (StockCharts).
- Slope: StockCharts requires a flag to slope against the trend; Bulkowski does not appear to.
- Target: from the breakout point (StockCharts, Edwards & Magee, TradingView) against from the flag's bottom (Bulkowski).
- Reliability: Edwards & Magee call these among the most dependable patterns; Bulkowski measures 44-54% break-even failure.

### What is not a flag or a pennant

- Flag against pennant: parallel against converging lines.
- Rectangle or symmetrical triangle: the same shapes lasting over 12 weeks (StockCharts) or over 3 weeks (Bulkowski).
- Wedge: both lines converge and slope the same way; a pennant is roughly neutral and needs a pole.
- A plain pullback or congestion: no steep straight-line pole, or price not contained between two lines.

Sources: https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/flag-pennant ;
https://www.tradingview.com/support/solutions/43000653209 ; https://www.tradingview.com/support/solutions/43000697936 ;
https://www.tradingview.com/support/solutions/43000697937 ; https://thepatternsite.com/flags.html ;
https://www.thepatternsite.com/FlagDay.html ; https://www.thepatternsite.com/pennants.html ; https://thepatternsite.com/htf.html ;
https://www.thepatternsite.com/HTFStudy.html ; https://traders.com/documentation/feedbk_docs/2009/12/Bulkowski.html ;
https://www.alphaexcapital.com/stocks/technical-analysis-for-stock-trading/price-action-and-chart-patterns/flag-pattern-explained ;
https://www.alphaexcapital.com/stocks/technical-analysis-for-stock-trading/price-action-and-chart-patterns/pennant-pattern-explained ;
https://finance.yahoo.com/news/high-tight-flag-rare-pattern-204600066.html

### Against the engine today (flag.ts, tightflag.ts, pole.ts; profile FLAG_V0)

| Standard | Engine | Gap |
|---|---|---|
| Pole steep, straight, on heavy volume | pole >= 4.5 ATR, up to 35 bars, efficiency >= 0.4 (the user's eye: long, uneven poles are poles) | the user's standard is wider than the literature's; volume on the pole is recorded, not required |
| Flag under 3 to 4 weeks (15-20 bars); StockCharts up to 12 | at most 30 bars and 3 times the pole | within StockCharts, longer than Bulkowski |
| Flag slopes against the pole, lines parallel | requireDrift, parallelTol 0.5 | as the standard |
| Volume falls in the flag | recorded (volume_consolidation_to_pole), not required | a candidate for the textbook mark |
| Breakout = a close beyond the line | a close beyond the line, buffer 0 | as TradingView |
| Target = pole from the breakout | the line at the breakout bar + the pole | as StockCharts, TradingView |
| Failure = below the lowest flag low | invalidation = the channel's lowest low | as TradingView |
| TradingView: 5 points | 4 pivots and a running last low (channel flag); 2 pivots and a running low (tight flag) | the tight flag has no counterpart in the literature but the high tight flag |
