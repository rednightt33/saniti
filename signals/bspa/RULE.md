# Aturan BSPA (Broker Strength × Price Action)

Nama dan isi aturan ini berasal dari keputusan user 2026-12-13 dan 2026-12-14 (kutipan di bagian terakhir). Kode yang
menghitungnya: `verification/research/algo_pick/fs_pa.py` (pemicu, kondisi, filter, hasil), `bspa_gates.py` (gerbang),
`fs_risk.py` (cut loss dan R). Mesin otomatisnya direncanakan di `EXEC.md` EXEC-SIGNAL-ENGINE (menunggu go).

## 1. Prinsip

- **Setiap saham punya kriteria Broker Strength sendiri.** Untuk setiap saham semua kombinasi dijembrengkan; kombinasi
  yang hasilnya baik (lolos kriteria dan gerbang di bawah) menjadi aturan saham itu. Tidak ada satu aturan untuk semua
  saham.
- Sifatnya mengikuti tren (break candle, filter tren) dengan unsur pembalikan aliran dana (Broker Strength yang membaik
  dari negatif).

## 2. Pemicu dan kondisi (dicek pada candle pemicu, hari H)

| Bagian | Definisi |
|---|---|
| **Pemicu (price action buy)** | Close hari H > high candle A (H-1). Beli di **open H+1** |
| **Broker Strength (BS)** | Rumus FL56: jumlah net beli Rupiah (nilai beli - nilai jual) selama **50 sesi**, semua papan (Regular, Nego, Tunai), satu dari 4 kursi: Institusi-Asing, Institusi-Domestik, Ritel-Asing, Ritel-Domestik (kelas broker `IDX_Broker_Profile` terkini) |
| **K1** | BS H-5 negatif, BS H masih negatif tapi **lebih tinggi** dari H-5 (makin tidak negatif) |
| **K2** | BS H-5 negatif, BS H **positif** (berbalik positif) |
| **K0** | Dalam 5 candle sebelum H, BS **di bawah band** (rata-rata - 1 SD dari 120 sesi sebelumnya, band FL34) dan negatif; dipakai sebagai K0+K1 dan K0+K2 |
| **K3** | BS sempat di bawah band lalu **masuk kembali** ke band (kemarin di bawah batas bawah, hari itu di atas atau sama); dalam 5 sesi sejak itu terjadi pemicu dengan filter SMA (buy on pullback). K3F (break pertama saja) diuji lalu **dibuang** (2026-12-14) |
| **Filter tren** (satu per satu) | Tanpa filter; close > SMA20 / SMA50 / SMA100 / SMA200; ADX(14) >= 25 dan +DI > -DI; SMA20 > SMA50 > SMA200; Efficiency Ratio Kaufman 20 sesi >= 0,3; **Supertrend naik** (lihat 5) |
| **Holding** | 5 dan 10 hari bursa (20 hari dan keluar saat close < low candle sebelumnya ikut dicatat sebagai informasi) |
| **Biaya** | 0,4% per beli + jual |

Satu **aturan** = saham × kursi BS × kondisi (K1, K2, K0+K1, K0+K2, K3) × filter tren × holding.

## 3. Kriteria dan gerbang aturan per saham

| No | Gerbang | Batas |
|---|---|---|
| 9 | Bisa dieksekusi | Sinyal dihitung hanya bila rata-rata nilai transaksi 20 sesi (close × volume, sebelum H) >= **Rp 5 miliar** dan hari masuk H+1 tidak terkunci (high > low) |
| 1 | Sampel | >= **20 sinyal** dan >= **8 kejadian terpisah** (sinyal berjarak minimal sepanjang holding) |
| — | Edge (kriteria user) | Menang > **60%** dan rata-rata return >= **0,33 × ATR(14)% × √holding** (rata-rata atas sinyal aturan itu) |
| 2 | Lebih baik dari pembanding | Rata-rata > rata-rata pemicu dengan filter yang sama tanpa syarat BS, saham dan holding yang sama |
| 3 | Bukan kebetulan | Peluang kebetulan <= 10% (1.000 tarikan acak hari pemicu pembanding saham itu) |
| 6 | Median | Median return > 0 |
| 4 | Lintas periode | Positif di >= 2 dari periode 2019-2021, 2022-2023, 2024-2026 yang punya sinyal (minimal dua) |
| 5 | Tidak bergantung satu trade | Rata-rata tanpa trade terbaik > 0 |
| 7 | Risk/reward | Dengan cut loss di low candle A: R rata-rata >= **0,3** dan payoff >= **1,5** |

Setiap sinyal dicatat lengkap (sukses maupun gagal); gerbang dihitung per aturan dari sinyal-sinyalnya pada setiap
kalibrasi. Belum dipakai: gerbang 8 (aturan tetangga juga lolos) dan 10 (masih ada sinyal dalam 24 bulan).

## 4. Risk/reward per aturan

Per sinyal: harga beli = open H+1; **cut loss = low candle A (H-1)**; risiko = (harga beli - cut loss) / harga beli; hasil
= keluar di cut loss (atau open bila gap di bawahnya) atau close hari terakhir holding, minus biaya; **R** = hasil /
risiko. Per aturan: menang, untung dan rugi rata-rata, **payoff** = untung rata-rata / rugi rata-rata, **expectancy**
(expected return historis) = rata-rata hasil semua sinyal, **R rata-rata**. Hasil dengan dan tanpa cut loss dicatat;
pilihan memakai cut loss ditentukan per aturan (cut loss memperkecil rugi terburuk tetapi menurunkan rata-rata di banyak
aturan). Contoh BULL (Institusi-Domestik K0+K1, holding 5 hari): 20 sinyal, menang 65%, risiko rata-rata 11,2%, untung
+13,3% / rugi -6,5%, payoff 2,1, expectancy +6,4%, R rata-rata 1,09.

## 5. Supertrend

Garis trailing stop dari volatilitas (Terminal `calc/indicators.ts`, ATR 10, faktor 3): pita atas dan bawah = harga
tengah candle (high+low)/2 ± 3 × ATR; selama close di atas pita bawah garisnya berada di bawah harga (tren naik) dan
hanya bisa naik; close menembus ke bawahnya membalik ke tren turun. "Supertrend naik" = garis di bawah harga pada hari H.

## 6. Hasil sejauh ini

- 74 saham (`verification/research/algo_pick/swing_results/bspa_gates_2026-12-14.txt`, `bspa_gates.csv`): 6.165 aturan
  dengan >= 20 sinyal; lolos kriteria user 225; lolos semua gerbang **157 aturan di 20 saham** (TPIA, ENRG, WIFI, BRIS,
  BRPT, BUMI, ANTM, BBNI, MLPL, PTPP, ISAT, HRUM, SCMA, RAJA, OASA, PSAB, TINS, INDF, JPFA, ESSA). Institusi-Asing (K1,
  K0+K1, K3) paling sering; ADX >= 25 dan Supertrend sering muncul di aturan dengan R tertinggi.
- Peringatan: aturan dipilih dengan seluruh data. Saat dipilih hanya dengan data sampai 2023 (uji pada 54 saham),
  aturan yang lolos tidak bertahan di 2024-2026. Rekam jejak maju di mesin sinyal yang menentukan.
- Hasil lain: `results/` (matriks 54 saham, matriks 20 saham bank/telco/consumer, aturan per saham dengan tanggal sinyal).

## 7. Keputusan user (kutipan)

- 2026-12-13: per saham, "win rate di atas 60%, positive return min 5%, min sample 20 ... holding period 5 dan 10, beserta
  dengan filtering SMA"; "setiap ticker punya kriteria broker strength-nya masing-masing"; nama BSPA (diusulkan agent).
- 2026-12-13: band "Ok" (120 sesi, 1 SD, 5 candle); "Harus di tutup diatas"; filter tren tambahan "Sure, boleh
  ditambahkan"; batas return "Nomor 2, oke" (0,33 × ATR × √holding menggantikan 5%); K3 "Masukkan dulu deh K3 ini ke
  dokumentasi".
- 2026-12-14: "drop K3F"; gerbang "1-7 dan 9 masukan sekarang"; likuiditas "5M oke"; kejadian terpisah "tetap 8 Ok".

## 8. XGBoost di atas pemicu BSPA (eksplorasi 2026-12-14)

User 2026-12-14: "Bagaimana kita bisa menerapkan XGBoost dalam case ini? ... silakan masuk ke mode extreme explore".
`verification/research/algo_pick/xgb_bspa.py`, hasil `swing_results/xgb_bspa_*`. Sampel = setiap pemicu (close > high
kemarin) di 74 saham, 38 fitur pada hari H (Broker Strength 4 kursi: level, skor-z band, perubahan 5 hari, di bawah band,
masuk kembali; tren; momentum; volatilitas; IHSG; likuiditas); target return 10 hari > 0. Walk-forward per tahun
2022-2026 (latih hanya dengan pemicu yang hasilnya selesai sebelum tahun uji), ambang = 20% teratas prediksi data latih.

| Metode (2022-2026, out of sample) | Sinyal | Rata-rata 10 hari | Menang | Tahun lebih baik dari semua pemicu |
|---|---|---|---|---|
| Semua pemicu | 14.767 | +0,04% | 42,2% | - |
| Aturan BSPA per saham (dipilih sebelum tahun uji) | 969 | +0,38% | 43,3% | 3 dari 5 |
| XGBoost per saham | 4.173 | -0,31% | 43,0% | 2 dari 5 |
| **XGBoost gabungan semua saham** | 3.083 | **+1,20%** | 44,6% | **5 dari 5** |
| XGBoost gabungan tanpa fitur Broker Strength | 3.406 | +0,67% | 42,9% | 4 dari 5 |
| XGBoost gabungan hanya fitur Broker Strength | 2.641 | -0,05% | 42,5% | 3 dari 5 |
| XGBoost gabungan tanpa fitur IHSG | 2.585 | +1,32% | 45,8% | 4 dari 5 |

Arti: belajar dari semua saham sekaligus mengalahkan memilih aturan per saham; Broker Strength menambah sekitar +0,5% per
trade, tetapi hanya bila digabung dengan fitur tren dan momentum (sendirian tidak berguna). Edge masih tipis (median
negatif, menang < 50%).

Fitur per kursi (2026-12-14, `XGB_SEATS=30`): 30 broker teraktif × Asing/Domestik, level 50 hari dan perubahan 5 hari
(120 fitur), ditambah ke model gabungan: rata-rata 10 hari turun ke +0,65% (4 dari 5 tahun), dari +1,20% tanpa fitur
kursi; hanya fitur kursi: +0,18%. Kepentingan tersebar rata (tidak ada kursi yang menonjol): kursi mentah menambah derau,
bukan sinyal. Kombinasi kursi (jumlah beberapa broker × jenis investor) perlu dibentuk dulu sebagai fitur (kelompok yang
dipelajari atau ditemukan), bukan dibiarkan dicari pohon dari kursi satu per satu.

## 9. Kombinasi kursi: Lasso (A) dan kelompok bergerak bareng (B) (2026-12-14)

User 2026-12-14: "Ok, hitung Lasso dan kelompok bergerak bareng untuk 74 saham". `combo_ab.py`, `combo_eval.py`; definisi
kombinasi per saham per tahun: `verification/research/algo_pick/swing_results/combos.csv`; hasil
`combo_eval_2026-12-14.txt`, `combo_walkforward.csv`. Walk-forward 2022-2026 (kombinasi dibentuk dari data sebelum tahun
uji). Lasso menemukan kursi hanya di 111 dari 370 saham-tahun (median 3 kursi) dan sinyalnya rata-rata -0,32% per 10 hari
(lebih buruk dari semua pemicu +0,04%): tidak dipakai. Kelompok bergerak bareng (B): rata-rata +0,10%; kondisi K0+K2
(kelompok sempat sangat negatif lalu berbalik positif) +4,8% (menang 48%, 406 kejadian, 72 saham) tetapi bertumpu pada
2025 dan beberapa trade ekstrem (PADI, BNBR; tanpa 1% trade terbesar +1,9%; 2026 -3,6%; hanya 30 dari 72 saham positif);
kelompok "asing institusi" K0+K2 paling konsisten (+4,0%, menang 54%, 139 kejadian). Pemilihan aturan per saham
walk-forward, holding 10 hari: kursi FL56 saja +0,38% (menang 43%), kombinasi saja +1,35% (47%), keduanya +0,48% (45%);
per tahun berganti-ganti.
