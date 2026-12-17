# B/O/A di data latihan (2026-12-17)

Skrip: `verification/research/pullback/boa.py` (sinyal, hasil, pembanding) dan `boa_cells.py` (tabel). Data latihan saja
(sebelum 1 Juli 2025); aturan hasil dan pembanding dari `../LOCK.json`. Tabel lengkap: `boa_train_cells.csv`
(304 sel; 232 terbaca dengan n ≥ 30 dan ≥ 10 saham). `ret%` = hasil rata-rata per transaksi sesudah biaya 0,4%
(keluar di batal, target 2R atau akhir jendela); `cmp_` = 20 entri acak yang dicocokkan per sinyal; `d_ret_pp` = selisihnya
(poin persen per transaksi); `stocks_pos%` = saham (≥ 3 sinyal) yang rata-ratanya di atas pembanding; `periods_pos` = sub-periode
yang positif dari 3; `t_stock` = nilai t per saham; `q` = Benjamini-Hochberg atas semua sel terbaca.

## Kesimpulan

- Tidak ada urutan B/O/A, dengan atau tanpa gate EMA timeframe besar, yang mengungguli entri acak dengan meyakinkan
  (tidak ada sel positif dengan q ≤ 0,10). Semua 8 sel yang signifikan **negatif**.
- Proporsi berhasil 2R sekitar 15–29% di semua kelas; entri acak di kuartal dan kondisi tren yang sama hampir sama.
- Kandidat terbaik (belum signifikan): harian O→A→B (+1,70 poin, berhasil 28,8% vs 21,6%, 177 sinyal, 80 saham) dan
  versi dengan mingguan di atas EMA 50 (+1,85 poin, 62 sinyal); 4 jam tembus A saja (+0,39 poin, 5.881 sinyal, t 2,73, q 0,11)
  dan dengan harian di atas EMA 50 (+0,50 poin, 1.469 sinyal, 3 dari 3 periode positif).
- Catatan mekanisme: bila A bukan kejadian terakhir, titik batal (low Candle 1) bisa jauh di bawah entri, jadi target 2R
  jauh dan banyak sinyal kedaluwarsa walau harganya naik. Galeri gerakan dipakai untuk melihat apakah definisi "works"
  user berbeda dari aturan 2R.

## Kelas tanpa gate

| tf | cls | gate | n | stocks | success% | cmp_success% | ret% | cmp_ret% | d_ret_pp | stocks_pos% | periods_pos | t_stock | q |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1D | ALL | none | 7078 | 98 | 19.92 | 18.01 | -0.4 | -0.52 | 0.12 | 56.12 | 2 | 1.48 | 0.38 |
| 1D | A only | none | 3551 | 98 | 21.46 | 18.87 | -0.29 | -0.49 | 0.21 | 54.74 | 3 | 2.09 | 0.23 |
| 1D | B+A only | none | 1141 | 98 | 18.58 | 15.38 | -1.15 | -1.07 | -0.08 | 45.26 | 1 | -1.61 | 0.36 |
| 1D | O→B→A | none | 860 | 93 | 16.16 | 15.95 | 0.04 | -0.36 | 0.39 | 45.12 | 3 | 1.04 | 0.57 |
| 1D | O+A only | none | 724 | 89 | 16.16 | 18.62 | -0.95 | 0.03 | -0.98 | 35.8 | 0 | -2.1 | 0.23 |
| 1D | O→B+A | none | 365 | 87 | 21.37 | 18.51 | 0.37 | -0.62 | 0.98 | 58.21 | 1 | 1.54 | 0.38 |
| 1D | O→A→B | none | 177 | 80 | 28.81 | 21.61 | 1.11 | -0.59 | 1.7 | 57.14 | 2 | 1.49 | 0.38 |
| 1D | B→O→A | none | 122 | 51 | 12.3 | 12.5 | -0.2 | -0.79 | 0.58 | 50.0 | 2 | 1.21 | 0.53 |
| 1D | A→O→B | none | 54 | 38 | 22.22 | 26.39 | -1.13 | -0.09 | -1.04 | 0.0 | 1 | -1.65 | 0.35 |
| 1h | ALL | none | 16651 | 98 | 22.27 | 21.89 | -0.33 | -0.32 | -0.01 | 48.98 | 1 | -0.19 | 0.93 |
| 1h | A only | none | 9294 | 98 | 23.63 | 21.45 | -0.33 | -0.37 | 0.04 | 50.0 | 2 | 0.37 | 0.87 |
| 1h | O→B→A | none | 2294 | 98 | 18.88 | 20.63 | -0.31 | -0.19 | -0.12 | 47.96 | 0 | -0.87 | 0.67 |
| 1h | B+A only | none | 1825 | 98 | 22.58 | 22.99 | -0.01 | -0.17 | 0.17 | 48.98 | 3 | 1.08 | 0.55 |
| 1h | O+A only | none | 1631 | 97 | 20.48 | 21.47 | -0.47 | -0.37 | -0.11 | 40.0 | 2 | -0.69 | 0.73 |
| 1h | O→B+A | none | 677 | 97 | 23.19 | 26.63 | -0.22 | -0.21 | -0.01 | 45.45 | 2 | -0.82 | 0.69 |
| 1h | B→O→A | none | 356 | 85 | 15.17 | 19.16 | -0.89 | -0.57 | -0.32 | 42.86 | 0 | -0.2 | 0.93 |
| 1h | O→A→B | none | 296 | 92 | 22.97 | 27.31 | -0.63 | -0.18 | -0.44 | 48.28 | 0 | -2.3 | 0.18 |
| 1h | A→O→B | none | 130 | 67 | 16.92 | 29.19 | -1.05 | -0.25 | -0.8 | 23.81 | 0 | -1.87 | 0.28 |
| 1h | B→A→O | none | 60 | 38 | 18.33 | 26.92 | -1.25 | -0.54 | -0.71 | 25.0 | 1 | -1.52 | 0.38 |
| 1h | A→B→O | none | 34 | 27 | 20.59 | 29.85 | -0.74 | -0.29 | -0.45 | 0.0 | 0 | -0.79 | 0.69 |
| 4h | ALL | none | 11101 | 98 | 24.41 | 22.96 | -0.01 | -0.04 | 0.03 | 44.9 | 2 | -0.07 | 0.97 |
| 4h | A only | none | 5881 | 98 | 28.01 | 23.62 | 0.46 | 0.07 | 0.39 | 60.2 | 3 | 2.73 | 0.11 |
| 4h | B+A only | none | 1533 | 98 | 19.7 | 22.11 | -0.65 | -0.27 | -0.38 | 40.62 | 0 | -1.33 | 0.46 |
| 4h | O→B→A | none | 1487 | 95 | 20.78 | 20.11 | -0.44 | -0.3 | -0.15 | 49.46 | 1 | -0.29 | 0.9 |
| 4h | O+A only | none | 1130 | 95 | 22.3 | 23.54 | -0.03 | 0.36 | -0.39 | 37.36 | 0 | -1.19 | 0.53 |
| 4h | O→B+A | none | 478 | 92 | 18.62 | 24.01 | -0.68 | -0.17 | -0.51 | 41.03 | 1 | -1.09 | 0.55 |
| 4h | O→A→B | none | 253 | 85 | 19.37 | 26.23 | -1.54 | -0.14 | -1.4 | 25.0 | 0 | -2.78 | 0.11 |
| 4h | B→O→A | none | 155 | 50 | 17.42 | 15.52 | -0.68 | -0.87 | 0.19 | 40.0 | 2 | 1.14 | 0.54 |
| 4h | A→O→B | none | 87 | 57 | 19.54 | 26.9 | -2.01 | -0.57 | -1.44 | 33.33 | 0 | -3.71 | 0.01 |

## 12 sel terbaik (n ≥ 30, ≥ 10 saham)

| tf | cls | gate | n | stocks | success% | cmp_success% | ret% | cmp_ret% | d_ret_pp | stocks_pos% | periods_pos | t_stock | q |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1D | O→A→B | W>EMA50 | 62 | 43 | 32.26 | 25.08 | 1.84 | -0.02 | 1.85 | 75.0 | 2 | 1.07 | 0.55 |
| 1D | A only | WxEMA100 | 63 | 37 | 20.63 | 17.62 | 3.43 | 1.68 | 1.75 | 71.43 | 2 | 0.56 | 0.79 |
| 1D | ALL | WxEMA200 | 48 | 22 | 18.75 | 17.5 | 1.41 | -0.34 | 1.75 | 60.0 | 2 | -0.37 | 0.87 |
| 1D | O→A→B | none | 177 | 80 | 28.81 | 21.61 | 1.11 | -0.59 | 1.7 | 57.14 | 2 | 1.49 | 0.38 |
| 1D | A only | WxEMA50 | 98 | 47 | 29.59 | 18.32 | 2.5 | 0.97 | 1.54 | 90.91 | 3 | 1.1 | 0.55 |
| 1h | B+A only | DxEMA50 | 99 | 51 | 18.18 | 15.51 | 0.43 | -0.58 | 1.02 | 50.0 | 3 | 2.16 | 0.21 |
| 1D | O→B+A | none | 365 | 87 | 21.37 | 18.51 | 0.37 | -0.62 | 0.98 | 58.21 | 1 | 1.54 | 0.38 |
| 1h | O+A only | 4hxEMA200 | 49 | 27 | 18.37 | 12.45 | 0.69 | -0.27 | 0.96 | 50.0 | 1 | 1.07 | 0.55 |
| 1D | A only | WxEMA20 | 190 | 75 | 25.26 | 20.16 | 1.27 | 0.35 | 0.93 | 70.37 | 3 | 0.11 | 0.96 |
| 1h | O+A only | DxEMA100 | 74 | 38 | 14.86 | 16.28 | 0.57 | -0.32 | 0.89 | 40.0 | 1 | 0.98 | 0.61 |
| 1D | O→A→B | W>EMA100 | 67 | 41 | 26.87 | 26.19 | 0.46 | -0.41 | 0.87 | 50.0 | 1 | 0.8 | 0.69 |
| 1D | ALL | WxEMA50 | 176 | 61 | 24.43 | 16.11 | 1.09 | 0.25 | 0.84 | 53.85 | 2 | 0.71 | 0.73 |

## Sel signifikan (q ≤ 0,10)

| tf | cls | gate | n | stocks | success% | cmp_success% | ret% | cmp_ret% | d_ret_pp | stocks_pos% | periods_pos | t_stock | q |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 4h | O→A→B | D>EMA50 | 48 | 37 | 8.33 | 25.63 | -2.66 | -0.39 | -2.27 | 0.0 | 0 | -2.96 | 0.09 |
| 4h | A→O→B | D>EMA100 | 43 | 34 | 18.6 | 27.44 | -2.57 | -0.55 | -2.01 | 0.0 | 0 | -3.08 | 0.07 |
| 4h | B+A only | D>EMA50 | 202 | 61 | 18.32 | 24.01 | -1.6 | 0.18 | -1.78 | 31.25 | 0 | -3.58 | 0.02 |
| 4h | A→O→B | none | 87 | 57 | 19.54 | 26.9 | -2.01 | -0.57 | -1.44 | 33.33 | 0 | -3.71 | 0.01 |
| 4h | B+A only | D>EMA100 | 343 | 78 | 22.45 | 29.11 | -0.25 | 1.17 | -1.41 | 26.42 | 0 | -3.26 | 0.04 |
| 4h | ALL | D>EMA200 | 3707 | 94 | 24.58 | 24.89 | -0.03 | 0.45 | -0.47 | 36.96 | 0 | -4.23 | 0.01 |
| 4h | ALL | D>EMA100 | 3223 | 95 | 24.23 | 24.59 | 0.13 | 0.59 | -0.46 | 36.56 | 0 | -3.95 | 0.01 |
| 1h | ALL | D>EMA200 | 6253 | 94 | 21.81 | 23.21 | -0.38 | -0.14 | -0.24 | 27.96 | 0 | -3.95 | 0.01 |
