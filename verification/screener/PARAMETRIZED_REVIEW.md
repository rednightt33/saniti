# Modul Screener baru: semua filter lama dengan pilihan tetap, ditambah Radar

Status: **usulan** (2026-12-24). Isi modul sudah ditentukan user; pembuatannya belum disetujui dan belum ada kode.

Keputusan user 2026-12-24: "semua filter yangsaat ini ada di OLD screener, harus ada di NEW screener, tapi bedanya yang new
screener parametrized." dan "Jadi NEW screener filter = OLD screener filter parameterized + Radar filter". Usulan 2026-12-23
yang meringkas semuanya menjadi 20 filter **batal**.

## 1. Kesimpulan

- Screener lama punya 200 filter. Semuanya ada di sini: **163 bisa dipakai** dengan 872 pilihan tetap, dan **37 tetap
  ditampilkan tetapi belum bisa dipilih** karena datanya belum ada (bagian 5).
- Ditambah **7 filter Radar** (bagian 4.11).
- Setiap pilihan sudah dihitung dengan data asli. Angka tebal adalah jumlah saham yang lolos.
- Hasilnya bisa dihitung sekali per data baru untuk semua user. Biaya server tidak ikut naik saat user bertambah.
- Aturan persis setiap pilihan ada di `param_catalog.json`.

## 2. Cara membaca angka

- **Data harga** sampai 2026-12-23, **data broker** sampai 2026-12-15 (enam hari bursa di belakang harga).
- **Universe**: saham biasa, harga >= Rp50, rata-rata nilai transaksi 20 hari >= Rp1 miliar: 267 saham pada 23 Desember,
  278 pada 15 Desember.
- Angka memakai setelan bawaan. Pilihan "Baru ..." memakai jendela 3 hari, kecuali tertulis lain.
- 23 Desember adalah pasar yang lemah, jadi pilihan arah turun lebih ramai dari biasanya.
- **Dari mana hitungannya**: 814 pilihan dijalankan lewat kode Screener lama (`apps/screener-worker`) dengan file data yang
  sedang terbit.
- **†** 46 pilihan yang arah atau bentuknya tidak ditawarkan Screener lama (misalnya "MACD di bawah signal"). Dihitung dengan
  rumus indikator yang sama. Pada 326 pilihan yang bisa dihitung lewat dua jalan, hasilnya sama persis; 6 pilihan I67 tidak
  bisa dibandingkan karena memakai tiga timeframe.
- **‡** 12 pilihan "Baru tembus" pada garis flow gagal di Screener lama (ERRORS M1123). Dihitung dengan harga dipotong pada
  tanggal data broker.

## 3. Cara kerja filter

Satu filter = **satu pilihan** + **setelan** dari menu tetap. Tidak ada kotak angka.

| Menu | Isi | Dipakai oleh |
|---|---|---|
| Terjadi dalam | Hari ini · 3 · 5 · 10 · 20 hari | Semua pilihan "Baru ..." |
| Timeframe | Harian · 4 jam · 1 jam · 15 menit · 5 menit | Semua indikator harga, EDGE harga dan candlestick (99 filter) |
| Periode | Daftar pendek per indikator, misalnya SMA 5 · 10 · 20 · 50 · 100 · 150 · 200 | Indikator yang punya periode |
| Jendela | 1 · 5 · 10 · 20 hari (sebagian sampai 40) | Flow |
| Siapa | Top 1 / 3 / 5 pembeli, Asing, Domestik, atau 1 broker pilihan | Flow |
| Investor, Papan | Semua / Asing / Domestik; Reguler / Semua | Flow |

**Filter yang butuh input khusus:**

- **Broker tertentu**: user memilih satu dari 112 broker di daftar. Untuk dua broker, filter yang sama ditambahkan dua kali.
- **"Sejak kapan"** (FL18, FL19, FL20, FL44, FL45): menu 10 · 20 · 40 · 59 hari lalu. Screener lama juga menghitung dari
  jumlah hari, bukan tanggal.
- FL18, FL19, FL20, FL23, FL44 dan FL45 hanya untuk admin di Screener lama; di sini mengikuti hak yang sama.

**Yang bebas dan tetap ada**: menggabungkan filter dengan Semua / Salah satu / Minimal N terpenuhi, daftar saham sendiri, dan
mengecualikan sektor, indeks atau grup. Semuanya bekerja di browser.

## 4. Semua filter dan pilihannya

### 4.1 Saringan dasar: saham mana yang dilihat (9 filter)

| Filter | Pilihan (jumlah saham yang lolos) | Setelan |
|---|---|---|
| Harga | &lt;Rp200 **86** · Rp200 s.d. 500 **61** · Rp500 s.d. 1.000 **34** · Rp1.000 s.d. 5.000 **71** · >Rp5.000 **19** | Bisa pilih lebih dari satu |
| Perubahan 1 hari | Naik >2% **32** · Naik >5% **15** · Naik >10% **6** · Turun >2% **48** · Turun >5% **16** · Turun >10% **0** | - |
| Nilai transaksi rata-rata 20 hari | ≥Rp5 miliar **138** · ≥Rp10 miliar **95** · ≥Rp20 miliar **64** · ≥Rp50 miliar **26** · ≥Rp100 miliar **15**<br>_Bawaan ≥Rp1 miliar, sama seperti sekarang._ | - |
| Lama riwayat harga | Baru IPO (&lt;6 bulan) **6** · &lt;1 tahun **7** · ≥1 tahun **264** · ≥3 tahun **240** | - |
| Sektor | _11 sektor IDX (Energy, Financials, Basic Materials, …); bisa pilih beberapa, atau dikecualikan_ | - |
| Industri | _Daftar industri di dalam sektor yang dipilih_ | - |
| Grup konglomerasi | _29 grup (Salim, Danantara, Djarum, Prajogo Pangestu, …)_ | - |
| Anggota indeks | _33 indeks (LQ45, IDX30, IDX80, KOMPAS100, JII, ISSI, …)_ | - |
| Kapitalisasi pasar | Mikro (&lt;Rp500 miliar) **47** · Kecil (Rp500 miliar s.d. 5 triliun) **81** · Menengah (Rp5 s.d. 25 triliun) **78** · Besar (Rp25 s.d. 100 triliun) **46** · Raksasa (>Rp100 triliun) **10** | Bisa pilih lebih dari satu |

### 4.2 Tren (12 filter)

| Filter | Pilihan (jumlah saham yang lolos) | Setelan |
|---|---|---|
| I01 SMA | Harga di atas garis **57** · Harga di bawah garis **214** · Baru tembus ke atas **35** · Baru tembus ke bawah **40** · Dekat garis (±2%) **62** · Jauh di atas (>10%) **10** · Jauh di bawah (>10%) **48** · Garis sedang naik **92** · SMA 20 di atas SMA 50 **114** · SMA 50 di atas SMA 200 **62** · Death cross (50 turun menembus 200, ≤20 hari) **31** | Periode: 5 · 10 · 20 · 50 · 100 · 150 · 200<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I02 EMA | Harga di atas garis **76** · Harga di bawah garis **195** · Baru tembus ke atas **42** · Baru tembus ke bawah **32** · Dekat garis (±2%) **62** · Jauh di atas (>10%) **9** · Jauh di bawah (>10%) **36** · Garis sedang naik **60** · EMA 20 di atas EMA 50 **60** · EMA 50 di atas EMA 200 **62** | Periode: 5 · 10 · 20 · 50 · 100 · 200<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I03 WMA | Harga di atas garis **67** · Harga di bawah garis **204** · Baru tembus ke atas **44** · Baru tembus ke bawah **39** · Dekat garis (±2%) **82** · Jauh di atas (>10%) **9** · Jauh di bawah (>10%) **35** · Garis sedang naik **57** | Periode: 10 · 20 · 50<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I04 HMA (Hull) | Harga di atas garis **146** · Harga di bawah garis **125** · Baru tembus ke atas **86** · Baru tembus ke bawah **144** · Dekat garis (±2%) **189** · Jauh di atas (>10%) **3** · Jauh di bawah (>10%) **1** · Garis sedang naik **124** | Periode: 9 · 21 · 55<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I05 KAMA | Harga di atas garis **78** · Harga di bawah garis **193** · Baru tembus ke atas **61** · Baru tembus ke bawah **50** · Dekat garis (±2%) **97** · Jauh di atas (>10%) **13** · Jauh di bawah (>10%) **14** · Garis sedang naik **51** | Periode: 10 · 20<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I06 MACD | MACD di atas signal **96** · MACD di bawah signal **175** † · Baru cross ke atas signal **30** · Baru cross ke bawah signal **19** · MACD di atas nol **65** · MACD di bawah nol **206** · Baru naik melewati nol **4** · Histogram membesar **165**<br>_Setelan standar 12/26/9._ | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I07 DMI / ADX | Tanpa tren (ADX &lt;20) **111** · Ada tren (ADX >25) **104** · Tren sangat kuat (ADX >40) **30** · +DI di atas −DI (pembeli dominan) **124** · −DI di atas +DI (penjual dominan) **147** † · Baru berbalik: +DI cross ke atas −DI **34** · Baru berbalik: +DI cross ke bawah −DI **16** †<br>_Arah dan kekuatan bisa dipilih bersamaan (ADX >25 dan +DI di atas −DI)._ | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I08 Aroon | Tren naik kuat (Up >70, Down &lt;30) **36** · Tren turun kuat (Down >70) **179** † · Up di atas Down **48** · Baru cross ke atas **13** · Baru cross ke bawah **27** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I09 Supertrend | Naik **89** · Turun **182** † · Baru berbalik naik **4** · Baru berbalik turun **8** · Dekat garis (≤3%, stop dekat) **12** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari<br>Kepekaan: 10/3 · 7/3 · 10/2 |
| I10 Donchian Channel | Menyentuh tertinggi periode ini **3** † · Dekat batas atas (≤3%) **27** † · Di atas garis tengah **60** · Di bawah garis tengah **206** † · Baru naik melewati garis tengah **33** † · Dekat batas bawah (≤3%) **104** † · Menyentuh terendah periode ini **9** † | Periode: 20 · 55<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I11 Keltner Channel | Di atas pita atas **9** · Baru tembus pita atas **8** · Dekat pita atas (≤2%) **7** † · Di atas garis tengah **76** · Di bawah garis tengah **195** † · Dekat pita bawah (≤2%) **33** † · Di bawah pita bawah **21** · Baru tembus pita bawah **13** · Baru masuk lagi dari bawah **26** † | Periode: 20<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I12 Parabolic SAR | Naik (titik di bawah harga) **66** · Turun (titik di atas harga) **205** † · Baru berbalik naik **35** · Baru berbalik turun **14** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |

### 4.3 Momentum (14 filter)

| Filter | Pilihan (jumlah saham yang lolos) | Setelan |
|---|---|---|
| I13 RSI | Sangat jenuh jual (&lt;20) **4** · Jenuh jual (&lt;30) **19** · Netral (30 s.d. 70) **243** · Kuat sehat (50 s.d. 70) **64** · Lemah (30 s.d. 50) **179** · Jenuh beli (>70) **9** · Sangat jenuh beli (>80) **3** · Baru keluar dari jenuh jual (naik lewat 30) **21** · Baru keluar dari jenuh beli (turun lewat 70) **3** · Di atas 50 (momentum naik) **73** · Baru naik lewat 50 **32** · Baru cross ke atas rata-ratanya (MA 14) **70** | Periode: 7 · 14 · 21<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I14 Stochastic RSI | Jenuh jual (&lt;20) **110** · Netral (20 s.d. 80) **129** · Jenuh beli (>80) **32** · %K di atas %D **156** · Baru cross ke atas **88** · Baru cross ke bawah **80** · Baru keluar dari jenuh jual (naik lewat 20) **95** · Baru keluar dari jenuh beli (turun lewat 80) **8** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I15 Stochastic | Jenuh jual (&lt;20) **136** · Netral (20 s.d. 80) **120** · Jenuh beli (>80) **15** · %K di atas %D **156** · Baru cross ke atas **113** · Baru cross ke bawah **75** · Baru keluar dari jenuh jual (naik lewat 20) **57** · Baru keluar dari jenuh beli (turun lewat 80) **5** | Setelan: 14/3/3 · 5/3/3<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I16 Williams %R | Jenuh jual (&lt;-80) **136** · Netral (-80 s.d. -20) **114** · Jenuh beli (>-20) **21** · Baru keluar dari jenuh jual (naik lewat -80) **65** · Baru keluar dari jenuh beli (turun lewat -20) **15** · Di atas -50 (momentum naik) **60** · Baru naik lewat -50 **38** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I17 ROC (perubahan harga %) | Positif (di atas nol) **53** · Negatif (di bawah nol) **212** · Baru naik lewat nol **37** · Baru turun lewat nol **32** · Naik >5% **23** · Naik >10% **13** · Naik >20% **8** · Turun >5% **145** · Turun >10% **76** · Turun >20% **19** | Periode: 1 hari · 5 · 9 · 21 · 63 · 126 · 252<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I18 Momentum | Positif (di atas nol) **66** · Negatif (di bawah nol) **199** · Baru naik lewat nol **44** · Baru turun lewat nol **23** · Tinggi untuk saham itu (persentil 60 hari >80) **34** · Rendah untuk saham itu (persentil 60 hari &lt;20) **25**<br>_Satuannya rupiah, jadi "besar/kecil" diukur terhadap riwayat saham itu sendiri._ | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I19 CCI | Sangat jenuh jual (&lt;-200) **2** · Jenuh jual (&lt;-100) **69** · Netral (-100 s.d. 100) **179** · Jenuh beli (>100) **23** · Sangat jenuh beli (>200) **2** · Baru keluar dari jenuh jual (naik lewat -100) **79** · Baru keluar dari jenuh beli (turun lewat 100) **13** · Di atas 0 (momentum naik) **61** · Baru naik lewat 0 **29** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I20 CMO | Jenuh jual (&lt;-50) **95** · Netral (-50 s.d. 50) **170** · Jenuh beli (>50) **6** · Baru keluar dari jenuh jual (naik lewat -50) **31** · Baru keluar dari jenuh beli (turun lewat 50) **5** · Di atas 0 (momentum naik) **47** · Baru naik lewat 0 **22** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I21 TSI | Di atas signal **77** · Di bawah signal **194** † · Baru cross ke atas signal **37** · Baru cross ke bawah signal **21** · Di atas nol **65** · Di bawah nol **206** · Baru naik lewat nol **4** · Jenuh jual (&lt;−25) **61** · Jenuh beli (>25) **14** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I22 TRIX | Positif (di atas nol) **77** · Negatif (di bawah nol) **194** · Baru naik lewat nol **3** · Baru turun lewat nol **20** · Sedang naik **80** · Sedang turun **191** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I23 Ultimate Oscillator | Jenuh jual (&lt;30) **55** · Netral (30 s.d. 70) **209** · Jenuh beli (>70) **7** · Baru keluar dari jenuh jual (naik lewat 30) **31** · Baru keluar dari jenuh beli (turun lewat 70) **4** · Di atas 50 (momentum naik) **61** · Baru naik lewat 50 **21** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I24 Awesome Oscillator | Positif (di atas nol) **66** · Negatif (di bawah nol) **205** · Baru naik lewat nol **7** · Baru turun lewat nol **18** · Batang membesar (naik) **164** · Batang mengecil (turun) **107** · Tinggi untuk saham itu (persentil 60 hari >80) **53** · Rendah untuk saham itu (persentil 60 hari &lt;20) **35**<br>_Satuannya rupiah._ | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I25 PPO | Di atas signal **82** · Di bawah signal **189** † · Baru cross ke atas signal **27** · Baru cross ke bawah signal **21** · Di atas nol **65** · Di bawah nol **206** · Baru naik lewat nol **4** · PPO >5% (jauh di atas) **12** · PPO &lt;−5% (jauh di bawah) **52** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I26 Balance of Power | Pembeli kuat hari ini (>0,5) **24** · Pembeli unggul (>0) **73** · Penjual unggul (&lt;0) **148** · Penjual kuat hari ini (&lt;−0,5) **54** · Rata-rata 14 hari positif **30** † · Rata-rata 14 hari kuat (>0,2) **5** † · Rata-rata 14 hari lemah (&lt;−0,2) **142** † | - |

### 4.4 Volatilitas (8 filter)

| Filter | Pilihan (jumlah saham yang lolos) | Setelan |
|---|---|---|
| I27 Bollinger Bands | Di atas pita atas **6** · Baru tembus pita atas **7** · Dekat pita atas (≤2%) **16** † · Di atas garis tengah **57** · Di bawah garis tengah **214** † · Dekat pita bawah (≤2%) **33** † · Di bawah pita bawah **10** · Baru tembus pita bawah **16** · Baru masuk lagi dari bawah **30** † | Periode: 20 · 50<br>Lebar: 2 · 2,5 · 3 SD<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I28 Bollinger %B | Di bawah pita (&lt;0) **10** · Dekat pita bawah (0 s.d. 0,2) **85** · Tengah (0,2 s.d. 0,8) **152** · Dekat pita atas (0,8 s.d. 1) **18** · Di atas pita (>1) **6** · Baru naik lewat 0 (masuk lagi) **30** · Baru naik lewat 0,5 **36** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I29 Bollinger Band Width | Sangat sempit (&lt;5%) **11** · Sempit (&lt;10%) **44** · Normal (10 s.d. 30%) **149** · Lebar (>30%) **78** · Tersempit untuk saham itu (persentil 120 hari &lt;10) **28** · Mulai melebar (5 hari terakhir) **107** | - |
| I30 ATR | Tinggi untuk saham itu (persentil 120 hari >80) **16** · Rendah untuk saham itu (persentil 120 hari &lt;20) **149** · Sedang naik (5 hari >10%) **16** · Sedang turun (5 hari >10%) **101**<br>_Satuannya rupiah, jadi diukur terhadap harga atau riwayat saham itu sendiri._ | - |
| I31 ATR % (NATR) | Tenang (&lt;2%) **10** · Rendah (2 s.d. 3%) **37** · Sedang (3 s.d. 6%) **105** · Liar (6 s.d. 8%) **49** · Sangat liar (>8%) **70** | - |
| I32 Standard Deviation | Tinggi untuk saham itu (persentil 120 hari >80) **30** · Rendah untuk saham itu (persentil 120 hari &lt;20) **71** · Sedang naik (5 hari >10%) **125** · Sedang turun (5 hari >10%) **75**<br>_Satuannya rupiah, jadi diukur terhadap harga atau riwayat saham itu sendiri._ | - |
| I33 Historical Volatility | Rendah (&lt;30%) **79** · Sedang (30 s.d. 60%) **112** · Tinggi (60 s.d. 100%) **57** · Sangat tinggi (>100%) **23** · Rendah untuk saham itu (persentil 120 hari &lt;20) **102** · Tinggi untuk saham itu (persentil 120 hari >80) **24** | Periode: 20 · 60 |
| I34 Average Day Range | Tinggi untuk saham itu (persentil 120 hari >80) **16** · Rendah untuk saham itu (persentil 120 hari &lt;20) **143** · Sedang naik (5 hari >10%) **31** · Sedang turun (5 hari >10%) **100**<br>_Satuannya rupiah, jadi diukur terhadap harga atau riwayat saham itu sendiri._ | - |

### 4.5 Volume (7 filter)

| Filter | Pilihan (jumlah saham yang lolos) | Setelan |
|---|---|---|
| I35 Volume SMA | Volume di atas rata-rata **60** · Volume di bawah rata-rata **211** † · Volume baru melewati rata-rata **77** · Volume ≥2x rata-rata **21** · Volume ≤½ rata-rata (sepi) **115** · Rata-rata volume sedang naik **47** | Periode: 10 · 20 · 50<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I36 Volume EMA | Volume di atas rata-rata **62** · Volume di bawah rata-rata **209** † · Volume baru melewati rata-rata **88** · Volume ≥2x rata-rata **20** · Volume ≤½ rata-rata (sepi) **117** · Rata-rata volume sedang naik **40** | Periode: 10 · 20 · 50<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I37 Relative Volume | Sepi (&lt;0,5x) **112** · Di atas biasa (>1x) **60** · Ramai (>1,5x) **32** · Sangat ramai (>2x) **21** · Meledak (>3x) **5** · Ekstrem (>5x) **2** | Periode: 10 · 20 · 50 |
| I38 PVO | Di atas signal **92** · Di bawah signal **179** † · Baru cross ke atas signal **45** · Baru cross ke bawah signal **39** · Di atas nol **50** · Di bawah nol **221** · Baru naik lewat nol **18** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I39 Volume ROC | Naik >50% **73** · Naik >100% **47** · Naik >200% **23** · Turun >50% **88** | Periode: 10 · 20 |
| Volume dibanding rata-rata 20 hari | Sepi (&lt;0,5x) **115** · >1,5x **36** · >2x **21** · >3x **7** · >5x **3** | - |
| Volume spike | >1,5x rata-rata **36** · >2x rata-rata **21** · >3x rata-rata **7** · >5x rata-rata **3** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |

### 4.6 Harga dan volume (14 filter)

| Filter | Pilihan (jumlah saham yang lolos) | Setelan |
|---|---|---|
| I40 OBV | Di atas rata-rata 20 hari **109** · Di bawah rata-rata 20 hari **162** † · Baru cross ke atas rata-rata **30** · Baru cross ke bawah rata-rata **37** † · Cetak tertinggi 20 hari **35** · Cetak tertinggi 60 hari **24**<br>_Angka mutlaknya tergantung awal riwayat, jadi hanya arahnya yang dipakai (sama seperti di Screener lama)._ | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I41 PVT | Di atas rata-rata 20 hari **132** · Di bawah rata-rata 20 hari **139** † · Baru cross ke atas rata-rata **21** · Baru cross ke bawah rata-rata **27** † · Cetak tertinggi 20 hari **35** · Cetak tertinggi 60 hari **22**<br>_Angka mutlaknya tergantung awal riwayat, jadi hanya arahnya yang dipakai (sama seperti di Screener lama)._ | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I42 VWMA | Harga di atas garis **51** · Harga di bawah garis **220** · Baru tembus ke atas **35** · Baru tembus ke bawah **34** · Dekat garis (±2%) **53** · Jauh di atas (>10%) **10** · Jauh di bawah (>10%) **80** · Garis sedang naik **99** | Periode: 10 · 20 · 50<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I43 VWAP | Harga di atas VWAP **53** · Harga di bawah VWAP **218** † · Baru tembus ke atas **38** † · Baru tembus ke bawah **31** † · Dekat VWAP (±2%) **57** · Di atas pita atas (1 SD) **24** · Di bawah pita bawah (1 SD) **152** | Dihitung sejak awal: Minggu · Bulan · Kuartal · Tahun<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I44 Accumulation/Distribution | Di atas rata-rata 20 hari **71** · Di bawah rata-rata 20 hari **200** † · Baru cross ke atas rata-rata **26** · Baru cross ke bawah rata-rata **31** † · Cetak tertinggi 20 hari **32** · Cetak tertinggi 60 hari **22**<br>_Angka mutlaknya tergantung awal riwayat, jadi hanya arahnya yang dipakai (sama seperti di Screener lama)._ | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I45 Chaikin Money Flow | Akumulasi kuat (>0,2) **30** · Akumulasi (>0,05) **65** · Netral (−0,05 s.d. 0,05) **45** · Distribusi (&lt;−0,05) **161** · Distribusi kuat (&lt;−0,2) **97** · Baru naik lewat nol **23** · Baru turun lewat nol **23** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I46 Chaikin Oscillator | Positif (di atas nol) **73** · Negatif (di bawah nol) **198** · Baru naik lewat nol **20** · Baru turun lewat nol **21** · Tinggi untuk saham itu (persentil 60 hari >80) **29** · Rendah untuk saham itu (persentil 60 hari &lt;20) **59** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I47 Money Flow Index | Sangat jenuh jual (&lt;10) **17** · Jenuh jual (&lt;20) **56** · Netral (20 s.d. 80) **198** · Jenuh beli (>80) **17** · Sangat jenuh beli (>90) **8** · Baru keluar dari jenuh jual (naik lewat 20) **22** · Baru keluar dari jenuh beli (turun lewat 80) **19** · Di atas 50 (momentum naik) **103** · Baru naik lewat 50 **25** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I48 Elder's Force Index | Positif (di atas nol) **141** · Negatif (di bawah nol) **130** · Baru naik lewat nol **30** · Baru turun lewat nol **23** · Tinggi untuk saham itu (persentil 60 hari >80) **42** · Rendah untuk saham itu (persentil 60 hari &lt;20) **34** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I49 Ease of Movement | Positif (di atas nol) **42** · Negatif (di bawah nol) **229** · Baru naik lewat nol **12** · Baru turun lewat nol **21** · Tinggi untuk saham itu (persentil 60 hari >80) **29** · Rendah untuk saham itu (persentil 60 hari &lt;20) **74** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I50 Negative Volume Index | Di atas rata-rata 20 hari **66** · Di bawah rata-rata 20 hari **205** † · Baru cross ke atas rata-rata **33** · Baru cross ke bawah rata-rata **19** † · Cetak tertinggi 20 hari **21** · Cetak tertinggi 60 hari **9**<br>_Angka mutlaknya tergantung awal riwayat, jadi hanya arahnya yang dipakai (sama seperti di Screener lama)._ | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I51 Positive Volume Index | Di atas rata-rata 20 hari **115** · Di bawah rata-rata 20 hari **156** † · Baru cross ke atas rata-rata **18** · Baru cross ke bawah rata-rata **29** † · Cetak tertinggi 20 hari **38** · Cetak tertinggi 60 hari **22**<br>_Angka mutlaknya tergantung awal riwayat, jadi hanya arahnya yang dipakai (sama seperti di Screener lama)._ | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I52 Klinger Oscillator | Di atas signal **123** · Di bawah signal **148** † · Baru cross ke atas signal **69** · Baru cross ke bawah signal **28** · Di atas nol **113** · Di bawah nol **158** · Baru naik lewat nol **26** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I53 Market Facilitation Index (BW) | Tinggi untuk saham itu (persentil 60 hari >80) **74** · Rendah untuk saham itu (persentil 60 hari &lt;20) **44** · Naik dibanding kemarin **123** · Turun dibanding kemarin **148** | - |

### 4.7 Sinyal harga siap pakai (12 filter)

| Filter | Pilihan (jumlah saham yang lolos) | Setelan |
|---|---|---|
| Jarak dari tertinggi 52 minggu | Di puncak (≤3%) **3** · ≤5% di bawah **4** · ≤10% di bawah **15** · ≤20% di bawah **35** · >30% di bawah **202** · >50% di bawah **147** | Periode: 20 hari · 3 bulan · 52 minggu |
| Jarak dari terendah 52 minggu | ≤5% di atas (dekat dasar) **38** · ≤10% di atas **76** · ≥30% di atas **100** · ≥50% di atas **59** · ≥100% di atas (sudah 2x) **24** | Periode: 20 hari · 3 bulan · 52 minggu |
| Kekuatan relatif terhadap IHSG | Mengalahkan IHSG (>0) **108** · Unggul >10 poin **72** · Unggul >20 poin **48** · Tertinggal >10 poin **115** · Tertinggal >20 poin **81** | Periode: 1 · 3 · 6 · 12 bulan |
| Peringkat kenaikan harga | 10% teratas **38** · 20% teratas **69** · 30% teratas **97** · 20% terbawah **52** · 10% terbawah **34** | Periode: 1 · 3 · 6 · 12 bulan |
| Breakout (tembus tertinggi) | Tertinggi 20 hari **10** · Tertinggi 3 bulan (60) **4** · Tertinggi 6 bulan (120) **3** · Tertinggi 52 minggu **2** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| Breakdown (tembus terendah) | Terendah 20 hari **35** · Terendah 3 bulan (60) **16** · Terendah 52 minggu **7** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| Golden cross (MA cross) | 5 menembus 20 **14** · 20 menembus 50 **87** · 50 menembus 200 **8** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| MACD bullish divergence | ≤3 hari **27** · ≤5 hari **58** · ≤10 hari **70** · ≤20 hari **104** | - |
| Bollinger squeeze | Sedang menyempit **3** · Menyempit ≤5 hari lalu **8** · Menyempit ≤15 hari lalu **40** | Terhadap: 60 · 120 hari |
| Stochastic cross di area jenuh jual | Di bawah 20 **77** · Di bawah 25 **86** · Di bawah 30 **90** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| Rekor tertinggi baru | Harga 20 hari **21** · Volume 20 hari **18** · OBV 20 hari **35** · PVT 20 hari **35** · A/D 20 hari **32** · NVI 20 hari **21** · PVI 20 hari **38** | Periode: 20 · 60 · 252 hari<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| Volume naik, harga diam | Longgar (volume 1,3x; gerak ≤4%) **16** · Standar (1,5x; ≤3%) **10** · Ketat (2x; ≤2%) **3** | - |

### 4.8 EDGE (14 filter)

| Filter | Pilihan (jumlah saham yang lolos) | Setelan |
|---|---|---|
| I54 EDGE Volatile | Baru keluar dari pita atas **3** · Baru keluar dari pita bawah **1** · Sedang di luar pita (atas atau bawah) **8** · Baru masuk lagi dari atas (mulai dingin) **2** · Baru masuk lagi dari bawah (mulai pulih) **2** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I55 Inside Bar | Inside bar terbentuk hari ini **85** · Tembus ke atas inside bar **26** · Tembus ke bawah inside bar **46** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I56 EDGE Price Action BUY | Tembus level 1 ke atas **69** · Tembus level A ke atas **41** · Tembus level B ke atas **24** · Harga dekat level A (±2%) **52** · Harga dekat level B (±2%) **26** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I57 EDGE Price Action SELL | Tembus level 1 ke bawah **15** · Tembus level A ke bawah **22** · Tembus level B ke bawah **19** · Harga dekat level A (±2%) **48** · Harga dekat level B (±2%) **47** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I58 EDGE KAMA | Sinyal long baru **6** · Sinyal short baru **2** · Warna hijau (tren naik) **51** · Hijau atau kuning-hijau **64** · Kuning (peralihan) **21** · Merah atau oranye (tren turun) **186** · Harga di atas KAMA **80** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I59 EDGE Extract | Sinyal bull baru **14** · Sinyal bear baru **2** · Sedang positif **63** † · Sedang negatif **208** † · Di atas batas ekstrem atas **3** † · Di bawah batas ekstrem bawah **7** † | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I60 EDGE Divergence | Divergence bullish baru **5** · Divergence bearish baru **1** · Buy A baru **1** · Harga di atas swing high **17** · Harga di bawah swing low **114** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I61 EDGE Price Structure | Tembus swing high **3** · Struktur bullish (HH + HL) **58** · Struktur campuran **99** · Struktur bearish (LH + LL) **109** · Higher low (HL) terakhir **91** · Dekat swing low (≤3% di atasnya) **28** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I62 EDGE Block Money | Spike blok baru **9** · Spike FA (di atas 3x rata-rata) **19** · Spike volume (z-score >2) **9** · FA di atas 2x rata-ratanya **21** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I63 EDGE Stochastic | Baru naik keluar dari jenuh jual **3** · Baru turun keluar dari jenuh beli **2** · Sedang jenuh jual **14** · Sedang jenuh beli **8** · Garis cross ke atas di area jenuh jual **6** · Garis cross ke bawah di area jenuh beli **2** · Pullback selesai, naik lagi **3** · Pantulan selesai, turun lagi **3** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I64 EDGE Price Structure V2 | Tembus swing high **0** · Tembus swing low **2** · Swing low baru terkonfirmasi **4** · Swing high baru terkonfirmasi **22** · Dekat swing high (≤3% di bawah) **7** · Dekat swing low (≤3% di atas) **8** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I65 EDGE SMA Band | Di atas pita **72** · Di dalam pita **18** · Di bawah pita **181** · Baru keluar ke atas **24** · Baru keluar ke bawah **11** · Baru masuk lagi dari bawah **11** · Baru masuk lagi dari atas **13** | SMA: 20 · 50 · 200<br>Lebar pita: 1% · 2% · 3%<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I66 EDGE ATR Score | Rendah (&lt;30, tenang) **40** · Sedang (30 s.d. 70) **145** · Tinggi (>70, liar) **86** · Baru naik lewat 70 **38** · Baru turun lewat 30 **9** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| I67 EDGE SMI MTF | 1 jam dan 4 jam sama-sama jenuh jual **44** · 1 jam dan 4 jam sama-sama jenuh beli **19** · Tiga timeframe jenuh jual **39** · Tiga timeframe jenuh beli **9** · Cross ke atas di area jenuh jual **21** · Cross ke bawah di area jenuh beli **14** | Kombinasi: 1 jam + 4 jam + harian · 15 menit + 1 jam + 4 jam<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |

### 4.9 Pola candlestick (20 filter)

| Filter | Pilihan (jumlah saham yang lolos) | Setelan |
|---|---|---|
| Hammer | Hari ini **5** · ≤3 hari **17** · ≤5 hari **24** · ≤10 hari **47** | - |
| Hanging Man | Hari ini **4** · ≤3 hari **11** · ≤5 hari **13** · ≤10 hari **20** | - |
| Inverted Hammer | Hari ini **20** · ≤3 hari **34** · ≤5 hari **65** · ≤10 hari **87** | - |
| Shooting Star | Hari ini **3** · ≤3 hari **6** · ≤5 hari **7** · ≤10 hari **15** | - |
| Dragonfly Doji | Hari ini **5** · ≤3 hari **12** · ≤5 hari **14** · ≤10 hari **23** | - |
| Gravestone Doji | Hari ini **8** · ≤3 hari **12** · ≤5 hari **20** · ≤10 hari **29** | - |
| Bullish Marubozu | Hari ini **2** · ≤3 hari **8** · ≤5 hari **25** · ≤10 hari **38** | - |
| Bearish Marubozu | Hari ini **8** · ≤3 hari **26** · ≤5 hari **46** · ≤10 hari **101** | - |
| Bullish Engulfing | Hari ini **7** · ≤3 hari **22** · ≤5 hari **48** · ≤10 hari **80** | - |
| Bearish Engulfing | Hari ini **14** · ≤3 hari **41** · ≤5 hari **64** · ≤10 hari **125** | - |
| Bullish Harami | Hari ini **21** · ≤3 hari **51** · ≤5 hari **85** · ≤10 hari **159** | - |
| Bearish Harami | Hari ini **5** · ≤3 hari **30** · ≤5 hari **40** · ≤10 hari **78** | - |
| Piercing Line | Hari ini **0** · ≤3 hari **0** · ≤5 hari **1** · ≤10 hari **14** | - |
| Dark Cloud Cover | Hari ini **5** · ≤3 hari **8** · ≤5 hari **11** · ≤10 hari **17** | - |
| Tweezer Bottom | Hari ini **16** · ≤3 hari **56** · ≤5 hari **106** · ≤10 hari **170** | - |
| Tweezer Top | Hari ini **17** · ≤3 hari **79** · ≤5 hari **97** · ≤10 hari **156** | - |
| Morning Star | Hari ini **0** · ≤3 hari **1** · ≤5 hari **8** · ≤10 hari **15** | - |
| Evening Star | Hari ini **0** · ≤3 hari **3** · ≤5 hari **4** · ≤10 hari **12** | - |
| Three White Soldiers | Hari ini **0** · ≤3 hari **1** · ≤5 hari **1** · ≤10 hari **1** | - |
| Three Black Crows | Hari ini **1** · ≤3 hari **1** · ≤5 hari **4** · ≤10 hari **12** | - |

### 4.10 Flow broker (53 filter)

Data broker 15 Desember 2026. Bila tidak disebut lain: 5 hari, papan Reguler.

| Filter | Pilihan (jumlah saham yang lolos) | Setelan |
|---|---|---|
| FL01 Transaction Size · Lot | Di atas rata-ratanya 20 hari **125** · Di atas persentil 90-nya (40 hari) **35** · Di bawah rata-ratanya 20 hari **140**<br>_Ukuran wajar tiap saham berbeda, jadi patokannya riwayat saham itu sendiri._ | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari<br>Sisi: beli · jual |
| FL02 Transaction Size · Value | >Rp5 juta per transaksi **114** · >Rp10 juta **56** · >Rp25 juta **14** · >Rp50 juta (pemain besar) **3** · Di atas rata-ratanya 20 hari **122** · Di atas persentil 90-nya (40 hari) **34** · Di bawah rata-ratanya 20 hari **143** | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari<br>Sisi: beli · jual |
| FL03 Share · Volume | >25% volume beli **206** · >40% **127** · >60% (dikuasai) **33** · &lt;15% (tersebar) **19** | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari<br>Sisi: beli · jual |
| FL04 Share · Transactions | >25% jumlah transaksi **147** · >50% **45** · >70% (dikuasai) **1** · &lt;15% (tersebar) **59** | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari<br>Sisi: beli · jual |
| FL05 Transaction Size · vs Market | >1,5x rata-rata pasar **99** · >2x **47** · >3x **12** · >5x (blok besar) **5** · &lt;1x (transaksi kecil) **65** | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari<br>Sisi: beli · jual |
| FL06 Transaction Size · Buy/Sell Ratio | Beli jauh lebih besar dari jual (>2x) **43** · Beli lebih besar (>1,25x) **136** · Seimbang (0,8 s.d. 1,25x) **109** · Jual lebih besar (&lt;0,8x) **23** | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari |
| FL07 Share · Market Volume | >25% volume pasar **206** · >40% **127** · >60% (dikuasai) **33** · &lt;15% (tersebar) **19** | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari |
| FL08 Transaction Size · Percentile | Persentil >80 **55** · >90 (jarang) **28** · >95 (sangat jarang) **14** · &lt;20 (kecil) **51** | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari<br>Sisi: beli · jual<br>Dibanding: 40 · 60 hari |
| FL09 Block Money Candidate | Longgar **101** · Standar **51** · Ketat **16**<br>_Tiga ambang (persentil ukuran transaksi, kelipatan pasar, porsi) dikunci jadi satu tingkat._ | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| FL10 Transactions · Buy/Sell Imbalance | Beli dominan (>0,3) **140** · Beli sangat dominan (>0,6) **53** · Seimbang (−0,1 s.d. 0,1) **41** · Jual lebih sering (&lt;0) **17** | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari |
| FL11 Net Flow / Turnover Ratio | Net beli kuat (≥10%) **42** · Net beli (≥5%) **65** · Net beli tipis (≥2%) **93** · Netral (−2 s.d. 2%) **66** · Net jual (≤−5%) **89** · Net jual kuat (≤−10%) **67** · Baru berbalik dari jual ke beli **65** · Baru berbalik dari beli ke jual **47** | Siapa: Asing · Domestik · Top 3 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari<br>Papan: Reguler · Semua<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| FL12 Net Buy Persistence · Cohort | ≥55% hari net beli **86** · ≥60% **57** · ≥70% (sangat konsisten) **29** · ≤40% (lebih sering jual) **122** · ≤30% **82** | Siapa: Asing · Domestik · Top 3 pembeli · 1 broker pilihan<br>Jendela: 10 · 20 · 40 hari |
| FL13 Concentration HHI · Gross | Tersebar (&lt;0,1) **76** · Sedang (0,1 s.d. 0,18) **127** · Terkonsentrasi (>0,18) **67** · Sangat terkonsentrasi (>0,25) **25**<br>_Batas 0,10/0,18/0,25 mengikuti kebiasaan indeks HHI._ | Investor: Semua · Asing · Domestik<br>Jendela: 1 · 5 · 10 · 20 hari<br>Sisi: beli · jual |
| FL14 Concentration HHI · Buy − Sell | Pembeli jauh lebih terkonsentrasi (>0,1) **21** · Pembeli lebih terkonsentrasi (>0,03) **67** · Seimbang (−0,03 s.d. 0,03) **163** · Penjual lebih terkonsentrasi (&lt;−0,03) **40** · Penjual jauh lebih terkonsentrasi (&lt;−0,1) **6** | Investor: Semua · Asing · Domestik<br>Jendela: 1 · 5 · 10 · 20 hari |
| FL15 Concentration Top-N · Gross Buy | &lt;40% (tersebar) **38** · >50% **149** · >60% **71** · >75% (dikuasai) **18** | Jumlah broker: Top 1 · 3 · 5 · 10<br>Investor: Semua · Asing · Domestik<br>Jendela: 1 · 5 · 10 · 20 hari |
| FL16 Concentration Top-N · Net Buy | &lt;50% (tersebar) **42** · >60% **176** · >75% **111** · >90% (dikuasai) **41** | Jumlah broker: Top 1 · 3 · 5 · 10<br>Investor: Semua · Asing · Domestik<br>Jendela: 1 · 5 · 10 · 20 hari |
| FL17 Buy VWAP · Rolling | Harga di atas garis **49** · Harga di bawah garis **216** · Dekat garis (±3%) **68** · Baru tembus ke atas **21** ‡ · Baru tembus ke bawah **58** ‡ | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Jendela: 5 · 10 · 20 · 40 hari<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| FL18 Buy VWAP · Anchored | Harga di atas garis **48** · Harga di bawah garis **217** · Dekat garis (±3%) **70** · Baru tembus ke atas **21** ‡ · Baru tembus ke bawah **56** ‡<br>_Seperti di Screener lama, hanya admin._ | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Sejak: 10 · 20 · 40 · 59 hari lalu<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| FL19 Implied Cost · Anchored | Harga di atas garis **50** · Harga di bawah garis **215** · Dekat garis (±3%) **76** · Baru tembus ke atas **23** ‡ · Baru tembus ke bawah **62** ‡<br>_Seperti di Screener lama, hanya admin._ | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Sejak: 10 · 20 · 40 · 59 hari lalu<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| FL20 Implied Cost · Distance % | Jauh di bawah modal mereka (&lt;−10%) **80** · Di bawah modal (−10 s.d. −3%) **83** · Dekat modal (±3%) **76** · Di atas modal (3 s.d. 10%) **15** · Jauh di atas modal (>10%) **11**<br>_Seperti di Screener lama, hanya admin._ | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Sejak: 10 · 20 · 40 · 59 hari lalu |
| FL21 Flow Percentile · vs Turnover | Persentil >80 **63** · >90 (jarang) **29** · >95 (sangat jarang) **10** · &lt;20 **55** · &lt;10 (jual tidak biasa) **32** | Siapa: Asing · Domestik · Top 3 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari<br>Ukuran: net · beli · jual<br>Dibanding: 40 · 60 hari |
| FL22 Broker Buy Breadth | Mayoritas broker net beli (>60%) **71** · >50% **143** · &lt;40% **56** · Sedikit broker net beli (&lt;30%, terkonsentrasi) **17** | Investor: Semua · Asing · Domestik<br>Jendela: 1 · 5 · 10 · 20 hari |
| FL23 Broker Inventory | Pemegang utama menambah >5% dari nilai transaksi **196** · >10% **132** · >20% **61** · Pemegang utama masih menambah hari ini **200** · Pemegang utama mulai mengurangi hari ini **65** · Broker pilihan (contoh YP) net beli >Rp1 miliar **47** · Broker pilihan (contoh YP) net beli >Rp5 miliar **13** · Broker pilihan (contoh YP) net beli >Rp20 miliar **4**<br>_Seperti di Screener lama, hanya admin._ | Siapa: Top 3 pemegang · 1 broker pilihan<br>Jendela: 5 · 10 · 20 · 40 hari |
| FL24 Top Brokers · % | Akumulasi besar (≥10%) **44** · Akumulasi (6 s.d. 10%) **29** · Akumulasi kecil (2 s.d. 6%) **47** · Netral (−2 s.d. 2%) **72** · Distribusi kecil (−6 s.d. −2%) **40** · Distribusi (−10 s.d. −6%) **15** · Distribusi besar (≤−10%) **23**<br>_Istilahnya sama dengan Broker Summary._ | Jumlah broker: Top 1 · 3 · 5 · 10<br>Investor: Semua · Asing · Domestik<br>Jendela: 1 · 5 · 10 · 20 hari<br>Papan: Reguler · Semua |
| FL25 Top Brokers · Rupiah | Net beli >Rp1 miliar **75** · Net beli >Rp5 miliar **30** · Net beli >Rp20 miliar **15** · Net beli >Rp50 miliar **5** · Net jual >Rp1 miliar **56** · Net jual >Rp5 miliar **24** · Net jual >Rp20 miliar **8** · Net jual >Rp50 miliar **3** | Jumlah broker: Top 1 · 3 · 5 · 10<br>Investor: Semua · Asing · Domestik<br>Jendela: 1 · 5 · 10 · 20 hari<br>Papan: Reguler · Semua |
| FL26 Net Flow Streak | ≥3 hari beruntun net beli **41** · ≥5 hari **17** · ≥8 hari **2** · ≥10 hari **1** · ≥3 hari beruntun net jual **59** · ≥5 hari net jual **40** · ≥10 hari net jual **19** | Siapa: Asing · Domestik · Top 3 pembeli · 1 broker pilihan<br>Papan: Reguler · Semua |
| FL27 Silent Accumulation | Longgar **20** · Standar **15** · Ketat **7** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| FL28 Average Daily Value | ≥Rp5 miliar per hari **144** · ≥Rp10 miliar per hari **96** · ≥Rp20 miliar per hari **65** · ≥Rp50 miliar per hari **30** · ≥Rp100 miliar per hari **15** | Jendela: 5 · 20 · 60 hari |
| FL29 Top Brokers · Accumulation Days | ≥55% hari akumulasi **102** · ≥60% **77** · ≥70% **42** · ≥80% (sangat konsisten) **18** · Total periode net distribusi (&lt;0%) **139** · Total periode distribusi besar (≤−5%) **35** | Jumlah broker: Top 1 · 3 · 5 · 10<br>Investor: Semua · Asing · Domestik<br>Jendela: 10 · 20 · 40 hari |
| FL30 Crossing Share | Ada crossing berarti (>5%) **56** · >10% **43** · >25% **27** · >50% **14** · Hampir tanpa crossing (&lt;1%) **197** | Jendela: 1 · 5 · 10 · 20 hari<br>Investor: Semua · Asing · Domestik |
| FL32 Activity Spike | ≥1,5x biasanya **31** · ≥2x **15** · ≥3x **5** · ≥5x (ekstrem) **2** · ≤0,5x (sepi) **51** | Ukuran: jumlah transaksi · nilai · lot<br>Sisi: beli · jual<br>Investor: Semua · Asing · Domestik |
| FL33 Transaction Size · Change % | Naik >25% **38** · Naik >50% **19** · Naik >100% **8** · Turun >25% **83** | Siapa: Semua · Top 3 pembeli · 1 broker pilihan<br>Sisi: beli · jual<br>Investor: Semua · Asing · Domestik |
| FL34 Institutional vs Retail Net | Institusi masuk kuat (≥20) **45** · Institusi masuk (≥10) **69** · Institusi sedikit unggul (≥5) **98** · Seimbang (−5 s.d. 5) **78** · Ritel masuk (≤−10) **64** · Ritel masuk kuat (≤−20) **39** | Jendela: 1 · 5 · 10 · 20 hari<br>Papan: Reguler · Semua |
| FL35 Net Buy Persistence · Top Buyer | ≥70% hari net beli **115** · ≥80% **70** · ≥90% (hampir tiap hari) **26** · &lt;50% (tidak konsisten) **43** | Investor: Semua · Asing · Domestik<br>Jendela: 10 · 20 · 40 hari |
| FL36 Share · Market Value (Buy + Sell) | Asing dominan (>40%) **52** · >25% **104** · >10% **202** · Hampir tanpa asing (&lt;5%) **25** | Siapa: Asing · Domestik · Top 3 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari |
| FL37 Net Flow Percentile · Rupiah | Persentil >80 **51** · >90 (jarang) **27** · >95 (sangat jarang) **14** · &lt;20 **47** · &lt;10 (jual tidak biasa) **20** | Siapa: Asing · Domestik · Top 3 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari<br>Dibanding: 40 · 60 hari |
| FL38 Concentration HHI · Net Buy | Tersebar (&lt;0,15) **92** · Terkonsentrasi (>0,25) **86** · Sangat terkonsentrasi (>0,4) **32** | Investor: Semua · Asing · Domestik<br>Jendela: 1 · 5 · 10 · 20 hari |
| FL39 Buy VWAP · Rolling · Distance % | Jauh di bawah modal mereka (&lt;−10%) **83** · Di bawah modal (−10 s.d. −3%) **87** · Dekat modal (±3%) **68** · Di atas modal (3 s.d. 10%) **15** · Jauh di atas modal (>10%) **12** | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Jendela: 5 · 10 · 20 · 40 hari |
| FL40 Activity Spike · Balance | Beli jauh lebih menonjol (≥2x) **56** · Beli lebih menonjol (≥1,5x) **82** · Seimbang (0,67 s.d. 1,5x) **94** · Jual lebih menonjol (≤0,67x) **84** · Jual jauh lebih menonjol (≤0,5x) **49** | Ukuran: jumlah transaksi · nilai · lot<br>Investor: Asing · Domestik |
| FL41 Net Flow / Average Turnover | >10% transaksi harian rata-rata **157** · >25% **70** · >50% **13** · >75% **5** | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Jendela: 1 · 5 · 10 · 20 hari |
| FL42 Buy VWAP · Rolling · Daily Top-N | Harga di atas garis **47** · Harga di bawah garis **214** · Dekat garis (±3%) **63** · Baru tembus ke atas **20** ‡ · Baru tembus ke bawah **58** ‡ | Jumlah broker: Top 1 · 3 · 5 · 10<br>Jendela: 5 · 10 · 20 · 40 hari<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| FL43 Sell VWAP · Rolling | Harga di atas garis **54** · Harga di bawah garis **211** · Dekat garis (±3%) **70** · Baru tembus ke atas **18** ‡ · Baru tembus ke bawah **54** ‡ | Siapa: Top 3 penjual · Top 3 pembeli · 1 broker pilihan<br>Jendela: 5 · 10 · 20 · 40 hari<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| FL44 Sell VWAP · Anchored | Harga di atas garis **54** · Harga di bawah garis **211** · Dekat garis (±3%) **66** · Baru tembus ke atas **16** ‡ · Baru tembus ke bawah **53** ‡<br>_Seperti di Screener lama, hanya admin._ | Siapa: Top 3 penjual · 1 broker pilihan<br>Sejak: 10 · 20 · 40 · 59 hari lalu<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| FL45 Buy VWAP · Anchored · Distance % | Jauh di bawah modal mereka (&lt;−10%) **84** · Di bawah modal (−10 s.d. −3%) **85** · Dekat modal (±3%) **70** · Di atas modal (3 s.d. 10%) **13** · Jauh di atas modal (>10%) **13**<br>_Seperti di Screener lama, hanya admin._ | Siapa: Top 1 · Top 3 · Top 5 pembeli · 1 broker pilihan<br>Sejak: 10 · 20 · 40 · 59 hari lalu |
| FL46 Flow Ratio | Porsi asing di pembelian >30% **69** · Porsi asing di pembelian >50% **30** · Porsi asing di penjualan >30% **93** · Porsi asing di penjualan >50% **37** · Asing beli ≥1,5x jual **48** · Asing jual ≥1,5x beli **78** · Top 3 pembeli ≥1,5x Top 3 penjual **48** · Top 3 penjual ≥1,5x Top 3 pembeli **31** · Porsi pasar nego >25% **27**<br>_Di Screener lama ini rumus bebas "A dibagi B"; di yang baru jadi daftar rasio siap pakai._ | Jendela: 1 · 5 · 10 · 20 hari |
| FL47 Net Buy Intensity | Kuat (>40%) **88** · Sedang (25 s.d. 40%) **79** · Lemah (&lt;25%) **103** · Tertinggi untuk saham itu (persentil >90) **64** | Investor: Semua · Asing · Domestik<br>Jendela: 1 · 5 · 10 · 20 hari |
| FL48 Top Brokers · Imbalance | Pembeli besar jauh lebih kuat (≥0,3) **21** · Pembeli besar lebih kuat (≥0,1) **99** · Seimbang (−0,1 s.d. 0,1) **100** · Penjual besar lebih kuat (≤−0,1) **71** · Penjual besar jauh lebih kuat (≤−0,3) **9** | Jumlah broker: Top 1 · 3 · 5 · 10<br>Investor: Semua · Asing · Domestik<br>Jendela: 1 · 5 · 10 · 20 hari |
| FL53 EDGE Frequency Analyzer | Di atas rata-rata **70** · Di atas persentil 90 (tidak biasa) **21** · Baru melewati persentil 90 **84** | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| FL54 EDGE Block Frequency Anomaly | Spike volume (z-score >2) **22** · Spike kuat (z-score >3) **17** · Spike FA (>3x rata-rata) **50** · Keduanya sekaligus **6**<br>_Jendela memakai 20/40 hari karena data broker di Screener hanya 60 hari._ | Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| FL55 Foreign Strength | Asing net beli **111** · Asing net jual **154** · Baru berbalik ke beli **39** · Baru berbalik ke jual **22** · Sedang menguat (5 hari) **155** · Tertinggi untuk saham itu (persentil >90) **39** | Jendela: 5 · 20 · 50 hari<br>Terjadi dalam: hari ini · 3 · 5 · 10 · 20 hari |
| FL56 Broker Strength | Net beli >Rp1 miliar **57** · Net beli >Rp10 miliar **31** · Net beli >Rp50 miliar **12** · Net jual >Rp1 miliar **123** · Net jual >Rp10 miliar **57** | Kelompok: Institusi · Ritel<br>Jendela: 5 · 20 · 50 hari |
| FL57 Group Activity Bubbles | Hari ini aktivitas besar (20% teratas) **39** · Net beli hari ini **129** · Net jual hari ini **132** | Kelompok: Asing · Institusi · Ritel |
| Foreign Net Value | Net beli >Rp1 miliar **65** · Net beli >Rp5 miliar **29** · Net beli >Rp20 miliar **11** · Net beli >Rp50 miliar **4** · Net jual >Rp1 miliar **96** · Net jual >Rp5 miliar **50** · Net jual >Rp20 miliar **25** · Net jual >Rp50 miliar **11** | Jendela: 1 · 5 · 10 · 20 hari<br>Papan: Reguler · Semua |

### 4.11 Radar (7 filter)

Aturannya tidak diubah (`RADAR_FORMULAS.md`). Data 15 Desember, gerbang Luas; dalam kurung median 250 hari.

| Filter | Longgar | Standar | Ketat | Setelan |
|---|---|---|---|---|
| S1 Akumulasi asing berat | **15** (28) | **5** (17) | **1** (11) | Gerbang: Luas · Likuid |
| S2 Arus asing menguat | **41** (47) | **17** (19) | **9** (10) | Gerbang: Luas · Likuid |
| S3 Net buy terkonsentrasi | **69** (61) | **30** (31) | **7** (10) | Gerbang: Luas · Likuid |
| S6 Akumulasi asing 5 hari | **37** (42) | **17** (22) | **8** (10) | Gerbang: Luas · Likuid |
| S6 Δ Akumulasi asing makin kuat | **17** | **4** | **1** | Gerbang: Luas · Likuid |
| S7 Institusi masuk, ritel keluar | **55** (45) | **28** (21) | **13** (6) | Gerbang: Luas · Likuid |
| S8 Lonjakan asing sehari | - | **19** (22) | - | Gerbang: Luas · Likuid |

S3 bukan akumulasi asing: bila sebuah saham muncul di S3, tampilkan net asingnya (`SCREENER_LIBRARY.md` bagian 5).

## 5. Tampil tetapi belum bisa dipilih (37 filter)

- **Belum dihitung di Screener lama**: Ichimoku: harga di atas awan, Ichimoku: Tenkan cross Kijun
- **Belum ada datanya**: Papan pencatatan, Notasi khusus / FCA, P/E, P/B, PEG, EV/EBITDA, Dividend yield, Payout ratio, Years of dividends, ROE, ROA, ROIC, Net margin, Gross margin, Revenue growth YoY, EPS growth YoY, EPS growth, latest quarter YoY, EPS CAGR 3Y, Debt / equity, Current ratio, Interest coverage, FCF yield, Piotroski F-score (0-9), Altman Z-score, Price / Graham number, Magic Formula rank, Free float, Foreign ownership, NIM (banks), Gross NPL (banks), CAR (banks), CASA (banks), LDR (banks)
- **Datanya belum dipasok ke Screener**: FL31 Insider Net Change, Major-Holder Net Change (KSEI)

Screener lama juga menampilkan filter-filter ini tanpa bisa menghitungnya. Begitu datanya ada, pilihannya ditambahkan.

## 6. Beda dari Screener lama

| Screener lama | Modul baru |
|---|---|
| Angka batas bebas, misalnya RSI < 27,5 | Bebas diketik juga, dengan pilihan siap pakai (keputusan user 2026-12-25; semula dari daftar) |
| Periode bebas, misalnya SMA 37 | SMA, EMA, RSI: bebas 1-250 (keputusan user 2026-12-25); indikator lain dari daftar |
| Beberapa broker sekaligus dalam satu filter | Satu broker per filter; tambah filter untuk broker kedua |
| Awal hitungan 1-59 hari | 10 · 20 · 40 · 59 hari |
| Alat umum untuk semua indikator (kemiringan, persentil, z-score, dibanding IHSG) | Hanya di indikator yang membutuhkannya, sebagai pilihan jadi |
| Garis bantu (misalnya rata-rata dari sebuah SMA) bisa dipilih | Tidak menjadi pilihan sendiri |
| Dihitung di server setiap kali dijalankan | Dihitung sekali per data baru, disaring di browser |

## 7. Timeframe intraday dan jam bursa

Pertanyaan user 2026-12-24: apakah scan 1 jam pada pukul 15:30 sudah memasukkan data hari itu.

- Screener lama **sudah** punya timeframe 5 menit, 15 menit, 1 jam dan 4 jam. 530 pilihan pada 99 filter berhasil dihitung di
  timeframe 1 jam. Haknya (`screener.timeframe`) belum dipegang paket mana pun, jadi hanya admin (`ACCESS_MATRIX.md`).
- Data hari itu **belum** masuk pada pukul 15:30. Bar intraday diambil sekali sehari pukul 17:30 WIB sesudah bursa tutup
  (`.railway/railway.ts`, `idx-intraday-cron`) dan terbit sekitar pukul 17:55 WIB (file 23 Desember: 17:55-17:57).
- Dibaca 24 Desember pukul 12:06 WIB: semua timeframe berhenti di 23 Desember; bar 1 jam terakhir BBCA 23 Desember 16:00.
- Bar hari berjalan **ada** di Redis (`idx-redis-worker`: 5m, 15m, 1h, 4h, harian; terlambat sekitar 10 menit; 908 saham)
  tetapi hanya dibaca Terminal.
- Di modul baru, satu proses di server bisa menghitung ulang semua pilihan harga setiap 15 atau 60 menit dari bar itu, sekali
  untuk semua user. Ini **keputusan user**, dan biayanya belum diukur. Data broker tetap harian.

## 8. Apa yang didukung data IDX

Uji penjelajahan 2023-12-15 sampai 2026-12-23: rata-rata return sesudah sinyal dikurangi rata-rata universe yang sama, beli
pada penutupan sehari sesudah sinyal. `t` di atas 2 atau di bawah -2 lebih sulit dijelaskan oleh kebetulan.

| Pilihan | Selisih 5 hari | t | Selisih 20 hari | t |
|---|---|---|---|---|
| Tren naik + <= 10% dari puncak 52 minggu + 20% terkuat | +1,22% | 4,6 | +3,18% | 3,0 |
| <= 10% dari puncak 52 minggu | +0,75% | 4,5 | +1,79% | 3,1 |
| RSI > 60 | +0,54% | 3,6 | +1,36% | 2,5 |
| Harga di bawah SMA50 | -0,37% | -5,6 | -0,85% | -3,1 |
| RSI < 30 | -0,97% | -2,9 | -2,30% | -2,1 |
| Terendah baru 20 hari | -1,61% | -4,0 | -3,21% | -3,3 |
| Volume >= 2x dan harga naik | -0,27% | -1,5 | -0,35% | -0,8 |
| Supertrend baru berbalik naik, <= 5 hari | -0,63% | -2,9 | -0,83% | -1,6 |
| Candlestick bullish apa pun, <= 3 hari | 0,00% | -0,2 | 0,00% | -0,1 |

Radar, 1 Desember 2025 - 15 Desember 2026, 5 hari: S1 Standar Likuid +1,07% (t 2,8); S6 Longgar Likuid +0,57% (2,7); S7
Longgar Luas +0,53% (3,3), di Likuid 0,0%; S8 Luas +0,50% (1,9); S2 Standar Luas +0,34% (1,1); S3 Standar Luas +0,23% (1,0).

Batas kesimpulan: lebih dari 150 pilihan dicoba, jadi sebagian `t` di atas 2 muncul karena kebetulan; biaya transaksi belum
dikurangi; saham yang sudah delisting tidak ikut; baris pertama hanya +0,45% (t 1,1) di 2026; filter flow di luar Radar belum
diuji. Karena itu tidak ada pilihan yang diberi label "Beli".

## 9. Pembanding luar untuk batas pilihan

| Sumber | Yang dipakai |
|---|---|
| [Finviz](https://finviz.com/screener?v=111&ft=4) | Bentuk pilihan tetap; batas RSI, jarak 52 minggu, volume relatif |
| [TradingView Technical Ratings](https://www.tradingview.com/support/solutions/43000614331-technical-ratings/) | ADX 20, RSI 30/70 |
| StockCharts | [ADX](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/average-directional-index-adx) 25/20, [CMF](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/chaikin-money-flow-cmf) +/- 0,05, [Bandwidth](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/bollinger-bandwidth) diukur terhadap riwayat saham itu sendiri |
| [Pluang](https://pluang.com/faq/Indonesian%20Stocks/Indonesian%20Stocks%20Transaction/What-are-the-Broker-Foreign-Screeners-for-Indonesian-Stocks-on-Pluang) | 22 screener tetap, termasuk broker dan asing |
| Broker Summary EDGE | Istilah dan batas FL24: 2 / 6 / 10% |

Batas yang ditetapkan dari sebaran data 15 Desember, tanpa acuan luar: FL02, FL13-FL16, FL22, FL40, FL46, FL47. RSI, ADX,
ATR% dan CMF hasil hitungan sama dengan TradingView pada 255 dari 255 saham; FL24, FL34 dan net asing 5 hari sama dengan
file Leaderboard yang terbit.

## 10. Bentuk teknis singkat

- Setiap pilihan adalah satu syarat Screener lama dengan angka terkunci, jadi hasil modul baru bisa diuji sama dengan yang lama.
- Yang disimpan adalah **nilai** per saham per setelan, bukan lolos/tidak. Batas pilihan bisa diubah tanpa menghitung ulang.
- Ada sekitar 1.180 kombinasi setelan untuk data harian, di luar broker pilihan dan timeframe lain. 872 pilihan selesai dalam
  48 detik di mesin uji (4 thread). Hitungan lengkap dengan semua setelan dan timeframe **belum diukur**.
- 26 filter punya pilihan "1 broker": satu file per broker, diunduh hanya saat brokernya dipilih.
- Modul menjadi tab lab di beta (`apps/edge-bff/catalog/lab_tabs.json`), lalu ke live hanya atas permintaan user. Screener lama
  tidak diubah.
- Filter yang membandingkan harga dengan garis flow (FL17-FL19, FL42-FL44) harus membaca harga pada tanggal data broker
  terakhir. Screener lama gagal di titik ini (ERRORS M1123); uji modul baru memakai data broker yang tertinggal.
