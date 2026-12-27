# Rumus Market Overview (dev)

<!-- explained-for: overview.py=8a152a5f72d349d3dac46d0b410b010b, model.ts=41c726bf8eee6a85b4afee42edd0b86e, overview_stock_size=c92044bc9b3f37ce497a4fa30212a332 -->

Dokumen ini menjelaskan **setiap angka di halaman Market Overview** (tab "Overview" di EDGE) dengan bahasa sederhana
dan contoh angka asli dev. Pakai dokumen ini saat ingin mengubah rumus, atau saat bertanya dari mana sebuah angka
datang.

- **Sumber kebenaran:**
  - `apps/terminal-publisher/overview.py`: menghitung semua angka dari Postgres dan menyimpannya sebagai file
    `overview/*.json.gz` di storage.
  - Fungsi database `public.overview_stock_size(date)`: ukuran kotak peta pasar.
  - `apps/edge-bff/overview/src/model.ts`: halaman tidak menghitung angka baru. Ia hanya memilih saham sesuai universe,
    periode dan metrik pilihan pengguna, lalu menjumlah, merata-rata dengan bobot, atau mengurutkannya. Format angkanya
    (rupiah T/B/M, persen, tanda minus "−") adalah format bersama semua halaman EDGE, `apps/edge-bff/shared/fmt.ts`.
- **Angka yang berlaku** (jendela, periode, skala warna, sidik jari kode) ada di bagian paling bawah. Bagian itu ditulis
  otomatis dari kode, jadi selalu sama dengan kode di repo.
- **Contoh** memakai data asli dev: harga **Jumat 13 Nov 2026**, data broker **Senin 9 Nov 2026** (data broker terakhir
  yang sudah dimuat). Rupiah ditulis dalam miliar (Rp M) atau triliun (Rp T). Di halaman (bahasa Inggris) miliar ditulis
  "B" dan triliun "T".

## Cara dokumen ini dijaga tetap benar

1. **Setiap push ke GitHub:** tes `scripts/tests/test_overview_formulas_doc.py` menjalankan
   `scripts/overview_formulas_doc.py --repo`. Tes merah bila:
   - konstanta atau sidik jari di bagian bawah tidak sama dengan kode; atau
   - penjelasan di atas ditulis untuk versi kode yang lain (baris `explained-for` di atas).
2. **Setiap hari (01:17 WIB):** workflow `database-schema-docs.yml` menjalankan `--check`. Selain pengecekan di atas, ia
   membandingkan fungsi `overview_stock_size` di database dev dengan isi migrasinya. Beda = merah.
3. **Aturan kerja (AGENTS.md):** setiap perubahan rumus Overview memperbarui dokumen ini di commit yang sama:
   - jalankan `python3 scripts/overview_formulas_doc.py --write`;
   - perbarui penjelasan;
   - samakan baris `explained-for` dengan sidik jari baru.

"Sidik jari" = md5 dari isi kode. Satu huruf berubah, sidik jarinya berubah. Sidik jari `overview.py` juga dipakai
publisher sebagai `CODE`: kalau berubah, publisher menulis ulang semua file Overview.

**Batas:** publisher di-deploy lewat Railway CLI, bukan otomatis dari GitHub. Cek harian tidak bisa melihat kode yang
sedang berjalan di publisher. Gantinya: publisher menulis `CODE` sebagai elemen terakhir `overview_stamp` di
`state.json`. Setelah deploy publisher, cocokkan nilai itu dengan sidik jari `overview.py` di bawah.

---

## Gambaran: dari mana angka datang

```
Postgres (harga, Feature 01/04/06, daftar saham)
  ─► publisher (overview.py) ─► 3 file: overview-meta, overview-series, overview-day-<tanggal>
  ─► halaman (model.ts memilih dan mengurutkan)
```

| Panel | File | Tabel sumber |
|---|---|---|
| KPI IHSG, LQ45 | day `index` | `Price_Stock_Indonesia_IDX` (harian final) |
| KPI Breadth | day `breadth` | `Feature_01_Stock_Daily.return_1d_pct` |
| KPI Turnover, Foreign net; panel Foreign Flow (total pasar) | day `market` | `Feature_06_Foreign_Domestic_INDEX` (IHSG, papan Regular) |
| KPI Volatility | day `volatility` | penutupan IHSG di tabel harga |
| Peta pasar, Top Movers | day `stocks` | Feature 01 (return), `overview_stock_size` (ukuran), Feature 06 (net asing per saham) |
| Grafik IHSG | day `intraday` (1D, 5D), series `index` (1M, 1Y) | `price_stock_idx_intraday`, tabel harga |
| Sector Performance | series `sector` | penutupan 11 indeks sektor IDX (`Feature_Index_Entity` jenis SECTOR) |
| % Above EMA | series `above_ema50`, `above_ema200` | `Feature_04_Technical_Indicator` |
| Foreign Flow (daftar saham) | day `stocks.fnet_*` | `Feature_06_Foreign_Domestic` (papan Regular) |

"Saham" di semua panel = baris `IDX_Stock_Universe` dengan `Security Type = 'stock'` (saham biasa). Reksa dana,
ETF dan kode indeks tidak dihitung.

## 1. Dua tanggal: harga dan broker

- **Tanggal harga** = tanggal yang dipilih di pemilih tanggal ("Fri 13 Nov · Close"). Semua angka harga, return, EMA
  dan volatilitas memakai tanggal ini.
- **Tanggal broker** = tanggal terbaru data broker (Feature 06 _INDEX, IHSG, Regular) yang **tidak lebih baru** dari
  tanggal harga. Turnover dan semua angka asing memakai tanggal ini.
- Contoh: tanggal harga 13 Nov, data broker baru sampai 9 Nov. Maka:
  - penanda di kepala halaman berbunyi "Prices to Fri 13 Nov" dan "Broker data to Mon 9 Nov" (kuning karena tertinggal);
  - kartu Turnover dan Foreign net memakai label kecil "9 Nov".
- Pemilih tanggal menampilkan **20 tanggal pasar terakhir** yang punya data Feature 01. Satu file per tanggal.

## 2. KPI IHSG dan LQ45

- **Angka besar** = penutupan hari itu.
- **Perubahan** = penutupan − penutupan sesi sebelumnya; persen = perubahan ÷ penutupan sebelumnya × 100.
- Contoh IHSG 13 Nov: 5.344,41 − 5.250,90 = **+93,51**; 93,51 ÷ 5.250,90 = **+1,78%**. Rentang hari 5.215,15–5.361,94.
- Contoh LQ45: 550,37 vs 543,06 → **+7,31 (+1,35%)**.
- **Garis kecil** (sparkline) = 30 penutupan terakhir. Hijau bila penutupan terakhir ≥ penutupan pertama dari 30 itu,
  merah bila lebih rendah. Garis ini menggambarkan arah 30 sesi, bukan hari ini. Contoh: IHSG naik 1,78% hari ini,
  tetapi garisnya merah karena IHSG turun dalam 30 sesi.

## 3. Breadth (saham naik dan turun)

- Hitung saham dengan `return_1d_pct` Feature 01 pada tanggal itu: **naik** = di atas 0, **turun** = di bawah 0,
  **tetap** = tepat 0. Saham tanpa nilai return tidak dihitung.
- **A/D** = jumlah naik ÷ jumlah turun.
- Contoh 13 Nov (836 saham punya return): **564 naik, 143 turun, 129 tetap**; A/D = 564 ÷ 143 = **3,94×**.

## 4. Turnover (nilai transaksi)

- **Turnover** = beli asing + beli domestik, papan Regular, IHSG, pada tanggal broker. Setiap transaksi punya satu
  pembeli, jadi jumlah semua beli = nilai transaksi.
- **Rata-rata 20D** = rata-rata turnover dari **20 tanggal broker sebelumnya** (tanggal itu sendiri tidak ikut).
- **Rasio** = turnover ÷ rata-rata 20D.
- Contoh 9 Nov:
  - turnover = 3.258,17 + 4.894,98 = **Rp 8.153,2 M (Rp 8,15T)**;
  - rata-rata 12 Okt–6 Nov = Rp 13.459,5 M;
  - rasio = 8.153,2 ÷ 13.459,5 = **0,61×**. Pasar jauh lebih sepi dari biasanya.
- Garis kecil = turnover 30 tanggal broker terakhir.

## 5. Foreign net (KPI)

- **1D** = beli asing − jual asing (IHSG, Regular) pada tanggal broker.
- **10D** = jumlah net asing 10 tanggal broker terakhir, termasuk tanggal itu.
- Contoh 9 Nov:
  - 1D = 3.258,17 − 3.141,56 = **+Rp 116,6 M**;
  - 10D (27 Okt–9 Nov) = **−Rp 2.813,3 M (−Rp 2,81T)**.

## 6. Volatility (20D)

- **Volatilitas** = rumus Feature 01, dihitung dari penutupan IHSG:
  1. ambil 20 return harian terakhir (penutupan ÷ penutupan sebelumnya − 1);
  2. hitung simpangan baku sampel (dibagi 19);
  3. kalikan √252 (disetahunkan) dan × 100.
- **Persentil "vs own 1Y"** = persen dari **252 nilai volatilitas sebelumnya** yang **lebih kecil** dari nilai hari ini
  (cara yang sama dengan Radar). Hanya diisi bila ke-252 nilai itu ada.
- Contoh 13 Nov:
  - volatilitas = **35,98%**;
  - 204 dari 252 nilai sebelumnya lebih kecil → 204 ÷ 252 = 80,95 → **P81**;
  - dalam setahun itu volatilitas berkisar 8,73%–54,53%.

## 7. Peta pasar (Market map)

### Ukuran kotak

- Sumber satu-satunya: fungsi `overview_stock_size(tanggal)`. File menyimpan nama dasarnya (`size_basis`) dan halaman
  menuliskannya ("size: market cap").
- Sejak EXEC-MCAP M5-2 (keputusan user 2026-11-15 "bisa di re-direct nanti", MC2 "2A" 2026-12-14; migrasi
  `20261214_004`, diterapkan di dev 15 Des 2026, berlaku dari run publisher 15 Des 07:30 WIB): `market_cap`, dibaca dari fungsi `stock_market_cap(tanggal)` (satu sumber
  market cap per tanggal, juga untuk bobot Sector Analysis di M5-3).
  - ukuran = market cap saham (Rp) dari baris harga final terbaru pada atau sebelum tanggal itu yang punya market cap,
    paling jauh 20 sesi pasar ke belakang (`Price_Stock_Indonesia_IDX.market_cap`: harian dari TradingView, atau untuk
    riwayat harga TradingView × jumlah saham kuartal/tahun);
  - fungsi ini memberi ukuran juga kepada saham yang hari itu tidak bertransaksi (market cap baris terakhirnya), **tetapi
    peta hanya menggambar saham yang punya baris Feature 01 tanggal itu** (file harian dibangun dari Feature 01): saham
    yang tidak punya baris harga final hari itu (tidak bertransaksi, disuspensi) tidak punya kotak;
  - saham tanpa market cap (TradingView tidak punya jumlah sahamnya) tidak punya ukuran dan tidak digambar.
- Contoh 14 Des 2026: BBCA **Rp 715,00 T** (5.800 × 123,28 miliar saham), BBRI Rp 439,06 T, AMMN Rp 268,32 T, TLKM
  Rp 212,98 T; 820 saham punya ukuran, **808 di antaranya digambar**: 12 tidak punya baris Feature 01 hari itu (AKKU,
  AMFG, BTPN, FIRE, MORA, MPRO, NICK, SFAN, STTP, SURE, VOKS, WIDI; bersama Rp 209,6 T, MPRO sendiri Rp 113,6 T;
  ERRORS M723). 25 saham yang bertransaksi tidak punya market cap di TradingView (AEGS, BAIK, BATR
  dan 22 lainnya; nilai transaksinya bersama Rp 30 M per hari) dan tidak digambar.
- Sebelumnya (`adv20_value`, sampai M5-2): rata-rata nilai transaksi 20 sesi; sekarang ukuran likuiditas itu ada di
  fungsi `stock_traded_value_20d` (dipakai Leaderboard, bukan Overview).
- Agregat sektor (warna "Performance" kelompok) ditimbang dengan ukuran ini, jadi ikut market cap.

### Warna "Performance"

- Nilai = return saham pada periode pilihan: 1D = `return_1d_pct`, 5D = `return_5d_pct`, 1M = `return_20d_pct`
  (Feature 01). 5D dan 1M menghitung **5 dan 20 hari terakhir saham itu sendiri bertransaksi**, bukan sesi bursa (dipertahankan
  user 2026-12-24, UD615 B): saham yang lama disuspensi mundur jauh lebih lama. Contoh 23 Des: TRUK 1M +333% dihitung dari 18
  September. Halaman menulisnya di Top Movers dan peta ("own last 20 trading days"). Rentang Custom menghitung sesi bursa.
  **Saham yang kembali setelah suspensi panjang (user 2026-12-27, UD670; `apps/terminal-publisher/restart.py`):** setelah jeda lebih dari 60 hari bursa tanpa transaksi, hitungannya mulai dari awal. Angka yang menghitung beberapa hari (return 5D dan 1M, asing bersih 5D, 1M, dan 3M, posisi terhadap EMA 50 dan EMA 200) kosong sampai saham itu punya cukup hari sejak kembali, paling lama sampai 252 hari. 1D tetap ada, dibanding penutupan terakhir sebelum suspensi, seperti di bursa. Contoh 23 Des: WSKT baru kembali setelah sekitar 3,5 tahun; 1D −6,93% tampil, 5D dan 1M kosong. Saham lain yang pernah lama disuspensi terkena hanya pada angka panjang (AKKU, 49 hari sejak kembali: asing bersih 3M, EMA 50, dan EMA 200 kosong).
- Nilai dibagi **pembagi periode** (1D: 1, 5D: 2, 1M: 4), lalu masuk ke langkah warna:

| Hasil bagi | Warna |
|---|---|
| ≥ 3 | hijau paling tua |
| 1,5 sampai < 3 | hijau |
| di atas 0 sampai < 1,5 | hijau muda |
| tepat 0 | abu-abu (netral) |
| di bawah 0 sampai −1,5 | merah muda |
| di atas −3 sampai −1,5 | merah |
| ≤ −3 | merah paling tua |

- **Abu-abu hanya untuk return 0** (keputusan user 2026-11-15, pilihan 3: "Hanya return persis 0% yang abu-abu").
  - Return yang naik sekecil apa pun hijau muda; yang turun sekecil apa pun merah muda.
  - "0" dihitung dari angka yang tertulis di kotak (2 desimal), jadi kotak abu-abu selalu bertulisan 0,00%.
  - Desain semula memakai pita netral −0,5 sampai +0,5; pita itu tidak dipakai lagi (Foreign buy juga mengikuti aturan
    ini, di bawah).
- Artinya untuk 1M batasnya 0, ±6%, ±12% (return sebulan wajar lebih besar dari return sehari).
- Contoh 13 Nov, 1D:
  - BBCA +0,46% → **hijau muda** (dulu abu-abu);
  - BMRI 0,00% → **abu-abu**;
  - WIFI +19,59% → ≥ 3 → **hijau paling tua**.

### Warna "Foreign buy"

- Nilai = net asing saham (papan Regular, Feature 06) pada tanggal broker: 1D = `foreign_net_1d`, 5D = `foreign_net_5d`,
  1M = `foreign_net_20d`.
- Pembagi = **Rp 120 M × √(jumlah sesi)**: 1D Rp 120 M, 5D Rp 268 M, 1M Rp 537 M. Langkahnya sama dengan tabel
  Performance di atas (keputusan user 2026-11-15: "Foreign buy samakan juga"):
  - abu-abu hanya bila kotak bertulisan **0**, yaitu net di bawah Rp 1 juta (jumlah sekecil itu ditulis "0");
  - net beli lain → paling tidak hijau muda; net jual lain → paling tidak merah muda;
  - untuk 1D: hijau/merah mulai ±Rp 180 M, paling tua mulai ±Rp 360 M.
- Contoh 9 Nov, 1D:
  - BBCA +Rp 523,1 M ÷ 120 = 4,36 → **hijau paling tua**;
  - BMRI −Rp 134,5 M ÷ 120 = −1,12 → **merah muda**;
  - net +Rp 30 M → **hijau muda** (dulu abu-abu); saham tanpa transaksi asing (net 0) → **abu-abu**.

### Judul sektor dan universe

- Kotak dikelompokkan per sektor `IDX_Stock_Universe`. Sektor "Undefined" ditulis **"Other"** (keputusan 5).
- **Angka di judul sektor:**
  - Performance: rata-rata return saham sektor itu, **dibobot ukuran kotak**;
  - Foreign buy: **jumlah** net asingnya;
  - saham tanpa nilai tidak ikut.
- **Universe** = semua saham, atau satu daftar indeks/grup Stockbit (`Stock_List` dan anggotanya, sama dengan Screener),
  atau **satu sektor IDX** (EXEC-REFINE-17DEC RF25, user 2026-12-17: "index all group saat ini masih belum bisa memfilter
  sektor-sektor tersebut di bagian market map"; UD418 "Tidak, pemilih saja"). Bawaan: **LQ45**.
  - Bagian "Sector" di pemilih: 11 sektor dari file meta (`meta.sectors` yang punya kode indeks, sama dengan indeks yang
    digambar Sector Performance), urutan seperti di meta. Anggotanya = saham yang sektornya (`meta.stocks.sector`, kolom
    sektor `IDX_Stock_Universe`) sektor itu; jumlah saham di kanan dihitung seperti pilihan lain (saham yang ada di hari
    itu).
  - Nama yang tampil = nama pendek seperti di Sector Performance (mis. "Non-Cyc"), kode indeks di sebelahnya
    (mis. "IDXNONCYC"). Pencarian menemukan nama pendek, nama panjang dan kode indeks: "financi", "Financials" dan
    "IDXFINANCE" sama-sama menemukan Financials.
  - Contoh: Financials dipilih → peta hanya berisi saham Financials (satu kelompok), judulnya "Financials · Sector".
  - Angka di judul sektor tetap rata-rata saham di peta dibobot ukuran kotak (di atas), bukan indeks resmi IDX; untuk
    periode yang sama angkanya dekat dengan Sector Performance tetapi tidak harus sama. Klik di Sector Performance tidak
    mengubah peta, dan industri tidak ditawarkan (UD418).
- **Universe hanya untuk peta pasar** (keputusan user 2026-11-15: "treemap itu hanya kalau toggle ke LQ45 misalkan,
  maka hanya isolated di treemap saja, tidak merubah % Above EMA, Top Movers dll"). Panel lain selalu seluruh pasar.
- Arahkan kursor ke kotak: kartu kecil dengan nama saham, return dan net asing periode itu (bila data broker
  tertinggal, tanggal brokernya ikut ditulis) dan ukurannya.
- Klik kotak: kotak itu terpilih (diberi bayangan, tanpa garis tepi) dan di baris judul peta muncul tombol
  "Open BBCA in Terminal" (kode saham yang dipilih) yang membuka saham itu di Terminal. Klik lagi, klik tempat kosong
  atau Esc membatalkan pilihan (EXEC-UI-CONSISTENCY keputusan 3A, user 2026-12-12).

## 8. Grafik IHSG

| Periode | Titik | Pembanding (garis putus-putus / persen) |
|---|---|---|
| 1D | bar 5 menit sesi itu (`price_stock_idx_intraday`) | penutupan sesi sebelumnya |
| 5D | bar 1 jam dari 5 sesi yang berakhir di tanggal itu | penutupan sesi sebelum 5 sesi itu (seperti setiap angka 5D lain) |
| 1M | 21 penutupan harian (20 sesi ke belakang + titik awal) | titik pertama |
| 1Y | 253 penutupan harian (252 sesi ke belakang + titik awal) | titik pertama |

- Baris Open/High/Low/Close:
  - **1D:** angka resmi hari itu dari tabel harga;
  - **periode lain:** "Start / High close / Low close / Last". Start = penutupan pembanding (kolom kanan tabel). High
    close dan Low close = penutupan tertinggi dan terendah pada periode itu (5D: penutupan per jam), bukan harga
    tertinggi intraday.
- Contoh 13 Nov, 5D: Start 5.050,43 (penutupan 6 Nov), Last 5.344,41 → **+293,98 (+5,82%)**. Sebelum perbaikan QA
  2026-11-15, 5D diukur dari bar jam pertama 9 Nov (5.081,53) dan tertulis +5,17%.
- Contoh 13 Nov, 1D: Open 5.265,67, High 5.361,94, Low 5.215,15, Close 5.344,41; +93,51 (+1,78%) dari penutupan
  sebelumnya.
- Tiga kotak di bawah grafik mengulang Breadth, Turnover dan Foreign net 1D (dengan tanggal broker bila tertinggal).

## 9. Sector Performance

- Garis = **return kumulatif** indeks sektor IDX dari titik awal periode:
  `penutupan hari ke-n ÷ penutupan titik awal − 1`.
- Titik awal:

| Periode | Titik awal |
|---|---|
| 20D | 20 sesi sebelum tanggal terpilih |
| 60D | 60 sesi sebelum tanggal terpilih |
| YTD | sesi terakhir tahun sebelumnya (30 Des 2025) |
| 1Y | 252 sesi sebelum tanggal terpilih |

- Garis putus-putus hitam = IHSG dengan rumus yang sama.
- Batang di kanan = nilai akhir tiap sektor, diurutkan dari yang terbaik.
- Garis berwarna = 2 sektor terbaik dan 2 terburuk; sektor lain abu-abu. Arahkan kursor ke nama sektor untuk menyorot
  garisnya (lebih tebal, dengan warnanya sendiri).
- **Warna sektor tetap** (EXEC-REFINE-17DEC RF8, user 2026-12-17: UD401 "2A", UD419 "Setuju, jalankan"): setiap sektor
  punya satu warna yang sama di Overview dan di halaman Sector Analysis, apa pun urutannya hari itu: Financials #0070f3,
  Infrastructures #17348c, Properties #7928ca, Energy #f5a623, Consumer Cyclicals #d6409f, Basic Materials #a16207,
  Consumer Non-Cyclicals #65a30d, Healthcare #0891b2, Industrials #475569, Technology #4f46e5, Transportation #e8590c.
  Di tema gelap empat sektor memakai varian yang lebih terang supaya garisnya terbaca di latar gelap (UD421 B, user
  2026-12-17; UD434 B, user 2026-12-18): Infrastructures #7d9bff, Properties #bf7af0, Industrials #94a3b8, Technology
  #818cf8; tema terang tidak berubah.
  Warnanya token design system (`--sec-…`, nama sektor ditulis huruf kecil dengan tanda hubung), jadi tidak ada daftar
  sektor di kode halaman. Sebelumnya warna dibagi menurut posisi (terbaik hijau, kedua biru tua, dst.), sehingga satu
  sektor bisa berganti warna saat periode diganti.
- Contoh 60D (20 Agu → 13 Nov):
  - IDXFINANCE 1.365,65 → 1.246,64 = **−8,7%**;
  - IHSG 6.501,59 → 5.344,41 = **−17,8%**.
- Contoh YTD:
  - IDXFINANCE 1.550,07 → 1.246,64 = **−19,6%**;
  - IHSG 8.646,94 → 5.344,41 = **−38,2%**.
- Kalau satu penutupan hilang, garis diputus di titik itu (tidak diisi dengan angka karangan).

## 10. % Above EMA

- **% di atas EMA50** = jumlah saham dengan penutupan **lebih besar dari** `ema_50` ÷ jumlah saham yang punya `ema_50`,
  × 100. Sumbernya Feature 04, harian, saham biasa. EMA200 sama dengan `ema_200`.
- **Perubahan "vs 5 sessions"** = nilai hari ini − nilai 5 sesi sebelumnya, dalam poin persen (pp).
- Pita hijau muda (70–100%) dan merah muda (0–30%) hanya penanda area tinggi dan rendah dari desain, bukan sinyal.
- Contoh 13 Nov:
  - EMA50: 162 dari 836 saham di atas → **19,38%** (halaman: 19%);
  - 6 Nov: 86 dari 832 = 10,34% → **+9,0 pp**;
  - EMA200: 152 dari 828 = **18,36%**.
- Contoh satu saham: BBCA 13 Nov penutupan 5.500, EMA50 5.619,57 → **tidak** di atas EMA50.
- Catatan: catatan rencana (EXEC) sempat menulis "862 saham, 166 di atas". Angka itu dihitung tanpa saringan saham
  biasa. Hitungan halaman memakai saham biasa saja.

## 11. Top Movers

- Dari **semua saham** yang punya return pada periode pilihan (1D/5D/1M, Feature 01). Universe peta pasar tidak
  berpengaruh (keputusan user 2026-11-15):
  - **5 naik terbesar**: return di atas 0, diurutkan dari terbesar;
  - **5 turun terbesar**: return di bawah 0, diurutkan dari penurunan terdalam.
- Panjang batang = return ÷ return absolut terbesar di daftar itu.
- Baris bawah = jumlah saham, berapa naik, berapa turun.
- Contoh 13 Nov, semua saham, 1D: ESIP +34,72% teratas, FLMC −9,88% turun terdalam; 836 saham, 564 naik, 143 turun.
- Nama perusahaan (keterangan kotak peta pasar dan daftar saham): nama dari `IDX_Stock_Universe` yang diawali "Pt "
  tampil "PT " (`shared/company-name.ts`, aturan tampilan yang sama di semua halaman EDGE kecuali Terminal; keputusan
  user 2026-11-27, UD71). Hanya tampilan: tidak ada angka atau urutan yang berubah, dan basis data tetap apa adanya.

## 12. Foreign Flow

- **Total pasar** (IHSG, Regular), periode dihitung dalam **tanggal broker** yang berakhir di tanggal broker:

| Periode | Jumlah tanggal broker |
|---|---|
| 1D | 1 |
| 5D | 5 |
| 1M | 20 |
| 3M | 60 |

  - Beli asing = jumlah `foreign_buy_1d`; jual asing = jumlah `foreign_sell_1d`; net = beli − jual.
  - Batang hijau/merah = porsi beli dan jual dari (beli + jual).
- **Daftar saham:** 4 net beli terbesar dan 4 net jual terbesar dari **semua saham**, memakai `foreign_net_1d/5d/20d/60d`
  Feature 06 pada tanggal broker. Saham dengan net 0 tidak masuk.
- Contoh 9 Nov:
  - 1D: beli Rp 3.258,2 M, jual Rp 3.141,6 M, net **+Rp 116,6 M** (beli 50,9%);
  - 5D (3–9 Nov): net **−Rp 295,1 M**;
  - 3M (14 Agu–9 Nov): net **−Rp 30.477,5 M**;
  - BBCA net beli 1D terbesar (+Rp 523,1 M); BMRI net jual 1D terbesar (−Rp 134,5 M).

## 12b. Periode Custom

Keputusan user 2026-11-15: "yang berkaitan dengan period, kecuali IHSG, tambahkan "Custom" which user bisa pilih
periode, maksimal 1 tahun", lalu "1A Rentang tanggal "dari–sampai"", "2 A — Semua 5 panel, termasuk panel per saham".

- Lima panel punya tombol **Custom**: peta pasar, Sector Performance, % Above EMA, Top Movers, Foreign Flow. Grafik IHSG
  tidak.
- Pengguna memilih tanggal **dari** dan **sampai**:
  - paling panjang **365 hari**;
  - di dalam data yang terbit (±14 bulan ke belakang);
  - rentang memakai hari bursa pertama dan terakhir di dalamnya.
- Rentang yang ditolak diberi pesan cara memperbaikinya: lebih dari 1 tahun, terbalik, di luar data, atau tanpa hari
  bursa.
- Setiap panel menyimpan rentangnya sendiri di alamat halaman (`clr`, `spr`, `brr`, `tmr`, `ffr`).

**Rumus — sama dengan periode tetap, hanya panjangnya bebas.** Rentang [A..B]:

| Angka | Rumus |
|---|---|
| Return saham (peta pasar, Top Movers) | penutupan hari bursa terakhir ≤ B ÷ penutupan **sesi sebelum** hari bursa pertama ≥ A − 1. Ini cara Feature 01 untuk 1D/5D/1M |
| Net asing saham (peta pasar Foreign buy, daftar Foreign Flow) | jumlah `foreign_net_1d` (Regular) setiap tanggal broker di [A..B]; kosong bila saham itu tidak punya baris di rentang itu |
| Total Foreign Flow | jumlah beli dan jual asing pasar (IHSG, Regular) setiap tanggal broker di [A..B] |
| Sector Performance | return kumulatif dari sesi sebelum hari bursa pertama sampai hari bursa terakhir |
| % Above EMA | garis dari hari bursa pertama sampai terakhir; angka besar dan "vs 5 sessions" pada hari bursa terakhir |
| Warna peta pasar | pembagi = √(jumlah hari bursa) untuk Performance, Rp 120 M × √(jumlah tanggal broker) untuk Foreign buy (1D/5D/1M tetap memakai 1/2/4) |

- Data per saham ada di file **`overview-stocks`**:
  - penutupan setiap saham pada setiap tanggal series, dan net asing harian (Regular) setiap tanggal broker;
  - ±1 MB, diunduh hanya saat pengguna memilih Custom di panel per saham.
- Publisher **tidak membaca ulang** riwayat ini setiap lari. File sebelumnya dipakai lagi; yang dibaca hanya:
  - tanggal baru;
  - 3 tanggal terbaru (`RECHECK_SESSIONS`);
  - tanggal broker yang dipakai 3 tanggal itu;
  - saham baru, dan saham yang riwayat harganya ditulis ulang (bagian 13; dibaca per ticker).
- Pembacaan penuh hanya pada lari pertama dan mode manual `overview`: dipecah per 20 tanggal (`HISTORY_CHUNK`);
  Feature 06 ±75 detik dan ±1,6 GB, jadi sesudahnya restart Postgres. Perubahan rumus tidak memicu pembacaan penuh,
  karena baris harian mentah tidak bergantung pada rumus.
- Ukuran kotak peta pasar tetap ukuran pada tanggal di atas halaman (bukan rata-rata rentang Custom).
- Contoh (dev), BBCA, Custom 1 Okt – 13 Nov 2026:
  - return = 5.500 (13 Nov) ÷ 6.075 (30 Sep, sesi sebelum 1 Okt) − 1 = **−9,47%**;
  - net asing = jumlah 28 tanggal broker 1 Okt – 9 Nov = **−Rp 3.628,4 M**; data broker baru sampai 9 Nov, dan footer
    Foreign Flow menuliskannya.

## 13. Kapan file diperbarui

- Publisher membuat file Overview pada mode `daily`, `backfill` dan mode manual `overview`, **hanya bila "stempel"
  berubah**. Stempel terdiri dari:
  - tanggal harga terakhir, tanggal broker terakhir, tanggal Feature 01 dan Feature 04;
  - jumlah baris Feature 01 pada 20 tanggal pemilih;
  - isi sektor saham dan anggota daftar saham;
  - isi fungsi ukuran kotak **beserta setiap fungsi yang dipanggilnya** (sekarang `stock_market_cap`; `fnstamp.py`,
    ERRORS M717);
  - **sidik jari isi** setiap baris input yang bertanggal di **3 tanggal pasar terbaru** (`RECHECK_SESSIONS`): harga
    semua kode (termasuk market cap), bar IHSG 5 menit dan 1 jam, Feature 01, Feature 04, dan Feature 06 pada tanggal broker yang dipakai
    tanggal-tanggal itu;
  - seluruh deret arus asing pasar (Feature 06 _INDEX, IHSG, Regular);
  - jumlah hari dan jumlah harga penutupan setiap saham pada 300 tanggal series (`closes_print`, M1118);
  - sidik jari `overview.py`.
- **Kenapa 3 tanggal terbaru dicek isinya:** loader harian menulis tanggal terbaru dan bisa terlambat atau bertahap:
  - publisher jalan pada sinyal harga pukul 17:00 WIB, sedangkan bar intraday IHSG baru dimuat 17:30 WIB;
  - Feature 01 dan 04 diisi per saham oleh worker antrean;
  - pemulihan harga pagi menulis ulang tanggal kemarin;
  - ronde broker bisa menulis ulang tanggalnya.

  Dengan sidik jari isi, setiap baris yang datang terlambat atau berubah di jendela itu membuat file yang membacanya
  ditulis ulang. Biaya di dev ±0,6 detik per lari.
- **Feature 04 itu besar** (2,5 GB). Jumlah saham di atas EMA untuk tanggal di luar jendela **dibawa dari publikasi
  sebelumnya** (carry); untuk 3 tanggal terbaru selalu dihitung segar. Hitungan banyak tanggal (lari pertama, mode
  manual) dipecah per 20 tanggal (`BREADTH_CHUNK`) agar setiap kueri jauh di bawah batas waktu login publisher
  (120 detik).
- **File harian ditulis ulang** bila:
  - tanggal brokernya berubah;
  - Feature 04 tanggal itu muncul;
  - **daftar saham berubah** (saham baru atau hilang). File harian menyimpan *posisi* saham di daftar meta, jadi
    semua file harian dibangun ulang bersama meta yang baru;
  - baris arus asing pasar yang dibacanya berubah;
  - input di jendela 3 tanggal yang dibacanya berubah atau baru datang.

  Contoh: sesudah ronde broker, file 10–13 Nov ditulis ulang karena data broker 10 Nov dan seterusnya masuk. Tanggal
  yang keluar dari jendela tidak memicu apa pun.
- **Halaman:** kalau publikasi baru terbit saat halaman terbuka, permintaan file lama dijawab 409. Halaman membaca indeks
  lagi, dan bila meta atau series ikut berganti, memuat keduanya lagi sebelum file hari itu. File dari publikasi yang
  berbeda tidak pernah dicampur.
- Perubahan rumus (`overview.py`) atau fungsi ukuran kotak (atau fungsi yang dipanggilnya) membuat publisher menghitung
  **semua** file lagi. Itu pembacaan besar (±1,2 GB Feature 04): ikuti aturan restart Postgres sesudahnya (AGENTS.md).
- **Harga lama yang ditulis ulang** (split, saham bonus atau rights yang ditarik ulang; hari yang diisi atau dikoreksi):
  setiap lari membandingkan penutupan yang dibawa dari file sebelumnya dengan tabel harga, untuk semua saham dan semua
  tanggal (`moved_stocks`: jumlah hari dan jumlah harga per saham, satu kueri ±0,1 detik; ERRORS M1118). Saham yang
  berbeda dibaca ulang utuh, dan semua file harian serta hitungan EMA dibuat lagi. Sidik jari yang sama ada di stempel,
  jadi tarik ulang terbit pada lari berikutnya tanpa mode manual. Contoh: PRDA (split 1:5, 18 Des 2026) dibawa 3.060 pada
  17 Des, tabelnya 612.
- **Perbaikan data tanggal lama yang lain** (di luar 3 tanggal terbaru) tidak terdeteksi stempel. Contoh: hitung ulang
  Feature 01/04/06 tanpa perubahan harga, koreksi market cap, atau isi ulang bar intraday lama. Sesudahnya jalankan publisher mode manual
  `overview`: variabel `TERMINAL_PUBLISH_MODE=overview` (`--skip-deploys`), upload CLI kode yang sedang berjalan,
  Run Now, lalu kembalikan ke `daily` dan upload lagi. Tanpa upload, Run Now menjalankan deployment lama dengan
  variabel lamanya (mode `daily`, ERRORS M671). Kedua upload adalah deploy: perlu konfirmasi user (AGENTS.md, langkah
  sesudah update besar).

---

## Angka yang berlaku

<!-- overview-live:start -->

Ditulis oleh `scripts/overview_formulas_doc.py --write` dari kode di repo; jangan diedit dengan tangan.

| Konstanta publisher (`overview.py`) | Nilai | Arti |
|---|---|---|
| `DAY_DATES` | 20 | tanggal yang bisa dipilih (file harian) |
| `SERIES_SESSIONS` | 300 | sesi pasar di overview-series |
| `VOL_WINDOW` | 20 | jendela volatilitas (hari bursa) |
| `VOL_BASE` | 252 | pembanding persentil volatilitas (nilai sebelumnya) |
| `TURNOVER_BASE` | 20 | rata-rata turnover (tanggal broker sebelumnya) |
| `FOREIGN_SUM` | 10 | net asing KPI "10D" (tanggal broker) |
| `FLOW_PERIODS` | 1D = 1, 5D = 5, 1M = 20, 3M = 60 | periode Foreign Flow (nama, tanggal broker) |
| `INTRADAY_5D` | 5 | sesi grafik IHSG 5D (bar 1 jam) |
| `RECHECK_SESSIONS` | 3 | tanggal pasar terbaru yang isi inputnya dicek setiap lari |
| `BREADTH_CHUNK` | 20 | tanggal per kueri hitungan Feature 04 |
| `HISTORY_CHUNK` | 20 | tanggal per kueri riwayat harian per saham (overview-stocks) |
| `STOCKS_SCHEMA` | 1 | versi format overview-stocks |
| `BENCHMARK` | LQ45 | indeks pembanding (KPI kedua) |
| `OTHER` | Other | nama sektor untuk "Undefined" |

| Nilai halaman (`model.ts`) | Nilai | Arti |
|---|---|---|
| `PERF_SCALE` | `{ '1D': 1, '5D': 2, '1M': 4 }` | pembagi return sebelum langkah warna |
| `foreignScale` | `120e9 * Math.sqrt(p === 'C' ? Math.max(1, n || 1) : SESSIONS[p])` | pembagi net asing sebelum langkah warna (Rp) |
| `YEAR` | `252` | sesi "1Y" (grafik dan Kinerja Sektor) |
| `SESSIONS` | `{ '1D': 1, '5D': 5, '1M': 20, '3M': 60 }` | sesi per periode |
| `CUSTOM_MAX_DAYS` | `365` | panjang maksimum rentang Custom (hari) |

| Kode | Sumber | Sidik jari (md5) |
|---|---|---|
| `overview.py` | `apps/terminal-publisher/overview.py` (= `CODE` publisher) | `8a152a5f72d349d3dac46d0b410b010b` |
| `model.ts` | `apps/edge-bff/overview/src/model.ts` | `41c726bf8eee6a85b4afee42edd0b86e` |
| `overview_stock_size` | isi fungsi di `database/migrations/20261214_004_overview_size_market_cap.sql` | `c92044bc9b3f37ce497a4fa30212a332` |

<!-- overview-live:end -->
