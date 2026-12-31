# Strategi HYPE · Luar pita + lonjakan likuidasi

Dokumen ini khusus HYPE. Isinya enam setup (4 long, 2 short) dari riset 31 Desember 2026: aturan lengkapnya, statistiknya, remark-nya, dan apakah trade-nya menumpuk di waktu tertentu. Terpisah dari `HYPEUSDT_STRATEGIES.md`, yang berisi setup dari riset lain.

- **Status:** hasil riset. Belum terpasang di EDGE dan belum diuji dengan data baru atau uang sungguhan.
- **Data:** candle, futures, dan likuidasi HYPE dari unduhan EDGE (uji 360 untuk 1h, uji 361 untuk 15m), sampai 30 Desember 2026. Masa yang bisa dipakai mulai 4 Agustus 2026 (15m) dan 13 Januari 2026 (1h), karena likuidasi baru ada sejak itu dan butuh 300 candle pertama sebagai pembanding.
- **Peringatan utama:** setiap setup dicari dan diuji di data yang sama, dari sekitar 49 juta kombinasi. **Belum ada yang terbukti lebih baik dari kebetulan** (bagian 7). Hasil ke depan kemungkinan jauh lebih kecil.

## 1. Ringkasan

Diurutkan menurut win rate.

| Setup | Timeframe | Trade | Win rate | Rata-rata menang | Rata-rata kalah | Expectancy | CI 90% | Profit factor | Hitungan resmi EDGE | Remark |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| **Short 1h resistance V2** | 1h | 10 | 80% | +0,55R | −0,17R | +0,41R | +0,12 … +0,70R | 13,4 | 10 trade, +0,38R | **Jangan dipakai** |
| **Short 15m resistance V2 4h** | 15m | 25 | 72% | +1,11R | −1,04R | +0,51R | +0,17 … +0,85R | 2,7 | 23 trade, +0,41R | **Jangan dipakai** |
| **Long 15m jual habis** | 15m | 26 | 65% | +1,43R | −0,91R | +0,62R | +0,11 … +1,13R | 3,0 | 25 trade, +0,63R | Bukti lemah |
| **Long 15m support V2 gagal jebol** | 15m | 33 | 64% | +1,64R | −1,10R | +0,64R | +0,23 … +1,05R | 2,6 | 33 trade, +0,56R | **Amati dulu** |
| **Long 1h dua sisi tersapu** | 1h | 20 | 60% | +2,59R | −0,95R | +1,17R | +0,45 … +1,90R | 4,1 | 20 trade, +1,10R | **Amati dulu** |
| **Long 1h dua sisi, versi longgar** | 1h | 55 | 58% | +1,39R | −0,91R | +0,43R | +0,12 … +0,74R | 2,1 | 55 trade, +0,41R | Bukti lemah |

Win rate dan rata-rata menang/kalah saja tidak cukup untuk memilih. Setup teratas menang di kedua ukuran itu, tetapi untung per trade-nya paling kecil dan contohnya hanya 10 trade.

**Enam setup ini bukan enam bukti terpisah.** Keempat long banyak untung dari gelombang naik yang sama (bagian 5).

## 2. Cara membaca

| Istilah | Artinya |
| --- | --- |
| **R (satuan risk)** | 1R = jarak dari entry ke stop loss. Hasil sudah dipotong biaya, jadi rugi penuh sedikit lebih besar dari −1R. |
| **Expectancy** | Rata-rata hasil per trade, menang dan kalah digabung. |
| **CI 90%** | Kisaran expectancy yang masih masuk akal: rata-rata ± t(95%, n−1) × simpangan baku ÷ √n. |
| **ATR** | Rata-rata lebar gerak satu candle, 14 candle terakhir. |
| **Long / short dilikuidasi** | Posisi yang ditutup paksa. "Tidak biasa" = tanda EDGE: persentil 97 dari 300 candle. |
| **Support / resistance V2** | Swing low / swing high terakhir yang sudah terkonfirmasi, dari EDGE Price Structure V2. |
| **Tanpa sinyal** | Masuk di setiap candle, dengan arah, stop, target, dan batas waktu yang sama. Ini pembandingnya. |
| **Episode** | Sekelompok trade yang jarak masuknya kurang dari 48 jam. Satu episode kira-kira satu kejadian pasar. |

## 3. Detail strategi

Yang berlaku untuk semua setup:

- Sinyal dinilai saat candle tutup, masuk di pembukaan candle berikutnya, dan hanya saat syaratnya **baru** terpenuhi.
- Biaya 0,2% untuk masuk dan keluar. Biaya funding tidak dihitung.
- Satu posisi per setup. Bila satu candle menyentuh stop dan target, dihitung kena stop.
- Semua indikator memakai setelan bawaan EDGE.

### 3.1 Long 15m support V2 gagal jebol

Ide: support ditembus dan long dipaksa keluar, tetapi harga segera kembali ke atas support. Penjual paksanya habis.

| Langkah | Aturan |
| --- | --- |
| 1 | Close di bawah pita bawah SMA Band (50, 1%) |
| 2 | Dalam 12 candle sesudahnya, **long** dilikuidasi tidak biasa |
| 3 | Dalam 12 candle sesudahnya, harga masuk lagi ke pita dari bawah, close di atas support V2, dan dalam 6 candle terakhir pernah close di bawah support V2 |
| Stop / target / batas waktu | 2 ATR / 4 ATR / 12 jam |

| Ukuran | Nilai |
| --- | --- |
| Win rate / titik impas | 64% / 40% |
| Tanpa sinyal | −0,25R |
| Penurunan terdalam / kalah beruntun | 4,6R / 4 |
| Jarak stop median / rugi terburuk satu trade | 1,2% / −1,7% |
| Lama posisi median | 4 jam |
| Tanpa 3 trade terbaik | +0,52R (3 trade = 27% laba) |

**Remark: amati dulu.**
- Garis V2 berperan: tanpa garis itu hasilnya −0,05R.
- Hanya bekerja dengan SMA Band. Dengan 4 pita lain tidak ada yang lolos.
- Di 10 koin lain selalu lebih baik dari masuk tanpa sinyal, tetapi hanya 5 yang benar-benar untung.
- Perkiraan wajar ke depan: 0 sampai +0,15R per trade.

<details><summary>Aturan dalam bentuk EDGE</summary>

```json
{"side":"long","timeframe":"15m","tickers":["CRYPTO:HYPE"],
 "setup":[
  {"within":12,"conditions":[{"indicator":"alpha_sma_band","output":"below_lower","op":"above","level":0.5}]},
  {"within":12,"conditions":[{"indicator":"dv_liquidations","output":"bar_l","op":"above","level":0.5}]}],
 "conditions":[
  {"indicator":"alpha_sma_band","output":"back_in_from_below","op":"above","level":0.5},
  {"indicator":"alpha_price_structure_v2","output":"swing_low","op":"above","level":0},
  {"indicator":"alpha_price_structure_v2","output":"swing_low","op":"below","level":0,"within":6}],
 "stop_atr":2,"target_atr":4,"hold_hours":12}
```
</details>

### 3.2 Long 1h dua sisi tersapu

Ide: harga sudah jatuh di bawah pita, tetapi yang baru dilikuidasi justru **short**. Kedua sisi sudah tersapu, lalu harga berbalik naik.

| Langkah | Aturan |
| --- | --- |
| 1 | Dalam 7 candle ada ketiganya: close di bawah pita bawah SMA Band (50, 1%), RSI 14 di bawah 35, dan **short** dilikuidasi tidak biasa |
| 2 | Dalam 6 candle sesudahnya muncul candle hijau |
| Stop / target / batas waktu | 2 ATR / 6 ATR / 120 jam |

| Ukuran | Nilai |
| --- | --- |
| Win rate / titik impas | 60% / 27% |
| Tanpa sinyal | −0,03R |
| Penurunan terdalam / kalah beruntun | 3,3R / 3 |
| Jarak stop median / rugi terburuk satu trade | 2,7% / −5,8% |
| Lama posisi median | 45 jam |
| Tanpa 3 trade terbaik | +0,86R (3 trade = 38% laba) |

**Remark: amati dulu.**
- Untung per trade terbesar, tetapi baru 20 trade.
- Likuidasi short adalah bagian yang bekerja: tanpa itu hasilnya −0,18R.
- Di 10 koin lain hanya 4 yang untung; gabungan 11 koin −0,07R menurut EDGE.
- 12 dari 20 trade terbuka bersamaan dengan versi longgarnya. Jangan dihitung sebagai dua bukti.
- Perkiraan wajar ke depan: 0 sampai +0,15R per trade.

<details><summary>Aturan dalam bentuk EDGE</summary>

```json
{"side":"long","timeframe":"1h","tickers":["CRYPTO:HYPE"],
 "setup":{"within":6,"conditions":[
  {"indicator":"alpha_sma_band","output":"below_lower","op":"above","level":0.5,"within":7},
  {"indicator":"rsi","op":"below","level":35,"within":7},
  {"indicator":"dv_liquidations","output":"bar_s","op":"above","level":0.5,"within":7}]},
 "conditions":[{"indicator":"price","output":"close","op":"above","than":{"indicator":"price","output":"open"}}],
 "stop_atr":2,"target_atr":6,"hold_hours":120}
```
</details>

### 3.3 Long 15m jual habis

Ide: harga jatuh sangat dalam, lalu ada likuidasi besar saat momentum jangka panjang belum oversold.

| Langkah | Aturan |
| --- | --- |
| 1 | Bollinger %B di bawah 0 dan RSI 14 di bawah 25, di candle yang sama |
| 2 | Dalam 12 candle sesudahnya ada likuidasi tidak biasa (**short atau long**), saat SMI panjang tidak oversold |
| Stop / target / batas waktu | 3 ATR / 12 ATR / 12 jam |

| Ukuran | Nilai |
| --- | --- |
| Win rate / titik impas | 65% / 39% |
| Tanpa sinyal | −0,18R |
| Penurunan terdalam / kalah beruntun | 2,3R / 2 |
| Jarak stop median / rugi terburuk satu trade | 2,1% / −3,4% |
| Lama posisi median | 12 jam |
| Tanpa 3 trade terbaik | +0,25R (3 trade = 64% laba) |

**Remark: bukti lemah.**
- Bergantung pada sedikit trade: 3 trade memberi 64% laba.
- 12 trade yang terbuka bersamaan dengan long lain rata-rata +1,43R; 14 trade yang sendirian **−0,07R**.
- Target jarang kena (2 dari 26). Kebanyakan ditutup batas waktu.
- Perkiraan wajar ke depan: 0 sampai +0,1R per trade.

<details><summary>Aturan dalam bentuk EDGE</summary>

```json
{"side":"long","timeframe":"15m","tickers":["CRYPTO:HYPE"],
 "setup":{"within":12,"conditions":[
  {"indicator":"bollinger_pctb","output":"percent_b","op":"below","level":0},
  {"indicator":"rsi","op":"below","level":25}]},
 "conditions":[
  {"indicator":"dv_liquidations","output":"bar_s","op":"above","level":0.5,
   "or":[{"indicator":"dv_liquidations","output":"bar_l","op":"above","level":0.5}]},
  {"indicator":"alpha_smi_mtf","output":"smi3_os","op":"below","level":0.5}],
 "stop_atr":3,"target_atr":12,"hold_hours":12}
```
</details>

### 3.4 Long 1h dua sisi, versi longgar

Ide: sama dengan 3.2, tanpa syarat RSI dan dengan jendela lebih panjang, supaya contohnya lebih banyak.

| Langkah | Aturan |
| --- | --- |
| 1 | Dalam 13 candle ada keduanya: close di bawah pita bawah SMA Band (50, 1%) dan **short** dilikuidasi tidak biasa |
| 2 | Dalam 12 candle sesudahnya: candle hijau, SMI pendek ekstrem (overbought atau oversold), dan SMI panjang tidak oversold |
| Stop / target / batas waktu | 3 ATR / 9 ATR / 48 jam |

| Ukuran | Nilai |
| --- | --- |
| Win rate / titik impas | 58% / 40% |
| Tanpa sinyal | +0,01R |
| Penurunan terdalam / kalah beruntun | 6,4R / 6 |
| Jarak stop median / rugi terburuk satu trade | 4,5% / −12,3% |
| Lama posisi median | 48 jam |
| Tanpa 3 trade terbaik | +0,28R (3 trade = 38% laba) |

**Remark: bukti lemah, walau contohnya paling banyak.**
- Penurunan paling dalam dari keenam setup.
- 16 trade yang bersamaan dengan long lain rata-rata +1,01R; 39 lainnya hanya +0,19R.
- Versi longgar dari 3.2, jadi bukan bukti kedua.
- Perkiraan wajar ke depan: 0 sampai +0,15R per trade.

<details><summary>Aturan dalam bentuk EDGE</summary>

```json
{"side":"long","timeframe":"1h","tickers":["CRYPTO:HYPE"],
 "setup":{"within":12,"conditions":[
  {"indicator":"alpha_sma_band","output":"below_lower","op":"above","level":0.5,"within":13},
  {"indicator":"dv_liquidations","output":"bar_s","op":"above","level":0.5,"within":13}]},
 "conditions":[
  {"indicator":"price","output":"close","op":"above","than":{"indicator":"price","output":"open"}},
  {"indicator":"alpha_smi_mtf","output":"smi3_os","op":"below","level":0.5},
  {"indicator":"alpha_smi_mtf","output":"smi1_out","op":"above","level":0.5}],
 "stop_atr":3,"target_atr":9,"hold_hours":48}
```
</details>

### 3.5 Short 15m resistance V2 4h

Ide: harga di atas resistance 4h, ada likuidasi, lalu dorongannya melemah.

| Langkah | Aturan |
| --- | --- |
| 1 | Close di atas Keltner atas (20, 2) |
| 2 | Dalam 12 candle sesudahnya ada likuidasi tidak biasa (**short atau long**) |
| 3 | Dalam 12 candle sesudahnya harga turun menembus Keltner atas, sementara masih di atas resistance V2 timeframe **4h** |
| Stop / target / batas waktu | 4 ATR / 4,8 ATR / 48 jam |

| Ukuran | Nilai |
| --- | --- |
| Win rate / titik impas | 72% / 48% |
| Tanpa sinyal | −0,07R |
| Penurunan terdalam / kalah beruntun | 3,2R / 3 |
| Jarak stop median / rugi terburuk satu trade | 2,5% / −7,3% |
| Lama posisi median | 12 jam |
| Tanpa 3 trade terbaik | +0,42R (3 trade = 27% laba) |

**Remark: jangan dipakai.**
- Dalam persen harga, rugi rata-rata (−3,8%) lebih besar dari untung rata-rata (+3,0%). Di bawah win rate 56%, untungnya habis.
- Aturan yang sama untung di 1 dari 10 koin lain.
- EDGE menghitung 23 trade, mesin riset 25. Sebabnya belum ditemukan.
- Perkiraan wajar ke depan: sekitar 0R.

<details><summary>Aturan dalam bentuk EDGE</summary>

```json
{"side":"short","timeframe":"15m","tickers":["CRYPTO:HYPE"],
 "setup":[
  {"within":12,"conditions":[{"indicator":"keltner","output":"upper","op":"above","level":0}]},
  {"within":12,"conditions":[{"indicator":"dv_liquidations","output":"bar_s","op":"above","level":0.5,
   "or":[{"indicator":"dv_liquidations","output":"bar_l","op":"above","level":0.5}]}]}],
 "conditions":[
  {"indicator":"keltner","output":"upper","op":"crosses_below","level":0},
  {"indicator":"alpha_price_structure_v2","output":"swing_high","op":"above","level":0,"timeframe":"4h"}],
 "stop_atr":4,"target_atr":4.8,"hold_hours":48}
```
</details>

### 3.6 Short 1h resistance V2

Ide: harga menembus resistance dengan RSI tinggi, lalu **long** yang mengejarnya dilikuidasi.

| Langkah | Aturan |
| --- | --- |
| 1 | Close di atas resistance V2 dan RSI 14 di atas 65, di candle yang sama |
| 2 | Dalam 12 candle sesudahnya, **long** dilikuidasi tidak biasa |
| 3 | Dalam 12 candle sesudahnya: candle merah dan SMI panjang di bawah persentil 50 |
| Stop / target / batas waktu | 2,5 ATR / 3 ATR / 12 jam |

| Ukuran | Nilai |
| --- | --- |
| Win rate / titik impas | 80% / 23% |
| Tanpa sinyal | −0,07R |
| Penurunan terdalam / kalah beruntun | 0,2R / 1 |
| Jarak stop median / rugi terburuk satu trade | 3,6% / −1,3% |
| Lama posisi median | 12 jam |
| Tanpa 3 trade terbaik | +0,12R (3 trade = 80% laba) |

**Remark: jangan dipakai.**
- Hanya 10 trade. Win rate 80% dan profit factor 13 belum bisa dipercaya.
- Stop belum pernah kena, jadi rugi penuhnya belum pernah terlihat.
- Aturan yang sama untung di 3 dari 10 koin lain.
- Perkiraan wajar ke depan: sekitar 0R.

<details><summary>Aturan dalam bentuk EDGE</summary>

```json
{"side":"short","timeframe":"1h","tickers":["CRYPTO:HYPE"],
 "setup":[
  {"within":12,"conditions":[
   {"indicator":"alpha_price_structure_v2","output":"swing_high","op":"above","level":0},
   {"indicator":"rsi","op":"above","level":65}]},
  {"within":12,"conditions":[{"indicator":"dv_liquidations","output":"bar_l","op":"above","level":0.5}]}],
 "conditions":[
  {"indicator":"price","output":"close","op":"below","than":{"indicator":"price","output":"open"}},
  {"indicator":"alpha_smi_mtf","output":"smi3","compare":"percentile","op":"below","level":50}],
 "stop_atr":2.5,"target_atr":3,"hold_hours":12}
```
</details>

## 4. Apakah trade-nya menumpuk di waktu tertentu?

### 4.1 Metrik yang dipakai

Tidak ada satu angka yang menjawabnya. Trade bisa tersebar rata sementara untungnya menumpuk, jadi keduanya diukur terpisah.

| Metrik | Menjawab apa | Cara membacanya |
| --- | --- | --- |
| **Indeks penumpukan mingguan** (varians ÷ rata-rata jumlah trade per minggu) | Apakah trade datang bergerombol | Makin tinggi dari patokan acak, makin bergerombol |
| **30 hari tersibuk** (% trade) | Seberapa besar satu masa mendominasi | Dibanding patokan acak |
| **Jeda terpanjang** (hari) | Berapa lama strategi bisa diam | Dibanding patokan acak |
| **Episode** | Berapa kejadian pasar yang benar-benar berbeda | Makin dekat ke jumlah trade, makin bagus |
| **Bulan terbaik** (% laba) dan hasil tanpa bulan itu | Apakah untungnya datang dari satu masa saja | Di atas 50% berarti menumpuk |

**Patokan acak** = trade yang sama, dengan jumlah dan lama posisi yang sama, disebar acak di masa datanya sebanyak 5.000 kali. **p** = seberapa sering jadwal acak setidaknya sama menumpuknya; di bawah 0,05 berarti penumpukannya sulit dijelaskan oleh kebetulan.

### 4.2 Hasil

| Setup | Indeks mingguan (acak, p) | 30 hari tersibuk (acak, p) | Jeda terpanjang (acak, p) | Episode / trade | Laba dari bulan terbaik | Tanpa bulan itu | Kesimpulan |
| --- | --- | --- | --- | ---: | --- | ---: | --- |
| **Long 15m support V2** | 1,61 (0,82; 0,01) | 39% (33%; 0,15) | 16 hari (17; 0,57) | 19 / 33 | Sep, 27% | +0,67R | **Merata per bulan**, bergerombol dalam minggu |
| **Long 1h versi longgar** | 0,92 (0,63; 0,01) | 16% (16%; 0,53) | 38 hari (23; 0,02) | 39 / 55 | Jan, 28% | +0,33R | **Trade paling merata**, untungnya kurang merata |
| **Long 15m jual habis** | 1,02 (0,84; 0,20) | 38% (35%; 0,34) | 19 hari (20; 0,52) | 16 / 26 | Nov, **52%** | +0,43R | Trade merata, **untung menumpuk** |
| **Long 1h dua sisi** | 1,00 (0,80; 0,14) | 35% (20%; 0,01) | **107 hari** (53; <0,01) | 16 / 20 | Apr, 31% | +1,01R | **Menumpuk**, ada masa kosong panjang |
| **Short 15m resistance 4h** | 1,65 (0,77; <0,01) | 48% (36%; 0,02) | 36 hari (19; 0,01) | 16 / 25 | Des, 46% | +0,38R | **Menumpuk** |
| **Short 1h resistance V2** | 1,00 (1,00; 0,58) | 30% (30%; 0,81) | 98 hari (90; 0,38) | 9 / 10 | Jul, **57%** | +0,25R | Tidak bisa dinilai, hanya 10 trade |

### 4.3 Per bulan

Isi sel: jumlah trade / total R. Data 15m mulai Agustus.

| Setup | Jan | Feb | Mar | Apr | Mei | Jun | Jul | Agu | Sep | Okt | Nov | Des |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Long 15m support V2 |  |  |  |  |  |  |  | 3 / +5,5 | 10 / +5,8 | 10 / +4,7 | 4 / +1,4 | 6 / +3,8 |
| Long 1h dua sisi | 2 / +5,9 | 1 / +2,9 | 3 / −0,9 | 4 / +7,2 | – | – | – | 1 / −1,1 | – | 4 / +3,6 | 3 / +5,8 | 2 / −0,1 |
| Long 15m jual habis |  |  |  |  |  |  |  | 4 / +1,5 | 3 / +2,7 | 4 / +3,6 | 8 / +8,4 | 7 / 0,0 |
| Long 1h versi longgar | 3 / +6,6 | 5 / +4,1 | 4 / +1,5 | 6 / +2,2 | 6 / +1,4 | 4 / −2,1 | 6 / −2,5 | 4 / +5,7 | 3 / +0,5 | 2 / +2,8 | 6 / +2,7 | 6 / +0,6 |
| Short 15m resistance 4h |  |  |  |  |  |  |  | 9 / +1,3 | 7 / +3,3 | 1 / +1,2 | 1 / +1,1 | 7 / +5,8 |
| Short 1h resistance V2 | – | 1 / +0,2 | – | – | 3 / −0,1 | – | 3 / +2,3 | – | 1 / +0,3 | 1 / +1,1 | – | 1 / +0,2 |

Yang terlihat:

- **Long 15m support V2:** ada trade dan untung di kelima bulan. 16 dari 19 episode untung.
- **Long 1h versi longgar:** ada trade di setiap bulan, tetapi Juni dan Juli rugi. 24 dari 39 episode untung, dan satu episode memberi 25% laba.
- **Long 15m jual habis:** Desember punya 7 trade dengan hasil nol. Tanpa November, untungnya berkurang separuh.
- **Long 1h dua sisi:** Mei, Juni, Juli, dan September kosong. Dalam delapan bulan sisanya hanya lima yang untung.
- **Short 15m resistance 4h:** 64% trade ada di Agustus dan September; Oktober dan November masing-masing 1 trade.

### 4.4 Jam dan hari

Hanya untuk dilihat. **Jam dan hari tidak dipakai sebagai syarat masuk** (keputusan pengguna).

- Dari 12 uji jam dan hari, dua yang menonjol: **Long 15m jual habis** masuk 11 dari 26 kali antara 12.00 dan 16.00 UTC (p 0,01), dan **Long 15m support V2** masuk 10 dari 33 kali di hari Kamis (p 0,04).
- Dari 12 uji, satu yang di bawah 0,05 karena kebetulan itu wajar. Sepuluh sisanya merata.

### 4.5 Minggu yang ramai di semua setup

169 trade tersebar di 45 minggu. Minggu yang ramai tidak selalu untung:

| Minggu (2026) | Trade | Setup yang aktif | Total |
| --- | ---: | ---: | ---: |
| 12–18 Okt | 10 | 3 | −1,1R |
| 14–20 Des | 8 | 4 | +8,3R |
| 30 Nov–6 Des | 8 | 4 | +2,1R |
| 17–23 Agu | 8 | 2 | +3,2R |
| **26 Okt–1 Nov** | 7 | 5 | **+14,3R** |

## 5. Trade yang saling tumpang tindih

Isi sel: berapa trade di baris itu yang terbuka bersamaan dengan setup di kolom.

| Setup | Long 15m support V2 | Long 1h dua sisi | Long 15m jual habis | Long 1h versi longgar | Short 15m resistance 4h | Short 1h resistance V2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Long 15m support V2 (33) | – | 7 | 3 | 3 | 2 | 0 |
| Long 1h dua sisi (20) | 6 | – | 6 | 12 | 1 | 1 |
| Long 15m jual habis (26) | 3 | 6 | – | 8 | 0 | 0 |
| Long 1h versi longgar (55) | 3 | 14 | 7 | – | 9 | 5 |
| Short 15m resistance 4h (25) | 2 | 1 | 0 | 10 | – | 2 |
| Short 1h resistance V2 (10) | 0 | 1 | 0 | 6 | 2 | – |

| Setup | Bersamaan, searah | Bersamaan, lawan arah | Rata-rata saat ada long/short lain searah | Rata-rata selain itu |
| --- | ---: | ---: | ---: | ---: |
| Long 15m support V2 | 9 / 33 | 2 / 33 | +1,15R | +0,45R |
| Long 1h dua sisi | 16 / 20 | 1 / 20 | +1,23R | +0,92R |
| Long 15m jual habis | 12 / 26 | 0 / 26 | +1,43R | **−0,07R** |
| Long 1h versi longgar | 16 / 55 | 13 / 55 | +1,01R | +0,19R |
| Short 15m resistance 4h | 2 / 25 | 13 / 25 | +1,14R | +0,45R |
| Short 1h resistance V2 | 2 / 10 | 7 / 10 | +0,28R | +0,44R |

Menjalankan keempat long sekaligus memperbesar satu taruhan, bukan menyebar risiko.

## 6. Modal 100

Seluruh saldo dipakai di setiap trade, tanpa leverage, untung diputar lagi, biaya 0,2% sudah dipotong. Penurunan dihitung saat trade ditutup, jadi di tengah trade bisa lebih dalam.

| Setup | Masa trade | Modal akhir | Tanpa 3 trade terbaik | Penurunan terdalam | Risiko 1% per trade | Beli lalu tahan HYPE |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Long 1h versi longgar | 26 Jan–25 Des | 278 | 161 | 22% | 126 | 288 |
| Long 1h dua sisi | 21 Jan–10 Des | 217 | 144 | 8% | 126 | 300 |
| Long 15m jual habis | 6 Agu–30 Des | 142 | 114 | 6% | 117 | 118 |
| Long 15m support V2 | 10 Agu–22 Des | 130 | 118 | 6% | 123 | 121 |
| Short 15m resistance 4h | 13 Agu–29 Des | 129 | 110 | 16% | 113 | 116 |
| Short 1h resistance V2 | 6 Feb–10 Des | 112 | 104 | 1% | 104 | 185 |

Masanya berbeda, jadi setup 15m dan 1h tidak bisa dibandingkan langsung. Kedua long 1h kalah dari menahan HYPE, tetapi uangnya hanya di pasar 14% dan 25% dari waktu.

## 7. Seberapa mungkin ini kebetulan

Pencarian yang sama, dengan semua indikator, diulang pada sinyal yang waktunya digeser acak:

| Kelompok | Peluang waktu acak menghasilkan sekuat ini |
| --- | ---: |
| Long 15m | 12% |
| Long 1h | 17% |
| Short 1h | 51% |
| Short 15m | 67% |

- Pencarian sebenarnya lebih luas dari yang diulang, jadi angka itu masih terlalu optimis.
- Kenaikan HYPE tidak menjelaskan untung long: long tanpa sinyal rugi atau sekitar nol.
- Garis V2 berguna sebagai tempat masuk. Sebagai stop atau target, umumnya kalah dari kelipatan ATR.
- **Yang belum diuji:** data baru sesudah 30 Desember 2026, tanda balik yang lebih lambat dari 13 candle, dan biaya funding.

Untuk menilai ulang, tunggu sekitar 20 sinyal baru. Dengan laju di data lama itu sekitar 3 bulan untuk Long 15m support V2 dan hampir setahun untuk Long 1h dua sisi.

## 8. Syarat yang ditambahkan saat riset dan belum disetujui pengguna

| Syarat | Akibatnya |
| --- | --- |
| Tiap indikator diuji satu per satu pada sekitar 30 bentuk dasar, lalu hanya yang konsisten digabung 2–3 | Gabungan indikator yang lemah sendirian bisa terlewat |
| Tanda balik harus muncul dalam 3–13 candle | Pembalikan yang lebih lambat tidak dihitung |
| "Gagal jebol" = close di bawah support, lalu kembali di atasnya dalam 6 candle | Sentuhan tanpa tembus tidak dihitung |
| Likuidasi boleh dari sisi mana pun, tergantung setup | Tidak semua setup murni "short habis" atau "long habis" |
| Stop di bawah 0,2% dilebarkan; trade yang belum selesai di akhir data tidak dihitung; tidak masuk bila candle berikutnya hilang | Sinyal terakhir dan sinyal di lubang data bisa hilang |
| Jarak 48 jam sebagai batas satu episode, dan minggu serta 30 hari sebagai satuan sebaran waktu | Batas lain memberi jumlah episode yang berbeda |
| Modal 100 memakai seluruh saldo per trade | Dengan risiko 1% per trade hasilnya 104 sampai 126 |

## Lampiran · Daftar trade

Waktu masuk dalam UTC, tahun 2026, dan hasil bersih dalam R.

<details><summary>Long 15m support V2 (33 trade)</summary>

10 Agu 00.15 +1,76 · 25 Agu 22.15 +1,89 · 28 Agu 10.30 +1,82 · 1 Sep 20.00 −0,50 · 2 Sep 12.30 −1,19 · 8 Sep 14.30 +1,82 · 16 Sep 23.15 +1,87 · 20 Sep 04.00 +0,64 · 24 Sep 02.45 −1,18 · 24 Sep 05.00 +1,81 · 24 Sep 12.15 +1,84 · 28 Sep 16.15 −1,14 · 29 Sep 03.45 +1,81 · 14 Okt 13.45 −1,18 · 14 Okt 15.30 −1,14 · 15 Okt 02.45 −1,14 · 15 Okt 04.45 −1,14 · 15 Okt 14.15 +1,88 · 17 Okt 22.15 +0,93 · 18 Okt 21.45 +1,78 · 24 Okt 16.15 +1,14 · 26 Okt 05.00 +1,82 · 29 Okt 08.15 +1,75 · 2 Nov 08.45 −1,18 · 12 Nov 00.45 −1,14 · 12 Nov 15.00 +1,86 · 26 Nov 16.00 +1,85 · 5 Des 14.30 +0,61 · 14 Des 02.30 +1,82 · 15 Des 06.00 −1,14 · 15 Des 09.15 +1,86 · 21 Des 09.45 −1,15 · 22 Des 08.30 +1,82
</details>

<details><summary>Long 1h dua sisi (20 trade)</summary>

21 Jan 19.00 +2,95 · 30 Jan 08.00 +2,97 · 28 Feb 13.00 +2,94 · 23 Mar 13.00 +1,26 · 31 Mar 06.00 −1,09 · 31 Mar 11.00 −1,08 · 2 Apr 23.00 +2,90 · 12 Apr 15.00 +2,90 · 21 Apr 17.00 −1,08 · 21 Apr 21.00 +2,51 · 6 Agu 17.00 −1,10 · 14 Okt 22.00 −1,09 · 15 Okt 16.00 −1,07 · 24 Okt 17.00 +2,90 · 29 Okt 05.00 +2,90 · 15 Nov 04.00 −0,09 · 21 Nov 15.00 +2,95 · 25 Nov 19.00 +2,94 · 3 Des 21.00 −1,04 · 5 Des 03.00 +0,94
</details>

<details><summary>Long 15m jual habis (26 trade)</summary>

6 Agu 14.30 −0,30 · 7 Agu 17.30 +0,11 · 11 Agu 14.45 +0,33 · 30 Agu 23.45 +1,37 · 8 Sep 13.45 +2,58 · 10 Sep 16.45 −0,13 · 20 Sep 03.30 +0,21 · 8 Okt 12.30 −1,15 · 8 Okt 16.15 +0,84 · 9 Okt 21.45 +0,01 · 29 Okt 02.15 +3,86 · 4 Nov 03.00 +2,16 · 5 Nov 15.30 −1,08 · 18 Nov 16.30 +0,94 · 20 Nov 14.30 −1,08 · 20 Nov 15.30 −1,06 · 21 Nov 03.45 +2,10 · 25 Nov 14.45 +3,91 · 30 Nov 15.45 +2,51 · 3 Des 06.00 −1,06 · 3 Des 14.15 +0,63 · 10 Des 23.15 −1,10 · 18 Des 02.45 +1,63 · 28 Des 07.30 +0,49 · 29 Des 14.15 −1,18 · 29 Des 18.00 +0,55
</details>

<details><summary>Long 1h versi longgar (55 trade)</summary>

26 Jan 18.00 +2,96 · 27 Jan 12.00 +2,97 · 30 Jan 04.00 +0,69 · 1 Feb 05.00 −1,02 · 1 Feb 17.00 +2,98 · 6 Feb 02.00 −1,02 · 7 Feb 02.00 +0,20 · 28 Feb 13.00 +2,96 · 1 Mar 06.00 +0,84 · 4 Mar 09.00 −1,04 · 16 Mar 09.00 +1,44 · 24 Mar 08.00 +0,27 · 8 Apr 03.00 +1,15 · 12 Apr 03.00 +2,11 · 16 Apr 19.00 +0,05 · 21 Apr 17.00 +1,01 · 29 Apr 06.00 −1,07 · 29 Apr 15.00 −1,07 · 5 Mei 02.00 +0,39 · 14 Mei 17.00 −1,04 · 16 Mei 08.00 +1,43 · 22 Mei 22.00 +1,21 · 26 Mei 17.00 −1,03 · 26 Mei 23.00 +0,46 · 2 Jun 11.00 −1,03 · 18 Jun 00.00 −1,03 · 19 Jun 18.00 −0,70 · 25 Jun 15.00 +0,71 · 2 Jul 21.00 +1,28 · 6 Jul 01.00 −1,07 · 6 Jul 11.00 −1,07 · 9 Jul 18.00 −0,02 · 12 Jul 17.00 −1,09 · 14 Jul 17.00 −0,55 · 6 Agu 20.00 −1,07 · 15 Agu 20.00 +1,54 · 19 Agu 00.00 +2,92 · 20 Agu 03.00 +2,36 · 3 Sep 15.00 +0,43 · 11 Sep 14.00 −1,05 · 21 Sep 07.00 +1,12 · 29 Okt 05.00 +2,93 · 29 Okt 12.00 −0,15 · 4 Nov 21.00 −1,04 · 6 Nov 17.00 −0,64 · 21 Nov 15.00 +1,64 · 24 Nov 18.00 −1,04 · 25 Nov 20.00 +0,86 · 29 Nov 15.00 +2,95 · 3 Des 21.00 −1,02 · 5 Des 03.00 +0,56 · 15 Des 19.00 +0,45 · 18 Des 01.00 +1,42 · 22 Des 22.00 −1,05 · 23 Des 18.00 +0,27
</details>

<details><summary>Short 15m resistance 4h (25 trade)</summary>

13 Agu 15.00 +1,09 · 17 Agu 04.45 −1,14 · 17 Agu 11.30 +1,04 · 19 Agu 17.45 −1,06 · 19 Agu 22.30 −1,03 · 21 Agu 14.00 −1,04 · 22 Agu 04.45 +1,16 · 27 Agu 16.00 +1,14 · 29 Agu 17.00 +1,09 · 4 Sep 00.30 +1,13 · 6 Sep 06.00 −1,12 · 6 Sep 11.45 +1,10 · 18 Sep 13.15 −1,07 · 19 Sep 03.30 +1,11 · 21 Sep 10.00 +1,10 · 25 Sep 11.00 +1,09 · 29 Okt 17.30 +1,17 · 3 Nov 15.00 +1,14 · 9 Des 15.15 +1,15 · 17 Des 04.30 +1,12 · 20 Des 20.30 +1,12 · 22 Des 12.00 +1,11 · 22 Des 22.30 −0,86 · 27 Des 18.30 +1,07 · 29 Des 01.00 +1,08
</details>

<details><summary>Short 1h resistance V2 (10 trade)</summary>

6 Feb 07.00 +0,21 · 15 Mei 14.00 −0,08 · 24 Mei 17.00 +0,20 · 29 Mei 21.00 −0,25 · 15 Jul 19.00 +0,17 · 16 Jul 08.00 +1,11 · 28 Jul 00.00 +1,05 · 4 Sep 14.00 +0,33 · 12 Okt 16.00 +1,11 · 9 Des 22.00 +0,23
</details>
