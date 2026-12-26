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

## 2. Double and Triple Top / Bottom, Head and Shoulders, Cup and Handle

Verification: Bulkowski's pages (B) were read by this sub-agent; StockCharts ChartSchool (SC) and TradingView help pages
(TV) read. A CMT Level 1 study guide of a third party (CMT), not the official curriculum. Edwards & Magee (E&M) only as
quoted by a search summary. O'Neil figures are [recall]. Nothing from Murphy or Investopedia. Bulkowski's statistics: US
stocks, bull market, "perfect trades" (no fees or slippage), no period given; break-even failure = a move of less than 5%
after the breakout; average move = to the ultimate high or low; his target = pattern height x the share that met it.
Two things the sub-agent met and did not act on: Bulkowski's site carries a notice that it shall not be used to train AI
systems (we cite figures with their source, we train nothing on them), and a StockCharts page held text addressed to
automated agents asking for an HTTP request to the site.

| Pattern | Prior trend | Geometry | Volume | Confirmation | Target / invalidation | Statistics (B) |
|---|---|---|---|---|---|---|
| Double Bottom | Down; "significant downtrend of several months" (B, SC) | Lows within 3% (SC), 0-6% (B, Eve&Eve), about 1% (B, Adam&Adam); 1-3 months apart, at least 4 weeks (SC), mostly 2-7 weeks (B); the rise between them 10-20% (SC), at least 10% "I often ignore this" (B) | Higher on the left low (B); expands off the second low (SC) | A close above the peak between the lows (B, TV), on higher volume (SC) | Height added to the breakout (SC, TV); TV "Failed": below the second bottom before the target. Unconfirmed, 48% go lower (B) | E&E: failure 12%, average rise 50%, throwback 65%, target met 65% (952). A&A: 16%, 39%, 67%, 73% (1,154) |
| Double Top | Up; several months (SC) | Highs within 3% (SC, B); 1-3 months apart (SC), mostly 2-6 weeks (B); valley at least 10% | Higher on the left peak (B); low into the second peak (SC) | A close below the valley (B); optional 3% or 3 days (SC) | Height subtracted; stop above the highest peak. Unconfirmed, 60% go higher (B) | E&E: failure 20%, decline 16%, pullback 65%, target met 43% (942). A&A: 25%, 15%, 64%, 64% (1,114) |
| Triple Bottom | Down, not below the first bottom (B) | Three valleys "near the same price"; no percentage in any source read | Higher on the first bottom; trends down 61% (B) | A close above the highest peak between the valleys (B); heavy volume wanted (CMT) | Height added to the highest peak (x 74%, B) | Failure 13%, rise 46%, throwback 65%, target met 74% (over 2,500) |
| Triple Top | Up (B, SC) | Three highs "reasonably equal, well-spaced"; 3-6 months in all (SC) | Declines through the pattern (SC); trends down 62% (B) | A close below the lowest valley (B) | Height subtracted (SC); x 49% (B) | Failure 25%, decline 14%, pullback 66%, target met 49% (1,964) |
| Head and Shoulders | Up, required (SC, B); TV: a minimum trend height as a share of the head's height | Shoulders near the same price, similar distance from the head and width, "not lopsided" (B); symmetry "preferred but not required" (SC); no percentage anywhere. Neckline through the two armpits, any slope (SC) | Highest on the left shoulder, then the head; trends down 61% (B) | A close below the neckline (B); about 3% below (E&M as quoted); 3% or two-day filters (CMT) | Head to neckline from the break (SC, TV); x 51% (B). TV "Failed": above the right shoulder before the target | Failure 19%, decline 16%, pullback 68%, target met 51% (over 2,800) |
| Inverse Head and Shoulders | Down; a drop of 0-3 months performs best (B) | Mirror; a down-sloping neckline does marginally better | Highest on the left shoulder or head; trends down 65% (B) | A close above the neckline (B) | Head to neckline x 71% (B) | Failure 11%, rise 45%, throwback 65%, target met 71% (3,197) |
| Cup and Handle | A rise into the cup (B: "I don't pay much attention"; SC: a few months; O'Neil [recall]: at least 30%) | U-shaped, not V (B, SC); rims near the same price. 7-65 weeks (B); 1-6 months (SC). Depth: retraces 1/3 or less of the prior advance, at most 2/3 (SC); 12-33% below the left rim (O'Neil [recall]). Handle: at least 1 week, in the upper half of the cup (B); 1-4 weeks, retraces up to 1/3 of the cup (SC) | "Substantial" increase on the breakout (SC) | A close above the right rim, or earlier above a handle trendline (B); above the handle's resistance (SC) | Rim to cup low added to the breakout (SC); x 61% (B); stop at the handle low | Failure 5%, rise 54%, throwback 62%, target met 61% (913); handles shorter than the 22-day median do better |
| Inverted Cup and Handle | Not specified (B only; SC and TV have no page) | Rounded turn, rims near the same price; the handle must not rise above the cup's top, often retraces 30-60% of the cup | - | A close below the right rim low | Handle height subtracted from the right rim low | Failure 18%, decline 17%, pullback 67%, target met 62% (556) |

Disagreements: spacing of double tops and bottoms (SC 1-3 months, Bulkowski's samples 2-7 weeks); tolerance 3% against up
to 6%; Head and Shoulders confirmation (a close for Bulkowski, about 3% for Edwards & Magee); cup length (7-65 weeks
against 1-6 months) and where its depth is measured from; handle limit 1/3 against 1/2. A "3%" tolerance for triples is
widely repeated, unsourced. TradingView: extremes are 5/5 pivots over the last 600 bars, formed on a close beyond the
neckline, target = pattern height; no built-in Cup and Handle was found.

Sources: https://thepatternsite.com/eedb.html ; https://thepatternsite.com/aadb.html ; https://thepatternsite.com/eedt.html ;
https://thepatternsite.com/aadt.html ; https://thepatternsite.com/tb.html ; https://thepatternsite.com/tt.html ;
https://thepatternsite.com/hst.html ; https://thepatternsite.com/hsb.html ; https://thepatternsite.com/cup.html ;
https://thepatternsite.com/icup.html ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/double-bottom-reversal ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/double-top-reversal ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/triple-top-reversal ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/head-and-shoulders-top ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/cup-with-handle ;
https://www.tradingview.com/support/solutions/43000690659 ; https://www.tradingview.com/support/solutions/43000653213 ;
https://www.tradingview.com/support/solutions/43000690464-auto-chart-patterns-on-tradingview/ ;
https://open-exam-prep.com/study-guides/cmt-level1/classical-chart-patterns/reversal-chart-patterns ;
https://en.wikipedia.org/wiki/Cup_and_handle

### Against the engine today (reversal.ts, cup.ts; REVERSAL_V0, CUP_V0)

| Standard | Engine | Gap |
|---|---|---|
| Prior trend of several months | the highest high of the 60 bars before the first bottom at least 1.5 heights above it | 60 daily bars is about 3 months: within the standard's low end |
| Extremes within 3% (up to 6%) of PRICE | within 15% of the pattern's HEIGHT | a different unit: the engine's is stricter for shallow patterns and looser for deep ones; to be measured against 3% of price |
| Extremes 2-7 weeks to 1-3 months apart | the last two at least 5 bars apart; formation at most 150 bars | 5 bars is far below every source's minimum (about 10-20 bars) |
| Depth at least 10% | height at least 4 ATR | a different unit; no percent floor |
| Volume higher on the first extreme | recorded (volume_last_to_first_bottom), not required | a candidate for a quality mark |
| Confirmation = a close beyond the neckline | a close beyond the neckline, buffer 0 | as Bulkowski and TradingView |
| Target = height from the breakout; fails beyond the last extreme | the same; invalidation = the last bottom / right shoulder | as TradingView |
| Shoulders alike, "not lopsided"; no number | shoulders within 35% of the height, time symmetry at least 0.3 | the engine has numbers where the sources have none: the user's eye decides |
| Cup: U not V; 7-65 weeks or 1-6 months | 25 to 250 bars; fill at least 0.45; bottom away from the edges | V-shaped cups still pass (seen in the author's look): the fill rule is too weak |
| Cup depth against the prior advance or the left rim, in percent | depth at least 5 ATR; prior advance at least 0.5 depths | a different unit |
| Handle in the upper half, 1-4 weeks, up to 1/3 (or 1/2) of the cup | gives back 8-50% of the depth; at most half the cup's bars | within the standard; the length cap is looser |
| Breakout above the right rim or a handle trendline | above the right rim's high | as Bulkowski's first form |

## 3. Triangles, Rectangle, Wedges

Verification: thepatternsite.com refused direct fetches for this sub-agent (HTTP 403): Bulkowski's figures here are from
search-engine excerpts of his pages, to be checked against the live pages before a rule is locked on them. StockCharts
and TradingView pages read. Edwards & Magee and Murphy from secondary summaries. Statistics are up-breakout /
down-breakout.

Common to all six:
- Touches: at least 5 in all, 3 on one line and 2 on the other (Bulkowski); at least 2 reaction highs and 2 reaction
  lows, 4 points (StockCharts; Murphy: "minimum four reversal points, many have six").
- White space: price must cross the pattern from side to side, filling it (Bulkowski).
- Breakout: a close outside the line (all three); some add 3% beyond the line or 3 days held (StockCharts).
- Target: the pattern's height at its widest, from the breakout (all three).
- TradingView: 5/5 pivots over the last 600 bars, lines may not cut any close between the first and last point, no
  prior-trend requirement; "Failed" = line broken, target not reached, price passes the last opposite point.

| Pattern | Prior trend | Geometry and duration | Breakout place | Volume | Statistics (Bulkowski) |
|---|---|---|---|---|---|
| Ascending Triangle | SC: an established trend; B, TV: none | Flat top, rising lows; each low higher than the last or it is invalid (SC); highs "close", no number. A few weeks to many months, average 1-3 months (SC) | 64% of the way to the apex on average (B) | Trends down at least 78% (B) | Breaks up 63%; failure 17% / 38%; average +43% / -13%; target met 70% / 44% |
| Descending Triangle | SC: an existing trend | Flat bottom, falling highs; at least 2 lows and 2 highs | not retrieved | Usually contracts (SC) | Failure 22% / 23%; average +38% / -15%; target met 64% / 50% |
| Symmetrical Triangle | SC: a trend of at least a few months; TV: none | One line falls, one rises; at least 4 points, ideally 6 (SC). Under 3 weeks it is a pennant; typically about 3 months (SC) | 1/2 to 3/4 of the way from base to apex (SC, E&M); 2/3 to 3/4 (Murphy); 74% measured (B). Near the apex: insignificant (SC) | Should diminish (SC); trends down 84-86% (B) | Breaks up 60%; failure 25% / 37%; average +34% / -12%; target met 58% / 36% |
| Rectangle | SC: a prior trend of a few months | Two horizontal lines; 5 touches (B) or 2 and 2 (SC). Ideally about 3 months, under 3 weeks is a flag (SC); median 65 days (B, bottoms) | no apex | Rarely increases (SC); trends down at least 71% (B) | Tops: failure 15% / 34%, average +51% / -13%, target met 78% / 54% |
| Rising Wedge | SC: a prior trend to reverse; B, TV: none | Both lines rise and converge; 5 touches, at least 3 weeks (B); usually 3-6 months (SC) | not retrieved | Trends down 79% (B) | Breaks down 60%; failure 19% / 51%; target met 63% / 32% |
| Falling Wedge | SC: a prior downtrend of at least 3 months | Both lines fall and converge, the support line shallower; 5 touches, at least 3 weeks (B); usually 3-6 months (SC) | not retrieved | Trends down 72-75% (B) | Breaks up 68%; failure 26% / 29%; average +38% / -14%; target met 62% / 29% |

Disagreements: touches (5 for Bulkowski, 4 for StockCharts, Murphy and TradingView); a prior trend (StockCharts requires
one, Bulkowski and TradingView do not); wedge direction (StockCharts treats them as reversals; Bulkowski finds 40% of
rising and 32% of falling wedges break the other way); wedge duration (3 weeks minimum against 3-6 months usual). No
source read gives a number for how flat a "flat" line is, nor a white-space percentage.

Sources: https://thepatternsite.com/at.html ; https://thepatternsite.com/dt.html ; https://thepatternsite.com/st.html ;
https://thepatternsite.com/recttops.html ; https://thepatternsite.com/rectbots.html ; https://thepatternsite.com/risewedge.html ;
https://thepatternsite.com/fallwedge.html ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/ascending-triangle ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/descending-triangle ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/symmetrical-triangle ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/rectangle ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/rising-wedge ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/falling-wedge ;
https://www.tradingview.com/support/solutions/43000653217/ ; https://www.tradingview.com/support/solutions/43000653216/ ;
https://www.tradingview.com/support/solutions/43000653219/ ; https://www.tradingview.com/support/solutions/43000697938/

### Against the engine today (consolidation.ts; CONSOLIDATION_V0)

| Standard | Engine | Gap |
|---|---|---|
| 4 points (StockCharts, Murphy, TradingView) or 5 (Bulkowski) | five-point form (4 pivots and a running low) and four-point form (3 pivots and a running low that has stood) | as the standard's two readings |
| At least 3 weeks; under 3 weeks is a flag or pennant; typically 1-3 months | confirmed points span at least 15 bars; formation at most 120 bars | 15 bars is the 3-week floor; the cap of 120 bars is about 6 months |
| "Flat" line: no number in any source | within 15% of the pattern's width | a number of our own: the user's eye decides |
| Breakout 1/2 to 3/4 of the way to the apex; near the apex insignificant | the lines still at least 15% of the first width apart (apex_progress recorded) | the engine only bars the last 15%; a breakout before 1/2 is not barred |
| Lines may not cut a close (TradingView); price fills the white space (Bulkowski) | no close beyond a line by more than 10% of the width; no white-space rule | white space is not measured |
| Volume diminishes | recorded (volume_late_to_early), not required | a candidate for a quality mark |
| A prior trend (StockCharts only) | none required (prior_move recorded) | as Bulkowski and TradingView |
| Target = the widest height from the breakout | the width at the first bar, at most the pattern's range | as the standard |
| Wedge: both lines one way, converging | both fall (view), the width shrinks by at least 30% | as the standard |

## 4. Rally-Base-Rally, Drop-Base-Drop, Drop-Base-Rally, Rally-Base-Drop

Main-session web search, 2026-12-15. No authoritative rulebook was found: the sources are practitioners' pages and
TradingView indicator descriptions.
- A base is a few small-bodied, narrow-range candles; RBR and DBR form demand zones, DBD and RBD supply zones.
- "Time at level": the less time price spends in the base, the stronger the imbalance; the leg out should be large and fast.
- Numbers seen are one implementation's choice, not a standard: one script scores 1-3 base candles in full, 4-6 half,
  more zero; another allows up to 5 base candles; one defines a rally or drop as two or more candles one way.
- No published statistics were found.

Against the engine (base.ts; BASE_V0): base of 3 to 20 bars and at most twice the leg's bars, within half the leg, going
sideways; the leg is the flags' pole (at least 4.5 ATR). The practitioners' base (1 to 6 candles) is shorter than the
engine's cap. On our training data the base's length does not tell the successful from the failed (EXEC.md): the "shorter
is stronger" claim is not seen there.

Sources: https://in.tradingview.com/chart/POLYCAB/8ZfvqSlU-Rally-Base-Drop-Supply-Zone ;
https://in.tradingview.com/script/laRupsVf-Rally-Base-Drop-Signals-LuxAlgo/ ;
https://it.tradingview.com/chart/GBPUSD/9TwnIvlR-Supply-and-Demand-Trading-Patterns-and-Strategies ;
https://www.scribd.com/document/613693550/Probability-Enhancer ;
https://app.unpkg.com/@cmike444/supply-and-demand-zones@1.3.1/files/README.md

## 5. What the standards change, across every pattern

1. **Breakout = a bar's close beyond the line.** Every source agrees; the engine does this everywhere.
2. **Target = the pattern's height (or the pole) from the breakout.** Agreed; the engine does this. Bulkowski's finding
   that the full height is met only 43-78% of the time (flags 46%, pennants 32-35%) says the full target is ambitious:
   a second, nearer target is worth recording.
3. **Volume falls through the pattern and rises on the breakout.** Stated by every source, required by none as a hard
   rule (a tendency of 61-86% in Bulkowski). The engine records it and requires nothing: a candidate for the textbook mark.
4. **Minimum lengths.** Under 3 weeks a two-line shape is a flag or a pennant; from 3 weeks a triangle, rectangle or
   wedge. The engine's consolidation floor (15 bars) matches; its reversal floor (5 bars between extremes) is far below
   every source.
5. **Units.** The sources state likeness and depth in percent of PRICE; the engine in shares of the pattern's HEIGHT and
   in ATR. Each engine rule of that kind is to be read against the percent rule on our data before the verification round.
6. **Where the sources give no number** (how flat is flat, how alike are shoulders, white space), the engine's number
   is our own and the user's judgement is the standard.
7. **Failure is common.** Break-even failure rates of 5-54% and reversal-direction breaks of 32-40% (wedges) are the
   literature's own figures: a pattern that fails is still that pattern.

## 6. Gaps closed on 2026-12-15 (the user: close the gaps before the verification round)

| Gap | What changed in the engine |
|---|---|
| Reversal extremes too close | the last two extremes at least 10 bars apart (loose 7) |
| V-shaped cups | minFill 0.6 (loose 0.5): a V fills half the bowl |
| Triangle breakout too early or at the apex | at least half of the way to the apex (loose 0.35); the lines still 25% of the first width apart |
| White space | the longest run of closes on one side of the middle is at most half of the pattern's bars (loose 0.65) |
| Volume | part of the textbook mark of a flag or pennant (consolidation volume at most the pole's); still no gate |
| Units (percent of price) | measured, not changed: on 300 stocks the engine's extremes differ by a median 1.4-2.4% of price, 87-100% within 6%, and 92-100% of patterns are at least 10% of price high |

Still open: the books (Edwards & Magee, Murphy, O'Neil) were not opened; rows marked [recall] wait for that check.

## 7. Sideways channel (trading range) and the support / resistance break (2026-12-16, CP35)

The user (2026-12-15 and 2026-12-16): a support breakdown and a resistance breakout as patterns of their own, and the
"sideway channel" as a remark (gallery K1: six areas "bukan rectangle, tapi lebih ke sideway saja"). Verification: read
directly: StockCharts ChartSchool (Rectangle, Support and Resistance, ADX, Bollinger BandWidth, KAMA, Price Channels,
Wyckoff tutorial), TradingView help (Choppiness Index), TrendSpider help (Horizontal Channel). Not readable:
thepatternsite.com and Investopedia; everything from Bulkowski and on Darvas is a search snippet. No primary text of
Murphy, Edwards & Magee or Darvas was found.

| Aspect | What the sources say | Source |
|---|---|---|
| What it is | Two parallel horizontal lines over the highs and the lows of a price range; "prices move within a relatively tight range". No figure for how flat or how tight. | TrendSpider; StockCharts S&R |
| Against the rectangle | StockCharts: the same thing ("rectangles are sometimes referred to as trading ranges, consolidation zones, or congestion areas"). Bulkowski keeps a looser "horizontal consolidation region": much overlap from day to day, shared tops or bottoms. | StockCharts; Bulkowski (snippet) |
| Length | A few weeks to many months; under three weeks it is a flag; ideally three months. | StockCharts Rectangle |
| Touches | Rectangle: two highs and two lows (StockCharts), three a line (Bulkowski, snippet). Consolidation region: three peaks or three valleys near one price (snippet). | as named |
| Width | No percent or ATR figure anywhere read; wide, long ranges are read as zones. | StockCharts S&R |
| Volume | No standard; rarely rises as the range matures. | StockCharts Rectangle |
| Indicators of "no trend" | ADX(14) under 20 (Wilder; many sites 25). Choppiness Index(14) = 100 x log10(sum of true ranges / (highest high - lowest low)) / log10(n): above 61.8 sideways, under 38.2 trending. Efficiency ratio (net move / sum of moves), no threshold. Darvas box: a top not exceeded for three days, then a bottom that holds three days (snippet). | StockCharts ADX, KAMA; TradingView; Bulkowski (snippet) |
| A level | No fixed count: "after the second test ... well established"; the tighter the range, the more exact the level. Spacing between touches: nothing stated. | StockCharts S&R |
| A valid break | On a closing basis; some add a 3% filter, three days, or volume. A close a hair beyond is no break. Murphy (an unofficial summary): 1-3% or two closes. | StockCharts; snippet |
| Target | The range's height from the break. Rectangle targets met 78-79% up, 54-55% down (Bulkowski, snippet). | StockCharts; snippet |
| False break | Wyckoff's spring and upthrust: beyond the range, then a close back inside; no bar count. Throwbacks or pullbacks after 64-66% of rectangle breaks (Bulkowski, snippet). | StockCharts Wyckoff; snippet |

Not stated in any source read: the range's width, an ATR filter for the break, the spacing of touches, the bars within
which a false break closes back inside. Those are the user's eye (CP18).

### Does a range start from a pole? (2026-12-25, the user: "bedanya continuation dengan sideways apa ya ... biasa 2-2nya dimulai dengan pole? coba researach dulu")

| Question | What the sources say | Source |
|---|---|---|
| The move before a continuation shape | "Flags and pennants require evidence of a sharp advance or decline in heavy volume" (the flagpole). | StockCharts Flag, Pennant (read) |
| The move before a rectangle or range | "To qualify as a continuation pattern, a prior trend should exist. Ideally, the trend should be a few months old": a trend, not a sharp move. Without it the range is still a range. | StockCharts Rectangle (read) |
| Which way it breaks | "rectangles are neutral patterns dependent on the direction of the future breakout"; "they can also mark significant tops and bottoms in trends". | StockCharts Rectangle (read) |
| How often it goes on | About 61% go on and 39% turn (Katsanos 2007); up breaks 63% of rectangle tops and 59% of rectangle bottoms (Bulkowski). | search summaries, not read |
| Length | A flag one to twelve weeks, ideally one to four, "once a flag is over 12 weeks old, it would be classified as a rectangle"; a rectangle "a few weeks or many months"; under three weeks a flag. | StockCharts (read) |

**In our own data** (the engine's pole reader against its sideways breaks, Strict, 150 stocks a timeframe, the newest 1,500 bars): no pole ends at the box's start in 49% (1D), 51% (4h) and 55% (1h) of the boxes; a pole and a break with it 25, 24 and 22%; a pole and a break against it 26, 25 and 24%. Of 30 bars and more: 47, 50 and 52% without a pole.
Not read (refused): thepatternsite.com, traders.com.

## 8. The pullback after a pole as an entry: its depth and its length (2026-12-24, CP173 to CP176)

The user (2026-12-24): the continuation "seperti kepala cangkul", shown while the pause forms ("lebih diperuntukkan
untuk buy on pullback"), measured by A (the blade's length) and X (the pullback's depth); a blade too short is refused.
Verification: two web searches, read as search summaries only (no page opened; Bulkowski's own site and book were not
among the results, so every figure given as his is a snippet of a third party). Pages the summaries drew on:
infinox.com, roboforex.com, chartinglens.com, trade-ideas.com, tradingstrategyguides.com, babypips.com (Flags,
Fibonacci retracements), investing.com (Fibonacci retracements), kotakneo.com, therighttrader.com, tradingview.com
(education posts).

| Aspect | What the sources say | Source |
|---|---|---|
| Depth of a flag | The flag gives back about 38 to 50% of the pole; 38.2% or less is called ideal; beyond 50% (some: beyond 62%) the flag is called invalid. | trading-education sites (snippet) |
| Depth and success | Flags retracing under 38% of the pole: 71% succeed; 50 to 62%: 54%; target met 66% (given as Bulkowski's by one site; not confirmed). | snippet, unconfirmed |
| Depth of a pullback entry | The usual window is 38.2 to 61.8% of the move; 50% and 61.8% are common in a steady trend; 78.6% is the deep level where "the move is nearly erased" and is where a stop is put for an entry at 61.8%. One source: the deeper the pullback went, the lower the odds of continuation, with no level that changes that. | babypips, investing.com and others (snippet) |
| Length of a flag | Daily bars: 5 to 20 bars, or 3 to 15; one site says at least 28 days. No agreement. | trading-education sites (snippet) |
| Length against the pole | Nothing found: no source read compares the pause's length with the pole's. | - |
| Confirmation | Not the level alone: a signal inside the zone (a close back over the level, the break of a rejection candle's high). | snippet |

**Against the engine today (wave.ts, FLAG_V0).** The flag family follows the flag's standard (a shallow, short pause).
The continuation's main reading takes a correction of any depth above the pole's start (X under 100%), from
`wave.minBars` (4) to `wave.maxBars` (60) bars, with no rule of depth. The user's own two cases (HYPEUSDT 15m, 22 and
23 December 2026) are 73% and 79% deep and 34 and 30 candles long (2.6 and 1.4 times their poles): deeper and longer
than any flag standard and inside the pullback entry's deep zone. So the standards do not decide this pattern: by the
flag's rule the user's cases are invalid, by the pullback entry's they are the deep end of the usual window. Not stated
in any source read: the shortest pause worth an entry, a length limit against the pole, where a deep pullback stops
being a continuation. Those are the user's eye (galleries P1 and P2).

## 9. Drop-base-drop: must the base be as long as the drop? (2026-12-26, CP237; the pattern was dropped the same day)

The user: "coba kamu research dulu apakah panjang horizontal line itu harus sama dengan panjang tiang atau seperti apa".
Main-session web search and page reads, 2026-12-26. Quotes are as read; where only a machine summary of the page was read it says so.

- **No source read asks for a base as long as the move before it.** Searches for a time symmetry of base and leg found traders' posts
  only, none of them a stated standard.
- The two families of sources disagree on the length because they mean two things:
  - supply and demand: the base is one to six small candles; "If the pause lasted much longer, it was a [consolidation] range, not a
    sudden imbalance"; "A short base is better than a long one" (Bitsgap);
  - chart patterns: a rectangle runs "for a few weeks or many months" after a trend that is "Ideally ... a few months old";
    "Generally, the longer the pattern, the more significant the breakout" (StockCharts).
- One ratio was found, for a triangle in a fall and from a machine summary of the page: the move before it "should be at least two
  times the duration of the pattern" (Webull): the pattern at most half as long as the move. No source gives data for it.
- What sources do limit is how far the pause climbs back: one third to two thirds of the first fall (StockCharts and LuxAlgo, for a
  measured move, which is a retracement and not a level base).
- Not read (the site refused): Bulkowski's pages on the measured move down (`MMRetrace.html`, `mmd.html`).

**The user's own answers say more** (galleries C2 to C9 and the cases of the Continuation, `labels/wave.json`: 155 boxes, both ways; the
box's bars over the pole's bars): under 0.5, 8 of 19 accepted; 0.5 to 0.8, 16 of 26; 0.8 to 1.25, 26 of 30; 1.25 to 2, 27 of 29; over
2, 42 of 51. The median of the accepted is 1.5. A box about as long as the pole or longer was accepted; one much shorter was not. The
answers were given for a Continuation, whose Strict limit is 0.368 of the pole.

**By the agent's eye** (39 plain charts, 30 sure drop-base-drops of 72 marked, `labels/eye_dbd_E9.txt` in Git up to `b9177928a`): the base over the pole 0.51 to
12, median 2.0 (the middle half 0.9 to 3.75); its height 11 to 41 % of the drop, median 29 %; 9 to 56 candles, median 18. 23 of the 30
are shorter than the sideways channel's least 27 candles.

Sources: https://bitsgap.com/academy/indicators/supply-and-demand-zones ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/rectangle ;
https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-patterns/measured-move-bearish ;
https://www.webull.com/help/faq/10647-Symmetrical-Continuation-Triangle-Bearish ;
https://www.luxalgo.com/library/concept/measured-move-up-down/ ;
https://dhan.co/blog/technical-analysis/bearish-rectangle-pattern.md
