# Modul Screener baru: review indikator dan usulan pilihan filter

Status: **usulan, belum disetujui** (2026-12-23). Belum ada kode yang dibuat.

Permintaan user 2026-12-23: "kita akan bikin modul baru ... review dulu indikator-indikator baik technical, edge, dan FL,
kemudian benchmark berdasarkan external source. Kira-kira kalau indikator ini di filter parametrized, pilihan filternya
ada apa saja. Rekomendasikan ke saya dari sisi pemakaian user, kita mau parametrize tapi juga bisa bantu user make
trading decision. ... indikator radar ... bisa dijadikan gabungan juga."

"Edge" dibaca sebagai grup **Alpha** (I54-I67, FL53, FL54). EDGE algo A1-A7 dibahas terpisah di bagian 6.

## 1. Kesimpulan

- 67 indikator teknikal, 55 metrik flow dan 20 pola candlestick diringkas menjadi **20 filter
  dengan pilihan tetap, ditambah 6 filter Radar**. Sebagian besar sisanya mengukur hal yang sama.
- Filter disusun menurut pertanyaan trader, bukan menurut nama indikator.
- Semua pilihan bisa dihitung sekali oleh publisher. Memilih filter tidak memanggil server.
- Tidak ada pilihan yang diberi label "Beli". Bukti historisnya campuran (bagian 4).

## 2. Cara membaca angka

- **Data harga** sampai 2026-12-23. **Data broker** sampai 2026-12-15, enam sesi di belakang harga.
- **Universe**: saham biasa, harga >= Rp50, rata-rata nilai transaksi 20 hari >= Rp1 miliar. Isinya 267 saham pada
  23 Desember dan 278 saham pada 15 Desember.
- **Lolos kini**: jumlah saham yang lolos pada tanggal data terakhir.
- **Biasanya**: median 250 hari bursa terakhir, dengan rentang persentil 5-95 dalam kurung (Radar: median saja).
- **Selisih 5 hari**: rata-rata return 5 hari sesudah sinyal dikurangi rata-rata universe yang sama. Beli dihitung pada
  penutupan sehari sesudah sinyal. Periode 2023-12-15 sampai 2026-12-23. `t` di atas 2 atau di bawah -2 berarti lebih
  sulit dijelaskan oleh kebetulan.

Pemeriksaan silang: RSI, ADX, ATR% dan CMF hasil hitungan ini sama dengan TradingView pada 255 dari 255 saham. FL24, FL34
dan net asing 5 hari sama dengan file Leaderboard yang sudah terbit. Grup Alpha dan candlestick dihitung dengan kode
Screener yang sekarang (`registry.ts` `calculate`, `candles.ts` `candleSignal`), parameter bawaan.

## 3. Filter yang diusulkan

Tanda **inti** = tampil dari awal. Sisanya di bawah tombol "Filter lain".

### 3.0 Dasar: saham mana yang layak dilihat

| Filter | Pilihan | Lolos kini |
|---|---|---|
| Likuiditas (**inti**) | >= Rp1 M (bawaan) / 5 M / 20 M / 50 M per hari | 267 / 138 / 64 / 26 |
| Saham | Indeks, sektor, papan pencatatan, notasi khusus, market cap | sudah ada di Screener |

### 3.1 Tren: arahnya ke mana

| # | Filter | Pilihan dan aturan | Lolos kini | Biasanya |
|---|---|---|---|---|
| 1 | Arah tren (**inti**) | Naik kuat: harga > SMA20 > SMA50 > SMA200 | 11 | 37 (12-196) |
| | | Naik: harga > SMA50 > SMA200 | 25 | 63 (24-283) |
| | | Turun: harga < SMA50 < SMA200 | 149 | 116 (41-208) |
| 2 | Tenaga tren (ADX 14) | Bertenaga naik: ADX > 25, +DI > -DI | 45 | 114 (38-278) |
| | | Bertenaga turun: ADX > 25, +DI < -DI | 56 | 65 (14-204) |
| | | Tanpa tren: ADX < 20 | 111 | 109 (59-150) |
| 3 | Lebih kuat dari pasar (**inti**) | Return 60 hari: 10% teratas | 43 | 60 (44-72) |
| | | 20% teratas | 69 | 107 (69-132) |
| | | 20% terbawah | 71 | 85 (71-96) |

### 3.2 Momentum: sedang menguat atau melemah

| # | Filter | Pilihan dan aturan | Lolos kini | Biasanya |
|---|---|---|---|---|
| 4 | RSI 14 (**inti**) | Sangat kuat > 70 | 7 | 13 (2-65) |
| | | Kuat > 60 | 16 | 46 (9-163) |
| | | Netral 40-60 | 125 | 233 (117-318) |
| | | Lemah < 40 | 126 | 81 (16-261) |
| | | Jenuh jual < 30 | 17 | 11 (2-83) |
| | | Baru keluar dari jenuh jual, <= 5 hari | 32 | 12 (1-89) |
| 5 | MACD 12/26/9 | Baru memotong naik, <= 3 hari | 27 | 28 (6-105) |
| | | Di atas garis sinyal | 94 | 211 (47-328) |
| | | Baru memotong turun, <= 3 hari | 19 | 31 (6-106) |
| 6 | Kenaikan harga | 1 minggu > 10% | 14 | 35 (6-122) |
| | | 1 bulan > 20% | 14 | 42 (8-125) |
| | | 3 bulan > 30% | 10 | 48 (17-166) |
| | | 1 minggu < -10% | 20 | 31 (6-211) |

### 3.3 Breakout: di mana posisi harganya

| # | Filter | Pilihan dan aturan | Lolos kini | Biasanya |
|---|---|---|---|---|
| 7 | Tembus harga tertinggi (**inti**) | 20 hari, dalam 5 hari terakhir | 13 | 39 (7-122) |
| | | 60 hari, dalam 5 hari terakhir | 4 | 18 (4-82) |
| | | 52 minggu, dalam 5 hari terakhir | 2 | 9 (1-57) |
| 8 | Jarak dari puncak 52 minggu (**inti**) | <= 5% | 3 | 9 (2-37) |
| | | <= 10% | 13 | 23 (9-77) |
| | | > 30% di bawah puncak | 200 | 256 (141-302) |
| | | <= 10% di atas titik terendah | 74 | 35 (17-107) |
| 9 | Harga menyempit (squeeze) | Bollinger Bandwidth di 10% terendah dari 120 hari | 28 | 36 (3-114) |
| 10 | Struktur harga (Alpha) | Tembus swing high, <= 3 hari (I61) | 3 | 11 (2-34) |
| | | Bullish divergence, <= 3 hari (I60) | 5 | 4 (0-22) |
| | | Bearish divergence, <= 3 hari (I60) | 1 | 4 (0-17) |
| | | Inside bar tembus ke atas, <= 3 hari (I55) | 25 | 49 (13-117) |

Breakout "hari ini saja" terlalu sering kosong (52 minggu: median 2 saham), jadi bawaannya 5 hari terakhir.
Pola candlestick (20) menjadi satu daftar pilihan sebagai konfirmasi, bukan filter utama.

### 3.4 Volume dan risiko

| # | Filter | Pilihan dan aturan | Lolos kini | Biasanya |
|---|---|---|---|---|
| 11 | Volume relatif (**inti**) | >= 1,5x rata-rata 20 hari | 33 | 56 (26-118) |
| | | >= 2x | 19 | 36 (15-77) |
| | | >= 3x | 6 | 19 (7-45) |
| | | Sepi: < 0,5x | 115 | 136 (75-241) |
| 12 | Tekanan beli (CMF 20) | Kuat >= +0,20 | 28 | 47 (25-81) |
| | | Positif >= +0,05 | 63 | 110 (64-181) |
| | | Negatif <= -0,05 | 159 | 215 (147-284) |
| | | Sangat negatif <= -0,20 | 95 | 111 (64-179) |
| 13 | Gerak harian (ATR%) (**inti**) | Tenang < 3% | 47 | 43 (10-82) |
| | | Normal 3-6% | 102 | 128 (99-193) |
| | | Liar > 6% | 118 | 210 (140-307) |

### 3.5 Siapa yang membeli (data broker 15 Desember)

Semua di papan Regular. Jendela waktu: 5 hari (bawaan), 10 atau 20 hari. Kolom "Rentang" adalah nilai terkecil dan
terbesar pada 18 tanggal terakhir; riwayat yang lebih panjang belum dihitung untuk grup ini.

| # | Filter | Pilihan dan aturan (5 hari) | Lolos kini | Rentang |
|---|---|---|---|---|
| 14 | Broker besar, 3 teratas (**inti**, FL24) | Big Accumulation: >= +10% | 42 | 20-42 |
| | | Accumulation: +6% sampai +10% | 30 | 13-35 |
| | | Distribution: -6% sampai -10% | 14 | - |
| | | Big Distribution: <= -10% | 23 | 16-29 |
| 15 | Asing (**inti**) | Net beli >= 5% nilai transaksi | 63 | 39-83 |
| | | Net beli >= 10% | 40 | 21-44 |
| | | Beli >= 4 dari 5 hari | 60 | - |
| | | Beli >= 5 hari berturut-turut | 17 | - |
| | | Tidak biasa: persentil >= 95 dari 252 hari | 7 | - |
| | | Net jual <= -5% | 94 | 72-143 |
| 16 | Institusi lawan ritel (**inti**, FL34) | Institusi masuk: >= +10 poin | 73 | 39-77 |
| | | Institusi masuk kuat: >= +20 poin | 47 | 20-47 |
| | | Ritel masuk, institusi keluar: <= -10 poin | 65 | 65-118 |
| 17 | Konsistensi akumulasi (FL29, 20 hari) | >= 12 hari | 73 | - |
| | | >= 14 hari | 41 | - |
| | | >= 16 hari | 18 | - |
| 18 | Harga lawan modal 3 broker besar (**inti**, FL39, 20 hari) | > 10% di bawah modal | 98 | - |
| | | 3-10% di bawah modal | 90 | - |
| | | Dekat modal, +/- 3% | 69 | - |
| | | > 3% di atas modal | 21 | - |
| 19 | Transaksi tidak biasa | Frekuensi >= 1,5x rata-rata 20 hari | 33 | - |
| | | Frekuensi >= 2x | 16 | - |
| | | Ukuran transaksi 5 hari >= 1,25x rata-rata 20 hari | 25 | - |
| 20 | Berapa pihak searah (**inti**) | 3 dari 3: broker besar >= +6%, asing >= 3%, institusi >= +10 | 21 | - |
| | | Minimal 2 dari 3 | 75 | - |
| | | 3 dari 3 distribusi | 13 | - |

"Modal broker" adalah rata-rata harga beli 3 pembeli bersih terbesar selama jendela itu, bukan modal seluruh posisi mereka.

### 3.6 Radar

Radar sudah berbentuk pilihan tetap (Longgar / Standar / Ketat) dan sudah dihitung setiap data broker baru masuk. Aturannya tidak diubah
(`RADAR_FORMULAS.md`). Angka di bawah: 15 Desember, gate Luas; dalam kurung median 250 hari.

| Radar | Longgar | Standar | Ketat |
|---|---|---|---|
| S1 Akumulasi asing berat | 15 (28) | 5 (17) | 1 (11) |
| S2 Arus asing menguat | 41 (47) | 17 (19) | 9 (10) |
| S3 Net buy terkonsentrasi | 69 (61) | 30 (31) | 7 (10) |
| S6 Akumulasi asing 5 hari | 37 (42) | 17 (22) | 8 (10) |
| S7 Institusi masuk, ritel keluar | 55 (45) | 28 (21) | 13 (6) |
| S8 Lonjakan asing sehari | - | 19 (22) | - |

S6 Delta menjadi pilihan tambahan "dan makin kuat" pada S6. Bila sebuah saham muncul di S3, tampilkan net asingnya, karena
S3 bukan akumulasi asing (`SCREENER_LIBRARY.md` bagian 5).

### 3.7 Resep siap pakai

| Resep | Isi | Lolos kini | Biasanya |
|---|---|---|---|
| Pemimpin pasar | Tren naik + <= 10% dari puncak + 20% terkuat | 10 | 19 (7-73) |
| Pemimpin pasar, risiko normal | Resep di atas + ATR% <= 6% | 7 | 12 (5-22) |
| Akumulasi dekat modal broker | FL24 10 hari >= +6% + jarak ke modal 10 hari +/- 3% | 34 | - |
| Asing masuk, tren mendukung | Asing >= 5% + harga > SMA50 | 25 | - |
| Tiga pihak searah | Filter 20, 3 dari 3; + harga > SMA50 menjadi 13 | 21 | - |
| Institusi masuk, ritel keluar | Radar S7 Standar | 28 | 21 |
| Siap bergerak | Squeeze + harga > SMA50 | 13 | 8 (1-87) |
| Waspada distribusi | FL24 10 hari <= -6% + asing <= -3% + harga < SMA50 | 22 | - |

## 4. Apa yang didukung data IDX

| Pilihan | Selisih 5 hari | t | Selisih 20 hari | t |
|---|---|---|---|---|
| Pemimpin pasar | +1,22% | 4,6 | +3,18% | 3,0 |
| <= 10% dari puncak 52 minggu | +0,75% | 4,5 | +1,79% | 3,1 |
| RSI > 60 | +0,54% | 3,6 | +1,36% | 2,5 |
| Naik kuat | +0,46% | 3,3 | +1,28% | 2,3 |
| Harga di bawah SMA50 | -0,37% | -5,6 | -0,85% | -3,1 |
| Koreksi di tren naik (di bawah SMA20) | -0,64% | -3,5 | -1,48% | -2,8 |
| RSI < 30 | -0,97% | -2,9 | -2,30% | -2,1 |
| Terendah baru 20 hari | -1,61% | -4,0 | -3,21% | -3,3 |
| Volume >= 2x dan harga naik | -0,27% | -1,5 | -0,35% | -0,8 |
| Supertrend baru berbalik naik, <= 5 hari | -0,63% | -2,9 | -0,83% | -1,6 |
| Candlestick bullish apa pun, <= 3 hari | 0,00% | -0,2 | 0,00% | -0,1 |

Radar, 1 Desember 2025 - 15 Desember 2026:

| Radar | Gate | Selisih 5 hari | t |
|---|---|---|---|
| S1 Standar | Likuid | +1,07% | 2,8 |
| S6 Longgar | Likuid | +0,57% | 2,7 |
| S7 Longgar | Luas (di Likuid: 0,0%) | +0,53% | 3,3 |
| S8 | Luas | +0,50% | 1,9 |
| S2 Standar | Luas | +0,34% | 1,1 |
| S3 Standar | Luas (di Likuid: -0,1%) | +0,23% | 1,0 |

Hasil 20 hari Radar hanya punya 12 periode terpisah, jadi belum cukup untuk disimpulkan.

Yang membatasi kesimpulan ini:
- Lebih dari 150 pilihan dicoba. Beberapa `t` di atas 2 pasti muncul karena kebetulan.
- Biaya transaksi belum dikurangi.
- Universe memakai daftar saham hari ini. Saham yang sudah delisting tidak ikut.
- Di 2026 keunggulan "Pemimpin pasar" jauh lebih kecil: +0,45% (t 1,1), sedangkan 2025 +2,49% (t 4,8).
- Rata-rata terangkat oleh sedikit saham yang naik besar. Median return 20 hari "Pemimpin pasar" -0,5%, universe -1,7%.
- Filter 14-20 (kecuali yang lewat Radar) belum diuji. Pilot lama pada 30 saham menunjukkan konsentrasi pembeli justru
  negatif (`METHODOLOGY_DICTIONARY.md`), karena itu konsentrasi hanya menjadi kolom info.

## 5. Pembanding luar

| Sumber | Yang dipakai |
|---|---|
| [Finviz](https://finviz.com/screener?v=111&ft=4) | Sekitar 14 filter teknikal, semuanya pilihan tetap; "Custom" hanya untuk Elite. Hanya RSI sebagai osilator. Batas RSI, jarak 52 minggu, volume relatif |
| [TradingView Technical Ratings](https://www.tradingview.com/support/solutions/43000614331-technical-ratings/) | 26 indikator diringkas menjadi satu skor; ADX > 20, RSI 30/70 |
| StockCharts | [ADX](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/average-directional-index-adx) 25/20, [CMF](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/chaikin-money-flow-cmf) +/- 0,05, [squeeze](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/bollinger-bandwidth) diukur terhadap riwayat saham itu sendiri |
| [Pluang](https://pluang.com/faq/Indonesian%20Stocks/Indonesian%20Stocks%20Transaction/What-are-the-Broker-Foreign-Screeners-for-Indonesian-Stocks-on-Pluang) | 22 screener tetap; Broker Bullish = 3 broker besar >= 20% dan harga di bawah rata-rata beli mereka |
| [Stockbit](https://snips.stockbit.com/edukasi/screener) | Grup preset, termasuk Bandarmology (Big Accumulation, Frequency Spike); ambang batas tidak dibuka |

Batas FL24 (6 / 10) memakai garis Terminal sendiri. Batas Radar memakai yang sudah berjalan.

## 6. Nasib setiap indikator

"Filter n" = menjadi atau diwakili oleh filter n. "Screener lama" = tetap ada di Screener sekarang, tidak di modul baru.

### Teknikal I01-I53

| Indikator | Nasib | Alasan |
|---|---|---|
| I01 SMA | Filter 1 | Acuan paling umum |
| I02 EMA, I03 WMA, I04 HMA, I05 KAMA, I42 VWMA | Diwakili filter 1 | Rata-rata harga dengan pembobotan berbeda |
| I06 MACD | Filter 5 | |
| I22 TRIX, I21 TSI, I24 AO, I25 PPO | Diwakili filter 5 | Selisih dua rata-rata harga |
| I07 ADX | Filter 2 | |
| I08 Aroon, I09 Supertrend, I12 Parabolic SAR | Diwakili filter 1 dan 2 | Arah tren; sinyal balik Supertrend negatif di data IDX |
| I10 Donchian | Filter 7 | Tembus tertinggi N hari |
| I11 Keltner, I27 Bollinger, I28 %B | Diwakili filter 7 dan 9 | Posisi harga di dalam pita |
| I13 RSI | Filter 4 | |
| I14 StochRSI, I15 Stochastic, I16 Williams %R, I19 CCI, I20 CMO, I23 Ultimate | Diwakili filter 4 | Osilator jenuh beli/jual |
| I17 ROC, I18 Momentum | Filter 6 | |
| I26 Balance of Power | Screener lama | Terlalu berisik untuk satu hari |
| I29 Bollinger Bandwidth | Filter 9 | |
| I30 ATR, I31 NATR | Filter 13 | Dipakai dalam persen supaya bisa dibandingkan |
| I32 StdDev, I33 Historical Volatility, I34 ADR | Diwakili filter 13 | Ukuran gerak yang sama |
| I35, I36 rata-rata volume, I37 RVOL | Filter 11 | |
| I38 PVO, I39 VROC | Diwakili filter 11 | |
| I45 CMF | Filter 12 | |
| I40 OBV, I41 PVT, I44 ADL, I46 Chaikin Osc, I47 MFI, I48 Force, I52 Klinger | Diwakili filter 12 | Tekanan beli dari harga dan volume |
| I43 VWAP | Screener lama | Butuh titik mulai yang dipilih user |
| I49 EOM, I50 NVI, I51 PVI, I53 Market Facilitation | Screener lama | Jarang dipakai, sulit diberi batas yang jelas |

### Alpha I54-I67, FL53, FL54

| Indikator | Nasib | Lolos kini (biasanya) | Catatan |
|---|---|---|---|
| I60 Alpha Divergence | Filter 10 | 5 (4) bull | Released |
| I61 Alpha Bullish Price Structure | Filter 10 | 3 (11) | Masih lab: hanya beta sampai kamu lepas |
| I64 Price Structure V2 | Diwakili I61 | 0 (5) | Lab; pertanyaan sama dengan I61 |
| I55 Inside Bar | Filter 10 | 25 (49) | Released |
| I54 Alpha Volatile | Diwakili filter 7 | 5 (25) | Keluar pita ke atas; +0,56% 5 hari, t 2,7 |
| I56 / I57 Price Action BUY / SELL | Screener lama | 70 / 15 | Sinyal BUY-nya tertinggal universe: -0,33% 5 hari, t -3,4 |
| I58 Alpha KAMA | Diwakili filter 1 | 6 (5) | |
| I59 Alpha Extract | Diwakili filter 4 dan 5 | 14 (7) | |
| I63 Alpha Stochastic | Diwakili filter 4 | 14 (14) oversold | Lab |
| I65 Alpha SMA Band | Diwakili filter 1 | 70 (131) | Lab |
| I66 Alpha ATR Score | Diwakili filter 13 | 85 (85) | Lab |
| I62 Block Money Anomaly, FL53, FL54 | Diwakili filter 19 | 9 (46) untuk I62 | Lonjakan transaksi; I62 lab |
| I67 SMI multi-timeframe | Screener lama | tidak dihitung | Butuh data intraday, lab |

### Flow FL01-FL57

| Indikator | Nasib |
|---|---|
| FL24 | Filter 14 |
| FL25, FL48 | Diwakili filter 14 (angka yang sama dalam rupiah atau rasio); FL25 menjadi kolom |
| FL11, FL12, FL21, FL26, FL37, FL41, FL47, FL55, FL57, fnet | Filter 15 (asing) atau 14 (broker besar) |
| FL34, FL56 | Filter 16 |
| FL29 | Filter 17 |
| FL39 | Filter 18 |
| FL17, FL42, FL43 | Kolom harga rata-rata di hasil, bukan filter |
| FL10, FL32, FL40 | Filter 19 (frekuensi) |
| FL01, FL02, FL05, FL06, FL08, FL09, FL33 | Diwakili filter 19 (ukuran transaksi) |
| FL13-FL16, FL38, FL22 | Kolom info "berapa broker, seberapa terkonsentrasi" |
| FL27 Silent Accumulation | Menjadi resep nanti, sesudah diuji; versi volume saja: -0,15%, t -1,1 |
| FL28 | Filter dasar Likuiditas |
| FL30 | Tanda "transaksi negosiasi besar" di hasil |
| FL03, FL04 | Screener lama |
| FL07, FL35, FL36 | Tidak ikut: sudah kamu sembunyikan |
| FL18, FL19, FL20, FL23, FL44, FL45 | Screener lama: butuh tanggal mulai atau broker tertentu |
| FL46 | Screener lama: rumus bebas |
| FL31, ksei_net | Menunggu data |

### Belum siap untuk modul ini

- **EDGE algo A1-A7**: masih lab dan belum terbukti (`EDGE_ALGO.md` bagian 6).
- **Chart pattern I68**: masih lab, tetapi hasilnya sudah tersimpan. Mudah ditambahkan sesudah dilepas.
- **Fundamental** (P/E, ROE, dan lain-lain): datanya belum ada.

## 7. Bentuk teknis singkat

- Setiap pilihan ditulis sebagai data di satu katalog (nama, penjelasan, aturan), seperti kriteria Accumulation di Broker
  P&L (`apps/edge-bff/catalog/broker_pnl_criteria.json`). Menambah pilihan berarti menambah baris katalog.
- Publisher menghitung hasilnya sekali untuk semua saham. Browser hanya menyaring.
- Harga dan broker punya tanggal masing-masing di file dan di layar.
- Screener lama tetap berjalan untuk kebutuhan bebas. Biayanya tidak berubah untuk pemakaian di sana.
