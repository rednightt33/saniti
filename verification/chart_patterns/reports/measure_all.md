# Every pattern type against random entries (training sets, in sample)

Written by `measure_all.py` on 2026-12-17 (CP40, the user: "Ukur ulang semua pola") from candidates files replayed that day with the engine
at commit a3ee9311 (profile v0; the same detections as e30c8445, the `volumeDriesUp` mark added, CP43): after the band poles, the long bases, the lowered cup limits and the three cup names, the sideways channel
family, the pole's far start and the Rally-Base-Drop mark. It replaces the tables of 2026-12-15 (in Git history).
The columns are explained in the script's header. The three datasets cover the same stocks and overlapping years (daily 2018-2024, 4h 2020-2024,
1h 2023-2024): they are not three independent proofs. About 35 types and 18 mark rows are read three times: a few marks arise by chance.
The random entry has no drift; the market's own drift is not taken out. A quality mark (`textbook`, `lowerTimeframe`) was set by the user's
eye on shape, not by results. Nothing here is the final test; nothing dated from 2025-01-01 was read.

### idx_1d_300 (flag-v0-uncalibrated, training set, build before 2022-01-01, check from it); 25939 breakouts, 224 left out (target already passed at the close)

| type | breakouts | reach | random | excess, points (90% range) | build | check | no outcome | mean result | mark |
|---|---|---|---|---|---|---|---|---|---|
| ascending_triangle_down | 135 | 28.1% | 34.9% | -6.8 (-14.3..+0.8) | -7.7 | -6.1 | 34% | -0.14% | ~ |
| ascending_triangle_up | 76 | 44.9% | 44.8% | +0.2 (-9.7..+10.1) | n < 30 | -14.0 | 8% | +2.09% | ~ |
| bearish_flag | 328 | 11.2% | 19.1% | -8.0 (-11.2..-4.8) | -5.3 | -11.1 | 25% | -0.13% | - |
| bearish_pennant | 368 | 12.6% | 20.4% | -7.8 (-11.1..-4.6) | -2.3 | -11.9 | 29% | +0.06% | - |
| bearish_tight_flag | 2735 | 13.4% | 16.4% | -3.0 (-4.2..-1.8) | +1.1 | -6.7 | 16% | +0.38% | ~ |
| bullish_flag | 212 | 23.1% | 23.7% | -0.6 (-5.6..+4.4) | -0.0 | -1.3 | 14% | +0.97% | ~ |
| bullish_pennant | 251 | 26.9% | 23.6% | +3.3 (-1.8..+8.3) | +7.0 | -0.7 | 13% | +2.91% | ~ |
| bullish_tight_flag | 2246 | 19.6% | 18.7% | +0.9 (-0.6..+2.3) | +0.9 | +0.8 | 6% | +0.47% | ~ |
| continuation_down | 4090 | 26.8% | 31.7% | -4.8 (-6.2..-3.5) | +2.1 | -11.3 | 33% | +0.29% | ~ |
| continuation_up | 3835 | 45.3% | 39.5% | +5.8 (+4.4..+7.2) | +9.4 | +2.3 | 18% | +2.33% | + |
| cup_and_handle | 284 | 34.5% | 38.1% | -3.6 (-8.7..+1.5) | -2.6 | -4.5 | 29% | -0.57% | ~ |
| cup_breakout | 374 | 32.1% | 29.5% | +2.6 (-1.3..+6.6) | +8.2 | -2.8 | 11% | +1.02% | ~ |
| cup_short_handle | 119 | 35.8% | 34.7% | +1.2 (-6.2..+8.6) | +3.5 | -1.3 | 9% | +0.39% | ~ |
| descending_triangle_down | 128 | 45.3% | 39.9% | +5.4 (-3.4..+14.3) | -0.1 | +13.5 | 33% | +1.85% | ~ |
| descending_triangle_up | 181 | 41.4% | 34.7% | +6.8 (+0.0..+13.5) | +9.5 | +4.2 | 23% | +1.00% | + |
| double_bottom | 84 | 62.3% | 57.4% | +4.9 (-6.0..+15.8) | n < 30 | +1.8 | 37% | +1.43% | ~ |
| double_top | 64 | 50.0% | 54.1% | -4.1 (-19.2..+10.9) | n < 30 | n < 30 | 53% | +0.52% | ~ |
| drop_base_drop | 1437 | 26.5% | 33.7% | -7.3 (-9.6..-4.9) | +0.8 | -14.7 | 40% | +0.01% | ~ |
| drop_base_rally | 798 | 47.0% | 45.0% | +2.0 (-1.2..+5.2) | +1.8 | +2.2 | 24% | +0.19% | ~ |
| falling_wedge | 474 | 43.5% | 37.3% | +6.2 (+1.8..+10.7) | +6.4 | +6.1 | 32% | +1.83% | + |
| head_and_shoulders | 130 | 29.4% | 31.7% | -2.3 (-9.6..+5.0) | -3.8 | -0.5 | 21% | -0.89% | ~ |
| inverse_head_and_shoulders | 116 | 36.4% | 34.3% | +2.0 (-5.7..+9.8) | +10.5 | -5.0 | 15% | +0.98% | ~ |
| inverted_cup_and_handle | 306 | 26.3% | 30.3% | -4.0 (-9.2..+1.2) | +6.6 | -13.0 | 42% | +2.51% | ~ |
| inverted_cup_breakout | 260 | 20.8% | 22.6% | -1.8 (-6.1..+2.5) | +2.5 | -5.8 | 18% | +0.01% | ~ |
| inverted_cup_short_handle | 127 | 21.4% | 28.2% | -6.8 (-13.3..-0.2) | -3.1 | -9.7 | 23% | -0.60% | - |
| rally_base_drop | 499 | 38.3% | 47.2% | -8.9 (-13.0..-4.8) | -6.0 | -12.0 | 31% | -0.95% | - |
| rally_base_rally | 1061 | 44.2% | 40.3% | +3.9 (+1.2..+6.7) | +7.1 | +0.9 | 22% | +1.73% | + |
| rectangle_down | 201 | 60.2% | 53.4% | +6.7 (-0.5..+14.0) | +10.0 | +4.2 | 41% | +2.97% | ~ |
| rectangle_up | 133 | 63.6% | 56.8% | +6.7 (-0.8..+14.2) | +15.6 | +0.0 | 20% | +1.10% | ~ |
| resistance_breakout | 1959 | 68.6% | 61.9% | +6.7 (+5.0..+8.5) | +7.6 | +6.1 | 7% | +1.18% | + |
| rising_wedge | 376 | 31.2% | 36.9% | -5.7 (-10.2..-1.1) | -7.6 | -4.1 | 30% | -0.48% | - |
| support_breakdown | 2003 | 62.0% | 59.1% | +2.9 (+1.0..+4.8) | +3.6 | +2.3 | 12% | +0.42% | + |
| symmetrical_triangle_down | 298 | 26.7% | 34.8% | -8.0 (-13.2..-2.9) | -7.6 | -8.4 | 32% | -0.48% | - |
| symmetrical_triangle_up | 238 | 45.6% | 37.7% | +7.9 (+2.2..+13.6) | +5.6 | +10.2 | 18% | +2.27% | + |
| triple_bottom | 8 | n < 30 | | | | | | |
| triple_top | 5 | n < 30 | | | | | | |
| ALL | 25939 | 37.0% | 36.5% | +0.5 (+0.0..+1.0) | +3.6 | -2.3 | 21% | +0.82% | ~ |

By quality mark (a mark is never a rule: both rows are reported patterns):

| type, mark | breakouts | reach | random | excess, points (90% range) | build | check | no outcome | mean result | mark |
|---|---|---|---|---|---|---|---|---|---|
| bearish_flag, textbook yes | 87 | 10.4% | 20.2% | -9.8 (-15.6..-3.9) | -6.1 | -14.0 | 22% | -1.51% | - |
| bearish_flag, textbook no | 241 | 11.4% | 18.7% | -7.3 (-11.1..-3.4) | -4.9 | -10.0 | 26% | +0.37% | - |
| bearish_pennant, textbook yes | 120 | 10.8% | 20.2% | -9.4 (-14.6..-4.2) | -2.3 | -13.4 | 31% | +0.50% | - |
| bearish_pennant, textbook no | 248 | 13.4% | 20.5% | -7.1 (-11.2..-3.0) | -2.3 | -11.1 | 27% | -0.15% | - |
| bearish_tight_flag, textbook yes | 1352 | 12.5% | 17.2% | -4.7 (-6.4..-3.1) | -2.2 | -7.1 | 20% | +0.25% | - |
| bearish_tight_flag, textbook no | 1383 | 14.2% | 15.6% | -1.3 (-3.0..+0.3) | +4.2 | -6.5 | 12% | +0.51% | ~ |
| bullish_flag, textbook yes | 67 | 24.1% | 23.9% | +0.2 (-9.4..+9.9) | n < 30 | n < 30 | 13% | +0.60% | ~ |
| bullish_flag, textbook no | 145 | 22.6% | 23.6% | -1.0 (-6.9..+4.9) | -1.8 | -0.1 | 14% | +1.14% | ~ |
| bullish_flag, volumeDriesUp yes | 94 | 23.8% | 22.4% | +1.4 (-6.2..+9.0) | +5.1 | -3.6 | 15% | +0.88% | ~ |
| bullish_flag, volumeDriesUp no | 118 | 22.5% | 24.7% | -2.2 (-8.9..+4.6) | -4.7 | +0.3 | 13% | +1.04% | ~ |
| bullish_pennant, textbook yes | 94 | 25.9% | 24.2% | +1.7 (-6.1..+9.6) | +4.1 | -0.5 | 10% | +2.64% | ~ |
| bullish_pennant, textbook no | 157 | 27.5% | 23.2% | +4.3 (-2.3..+10.8) | +8.6 | -0.7 | 15% | +3.08% | ~ |
| bullish_pennant, volumeDriesUp yes | 115 | 29.4% | 23.0% | +6.4 (-1.1..+14.0) | +13.8 | -1.6 | 10% | +5.04% | ~ |
| bullish_pennant, volumeDriesUp no | 136 | 24.6% | 24.1% | +0.4 (-6.3..+7.1) | +0.7 | +0.2 | 15% | +1.12% | ~ |
| bullish_tight_flag, textbook yes | 974 | 19.3% | 19.7% | -0.4 (-2.6..+1.7) | -0.9 | +0.0 | 9% | +0.52% | ~ |
| bullish_tight_flag, textbook no | 1272 | 19.9% | 18.0% | +1.9 (-0.0..+3.8) | +2.2 | +1.5 | 5% | +0.44% | ~ |
| rally_base_drop, textbook yes | 112 | 39.0% | 48.9% | -9.9 (-20.0..+0.2) | -8.6 | n < 30 | 47% | -1.48% | ~ |
| rally_base_drop, textbook no | 387 | 38.1% | 46.8% | -8.7 (-13.2..-4.2) | -5.4 | -12.2 | 26% | -0.80% | - |
| resistance_breakout, lowerTimeframe yes | 1099 | 66.1% | 62.6% | +3.5 (+1.1..+5.8) | +3.0 | +3.8 | 4% | +0.53% | + |
| resistance_breakout, lowerTimeframe no | 860 | 72.2% | 60.8% | +11.3 (+8.7..+14.0) | +14.2 | +9.1 | 12% | +2.02% | + |
| support_breakdown, lowerTimeframe yes | 1244 | 62.7% | 59.7% | +3.0 (+0.7..+5.3) | +2.7 | +3.3 | 6% | +0.42% | + |
| support_breakdown, lowerTimeframe no | 759 | 60.8% | 58.0% | +2.8 (-0.5..+6.1) | +5.5 | +0.4 | 23% | +0.43% | ~ |

### idx_4h_200 (flag-v0-uncalibrated, training set, build before 2023-01-01, check from it); 28383 breakouts, 236 left out (target already passed at the close)

| type | breakouts | reach | random | excess, points (90% range) | build | check | no outcome | mean result | mark |
|---|---|---|---|---|---|---|---|---|---|
| ascending_triangle_down | 162 | 22.7% | 33.5% | -10.8 (-17.0..-4.6) | -11.0 | -10.6 | 27% | -0.52% | - |
| ascending_triangle_up | 87 | 38.2% | 42.1% | -3.9 (-13.0..+5.2) | -1.8 | -5.8 | 22% | +0.27% | ~ |
| bearish_flag | 285 | 15.8% | 18.8% | -3.0 (-7.1..+1.1) | -0.5 | -7.8 | 30% | +0.93% | ~ |
| bearish_pennant | 379 | 13.0% | 20.3% | -7.3 (-10.5..-4.1) | -7.4 | -7.0 | 23% | -0.47% | - |
| bearish_tight_flag | 2946 | 13.2% | 16.6% | -3.4 (-4.6..-2.3) | -3.2 | -3.7 | 16% | +0.02% | - |
| bullish_flag | 208 | 25.3% | 25.0% | +0.3 (-5.1..+5.7) | +0.2 | +0.5 | 15% | +1.53% | ~ |
| bullish_pennant | 300 | 20.8% | 23.9% | -3.1 (-7.3..+1.1) | +2.5 | -9.6 | 18% | +0.56% | ~ |
| bullish_tight_flag | 2661 | 20.7% | 18.8% | +1.9 (+0.5..+3.2) | +3.9 | -0.5 | 9% | +1.02% | ~ |
| continuation_down | 4292 | 29.5% | 32.9% | -3.4 (-4.7..-2.1) | -1.7 | -5.5 | 33% | +0.34% | - |
| continuation_up | 4320 | 43.3% | 38.8% | +4.5 (+3.2..+5.8) | +7.9 | +0.5 | 21% | +1.63% | + |
| cup_and_handle | 319 | 35.4% | 37.3% | -1.8 (-6.7..+3.1) | -0.6 | -3.0 | 25% | +0.65% | ~ |
| cup_breakout | 368 | 33.7% | 29.9% | +3.8 (-0.6..+8.1) | +5.2 | +2.1 | 15% | +1.02% | ~ |
| cup_short_handle | 153 | 37.6% | 34.2% | +3.4 (-3.3..+10.0) | +3.5 | +3.3 | 7% | +0.65% | ~ |
| descending_triangle_down | 130 | 41.0% | 41.1% | -0.1 (-7.9..+7.7) | -6.7 | +6.5 | 22% | +1.58% | ~ |
| descending_triangle_up | 223 | 42.9% | 35.4% | +7.4 (+1.4..+13.5) | +13.3 | -1.6 | 22% | +2.50% | ~ |
| double_bottom | 103 | 75.7% | 54.9% | +20.8 (+12.6..+29.0) | +21.6 | n < 30 | 28% | +3.89% | ~ |
| double_top | 93 | 52.5% | 54.8% | -2.3 (-15.2..+10.6) | n < 30 | n < 30 | 57% | -1.19% | ~ |
| drop_base_drop | 1422 | 26.5% | 34.1% | -7.6 (-9.9..-5.2) | -3.9 | -12.2 | 39% | -0.03% | - |
| drop_base_rally | 866 | 46.8% | 44.9% | +1.9 (-1.2..+5.0) | +3.3 | +0.4 | 25% | +0.55% | ~ |
| falling_wedge | 547 | 41.1% | 36.9% | +4.2 (+0.2..+8.2) | +8.3 | +0.0 | 28% | +1.10% | + |
| head_and_shoulders | 118 | 19.0% | 32.0% | -12.9 (-20.3..-5.6) | -10.3 | -15.2 | 29% | -1.71% | - |
| inverse_head_and_shoulders | 145 | 29.9% | 36.3% | -6.4 (-13.2..+0.4) | -5.0 | -7.8 | 19% | -1.48% | ~ |
| inverted_cup_and_handle | 362 | 18.6% | 30.8% | -12.1 (-16.4..-7.9) | -15.4 | -9.3 | 44% | +0.10% | - |
| inverted_cup_breakout | 305 | 19.0% | 23.1% | -4.1 (-8.0..-0.2) | -6.6 | -1.8 | 18% | -0.20% | - |
| inverted_cup_short_handle | 171 | 31.8% | 29.4% | +2.4 (-3.8..+8.6) | +4.5 | +0.4 | 24% | +1.57% | ~ |
| rally_base_drop | 633 | 38.9% | 47.3% | -8.4 (-12.0..-4.8) | -6.3 | -10.9 | 29% | -0.93% | - |
| rally_base_rally | 1321 | 42.9% | 39.6% | +3.3 (+0.8..+5.7) | +8.3 | -2.1 | 24% | +1.73% | ~ |
| rectangle_down | 197 | 60.2% | 55.1% | +5.1 (-1.8..+12.0) | +5.0 | +5.2 | 35% | +1.43% | ~ |
| rectangle_up | 152 | 69.7% | 59.2% | +10.5 (+3.2..+17.9) | +13.8 | +7.7 | 28% | +1.35% | + |
| resistance_breakout | 2031 | 66.2% | 62.4% | +3.8 (+2.1..+5.6) | +5.1 | +2.5 | 7% | +0.32% | + |
| rising_wedge | 440 | 29.2% | 37.6% | -8.4 (-12.4..-4.3) | -8.4 | -8.3 | 27% | -0.81% | - |
| support_breakdown | 1939 | 63.9% | 60.0% | +3.9 (+2.0..+5.8) | +3.6 | +4.2 | 11% | +0.42% | + |
| symmetrical_triangle_down | 359 | 31.0% | 34.2% | -3.2 (-7.9..+1.5) | -3.5 | -2.7 | 30% | +0.37% | ~ |
| symmetrical_triangle_up | 328 | 41.6% | 36.5% | +5.1 (+0.0..+10.2) | +4.1 | +6.4 | 21% | +1.19% | + |
| triple_bottom | 9 | n < 30 | | | | | | |
| triple_top | 9 | n < 30 | | | | | | |
| ALL | 28383 | 36.7% | 36.5% | +0.2 (-0.2..+0.7) | +1.9 | -1.7 | 22% | +0.64% | ~ |

By quality mark (a mark is never a rule: both rows are reported patterns):

| type, mark | breakouts | reach | random | excess, points (90% range) | build | check | no outcome | mean result | mark |
|---|---|---|---|---|---|---|---|---|---|
| bearish_flag, textbook yes | 94 | 15.9% | 19.4% | -3.6 (-11.1..+4.0) | -7.2 | n < 30 | 33% | +1.46% | ~ |
| bearish_flag, textbook no | 191 | 15.8% | 18.6% | -2.8 (-7.7..+2.2) | +3.0 | -12.7 | 29% | +0.67% | ~ |
| bearish_pennant, textbook yes | 137 | 12.9% | 20.9% | -8.0 (-13.5..-2.5) | -2.3 | -15.1 | 26% | -0.04% | - |
| bearish_pennant, textbook no | 242 | 13.1% | 20.0% | -6.9 (-10.8..-2.9) | -10.0 | -2.4 | 21% | -0.71% | - |
| bearish_tight_flag, textbook yes | 1436 | 12.9% | 17.4% | -4.5 (-6.1..-2.9) | -4.2 | -4.8 | 19% | +0.09% | - |
| bearish_tight_flag, textbook no | 1510 | 13.4% | 15.9% | -2.4 (-4.0..-0.8) | -2.3 | -2.6 | 13% | -0.05% | - |
| bullish_flag, textbook yes | 67 | 29.1% | 26.2% | +2.9 (-7.3..+13.2) | n < 30 | n < 30 | 15% | +2.25% | ~ |
| bullish_flag, textbook no | 141 | 23.5% | 24.4% | -0.9 (-7.2..+5.4) | -4.7 | +3.8 | 15% | +1.19% | ~ |
| bullish_flag, volumeDriesUp yes | 96 | 29.9% | 24.7% | +5.1 (-3.7..+13.9) | +6.6 | +3.4 | 18% | +3.37% | ~ |
| bullish_flag, volumeDriesUp no | 112 | 21.6% | 25.2% | -3.5 (-10.1..+3.1) | -5.0 | -1.8 | 12% | -0.04% | ~ |
| bullish_pennant, textbook yes | 126 | 27.6% | 25.3% | +2.3 (-4.9..+9.5) | +7.8 | -6.7 | 17% | +2.61% | ~ |
| bullish_pennant, textbook no | 174 | 15.7% | 22.9% | -7.2 (-12.2..-2.1) | -2.7 | -11.3 | 19% | -0.92% | - |
| bullish_pennant, volumeDriesUp yes | 136 | 23.3% | 25.5% | -2.3 (-8.8..+4.3) | +2.0 | -8.3 | 15% | +1.32% | ~ |
| bullish_pennant, volumeDriesUp no | 164 | 18.6% | 22.5% | -3.9 (-9.3..+1.6) | +3.0 | -10.6 | 21% | -0.07% | ~ |
| bullish_tight_flag, textbook yes | 1244 | 23.2% | 19.7% | +3.6 (+1.5..+5.7) | +5.6 | +1.0 | 11% | +1.61% | + |
| bullish_tight_flag, textbook no | 1417 | 18.4% | 18.0% | +0.3 (-1.5..+2.1) | +2.2 | -1.8 | 6% | +0.50% | ~ |
| rally_base_drop, textbook yes | 133 | 32.2% | 48.1% | -15.9 (-23.9..-7.9) | -16.8 | -14.8 | 32% | -3.08% | - |
| rally_base_drop, textbook no | 500 | 40.6% | 47.1% | -6.6 (-10.6..-2.6) | -3.7 | -9.9 | 28% | -0.36% | - |
| resistance_breakout, lowerTimeframe yes | 1197 | 65.7% | 62.8% | +2.9 (+0.7..+5.2) | +2.9 | +3.0 | 4% | +0.32% | + |
| resistance_breakout, lowerTimeframe no | 834 | 67.0% | 61.8% | +5.3 (+2.4..+8.1) | +8.6 | +1.6 | 13% | +0.31% | + |
| support_breakdown, lowerTimeframe yes | 1178 | 63.4% | 60.3% | +3.1 (+0.8..+5.5) | +3.7 | +2.5 | 6% | +0.30% | + |
| support_breakdown, lowerTimeframe no | 761 | 64.6% | 59.4% | +5.3 (+2.2..+8.3) | +3.3 | +7.1 | 19% | +0.60% | + |

### idx_1h_300 (flag-v0-uncalibrated, training set, build before 2024-01-01, check from it); 46763 breakouts, 720 left out (target already passed at the close)

| type | breakouts | reach | random | excess, points (90% range) | build | check | no outcome | mean result | mark |
|---|---|---|---|---|---|---|---|---|---|
| ascending_triangle_down | 346 | 25.1% | 34.7% | -9.6 (-14.1..-5.0) | -11.0 | -8.5 | 28% | -0.25% | - |
| ascending_triangle_up | 201 | 50.6% | 45.7% | +4.9 (-1.4..+11.3) | +9.2 | +1.3 | 17% | +0.41% | ~ |
| bearish_flag | 288 | 17.6% | 20.6% | -3.0 (-7.2..+1.3) | -4.9 | -1.4 | 28% | +0.73% | ~ |
| bearish_pennant | 380 | 19.7% | 20.9% | -1.3 (-5.2..+2.7) | -3.2 | +0.9 | 31% | +0.81% | ~ |
| bearish_tight_flag | 4503 | 15.0% | 18.0% | -3.0 (-4.0..-2.0) | -2.8 | -3.2 | 18% | +0.10% | - |
| bullish_flag | 309 | 20.8% | 22.9% | -2.0 (-6.4..+2.3) | -0.9 | -3.1 | 28% | +0.37% | ~ |
| bullish_pennant | 323 | 24.4% | 22.7% | +1.8 (-2.5..+6.0) | +1.8 | +1.8 | 18% | +0.96% | ~ |
| bullish_tight_flag | 4222 | 18.1% | 18.9% | -0.8 (-1.9..+0.2) | -2.0 | +0.1 | 12% | +0.21% | ~ |
| continuation_down | 7995 | 32.8% | 34.6% | -1.7 (-2.7..-0.7) | -2.5 | -1.0 | 32% | +0.21% | - |
| continuation_up | 7276 | 43.5% | 39.9% | +3.6 (+2.5..+4.6) | +2.8 | +4.3 | 24% | +0.54% | + |
| cup_and_handle | 584 | 47.4% | 39.3% | +8.1 (+4.2..+12.0) | +4.1 | +11.2 | 28% | +0.90% | + |
| cup_breakout | 591 | 31.5% | 30.5% | +0.9 (-2.4..+4.2) | -0.4 | +2.1 | 13% | +0.33% | ~ |
| cup_short_handle | 229 | 46.5% | 37.6% | +8.9 (+3.4..+14.5) | +10.6 | +7.3 | 9% | +1.01% | + |
| descending_triangle_down | 251 | 42.2% | 45.1% | -2.9 (-8.6..+2.7) | -13.1 | +3.5 | 25% | -0.11% | ~ |
| descending_triangle_up | 350 | 34.7% | 35.4% | -0.6 (-5.3..+4.1) | +0.2 | -1.5 | 25% | +0.25% | ~ |
| double_bottom | 166 | 72.7% | 57.6% | +15.1 (+7.8..+22.4) | +16.4 | +14.1 | 40% | +1.68% | + |
| double_top | 165 | 59.5% | 56.4% | +3.0 (-6.0..+12.1) | +7.8 | -0.4 | 55% | -0.18% | ~ |
| drop_base_drop | 2442 | 36.9% | 38.2% | -1.3 (-3.2..+0.7) | -1.4 | -1.2 | 40% | +0.43% | ~ |
| drop_base_rally | 1330 | 49.1% | 48.8% | +0.3 (-2.2..+2.9) | -2.2 | +2.5 | 29% | -0.13% | ~ |
| falling_wedge | 899 | 36.3% | 38.3% | -2.0 (-5.1..+1.1) | -0.6 | -3.2 | 31% | -0.11% | ~ |
| head_and_shoulders | 225 | 29.7% | 32.4% | -2.8 (-8.2..+2.7) | -1.8 | -3.6 | 17% | -0.30% | ~ |
| inverse_head_and_shoulders | 212 | 36.6% | 35.0% | +1.6 (-4.3..+7.4) | -5.4 | +8.4 | 21% | -0.01% | ~ |
| inverted_cup_and_handle | 712 | 34.9% | 33.7% | +1.2 (-2.4..+4.9) | +1.6 | +0.9 | 38% | +0.78% | ~ |
| inverted_cup_breakout | 655 | 23.8% | 25.9% | -2.0 (-5.1..+1.1) | +1.2 | -5.5 | 20% | +0.28% | ~ |
| inverted_cup_short_handle | 280 | 38.4% | 32.1% | +6.2 (+0.9..+11.6) | +2.4 | +9.4 | 18% | +0.89% | + |
| rally_base_drop | 1200 | 45.6% | 49.1% | -3.5 (-6.2..-0.9) | -3.8 | -3.3 | 30% | -0.08% | - |
| rally_base_rally | 2216 | 43.2% | 41.7% | +1.4 (-0.6..+3.4) | +0.0 | +2.7 | 32% | +0.17% | ~ |
| rectangle_down | 454 | 66.3% | 56.6% | +9.7 (+5.4..+13.9) | +7.2 | +11.8 | 31% | +0.82% | + |
| rectangle_up | 343 | 71.6% | 61.2% | +10.4 (+5.9..+14.8) | +12.7 | +8.1 | 23% | +0.72% | + |
| resistance_breakout | 2835 | 72.2% | 65.6% | +6.6 (+5.1..+8.0) | +6.4 | +6.7 | 9% | +0.29% | + |
| rising_wedge | 813 | 30.2% | 38.2% | -8.0 (-11.1..-4.9) | -9.7 | -6.5 | 31% | -0.18% | - |
| support_breakdown | 2606 | 68.3% | 63.4% | +4.8 (+3.3..+6.4) | +4.1 | +5.5 | 11% | +0.25% | + |
| symmetrical_triangle_down | 727 | 29.1% | 34.9% | -5.8 (-9.1..-2.5) | -7.8 | -3.9 | 31% | +0.03% | - |
| symmetrical_triangle_up | 599 | 41.8% | 38.4% | +3.4 (-0.3..+7.2) | +5.3 | +1.7 | 22% | +0.58% | ~ |
| triple_bottom | 19 | n < 30 | | | | | | |
| triple_top | 17 | n < 30 | | | | | | |
| ALL | 46763 | 38.8% | 38.0% | +0.8 (+0.4..+1.2) | +0.1 | +1.3 | 24% | +0.29% | + |

By quality mark (a mark is never a rule: both rows are reported patterns):

| type, mark | breakouts | reach | random | excess, points (90% range) | build | check | no outcome | mean result | mark |
|---|---|---|---|---|---|---|---|---|---|
| bearish_flag, textbook yes | 81 | 24.6% | 22.0% | +2.6 (-6.3..+11.4) | +2.3 | n < 30 | 25% | +1.28% | ~ |
| bearish_flag, textbook no | 207 | 14.7% | 20.0% | -5.3 (-10.1..-0.5) | -8.8 | -2.9 | 29% | +0.52% | - |
| bearish_pennant, textbook yes | 142 | 18.3% | 20.2% | -1.9 (-8.0..+4.1) | +6.0 | -10.2 | 26% | +0.46% | ~ |
| bearish_pennant, textbook no | 238 | 20.6% | 21.4% | -0.8 (-6.0..+4.5) | -9.2 | +8.7 | 34% | +1.02% | ~ |
| bearish_tight_flag, textbook yes | 2645 | 15.9% | 18.9% | -3.0 (-4.3..-1.7) | -2.4 | -3.5 | 22% | +0.29% | - |
| bearish_tight_flag, textbook no | 1858 | 13.8% | 16.8% | -3.0 (-4.4..-1.6) | -3.3 | -2.9 | 12% | -0.17% | - |
| bullish_flag, textbook yes | 108 | 26.8% | 24.1% | +2.6 (-6.0..+11.3) | +9.7 | -5.5 | 32% | +1.15% | ~ |
| bullish_flag, textbook no | 201 | 17.9% | 22.3% | -4.3 (-9.3..+0.6) | -7.0 | -2.2 | 25% | -0.05% | ~ |
| bullish_flag, volumeDriesUp yes | 190 | 21.8% | 21.4% | +0.4 (-5.2..+6.1) | +3.0 | -2.4 | 26% | +0.61% | ~ |
| bullish_flag, volumeDriesUp no | 119 | 19.3% | 25.3% | -6.0 (-12.9..+1.0) | -8.8 | -4.1 | 29% | -0.01% | ~ |
| bullish_pennant, textbook yes | 141 | 30.6% | 24.3% | +6.3 (-0.6..+13.2) | +4.7 | +7.7 | 21% | +2.01% | ~ |
| bullish_pennant, textbook no | 182 | 19.9% | 21.4% | -1.6 (-6.9..+3.8) | -0.4 | -2.6 | 16% | +0.15% | ~ |
| bullish_pennant, volumeDriesUp yes | 196 | 26.6% | 21.8% | +4.8 (-1.0..+10.6) | +3.5 | +6.0 | 20% | +1.67% | ~ |
| bullish_pennant, volumeDriesUp no | 127 | 21.3% | 23.9% | -2.6 (-8.7..+3.6) | -0.9 | -3.9 | 15% | -0.13% | ~ |
| bullish_tight_flag, textbook yes | 2312 | 20.1% | 20.5% | -0.4 (-1.9..+1.1) | -1.9 | +0.9 | 17% | +0.31% | ~ |
| bullish_tight_flag, textbook no | 1910 | 15.8% | 17.1% | -1.3 (-2.7..+0.1) | -2.0 | -0.7 | 6% | +0.09% | ~ |
| rally_base_drop, textbook yes | 286 | 47.3% | 51.4% | -4.0 (-9.8..+1.7) | -3.8 | -4.2 | 34% | +0.14% | ~ |
| rally_base_drop, textbook no | 914 | 45.0% | 48.4% | -3.4 (-6.4..-0.4) | -3.8 | -3.1 | 29% | -0.15% | - |
| resistance_breakout, lowerTimeframe yes | 1434 | 72.0% | 66.3% | +5.7 (+3.7..+7.7) | +6.2 | +5.3 | 5% | +0.26% | + |
| resistance_breakout, lowerTimeframe no | 1401 | 72.4% | 64.9% | +7.5 (+5.5..+9.6) | +6.7 | +8.2 | 13% | +0.32% | + |
| support_breakdown, lowerTimeframe yes | 1407 | 68.3% | 64.5% | +3.8 (+1.7..+5.9) | +3.3 | +4.3 | 6% | +0.18% | + |
| support_breakdown, lowerTimeframe no | 1199 | 68.2% | 62.0% | +6.2 (+3.8..+8.6) | +5.2 | +7.0 | 17% | +0.34% | + |
