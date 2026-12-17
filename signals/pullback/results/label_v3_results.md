# Label versi 3 (close lebih dulu di 2R atau di risk): sinyal, kandidat, fingerprint (data latihan, 2026-12-17)

User 2026-12-17: "Boleh jalan ke 1-3." Label: `../LOCK.json` version_3 (dikonfirmasi user "Benar"). Skrip: `label_v3.py`
(label sinyal dan pembanding kondisi sama dengan aturan yang sama), `relabel_features.py`, `fingerprint.py` (CMP=c2_works),
`sweep_merge.py`, `candidates.py`.

## Langkah 1: label ulang

- Data asli: 20.789 sinyal masuk; 20.695 selesai (works 7.924 = 38,3%, tidak 12.771); 94 belum selesai sampai Juni 2025
  (disisihkan). Cermin: 18.368 masuk, works 41,9%, 81 belum selesai.
- Ambang impas aturan ini (reward 2R, risk 1R, sebelum biaya): 33,3% works. Hasil per sinyal dalam R = 3 × works − 1.
- Dasar per timeframe (works sinyal vs pembanding kondisi sama): harian B/O/A 35,1% vs 36,5%, tembus A saja 36,0% vs 33,9%;
  4 jam B/O/A 36,4% vs 37,2%, A saja 40,4% vs 36,2%; 1 jam B/O/A 39,3% vs 35,9%, A saja 39,3% vs 34,4%.

## Langkah 2: setup kandidat (pembanding kondisi sama)

| Kode | Setup | Sinyal | Saham | Works | Pembanding | Selisih | R per sinyal (sebelum biaya) | Biaya 0,4% dalam R | Saham positif | Periode | t | Cermin |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| H1a | B/O/A 1 jam + Stochastic harian oversold | 293 | 66 | 46,4% | 33,3% | **+13,1** | +0,39 (pembanding 0,00) | 0,12 | 77% | +12,7 / +11,7 / +14,6 | 4,67 | +9,4 |
| H1c | B/O/A 1 jam + struktur 4 jam dan harian turun, tanpa bull div di candle sinyal | 567 | 88 | 42,2% | 33,7% | **+8,5** | +0,26 (0,01) | 0,14 | 68% | +11,9 / +9,6 / +3,0 | 3,41 | +11,2 |
| D2 | B/O/A harian + mingguan di bawah EMA 26 + SMI 4 jam oversold | 185 | 75 | 43,2% | 35,5% | **+7,7** | +0,30 (0,07) | 0,09 | 55% | +14,3 / +11,2 / +2,7 | 2,91 | +6,6 |
| H4c | Tembus A saja 4 jam + harian di bawah EMA 200 | 2.296 | 95 | 40,8% | 34,6% | **+6,1** | +0,22 (0,04) | 0,10 | 76% | +10,7 / +4,3 / +4,6 | 6,75 | +4,8 |
| H1b | B/O/A 1 jam + FL56 membaik dari negatif | 446 | 86 | 40,1% | 34,5% | **+5,7** | +0,20 (0,03) | 0,15 | 60% | +3,0 / +9,1 / +3,5 | 2,76 | (flow) |
| H4b | B/O/A 4 jam + mingguan di bawah EMA 26 + Stochastic harian oversold | 436 | 84 | 40,4% | 35,7% | +4,6 | +0,21 (0,07) | 0,07 | 60% | +8,4 / +4,3 / +2,9 | 2,26 | +2,0 |
| H4a | B/O/A 4 jam + bull div harian 30 hari | 271 | 80 | 42,4% | 38,8% | +3,7 | +0,27 (0,16) | 0,08 | 58% | +2,8 / +5,3 / +2,6 | 0,69 | +2,7 |
| D3 | B/O/A harian + mingguan di bawah EMA 26 + harian di bawah EMA 250 | 1.075 | 92 | 36,3% | 34,4% | +1,9 | +0,09 | 0,06 | 53% | +5,2 / +1,6 / +0,1 | 1,49 | +0,6 |
| D1 | B/O/A harian + mingguan di bawah EMA 26 | 1.467 | 94 | 36,1% | 35,4% | +0,8 | +0,08 | 0,06 | 43% | +2,5 / +0,9 / −0,4 | 1,03 | −0,1 |

Waktu sampai keputusan (median): H1a 22 candle 1 jam (sekitar 3 sesi), H1c 26, D2 8 hari, H4c 15 candle 4 jam.

## Langkah 3: sisir fingerprint dengan label versi 3

4.279 uji; 1.419 lolos q ≤ 0,10; 1.239 juga stabil; 1.072 juga searah di cermin (`sweep_v4_effects.csv`). Tema sama dengan
putaran sebelumnya: harga jauh di bawah rata-rata (SMA Band, Keltner, EMA di timeframe sinyal dan lebih kecil); oversold di
timeframe satu tingkat di atas (Stochastic harian untuk 1 jam, outlier Alpha Volatile mingguan); mingguan di bawah EMA/SMA
150–200 untuk 1 jam; volume Block Money mingguan tinggi; Alpha Extract BDO ≥ 0 dan momentum MA pendek naik di candle sinyal 1 jam;
bull divergence tepat di candle sinyal 1 jam buruk. Flow: Broker Strength institusi domestik membaik dari negatif kini juga
memisahkan di harian (+7,0 vs −4,1, q 0,01, stabil).
