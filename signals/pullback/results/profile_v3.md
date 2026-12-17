# Profil fingerprint setup kandidat (data latihan, 2026-12-17)

User 2026-12-17: "Boleh, lanjut langkah 4 dan tampilkan profil fingerprint". Skrip `verification/research/pullback/profile.py`. Di dalam setiap setup: sinyal works vs tidak (label versi 3); beda = selisih rata-rata / simpangan baku gabungan. Deskriptif, bukan klaim.

## D2 · D1 + SMI 4 jam oversold

189 sinyal, works 43.4%.

| Ciri (20 paling berbeda) | Median works | Median tidak | Beda |
|---|---|---|---|
| 1 jam: Normalized ATR · NATR | 1,54 | 1,37 | 0,59 |
| 1 jam: Alpha ATR Score · ATR / close (%) | 1,54 | 1,37 | 0,59 |
| 1 jam: Volume SMA · Vol SMA | 1,08 | 0,92 | 0,58 |
| 1 jam: Alpha Block Money Anomaly · FA Average | 1,11 | 1,07 | 0,57 |
| Risk (jarak entri ke low Candle 1, %) | 5,52 | 4,07 | 0,55 |
| 1 jam: Aroon Indicator · Up | 71,43 | 85,71 | -0,55 |
| 1 jam: On-Balance Volume · Smoothing BB Lower | -0,63 | -0,31 | -0,54 |
| 1 jam: Commodity Channel Index · Smoothing BB Lower | -219,65 | -205,27 | -0,54 |
| selama kaki pullback, Alpha ATR Score · ATR / close (%) tertinggi | 5,04 | 4,27 | 0,52 |
| 1 jam: Bollinger Bandwidth · BBW | 5,90 | 4,83 | 0,50 |
| 1 jam: Alpha Price Structure V2 · Swing High Resistance | 9,30 | 10,16 | 0,50 |
| 1 jam: Historical Volatility · HV | 18,19 | 13,96 | 0,49 |
| selama kaki pullback, Alpha SMI Multitimeframe · SMI +1 tertinggi | 33,37 | 43,21 | -0,49 |
| Harian: Alpha ATR Score · ATR / close (%) | 4,69 | 4,06 | 0,49 |
| Harian: Normalized ATR · NATR | 4,69 | 4,06 | 0,49 |
| Mingguan: Percentage Price Oscillator · Histogram | -2,05 | -1,56 | -0,49 |
| 1 jam: Donchian Channels · Upper | 1,78 | 1,54 | 0,48 |
| selama kaki pullback, Alpha ATR Score · ATR / close (%) terendah | 4,50 | 3,98 | 0,48 |
| Mingguan: Rate of Change · ROC | -19,85 | -16,27 | -0,47 |
| Mingguan: SMA 200: kemiringan 5 candle (ATR) | -0,03 | 0,06 | -0,46 |

| Konstelasi | Works per keadaan (n) |
|---|---|
| Harian: Alpha Bullish Price Structure · Structure | 0.0: 36% (77); 1.0: 51% (65); 2.0: 44% (43) |
| Harian: Alpha Stochastic · WT1 Currently Oversold | 0.0: 39% (106); 1.0: 49% (83) |
| Harian: Bull divergence dalam 30 candle | 0.0: 42% (168); 1.0: 57% (21) |
| Harian: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 44% (59); 1.0: 39% (72); 2.0: 48% (56) |
| Mingguan: Alpha Bullish Price Structure · Structure | 0.0: 35% (37); 1.0: 40% (55); 2.0: 35% (34) |
| Mingguan: Bear divergence dalam 30 candle | 0.0: 44% (157); 1.0: 41% (32) |
| Mingguan: Bull divergence dalam 30 candle | 0.0: 44% (161); 1.0: 39% (28) |
| Mingguan: EMA 200: close di atas | 0.0: 34% (68); 1.0: 30% (33) |
| Mingguan: EMA 250: close di atas | 0.0: 31% (52); 1.0: 24% (25) |
| Mingguan: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 48% (40); 1.0: 34% (38); 2.0: 39% (44) |
| 1 jam: Alpha Bullish Price Structure · Structure | 0.0: 40% (55); 1.0: 26% (31) |
| 1 jam: Bull divergence dalam 30 candle | 0.0: 31% (65); 1.0: 40% (25) |
| 1 jam: EMA 26: close di atas | 0.0: 38% (39); 1.0: 29% (51) |
| 1 jam: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 39% (46); 1.0: 29% (24) |
| 4 jam: Alpha Bullish Price Structure · Structure | 0.0: 44% (64); 1.0: 41% (61); 2.0: 40% (30) |
| 4 jam: Alpha Stochastic · WT1 Currently Oversold | 0.0: 37% (76); 1.0: 51% (105) |
| 4 jam: Bull divergence dalam 30 candle | 0.0: 42% (158); 1.0: 48% (31) |
| 4 jam: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 44% (57); 1.0: 42% (60); 2.0: 39% (41) |

## H4c · tembus A saja (tanpa B/O) 4 jam; harian di bawah EMA 200

2590 sinyal, works 40.5%.

| Ciri (20 paling berbeda) | Median works | Median tidak | Beda |
|---|---|---|---|
| Mingguan: Average Directional Index · ADX | 21,11 | 18,98 | 0,24 |
| IHSG vs SMA 200 (%) | 0,51 | 1,08 | -0,24 |
| Mingguan: EMA 89: kemiringan 5 candle (ATR) | -0,21 | -0,15 | -0,22 |
| Mingguan: EMA 100: jarak close (ATR) | -2,14 | -1,60 | -0,22 |
| Mingguan: EMA 100: kemiringan 5 candle (ATR) | -0,19 | -0,14 | -0,22 |
| 1 jam: Historical Volatility · HV | 13,95 | 12,86 | 0,22 |
| Risk (jarak entri ke low Candle 1, %) | 4,41 | 4,06 | 0,21 |
| Mingguan: EMA 89: jarak close (ATR) | -2,05 | -1,55 | -0,21 |
| Mingguan: Alpha SMA Band · Distance from SMA (%) | -12,71 | -10,92 | -0,20 |
| Mingguan: Alpha Extract · Signal | -0,83 | -0,69 | -0,20 |
| Mingguan: EMA 34: kemiringan 5 candle (ATR) | -0,34 | -0,29 | -0,20 |
| Mingguan: Percentage Price Oscillator · PPO | -3,77 | -2,95 | -0,20 |
| Harian: EMA 150: kemiringan 5 candle (ATR) | -0,22 | -0,20 | -0,19 |
| Mingguan: Awesome Oscillator · AO | -1,12 | -0,93 | -0,19 |
| Mingguan: Bollinger Bandwidth · BBW | 32,99 | 29,86 | 0,19 |
| Harian: EMA 144: kemiringan 5 candle (ATR) | -0,23 | -0,20 | -0,19 |
| 1 jam: Bollinger Bandwidth · BBW | 4,58 | 4,50 | 0,19 |
| Mingguan: EMA 26: kemiringan 5 candle (ATR) | -0,37 | -0,32 | -0,19 |
| Mingguan: EMA 55: kemiringan 5 candle (ATR) | -0,28 | -0,23 | -0,19 |
| Mingguan: Percentage Price Oscillator · Signal | -3,08 | -2,59 | -0,19 |

| Konstelasi | Works per keadaan (n) |
|---|---|
| 4 jam: Alpha Bullish Price Structure · Structure | 0.0: 42% (857); 1.0: 40% (1062); 2.0: 39% (379) |
| 4 jam: Alpha Stochastic · WT1 Currently Oversold | 0.0: 41% (2180); 1.0: 50% (257) |
| 4 jam: Bear divergence dalam 30 candle | 0.0: 41% (2304); 1.0: 38% (286) |
| 4 jam: Bull divergence dalam 30 candle | 0.0: 41% (2124); 1.0: 40% (466) |
| 4 jam: EMA 200: close di atas | 0.0: 40% (1981); 1.0: 42% (284) |
| 4 jam: EMA 250: close di atas | 0.0: 40% (1969); 1.0: 44% (225) |
| 4 jam: EMA 26: close di atas | 0.0: 39% (1529); 1.0: 42% (1061) |
| 4 jam: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 42% (1102); 1.0: 41% (779); 2.0: 37% (429) |
| Harian: Alpha Bullish Price Structure · Structure | 0.0: 42% (1045); 1.0: 40% (1020); 2.0: 37% (406) |
| Harian: Alpha Stochastic · WT1 Currently Oversold | 0.0: 40% (2252); 1.0: 46% (295) |
| Harian: Bear divergence dalam 30 candle | 0.0: 41% (2409); 1.0: 34% (181) |
| Harian: Bull divergence dalam 30 candle | 0.0: 41% (2097); 1.0: 40% (493) |
| Harian: EMA 250: close di atas | 0.0: 40% (2360); 1.0: 45% (94) |
| Harian: EMA 26: close di atas | 0.0: 40% (2350); 1.0: 49% (231) |
| Harian: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 43% (1021); 1.0: 39% (965); 2.0: 38% (508) |
| Mingguan: Alpha Bullish Price Structure · Structure | 0.0: 38% (502); 1.0: 38% (806); 2.0: 43% (503) |
| Mingguan: Alpha Stochastic · WT1 Currently Oversold | 0.0: 41% (2186); 1.0: 48% (164) |
| Mingguan: Bear divergence dalam 30 candle | 0.0: 41% (2213); 1.0: 38% (377) |
| Mingguan: Bull divergence dalam 30 candle | 0.0: 40% (2176); 1.0: 41% (414) |
| Mingguan: EMA 200: close di atas | 0.0: 37% (978); 1.0: 36% (457) |
| Mingguan: EMA 250: close di atas | 0.0: 37% (658); 1.0: 37% (382) |
| Mingguan: EMA 26: close di atas | 0.0: 41% (2381); 1.0: 40% (154) |
| Mingguan: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 39% (556); 1.0: 38% (637); 2.0: 40% (614) |
| 1 jam: Alpha Bullish Price Structure · Structure | 0.0: 40% (591); 1.0: 37% (484); 2.0: 37% (93) |
| 1 jam: Alpha Stochastic · WT1 Currently Oversold | 0.0: 39% (1122); 1.0: 33% (64) |
| 1 jam: Bear divergence dalam 30 candle | 0.0: 39% (1188); 1.0: 41% (34) |
| 1 jam: Bull divergence dalam 30 candle | 0.0: 40% (819); 1.0: 37% (403) |
| 1 jam: EMA 200: close di atas | 0.0: 38% (838); 1.0: 41% (304) |
| 1 jam: EMA 250: close di atas | 0.0: 38% (847); 1.0: 42% (266) |
| 1 jam: EMA 26: close di atas | 0.0: 40% (305); 1.0: 39% (909) |
| 1 jam: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 42% (484); 1.0: 36% (449); 2.0: 37% (236) |

## H1a · B/O/A 1 jam; Stochastic harian oversold

306 sinyal, works 46.1%.

| Ciri (20 paling berbeda) | Median works | Median tidak | Beda |
|---|---|---|---|
| Mingguan: Rate of Change · ROC | -20,47 | -17,43 | -0,40 |
| 1 jam: Historical Volatility · HV | 18,75 | 15,83 | 0,39 |
| selama kaki pullback, Alpha ATR Score · ATR / close (%) tertinggi | 1,74 | 1,51 | 0,39 |
| Mingguan: Alpha ATR Score · ATR Score | 20,00 | 46,00 | -0,38 |
| 1 jam: Alpha ATR Score · ATR / close (%) | 1,67 | 1,47 | 0,38 |
| 1 jam: Normalized ATR · NATR | 1,67 | 1,47 | 0,38 |
| 4 jam: Normalized ATR · NATR | 2,96 | 2,59 | 0,37 |
| 4 jam: Alpha ATR Score · ATR / close (%) | 2,96 | 2,59 | 0,37 |
| selama kaki pullback, Alpha ATR Score · ATR / close (%) terendah | 1,49 | 1,32 | 0,35 |
| selama kaki pullback, Rate of Change · ROC perubahan sejak Candle 1 | 3,84 | 2,70 | 0,34 |
| Harian: Percentage Price Oscillator · PPO | -4,45 | -3,96 | -0,33 |
| Risk (jarak entri ke low Candle 1, %) | 3,61 | 3,23 | 0,33 |
| Mingguan: Bollinger Bandwidth · BBW | 38,93 | 32,99 | 0,33 |
| Harian: Normalized ATR · NATR | 4,16 | 3,68 | 0,33 |
| Harian: Alpha ATR Score · ATR / close (%) | 4,16 | 3,68 | 0,33 |
| Harian: Alpha SMA Band · Distance from SMA (%) | -16,11 | -15,33 | -0,33 |
| selama kaki pullback, Average Directional Index · -DI perubahan sejak Candle 1 | -7,50 | -6,15 | -0,32 |
| Harian: Transaction Size · Lot · buy | 106,23 | 76,24 | 0,32 |
| Harian: Buy VWAP · Rolling · Distance % · value | -9,50 | -8,56 | -0,32 |
| Mingguan: Alpha ATR Score · ATR / close (%) | 9,66 | 7,99 | 0,31 |

| Konstelasi | Works per keadaan (n) |
|---|---|
| 1 jam: Alpha Bullish Price Structure · Structure | 0.0: 46% (192); 1.0: 44% (79); 2.0: 55% (22) |
| 1 jam: Alpha Stochastic · WT1 Currently Oversold | 0.0: 48% (107); 1.0: 45% (193) |
| 1 jam: Bull divergence dalam 30 candle | 0.0: 44% (252); 1.0: 54% (54) |
| 1 jam: EMA 26: close di atas | 0.0: 45% (203); 1.0: 48% (103) |
| 1 jam: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 43% (176); 1.0: 50% (110) |
| Harian: Alpha Bullish Price Structure · Structure | 0.0: 42% (158); 1.0: 50% (129) |
| Harian: Bull divergence dalam 30 candle | 0.0: 44% (228); 1.0: 51% (78) |
| Harian: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 45% (175); 1.0: 47% (85); 2.0: 50% (46) |
| Mingguan: Alpha Bullish Price Structure · Structure | 0.0: 43% (95); 1.0: 40% (92); 2.0: 57% (46) |
| Mingguan: Alpha Stochastic · WT1 Currently Oversold | 0.0: 49% (209); 1.0: 41% (56) |
| Mingguan: Bear divergence dalam 30 candle | 0.0: 44% (274); 1.0: 62% (32) |
| Mingguan: Bull divergence dalam 30 candle | 0.0: 47% (266); 1.0: 38% (40) |
| Mingguan: EMA 200: close di atas | 0.0: 45% (206); 1.0: 48% (33) |
| Mingguan: EMA 250: close di atas | 0.0: 46% (192); 1.0: 43% (46) |
| Mingguan: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 47% (94); 1.0: 42% (62); 2.0: 46% (72) |
| 4 jam: Alpha Bullish Price Structure · Structure | 0.0: 49% (202); 1.0: 42% (96) |
| 4 jam: Alpha Stochastic · WT1 Currently Oversold | 0.0: 40% (43); 1.0: 47% (263) |
| 4 jam: Bull divergence dalam 30 candle | 0.0: 42% (224); 1.0: 56% (82) |
| 4 jam: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 51% (201); 1.0: 38% (86) |

## H1b · B/O/A 1 jam; Broker Strength (FL56) membaik dari negatif

473 sinyal, works 40.4%.

| Ciri (20 paling berbeda) | Median works | Median tidak | Beda |
|---|---|---|---|
| selama kaki pullback, Aroon Indicator · Up terendah | 0,00 | 0,00 | 0,30 |
| selama kaki pullback, Average Directional Index · -DI tertinggi | 31,63 | 32,83 | -0,27 |
| 1 jam: Average Directional Index · -DI | 22,76 | 24,61 | -0,27 |
| Harian: Average Directional Index · ADX | 23,52 | 22,28 | 0,26 |
| Mingguan: EMA 250: kemiringan 5 candle (ATR) | -0,06 | -0,01 | -0,25 |
| Mingguan: EMA 200: kemiringan 5 candle (ATR) | -0,05 | -0,01 | -0,24 |
| Mingguan: SMA 250: kemiringan 5 candle (ATR) | 0,04 | 0,06 | -0,24 |
| Mingguan: EMA 250: jarak close (ATR) | -1,18 | -0,16 | -0,24 |
| selama kaki pullback, Average Directional Index · -DI terendah | 22,51 | 23,76 | -0,23 |
| Mingguan: EMA 200: jarak close (ATR) | -0,90 | -0,09 | -0,23 |
| Mingguan: SMA 100: kemiringan 5 candle (ATR) | -0,09 | -0,02 | -0,23 |
| Mingguan: Alpha Block Money Anomaly · FA Average | 1,01 | 0,99 | 0,23 |
| Mingguan: EMA 150: kemiringan 5 candle (ATR) | -0,07 | -0,03 | -0,22 |
| Harian: Net Flow Streak · value | -1,00 | -1,00 | 0,22 |
| Mingguan: Relative Strength Index · Smoothing BB Lower | 33,29 | 36,11 | -0,21 |
| Mingguan: Williams %R · %R | -54,55 | -67,73 | 0,21 |
| Mingguan: EMA 100: kemiringan 5 candle (ATR) | -0,12 | -0,08 | -0,20 |
| Mingguan: SMA 250: jarak close (ATR) | -1,27 | -0,23 | -0,20 |
| 1 jam: Alpha Extract · -Upper | -2,29 | -2,43 | 0,20 |
| 1 jam: Alpha Extract · -Extreme | -2,75 | -2,91 | 0,20 |

| Konstelasi | Works per keadaan (n) |
|---|---|
| 1 jam: Alpha Bullish Price Structure · Structure | 0.0: 44% (136); 1.0: 42% (184); 2.0: 33% (126) |
| 1 jam: Alpha Stochastic · WT1 Currently Oversold | 0.0: 39% (371); 1.0: 42% (90) |
| 1 jam: Bear divergence dalam 30 candle | 0.0: 41% (408); 1.0: 37% (65) |
| 1 jam: Bull divergence dalam 30 candle | 0.0: 39% (424); 1.0: 49% (49) |
| 1 jam: EMA 200: close di atas | 0.0: 37% (273); 1.0: 46% (162) |
| 1 jam: EMA 250: close di atas | 0.0: 37% (271); 1.0: 48% (157) |
| 1 jam: EMA 26: close di atas | 0.0: 39% (284); 1.0: 43% (189) |
| 1 jam: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 38% (101); 1.0: 41% (187); 2.0: 40% (161) |
| Harian: Alpha Bullish Price Structure · Structure | 0.0: 44% (192); 1.0: 35% (197); 2.0: 42% (79) |
| Harian: Alpha Stochastic · WT1 Currently Oversold | 0.0: 40% (420); 1.0: 46% (52) |
| Harian: Bear divergence dalam 30 candle | 0.0: 41% (427); 1.0: 37% (46) |
| Harian: Bull divergence dalam 30 candle | 0.0: 40% (356); 1.0: 42% (117) |
| Harian: EMA 200: close di atas | 0.0: 38% (348); 1.0: 48% (121) |
| Harian: EMA 250: close di atas | 0.0: 39% (348); 1.0: 45% (118) |
| Harian: EMA 26: close di atas | 0.0: 39% (345); 1.0: 44% (128) |
| Harian: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 44% (193); 1.0: 38% (178); 2.0: 38% (101) |
| Mingguan: Alpha Bullish Price Structure · Structure | 0.0: 45% (120); 1.0: 43% (135); 2.0: 35% (158) |
| Mingguan: Alpha Stochastic · WT1 Currently Oversold | 0.0: 40% (418); 1.0: 57% (23) |
| Mingguan: Bear divergence dalam 30 candle | 0.0: 42% (399); 1.0: 31% (74) |
| Mingguan: Bull divergence dalam 30 candle | 0.0: 40% (392); 1.0: 42% (81) |
| Mingguan: EMA 200: close di atas | 0.0: 46% (228); 1.0: 35% (178) |
| Mingguan: EMA 250: close di atas | 0.0: 47% (218); 1.0: 36% (175) |
| Mingguan: EMA 26: close di atas | 0.0: 37% (313); 1.0: 47% (159) |
| Mingguan: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 46% (122); 1.0: 43% (156); 2.0: 35% (136) |
| 4 jam: Alpha Bullish Price Structure · Structure | 0.0: 38% (171); 1.0: 41% (205); 2.0: 42% (96) |
| 4 jam: Alpha Stochastic · WT1 Currently Oversold | 0.0: 40% (406); 1.0: 42% (67) |
| 4 jam: Bear divergence dalam 30 candle | 0.0: 39% (386); 1.0: 46% (87) |
| 4 jam: Bull divergence dalam 30 candle | 0.0: 41% (395); 1.0: 37% (78) |
| 4 jam: EMA 200: close di atas | 0.0: 37% (357); 1.0: 50% (115) |
| 4 jam: EMA 250: close di atas | 0.0: 38% (358); 1.0: 48% (114) |
| 4 jam: EMA 26: close di atas | 0.0: 41% (395); 1.0: 37% (78) |
| 4 jam: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 42% (207); 1.0: 39% (184); 2.0: 40% (81) |

## H1c · B/O/A 1 jam; struktur 4 jam dan harian turun, tanpa bull div di candle sinyal

592 sinyal, works 42.1%.

| Ciri (20 paling berbeda) | Median works | Median tidak | Beda |
|---|---|---|---|
| Mingguan: Bollinger Bandwidth · BBW | 30,89 | 26,77 | 0,31 |
| 1 jam: Historical Volatility · HV | 16,68 | 14,51 | 0,30 |
| Harian: Bollinger Bandwidth · BBW | 14,78 | 13,15 | 0,26 |
| Mingguan: Standard Deviation · StdDev | 1,00 | 0,89 | 0,25 |
| Harian: Historical Volatility · HV | 37,70 | 33,75 | 0,25 |
| Mingguan: Historical Volatility · HV | 75,79 | 68,55 | 0,25 |
| Harian: Normalized ATR · NATR | 3,96 | 3,66 | 0,25 |
| Harian: Alpha ATR Score · ATR / close (%) | 3,96 | 3,66 | 0,25 |
| 4 jam: Bollinger Bandwidth · BBW | 11,09 | 9,86 | 0,24 |
| selama kaki pullback, Rate of Change · ROC terendah | -3,88 | -3,65 | -0,23 |
| 4 jam: Normalized ATR · NATR | 2,69 | 2,51 | 0,23 |
| 4 jam: Alpha ATR Score · ATR / close (%) | 2,69 | 2,51 | 0,23 |
| 1 jam: Alpha ATR Score · ATR / close (%) | 1,50 | 1,34 | 0,23 |
| 1 jam: Normalized ATR · NATR | 1,50 | 1,34 | 0,23 |
| selama kaki pullback, Alpha ATR Score · ATR / close (%) tertinggi | 1,53 | 1,40 | 0,23 |
| Harian: Top Brokers · Accumulation Days · value | 40,00 | 50,00 | -0,22 |
| 1 jam: Bollinger Bandwidth · BBW | 6,73 | 6,20 | 0,22 |
| selama kaki pullback, Percentage Price Oscillator · PPO terendah | -1,32 | -1,17 | -0,22 |
| Harian: Alpha Volatile · Lower Z | -3,30 | -2,95 | -0,22 |
| selama kaki pullback, Rate of Change · ROC perubahan sejak Candle 1 | 3,02 | 2,36 | 0,22 |

| Konstelasi | Works per keadaan (n) |
|---|---|
| 1 jam: Alpha Bullish Price Structure · Structure | 0.0: 42% (194); 1.0: 43% (210); 2.0: 41% (163) |
| 1 jam: Alpha Stochastic · WT1 Currently Oversold | 0.0: 42% (430); 1.0: 42% (155) |
| 1 jam: Bear divergence dalam 30 candle | 0.0: 43% (519); 1.0: 37% (73) |
| 1 jam: Bull divergence dalam 30 candle | 0.0: 41% (528); 1.0: 52% (64) |
| 1 jam: EMA 200: close di atas | 0.0: 40% (400); 1.0: 47% (158) |
| 1 jam: EMA 250: close di atas | 0.0: 41% (398); 1.0: 46% (148) |
| 1 jam: EMA 26: close di atas | 0.0: 40% (365); 1.0: 46% (227) |
| 1 jam: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 40% (137); 1.0: 41% (231); 2.0: 45% (208) |
| Harian: Alpha Bullish Price Structure · Structure | 0.0: 43% (378); 1.0: 40% (182); 2.0: 39% (28) |
| Harian: Alpha Stochastic · WT1 Currently Oversold | 0.0: 41% (485); 1.0: 48% (107) |
| Harian: Bull divergence dalam 30 candle | 0.0: 43% (378); 1.0: 41% (214) |
| Harian: EMA 200: close di atas | 0.0: 41% (507); 1.0: 46% (83) |
| Harian: EMA 250: close di atas | 0.0: 42% (497); 1.0: 42% (91) |
| Harian: EMA 26: close di atas | 0.0: 41% (478); 1.0: 45% (114) |
| Mingguan: Alpha Bullish Price Structure · Structure | 0.0: 38% (173); 1.0: 41% (205); 2.0: 49% (132) |
| Mingguan: Alpha Stochastic · WT1 Currently Oversold | 0.0: 43% (491); 1.0: 38% (65) |
| Mingguan: Bear divergence dalam 30 candle | 0.0: 43% (512); 1.0: 38% (80) |
| Mingguan: Bull divergence dalam 30 candle | 0.0: 43% (495); 1.0: 39% (97) |
| Mingguan: EMA 200: close di atas | 0.0: 44% (373); 1.0: 40% (138) |
| Mingguan: EMA 250: close di atas | 0.0: 45% (339); 1.0: 39% (170) |
| Mingguan: EMA 26: close di atas | 0.0: 42% (473); 1.0: 44% (119) |
| Mingguan: Struktur V2 (0 turun, 1 campur, 2 naik) | 0.0: 35% (179); 1.0: 45% (148); 2.0: 48% (178) |
| 4 jam: Alpha Bullish Price Structure · Structure | 0.0: 43% (343); 1.0: 39% (220); 2.0: 52% (25) |
| 4 jam: Alpha Stochastic · WT1 Currently Oversold | 0.0: 41% (476); 1.0: 48% (116) |
| 4 jam: Bear divergence dalam 30 candle | 0.0: 42% (520); 1.0: 46% (72) |
| 4 jam: Bull divergence dalam 30 candle | 0.0: 43% (492); 1.0: 36% (100) |
| 4 jam: EMA 200: close di atas | 0.0: 42% (507); 1.0: 41% (85) |
| 4 jam: EMA 250: close di atas | 0.0: 42% (514); 1.0: 42% (78) |
| 4 jam: EMA 26: close di atas | 0.0: 42% (512); 1.0: 40% (80) |

