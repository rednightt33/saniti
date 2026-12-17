# B/O/A di data latihan (2026-12-17, versi 2: A pemicu utama)

User 2026-12-17: "either B atau O harus terjadi dulu sebelum A... B/O terjadi bareng A. A yang jadi trigger utama. Stick
with that dulu". Setup = tembus Candle A dengan B dan/atau O sebelum A atau di candle A (paling jauh 30 candle); entri open
sesudah A; satu sinyal per Candle 1 (`../LOCK.json`). Versi 1 (semua urutan, entri sesudah kejadian terakhir) diganti; urutan
yang A-nya duluan dibuang.

Skrip: `verification/research/pullback/boa.py` dan `boa_cells.py`. Data latihan saja (sebelum 1 Juli 2025). Tabel lengkap:
`boa_train_cells.csv` (229 sel; 184 terbaca dengan n ≥ 30 dan ≥ 10 saham). `ret%` = hasil per transaksi sesudah
biaya 0,4%; `cmp_` = 20 entri acak yang dicocokkan; `d_ret_pp` = selisih; `stocks_pos%` = saham (≥ 3 sinyal) di atas
pembanding; `periods_pos` = sub-periode positif dari 3; `q` = Benjamini-Hochberg.

## Kesimpulan

- Tidak ada urutan, dengan atau tanpa gate EMA timeframe besar, yang mengungguli entri acak dengan meyakinkan; ketiga sel
  yang signifikan **negatif** (semua sinyal 4 jam / 1 jam dengan harian di atas EMA 100/200).
- Harian terbaik (belum signifikan): O→B+A +1,04 poin (358 sinyal, 87 saham), B→O→A +0,81, B→A +0,47, O→B→A +0,43;
  tembus A tanpa B/O +0,33 (2.443 sinyal, t 2,26, q 0,44). 1 jam: semua sekitar 0.
- Galeri gerakan (harian 60 candle, 1 jam 140 candle sesudah entri; label data disembunyikan; untuk galeri saja syarat bisa
  ditransaksikan BSPA: nilai rata-rata 20 hari ≥ Rp 5 miliar, candle entri tidak terkunci) dikirim ke user untuk menandai
  gerakan yang ia anggap works.

## Kelas tanpa gate

| tf | cls | gate | n | stocks | success% | cmp_success% | ret% | cmp_ret% | d_ret_pp | stocks_pos% | periods_pos | t_stock | q |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1D | ALL | none | 4523 | 98 | 19.9 | 17.86 | -0.42 | -0.76 | 0.34 | 58.33 | 3 | 2.13 | 0.44 |
| 1D | A only | none | 2443 | 98 | 21.49 | 19.23 | -0.33 | -0.66 | 0.33 | 60.0 | 3 | 2.26 | 0.44 |
| 1D | O→B→A | none | 517 | 93 | 15.47 | 15.37 | -0.38 | -0.81 | 0.43 | 44.74 | 2 | 1.08 | 0.7 |
| 1D | B→A | none | 516 | 93 | 18.22 | 14.98 | -1.24 | -1.71 | 0.47 | 56.76 | 2 | 1.53 | 0.56 |
| 1D | O→A | none | 435 | 89 | 18.39 | 17.2 | -0.44 | -0.29 | -0.15 | 51.47 | 2 | 0.13 | 0.96 |
| 1D | O→B+A | none | 358 | 87 | 21.51 | 18.39 | 0.47 | -0.58 | 1.04 | 59.09 | 1 | 1.71 | 0.5 |
| 1D | B+A | none | 149 | 74 | 19.46 | 17.52 | -1.23 | -0.39 | -0.84 | 25.0 | 1 | -0.88 | 0.73 |
| 1D | B→O→A | none | 90 | 51 | 11.11 | 12.44 | -0.5 | -1.31 | 0.81 | 33.33 | 2 | 0.87 | 0.73 |
| 1h | ALL | none | 10095 | 98 | 22.41 | 22.67 | -0.32 | -0.29 | -0.03 | 44.9 | 2 | -0.42 | 0.9 |
| 1h | A only | none | 5972 | 98 | 23.07 | 22.49 | -0.36 | -0.33 | -0.03 | 46.94 | 1 | -0.79 | 0.76 |
| 1h | O→B→A | none | 1321 | 98 | 19.91 | 21.4 | -0.15 | -0.17 | 0.02 | 51.58 | 2 | 0.37 | 0.9 |
| 1h | O→A | none | 874 | 97 | 20.48 | 21.37 | -0.57 | -0.39 | -0.18 | 43.62 | 1 | -0.91 | 0.73 |
| 1h | B→A | none | 745 | 98 | 23.89 | 24.14 | -0.12 | -0.19 | 0.06 | 46.24 | 1 | -0.11 | 0.96 |
| 1h | O→B+A | none | 670 | 97 | 23.43 | 26.69 | -0.2 | -0.17 | -0.03 | 43.18 | 2 | -0.77 | 0.76 |
| 1h | B+A | none | 269 | 86 | 21.93 | 24.42 | -0.36 | -0.3 | -0.06 | 39.22 | 1 | 0.3 | 0.92 |
| 1h | B→O→A | none | 222 | 85 | 18.47 | 20.63 | -0.4 | -0.39 | -0.01 | 29.73 | 2 | 0.41 | 0.9 |
| 4h | ALL | none | 6676 | 98 | 25.28 | 23.53 | 0.03 | -0.09 | 0.11 | 52.04 | 2 | 0.64 | 0.79 |
| 4h | A only | none | 3771 | 98 | 27.92 | 24.18 | 0.35 | 0.01 | 0.34 | 60.2 | 2 | 2.3 | 0.44 |
| 4h | O→B→A | none | 801 | 95 | 24.09 | 20.84 | -0.26 | -0.43 | 0.17 | 53.85 | 2 | 0.97 | 0.73 |
| 4h | B→A | none | 676 | 97 | 18.34 | 22.16 | -0.82 | -0.37 | -0.45 | 39.77 | 0 | -0.75 | 0.76 |
| 4h | O→A | none | 649 | 95 | 23.57 | 24.24 | 0.08 | 0.39 | -0.31 | 48.24 | 1 | -1.19 | 0.64 |
| 4h | O→B+A | none | 471 | 92 | 18.9 | 23.94 | -0.6 | -0.2 | -0.4 | 47.44 | 1 | -0.86 | 0.73 |
| 4h | B+A | none | 194 | 82 | 27.32 | 25.88 | -0.58 | -0.49 | -0.08 | 42.86 | 1 | -0.47 | 0.88 |
| 4h | B→O→A | none | 105 | 47 | 20.0 | 18.38 | -0.49 | -0.84 | 0.35 | 44.44 | 3 | 1.21 | 0.64 |

## 12 sel terbaik (n ≥ 30, ≥ 10 saham)

| tf | cls | gate | n | stocks | success% | cmp_success% | ret% | cmp_ret% | d_ret_pp | stocks_pos% | periods_pos | t_stock | q |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1D | B→A | W>EMA20 | 35 | 24 | 28.57 | 20.29 | 3.85 | 0.81 | 3.04 | 33.33 | 2 | 1.66 | 0.5 |
| 1D | B→A | W>EMA100 | 82 | 42 | 25.61 | 18.9 | 1.56 | -0.74 | 2.3 | 80.0 | 2 | 2.1 | 0.44 |
| 1D | B→A | W>EMA50 | 67 | 33 | 25.37 | 17.84 | 0.9 | -1.31 | 2.21 | 75.0 | 3 | 2.6 | 0.29 |
| 1D | B→A | W>EMA200 | 68 | 33 | 23.53 | 17.06 | 1.14 | -0.66 | 1.8 | 44.44 | 2 | 2.39 | 0.38 |
| 1D | O→B+A | none | 358 | 87 | 21.51 | 18.39 | 0.47 | -0.58 | 1.04 | 59.09 | 1 | 1.71 | 0.5 |
| 1D | A only | WxEMA20 | 91 | 53 | 23.08 | 18.24 | 0.62 | -0.34 | 0.96 | 50.0 | 2 | 1.04 | 0.71 |
| 1D | ALL | WxEMA100 | 47 | 35 | 19.15 | 17.66 | 2.45 | 1.57 | 0.88 | 100.0 | 2 | 0.38 | 0.9 |
| 1D | B→O→A | none | 90 | 51 | 11.11 | 12.44 | -0.5 | -1.31 | 0.81 | 33.33 | 2 | 0.87 | 0.73 |
| 1D | A only | WxEMA50 | 45 | 29 | 28.89 | 16.67 | 0.56 | -0.14 | 0.7 | 100.0 | 3 | 0.03 | 0.99 |
| 1h | O→B→A | DxEMA20 | 40 | 32 | 15.0 | 14.88 | 0.44 | -0.13 | 0.57 | 0.0 | 1 | 0.65 | 0.79 |
| 4h | A only | DxEMA50 | 199 | 79 | 25.13 | 19.45 | 0.72 | 0.19 | 0.53 | 61.76 | 2 | 0.95 | 0.73 |
| 1h | B→A | 4hxEMA50 | 45 | 38 | 28.89 | 18.33 | 0.26 | -0.25 | 0.52 | nan | 2 | 1.0 | 0.73 |

## Sel signifikan (q ≤ 0,10)

| tf | cls | gate | n | stocks | success% | cmp_success% | ret% | cmp_ret% | d_ret_pp | stocks_pos% | periods_pos | t_stock | q |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 4h | ALL | D>EMA200 | 2052 | 94 | 25.73 | 25.62 | 0.09 | 0.5 | -0.41 | 38.2 | 0 | -3.64 | 0.05 |
| 4h | ALL | D>EMA100 | 1767 | 95 | 25.75 | 25.34 | 0.31 | 0.68 | -0.37 | 39.56 | 1 | -3.18 | 0.09 |
| 1h | ALL | D>EMA200 | 3529 | 94 | 22.44 | 23.89 | -0.36 | -0.1 | -0.26 | 27.96 | 0 | -3.37 | 0.07 |
