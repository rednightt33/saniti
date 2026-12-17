# B/O/A di data latihan (2026-12-17, versi 3: label works dari mata user)

Aturan: A pemicu utama, B dan/atau O sebelum A atau di candle A (paling jauh 30 candle), entri open sesudah A, satu sinyal per
Candle 1. Label utama `works` (`../LOCK.json` version_2, user "A"): dalam 60 candle harian / 90 candle 4 jam / 140 candle
1 jam sesudah entri, puncak tertinggi ≥ 10% di atas entri dan kenaikan itu ≥ 2× penurunan sebelum puncaknya. Cek dagang:
aturan 2R versi 1. Pembanding: 20 entri acak yang dicocokkan per sinyal, dengan aturan yang sama. Data latihan saja (jendela
sinyal selesai sebelum 1 Juli 2025).

Skrip: `verification/research/pullback/boa.py`, `boa_cells.py`. Tabel lengkap: `boa_train_cells.csv` (355 sel; 311
terbaca). `works%` dan `cmp_works%` = proporsi works sinyal dan pembanding; `d_works_pp` = selisihnya; `d_ret_pp` = selisih hasil
per transaksi aturan 2R; `stocks_pos%`, `periods_pos`, `t_stock` dan `q` membaca works di atas pembanding. Gate `<EMA` (timeframe
besar di bawah EMA) ditambahkan sesudah tabel pertama menunjukkan sisi `>EMA` lebih buruk dari pembanding; ikut dihitung
sebagai percobaan.

## Kesimpulan

- Gate "timeframe besar di atas EMA" membuat B/O/A **lebih buruk** dari entri acak; "di bawah EMA" membuatnya lebih baik, di
  ketiga timeframe dan di EMA 20/50/100/200. B/O/A bekerja sebagai rally sesudah jatuh, bukan pullback dalam tren naik.
- Terkuat: harian O→B+A (outlier lalu BDO di candle A) dengan mingguan di bawah EMA 50: works 46,8% vs 33,6% (+13,2 poin),
  252 sinyal, 81 saham, 64% saham positif, t 4,45; cek 2R +2,18 poin per transaksi. Sama arahnya di EMA 20/100/200.
- 1 jam B→O→A dengan harian di bawah EMA 200: +10,6 poin (163 sinyal, 3 dari 3 periode); 1 jam O→A dengan harian di bawah
  EMA 200: +6,5 poin (536 sinyal, 3 dari 3); 4 jam tembus A saja dengan harian di bawah EMA 200: +3,1 poin (2.603 sinyal, 3 dari 3).
- Semua sinyal dengan timeframe besar di bawah EMA: +2,0 sampai +2,6 poin (ribuan sinyal, q ≤ 0,04).
- Ini data latihan; sisi `<EMA` dipilih sesudah melihat hasil. Bukti baru ada di uji akhir sekali di periode terkunci.

## Kelas tanpa gate

| tf | cls | gate | n | stocks | works% | cmp_works% | d_works_pp | success% | cmp_success% | d_ret_pp | stocks_pos% | periods_pos | t_stock | q |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1D | ALL | none | 4393 | 96 | 42.59 | 41.17 | 1.42 | 19.76 | 17.82 | 0.31 | 60.0 | 2 | 2.56 | 0.09 |
| 1D | A only | none | 2385 | 96 | 43.23 | 42.45 | 0.77 | 21.47 | 19.1 | 0.3 | 55.91 | 2 | 1.17 | 0.51 |
| 1D | B→A | none | 507 | 93 | 41.03 | 38.02 | 3.01 | 17.95 | 15.33 | 0.37 | 52.05 | 3 | 2.51 | 0.1 |
| 1D | O→B→A | none | 497 | 93 | 40.85 | 40.26 | 0.58 | 15.49 | 15.09 | 0.38 | 49.33 | 2 | 1.45 | 0.44 |
| 1D | O→A | none | 412 | 87 | 42.96 | 43.46 | -0.5 | 17.72 | 17.71 | -0.27 | 50.0 | 2 | -0.42 | 0.88 |
| 1D | O→B+A | none | 346 | 85 | 44.8 | 37.38 | 7.41 | 20.52 | 17.38 | 1.15 | 55.38 | 2 | 2.57 | 0.09 |
| 1D | B+A | none | 147 | 73 | 42.18 | 43.3 | -1.12 | 19.73 | 18.3 | -0.81 | 36.84 | 1 | 0.18 | 0.95 |
| 1D | B→O→A | none | 84 | 47 | 35.71 | 30.48 | 5.24 | 11.9 | 13.87 | 1.04 | 37.5 | 1 | 1.02 | 0.58 |
| 1h | ALL | none | 9787 | 98 | 31.2 | 30.91 | 0.29 | 22.58 | 22.56 | -0.0 | 59.18 | 2 | 0.44 | 0.87 |
| 1h | A only | none | 5792 | 98 | 30.59 | 30.85 | -0.26 | 23.33 | 22.39 | 0.0 | 48.98 | 1 | -0.98 | 0.59 |
| 1h | O→B→A | none | 1276 | 98 | 31.35 | 31.2 | 0.15 | 19.83 | 21.25 | 0.01 | 54.26 | 1 | -0.32 | 0.92 |
| 1h | O→A | none | 857 | 96 | 30.11 | 28.72 | 1.38 | 20.54 | 21.34 | -0.17 | 48.39 | 2 | 0.35 | 0.9 |
| 1h | B→A | none | 711 | 97 | 36.29 | 34.59 | 1.7 | 24.19 | 23.76 | 0.07 | 54.95 | 2 | 1.49 | 0.43 |
| 1h | O→B+A | none | 651 | 97 | 30.41 | 30.25 | 0.16 | 23.66 | 26.22 | 0.06 | 52.27 | 2 | -0.6 | 0.8 |
| 1h | B+A | none | 258 | 86 | 32.56 | 32.13 | 0.43 | 21.71 | 24.42 | -0.03 | 45.1 | 2 | 0.91 | 0.62 |
| 1h | B→O→A | none | 221 | 84 | 34.84 | 28.19 | 6.65 | 18.55 | 21.65 | -0.01 | 45.95 | 3 | 1.75 | 0.33 |
| 4h | ALL | none | 6594 | 98 | 44.15 | 43.35 | 0.8 | 25.28 | 23.43 | 0.14 | 56.12 | 3 | 1.28 | 0.48 |
| 4h | A only | none | 3705 | 98 | 45.99 | 44.26 | 1.73 | 27.94 | 23.96 | 0.45 | 63.92 | 3 | 1.93 | 0.26 |
| 4h | O→B→A | none | 799 | 95 | 39.17 | 38.84 | 0.34 | 24.03 | 21.18 | 0.09 | 47.78 | 1 | 0.41 | 0.89 |
| 4h | B→A | none | 674 | 97 | 41.25 | 43.69 | -2.45 | 18.4 | 22.04 | -0.46 | 32.95 | 0 | -1.25 | 0.48 |
| 4h | O→A | none | 644 | 94 | 44.25 | 45.07 | -0.82 | 23.6 | 23.89 | -0.34 | 40.0 | 1 | -0.48 | 0.87 |
| 4h | O→B+A | none | 468 | 92 | 42.74 | 41.35 | 1.39 | 18.8 | 24.56 | -0.56 | 51.28 | 2 | 1.06 | 0.57 |
| 4h | B+A | none | 191 | 82 | 42.41 | 45.5 | -3.09 | 27.75 | 25.68 | -0.22 | 35.71 | 1 | -1.84 | 0.28 |
| 4h | B→O→A | none | 105 | 47 | 43.81 | 38.33 | 5.48 | 20.0 | 18.57 | 0.32 | 50.0 | 3 | 1.6 | 0.42 |

## Sel signifikan (q ≤ 0,10)

| tf | cls | gate | n | stocks | works% | cmp_works% | d_works_pp | success% | cmp_success% | d_ret_pp | stocks_pos% | periods_pos | t_stock | q |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1h | O→A | 4hxEMA50 | 38 | 29 | 47.37 | 30.53 | 16.84 | 21.05 | 14.74 | 0.08 | 100.0 | 2 | 2.7 | 0.08 |
| 1h | O→A | DxEMA20 | 35 | 27 | 40.0 | 23.43 | 16.57 | 17.14 | 18.43 | -0.43 | 50.0 | 2 | 2.68 | 0.08 |
| 1D | O→B+A | W<EMA100 | 236 | 80 | 47.46 | 33.58 | 13.88 | 21.61 | 15.02 | 2.44 | 63.04 | 2 | 4.05 | 0.01 |
| 1D | O→B+A | W<EMA50 | 252 | 81 | 46.83 | 33.59 | 13.23 | 21.43 | 15.71 | 2.18 | 64.0 | 2 | 4.45 | 0.0 |
| 1D | O→B+A | W<EMA200 | 249 | 81 | 46.59 | 35.16 | 11.43 | 22.09 | 15.92 | 1.94 | 58.0 | 2 | 3.36 | 0.03 |
| 1h | B→O→A | D<EMA200 | 163 | 78 | 37.42 | 26.87 | 10.55 | 18.4 | 20.55 | 0.17 | 46.15 | 3 | 2.9 | 0.06 |
| 1h | B→O→A | D<EMA100 | 169 | 79 | 36.09 | 26.3 | 9.79 | 17.75 | 20.77 | -0.08 | 46.43 | 3 | 2.8 | 0.07 |
| 1h | B→O→A | 4h<EMA200 | 175 | 80 | 34.29 | 25.63 | 8.66 | 17.71 | 21.09 | -0.14 | 48.28 | 3 | 2.65 | 0.09 |
| 1D | O→B+A | W<EMA20 | 306 | 83 | 44.77 | 36.32 | 8.45 | 20.59 | 17.24 | 1.26 | 61.4 | 2 | 3.25 | 0.04 |
| 1h | B→A | D>EMA50 | 233 | 82 | 47.64 | 40.13 | 7.51 | 26.61 | 23.33 | 0.36 | 72.97 | 3 | 2.58 | 0.09 |
| 1D | O→B+A | none | 346 | 85 | 44.8 | 37.38 | 7.41 | 20.52 | 17.38 | 1.15 | 55.38 | 2 | 2.57 | 0.09 |
| 1h | O→A | D<EMA200 | 536 | 91 | 35.63 | 29.14 | 6.49 | 21.27 | 21.23 | 0.03 | 60.0 | 3 | 2.62 | 0.09 |
| 4h | A only | D<EMA200 | 2603 | 98 | 46.25 | 43.16 | 3.09 | 27.97 | 23.55 | 0.64 | 64.95 | 3 | 2.86 | 0.07 |
| 4h | A only | D<EMA100 | 2684 | 98 | 45.94 | 43.13 | 2.81 | 28.24 | 23.95 | 0.58 | 62.89 | 3 | 2.84 | 0.07 |
| 1D | ALL | W<EMA50 | 3363 | 96 | 42.94 | 40.36 | 2.58 | 19.63 | 17.49 | 0.47 | 65.96 | 2 | 3.5 | 0.02 |
| 1D | ALL | W<EMA100 | 3379 | 96 | 42.59 | 40.16 | 2.42 | 19.74 | 17.4 | 0.45 | 64.21 | 2 | 3.23 | 0.04 |
| 4h | ALL | D<EMA200 | 4564 | 98 | 44.0 | 41.58 | 2.42 | 25.09 | 22.53 | 0.36 | 69.39 | 3 | 3.45 | 0.02 |
| 1D | ALL | W<EMA20 | 3664 | 96 | 42.71 | 40.46 | 2.25 | 19.76 | 17.68 | 0.42 | 62.11 | 2 | 3.66 | 0.02 |
| 1D | ALL | W<EMA200 | 3542 | 96 | 43.03 | 40.97 | 2.06 | 19.99 | 17.47 | 0.43 | 65.26 | 2 | 3.13 | 0.04 |
| 1h | ALL | D<EMA200 | 6381 | 98 | 31.09 | 29.08 | 2.01 | 22.68 | 21.84 | 0.12 | 68.37 | 3 | 3.41 | 0.03 |
| 4h | ALL | D<EMA100 | 4852 | 98 | 43.53 | 41.63 | 1.9 | 25.08 | 22.79 | 0.29 | 63.27 | 3 | 2.75 | 0.07 |
| 1h | ALL | 4h<EMA200 | 6577 | 98 | 30.09 | 28.67 | 1.42 | 22.32 | 21.94 | 0.06 | 62.24 | 3 | 2.81 | 0.07 |
| 1D | ALL | none | 4393 | 96 | 42.59 | 41.17 | 1.42 | 19.76 | 17.82 | 0.31 | 60.0 | 2 | 2.56 | 0.09 |
| 1h | ALL | 4h>EMA200 | 3210 | 95 | 33.49 | 35.51 | -2.02 | 23.12 | 23.83 | -0.14 | 35.79 | 0 | -2.77 | 0.07 |
| 4h | ALL | D>EMA100 | 1742 | 95 | 45.87 | 48.14 | -2.28 | 25.83 | 25.21 | -0.28 | 41.11 | 0 | -3.15 | 0.04 |
| 1h | A only | 4h>EMA200 | 1858 | 95 | 32.45 | 35.02 | -2.56 | 23.9 | 23.44 | -0.11 | 37.89 | 2 | -2.57 | 0.09 |
| 4h | ALL | D>EMA200 | 2030 | 93 | 44.48 | 47.33 | -2.84 | 25.71 | 25.44 | -0.36 | 37.08 | 0 | -2.95 | 0.06 |
| 1h | ALL | D>EMA200 | 3406 | 94 | 31.42 | 34.33 | -2.92 | 22.4 | 23.89 | -0.24 | 33.7 | 0 | -4.11 | 0.01 |
| 1h | A only | D>EMA200 | 1949 | 94 | 31.55 | 34.48 | -2.92 | 22.78 | 23.59 | -0.19 | 32.22 | 1 | -3.18 | 0.04 |
| 4h | O→A | D>EMA200 | 246 | 73 | 42.28 | 48.33 | -6.06 | 24.39 | 26.2 | -0.76 | 33.33 | 0 | -2.8 | 0.07 |
| 1h | O→A | D>EMA200 | 321 | 78 | 20.87 | 28.02 | -7.15 | 19.31 | 21.51 | -0.51 | 27.78 | 0 | -2.8 | 0.07 |
| 4h | B→A | D>EMA100 | 125 | 60 | 49.6 | 57.36 | -7.76 | 22.4 | 28.6 | -1.26 | 31.58 | 0 | -3.01 | 0.05 |
| 4h | B→A | D>EMA200 | 176 | 65 | 44.32 | 53.12 | -8.81 | 19.32 | 26.62 | -1.43 | 22.58 | 0 | -3.64 | 0.02 |
| 1D | O→B→A | W>EMA50 | 105 | 55 | 37.14 | 47.62 | -10.48 | 11.43 | 16.29 | -1.44 | 15.38 | 0 | -3.0 | 0.05 |
| 1D | O→B→A | W>EMA20 | 30 | 26 | 20.0 | 38.17 | -18.17 | 6.67 | 9.33 | -2.34 | 0.0 | 0 | -2.64 | 0.09 |
