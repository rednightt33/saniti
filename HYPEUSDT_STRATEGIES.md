# Strategi HYPEUSDT

Dokumen ini khusus HYPEUSDT. Isinya 13 setup yang dicatat dari riset 24–26 Desember 2026: aturan lengkapnya, statistiknya, risk and reward-nya, cara membacanya, dan bagaimana tiap setup ditemukan, termasuk komponen apa saja yang di-grid.

- **Status:** hasil riset. Belum terpasang di EDGE dan belum diuji dengan uang sungguhan atau data baru.
- **Data:** candle HYPE-USDT dari KuCoin (5 menit, 1 jam, 4 jam, harian), 7 Desember 2024 sampai 24 Desember 2026.
- **Fast trade (Merah A sampai F):** enam strategi titik merah EDGE Volatile, dicatat 27 Desember 2026, ada di [bagian 8](#8-fast-trade--titik-merah-edge-volatile). Bagian 1 sampai 7 hanya membahas 13 setup di atas.
- **Tidak dimuat:** S1 sampai S5 (strategi puncak tanpa syarat high baru), karena tidak punya keunggulan atau rugi. Keputusan pengguna, 26 Desember 2026.
- **Peringatan utama:** setiap setup dicari dan diuji di data yang sama. Angka di sini menggambarkan masa lalu HYPE; hasil ke depan kemungkinan lebih rendah. Bagian 6 dan 7 menjelaskan sebabnya.

## 1. Ringkasan

| Setup | Ide | Trade | Win rate | Rata-rata menang | Rata-rata kalah | Expectancy | Selang 95% | Profit factor | Peluang kebetulan | Kelas |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **Beli 1** | Beli di ekor koreksi (pita −3%) | 24 | 54,2% | +2,07R | −1,33R | +0,51R | −0,26 … +1,29R | 1,84 | 0,4% | B |
| **Beli 2** | Beli saat harga jatuh di luar kebiasaannya (EDGE Volatile) | 30 | 60,0% | +2,06R | −1,38R | +0,68R | +0,04 … +1,33R | 2,23 | 0,9% | A |
| **Beli 3** | Beli 1 + Supertrend sudah turun | 14 | 71,4% | +2,08R | −1,31R | +1,11R | +0,08 … +2,15R | 3,98 | 95,8% | C |
| **Beli 4** | Beli 1 + volatilitas sedang tinggi | 15 | 80,0% | +2,07R | −1,21R | +1,41R | +0,66 … +2,17R | 6,82 | 16,4% | C |
| **Beli 5** | Beli di koreksi sangat dalam (pita −5%), pemicu 1 jam | 11 | 72,7% | +2,08R | −1,11R | +1,21R | +0,21 … +2,21R | 4,98 | 1,2% | A |
| **Short 1** | Jual saat 1 jam dan 4 jam melemah (EMA5) | 26 | 57,7% | +2,18R | −1,23R | +0,74R | −0,20 … +1,67R | 2,41 | 1,3% | B |
| **Short 2** | Sama, EMA7 | 27 | 59,3% | +2,22R | −1,24R | +0,81R | −0,16 … +1,78R | 2,60 | 1,3% | B |
| **Short 3** | Sama, EMA10 | 32 | 53,1% | +2,19R | −1,27R | +0,57R | −0,33 … +1,47R | 1,96 | 4,8% | B |
| **Short 4** | Sama, EMA12 | 37 | 54,1% | +2,18R | −1,25R | +0,60R | −0,11 … +1,32R | 2,04 | 4,4% | B |
| **Short 5** | Short 3 + harian juga melemah | 20 | 65,0% | +2,21R | −1,13R | +1,04R | +0,27 … +1,81R | 3,63 | 90,0% | C |
| **Puncak 2 jam** | Jual puncak yang tajam dan singkat (≤ 2 jam) | 16 | 68,8% | +2,12R | −1,20R | +1,08R | +0,23 … +1,94R | 3,87 | 59,3% | C |
| **Puncak 4 jam** | Sama, ≤ 4 jam | 24 | 66,7% | +2,11R | −1,20R | +1,01R | +0,33 … +1,68R | 3,52 | 10,2% | C |
| **Puncak 6 jam** | Sama, ≤ 6 jam | 25 | 64,0% | +2,11R | −1,19R | +0,92R | +0,25 … +1,59R | 3,17 | 25,1% | C |

Kelas:

- **A · Paling kuat.** Selang 95% di atas nol, dan hasilnya sulit dijelaskan oleh kebetulan. Lolos hanya kalau ukuran posisi mengikuti jarak stop loss (satuan R).
- **B · Saringan nyata, untung belum pasti.** Saringannya terbukti membedakan trade bagus dan jelek, tetapi selang 95% masih memuat nol.
- **C · Bagus di angka, bisa kebetulan.** Setup ini saringan tambahan di atas setup lain. Tambahannya belum terbukti lebih baik daripada saringan yang dipilih acak.

**13 setup ini bukan 13 bukti terpisah.** Beli 1–4 hanya berisi 44 trade yang berbeda, Beli 5 11 trade, Short 1–5 40 trade, dan Puncak 25 trade. Totalnya 120 trade berbeda dalam dua tahun.

## 2. Cara membaca

| Istilah | Artinya |
| --- | --- |
| **R (satuan risk)** | 1R = jarak dari entry ke stop loss. Kalau Anda mempertaruhkan $100 per trade, +2R berarti untung $200 dan −1,2R berarti rugi $120. |
| **Risk : reward rencana** | 1 : 2 di semua setup. Target selalu dua kali jarak stop loss. |
| **Expectancy** | Rata-rata hasil per trade sesudah biaya, menang dan kalah digabung. +0,5R berarti rata-rata untung setengah dari yang dipertaruhkan. |
| **Titik impas (break-even win rate)** | Win rate minimum supaya tidak rugi. Di sini 34–40%, karena menang lebih besar daripada kalah. |
| **Profit factor** | Total untung dibagi total rugi. Di atas 1 berarti untung. |
| **Selang 95%** | Kisaran expectancy yang masih masuk akal mengingat jumlah trade yang sedikit. Kalau memuat nol, untungnya belum pasti. |
| **Peluang kebetulan** | Pencarian yang sama diulang pada hasil trade yang diacak. Angkanya adalah seberapa sering kebetulan menghasilkan setup sebagus ini. Di bawah 5% berarti sulit dijelaskan oleh kebetulan. |
| **Satu posisi sekaligus** | Sinyal baru dilewati selama posisi setup itu masih terbuka. Semua statistik memakai aturan ini. |
| **Candle yang sudah selesai** | Semua kondisi dibaca dari candle yang sudah ditutup, supaya tidak mengintip masa depan. |

Urutan membaca satu setup: lihat selang 95% dan peluang kebetulan dulu, baru win rate. Win rate tinggi dari 15 trade lebih lemah daripada win rate sedang dari 30 trade.

## 3. Detail strategi

### Yang berlaku untuk semua setup

- **Biaya:** 0,2% per trade, sudah dipotong dari semua angka. Biaya pendanaan (funding) untuk short dan selisih harga eksekusi tidak dihitung.
- **Entry:** harga open candle sesudah candle pemicu.
- **Candle 1 dan Candle A** (EDGE Price Action, lookback 30, sumber Close). Untuk beli: Candle 1 = candle dengan low terendah dari 30 candle terakhir yang selesai; Candle A = candle pertama sebelum Candle 1 yang high-nya lebih tinggi daripada high Candle 1; pemicunya close di atas high Candle A. Untuk short semuanya dibalik.
- **Tanpa batas waktu.** Posisi ditutup hanya oleh stop loss, SL darurat, atau target.

Setelan indikator:

| Indikator | Setelan | Kode EDGE |
| --- | --- | --- |
| EDGE Extract (BDO BULL) | bawaan: EMA 23, median 4, ATR 14, smooth 5 | I59 `alpha_extract` |
| EDGE Divergence (bull div / bear div) | bawaan "Original (SMI extreme)"; dihitung sejak candle konfirmasi, bukan sejak label di chart | I60 `alpha_divergence` |
| EDGE Price Action BUY / SELL | lookback 30, sumber **Close** (bawaan EDGE: wick) | I56 / I57 |
| EDGE SMA Band | SMA 50; persentase pita dicari lewat grid | I65 `alpha_sma_band` |
| EDGE Volatile | EMA, MA Period 50, Rolling Lookback 100, Z-Score 1,5 (Decile tidak berpengaruh) | I54 `alpha_volatile` |
| EDGE ATR Score | bawaan: ATR 14, lookback 100. Skor **rendah** = pergerakan sedang liar | I66 `alpha_atr_score` |
| EDGE Stochastic | Pullback Tuner 5, garis WT1 | I63 `alpha_stochastic` |
| Supertrend | ATR 10, faktor 3 | I09 `supertrend` |
| RSI / Bollinger %B / ATR | 14 / 20 dengan 2 simpangan baku / 14 | I13, I28, I30 |

Rumusnya ada di `apps/edge-bff/terminal/src/calc/indicators.ts` dan `apps/edge-bff/terminal/src/lab/index.ts`.

### Beli 1 · Ekor koreksi, pita bawah 3%

Ide: saat tren 1 jam masih naik, koreksi yang jatuh jauh di bawah rata-ratanya cenderung memantul.

| Langkah | Aturan |
| --- | --- |
| 1. Tren | Close 1 jam terakhir di atas EMA100 1 jam, dicek saat pemicu |
| 2. Lokasi | Low 5 menit menyentuh SMA50 1 jam × 0,97 (3% di bawah garis tengah) dalam 4 jam sebelum BULL |
| 3. Sinyal | EDGE Extract memunculkan BULL di 5 menit |
| 4. Pemicu | Close 5 menit di atas Candle A, paling lama 20 candle 5 menit sesudah BULL |
| Stop loss | Close 5 menit pertama di bawah low Candle 1 |
| Target | Close 5 menit pertama di entry + 2 × risk |

| Ukuran | Nilai |
| --- | --- |
| Trade (satu posisi sekaligus) / semua sinyal | 24 / 25 |
| Win rate / titik impas | 54,2% / 39,1% |
| Rata-rata menang / kalah | +2,07R / −1,33R |
| Expectancy per trade (selang 95%) | +0,51R (−0,26 … +1,29R) |
| Profit factor | 1,84 |
| Jarak stop loss: median (terkecil – terbesar) | 1,5% (0,6% – 4,6%) |
| Target: median | 2,9% dari harga entry |
| Lama posisi: median / terlama | 1,9 jam / 43 jam |
| Penurunan terdalam / rugi beruntun terpanjang | −4,5R / 3 |
| Frekuensi | sekitar 12 trade per tahun |

### Beli 2 · Harga jatuh di luar kebiasaannya (EDGE Volatile)

Ide: sama dengan Beli 1, tetapi "jatuh jauh" diukur dengan pita yang lebarnya menyesuaikan volatilitas, bukan persentase tetap.

Aturannya sama dengan Beli 1 kecuali langkah 2:

| Langkah | Aturan |
| --- | --- |
| 2. Lokasi | EDGE Volatile 1 jam (EMA, 50 / 100 / 1,5) berada di luar pita **bawah** pada salah satu dari 4 candle 1 jam terakhir saat BULL muncul |

| Ukuran | Nilai |
| --- | --- |
| Trade (satu posisi sekaligus) / semua sinyal | 30 / 32 |
| Win rate / titik impas | 60,0% / 40,2% |
| Rata-rata menang / kalah | +2,06R / −1,38R |
| Expectancy per trade (selang 95%) | +0,68R (+0,04 … +1,33R) |
| Profit factor | 2,23 |
| Jarak stop loss: median (terkecil – terbesar) | 1,0% (0,4% – 2,4%) |
| Target: median | 2,0% dari harga entry |
| Lama posisi: median / terlama | 1,9 jam / 21 jam |
| Penurunan terdalam / rugi beruntun terpanjang | −4,9R / 3 |
| Frekuensi | sekitar 15 trade per tahun |

Hati-hati: setelan ini bagus hanya di satu titik grid. Setelan tetangganya jauh lebih lemah (bagian 6.3).

### Beli 3 · Beli 1 + Supertrend 1 jam sudah turun

Semua aturan Beli 1, ditambah: Supertrend 1 jam sudah berbalik turun saat pemicu. Artinya koreksinya cukup keras untuk membalik Supertrend, padahal harga masih di atas EMA100.

| Ukuran | Nilai |
| --- | --- |
| Trade (satu posisi sekaligus) / semua sinyal | 14 / 15 |
| Win rate / titik impas | 71,4% / 38,6% |
| Rata-rata menang / kalah | +2,08R / −1,31R |
| Expectancy per trade (selang 95%) | +1,11R (+0,08 … +2,15R) |
| Profit factor | 3,98 |
| Jarak stop loss: median (terkecil – terbesar) | 1,5% (0,6% – 2,7%) |
| Target: median | 2,9% dari harga entry |
| Lama posisi: median / terlama | 2,2 jam / 43 jam |
| Penurunan terdalam / rugi beruntun terpanjang | −2,8R / 2 |
| Frekuensi | sekitar 7 trade per tahun |

### Beli 4 · Beli 1 + ATR Score 1 jam 50 atau kurang

Semua aturan Beli 1, ditambah: EDGE ATR Score 1 jam 50 atau kurang saat pemicu. Skor rendah berarti pergerakan 1 jam sedang lebih liar daripada biasanya.

| Ukuran | Nilai |
| --- | --- |
| Trade (satu posisi sekaligus) / semua sinyal | 15 / 16 |
| Win rate / titik impas | 80,0% / 37,0% |
| Rata-rata menang / kalah | +2,07R / −1,21R |
| Expectancy per trade (selang 95%) | +1,41R (+0,66 … +2,17R) |
| Profit factor | 6,82 |
| Jarak stop loss: median (terkecil – terbesar) | 1,4% (0,6% – 2,3%) |
| Target: median | 2,8% dari harga entry |
| Lama posisi: median / terlama | 2,2 jam / 43 jam |
| Penurunan terdalam / rugi beruntun terpanjang | −1,3R / 1 |
| Frekuensi | sekitar 8 trade per tahun |

Hati-hati: di kelompok koreksi yang lebih dangkal (pita 1,5–3%) arah saringan ini terbalik.

### Beli 5 · Koreksi sangat dalam, pemicu 1 jam

Ide: koreksi 5% di bawah rata-rata saat tren masih naik, dengan konfirmasi yang lebih lambat tetapi lebih kuat.

| Langkah | Aturan |
| --- | --- |
| 1. Tren | Close 1 jam di atas EMA100 1 jam, dicek saat pemicu |
| 2. Lokasi | Low 5 menit menyentuh SMA50 1 jam × 0,95 (5% di bawah garis tengah) dalam 4 jam sebelum bull div |
| 3. Sinyal | EDGE Divergence memunculkan bull div di 5 menit |
| 4. Pemicu | Dalam 4 candle 1 jam: bull engulfing (candle merah, lalu candle hijau yang close di atas open candle merah) **atau** close 1 jam di atas Candle A |
| Stop loss | Close 1 jam pertama di bawah swing low bull div (atau low yang lebih rendah sesudahnya) dikurangi ½ ATR 1 jam |
| Target | Close 1 jam pertama di entry + 2 × risk |

| Ukuran | Nilai |
| --- | --- |
| Trade (satu posisi sekaligus) / semua sinyal | 11 / 11 |
| Win rate / titik impas | 72,7% / 34,9% |
| Rata-rata menang / kalah | +2,08R / −1,11R |
| Expectancy per trade (selang 95%) | +1,21R (+0,21 … +2,21R) |
| Profit factor | 4,98 |
| Jarak stop loss: median (terkecil – terbesar) | 4,8% (2,7% – 10,9%) |
| Target: median | 9,6% dari harga entry |
| Lama posisi: median / terlama | 45 jam / 85 jam |
| Penurunan terdalam / rugi beruntun terpanjang | −1,1R / 1 |
| Frekuensi | sekitar 6 trade per tahun |

### Short 1 sampai 4 · Jual saat 1 jam dan 4 jam sama-sama melemah

Ide: bear divergence hanya layak dijual kalau 4 jam juga sudah lemah. Keempat setup ini sama persis kecuali panjang EMA 4 jam.

| Langkah | Aturan |
| --- | --- |
| 1. Tren 1 jam | Close 1 jam di bawah EMA100 1 jam |
| 2. Tren 4 jam | Close 4 jam terakhir di bawah EMA 4 jam: **EMA5** (Short 1), **EMA7** (Short 2), **EMA10** (Short 3), **EMA12** (Short 4) |
| 3. Sinyal | EDGE Divergence memunculkan bear div di 5 menit |
| 4. Pemicu | Close 1 jam di bawah Candle A, dalam 4 candle 1 jam |
| Stop loss | Close 1 jam pertama di atas swing high bear div (atau high yang lebih tinggi sesudahnya) ditambah ½ ATR 1 jam |
| SL darurat | Keluar saat itu juga kalau harga menyentuh entry + 1,5 × risk |
| Target | Close 1 jam pertama di entry − 2 × risk |
| Dilewati | Kalau jarak stop loss di bawah 0,3% |

| Ukuran | Short 1 | Short 2 | Short 3 | Short 4 |
| --- | ---: | ---: | ---: | ---: |
| Trade (satu posisi) / semua sinyal | 26 / 32 | 27 / 32 | 32 / 41 | 37 / 46 |
| Win rate / titik impas | 57,7% / 36,1% | 59,3% / 35,9% | 53,1% / 36,6% | 54,1% / 36,5% |
| Rata-rata menang / kalah | +2,18R / −1,23R | +2,22R / −1,24R | +2,19R / −1,27R | +2,18R / −1,25R |
| Expectancy | +0,74R | +0,81R | +0,57R | +0,60R |
| Selang 95% | −0,20 … +1,67R | −0,16 … +1,78R | −0,33 … +1,47R | −0,11 … +1,32R |
| Profit factor | 2,41 | 2,60 | 1,96 | 2,04 |
| Jarak stop loss, median | 3,1% | 2,9% | 2,9% | 2,9% |
| Lama posisi, median | 23 jam | 23 jam | 22 jam | 21 jam |
| Penurunan terdalam / rugi beruntun | −7,1R / 5 | −8,3R / 5 | −9,6R / 5 | −9,7R / 6 |
| Trade per tahun | sekitar 13 | sekitar 14 | sekitar 16 | sekitar 19 |

Pakai salah satu, bukan keempatnya sekaligus: tradenya hampir sama (40 trade berbeda dari 142 di tabel).

### Short 5 · Short 3 + harian juga melemah

Semua aturan Short 3, ditambah dua kondisi harian. Candle harian dihitung 07:00–07:00 WIB dan yang dipakai selalu yang sudah selesai.

- Close harian terakhir lebih rendah daripada close 3 hari sebelumnya.
- Close harian terakhir 10% atau lebih di bawah high tertinggi 20 hari.

| Ukuran | Nilai |
| --- | --- |
| Trade (satu posisi sekaligus) / semua sinyal | 20 / 28 |
| Win rate / titik impas | 65,0% / 33,9% |
| Rata-rata menang / kalah | +2,21R / −1,13R |
| Expectancy per trade (selang 95%) | +1,04R (+0,27 … +1,81R) |
| Profit factor | 3,63 |
| Jarak stop loss: median (terkecil – terbesar) | 3,4% (0,8% – 9,8%) |
| Target: median | 6,8% dari harga entry |
| Lama posisi: median / terlama | 20 jam / 487 jam |
| Penurunan terdalam / rugi beruntun terpanjang | −2,3R / 2 |
| Frekuensi | sekitar 10 trade per tahun |

### Puncak 2, 4 dan 6 jam · Jual puncak yang tajam dan singkat

Ide: jenuh beli yang singkat cenderung berbalik; jenuh beli yang berlarut-larut adalah reli yang masih berlanjut. Ketiganya sama kecuali batas lamanya.

| Langkah | Aturan |
| --- | --- |
| 1. Sidik jari | Satu candle 1 jam memenuhi semuanya: high baru 7 hari; RSI 4 jam 67 atau lebih; EDGE Stochastic 1 jam 54 atau lebih; Bollinger %B 4 jam 0,93 atau lebih |
| 2. Lama jenuh beli | Dari candle sidik jari pertama sampai yang terakhir paling lama **2 / 4 / 6 jam** |
| 3. Pemicu | Close 1 jam turun menembus ke bawah EMA20 1 jam, paling lama 48 jam sesudah sidik jari terakhir |
| Stop loss | Close 1 jam pertama di atas high tertinggi sejak sidik jari pertama ditambah ½ ATR 1 jam |
| SL darurat | Keluar saat itu juga kalau harga menyentuh entry + 1,5 × risk |
| Target | Close 1 jam pertama di entry − 2 × risk |

| Ukuran | Puncak 2 jam | Puncak 4 jam | Puncak 6 jam |
| --- | ---: | ---: | ---: |
| Trade | 16 | 24 | 25 |
| Win rate / titik impas | 68,8% / 36,2% | 66,7% / 36,2% | 64,0% / 36,0% |
| Rata-rata menang / kalah | +2,12R / −1,20R | +2,11R / −1,20R | +2,11R / −1,19R |
| Expectancy | +1,08R | +1,01R | +0,92R |
| Selang 95% | +0,23 … +1,94R | +0,33 … +1,68R | +0,25 … +1,59R |
| Profit factor | 3,87 | 3,52 | 3,17 |
| Jarak stop loss, median | 5,6% | 5,3% | 5,3% |
| Lama posisi, median | 78 jam | 70 jam | 70 jam |
| Penurunan terdalam / rugi beruntun | −2,2R / 2 | −2,6R / 2 | −2,6R / 2 |
| Trade per tahun | sekitar 8 | sekitar 12 | sekitar 13 |

Puncak 2 jam ada di dalam Puncak 4 jam, dan Puncak 4 jam ada di dalam Puncak 6 jam.

## 4. Statistik lengkap

Semua dalam R, sesudah biaya, satu posisi sekaligus.

### 4.1 Metrik inti

| Setup | Trade | Win rate | Menang | Kalah | Payoff | Expectancy | Profit factor | Titik impas | Margin | Median |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Beli 1 | 24 | 54,2% | +2,07R | −1,33R | 1,56 | +0,51R | 1,84 | 39,1% | +15,1 | +1,90R |
| Beli 2 | 30 | 60,0% | +2,06R | −1,38R | 1,49 | +0,68R | 2,23 | 40,2% | +19,8 | +1,88R |
| Beli 3 | 14 | 71,4% | +2,08R | −1,31R | 1,59 | +1,11R | 3,98 | 38,6% | +32,9 | +2,00R |
| Beli 4 | 15 | 80,0% | +2,07R | −1,21R | 1,71 | +1,41R | 6,82 | 37,0% | +43,0 | +1,96R |
| Beli 5 | 11 | 72,7% | +2,08R | −1,11R | 1,87 | +1,21R | 4,98 | 34,9% | +37,9 | +2,06R |
| Short 1 | 26 | 57,7% | +2,18R | −1,23R | 1,77 | +0,74R | 2,41 | 36,1% | +21,6 | +1,97R |
| Short 2 | 27 | 59,3% | +2,22R | −1,24R | 1,79 | +0,81R | 2,60 | 35,9% | +23,4 | +1,99R |
| Short 3 | 32 | 53,1% | +2,19R | −1,27R | 1,73 | +0,57R | 1,96 | 36,6% | +16,5 | +1,97R |
| Short 4 | 37 | 54,1% | +2,18R | −1,25R | 1,74 | +0,60R | 2,04 | 36,5% | +17,5 | +1,97R |
| Short 5 | 20 | 65,0% | +2,21R | −1,13R | 1,95 | +1,04R | 3,63 | 33,9% | +31,1 | +2,00R |
| Puncak 2 jam | 16 | 68,8% | +2,12R | −1,20R | 1,76 | +1,08R | 3,87 | 36,2% | +32,5 | +2,01R |
| Puncak 4 jam | 24 | 66,7% | +2,11R | −1,20R | 1,76 | +1,01R | 3,52 | 36,2% | +30,4 | +2,00R |
| Puncak 6 jam | 25 | 64,0% | +2,11R | −1,19R | 1,78 | +0,92R | 3,17 | 36,0% | +28,0 | +2,00R |

Margin = win rate dikurangi titik impas, dalam poin persentase. Payoff = rata-rata menang dibagi rata-rata kalah.

### 4.2 Distribusi hasil

| Setup | Simpangan baku | Skewness | Excess kurtosis | P5 | P25 | P50 | P75 | P95 | Rugi 5% terburuk | Untung terbesar | Rugi terbesar |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Beli 1 | 1,74R | −0,19 | −2,10 | −1,49R | −1,30R | +1,90R | +2,08R | +2,25R | −1,68R | +2,27R | −1,84R |
| Beli 2 | 1,72R | −0,43 | −1,88 | −1,65R | −1,25R | +1,88R | +2,09R | +2,29R | −1,82R | +2,36R | −1,84R |
| Beli 3 | 1,59R | −1,05 | −1,01 | −1,37R | −0,42R | +2,00R | +2,10R | +2,26R | −1,52R | +2,27R | −1,52R |
| Beli 4 | 1,37R | −1,64 | +0,85 | −1,25R | +1,90R | +1,96R | +2,16R | +2,26R | −1,32R | +2,27R | −1,32R |
| Beli 5 | 1,49R | −1,18 | −0,77 | −1,12R | +0,44R | +2,06R | +2,10R | +2,19R | −1,13R | +2,22R | −1,13R |
| Short 1 | 1,74R | −0,29 | −1,97 | −1,38R | −1,16R | +1,97R | +2,06R | +2,69R | −1,53R | +2,74R | −1,66R |
| Short 2 | 1,75R | −0,36 | −1,92 | −1,38R | −1,18R | +1,99R | +2,08R | +2,68R | −1,53R | +2,74R | −1,66R |
| Short 3 | 1,77R | −0,11 | −2,04 | −1,49R | −1,22R | +1,97R | +2,06R | +2,66R | −1,62R | +2,74R | −1,66R |
| Short 4 | 1,75R | −0,14 | −2,01 | −1,45R | −1,19R | +1,97R | +2,07R | +2,63R | −1,63R | +2,74R | −1,68R |
| Short 5 | 1,65R | −0,61 | −1,69 | −1,20R | −1,06R | +2,00R | +2,09R | +2,72R | −1,22R | +2,74R | −1,22R |
| Puncak 2 jam | 1,60R | −0,85 | −1,36 | −1,28R | −1,11R | +2,01R | +2,05R | +2,38R | −1,41R | +2,76R | −1,41R |
| Puncak 4 jam | 1,60R | −0,72 | −1,54 | −1,31R | −1,11R | +2,00R | +2,07R | +2,25R | −1,37R | +2,76R | −1,41R |
| Puncak 6 jam | 1,62R | −0,59 | −1,73 | −1,31R | −1,11R | +2,00R | +2,07R | +2,25R | −1,37R | +2,76R | −1,41R |

Bentuknya dua kutub: menang sekitar +2R atau kalah sekitar −1,2R, hampir tidak ada di tengah. Karena itu win rate yang menentukan hasil.

### 4.3 Ketergantungan pada trade terbaik

| Setup | Bagian untung dari 5% trade teratas | Dari 10% teratas | Expectancy | Tanpa 1 trade terbaik | Tanpa 10% teratas |
| --- | ---: | ---: | ---: | ---: | ---: |
| Beli 1 | 17% | 25% | +0,51R | +0,44R | +0,26R |
| Beli 2 | 13% | 19% | +0,68R | +0,62R | +0,50R |
| Beli 3 | 11% | 22% | +1,11R | +1,02R | +0,92R |
| Beli 4 | 9% | 18% | +1,41R | +1,35R | +1,28R |
| Beli 5 | 13% | 26% | +1,21R | +1,11R | +0,99R |
| Short 1 | 17% | 25% | +0,74R | +0,66R | +0,48R |
| Short 2 | 15% | 23% | +0,81R | +0,73R | +0,57R |
| Short 3 | 15% | 28% | +0,57R | +0,50R | +0,28R |
| Short 4 | 13% | 24% | +0,60R | +0,54R | +0,36R |
| Short 5 | 10% | 19% | +1,04R | +0,95R | +0,85R |
| Puncak 2 jam | 12% | 21% | +1,08R | +0,97R | +0,88R |
| Puncak 4 jam | 15% | 21% | +1,01R | +0,93R | +0,81R |
| Puncak 6 jam | 15% | 21% | +0,92R | +0,85R | +0,72R |

### 4.4 Keandalan

| Setup | Hari unik | Klaster independen | Sampel efektif | Selang win rate | Selang expectancy | Selang profit factor | Bootstrap di bawah nol | Autokorelasi | Deflated Sharpe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Beli 1 | 21 | 24 | 21,7 | 34–73% | −0,26 … +1,29R | 0,84 … 4,81 | 6,2% | −0,09 | 23,1% (N=36) |
| Beli 2 | 27 | 30 | 30,0 | 42–75% | +0,04 … +1,33R | 1,20 … 4,15 | 0,7% | −0,03 | 37,5% (N=96) |
| Beli 3 | 12 | 14 | 11,5 | 43–89% | +0,08 … +2,15R | 1,32 … 20,83 | 1,0% | +0,05 | 42,5% (N=138) |
| Beli 4 | 13 | 15 | 15,0 | 55–93% | +0,66 … +2,17R | 2,52 … ∞ | 0,0% | −0,20 | 76,1% (N=138) |
| Beli 5 | 11 | 11 | 11,0 | 43–90% | +0,21 … +2,21R | 1,84 … ∞ | 0,1% | −0,42 | 62,9% (N=39) |
| Short 1 | 26 | 26 | 15,8 | 34–78% | −0,20 … +1,67R | 1,06 … 5,87 | 1,8% | +0,12 | 12,4% (N=361) |
| Short 2 | 27 | 27 | 15,0 | 35–80% | −0,16 … +1,78R | 1,23 … 6,28 | 0,8% | +0,32 | 15,0% (N=361) |
| Short 3 | 32 | 32 | 17,2 | 31–74% | −0,33 … +1,47R | 1,00 … 3,88 | 2,5% | +0,21 | 6,1% (N=361) |
| Short 4 | 37 | 37 | 25,5 | 35–72% | −0,11 … +1,32R | 1,02 … 3,86 | 2,2% | +0,07 | 12,2% (N=361) |
| Short 5 | 20 | 20 | 20,0 | 43–82% | +0,27 … +1,81R | 1,89 … 7,78 | 0,0% | −0,19 | 44,1% (N=415) |
| Puncak 2 jam | 16 | 16 | 16,0 | 44–86% | +0,23 … +1,94R | 1,80 … 11,85 | 0,1% | −0,22 | 53,5% (N=115) |
| Puncak 4 jam | 24 | 24 | 24,0 | 47–82% | +0,33 … +1,68R | 1,61 … 10,52 | 0,1% | −0,15 | 65,5% (N=115) |
| Puncak 6 jam | 25 | 25 | 25,0 | 45–80% | +0,25 … +1,59R | 1,53 … 8,18 | 0,1% | −0,27 | 58,9% (N=115) |

- **Klaster independen:** posisi yang terbuka bersamaan dihitung satu, karena hasilnya hampir selalu sama (korelasi +0,36 sampai +0,67). Kalau posisi lama sudah ditutup, korelasinya sekitar nol.
- **Bootstrap di bawah nol:** hasil per bulan diambil ulang 20.000 kali; angkanya adalah bagian yang expectancy-nya nol atau negatif.
- **Autokorelasi:** pengaruh hasil satu trade ke trade berikutnya. Tidak ada yang signifikan.
- **Deflated Sharpe:** peluang keunggulannya nyata sesudah dikoreksi dengan jumlah percobaan (N). Yang lazim diminta 95%; tidak ada setup yang sampai. Angka ini terlalu keras, karena percobaannya saling mirip.

### 4.5 Menurut masa pasar

Expectancy per trade, dengan jumlah trade di dalam kurung.

| Setup | HYPE turun: Des 2024 – Apr 2025 | HYPE naik: Mei 2025 – Agu 2026 | HYPE turun: Sep – Des 2026 |
| --- | ---: | ---: | ---: |
| Beli 1 | +0,11R (7) | +0,60R (16) | +1,88R (1) |
| Beli 2 | +0,37R (6) | +0,76R (24) | – |
| Beli 3 | −0,30R (3) | +1,46R (10) | +1,88R (1) |
| Beli 4 | +2,02R (3) | +1,21R (11) | +1,88R (1) |
| Beli 5 | +0,82R (5) | +1,54R (6) | – |
| Short 1 | +0,14R (5) | +0,35R (15) | +2,20R (6) |
| Short 2 | +0,83R (5) | +0,38R (17) | +2,24R (5) |
| Short 3 | +0,69R (7) | +0,11R (20) | +2,24R (5) |
| Short 4 | +0,64R (9) | +0,16R (22) | +2,18R (6) |
| Short 5 | +0,69R (7) | +0,93R (10) | +2,23R (3) |
| Puncak 2 jam | +1,49R (5) | +0,84R (8) | +1,05R (3) |
| Puncak 4 jam | +1,57R (6) | +0,57R (13) | +1,48R (5) |
| Puncak 6 jam | +1,20R (7) | +0,57R (13) | +1,48R (5) |

Secara umum setup beli lebih baik saat HYPE naik dan setup short lebih baik saat HYPE turun, tetapi banyak kotak hanya berisi 1 sampai 7 trade. Data ini hanya memuat tiga masa besar, jadi di tingkat masa pasar baru ada tiga pengamatan.

## 5. Risk and reward

### 5.1 Rencana dan kenyataan

Rencananya selalu rugi 1R atau untung 2R. Kenyataannya rugi rata-rata 1,1–1,4R, karena stop loss dihitung saat candle ditutup dan harga sering sudah lewat, ditambah biaya.

| Setup | Rencana | Kenyataan (kalah : menang) | Biaya sebagai bagian dari risk | Rugi terburuk | Untung per tahun kalau pola berlanjut |
| --- | ---: | ---: | ---: | ---: | ---: |
| Beli 1 | 1 : 2 | 1,33 : 2,07 | 14% | −1,84R | +6,2R |
| Beli 2 | 1 : 2 | 1,38 : 2,06 | 20% | −1,84R | +10,3R |
| Beli 3 | 1 : 2 | 1,31 : 2,08 | 14% | −1,52R | +7,9R |
| Beli 4 | 1 : 2 | 1,21 : 2,07 | 14% | −1,32R | +10,7R |
| Beli 5 | 1 : 2 | 1,11 : 2,08 | 4% | −1,13R | +6,7R |
| Short 1 | 1 : 2 | 1,23 : 2,18 | 6% | −1,66R | +9,7R |
| Short 2 | 1 : 2 | 1,24 : 2,22 | 7% | −1,66R | +11,0R |
| Short 3 | 1 : 2 | 1,27 : 2,19 | 7% | −1,66R | +9,2R |
| Short 4 | 1 : 2 | 1,25 : 2,18 | 7% | −1,68R | +11,3R |
| Short 5 | 1 : 2 | 1,13 : 2,21 | 6% | −1,22R | +10,5R |
| Puncak 2 jam | 1 : 2 | 1,20 : 2,12 | 4% | −1,41R | +8,7R |
| Puncak 4 jam | 1 : 2 | 1,20 : 2,11 | 4% | −1,41R | +12,2R |
| Puncak 6 jam | 1 : 2 | 1,19 : 2,11 | 4% | −1,41R | +11,7R |

Kolom terakhir = expectancy × jumlah trade per tahun. Itu gambaran masa lalu, bukan perkiraan.

### 5.2 Ukuran posisi

Ukuran posisi = uang yang siap hilang ÷ jarak stop loss. Contoh modal $10.000, risk 1% ($100), jarak stop loss 4%: ukuran posisi $2.500. Kalau stop loss-nya 2%, ukuran posisinya $5.000. Rugi rencananya tetap $100.

Tanpa cara ini, trade dengan stop loss lebar menentukan seluruh hasil, dan keunggulan Beli 2 dan Beli 5 tidak lagi terbukti (selang 95% dalam persen harga: −0,30% … +1,23% dan −0,70% … +12,85%).

### 5.3 Penurunan modal

| Setup | Penurunan terdalam yang terjadi | Kalau urutan trade kurang beruntung (1 dari 20) | Rugi beruntun terpanjang | Risk per trade yang disarankan | Penurunan modal pada risk itu |
| --- | ---: | ---: | ---: | ---: | ---: |
| Beli 1 | −4,5R | −7,8R | 3 | 1,0% | sekitar 7,8% |
| Beli 2 | −4,9R | −7,5R | 3 | 1,0% | sekitar 7,5% |
| Beli 3 | −2,8R | −4,0R | 2 | 1,0% | sekitar 4,0% |
| Beli 4 | −1,3R | −2,5R | 1 | 1,0% | sekitar 2,5% |
| Beli 5 | −1,1R | −3,3R | 1 | 1,0% | sekitar 3,3% |
| Short 1 | −7,1R | −6,6R | 5 | 0,5% | sekitar 3,5% |
| Short 2 | −8,3R | −6,5R | 5 | 0,5% | sekitar 4,1% |
| Short 3 | −9,6R | −8,4R | 5 | 0,5% | sekitar 4,8% |
| Short 4 | −9,7R | −8,5R | 6 | 0,5% | sekitar 4,8% |
| Short 5 | −2,3R | −4,6R | 2 | 1,0% | sekitar 4,6% |
| Puncak 2 jam | −2,2R | −3,8R | 2 | 1,0% | sekitar 3,8% |
| Puncak 4 jam | −2,6R | −4,9R | 2 | 1,0% | sekitar 4,9% |
| Puncak 6 jam | −2,6R | −5,2R | 2 | 1,0% | sekitar 5,2% |

- **Kolom ketiga:** urutan trade diacak 10.000 kali; hanya 1 dari 20 urutan yang lebih buruk dari angka itu.
- **Short 1–4 turun lebih dalam daripada hasil acakannya.** Ruginya bergerombol di masa HYPE naik, jadi risk-nya dibuat setengah.
- **Jangan menjumlahkan risk setup yang tradenya sama.** Beli 1, 3 dan 4 sering masuk di candle yang sama; begitu juga Short 1–5, dan ketiga setup Puncak.

### 5.4 Kenapa stop loss-nya seperti itu

- **Beli 1–4:** low 30 candle 5 menit adalah dasar koreksinya. Pilihan lain (di bawah dasar koreksi − ½ ATR) hasilnya setara. Low candle pemicu jauh lebih buruk, karena jaraknya terlalu dekat dan biaya memakan sebagian besar risk.
- **Beli 5:** kalau swing low bull div tertembus, alasan belinya batal. Aturan lama (low 30 candle 1 jam) memberi jarak yang tidak berhubungan dengan koreksinya.
- **Short:** kalau swing high bear div tertembus, alasan jualnya batal. Setengah ATR memberi ruang untuk gerak wajar.
- **SL darurat 1,5 × risk (short):** memotong rugi terburuk dari −2,91R ke −1,68R tanpa mengurangi hasil. Belum diuji untuk setup beli.

## 6. Bagaimana strategi ini ditemukan

### 6.1 Alurnya

1. **Aturan dasar ditetapkan dulu:** pemicu Candle A, stop loss, target 2 × risk, biaya. Dengan syarat EMA100 1 jam saja, sinyal beli rugi (784 trade, −0,34R) dan sinyal short sekitar nol (115 trade, +0,03R).
2. **Pencarian otomatis dicoba dan dibuang.** 52.752 pasangan kondisi diuji di candle 15 menit. 200 pasangan terbaik punya win rate rata-rata 45,5% di masa pencarian, lalu 33,4% di masa uji, jadi tidak dipakai.
3. **Ide datang dari pengamatan chart:** beli di ekor koreksi, jual saat timeframe besar ikut melemah, dan bentuk empat puncak yang ditandai di chart September–Oktober 2026.
4. **Tiap ide punya satu angka yang belum diketahui.** Angka itu yang di-grid: dicoba beberapa nilai, lalu dilihat mana yang terbaik.
5. **Saringan tambahan** dicari dengan membandingkan trade yang menang dan yang kalah.
6. **Stop loss dan target** diuji terakhir, pada setup yang sudah jadi.

### 6.2 Komponen apa saja yang di-grid

**Grid** = beberapa nilai dicoba dan yang terbaik dipilih. **Tetap** = nilainya ditentukan sebelum melihat hasil dan tidak dicari.

| Komponen | Beli 1 | Beli 2 | Beli 3 | Beli 4 | Beli 5 | Short 1–4 | Short 5 | Puncak |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Jenis sinyal | **Grid** 3 jenis → BDO BULL | sama | sama | sama | **Grid** → bull div | **Grid** 3 jenis → bear div | sama | 4 kondisi dari sidik jari 4 puncak |
| Lokasi (pita SMA) | **Grid** 11 nilai, 0–7% → 3% | diganti EDGE Volatile | 3% dari Beli 1 | 3% dari Beli 1 | **Grid** 9 nilai, 0–5% → 5% | **Grid** 10 nilai, 0–10% → tidak dipakai | tidak dipakai | tidak dipakai |
| EDGE Volatile | – | **Grid** 60 setelan → 50/100/1,5 | – | – | – | – | – | – |
| EMA 1 jam | Tetap 100 | Tetap 100 | Tetap 100 | Tetap 100 | Tetap 100 | **Grid** 7 nilai, 70–130 → 100 | sama | EMA20 (pemicu), tetap |
| EMA 4 jam | – | – | – | – | – | **Grid** 20 nilai (10–200) + nilai halus 3–30 → 5/7/10/12 | 10 dari Short 3 | – |
| Saringan tambahan | – | – | **Dipilih** dari 102 kondisi | **Dipilih** dari 102 kondisi; batas 50 dari datanya | – | – | **Dipilih** dari 27 kondisi harian | **Dipilih** dari 71 kondisi → lama jenuh beli |
| Batas saringan | – | – | – | – | – | – | 3 hari dan 10%, dari daftar | **Grid** 8 nilai, 2–24 jam → 2/4/6 |
| Pemicu | Tetap Candle A | sama | sama | sama | Tetap: engulfing atau Candle A | Tetap Candle A | sama | **Grid** 5 pemicu → EMA20 |
| Letak stop loss | **Grid** 4 letak × 2 cara keluar → tidak berubah | sama | sama | sama | **Grid** 4 × 2 → swing low − ½ ATR | **Grid** 10 letak × 2 cara keluar → swing high + ½ ATR | sama | ikut aturan short |
| Target | Tetap 2 × risk | sama | sama | sama | sama | **Grid** 6 nilai, 1–4 × → 2 × | sama | ikut aturan short |
| Batas waktu dan SL darurat | tidak ada | tidak ada | tidak ada | tidak ada | tidak ada | **Grid** 5 batas waktu → tanpa; 4 SL darurat → 1,5 × | sama | ikut aturan short |
| Varian yang dilihat* | 36 | 96 | 138 | 138 | 39 | 361 | 415 | 115 |

\* Jumlah varian pada langkah-langkah yang menghasilkan aturan masuknya, termasuk langkah sebelumnya. Uji stop loss, target dan batas waktu untuk short (80 varian) tidak ikut dihitung.

**Yang tidak pernah di-grid,** jadi belum diketahui seberapa peka hasilnya: lookback Candle A (30 candle), SMA 50 pada pita, jendela sentuhan pita (4 jam), jarak sinyal ke pemicu (20 candle 5 menit atau 4 candle 1 jam), dan masa siap 48 jam pada Puncak. Semuanya nilai bawaan EDGE, keputusan pengguna, atau usulan awal. Satu pengecualian: jendela sentuhan pita pada sinyal Beli 5 pernah dicoba dengan 8 jam sebelum pemicu, dan hasil pita 3% turun ke profit factor 1,18. Jadi setup itu peka terhadap jendelanya.

### 6.3 Hasil grid tiap langkah

Tabel di bagian ini memakai **semua sinyal**, seperti saat pencariannya, jadi jumlahnya bisa lebih besar daripada di bagian 1. Yang perlu dilihat adalah bentuknya:

- **Halus** (nilai tetangga juga bagus): lebih mungkin pola yang nyata.
- **Runcing** (hanya satu nilai yang bagus): lebih mungkin terlalu pas dengan data ini.

**Beli 1: persentase pita bawah.** Bentuknya halus: makin dalam koreksinya, makin baik.

Pembanding tanpa pita: 784 trade, win rate 34,3%, −0,34R. Pita 3% yang sama saat 1 jam di **bawah** EMA100: 410 trade, 33,9%, −0,28R, jadi syarat EMA100 memang berperan.

| Pita bawah | Trade | Win rate | Expectancy | Profit factor |
| --- | ---: | ---: | ---: | ---: |
| Garis tengah (0%) | 211 | 36,0% | −0,24R | 0,75 |
| 0,5% | 151 | 37,1% | −0,16R | 0,83 |
| 1% | 114 | 39,5% | −0,08R | 0,90 |
| 1,5% | 84 | 42,9% | +0,06R | 1,07 |
| 2% | 57 | 43,9% | +0,09R | 1,11 |
| 2,5% | 38 | 52,6% | +0,41R | 1,60 |
| **3%** | 25 | 56,0% | +0,57R | 1,98 |
| 4% | 11 | 54,5% | +0,54R | 1,95 |
| 5% | 7 | 57,1% | +0,66R | 2,26 |

**Beli 2: setelan EDGE Volatile.** Bentuknya runcing. Dari 60 setelan, 26 punya 25 trade atau lebih, dan 9 di antaranya positif. Setelan terpilih jauh di atas tetangganya. Ini alasan terkuat untuk curiga setelannya terlalu pas dengan HYPE.

| MA / Lookback / Z | Trade | Win rate | Expectancy | Profit factor |
| --- | ---: | ---: | ---: | ---: |
| 26 / 100 / 2 (bawaan) | 10 | 40,0% | +0,09R | 1,12 |
| 26 / 100 / 1,5 | 40 | 47,5% | +0,21R | 1,29 |
| 26 / 100 / 1 | 97 | 43,3% | +0,05R | 1,07 |
| 50 / 50 / 1,5 | 65 | 49,2% | +0,24R | 1,33 |
| 50 / 50 / 1 | 129 | 38,8% | −0,14R | 0,84 |
| 50 / 100 / 2 | 5 | 20,0% | −0,58R | 0,40 |
| **50 / 100 / 1,5** | 32 | 59,4% | +0,66R | 2,15 |
| 50 / 100 / 1 | 74 | 43,2% | +0,04R | 1,05 |
| 50 / 200 / 1 | 34 | 29,4% | −0,41R | 0,60 |
| 20 / 100 / 1,5 | 47 | 46,8% | +0,20R | 1,27 |
| 10 / 100 / 1,5 | 72 | 38,9% | −0,08R | 0,91 |

**Beli 3 dan Beli 4: saringan di atas Beli 1.** Dari 102 kondisi, hanya dua ini yang lolos uji beda; kalau tidak ada pola sama sekali pun sekitar 5 akan lolos.

| Saringan | Pita 3%: ya | Pita 3%: tidak | Uji di pita 1,5–3%: ya | Uji di pita 1,5–3%: tidak |
| --- | --- | --- | --- | --- |
| Supertrend 1 jam turun | 15 trade, 73,3%, +1,17R | 10 trade, 30,0%, −0,33R | 33 trade, 48,5%, +0,23R | 26 trade, 23,1%, −0,67R |
| ATR Score 50 atau kurang | 16 trade, 81,2%, +1,45R | 9 trade, 11,1%, −0,99R | 27 trade, 29,6%, −0,44R | 32 trade, 43,8%, +0,07R |

Supertrend bertahan di kelompok lain, ATR Score terbalik.

**Beli 5: persentase pita bawah.** Bentuknya halus, tetapi yang terpilih adalah ujung grid dengan trade paling sedikit.

| Pita bawah | Trade | Win rate | Expectancy | Profit factor |
| --- | ---: | ---: | ---: | ---: |
| Garis tengah (0%) | 163 | 35,0% | −0,11R | 0,87 |
| 0,5% | 137 | 34,3% | −0,14R | 0,85 |
| 1% | 101 | 36,6% | −0,07R | 0,92 |
| 1,5% | 81 | 35,8% | −0,09R | 0,89 |
| 2% | 67 | 37,3% | −0,01R | 0,99 |
| 2,5% | 50 | 40,0% | +0,11R | 1,14 |
| 3% | 32 | 46,9% | +0,38R | 1,58 |
| 4% | 17 | 58,8% | +0,78R | 2,65 |
| **5%** | 11 | 72,7% | +1,21R | 4,98 |

**Beli 5: letak stop loss.**

| Letak | Keluar saat close | Keluar saat tersentuh |
| --- | ---: | ---: |
| **Swing low bull div − ½ ATR** | +1,21R, profit factor 4,98 | +1,41R, profit factor 8,54 |
| Dasar koreksi 4 jam − ½ ATR | +0,86R, profit factor 2,92 | +1,14R, profit factor 5,10 |
| Low candle pemicu | +0,95R, profit factor 3,16 | +0,29R, profit factor 1,50 |
| Low 30 candle 1 jam | +0,92R, profit factor 3,30 | +0,59R, profit factor 2,26 |

Dipilih yang keluar saat close (keputusan pengguna), walaupun keluar saat tersentuh sedikit lebih tinggi.

**Short 1–4: panjang EMA 4 jam.** Bentuknya halus dari EMA5 sampai EMA12, lalu melemah. Karena itu keempatnya satu temuan yang sama.

Pembanding tanpa saringan 4 jam: 115 trade, win rate 38,3%, +0,03R.

| EMA 4 jam | Close di bawah EMA: trade | Win rate | Expectancy | Close di atas EMA: trade | Win rate | Expectancy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 3 | 32 | 50,0% | +0,49R | 83 | 33,7% | −0,15R |
| **5** | 32 | 59,4% | +0,82R | 83 | 30,1% | −0,28R |
| **7** | 32 | 59,4% | +0,83R | 83 | 30,1% | −0,28R |
| 8 | 38 | 57,9% | +0,76R | 77 | 28,6% | −0,33R |
| **10** | 41 | 56,1% | +0,69R | 74 | 28,4% | −0,33R |
| **12** | 46 | 56,5% | +0,70R | 69 | 26,1% | −0,42R |
| 15 | 55 | 47,3% | +0,37R | 60 | 30,0% | −0,28R |
| 20 | 78 | 42,3% | +0,18R | 37 | 29,7% | −0,30R |
| 30 | 94 | 40,4% | +0,11R | 21 | 28,6% | −0,34R |
| 50 | 95 | 37,9% | +0,02R | 20 | 40,0% | +0,06R |
| 100 | 90 | 37,8% | +0,01R | 25 | 40,0% | +0,08R |
| 200 | 63 | 41,3% | +0,11R | 52 | 34,6% | −0,07R |

**Short 5: kondisi harian di atas Short 3.** Kondisi pertama yang berperan; kondisi kedua hampir tidak menambah apa-apa.

| Kondisi | Trade | Win rate | Expectancy | Profit factor |
| --- | ---: | ---: | ---: | ---: |
| Tanpa kondisi harian | 41 | 56,1% | +0,69R | 2,26 |
| Harga harian turun dalam 3 hari | 34 | 61,8% | +0,91R | 2,99 |
| 10% atau lebih di bawah high 20 hari | 31 | 61,3% | +0,91R | 3,03 |
| **Keduanya** | 28 | 64,3% | +1,02R | 3,54 |

**Puncak: lama jenuh beli.** Bentuknya halus: makin singkat, makin baik. Pembanding tanpa batas: 53 trade, 43,4%, +0,23R. Lebih dari 6 jam: 28 trade, 25,0%, −0,40R. Di luar masa contoh (15 Agustus – 13 November 2026), Puncak 6 jam memberi 21 trade, 61,9%, +0,85R.

| Paling lama | Trade | Win rate | Expectancy | Profit factor |
| --- | ---: | ---: | ---: | ---: |
| **2 jam** | 16 | 68,8% | +1,08R | 3,87 |
| 3 jam | 21 | 66,7% | +1,01R | 3,52 |
| **4 jam** | 24 | 66,7% | +1,01R | 3,52 |
| **6 jam** | 25 | 64,0% | +0,92R | 3,17 |
| 9 jam | 28 | 60,7% | +0,80R | 2,67 |
| 12 jam | 29 | 58,6% | +0,74R | 2,47 |
| 18 jam | 36 | 55,6% | +0,62R | 2,15 |
| 24 jam | 39 | 51,3% | +0,47R | 1,79 |

Batas sidik jarinya (RSI 67, Stochastic 54, %B 0,93) tidak di-grid: diambil dari nilai terendah di empat puncak contoh. Dari 65 kondisi yang dibaca di keempat puncak, yang seragam adalah tanda jenuh beli di 1 jam dan 4 jam; ADX dan ATR tidak seragam.

### 6.4 Yang dicoba dan dibuang

| Dicoba | Hasil |
| --- | --- |
| Beli di garis tengah SMA Band | Tidak ada keunggulan (−0,24R) |
| Bull div + BUY A milik EDGE Divergence (sinyal 2) | Win rate sekitar 30% di semua pita |
| Close 1 jam di bawah pita sebagai tanda tren berubah | Harga tidak lanjut turun; trade sesudahnya justru lebih baik |
| Cermin setup beli untuk short, dengan pita atas | Rugi di semua pita |
| BDO BEAR sebagai sinyal short | Rugi |
| EDGE Stochastic di atas 60 (beli) atau di bawah −60 (short) | Bagus hanya karena trade bergerombol; per kejadian sekitar nol |
| Lonjakan tegak, jenuh beli harian, dan strategi puncak tanpa high baru (S1–S5) | Tidak ada keunggulan atau rugi |

## 7. Batasan dan uji berikutnya

### 7.1 Kenapa hasil ke depan kemungkinan lebih rendah

Yang dipilih selalu nilai terbaik dari grid. Nilai terbaik itu gabungan dari pola yang nyata dan keberuntungan di data ini, dan keberuntungan tidak terulang. Makin banyak varian yang dicoba dan makin runcing bentuk gridnya, makin besar bagian keberuntungannya.

### 7.2 Apa arti menguji di koin lain

Strategi ini dibangun untuk HYPE. Menjalankannya di koin lain dengan angka yang sama menjawab pertanyaan "apakah polanya berlaku umum?", bukan "apakah strategi ini benar untuk HYPE?". Hasil campur wajar, dan gagal di koin lain tidak membatalkan strateginya di HYPE.

| Uji | Pertanyaan yang dijawab | Kalau gagal, artinya |
| --- | --- | --- |
| **Data HYPE baru** (sesudah 24 Desember 2026), angka dikunci | Apakah strategi ini benar-benar bekerja di HYPE? | Angkanya terlalu pas dengan data lama |
| **Koin lain, angka sama** | Apakah polanya sifat umum pasar kripto? | Polanya khas HYPE, atau angkanya perlu disesuaikan dengan volatilitas koin itu |
| **Koin lain, grid diulang** di paruh awal, diuji di paruh akhir | Apakah cara mencarinya menghasilkan strategi yang bertahan? | Cara mencarinya lebih banyak menangkap kebetulan. Ini juga melemahkan strategi HYPE |

Catatan untuk uji angka sama: persentase pita tidak bisa dipindahkan mentah-mentah. ATR 1 jam HYPE median 1,55%, jadi pita 3% setara sekitar 1,9 ATR dan pita 5% sekitar 3,2 ATR. Di koin yang lebih tenang, 3% bisa hampir tidak pernah tersentuh.

Catatan kedua: koin kripto cenderung naik dan turun bersama. Sepuluh koin di masa yang sama bukan sepuluh bukti terpisah. Masa sebelum Desember 2024, yang tidak dimiliki HYPE, lebih berharga karena memuat keadaan pasar yang lain.

### 7.3 Berapa lama data HYPE baru yang dibutuhkan

Jumlah trade baru supaya keunggulan sebesar yang tercatat bisa dipastikan (peluang terdeteksi 80%):

| Setup | Trade baru | Waktu pada frekuensi sekarang |
| --- | ---: | ---: |
| Beli 1 | 90 | sekitar 7,4 tahun |
| Beli 2 | 50 | sekitar 3,3 tahun |
| Beli 5 | 12 | sekitar 2,1 tahun |
| Short 2 | 37 | sekitar 2,7 tahun |
| Puncak 6 jam | 24 | sekitar 1,9 tahun |

Kalau keunggulan sebenarnya hanya setengah dari yang tercatat, waktunya menjadi empat kali lipat. Mengandalkan data HYPE baru saja terlalu lambat. Karena itu koin lain berguna sebagai tambahan bukti, bukan sebagai hakim atas strategi HYPE.

### 7.4 Batasan lain

- Hasil dihitung oleh satu peneliti (Claude). Daftar tradenya cocok dengan simulator kedua yang ditulis terpisah, dan aturan masuk di bagian 3 dicek ulang terhadap candle mentah untuk setiap trade. Belum diperiksa pihak lain.
- Funding futures dan selisih harga eksekusi tidak dihitung. Setup short menahan posisi sampai 20 hari pada kasus terlama, jadi funding bisa berpengaruh.
- Skrip perhitungannya tidak disimpan di repo ini. Untuk mengulang: ambil candle dari API publik KuCoin (`HYPE-USDT`), hitung indikator dengan kode EDGE di bagian 3, lalu terapkan aturan di bagian 3.

## 8. Fast trade · Titik merah EDGE Volatile

Dicatat atas permintaan pengguna, 27 Desember 2026. Enam strategi beli jangka pendek: titik merah di 1 jam memberi tanda bersiap, lalu entry dicari di 5 menit. Namanya "Merah A" sampai "Merah F" supaya tidak tertukar dengan kelas A, B, dan C di bagian 1.

**Status: kandidat, belum terbukti.** Keenamnya dipilih dari ribuan setelan di data HYPE yang sama, dan belum diuji di koin lain atau data baru.

### 8.1 Hasil

Trade dari Januari 2025 sampai Desember 2026; biaya 0,2% per trade sudah dipotong.

| Strategi | Trade | Win rate | Rata-rata menang | Rata-rata kalah | Expectancy | Selang 95% | Profit factor | 2025 | 2026 | Tanpa 5 terbaik |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Merah A** · terbaik | 50 | 52,0% | +4,03R | −1,74R | +1,26R | +0,32 … +2,20R | 2,51 | +1,84R | +0,87R | +0,57R |
| **Merah B** · win rate tertinggi | 50 | 80,0% | +0,81R | −1,71R | +0,31R | +0,01 … +0,57R | 1,89 | +0,53R | +0,18R | +0,24R |
| **Merah C** · trade terbanyak | 99 | 38,4% | +4,75R | −1,81R | +0,71R | +0,06 … +1,42R | 1,63 | +0,81R | +0,63R | +0,43R |
| **Merah D** · tanpa target | 73 | 30,1% | +8,72R | −1,78R | +1,38R | +0,10 … +2,81R | 2,11 | +0,83R | +1,79R | +0,16R |
| **Merah E** · paling selektif | 31 | 54,8% | +4,71R | −1,77R | +1,78R | +0,55 … +3,03R | 3,23 | +2,61R | +1,26R | +1,00R |
| **Merah F** · target dekat | 43 | 74,4% | +1,17R | −1,60R | +0,47R | +0,05 … +0,85R | 2,14 | +0,72R | +0,26R | +0,20R |

| Strategi | Median peak return | Rata-rata peak return | Rata-rata return per trade | Rugi terbesar satu trade | Saldo turun terdalam | Nilai akhir $100 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Merah A** | 3,77% | 5,93% | +1,38% | −3,6% | 8,9% | **$194,02** |
| **Merah B** | 2,68% | 4,73% | +0,39% | −2,9% | 4,1% | **$120,93** |
| **Merah C** | 2,80% | 5,06% | +0,82% | −4,9% | 19,7% | **$182,28** |
| **Merah D** | 1,89% | 5,68% | +1,52% | −5,8% | 23,5% | **$189,45** |
| **Merah E** | 3,83% | 6,98% | +2,13% | −3,5% | 5,5% | **$186,58** |
| **Merah F** | 3,71% | 6,56% | +0,66% | −2,5% | 4,3% | **$131,81** |
| Beli HYPE lalu tahan sejak 4 Januari 2025 | – | – | – | – | 67% | $296,07 |

- **Peak return** = kenaikan tertinggi sesudah beli, sebelum stop loss kena, paling lama 72 jam. Belum dipotong biaya.
- **Nilai akhir $100** = seluruh saldo dipakai di tiap trade tanpa leverage dan hasilnya diputar. Trade yang muncul saat posisi lain masih terbuka dilewati di hitungan ini saja (1 di A, 4 di C, 5 di D).
- **Saldo turun terdalam** dihitung dari trade yang sudah selesai, belum termasuk penurunan saat posisi masih terbuka.

### 8.2 Setelan tiap strategi

| Setelan | Merah A | Merah B | Merah C | Merah D | Merah E | Merah F |
| --- | --- | --- | --- | --- | --- | --- |
| EDGE Volatile 1 jam: MA period / lookback | 50 / 50 | 26 / 100 | 26 / 50 | 26 / 50 | 26 / 100 | 20 / 50 |
| Jumlah titik merah minimal | 2 | 1 | 1 | 1 | 2 | 2 |
| Kedalaman (Z) minimal | −2 | −2 | −2 | −2 | −2 | −2,5 |
| Jarak titik dalam satu gerombolan | 1 candle | 3 candle | 1 candle | 1 candle | 1 candle | 1 candle |
| Standby sesudah titik merah terakhir | 12 jam | 48 jam | 24 jam | 12 jam | 12 jam | 48 jam |
| Jalur entry | 1 | 2 | 1 | 1 atau 2 | 1 | 1 |
| EDGE Stochastic 5 menit: tuner | 3 | 3 | 3 | 8 | 3 | 3 |
| Batas oversold | −50 | −55 | −50 | −40 | −50 | −50 |
| Target | 4 ATR | 1× risk | 6× risk | tidak ada | 6× risk | 1 ATR |
| Keluar paling lama sesudah | 24 jam | 10 jam | 48 jam | 72 jam | 48 jam | 72 jam |

### 8.3 Aturan yang sama untuk semuanya

**Standby (1 jam)**

1. EDGE Volatile memakai EMA, Z 2, Display Original. Titik merah = harga di bawah pita bawah, dibaca saat candle 1 jam sudah selesai.
2. Titik merah yang terpisah paling banyak sejumlah candle di baris "jarak" dihitung sebagai satu gerombolan.
3. Standby mulai saat gerombolan mencapai jumlah dan kedalaman minimal, dan berakhir sekian jam sesudah titik merah terakhir.

**Entry (5 menit), harus berurutan**

- **Jalur 1:** EDGE Bullish Price Structure memberi label "Break Swing High" selama standby, lalu EDGE Stochastic (WT1) oversold, lalu bullish engulfing pertama.
- **Jalur 2:** bull divergence dari EDGE Divergence sesudah titik merah pertama, lalu BUY A dari EDGE Divergence selama standby, lalu EDGE Stochastic oversold, lalu bullish engulfing pertama.
- Bullish engulfing = candle merah, lalu candle hijau yang close-nya sama atau di atas open candle merah itu.
- Beli di open candle 5 menit berikutnya. Satu entry per gerombolan. Entry harus terjadi sebelum standby berakhir.

**Stop loss (keputusan pengguna)**

1. Letaknya di low terendah sejak candle titik merah pertama sampai saat beli.
2. Kalau jaraknya kurang dari 1% dari harga beli, stop loss diturunkan ke 1%.
3. Kalau jaraknya lebih dari 2%, trade tidak diambil.
4. Keluar hanya kalau candle 1 jam **close** di bawah stop loss. Karena itu ruginya rata-rata 1,6 sampai 1,8R, bukan 1R.

**Target** kena begitu harga menyentuhnya. ATR = ATR 14 di 1 jam dari candle terakhir yang sudah selesai saat beli.

### 8.4 Tumpang tindih

Persentase entry strategi di baris yang juga ada di strategi di kolom:

| | A | B | C | D | E | F |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **A** | – | 18% | 100% | 34% | 46% | 58% |
| **B** | 18% | – | 40% | 8% | 18% | 22% |
| **C** | 51% | 20% | – | 22% | 28% | 40% |
| **D** | 23% | 5% | 30% | – | 14% | 12% |
| **E** | 74% | 29% | 90% | 32% | – | 61% |
| **F** | 67% | 26% | 93% | 21% | 44% | – |

A, C, E, dan F sebagian besar berisi trade yang sama, jadi jangan dijalankan bersamaan dengan risk penuh. B dan D paling berbeda dari yang lain.

### 8.5 Bagaimana ditemukan

- **Yang di-grid:** MA period (20, 26, 50), lookback (50, 100, 200), jarak titik (1, 3, 6), jumlah titik (1, 2, 3, 4, 6, 8), Z (−2 sampai −4), standby (12, 24, 48 jam), jalur (1, 2, salah satu, keduanya), tuner (3, 5, 8), dan batas oversold (−40 sampai −70). Totalnya 174.960 setelan, masing-masing dengan 52 cara keluar.
- **Syarat lolos:** untung di 2025 dan di 2026. Merah A, B, C, dan D juga punya minimal 50 trade.
- **Merah A paling kuat.** Pencarian yang sama diulang 129 kali dengan waktu entry digeser; hanya 5% yang menemukan expectancy setinggi itu (minimal 50 trade, win rate 50% ke atas, untung di dua tahun). Semua setelan yang berjarak satu langkah juga untung, rata-rata +0,95R.
- **Merah B:** win rate setinggi itu muncul di 14% pencarian acak.

### 8.6 Batasan

- Peluang kebetulan yang sebenarnya lebih besar daripada angka di atas, karena data HYPE yang sama sudah dicari berkali-kali dengan aturan stop loss dan target yang berbeda.
- Di seluruh setelan, hasil 2025 tidak meramalkan hasil 2026 (korelasi −0,01).
- Merah D bertumpu pada beberapa trade besar: tanpa 5 trade terbaiknya, expectancy turun dari +1,38R ke +0,16R.
- Versi awal ide titik merah ini, dengan setelan dan stop loss yang berbeda, rugi di sepuluh koin lain. Merah A sampai F sendiri belum diuji di sana.
- Angkanya baru dihitung oleh satu penguji.

### 8.7 Ukuran posisi dan modal

Dicatat atas permintaan pengguna, 27 Desember 2026, dengan contoh modal Rp10 juta dan risk Rp500 ribu per trade (5% modal).

**Leverage = risk dalam persen modal ÷ (jarak stop loss × rugi rata-rata strategi dalam R).** Untuk Merah A sampai F rugi rata-ratanya sekitar 1,75R karena stop loss menunggu close 1 jam. Jadi untuk risk 5%: stop loss 1% memakai 2,9x, 1,5% memakai 1,9x, dan 2% memakai 1,4x. Tanpa penyesuaian ini, stop loss 1% memakai 5x dan rugi rata-ratanya sekitar Rp880 ribu, bukan Rp500 ribu.

Tabel ini membeli dan menjual tepat menurut aturan tiap strategi. Risk tetap Rp500 ribu di semua trade dan tidak diperbesar saat modal tumbuh. Tiap strategi dihitung sendiri-sendiri dengan modal Rp10 juta.

| Strategi | Trade | Win rate | Rata-rata menang | Rata-rata kalah | Expectancy | Profit factor | Leverage (median) | Modal awal | Modal akhir | Modal terendah | Rugi terburuk satu trade | Modal turun terdalam | Peluang turun ≥ Rp5 juta | Penilaian |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **Merah A** | 49 | 53,1% | +4,03R | −1,75R | +1,32R | 2,60 | 2,9x | Rp10 juta | **Rp28,4 juta** | Rp10,0 juta | Rp0,91 juta | Rp2,3 juta | 4% | Layak |
| **Merah B** | 50 | 80,0% | +0,81R | −1,71R | +0,31R | 1,89 | 2,7x | Rp10 juta | **Rp14,5 juta** | Rp9,7 juta | Rp0,85 juta | Rp0,9 juta | 0% | Layak |
| **Merah C** | 95 | 37,9% | +4,69R | −1,82R | +0,65R | 1,58 | 2,8x | Rp10 juta | **Rp27,0 juta** | Rp10,0 juta | Rp1,25 juta | Rp5,5 juta | 51% | Hindari |
| **Merah D** | 68 | 27,9% | +8,46R | −1,78R | +1,08R | 1,84 | 2,8x | Rp10 juta | **Rp30,6 juta** | Rp8,1 juta | Rp1,29 juta | Rp6,2 juta | 67% | Hindari |
| **Merah E** | 31 | 54,8% | +4,71R | −1,77R | +1,78R | 3,23 | 2,8x | Rp10 juta | **Rp25,6 juta** | Rp10,0 juta | Rp0,90 juta | Rp1,5 juta | 1% | Layak |
| **Merah F** | 43 | 74,4% | +1,17R | −1,60R | +0,47R | 2,14 | 2,7x | Rp10 juta | **Rp16,3 juta** | Rp9,8 juta | Rp0,72 juta | Rp1,2 juta | 0% | Layak |
| **Nomor 1** | 52 | 88,5% | +0,59R | −1,32R | +0,37R | 3,42 | 1,0x | Rp10 juta | **Rp17,3 juta** | Rp10,0 juta | Rp0,74 juta | Rp1,1 juta | 0% | Layak |
| **Nomor 2** | 114 | 78,1% | +0,66R | −1,40R | +0,21R | 1,68 | 1,2x | Rp10 juta | **Rp18,5 juta** | Rp10,0 juta | Rp1,00 juta | Rp2,3 juta | 2% | Layak |
| **Nomor 3** | 102 | 79,4% | +0,70R | −1,46R | +0,26R | 1,85 | 1,4x | Rp10 juta | **Rp19,0 juta** | Rp10,0 juta | Rp0,78 juta | Rp1,2 juta | 1% | Layak |
| **Nomor 4** | 66 | 40,9% | +3,53R | −1,62R | +0,49R | 1,51 | 2,3x | Rp10 juta | **Rp19,9 juta** | Rp9,8 juta | Rp0,95 juta | Rp5,9 juta | 34% | Hindari |
| **Nomor 5** | 99 | 43,4% | +2,99R | −1,68R | +0,35R | 1,37 | 2,2x | Rp10 juta | **Rp20,4 juta** | Rp8,2 juta | Rp1,12 juta | Rp5,1 juta | 53% | Hindari |
| **Nomor 6** | 103 | 42,7% | +3,18R | −1,49R | +0,50R | 1,59 | 2,0x | Rp10 juta | **Rp27,3 juta** | Rp10,0 juta | Rp1,25 juta | Rp8,0 juta | 52% | Hindari |
| **Beli 1** | 24 | 54,2% | +2,07R | −1,33R | +0,51R | 1,84 | 2,6x | Rp10 juta | **Rp14,6 juta** | Rp8,6 juta | Rp0,69 juta | Rp1,7 juta | 1% | Layak |
| **Beli 2** | 30 | 60,0% | +2,06R | −1,38R | +0,68R | 2,23 | 3,6x | Rp10 juta | **Rp17,4 juta** | Rp9,0 juta | Rp0,67 juta | Rp1,8 juta | 0% | Layak |
| **Beli 3** | 14 | 71,4% | +2,08R | −1,31R | +1,11R | 3,98 | 2,6x | Rp10 juta | **Rp16,0 juta** | Rp8,9 juta | Rp0,58 juta | Rp1,1 juta | 0% | Layak |
| **Beli 4** | 15 | 80,0% | +2,07R | −1,21R | +1,41R | 6,82 | 2,9x | Rp10 juta | **Rp18,7 juta** | Rp10,0 juta | Rp0,54 juta | Rp0,5 juta | 0% | Layak |
| **Beli 5** | 11 | 72,7% | +2,08R | −1,11R | +1,21R | 4,98 | 0,9x | Rp10 juta | **Rp16,0 juta** | Rp10,0 juta | Rp0,51 juta | Rp0,5 juta | 0% | Layak |
| **Short 1** | 26 | 57,7% | +2,18R | −1,23R | +0,74R | 2,41 | 1,3x | Rp10 juta | **Rp17,8 juta** | Rp9,6 juta | Rp0,67 juta | Rp2,9 juta | 0% | Layak |
| **Short 2** | 27 | 59,3% | +2,22R | −1,24R | +0,81R | 2,60 | 1,4x | Rp10 juta | **Rp18,8 juta** | Rp9,6 juta | Rp0,67 juta | Rp3,3 juta | 0% | Layak |
| **Short 3** | 32 | 53,1% | +2,19R | −1,27R | +0,57R | 1,96 | 1,4x | Rp10 juta | **Rp17,2 juta** | Rp9,6 juta | Rp0,65 juta | Rp3,8 juta | 2% | Layak |
| **Short 4** | 37 | 54,1% | +2,18R | −1,25R | +0,60R | 2,04 | 1,4x | Rp10 juta | **Rp18,9 juta** | Rp9,1 juta | Rp0,67 juta | Rp3,9 juta | 2% | Layak |
| **Short 5** | 20 | 65,0% | +2,21R | −1,13R | +1,04R | 3,63 | 1,3x | Rp10 juta | **Rp19,2 juta** | Rp9,5 juta | Rp0,54 juta | Rp1,0 juta | 0% | Layak |
| **Puncak 2 jam** | 16 | 68,8% | +2,12R | −1,20R | +1,08R | 3,87 | 0,7x | Rp10 juta | **Rp17,2 juta** | Rp10,0 juta | Rp0,58 juta | Rp0,9 juta | 0% | Layak |
| **Puncak 4 jam** | 24 | 66,7% | +2,11R | −1,20R | +1,01R | 3,52 | 0,8x | Rp10 juta | **Rp20,1 juta** | Rp10,0 juta | Rp0,59 juta | Rp1,1 juta | 0% | Layak |
| **Puncak 6 jam** | 25 | 64,0% | +2,11R | −1,19R | +0,92R | 3,17 | 0,8x | Rp10 juta | **Rp19,7 juta** | Rp10,0 juta | Rp0,59 juta | Rp1,1 juta | 0% | Layak |

- **Cakupan:** 25 strategi pilihan, bukan seluruh 174.960 setelan di bagian 8.5. Beli, Short, dan Puncak adalah 13 setup di bagian 3 dan berasal dari riset lain.
- **Nomor 1 sampai 6** adalah pilihan dari grid yang sama sebelum aturan "lebih dari 2% dilewati" dipakai: stop loss minimal 1% tanpa batas atas. Setelannya ada di bawah. Nomor 3 sama dengan Merah F tanpa batas 2%.
- **Peluang turun ≥ Rp5 juta:** urutan trade diacak 4.000 kali. Penilaian "Hindari" diberikan kalau peluangnya 25% atau lebih. "Layak" hanya soal ukuran risk, bukan bukti bahwa strateginya untung.
- Satu posisi sekaligus, jadi jumlah trade Merah A, C, dan D sedikit lebih kecil daripada di bagian 8.1.
- Tidak ada trade yang terkena likuidasi, dengan anggapan margin pemeliharaan 2,5%. Biaya pendanaan (funding) belum dihitung.
- Modal akhir antar strategi tidak boleh dijumlahkan, karena banyak strategi berisi trade yang sama.

| Strategi | EDGE Volatile | Titik merah | Standby | Jalur | EDGE Stochastic | Target | Paling lama |
| --- | --- | --- | ---: | --- | --- | --- | ---: |
| Nomor 1 | 20 / 200 | 3+, Z −2, jarak 1 | 48 jam | 1 dan 2 | −40, tuner 3 | 1 ATR | 48 jam |
| Nomor 2 | 26 / 200 | 1+, Z −2, jarak 3 | 48 jam | 1 | −40, tuner 3 | 1 ATR | 48 jam |
| Nomor 3 | 20 / 50 | 2+, Z −2,5, jarak 1 | 48 jam | 1 | −50, tuner 3 | 1 ATR | 72 jam |
| Nomor 4 | 20 / 50 | 2+, Z −2, jarak 1 | 48 jam | 2 | −60, tuner 8 | 4 ATR | 72 jam |
| Nomor 5 | 26 / 50 | 1+, Z −2, jarak 3 | 48 jam | 2 | −60, tuner 8 | 4 ATR | 48 jam |
| Nomor 6 | 20 / 50 | 2+, Z −2, jarak 6 | 48 jam | 1 atau 2 | −60, tuner 5 | 4 ATR | 48 jam |
