# Metode tes per setup (langkah C)

User 2026-12-18: "catat bagaimana kamu melakukan tes per setup. Karena itu bagian yang paling berat yang tidak bisa dilakukan
menggunakan mesin Excel biasa. Resultnya harus seperti kira-kira HTML terlampir nanti. Grid line dan lain-lain semua harus
terdokumentasi dengan baik. We have to make this systemized." Lampirannya: halaman drill-down H1a (`drill_page.py`).

Dokumen ini adalah resep lengkap langkah C dalam alur user (2026-12-18): **ide (A) > setup (B) > tes per setup dan statistiknya
(C) > aturan saringan, disepakati bersama per jenis strategi, lalu saring (D) > masuk Git untuk fase alpha (E)**. Semua angka batas
di bawah ini ada di kode yang disebut. Mengubah angka berarti mengubah kode dan dokumen ini sekaligus.

> **Proses gabungan (user 2026-12-19):** drill dan kamus kini satu proses di seluruh data (cari 2023–2025, cek 2026), dan semua
> drill diulang dengannya. Resepnya ada di **bagian 11**. Bagian 0–10 tetap berlaku untuk cara membaca halaman, metrik, dan aturan
> kejujuran, tapi drill tidak lagi dijalankan di data latihan saja.

## 0. Satu perintah

```bash
python3 -I verification/research/pullback/setup_test.py FP_DIR IND_DIR MARKET_DIR OUT_DIR H1a H1c+
```

Atau `--all` untuk semua setup di daftar. Untuk setiap setup, perintah ini menulis `drill_<ID>.json` dan `drill_<ID>.html`, lalu
`setup_stats.json` dan `ringkasan_setup.html` (semua setup berdampingan). Masukannya disiapkan oleh langkah 1–4.

## 1. Data (sekali, dibaca saja dari dev, tidak masuk Git)

| Langkah | Perintah | Hasil |
|---|---|---|
| Harga | `export_prices.py OUTDIR TICKER...` | harian sejak 2018, 4 jam sejak 2020, 1 jam sejak 2023, per saham (dan `IHSG` untuk jam sesi dan kondisi pasar) |
| Broker | `export_broker.py OUTDIR SEED_DIR TICKER...` | `IDX_Broker_Summary` sejak 2018 per saham |
| Indikator | `compute_all.ts DATA PROFILE OUT` (dengan `MARKET=`), lalu `WEEKLY=1` | semua 67 indikator EDGE (setelan bawaan) di 1D/4h/1h/mingguan, 46 indikator Flow harian; dihitung dengan kode EDGE sendiri |
| Cermin | `mirror_prices.py` lalu `compute_all.ts` lagi | harga dibalik (K / harga) untuk uji sisi jual; tanpa Flow |
| Uji kausal | `compute_all.ts` dengan `CUT=0.35/0.55/0.75/0.9`, lalu `causality_check.py` | setiap kolom sama di data penuh dan data dipotong; terakhir 332 kolom, 0 yang membaca masa depan |

Saham: KOMPAS100. Periode latihan: harian 2018 – Juni 2025, 4 jam 2020 – Juni 2025, 1 jam 2023 – Juni 2025. Periode uji akhir Juli
2025 – Desember 2026 **terkunci** (`LOCK.json`): tidak ada langkah di dokumen ini yang membacanya.

## 2. Sinyal, label, pembanding

- **Sinyal** (`boa.py`): tembus Candle A (Alpha Price Action BUY, lookback 30, wick) di timeframe sinyal. B = BULL Alpha Extract,
  O = candle pertama titik merah Alpha Volatile di bawah pita. B dan/atau O harus terjadi sebelum A atau di candle A, paling jauh
  30 candle. Satu sinyal per Candle 1. Entri: open candle sesudah A.
- **Label** (`label_v3.py`, `LOCK.json` version_3): **works** = close ≥ Reward (entri + 2 × (entri − low Candle 1)) sebelum ada
  close < Risk (low Candle 1), tanpa batas waktu. **Tidak** = close < Risk lebih dulu. Hasil trade = close penentu ÷ entri − 1 −
  0,4%. Yang belum selesai sampai akhir data latihan disisihkan.
- **Pembanding** (candle acak dengan kondisi sama): untuk setiap sinyal, 20 candle acak dari saham, timeframe, dan tahun yang sama,
  dengan struktur (Alpha Bullish Price Structure), Stochastic oversold, tersil kedalaman di bawah SMA 50, dan tersil volatilitas
  (NATR) yang sama. Risk diambil pada jarak ATR yang sama, Reward 2R, aturan close yang sama. **Alpha** = hasil sinyal dikurangi
  hasil pembanding.

## 3. Ciri (fingerprint) setiap sinyal (`fingerprint.py`, lalu `relabel_features.py`)

Semua dihitung di candle sinyal, hanya dari data yang sudah diketahui saat itu.

| Kelompok | Isi |
|---|---|
| Timeframe sinyal | semua output 67 indikator; grid MA (EMA dan SMA 9, 10, 13, 20, 21, 26, 34, 50, 55, 89, 100, 144, 150, 200, 250: di atas/di bawah, jarak dalam ATR, kemiringan 5 candle); struktur V2 (HH/LH, HL/LL); divergence (candle sejak bull/bear div, dalam 30 candle) |
| Timeframe lain | hal yang sama di timeframe lebih kecil dan lebih besar, masing-masing di candle terakhirnya yang sudah selesai: 1D melihat 4h, 1h, mingguan; 4h melihat 1h, harian, mingguan; 1h melihat 4h, harian, mingguan |
| Kaki pullback | untuk osilator: nilai terendah, tertinggi, dan perubahan dari Candle 1 ke tembus |
| Flow | 46 indikator Flow harian (sinyal intraday memakai sesi sebelumnya); jalur FL34/FL56: nilai di candle A dibanding 5 dan 8 hari sebelumnya |
| Bentuk setup | risk (% dan ATR), kedalaman, panjang kaki, gap entri, posisi close candle tembus, jarak B/O ke A, urutan |
| Pasar dan likuiditas | IHSG vs SMA 50/200, return 20/60 hari; nilai transaksi 20 hari; level harga |
| Konstelasi indeks (sejak 2026-12-18) | setiap indeks di folder `MARKET_IND` (sekarang IHSG): semua indikator EDGE dan grid MA di 1 jam, 4 jam, harian, mingguan, masing-masing di candle terakhir yang sudah selesai saat sinyal close (1 jam: candle yang sama; 4 jam: candle 4 jam terakhir yang selesai; harian: sesi sebelumnya; mingguan: minggu sebelumnya). Kolom `mkt_<NAMA>_<tf>:`. Indikator volume kosong karena indeks tidak punya volume. Indeks baru, misalnya indeks sektor, cukup ditambahkan ke folder itu. |

**Penyetaraan antar saham:** garis harga menjadi jarak ke close dalam ATR; selisih harga dalam ATR; volume dibagi rata-rata 20
candle; deret kumulatif menjadi perubahan 20 candle dibagi simpangan baku 120 candle; Rupiah Flow dibagi nilai transaksi 20 hari.
Keputusan "kolom ini level harga" dibuat **sekali per kolom dari semua saham** (`decide_price_levels`), dan berlaku juga untuk
indeks. Nama ciri diambil dari registry EDGE (`names.py`).

**Membangun ciri indeks:**
1. `compute_all.ts` dijalankan dengan folder data berisi indeks itu, misalnya IHSG dari file pasar, dan hasilnya ditulis ke foldernya
   sendiri, terpisah dari folder saham. `WEEKLY=1` membuat mingguannya.
2. `MARKET_IND=<folder> add_market.py FP_DIR IND_DIR MARKET_DIR SIGNALS_CSV OUT_DIR 1h` menambahkan kolomnya di samping ciri yang
   sudah ada, tanpa mengubah ciri lama.
3. Uji kausal IHSG (2026-12-18): dipotong di 60% dan 85%, 4.281.712 nilai harian, 4 jam dan 1 jam, 0 yang membaca masa depan.

## 4. Daftar setup (`candidates.py`)

`CANDIDATES` (setup dasar) dan `TUNED` (setup dasar + satu ciri) membentuk satu daftar, `all_setups()`. Setup baru ditambahkan
di sini sebagai daftar syarat. Syarat bisa berupa fungsi atas kolom ciri, atau `"q80:<ciri>"` (ciri di persentil 80 ke atas
semua sinyal timeframe itu). Setelah itu `setup_test.py <ID>` langsung bisa dijalankan.

## 5. Tes per setup (`drill.py`)

**Pembagian data latihan:** bagian **cari** (awal) dan bagian **cek** (akhir; tidak pernah dipakai mencari).

| Timeframe | Cari | Cek |
|---|---|---|
| 1 jam | 2023-01-01 s/d 2024-12-31 | 2025-01-01 s/d 2025-06-30 |
| 4 jam | 2020-01-01 s/d 2023-12-31 | 2024-01-01 s/d 2025-06-30 |
| Harian | 2018-01-01 s/d 2022-12-31 | 2023-01-01 s/d 2025-06-30 |

**A. Peta nilai (grid).** Setiap ciri dibagi **5 kelompok kuintil** dari nilai sinyal setup itu (ciri kode dengan ≤ 6 nilai: per
nilai). Kelompok dengan kurang dari 10 sinyal dibuang. Per kelompok: sinyal, works, pembanding, alpha, expectancy, alpha
expectancy, dan alpha expectancy di bagian cek (ditampilkan bila ≥ 8 sinyal cek). Satu indikator ditampilkan berdampingan di
setiap timeframe.

**B. Aturan kombinasi, kedalaman ditentukan data.** Pencarian beam di bagian cari:
- kandidat syarat: setiap ciri ≤ persentil 20 atau 40, atau ≥ persentil 60 atau 80 (dari bagian cari), atau satu nilai kode
  (minimal 20 sinyal);
- syarat ditambah satu per satu selama sisa sinyal ≥ **50** dan alpha naik ≥ **2 poin**;
- lebar beam **20**, kedalaman maksimal **6**;
- ciri yang bergerak bersama ciri yang sudah ada (|korelasi peringkat| > **0,8**) tidak ditambah;
- aturan yang memilih sinyal yang persis sama digabung;
- jumlah kondisi yang dicoba dicatat (misalnya 35.294 untuk H1a).

Setiap aturan lalu diukur di bagian cek.

**C. Model skor.** XGBoost (300 pohon, kedalaman 3, laju 0,05, subsample 0,8, kolom 0,3, min_child_weight 20) dilatih di bagian
cari dari **semua** sinyal timeframe itu, dengan target works. Lalu dinilai di bagian cek: AUC populasi, dan sinyal populasi
serta sinyal setup dibagi tiga menurut skor. Pengaruh ciri diukur dengan SHAP (kontribusi pohon sendiri) pada sinyal setup.
Arahnya adalah korelasi peringkat antara nilai ciri dan kontribusinya.

**D. Metrik dan ketahanan** (`metrics.py`): lihat bagian 6.

## 6. Metrik (`metrics.py`)

| Metrik | Rumus |
|---|---|
| Win rate (rentang) | works ÷ sinyal; rentang 95% Wilson |
| Rata untung / rugi | rata-rata hasil trade works / tidak (sesudah biaya) |
| Payoff | rata untung ÷ |rata rugi| |
| Expectancy | rata-rata hasil semua trade sesudah biaya |
| Profit factor | jumlah hasil positif ÷ |jumlah hasil negatif| |
| Alpha expectancy | expectancy − expectancy pembanding |
| Hold | candle sampai close penentu ÷ candle per hari (1 jam 6,99; 4 jam 2,0; harian 1; diukur dari IHSG) |
| Exp per hari | expectancy ÷ hold |
| Sinyal per bulan | sinyal ÷ bulan periode |
| Rugi beruntun terpanjang | trade diurutkan waktu masuk |
| Drawdown terdalam | penurunan terdalam dari jumlah hasil berurutan; halaman menampilkannya untuk 10% modal per trade |
| Trade terburuk | hasil terendah |
| Untung dari 5 trade terbaik | jumlah 5 hasil tertinggi ÷ jumlah hasil positif |
| Expectancy per tahun, saham positif | per tahun kalender; saham dengan ≥ 3 sinyal yang rata-ratanya > 0 |
| Rentang 95% expectancy | bootstrap 2.000 kali yang mengambil ulang **tanggal sinyal** (sinyal satu hari diambil bersama) |
| Effective sample size | varians hasil satu trade ÷ varians rata-rata dari bootstrap |
| Tanggal masuk unik | jumlah tanggal sinyal berbeda |
| Overlap / overlap saham sama | % trade yang masa terbukanya bertemu dengan trade lain / dengan trade saham yang sama |
| Posisi bersamaan rata / maks | jumlah trade terbuka per hari bursa |
| Sinyal ditolak, modal terpakai | semua sinyal berurutan, 10 posisi × 10% modal; posisi terpakai sampai close penentu; sinyal saat 10 posisi penuh ditolak; modal terpakai = rata-rata posisi terisi per hari ÷ 10 |
| Tanpa 5 terbaik | expectancy sesudah 5 hasil tertinggi dibuang |
| Perkiraan sinyal uji akhir | sinyal per bulan × 18 |

## 7. Cara membaca halaman (`drill_page.py`)

1. **Ringkasan:**
   - metrik inti untuk semua latihan, bagian cari, dan bagian cek, dengan **rentang 95% expectancy** di setiap baris (hijau bila
     seluruh rentang di atas nol), lalu satu baris **Tumpang-tindih** per bagian: tanggal berbeda, ESS, overlap (dan saham sama),
     posisi bersamaan rata-rata dan maksimum, sinyal ditolak dan modal terpakai (10 posisi × 10%), expectancy tanpa 5 terbaik;
   - tabel risiko dan ketahanan;
   - tabel keyakinan dan tumpang-tindih.
2. **Model skor:**
   - metrik per sepertiga skor, untuk populasi dan untuk setup (bagian cek), dengan rentang 95% dan baris Tumpang-tindih;
   - 25 ciri dengan pengaruh terbesar dan arahnya (+ berarti nilai lebih tinggi menaikkan peluang works).
3. **Aturan kombinasi:**
   - satu kartu per aturan: syarat, metrik bagian cari dan cek dengan rentang 95% expectancy, baris Tumpang-tindih (cari dan cek),
     serta risiko dan ketahanan (klik). User 2026-12-18: "Next harus di show semua di each H1A yang di drill ... Confidence
     expentancy harus di show, trade overlapo metrics kasih saya ringkasannya";
   - label **bertahan** = di bagian cek ≥ 20 sinyal, expectancy > 0, alpha expectancy > 0;
   - label **sampel cek kurang** = kurang dari 20 sinyal cek;
   - label **tidak bertahan** = sisanya.
4. **Peta nilai (grid):**
   - satu kartu per indikator, baris = timeframe (1 jam, 4 jam, harian, harian flow, mingguan, setup/pasar), kolom = 5 kelompok nilai;
   - isi sel: alpha expectancy (tebal), expectancy, win rate dan jumlah sinyal, rentang nilai, alpha expectancy di bagian cek;
   - **warna** = alpha expectancy sel dikurangi alpha expectancy rata-rata setup: hijau berarti rentang ini menguatkan setup, merah
     melemahkan; warna penuh di ±3 poin;
   - kartu diurutkan dari beda terbesar antar-sel. Satu sel berisi sekitar seperlima sinyal setup, jadi bacalah pola yang searah
     di beberapa sel dan yang muncul juga di angka cek.
5. **Ringkasan semua setup** (`ringkasan_setup.html`): satu baris per setup dengan metrik di atas, ditautkan ke halamannya.

## 8. Aturan kejujuran

- Hanya data latihan. Periode uji akhir dibaca sekali, sesudah klaim dikunci dan dengan "go" user.
- Setiap angka "cari" sudah terangkat oleh banyaknya percobaan. Di dalam drill (aturan kombinasi, model skor, peta nilai)
  yang dipercaya adalah angka **cek** dengan sampel cukup.
- **Angka cek di tingkat setup bukan uji bersih** (dicatat 2026-12-18). Setup dasar (D1 sampai H1c) dipilih dari sisir
  fingerprint, dan versi "+" dari tuning (`tune.py`), keduanya membaca seluruh data latihan termasuk bagian cek. Jadi
  kolom "Exp. cek" di ringkasan dan baris cek di ringkasan atas halaman drill sudah ikut terangkat oleh pemilihan itu.
  Uji bersih untuk sebuah setup hanya uji akhir.
- Belum ada saringan "layak". Aturan saringan disepakati bersama per jenis strategi (user 2026-12-18: "Filternya harus kita agree
  bersama dulu nanti untuk setiap nature strategy").
- Data pasar dan halaman berisi data pasar tidak masuk Git. Yang masuk hanya kode, dokumen, dan ringkasan angka.

## 9. Batasan yang diketahui

- Drawdown dan modal menganggap setiap sinyal diambil dengan ukuran sama. Sinyal yang tumpang-tindih tidak dihitung bersih.
- Pembagian cari/cek di 1 jam hanya memberi 6 bulan cek. Setup yang jarang muncul punya sedikit sinyal cek.
- Daftar saham adalah anggota KOMPAS100 saat ini (bias saham yang bertahan).
- Kolom teks (kelas B/O/A, jalur flow FL34/FL56 seperti "membaik_negatif") tidak terbaca oleh drill pertama H1a dan uji akhirnya:
  pandas 3 memberi tipe `str`, sedangkan `drill.py` hanya mengubah tipe `object` menjadi kode, dan aturan serta peta nilai membaca
  angka saja (dicatat 2026-12-18). Diperbaiki dengan persetujuan user ("ya", 2026-12-18): `drill.is_text` membaca kolom kata
  sebagai level di aturan (`is`), peta nilai (`word`) dan model (kode dengan kategori yang dibekukan). Berlaku sejak drill kedua H1a.

## 10. Uji akhir per setup (`final_test.py`; pertama kali untuk H1a, 2026-12-18)

User 2026-12-18: "Semuanya dibawa maju untuk kita cek", "Go uji akhir H1a", "Ikutkan model dan H1a+". Semua isi halaman drill
diuji sekali di periode akhir yang dikunci, tanpa memilih dulu. Urutannya tetap:

| Langkah | Perintah | Hasil |
|---|---|---|
| 1. Bekukan | `drill.py` (menyimpan definisi), lalu `final_test.py freeze DRILL_JSON MODEL_JSON IND_DIR SIGNALS_CSV OUT_LOCK` | `lock_final_<ID>.json`: setup dasar dan versi +, aturan 1–20 (ciri, operator, ambang), setiap baris peta nilai (batas kuintil atau level), model (SHA-256 berkas, kolom, batas sepertiga), keputusan skala harga, batas tersier pembanding. **Di-commit sebelum periode akhir dibaca.** |
| 2. Periksa pipeline | `final_test.py check LOCK IND_DIR MARKET_DIR FP_DIR SIGNALS_V3_CSV OUT_DIR N_STOCKS` | sinyal latihan beberapa saham dibangun ulang dengan pipeline akhir (harga dibaca penuh, label dibaca sampai akhir latihan) dan dibandingkan dengan ciri dan label latihan. Harus 0 kolom berbeda dan label 100% sama sebelum lanjut. |
| 3. Jalankan sekali | `final_test.py run LOCK DRILL_JSON MODEL_JSON IND_DIR MARKET_DIR OUT_DIR` | sinyal 1 Juli 2025 sampai akhir data, label versi 3 sampai akhir data (yang belum selesai disisihkan dan dihitung), pembanding berkondisi sama, ciri dengan skala yang dibekukan; lalu setiap item diukur dan diberi label |
| 4. Halaman | `drill_page.py DRILL_JSON OUT_HTML FINAL_JSON SETUP_STATS_JSON` | halaman drill yang sama dengan baris **uji akhir** di setiap tabel, label akhir di setiap kartu aturan, baris "akhir" di setiap kotak peta nilai, pilihan warna menurut latihan atau uji akhir, dan kotak "Hasil uji akhir" di atas |

**Label** (sama dengan halaman): bertahan = ≥ 20 sinyal akhir yang selesai, expectancy sesudah biaya > 0, alpha expectancy > 0;
kuat = batas bawah rentang 95% juga > 0 (setup); tidak terbaca = < 20; tidak bertahan = sisanya.

**Pembanding kebetulan:**
- Per baris peta nilai: kelompok terbaik vs terburuk di latihan. Kalau kebetulan, 50% tetap berurutan. Baris saling terkait, jadi
  ini bukan bukti terpisah per baris.
- Per kotak: sisi terhadap setup.
- Aturan: berapa yang di atas setup dasarnya. Kalau kebetulan, separuh.
- Model: AUC populasi terhadap 0,5, dan urutan sepertiga.

**Yang ditemukan saat membangun pipeline akhir:**
- Keputusan skala yang dibuat dari deret satu saham (cukup nilai, kode ≤ 6 level, garis harga yang tidak diputuskan global,
  osilator leg) harus dibuat dari baris latihan saham itu (`fingerprint.DECIDE_BEFORE`). Kalau tidak, saham dengan riwayat
  pendek berubah skala. Contoh: swing high 9800 di latihan menjadi 3,05 ATR.
- Lingkungan Python: `drill.py`, `final_test.py` dan `setup_test.py` membutuhkan XGBoost dan pandas 3.1 (virtualenv riset di
  scratchpad). `python3` sistem tidak punya XGBoost.

Hasil H1a: `results/final_H1a.md`.


## 11. Proses gabungan: drill dan kamus di seluruh data (`pipeline.py`, `run_pipeline.sh`; pertama kali untuk H1c+, 2026-12-19)

User 2026-12-19: "Semua data drill sudah dites menggunakan data dari 2023 sampai 2026 belum? ... Aturannya kan dicek seluruh
populasi.", "Kenapa nggak langsung drill dan kamus langsung dijadikan satu?", "Catat ya, kalau gitu drillnya mesti diulang.", lalu
"H1C+." (mulai bangun dan jalankan untuk H1c+ dulu).

| Langkah | Perintah | Hasil |
|---|---|---|
| 1. Populasi (sekali untuk semua setup 1 jam) | `MARKET_IND=<IHSG> python3 -I pipeline.py population LOCK_JSON IND_DIR MARKET_DIR POP.pkl` | semua sinyal B/O/A 1 jam dari awal sampai akhir data; label versi 3 dibaca sampai akhir data (trade yang belum selesai disisihkan dan dihitung); pembanding berkondisi sama; ciri seperti yang dibaca drill (skala per saham diputuskan dari barisnya sebelum 2025-07-01 dengan keputusan level harga yang dibekukan di LOCK_JSON); konstelasi IHSG. `POP.json` mencatat jumlahnya. |
| 2. Setup sampai uji 1–4 | `PY=… IND=… MARKET=… SETUP_DESC="…" run_pipeline.sh SETUP_ID POP.pkl WORK_DIR` | pilih sinyal setup (syaratnya dibaca dari `candidates.py`), drill1 tanpa konstelasi IHSG dan drill2 dengan konstelasi IHSG (berjalan bersamaan), kamus, saringan 5 langkah, cek terpisah, kelompok, modal 10 juta, uji 1–4, halaman kamus |
| 3. Halaman drill | `drill_page.py WORK_DIR/drill{1,2}/drill_<ID>.json OUT_HTML` | halaman yang sama dengan sebelumnya, teks periodenya dibaca dari ringkasan drill |
| 4. Handoff | `SETUP=<ID> SETUP_DECISION='"…" (tanggal)' handoff.py WORK_DIR IND_DIR DRILL1:MODEL1,DRILL2:MODEL2 LOCK_JSON SPEC_DIR VECTOR_DIR`, lalu `handoff_check.py SPEC VECTOR_DIR` | spec, syarat, vektor; pemeriksa membangun ulang setiap keluarga dari spec saja |

**Periode di dalam drill** (`DRILL_START`, `DRILL_SPLIT`, `DRILL_END`; `run_pipeline.sh` mengisi 2023-01-01, 2026-01-01, dan hari
sesudah sinyal terakhir populasi):
- batas kelompok peta nilai (kuintil) dihitung dari **seluruh** sinyal setup. Hasil trade tidak dipakai untuk membuat batas ini;
- ambang aturan (persentil 20/40/60/80) dihitung dan aturan dicari di **bagian cari** (2023–2025), lalu diperiksa di **bagian cek** (2026);
- model skor dilatih di bagian cari populasi, lalu dinilai di seluruh data. Batas sepertiganya dari skor sinyal setup di bagian cek;
- kamus mengukur setiap setup detail di seluruh data. Kolom tahun **2026 sama dengan bagian cek**.

**Cara membaca kamus gabungan.** Aturan dan sepertiga model **dipilih** di bagian cari. Jadi angka seluruh data mereka memuat
data yang dipakai untuk memilih, dan cenderung terlalu bagus. Satu-satunya bagian yang tidak dipakai untuk memilih adalah 2026
(bagian cek). Kotak peta nilai tidak dipilih: semua kotak masuk kamus. Uji 1 (Romano–Wolf) mengoreksi banyaknya setup detail di
kamus, tetapi tidak mengoreksi pencarian aturan di drill (puluhan ribu syarat). Karena itu setiap laporan menunjukkan angka 2026
di samping angka seluruh data.

**Pemeriksaan pipeline.** Populasi H1a yang dipilih dari populasi gabungan sama persis dengan bangunan kamus H1a sebelumnya:
457 dari 457 sinyal, dan 2.792 kolom ciri bernilai sama. `dictionary_verify.py --all` membangun ulang 200 setup detail tanpa kode
kamus dan membandingkannya dengan halaman drill serta kamus.

**Yang diubah supaya proses berlaku untuk setup mana pun:**
- syarat setup ditulis sebagai data (`candidates.spec_of`: ciri, operator, nilai), dan handoff membacanya dari situ. Uji
  menunjukkan mask 15 setup tetap sama sebelum dan sesudah perubahan;
- kepekaan uji 4 membaca bagian cari dari ringkasan setiap drill (bukan tanggal tetap dan bukan syarat H1a);
- nama berkas hasil memakai nama setup (`kelompok_<setup>`, `modal_10jt_<setup>`, `saringan_dan_uji_<setup>.csv`), dan periodenya
  dibaca dari sinyal.

**Timeframe lain (pertama kali harian untuk D2+, user 2026-12-19: "siapkan data untuk d2+ dan drill d2+").**
- `pipeline.py population … OUT.pkl 1D pb/boa3/signals_v3.csv` membangun populasi timeframe itu.
- Batas tersier pembanding diambil dari lock bila ada (1 jam). Bila tidak, dihitung dengan resep `label_v3.py` dari baris
  sebelum Juli 2025, untuk saham yang punya sinyal latihan di timeframe itu. Resep ini mereproduksi persis batas 1 jam di lock.
- `run_pipeline.sh` memulai bagian cari di awal data timeframe (`metrics.TRAIN`: 1 jam 2023, 4 jam 2020, harian 2018). Bagian
  cek tetap 2026.
- Pemeriksaan populasi harian terhadap ciri latihan harian: 3.895/3.895 sinyal, label 100% sama, 1.585 kolom bernilai sama.

**Batasan.**
- Populasi tidak memuat kolom `gate:` (EMA timeframe di atasnya dari `boa.py`). Drill dan model tidak membacanya, dan syarat
  setup D1–D3, D2+ dan semua setup 1 jam tidak memakainya. Setup H4c, H4c+ dan H4c+b memakai `gate:D>EMA200`, jadi populasi 4 jam
  perlu kolom itu sebelum ketiganya dijalankan.
- Versi "tanpa IHSG" membuang konstelasi IHSG (`mkt_`), tetapi tetap memuat empat ciri IHSG dasar (`ihsg_vs_sma50`,
  `ihsg_vs_sma200`, `ihsg_ret20`, `ihsg_ret60`), sama seperti drill-drill sebelumnya.
