# The final test (EXEC-CHART-PATTERNS step 1.12): one reading of the locked period

Read once on 2026-12-17 (the user: "Go uji akhir", CP48) with the engine at commit `e7deee55` (profile v0; records at
`24b4f7d5`), on the final-test sets of the three datasets (breakouts from 2025-01-01 to the snapshots' last session,
2026-12-14): `replay.ts --profile v0 --final-test`, then `measure_matched.py --mode market --final-test` (20 matched
random entries a breakout: the same bar in other stocks, distances in ATR; seed 11), then `final_claims.py`. The ten
claims and the rule were fixed in `final_test_claims.json` before the reading (commit `b574428c`, CP47: "Daftar panjang").
A change of the engine or of the claims after this reading makes the period training data: it cannot be read again as
proof. The three datasets cover the same stocks and overlapping months: they are not three independent proofs.

## The claims

Result: 8 hold, 1 fails (K4), 1 is not readable (K9). Excess in points, with its 90% range.

| klaim | idx_1d_300 | idx_4h_200 | idx_1h_300 | putusan |
|---|---|---|---|---|
| K1 Rectangle turun di atas titik masuk acak | ya: +4.6 (-4.2..+13.5), n 36 | ya: +9.8 (+2.1..+17.5), n 56 | ya: +2.9 (-1.2..+7.0), n 276 | HOLDS |
| K2 Support breakdown di atas titik masuk acak | ya: +4.9 (+1.9..+7.9), n 526 | ya: +6.1 (+3.6..+8.6), n 735 | ya: +2.2 (+0.7..+3.6), n 2313 | HOLDS |
| K3 Resistance breakout di atas titik masuk acak | ya: +0.4 (-2.7..+3.4), n 601 | ya: +2.0 (-0.5..+4.4), n 866 | ya: +0.8 (-0.6..+2.1), n 2607 | HOLDS |
| K4 Flag dan pennant naik bertanda volume menyusut lebih baik daripada yang tidak bertanda | tidak: -4.0 (n 53) vs +3.1 (n 67) | ya: +4.9 (n 100) vs -1.6 (n 104) | tidak: -0.3 (n 324) vs +0.4 (n 270) | FAILS |
| K5 Semua pola digabung tidak di bawah titik masuk acak | ya: +1.8 (+1.0..+2.6), n 6578 | ya: +2.7 (+2.1..+3.4), n 10077 | ya: +1.2 (+0.8..+1.5), n 38938 | HOLDS |
| K6 Pecahan sideway tanpa tanda lower timeframe lebih baik daripada yang bertanda | tidak: +0.7 (n 377) vs +3.4 (n 750) | ya: +4.9 (n 619) vs +3.2 (n 982) | ya: +2.4 (n 2177) vs +0.6 (n 2743) | HOLDS |
| K7 Pola bearish digabung (tanpa rectangle turun dan support breakdown) tidak di bawah titik masuk acak | ya: +1.6 (+0.6..+2.6), n 2591 | ya: +3.1 (+2.2..+4.0), n 4304 | ya: +2.0 (+1.5..+2.4), n 17082 | HOLDS |
| K8 Cup and handle di bawah titik masuk acak | ya: -2.6 (-12.5..+7.4), n 63 | tidak: +0.6 (-6.0..+7.1), n 101 | ya: -0.3 (-4.0..+3.3), n 423 | HOLDS |
| K9 Ascending triangle naik di bawah titik masuk acak | tidak terbaca: n 16 | tidak terbaca: n 25 | ya: -8.9 (-15.1..-2.6), n 160 | NOT READABLE |
| K10 Inverse head and shoulders di bawah titik masuk acak | ya: -5.5 (-17.7..+6.7), n 43 | ya: -2.7 (-11.4..+6.1), n 53 | ya: -2.0 (-6.2..+2.2), n 273 | HOLDS |

The same claims on the training sets (in sample, where they were chosen; the same code, the same day):

| klaim | idx_1d_300 | idx_4h_200 | idx_1h_300 | putusan |
|---|---|---|---|---|
| K1 Rectangle turun di atas titik masuk acak | ya: +11.3 (+4.0..+18.6), n 103 | ya: +6.5 (-0.1..+13.0), n 122 | ya: +8.6 (+4.4..+12.9), n 297 | HOLDS |
| K2 Support breakdown di atas titik masuk acak | ya: +4.0 (+2.1..+5.9), n 1630 | ya: +5.6 (+3.7..+7.5), n 1656 | ya: +3.4 (+1.8..+5.0), n 2263 | HOLDS |
| K3 Resistance breakout di atas titik masuk acak | ya: +3.7 (+1.9..+5.5), n 1721 | ya: +1.3 (-0.5..+3.1), n 1835 | ya: +3.7 (+2.3..+5.1), n 2529 | HOLDS |
| K4 Flag dan pennant naik bertanda volume menyusut lebih baik daripada yang tidak bertanda | ya: +3.4 (n 175) vs -4.2 (n 208) | ya: -0.3 (n 190) vs -7.5 (n 223) | ya: +4.9 (n 285) vs -3.3 (n 188) | HOLDS |
| K5 Semua pola digabung tidak di bawah titik masuk acak | ya: +0.9 (+0.5..+1.4), n 18890 | ya: +1.0 (+0.5..+1.5), n 20900 | ya: +2.0 (+1.6..+2.4), n 33284 | HOLDS |
| K6 Pecahan sideway tanpa tanda lower timeframe lebih baik daripada yang bertanda | ya: +5.0 (n 1276) vs +3.2 (n 2075) | ya: +4.2 (n 1308) vs +2.8 (n 2183) | ya: +4.0 (n 2189) vs +3.2 (n 2603) | HOLDS |
| K7 Pola bearish digabung (tanpa rectangle turun dan support breakdown) tidak di bawah titik masuk acak | ya: +1.5 (+0.9..+2.2), n 7373 | ya: +1.9 (+1.3..+2.6), n 7939 | ya: +2.4 (+1.8..+3.0), n 13689 | HOLDS |
| K8 Cup and handle di bawah titik masuk acak | ya: -8.0 (-13.3..-2.6), n 195 | ya: -5.1 (-10.0..-0.2), n 237 | tidak: +6.4 (+2.6..+10.2), n 406 | HOLDS |
| K9 Ascending triangle naik di bawah titik masuk acak | ya: -8.5 (-18.5..+1.5), n 62 | ya: -9.3 (-18.8..+0.2), n 65 | tidak: +2.6 (-3.5..+8.6), n 158 | HOLDS |
| K10 Inverse head and shoulders di bawah titik masuk acak | ya: -1.3 (-8.9..+6.3), n 98 | ya: -10.2 (-16.9..-3.6), n 113 | ya: -0.4 (-6.2..+5.4), n 159 | HOLDS |

Reading notes: K3 and K8 hold by the rule, but every range of theirs includes 0; K1's does on daily and 1h. K4 fails:
the volume mark does not separate bullish flags and pennants outside the training period (daily and 1h reversed, 4h
as in training). K9 has under 30 daily and 4h breakouts with an outcome.

## Every type (not claimed, shown as measured)

The build column holds everything (no split inside the final-test set); the check and mark columns do not apply.

### idx_1d_300 (flag-v0-uncalibrated, FINAL-TEST set, one reading, build before 2099-01-01, check from it); 8501 breakouts, 20 matched entries each, mode market, seed 11; 127 left out (target already passed at the close)

| type | breakouts | reach | matched | excess, points (90% range) | build | check | result above matched (90% range) | mark |
|---|---|---|---|---|---|---|---|---|
| ascending_triangle_down | 43 | 37.5% | 23.5% | +14.0 (+2.4..+25.6) | +14.0 | n < 30 | -0.33% (-5.75..+5.09) | ~ |
| ascending_triangle_up | 19 | n < 30 | | | | | | |
| bearish_flag | 93 | 6.2% | 8.2% | -2.0 (-7.1..+3.0) | -2.0 | n < 30 | +1.25% (-1.02..+3.51) | ~ |
| bearish_pennant | 113 | 9.3% | 10.4% | -1.1 (-6.4..+4.2) | -1.1 | n < 30 | -1.22% (-3.09..+0.65) | ~ |
| bearish_tight_flag | 959 | 11.3% | 9.2% | +2.1 (+0.4..+3.8) | +2.1 | n < 30 | +0.42% (-0.20..+1.03) | ~ |
| bullish_flag | 61 | 25.5% | 30.2% | -4.8 (-13.9..+4.4) | -4.8 | n < 30 | -0.49% (-4.20..+3.22) | ~ |
| bullish_pennant | 73 | 33.8% | 29.9% | +4.0 (-4.6..+12.6) | +4.0 | n < 30 | +1.85% (-2.36..+6.05) | ~ |
| bullish_tight_flag | 692 | 23.7% | 20.9% | +2.8 (+0.2..+5.5) | +2.8 | n < 30 | +2.12% (+0.98..+3.26) | ~ |
| continuation_down | 1410 | 21.5% | 20.4% | +1.1 (-0.7..+3.0) | +1.1 | n < 30 | -0.41% (-1.16..+0.33) | ~ |
| continuation_up | 1280 | 51.2% | 46.4% | +4.8 (+2.5..+7.0) | +4.8 | n < 30 | +2.64% (+1.66..+3.61) | ~ |
| cup_and_handle | 73 | 38.1% | 40.7% | -2.6 (-12.5..+7.4) | -2.6 | n < 30 | +0.51% (-3.66..+4.67) | ~ |
| cup_breakout | 116 | 41.2% | 33.2% | +7.9 (-0.1..+16.0) | +7.9 | n < 30 | +4.98% (+1.73..+8.22) | ~ |
| cup_short_handle | 40 | 45.7% | 44.5% | +1.2 (-12.4..+14.8) | +1.2 | n < 30 | +0.97% (-2.79..+4.74) | ~ |
| descending_triangle_down | 45 | n < 30 | | | | | | |
| descending_triangle_up | 65 | 27.1% | 32.4% | -5.4 (-15.4..+4.7) | -5.4 | n < 30 | -5.14% (-8.55..-1.73) | ~ |
| double_bottom | 23 | n < 30 | | | | | | |
| double_top | 19 | n < 30 | | | | | | |
| drop_base_drop | 424 | 19.7% | 18.2% | +1.5 (-1.9..+4.9) | +1.5 | n < 30 | -1.81% (-3.22..-0.40) | ~ |
| drop_base_rally | 330 | 42.6% | 45.0% | -2.4 (-6.8..+1.9) | -2.4 | n < 30 | -0.87% (-2.78..+1.05) | ~ |
| falling_wedge | 201 | 32.2% | 35.9% | -3.7 (-9.7..+2.4) | -3.7 | n < 30 | -2.06% (-4.40..+0.28) | ~ |
| head_and_shoulders | 35 | n < 30 | | | | | | |
| inverse_head_and_shoulders | 53 | 37.2% | 42.7% | -5.5 (-17.7..+6.7) | -5.5 | n < 30 | +0.63% (-3.43..+4.70) | ~ |
| inverted_cup_and_handle | 83 | 18.0% | 13.4% | +4.6 (-2.5..+11.7) | +4.6 | n < 30 | +1.08% (-1.74..+3.89) | ~ |
| inverted_cup_breakout | 109 | 16.3% | 9.9% | +6.3 (+0.2..+12.4) | +6.3 | n < 30 | +2.04% (-0.33..+4.41) | ~ |
| inverted_cup_short_handle | 32 | n < 30 | | | | | | |
| rally_base_drop | 162 | 39.5% | 39.8% | -0.3 (-5.5..+4.9) | -0.3 | n < 30 | -0.18% (-2.33..+1.97) | ~ |
| rally_base_rally | 317 | 47.2% | 50.5% | -3.3 (-8.5..+1.8) | -3.3 | n < 30 | +0.65% (-1.58..+2.88) | ~ |
| rectangle_down | 60 | 47.2% | 42.6% | +4.6 (-4.2..+13.5) | +4.6 | n < 30 | +1.18% (-2.66..+5.03) | ~ |
| rectangle_up | 40 | 81.8% | 72.4% | +9.4 (-1.7..+20.5) | +9.4 | n < 30 | +3.83% (-0.04..+7.70) | ~ |
| resistance_breakout | 646 | 67.2% | 66.8% | +0.4 (-2.7..+3.4) | +0.4 | n < 30 | -0.05% (-0.77..+0.67) | ~ |
| rising_wedge | 113 | 33.8% | 31.9% | +1.8 (-5.4..+9.0) | +1.8 | n < 30 | +1.89% (-0.58..+4.37) | ~ |
| support_breakdown | 586 | 63.1% | 58.2% | +4.9 (+1.9..+7.9) | +4.9 | n < 30 | +0.87% (+0.01..+1.72) | ~ |
| symmetrical_triangle_down | 101 | 24.2% | 28.9% | -4.6 (-12.0..+2.7) | -4.6 | n < 30 | +1.16% (-1.53..+3.84) | ~ |
| symmetrical_triangle_up | 84 | 41.2% | 45.7% | -4.6 (-13.9..+4.7) | -4.6 | n < 30 | -1.58% (-4.66..+1.50) | ~ |
| triple_bottom | 1 | n < 30 | | | | | | |
| ALL | 8501 | 36.7% | 34.9% | +1.8 (+1.0..+2.6) | +1.8 | n < 30 | +0.58% (+0.27..+0.89) | ~ |

### idx_4h_200 (flag-v0-uncalibrated, FINAL-TEST set, one reading, build before 2099-01-01, check from it); 13125 breakouts, 20 matched entries each, mode market, seed 11; 145 left out (target already passed at the close)

| type | breakouts | reach | matched | excess, points (90% range) | build | check | result above matched (90% range) | mark |
|---|---|---|---|---|---|---|---|---|
| ascending_triangle_down | 86 | 32.8% | 33.2% | -0.4 (-8.3..+7.6) | -0.4 | n < 30 | +1.92% (+0.12..+3.71) | ~ |
| ascending_triangle_up | 31 | n < 30 | | | | | | |
| bearish_flag | 154 | 20.2% | 20.0% | +0.2 (-5.3..+5.7) | +0.2 | n < 30 | -0.08% (-1.58..+1.41) | ~ |
| bearish_pennant | 184 | 16.3% | 17.3% | -1.0 (-5.3..+3.3) | -1.0 | n < 30 | -0.19% (-1.56..+1.18) | ~ |
| bearish_tight_flag | 1455 | 17.1% | 15.4% | +1.7 (+0.2..+3.1) | +1.7 | n < 30 | +0.09% (-0.33..+0.51) | ~ |
| bullish_flag | 93 | 20.7% | 19.8% | +1.0 (-5.8..+7.7) | +1.0 | n < 30 | +0.29% (-1.76..+2.33) | ~ |
| bullish_pennant | 144 | 27.9% | 25.9% | +2.0 (-4.3..+8.2) | +2.0 | n < 30 | +1.55% (-0.49..+3.60) | ~ |
| bullish_tight_flag | 1130 | 20.1% | 18.3% | +1.8 (-0.2..+3.8) | +1.8 | n < 30 | +0.53% (-0.05..+1.11) | ~ |
| continuation_down | 2212 | 37.4% | 32.9% | +4.5 (+2.9..+6.1) | +4.5 | n < 30 | +0.62% (+0.15..+1.08) | ~ |
| continuation_up | 1854 | 45.8% | 42.1% | +3.6 (+1.7..+5.5) | +3.6 | n < 30 | +1.28% (+0.73..+1.83) | ~ |
| cup_and_handle | 121 | 34.7% | 34.1% | +0.6 (-6.0..+7.1) | +0.6 | n < 30 | -0.39% (-2.42..+1.64) | ~ |
| cup_breakout | 153 | 34.7% | 35.2% | -0.5 (-7.1..+6.1) | -0.5 | n < 30 | +1.06% (-0.72..+2.84) | ~ |
| cup_short_handle | 50 | 53.3% | 45.4% | +7.9 (-2.9..+18.8) | +7.9 | n < 30 | +3.20% (+0.62..+5.79) | ~ |
| descending_triangle_down | 59 | 33.3% | 38.2% | -4.8 (-14.2..+4.5) | -4.8 | n < 30 | +2.02% (-0.54..+4.59) | ~ |
| descending_triangle_up | 69 | 30.8% | 32.3% | -1.6 (-11.7..+8.6) | -1.6 | n < 30 | -2.02% (-4.76..+0.73) | ~ |
| double_bottom | 43 | n < 30 | | | | | | |
| double_top | 39 | n < 30 | | | | | | |
| drop_base_drop | 749 | 40.0% | 36.2% | +3.9 (+1.0..+6.7) | +3.9 | n < 30 | +0.36% (-0.45..+1.17) | ~ |
| drop_base_rally | 437 | 37.2% | 42.2% | -5.0 (-8.5..-1.4) | -5.0 | n < 30 | -1.51% (-2.56..-0.46) | ~ |
| falling_wedge | 241 | 28.4% | 30.7% | -2.3 (-7.0..+2.4) | -2.3 | n < 30 | -0.34% (-1.73..+1.06) | ~ |
| head_and_shoulders | 76 | 36.1% | 36.5% | -0.4 (-7.6..+6.8) | -0.4 | n < 30 | +0.96% (-1.09..+3.02) | ~ |
| inverse_head_and_shoulders | 65 | 37.7% | 40.4% | -2.7 (-11.4..+6.1) | -2.7 | n < 30 | +0.25% (-2.19..+2.69) | ~ |
| inverted_cup_and_handle | 184 | 36.0% | 31.1% | +4.9 (-0.2..+9.9) | +4.9 | n < 30 | +1.01% (-0.34..+2.35) | ~ |
| inverted_cup_breakout | 164 | 37.7% | 30.3% | +7.3 (+1.7..+13.0) | +7.3 | n < 30 | +1.34% (-0.32..+3.01) | ~ |
| inverted_cup_short_handle | 93 | 45.3% | 35.7% | +9.6 (+2.6..+16.7) | +9.6 | n < 30 | +3.89% (+1.87..+5.91) | ~ |
| rally_base_drop | 316 | 49.8% | 47.3% | +2.5 (-1.9..+6.8) | +2.5 | n < 30 | +1.63% (+0.50..+2.75) | ~ |
| rally_base_rally | 520 | 44.6% | 40.4% | +4.2 (+0.4..+8.0) | +4.2 | n < 30 | +2.11% (+1.03..+3.19) | ~ |
| rectangle_down | 86 | 69.6% | 59.8% | +9.8 (+2.1..+17.5) | +9.8 | n < 30 | +1.60% (-0.39..+3.59) | ~ |
| rectangle_up | 64 | 68.8% | 64.2% | +4.6 (-5.5..+14.6) | +4.6 | n < 30 | +0.14% (-2.32..+2.61) | ~ |
| resistance_breakout | 929 | 68.1% | 66.2% | +2.0 (-0.5..+4.4) | +2.0 | n < 30 | +0.08% (-0.33..+0.50) | ~ |
| rising_wedge | 181 | 32.3% | 33.8% | -1.5 (-7.2..+4.1) | -1.5 | n < 30 | -0.32% (-1.64..+0.99) | ~ |
| support_breakdown | 819 | 70.9% | 64.8% | +6.1 (+3.6..+8.6) | +6.1 | n < 30 | +0.94% (+0.47..+1.41) | ~ |
| symmetrical_triangle_down | 175 | 37.0% | 33.6% | +3.4 (-1.8..+8.5) | +3.4 | n < 30 | +1.05% (-0.27..+2.37) | ~ |
| symmetrical_triangle_up | 145 | 37.4% | 37.9% | -0.5 (-7.5..+6.6) | -0.5 | n < 30 | +0.04% (-1.75..+1.83) | ~ |
| triple_top | 4 | n < 30 | | | | | | |
| ALL | 13125 | 39.9% | 37.2% | +2.7 (+2.1..+3.4) | +2.7 | n < 30 | +0.64% (+0.46..+0.81) | ~ |

### idx_1h_300 (flag-v0-uncalibrated, FINAL-TEST set, one reading, build before 2099-01-01, check from it); 53152 breakouts, 20 matched entries each, mode market, seed 11; 942 left out (target already passed at the close)

| type | breakouts | reach | matched | excess, points (90% range) | build | check | result above matched (90% range) | mark |
|---|---|---|---|---|---|---|---|---|
| ascending_triangle_down | 357 | 33.7% | 30.6% | +3.1 (-0.8..+7.1) | +3.1 | n < 30 | +0.20% (-0.35..+0.75) | ~ |
| ascending_triangle_up | 196 | 41.2% | 50.1% | -8.9 (-15.1..-2.6) | -8.9 | n < 30 | -0.85% (-1.72..+0.02) | ~ |
| bearish_flag | 368 | 21.0% | 18.3% | +2.7 (-0.6..+6.0) | +2.7 | n < 30 | +0.61% (-0.03..+1.25) | ~ |
| bearish_pennant | 438 | 17.3% | 15.7% | +1.5 (-1.4..+4.5) | +1.5 | n < 30 | +0.11% (-0.40..+0.63) | ~ |
| bearish_tight_flag | 5528 | 16.9% | 16.2% | +0.7 (-0.1..+1.5) | +0.7 | n < 30 | -0.09% (-0.23..+0.04) | ~ |
| bullish_flag | 340 | 24.6% | 22.0% | +2.7 (-1.4..+6.7) | +2.7 | n < 30 | +0.67% (+0.01..+1.33) | ~ |
| bullish_pennant | 440 | 21.6% | 23.6% | -2.1 (-5.8..+1.6) | -2.1 | n < 30 | -0.05% (-0.71..+0.60) | ~ |
| bullish_tight_flag | 4890 | 19.2% | 19.1% | +0.1 (-0.8..+1.1) | +0.1 | n < 30 | +0.04% (-0.11..+0.20) | ~ |
| continuation_down | 9618 | 36.7% | 33.8% | +2.9 (+2.1..+3.7) | +2.9 | n < 30 | +0.08% (-0.05..+0.21) | ~ |
| continuation_up | 8134 | 45.0% | 44.0% | +1.0 (+0.0..+1.9) | +1.0 | n < 30 | +0.19% (+0.04..+0.34) | ~ |
| cup_and_handle | 629 | 42.3% | 42.6% | -0.3 (-4.0..+3.3) | -0.3 | n < 30 | -0.12% (-0.63..+0.38) | ~ |
| cup_breakout | 640 | 31.7% | 32.7% | -1.0 (-4.1..+2.1) | -1.0 | n < 30 | -0.29% (-0.77..+0.19) | ~ |
| cup_short_handle | 289 | 44.2% | 38.4% | +5.8 (+0.9..+10.8) | +5.8 | n < 30 | +0.46% (-0.14..+1.05) | ~ |
| descending_triangle_down | 257 | 42.0% | 48.4% | -6.4 (-11.0..-1.8) | -6.4 | n < 30 | -0.70% (-1.38..-0.02) | ~ |
| descending_triangle_up | 434 | 41.7% | 36.0% | +5.7 (+1.7..+9.8) | +5.7 | n < 30 | +0.31% (-0.24..+0.87) | ~ |
| double_bottom | 207 | 66.4% | 61.6% | +4.8 (-1.2..+10.7) | +4.8 | n < 30 | -0.60% (-1.50..+0.31) | ~ |
| double_top | 157 | 70.8% | 69.2% | +1.6 (-6.0..+9.2) | +1.6 | n < 30 | +0.07% (-0.95..+1.10) | ~ |
| drop_base_drop | 3065 | 39.7% | 37.5% | +2.2 (+0.7..+3.7) | +2.2 | n < 30 | -0.02% (-0.26..+0.23) | ~ |
| drop_base_rally | 1540 | 49.7% | 51.6% | -1.9 (-4.0..+0.2) | -1.9 | n < 30 | -0.30% (-0.60..-0.00) | ~ |
| falling_wedge | 1093 | 35.5% | 38.3% | -2.8 (-5.6..-0.1) | -2.8 | n < 30 | -0.28% (-0.65..+0.09) | ~ |
| head_and_shoulders | 236 | 31.9% | 28.7% | +3.2 (-1.8..+8.2) | +3.2 | n < 30 | +0.28% (-0.35..+0.92) | ~ |
| inverse_head_and_shoulders | 342 | 31.5% | 33.5% | -2.0 (-6.2..+2.2) | -2.0 | n < 30 | -0.31% (-0.89..+0.26) | ~ |
| inverted_cup_and_handle | 859 | 34.2% | 32.5% | +1.7 (-1.0..+4.4) | +1.7 | n < 30 | +0.35% (-0.04..+0.74) | ~ |
| inverted_cup_breakout | 699 | 24.4% | 23.1% | +1.3 (-1.3..+4.0) | +1.3 | n < 30 | -0.06% (-0.50..+0.39) | ~ |
| inverted_cup_short_handle | 341 | 39.1% | 34.3% | +4.8 (+0.5..+9.0) | +4.8 | n < 30 | +0.42% (-0.21..+1.04) | ~ |
| rally_base_drop | 1283 | 49.9% | 46.4% | +3.6 (+1.1..+6.0) | +3.6 | n < 30 | +0.43% (+0.10..+0.75) | ~ |
| rally_base_rally | 2348 | 46.7% | 46.1% | +0.5 (-1.3..+2.4) | +0.5 | n < 30 | +0.43% (+0.12..+0.73) | ~ |
| rectangle_down | 423 | 61.2% | 58.3% | +2.9 (-1.2..+7.0) | +2.9 | n < 30 | +0.17% (-0.36..+0.70) | ~ |
| rectangle_up | 363 | 64.9% | 65.4% | -0.6 (-4.8..+3.6) | -0.6 | n < 30 | +0.21% (-0.30..+0.72) | ~ |
| resistance_breakout | 2841 | 70.6% | 69.8% | +0.8 (-0.6..+2.1) | +0.8 | n < 30 | +0.01% (-0.11..+0.14) | ~ |
| rising_wedge | 818 | 34.4% | 34.1% | +0.3 (-2.7..+3.3) | +0.3 | n < 30 | +0.15% (-0.27..+0.57) | ~ |
| support_breakdown | 2570 | 69.8% | 67.7% | +2.2 (+0.7..+3.6) | +2.2 | n < 30 | +0.10% (-0.04..+0.25) | ~ |
| symmetrical_triangle_down | 720 | 35.5% | 34.8% | +0.6 (-2.2..+3.4) | +0.6 | n < 30 | -0.05% (-0.45..+0.36) | ~ |
| symmetrical_triangle_up | 654 | 40.6% | 41.3% | -0.7 (-3.9..+2.6) | -0.7 | n < 30 | +0.27% (-0.18..+0.72) | ~ |
| triple_bottom | 22 | n < 30 | | | | | | |
| triple_top | 13 | n < 30 | | | | | | |
| ALL | 53152 | 39.3% | 38.2% | +1.2 (+0.8..+1.5) | +1.2 | n < 30 | +0.07% (+0.02..+0.13) | ~ |

