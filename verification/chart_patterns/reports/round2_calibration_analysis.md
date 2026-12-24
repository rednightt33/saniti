<!-- EXEC-CHART-PATTERNS, the combined round (round 2). Written by the calibration analyst (one agent, Fable 5.2 high,
read-only, training set only) on 2026-12-15; kept as written. Item ids (wNNN, sNNN) are those of out/round2/key.json
(outside Git). Not checked by a second party: its counts and its prototype re-runs are its own, in-sample; nothing of it
is adopted until the user decides (EXEC.md, pending decisions). -->

# Round 2 calibration analysis (training set only)

Read-only on the repository. Bars cut before 2025-01-01. Engine re-runs used a scratch copy with prototype rules. Scripts and outputs: `/tmp/claude-0/s/919759618873/scratchpad/analyst2/` (`run.ts`, `recall.ts`, `diag.ts`, `eng/`). No stored memory used.

Pictures seen: all 48 cups, 30 triples, 12 wedges, 12 triangles, 6 rectangles, all 59 loose-missed scout windows. VERIFIED = computed or seen; SUSPECTED = inferred. All fix figures are in-sample.

## 0. Headlines
1. **A close just past the line is not an error for the user** (VERIFIED). Both verifiers refused the breakout on 12 user-seen candidates; the user accepted 10 (the 2 refused are cups). Under 0.2 ATR the user accepted 18 of 20, while a verifier refuses 128 of 182 such candidates.
2. **The user's 6 "No"** are 4 cups, 1 triple, 1 tight flag (VERIFIED).
3. **Triples are mostly doubles** the five-point reading outranks (`reversal.ts:195`).
4. **Rectangle recall is lost in geometry and in the size unit**, not in thresholds (section 4).

## 1. Error classes (not eligible + disputed)

**Triple** (48 loose: 14 / 15 / 19; user 1 Y of 6). Counts on the 34, overlapping, VERIFIED:

| Class | n | Examples | Engine part | Kind |
|---|---|---|---|---|
| Two extremes one cluster or uneven spacing | 20 | w464, w260, w397 | `reversal.ts:145` checks only the last two | rule |
| No trend into it (`prior_trend` < 2) | 21 | w054, w480, w700 | `minPriorTrend` 1.2 | threshold |
| Middle extreme beyond both others | 10 | w258, w203, w480 | no rule | rule + route to double |
| Extremes unequal (spread > 0.20) | 12 | w338, w370, w658 | `extremumTol` 0.25 | threshold |
| Breakout over one width after the last extreme | 5 | w054, w606, w637 | no rule | rule |

Both refuse: w460. The user is stricter than the verifiers: w085 and w145 (eligible) got "unsure".

**Cup** (24 strict cups 7 / 10 / 7; 24 loose inverted 4 / 6 / 14; user 1 Y, 1 R, 4 N; all agree with the verifiers except w313). VERIFIED:

| Class | Cups (of 17) | Inverted (of 20) | Examples | Engine part |
|---|---|---|---|---|
| Bowl not round: W, M, spike, inverted V | 9 (R² < 0.55) | 14 (R² < 0.7) | w171, w526, w183 | `cup_fill` (`cup.ts:47`) does not see it |
| Left lip is a lower high inside a decline | 5 | 6 | w251, w080, w006 | `cup.ts:28-35` takes the nearest high at the right lip's level |
| Handle of 1 to 4 bars | 6 | 5 | w308, w068 | no minimum |
| Lip on one wick | 2 | 1 | w171, w019 | pivots are wick extremes |

All need rules or a new figure.

**Wedge** (12 / 16 / 20; user 6 of 6 Y).
- Five-point wedge whose first low precedes the peak (a rally and its fall): 18 of 36 (w159, w331, w675). `consolidation.ts:81`. Rule.
- **The user accepted both she saw (w016, w474)**, so not yet an error by her standard.
- Four-point wedges: 6 / 3 / 1; five-point: 6 / 13 / 19 (VERIFIED).
- Marginal breakout: verifier-only.

**Tight flag** (19 / 15 / 14; user 5 Y, 1 N).
- Breakout only on the line: 21 of 29, 8 disputed for it alone; the user accepted 3 of 3. Verifier-only.
- Pullback long or multi-swing: 7 (w179, w519, w196). `tightflag.ts:80` uses the flag's cap of 30 bars. Threshold.
- Pole is a rebound or a faded spike: 11 (w701 user N, w455, w599); the user accepted w291. Existing figures do not separate it.

**Rectangle** (19 / 16 / 13; user 4 Y, 2 R).
- Lines not level over the drawn length: converging 9 (w694, w244, w507), diverging 6 (w368, w274), channel 7 (w728, w504, w180). `flatTol` is measured between anchors (`consolidation.ts:45-51`); lines are drawn up to 2.5 times further.
- **The user accepted 3 of 3 (w214, w241, w530)** and doubted two eligible ones. Verifier-only so far.

**Triangle** (56 / 52 / 36; user 16 of 18).
- Ascending or descending whose "level" line leans: named by both verifiers on 33 of 62 (w001, w327, w683). Level-line drift under 0.05 of width: 2 of 28 not eligible; 0.11 to 0.15: 17 of 32.
- The user accepted 3 of 3 (w280, w477, w709): a naming error, not a detection error. Symmetrical: 22 / 23 / 3.

**Brief**
- Flag: 5 of 6 not eligible have a pole that fades a one-bar spike or starts on a gap or wick (w384, w586, w597); n = 6.
- Pennant: 14 of 21 are breakout disputes; user 6 of 6.
- Double: wick anchors named on 16 of 18; user 6 of 6.
- Head and shoulders: unequal shoulders named on 17 of 24; user 6 of 6, including not-eligible w096.
- Base: nothing proposed.

## 2. Figures
- **Existing, working:** triple `prior_trend` AUC 0.90 (median 2.6 vs 1.5; 14 vs 19) and `time_symmetry` 0.72; rectangle and wedge `points`; `breakout_distance_atr` 0.64 to 0.90 everywhere (verifiers' taste only).
- **Existing, not working:** `cup_fill` (cups 0.18, inverted 0.73); triple `height_atr` runs the wrong way (0.27): eligible triples are small (median 3.5 ATR), so strict `minHeightAtr` 4 cuts them.
- **New, needed:**
  - cup: parabola R² on closes (0.71 / 0.88), left-lip overhang, handle bars;
  - triple: smallest gap between extremes, middle against the outer two;
  - wedge: first high against the highs before the first low (0.75);
  - rectangle: convergence and mid-line drift over the whole length;
  - double: anchor wick share (0.83, 7 negatives).

## 3. Misrouted shapes
Counts from the verifiers' reasons by keyword, spot-checked (SUSPECTED ±3); "both" = named by both.

| From → to | Count |
|---|---|
| Ascending/descending triangle → symmetrical | 33 both |
| Triple → double | 10 (3 both); the engine itself gives a double for 16 of 48 once the triple is refused (VERIFIED) |
| Rectangle → triangle | 8 (2 both) |
| Rectangle → flag or channel | 5 (4 both) |
| Rectangle → broadening | 4 (3 both) |
| Triangle → double / rectangle / wedge | 5 / 5 / 4 |
| Wedge → flag or channel | 4 |
| Triple → head and shoulders | 3 |
| Tight flag → flag or rectangle | 3 |
| Cup → double top (M) | 2 |

## 4. Recall
The judge's rule reproduced: strict 8 found (exact), loose 29 against the recorded 28.

**37 loose-missed rectangles** (VERIFIED by engine diagnostics):
- 20 under the size floor: 12 with a whole range under 2.5 ATR at the mark's first bar, 8 with inner swings under it. The ATR there is inflated by the move before the shelf.
- 13 with no two highs and two lows giving level lines (flat shelves, drift).
- 3 refused at their breakout (`last_low_stood`, `shape_holds`); 1 expired.
- 18 hold an engine base or flag pattern in the same place.

**Thresholds do not fix it** (VERIFIED, strict):

| Change | Marks found of 48 | Rectangle breakouts |
|---|---|---|
| Today | 4 | 335 |
| `minHeightAtr` 1.5 | 7 | 590 |
| plus `flatTol` 0.2 | 12 | 1,056 |
| Every loose value | 18 | 2,251 |

**Other 22 misses:** double 9 (`bottoms_alike` at the breakout 6, `prior_trend` 2, first bottom not the extreme 1); flag 8 (pole under the ATR floor 6); triple 2 (`prior_trend`); head and shoulders 2; wedge 1 (size).

**My own reading of the 59:** I would not accept 29 (25 rectangles: flat lines, tick-sized bars, bases), accept 14 clearly, 16 weakly. The scouts' "rectangle" is mostly a tight shelf, not a two-touch range.

## 5. Proposal, in priority order

**1. Triple** (`reversal.ts` gates). Every adjacent pair of extremes at least `minSeparation` apart; spacing symmetry at least 0.4; middle not beyond both others by more than 0.05 height; breakout within one width; `prior_trend` at least 2.
- Measured on loose: 318 → 68 triples. Labelled kept 10 / 4 / 1 of 14 / 15 / 19 (29% → 67%); 16 reappear as doubles (+91 doubles in all).
- Risk: the two kept triples the user saw are both "unsure" and her one Yes (w152) is dropped, so her standard is unconfirmed. Strict separation 10 and tolerance 0.15 leave 22 triples.
- Not covered: the wide W (first and third low, middle higher) as a double needs a new proposal form.

**2. Cup** (`cup.ts`). Left lip at most 0.4 depth below the highest high of the lookback; bowl R² at least 0.55; lip wick at most 0.25 depth.
- Measured on strict: 103 → 54 cups. Labelled kept 7 / 3 / 3 of 7 / 10 / 7 (29% → 54%).
- Handle of at least 5 bars is the only rule that drops user-refused w308, but it costs eligible w296: ask.
- Inverted cup: R² at least 0.7 keeps 4 / 1 / 5 of 4 / 6 / 14 (loose 272 → 115). Strict has 6 breakouts in all: decide whether it is a product.
- Risk: overhang 0.3 would sit 0.01 above the user's one accepted cup (w401).

**3. Wedge** (`consolidation.ts`). Five-point wedge refused when its first high is a new high against the bars before the first low.
- Measured: 850 → 505. Labelled kept 11 / 9 / 9 of 12 / 16 / 20 (25% → 38%).
- **Conflict:** it drops w016 and w474, both accepted by the user. Ask before building.

**4. Tight flag.** Own cap of 10 bars: 4,085 → 3,316; drops 1 / 2 / 6. No pole rule: nothing separates it.

**5. Rectangle.**
- Precision: "level over the whole length" (width change at most 20%, mid-line drift at most 0.16) keeps 12 / 13 / 2 of 19 / 16 / 13. As a textbook mark only: the user accepts what it drops.
- Recall: a range detector on closes, or size against ATR inside the range. Cannot be estimated without building it.

**6. Triangle naming.** `levelTol` 0.07 beside `flatTol`: counts unchanged (2,247 → 2,230), rectangles untouched; 23 not eligible, 8 disputed and 6 eligible become symmetrical. Side effect: 143 more wedges unless a line leaning away keeps its name.

**7. Breakout.** No buffer; `breakout_distance_atr` at least 0.2 as a textbook mark for every family.

## 6. Not concluded; pictures to ask the user
- Whether any triple is a triple for the user (1 Yes of 6). Ask w020, w118, w357, w294, w686, and w560, w608 (eligible, rerouted to double).
- Which triple carried "harusnya double bottom": not recorded; w258 fits.
- Cup handle length and the six unseen eligible cups: w245, w257, w296, w407, w501, w603, with w068, w061.
- Wedge that starts with a rally: w159, w331, w675, w079, w371, w589.
- Rectangle levelness: w694, w244 (converging), w368, w274 (diverging), w728, w504 (channel).
- Scout shelves, rectangle or base: windows s017, s039, s126, s139.
- Inverted cups: w288, w448, w632.
- The loose profile is the only evidence for triples and inverted cups; nothing here measures strict-profile recall after the fixes, and the doubles gained from refused triples are unjudged.
