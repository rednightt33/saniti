<!-- EXEC-CHART-PATTERNS F1 step 1.10. Written by the calibration analyst (one agent, Fable 5.2 high, read-only, training
set only) on 2026-12-14; kept as written. Item ids (vNNN, sNNN) are those of out/round1/key.json (outside Git).
Checked by the main session the same day, with the engine itself and not the analyst's scripts:
- FLAG_V1_CANDIDATE (config.ts) over the training set: 141 confirmed flags (54 bullish, 87 bearish; reached 19, failed
  93, expired 29); of the 200 judged candidates 26 keep their breakout: 4 of 4 eligible, 12 of 15 disputed, 10 of 181
  not eligible. As the report says.
- Scout marks (judge.ts, strict match): loose 4 of 40, v0 0 of 40, v1 candidate 0 of 40 (generous match: 20, 4, 4).
Not checked by a second party: the error classes read from the verifiers' reasons (section 1.2), the AUC figures, the
prototype of section 5 change 2. The labels are the two verifiers'; the user's own judgement of them (step 1.9) was
not in when this was written. -->

# Full report: calibration analysis of round 1 (flags, training set, loose profile)

Labels are the two verifiers' verdicts, provisional until the user's 41 pictures say whether they are too strict.
VERIFIED = computed by my scripts or seen in the pictures. SUSPECTED = inferred.

Pictures looked at: all 4 eligible and 15 disputed (with lines), 81 not-eligible in 9 themed sheets, the 18 scout windows holding the 20 missed marks. All 400 verifier reasons were read.

Figures are in the engine's view (bullish as is, bearish mirrored). `parallel` = |upper slope - lower slope| x span / width. **`conv`** = (lower_drift - upper_drift) / width_to_pole is the same figure with its sign (+ converging, - diverging); it is derived here, not yet stored.

## 0. The five findings that matter

1. **The engine draws lines through any four alternating pivots; only 53 of 200 candidates are channel-like** (|conv| <= 0.3). 118 converge, 17 diverge, 12 are flat or rise with the pole. `parallelTol` 0.9 lets them all through (`flag.ts:76`). VERIFIED.
2. **Three existing figures separate the verifiers' positives**: rollback, parallel, width_to_pole (numbers in section 2). VERIFIED.
3. **Thresholds alone buy precision and destroy recall.** Engine re-run with FLAG_V1: pool 996 -> 141, labelled 200 -> 26 kept (4/4 eligible, 12/15 disputed, 10/181 not eligible), scout marks found 20 -> 4 of 40. VERIFIED.
4. **Recall is lost in the geometry, not the thresholds** (section 4). VERIFIED.
5. **"Found" overstates recall.** The judge's match (pole end within 6 bars, or spans overlapping by half) counts other structures. Only 4 of 40 marks were found with the scout's pole end (+-2 bars) and a breakout inside the mark (+5 bars); 13 of 40 share the pole end at all. VERIFIED.

## 1. Error classes

### 1.1 By the verifiers' six answers (181 not eligible)

| check failed | both | at least one | figure that separates it (check yes-by-both vs no-by-both, all 200) | kind |
|---|---|---|---|---|
| channel_parallel | 149 | 155 | `parallel` AUC 0.96 (median 0.12 vs 0.56) | threshold + routing rule |
| proportion_ok | 99 | 125 | rollback 0.88, consolidation_bars 0.83, duration_ratio 0.82; together 0.96 (5-fold) | threshold |
| pole_clear | 94 | 128 | existing: pole_atr 0.68, pole_efficiency 0.68; new: prior-swing ratio 0.76, speed 0.73; eight figures together 0.85 | rule / new figures |
| breakout_real | 82 | 99 | breakout_distance_atr 0.94 (median 0.66 vs 0.16) | threshold + rule |
| lines_on_swings | 18 | 35 | none above 0.71, n too small | geometry |
| drift_against_pole | 12 | 23 | upper_drift = 0 and lower_drift > 0.1 (median 0.12) | threshold |

152 of 181 fail two or more checks by both verifiers; 29 fail exactly one (20 of those: channel_parallel alone). VERIFIED.

### 1.2 By mechanism (from the reasons; named by at least one verifier / by both)

| id | class | >=1 | both | examples | engine part | threshold or rule |
|---|---|---|---|---|---|---|
| S1 | consolidation converges: triangle, pennant, wedge | 128 | 118 | v064, v130, v163 | channel lines; `parallel` is unsigned and capped at 0.9 | threshold (conv AUC 0.96) + rule: part is made by the running last low |
| S2 | consolidation diverges | 23 | 18 | v025, v048, v209 | lower line through the first low and a last low that undercut it; two close anchors act as a lever | threshold (conv AUC 0.98) |
| S3 | drifts with the pole (flat top, rising lows) | 10 | 6 | v017, v169, v197 | `flatTol` 0.2 | threshold |
| P1 | gives back about half or more | 74 | 51 | v029, v110, v213 | `maxRollback` 0.62 | threshold (AUC 0.89; median 0.55 vs 0.39) |
| P2 | lasts too long against the pole | 55 | 36 | v009, v145, v060 | `maxConsolBars` 45, `maxDurationRatio` 5 | threshold (consolidation_bars AUC 0.95; median 25 vs 11.5) |
| B1 | breakout not visible: the close only reaches the line | 86 | 54 | v032, v057, v219 | any close beyond the line, buffer 0 (`core.ts:142`) | threshold (AUC 0.92) + rule: a steep line is crossed by price going sideways (v061, v219, v094) |
| L1 | pole slow, multi-leg, starts too early | 66 | 30 | v023, v071, v078 | pole start: skip rule (`flag.ts:24`) and the swing scale | partly threshold (pole_bars AUC 0.89, speed 0.88); start selection is a rule |
| L2 | pole anchored on a freak wick or one spike bar | 34 | 20 | v007, v057, v120 | pole height is wick to wick | rule: new figure (wick share, AUC 0.85 on this class) |
| L3 | pole no bigger than the swings before, or a counter-trend fade | 36 | 16 | v075, v086, v183 | nothing compares the pole with what came before | threshold (pole_atr AUC 0.91; median 3.9 vs 6.7) + new figure |
| L4 | pole of 2 to 6 bars | 12 | 5 | v157, v176, v199 | no minimum | figure exists; n too small |
| G1 | a line floats, or hangs on one wick or candle | 25 | 8 | v018, v052, v099 | two-point lines; upper line always starts at the pole top | geometry; no figure (n = 8) |
| T1 | consolidation of a few bars | 9 | 5 | v056, v083, v218 | no minimum length | figure exists |
| D1 | data: no-range bars, gap pole, tick-sized candles | 6 | 2 | v174, v211, v050 | `maxStillShare` 0.2 over the whole pattern only | rule (guard) |

These counts come from regular expressions over the reasons, spot-checked by reading. SUSPECTED accuracy +-5 items per class.

Three mechanisms behind the classes (VERIFIED in pictures and code):

- **The running last low makes converging lines.** `core.ts:158` sets the last low to the lowest low after the second high "so far". When the breakout comes 1 to 3 bars later, it is just the low of those bars, not a swing.
  - 42 of 200 broke out while the last low was younger than the scale: 37 are parallel-refused (88%, against 73% of the others), median conv 0.71 against 0.31, and only 1 of the 19 positives is among them (v082).
  - 132 of 200 have the last low above the parallel through the first low: 92% parallel-refused against 46%.
- **The pole start is the swing low reachable with up to two skips, not the start of the impulse.** 106 of 200 poles used a skip. "Slow or multi-leg" is named for 50% of them against 21% of the unskipped. But 11 of the 19 positives use a skip. With `maxPoleSkips` 0 on the loose thresholds the engine loses 1 eligible and 4 disputed; on the V1 thresholds it loses 2 of 4 eligible and 10 of 15 disputed (against 3 with skips). The skip must stay; what is missing is a test of the pole it produces.
- **Bearish asymmetry.** pole_clear fails for both verifiers on 62 of 97 bearish against 32 of 84 bullish; L2 is 29 against 5; L1 is 44 against 22. The mirrored rules are symmetric, the market is not: spike bars with long upper wicks start many "down poles", and declines are slower (median 0.39 ATR per bar against 0.49).

### 1.3 Funnel of the loose profile over the training set (`funnel-out.json`, VERIFIED)

- 86,561 proposals; 80,300 refused before a candidate exists: pole_atr 44,437, **pole_top_is_extreme 13,617**, rollback at the first low 11,708, efficiency 7,170.
- 6,261 drafts. Candidates end: 1,107 confirmed (996 after duplicates and the embargo); **1,182 dead at their breakout because a rule failed** (parallel 964, lower_drift 747, channel_open_at_last_bar 302); 431 rollback; 710 failed and 127 expired before a breakout.
- More breakouts are thrown away by the parallel and lower-drift gates than are confirmed.

## 2. What a flag is, measurably

### 2.1 Power

4 eligible and 15 disputed. A threshold chosen on 4 points is not a finding. Three sources, in this order:
1. The verifiers' six answers per item (35 to 97 yes-by-both per check): thresholds come from here, with bootstrap ranges.
2. The 19 eligible-or-disputed: used only to check that a threshold does not cut them.
3. A split by ticker (200 random halves): thresholds learnt on one half, read on the other.

The answers and the verdicts come from the same two verifiers, so source 1 measures their taste consistently, not truth.

### 2.2 Existing figures

| figure | check it explains | Youden threshold [bootstrap 5%..95%] | keeps yes / no at the proposed value | the 19 positives |
|---|---|---|---|---|
| parallel | channel_parallel (35 yes, 153 no) | 0.29 [0.21..0.33] | <= 0.40: 94% / 28% (<= 0.30: 91% / 15%) | 17 of 19 <= 0.38; v202 0.49, v113 0.56 |
| rollback | proportion_ok (71 yes, 101 no) | 0.44 [0.42..0.46] | <= 0.45: 87% / 25% | all <= 0.45 (max v165) |
| consolidation_bars | proportion_ok | 14 [12..14] | <= 25: 100% / 78% | max 25 (v076) |
| duration_ratio | proportion_ok | 0.85 [0.75..1.11] | <= 2.5: 100% / 81% | max 2.4 (v010, v149) |
| width_to_pole | proportion_ok (AUC 0.78) | not bootstrapped | <= 0.40: 94% / 58% | all <= 0.34 |
| breakout_distance_atr | breakout_real (97 yes, 83 no) | 0.35 [0.26..0.46] | >= 0.20: 97% / 37% (>= 0.25: 94% / 30%) | v149 0.13; v202, v112, v124 0.21 to 0.23; two eligible at 0.26 |
| lower_drift | drift_against_pole (177 yes, 12 no) | no-quartiles 0.10 / 0.12 / 0.17 | <= 0.05: 72% / 0% | max 0.04 (v105) |
| pole_atr | L3 class | median 3.9 vs 6.7 | >= 3.5 marks 3 of 16 L3 items, 6 of 164 untagged | eligible v109 3.88, disputed v149 4.05 |
| pole_efficiency, pole_bars | pole_clear | AUC 0.68 / 0.61 | not changed | eligible v041 0.51; four disputed above 25 bars |

- Jury level, 19 against 181: parallel AUC 0.83 [0.74..0.90], rollback 0.82 [0.75..0.89], width 0.82, rvol_at_ref 0.78, last_leg 0.73, upper_drift 0.70; nothing about the pole above 0.66.
- Volume: rvol at the breakout separates (eligible median 1.97 against 1.01); volume_consolidation_to_pole does not (AUC 0.51).
- Split by ticker: thresholds learnt on half the tickers land at rollback 0.44 [0.41..0.48], parallel 0.29 [0.21..0.33], breakout distance 0.35 [0.27..0.46]. On the other half they keep 6% of candidates, of which 14% are eligible and 55% eligible or disputed, and 37% of that half's positives. The gates carry over across stocks; tight values cost two thirds of the positives, hence the looser V1 values.

**Sure:** a verifier-acceptable flag gives back less than about 45% of the pole, is narrower than about 40% of it, has lines whose gap changes by less than about 30 to 40%, and breaks out by a visible 0.2 to 0.35 ATR. **Not sure:** every exact value, and everything about the pole.

### 2.3 New figures needed (causal: bars up to the breakout bar u, view prices; l0, h1, l2, h3, x4 are the anchors)

| figure | definition | evidence on the 200 |
|---|---|---|
| `convergence` | (mD - mU) x (x4 - h1) / wRef, signed | separates S1 (AUC 0.96) and S2 (0.98); needed for routing |
| `last_low_age`, `lower_line_basis` | u - x4; "two lows" when u - x4 >= scale or last_leg >= 1, else "one low" | 42 fresh-low items: 88% parallel-refused, 1 positive |
| `breakout_thrust_atr` | (close[u] - max(close[u-3..u-1])) / ATR[u] | breakout_real AUC 0.87; with the 0.2 buffer, thrust >= 0.2 keeps 93% / 25% (buffer alone 97% / 37%) |
| `pole_speed` | pole_atr / pole_bars | pole_clear AUC 0.73; L1 class 0.88; >= 0.30 keeps 95% / 68% |
| `pole_wick_share` | ((min(open, close) - low) at l0 + (high - max(open, close)) at h1) / P | L2 class AUC 0.85; > 0.30 marks 12 of 21 L2 items, 13 of 164 untagged, 1 positive (v010) |
| `pole_prominence` | P / the largest (highest high - lowest low) over any window of pole_bars + 1 bars inside the 60 bars before l0 | pole_clear AUC 0.76 (median 1.29 vs 0.81); L3 class 0.80 |
| `pole_skips`, `pole_speed_unskipped` | pauses skipped at the pole start; speed of the pole without them | needed to learn a start rule; no label yet |
| `pole_gap_share`, `pole_still_bars` | largest abs(open[x] - close[x-1]) over the pole / P; bars with high = low inside the pole | v174: 0.39 and 2 (an ex-dividend drop read as a pole) |
| `anchor_span_share` | (x4 - l2) / (u - h1) and (h3 - h1) / (u - h1) | lever lines (v209, v048); n too small |

A pole model with eight of these reaches a cross-validated AUC of 0.85 on pole_clear, against 0.75 with the three existing pole figures. The pole is where new figures add most.

## 3. Misrouted shapes

Geometric class from the engine's own lines (converging = conv > 0.3, diverging < -0.3) against what the verifiers wrote. Counts VERIFIED; the last two columns are the estimate.

| shape of the lines | n | eligible / disputed | both verifiers name it | and breakout not refused by both | and pole not refused by both |
|---|---|---|---|---|---|
| channel (flag-like) | 53 | 4 / 9 | - | - | - |
| falling top, flat bottom (triangle) | 36 | 0 / 1 | 30 | 15 | 9 |
| symmetrical triangle, long | 26 | 0 / 0 | 25 | 12 | 9 |
| wedge (both lines against the pole) | 22 | 0 / 1 | 19 | 10 | 5 |
| pennant (symmetrical, short) | 20 | 0 / 0 | 19 | 10 | 4 |
| broadening | 17 | 0 / 1 | 13 | 9 | 6 |
| flat top, rising bottom (triangle) | 14 | 0 / 0 | 12 | 7 | 4 |
| parallel but rising with the pole | 7 | 0 / 0 | 6 | 6 | 3 |
| rectangle | 5 | 0 / 3 | 1 | 1 | 1 |
| **not a channel, total** | **147** | **0 / 6** | **125** | **70** | **41** |

- Estimate: **40 to 70 of the 200 (20 to 35%)**: triangles 22 to 34, wedges 5 to 10, pennants 4 to 10, broadening 6 to 9, rectangle 1. No reversal seen.
- Upper bound 125 (shape named by both). Lower bound 6 to 14: on the plain picture only 14 items got an "other pattern" vote and 6 got two.
- SUSPECTED: nobody judged these as triangles or wedges, and a line through two highs and two lows always has some shape.

## 4. Recall

### 4.1 The 20 marks the loose profile missed (`diag.ts` wraps the engine's own detector; pictures read)

| reason | marks (index in `scout_marks`, window) | count |
|---|---|---|
| R1. No second channel high before the breakout: the next high pivot is above the pole top, refused `pole_top_is_extreme` (`flag.ts:44`; proposals only on a new high pivot, `core.ts:184`) | 0 (s009), 2 (s017), 5 (s031, scale 2), 6 (s043), 10 (s095), 11 (s103), 14 (s115), 18 (s006) | 8 |
| R3. A candidate died at its breakout on `lower_drift` / `parallel` measured with a 1 to 3 bar last low (values 0.25 to 0.59 and 0.98 to 2.30) | 5 (s031, scale 3), 12 (s105), 20 (s014), 26 (s054), 36 (s110), 38 (s116); 25 (s052) also fails no-range bars | 6 to 7 |
| R2. No pivot at the scout's pole end at any scale | 1 (s009), 30 (s066), 32 (s076), 37 (s114) | 4 |
| R4. Pole start: at scale 2 the pole is only the last small leg, at scale 5 it starts 30 bars early | 19 (s008); 13 (s105) is a true rollback of 81% | 2 |

- The scale is not the cause by itself (scales 2 and 3 see the pivots); the four-pivot requirement and the running last low are.
- Marks I would not accept: 2 (range that breaks down), 6 (rises with the pole), 10 (rollback 0.75), 13 (pump and 81% give-back), 19 (25-bar range rising with the pole), 25 (stock at its floor, no trading), 37 (drifts with the pole), 38 (62% give-back).
- Good: 0, 5, 11, 14, 26, 30, 32, 36. Weak but plausible: 1, 12, 18, 20. So about 12 of the 20 are real misses: 5 by R1, 4 to 5 by R3, 3 by R2.
- Of the 17 medium or high confidence marks the loose profile found 5; of the 23 low-confidence marks it found 15. The engine finds mostly what the scouts doubted.

### 4.2 The 16 marks the loose profile found and FLAG_V0 missed (`diag-v0.json`)

- On the anchors the loose profile matched: rollback at the first low above 0.5 in 6, pole_efficiency below 0.55 in 3, lower_drift above 0.1 in 3, pole_atr below 4 in 2, requireDrift in 2, and parallel, pole_bars and running rollback in 1 each. 4 matches were by span overlap on another structure.
- V0's pole thresholds also drop 3 of the 4 eligible (v041 efficiency 0.51, v046 0.55, v109 pole_atr 3.88).

## 5. Proposal for tuning round 2

"Engine run" = the unchanged engine with a profile variant over the training bars (`variants.ts`). "Prototype" = `proto.py`, a standalone sketch that uses final swing lists, not engine code.

**1. FLAG_V1 thresholds** (profile; classes S1, S2, S3, P1, P2, part of B1 and L3)
- Precision, engine run: kept 26 = 4/4 eligible, 12/15 disputed (lost v113, v149, v202), 10/181 not eligible. Strict 2% -> 15% [Wilson 6..34], lenient 9.5% -> 62% [43..78]. Pool 996 -> 141 (54 bullish, 87 bearish).
- Recall: 20 -> 4 by the judge's rule, 4 -> 0 by the strict rule.
- Risk: in-sample; expect lenient precision near 50%. Bearish stays weak: 9 kept, 2 positives.
- Test: a new random sample of V1 candidates on poles not among the 200, with traps and controls.

**2. Channel ends without a pivot** (flag.ts geometry + core proposal trigger; recall R1 and R3, the artefact part of S1)
- (a) The last low anchors the lower line only when it has stood for the scale's bars or undercuts the parallel through the first low; otherwise the lower line is the parallel to the upper line through the lowest low.
- (b) Propose when the first channel low is known (three pivots); the upper line is the running tangent from the pole end over later highs.
- Precision: cannot be estimated without building it. Prototype of (b) with V1-like gates: 3 of 4 eligible on the same bar, 8 of 15 disputed (5 of them earlier), 22 of 181 not eligible; 932 signals in the pool, 699 on poles the engine never confirmed.
- Recall, prototype: 17 of 40 (11 strict), 10 of the 20 missed, 8 of my 12 acceptable misses.
- Risk: volume; earlier, possibly premature breakouts; one-low channels are parallel by construction, so `parallel` cannot police them.
- Test: a sample stratified by `lower_line_basis` and by whether the second high is a pivot, so each stratum gets its own precision.

**3. Breakout** (core rule + flag figure; class B1)
- Buffer 0.2 ATR (already in 1) plus `breakout_thrust_atr` >= 0.2.
- On breakout_real: 97% / 37% -> 93% / 25%. In the engine the buffer moves the breakout to a later bar (170 of 181 not-eligible still confirm), so the later picture is unlabelled.
- Test: re-judge the same candidates at the new bar.

**4. Pole test** (flag.ts propose + profile; classes L1, L2, L3)
- `pole_speed` >= 0.30, `pole_wick_share` <= 0.30; `pole_prominence` and `pole_skips` recorded, gated later.
- On the 26 kept by 1: speed removes 4 not eligible (v057, v071, v132, v177) and loses 2 disputed (v082, v142); wick removes 1 and loses v010. On all 200: speed keeps 144 of 181 not eligible, wick 155.
- Recall: cannot be estimated without building it (14 of the 20 missed marks have poles above 5 ATR in at most 10 bars, so the speed gate should not hurt them).
- Risk: rests on AUC 0.73 to 0.85 only; a changed pole start changes every ratio.

**5. Store signed `convergence` and the shape class** (flag.ts fingerprint): no gate beyond 1; feeds section 3's families.

**6. Data guard** (flag.ts static check; class D1): no no-range bar inside the pole, `pole_gap_share` <= 0.3. Removes v174; n = 1 to 3. Test with a synthetic ex-dividend gap.

**7. Record `anchor_span_share`** (class G1): cannot be estimated, n = 8.

Order: 1 and 3 can be measured at once. 2 should be built in the same round, because 1 alone leaves a detector that finds 4 of 40 marks. 4 to 7 are figures first, gates when round-2 labels exist.

Not proposed:
- `maxPoleSkips` 0 (on V1 thresholds loses 2 of 4 eligible and 7 more disputed) or 1 (loses 2 more disputed).
- `maxPolePause` 0.25 (loses 4 more disputed for 6 not eligible).
- `minPoleEff` (does not separate), `requireDrift` (kills the rectangle-after-pole v149), any rule per direction.

### 5.1 FLAG_V1 (existing keys; everything not listed stays as FLAG_V0_LOOSE)

| key | loose | V0 | V1 | provenance |
|---|---|---|---|---|
| maxRollback | 0.62 | 0.5 | **0.45** | proportion_ok Youden 0.44 [0.42..0.46]; ticker split 0.44 [0.41..0.48]; all 19 positives <= 0.45 |
| parallelTol | 0.9 | 0.5 | **0.40** | channel_parallel Youden 0.29 [0.21..0.33]; 0.40 keeps 94% / 28% and v104 (0.38); lenient on purpose until the user's pictures decide between 0.30 and 0.40 |
| maxWidthRatio | 0.7 | 0.5 | **0.40** | all 19 positives <= 0.34; margin kept |
| flatTol | 0.2 | 0.1 | **0.05** | drift_against_pole no-votes: lower_drift quartiles 0.10 / 0.12 / 0.17; positives max 0.04; engine run: 4 more not eligible gone, no positive. It also cuts rising lower lines of converging shapes, so revisit with change 2 |
| breakoutBufferAtr | 0 | 0 | **0.20** | breakout_real Youden 0.35 [0.26..0.46]; 0.20 keeps 97% / 37%; two eligible sit at 0.26, so not higher |
| maxConsolBars | 45 | 30 | **25** | P2 class median 25 vs 11.5; positives max 25 |
| maxDurationRatio | 5 | 3 | **2.5** | positives max 2.4; keeps 100% / 81% |
| minPoleAtr | 3 | 4 | **3.5** | L3 class median 3.9 vs 6.7; eligible v109 is 3.88, so not 4; weak gate (engine run on loose: 14 not eligible gone, no positive) |
| minPoleEff, maxPoleBars, maxPoleSkips, maxPolePause, containTol, minLastLeg, maxStillShare, requireDrift, scales | | | unchanged | no evidence, or evidence against |

New figures to store: `convergence`, `last_low_age`, `lower_line_basis`, `breakout_thrust_atr`, `pole_speed`, `pole_wick_share`, `pole_prominence`, `pole_skips`, `pole_speed_unskipped`, `pole_gap_share`, `pole_still_bars`, `anchor_span_share`.

Engine run of exactly this profile (`variants-final.json`): 141 confirmed (reached 19, failed 93, expired 29).
- With parallelTol 0.30: 109 confirmed, labelled kept 23 (4 eligible / 11 disputed / 8 not eligible).
- With maxRollback 0.50: 177 confirmed, kept 32 (4 / 12 / 16).

## 6. What cannot be concluded, and what the user's 41 pictures should decide

Cannot be concluded:
- **Any precision figure for FLAG_V1.** 15% strict and 62% lenient are in-sample on 26 items; 12 of the 16 positives are disputed. About 115 of the 141 pool candidates are unlabelled, and with the buffer some confirm on a later bar than the picture judged.
- **Whether the verifiers are right.** 5 of 24 control votes refused clean synthetic flags, four for narrowing or widening lines. To my eye v044 and v085 (parallel 0.28 and 0.30, called wedges) and most of the disputed are flags.
- **Anything about bearish flags**: 0 eligible, 3 disputed of 100.
- **Recall.** 40 unverified marks from two scouts, 23 of low confidence; I would refuse 8 of the 20 missed; the match rule inflates "found".
- **The precision of the three-pivot geometry.** The prototype is not the engine and none of its signals is judged.
- **The pole.** No single figure separates pole_clear above AUC 0.76, and no label says where a pole should have started.
- **Outcomes.** Not used. (15 of the 19 positives failed afterwards; that is not evidence about the shape.)
- **Other timeframes, other markets, the final-test period.**

What the 41 pictures should decide:
1. How parallel is parallel: items with parallel 0.25 to 0.45 (v044, v085, v104, v124, v134, v142).
2. How deep: clean channels with rollback 0.45 to 0.60 (v029, v110, v122, v213, v217).
3. Does a flag need two lows (a visible channel), or is one pullback enough (the scouts' kind: s115, s054, s076)? This decides whether change 2 is a flag rule or belongs to the pennant family.
4. Is a slow or stepped pole a pole (v142, v076, v113, v202)? Is a short flat range after a sharp move a flag (v149, v010)?
5. Is a close 0.1 to 0.25 ATR beyond the line a breakout (v105, v112, v124)?
6. Is the verifiers' "not eligible" trustworthy enough to tune on: the user's agreement rate with them on the 41, per check if possible.
