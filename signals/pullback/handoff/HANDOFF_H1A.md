# Handoff setup H1a dan 710 setup detail-nya

User 2026-12-19: "Oke coba kirim handoffnya, ini nanti akan jadikan based pembuatan 710 signal, jadi kriteria kondisi harus cukup as clear
as possible. Kasih juga result2 lengkap yang tadi sempat dikirim dalam 1 bundle saja."

Dokumen ini untuk AI atau sesi lain yang akan **membangun 710 sinyal**. Setiap sinyal adalah setup H1a ditambah satu set syarat. Semua
definisi dibuat otomatis dari kode dan file beku yang menghasilkan riset (`verification/research/pullback/handoff.py`), jadi isinya sama
persis dengan yang dihitung.

## 0. Status (baca dulu)

- **H1a sendiri punya keunggulan.** Alpha sekitar +2 poin per trade di atas candle acak berkondisi sama, bertahan di semua periode,
  termasuk uji akhir Juli 2025 – Desember 2026.
- **710 setup detail hanya lolos saringan kualitas dasar.**
  - Tidak ada yang lolos uji data-snooping (Romano–Wolf: t terbaik 4,07, batas 4,69).
  - PBO 0,43: memilih yang teratas hampir sama dengan memilih H1a.
- **Statusnya: hipotesis untuk uji maju, bukan aturan yang terbukti.** Setiap sinyal di spec membawa status ini di field `status`.

## 1. Isi handoff

| File | Isi | Di Git |
|---|---|---|
| `H1a_spec.json` | spesifikasi lengkap yang bisa dibaca mesin: setup, data, aturan candle yang dibaca, penyetaraan, definisi setiap ciri (803), dan 710 sinyal (syarat persis, statistik, uji, anggota keluarga) | ya |
| `H1a_conditions.csv` | satu baris per syarat dari 710 sinyal (730 baris): ciri, aturan, timeframe, candle yang dibaca, statistik | ya |
| `HANDOFF_H1A.md` | dokumen ini | ya |
| `vectors/H1a_signals.csv` | 457 kejadian H1a: saham, bar sinyal, urutan B/O/A, bar dan harga entry, stop (low Candle 1), target 2R, bar dan harga keluar, hasil | bundel saja |
| `vectors/H1a_family_signals.csv` | nomor kejadian yang dipilih setiap sinyal | bundel saja |
| `vectors/H1a_feature_values.csv` | nilai 803 ciri di setiap kejadian | bundel saja |
| `universe_KOMPAS100.txt` | 100 saham | bundel saja |
| `handoff_check.py` | pemeriksa: menerapkan syarat dari spec ke nilai ciri dan membandingkan dengan hasil riset | Git (`verification/research/pullback/`) |

**Uji terhadap spec ini sendiri:** `handoff_check.py` hanya membaca spec dan vektor, tanpa kode riset. Hasilnya **710/710 sinyal sama
persis** dalam kejadian yang dipilih, jumlah sinyal, win rate, dan expectancy. Catatan: banyak nilai ciri (terutama IHSG) sama persis
dengan ambang. Bacalah angka sebagai double penuh; di pandas pakai `float_precision='round_trip'`. Kalau tidak, sebagian sinyal bergeser.

## 2. Setup H1a (pemicu)

Timeframe 1 jam, hanya beli. Semua syarat di bawah wajib.

| Unsur | Definisi |
|---|---|
| **A (pemicu)** | Alpha Price Action BUY (I56; lookback 30, sumber tembus High) `break_a = 1` di bar t. **Candle 1** = low terendah dari 30 bar selesai sebelum t (kalau ada yang sama, ambil yang terbaru). **Candle A** = bar lebih tua pertama yang high-nya di atas high Candle 1. Tembus = high bar t di atas high Candle A. |
| **B** | Alpha Extract (I59, bawaan) `bull = 1`: BDO memotong ke atas −Upper atau −Extreme |
| **O** | Alpha Volatile (I54, bawaan) `outside_down = 1`; hanya bar pertama setiap rangkaian yang dihitung |
| **Urutan** | **minimal salah satu** dari B atau O terjadi di bar t atau dalam 30 bar sebelumnya (B dan O terakhir). "A saja" bukan H1a. |
| **Filter harian** | **Selalu wajib:** Alpha Stochastic (I63; tuner 5, overbought 60, oversold −60) `in_os = 1` di **sesi harian terakhir sebelum tanggal sinyal**, artinya WT1 di bawah −60 |
| **Satu sinyal per gerakan** | satu sinyal per saham per bar Candle 1: tembus pertama dari pullback itu |
| **Entry** | open bar t + 1; tidak ada trade kalau entry ≤ low Candle 1 |
| **Stop loss** | close 1 jam pertama **di bawah** low Candle 1 |
| **Take profit** | close 1 jam pertama **≥ entry + 2 × (entry − low Candle 1)** |
| **Keluar** | di close itu, mana yang lebih dulu, tanpa batas waktu; biaya 0,4% pulang-pergi |
| **Kapan syarat dibaca** | di close bar t. Ciri bentuk yang memakai harga entry (`shape_R_pct`, `shape_gap_atr`, `shape_R_atr`) dibaca di open t + 1, sebelum order. |

Aturan modal yang dipakai di hasil: 10% modal per sinyal (kas + posisi terbuka pada harga beli), lot 100 lembar, maksimal 10 posisi.
Sinyal yang datang saat 10 posisi penuh, atau terlalu mahal untuk 1 lot, dilewati.

## 3. Candle mana yang dibaca saat sinyal

Ini sumber kesalahan paling umum. Ikuti persis:

| Awalan nama ciri | Yang dibaca |
|---|---|
| `1h:`, `leg:`, `shape_*`, `price_log`, `cls` | bar sinyal (1 jam) itu sendiri, di close-nya |
| `higher_4h:` / `mkt_IHSG_4h:` | bar 4 jam terakhir saham / IHSG yang **sudah selesai** saat bar sinyal close. Bar 4 jam selesai di open + 4 jam, dibatasi akhir sesi hari itu menurut kalender IHSG. |
| `mkt_IHSG_1h:` | bar 1 jam IHSG yang selesai bersamaan dengan bar sinyal |
| `higher_1D:`, `D:` (flow broker), `mkt_IHSG_1D:`, `flowpath:`, `liq_*`, `ihsg_*` | **sesi harian terakhir sebelum tanggal sinyal** |
| `higher_1W:` / `mkt_IHSG_1W:` | **minggu penuh terakhir sebelum minggu sinyal**. Bar mingguan dibangun dari harian: minggu ISO, kuncinya sesi terakhir minggu itu. |

## 4. Penyetaraan nilai (sebelum dibandingkan dengan ambang)

Ambang di spec berlaku untuk nilai yang **sudah disetarakan**:

1. **Per saham, dihitung dari baris sebelum 2025-07-01:**
   - kolom dengan kurang dari 30 nilai dibuang (kosong);
   - kolom dengan ≤ 6 nilai berbeda dipakai apa adanya (flag atau kode).
2. **Garis harga:** (nilai − close) ÷ ATR(14) dari bar yang sama. Kolom mana yang termasuk garis harga sudah dibekukan per timeframe di
   `frozen_price_level_decisions`. Kalau kolomnya tidak tercantum dan unit registry-nya `price`, keputusannya diambil dari baris latihan
   saham itu: median |nilai|/close antara 0,5 dan 2, dan korelasi dengan close > 0,8.
3. **Selisih harga:** ÷ ATR(14).
4. **Volume:** ÷ rata-rata 20 bar nilai absolutnya.
5. **Deret kumulatif:** (nilai − nilai 20 bar lalu) ÷ simpangan baku 120 bar.
6. **Flow rupiah:** ÷ rata-rata 20 sesi close × volume. **Flow lot:** × 100 ÷ rata-rata volume 20 sesi.
7. **Selain itu** (osilator, persen, rasio): apa adanya.

Peringatan yang sudah ditandai di spec (`warning`): beberapa ciri IHSG adalah level indeks yang tidak disetarakan, misalnya KAMA IHSG.
Nilainya level IHSG itu sendiri, sehingga lebih berfungsi sebagai penanda waktu daripada kondisi pasar.

Rumus ciri buatan riset ada di setiap entri `features`:
- grid MA: EMA dengan seed rata-rata n close pertama, SMA; `above`, `dist_atr`, `slope5_atr`;
- struktur V2, candle sejak divergence;
- kaki pullback: `leg:<kolom>:min|max|from_c1`, dari Candle A sampai bar sinyal;
- ciri bentuk, jalur flow FL34/FL56, ringkasan IHSG.

Indikator EDGE memakai kodenya sendiri (`calc/indicators.ts`, parameter bawaan). Flow memakai parameter bawaan dengan side = both. Nama
yang memuat `[grup.investor]` berarti kursi Broker Strength.

## 5. 710 sinyal (setup detail)

Setiap entri `families` adalah satu sinyal: `signal_id` (misalnya `H1a-K1957`), `conditions_all_must_hold` (**semua** harus benar), statistik
(`measures`), modal 10 juta (`capital_10m`), uji (`tests`), `status`, dan `members`. Anggota keluarga adalah setup detail lain yang
memilih ≥ 80% sinyal yang sama; mereka variasi, bukan sinyal terpisah.

**Arti syarat:**

| type | Aturan |
|---|---|
| `range` | nilai ≥ `from_inclusive` **dan** nilai < `to_exclusive` (batas yang kosong berarti terbuka). Halaman drill menulis kelompok pertama sebagai "≤ a" dan terakhir "> b"; perhitungan sebenarnya < a dan ≥ b. |
| `le` / `ge` | nilai ≤ / ≥ ambang |
| `eq` / `equals` | nilai == ambang (kode atau flag) |
| `equals_g6` | nilai yang ditulis dengan 6 digit bermakna (`format(nilai, "g")` di Python) sama dengan `value_text`. Untuk kode atau flag sama dengan `==`; untuk level kolom yang nilainya sedikit, misalnya level IHSG mentah, inilah cara drill mencocokkannya. |
| `is` / `equals_text` | teks sama persis (urutan B/O/A, jalur flow) |
| nilai kosong | syarat dianggap salah |

**Ambang adalah angka beku.** Jangan dihitung ulang dari data baru.

**Contoh 1, `H1a-K1957`:** H1a ditambah tiga syarat berikut.

| # | Syarat | Dibaca |
|---|---|---|
| 1 | `higher_4h:eom.eom >= -5.069408356331321` (Ease of Movement I49, panjang 14, skala volume 1.000.000, apa adanya) | bar 4 jam terakhir yang selesai |
| 2 | `higher_4h:v2_structure == 0`: swing high dan swing low terkonfirmasi Alpha Price Structure V2 sama-sama lebih rendah dari sebelumnya (struktur turun) | bar 4 jam terakhir yang selesai |
| 3 | `1h:alpha_sma_band.back_in_from_below == 0`: di bar sinyal, close tidak sedang masuk kembali ke pita SMA 50 (±1%) dari bawah | bar sinyal |

94 kejadian, win 61,7%, expectancy +5,36%. Modal 10 jt menjadi 16,03 jt.

**Contoh 2, `H1a-K1665`:** H1a ditambah satu syarat.

| Syarat | Dibaca |
|---|---|
| `mkt_IHSG_1D:cci.cci >= -160.25424912463234` dan `< -122.54695764343505` (CCI I19 IHSG, panjang 20, apa adanya) | sesi harian IHSG sebelum tanggal sinyal |

97 kejadian, win 62,9%, expectancy +6,72%.

## 6. Statistik dan uji per sinyal

- **`measures`:** sinyal, win rate, RR (payoff), expectancy dan rentang 95%, profit factor, alpha vs acak berkondisi sama, rata-rata hold,
  expectancy per tahun, konsentrasi (saham berbeda, porsi 3 saham, maksimum per saham), tumpang-tindih (tanggal, overlap, posisi
  bersamaan, ESS, ditolak, modal terpakai, tanpa 5 terbaik), hasil per kondisi IHSG, dan keluarga lain yang paling sering bersamaan.
- **`capital_10m`:** modal akhir, % per tahun, turun terdalam (modal terealisasi), rugi beruntun, % bulan positif, trade diambil dan
  dilewati.
- **`tests`:** saringan kualitas (lolos), kondisi IHSG, p dan q melawan tanggal acak, masuk akal, t melawan H1a dan melawan nol, lolos
  Romano–Wolf atau tidak (semua tidak), dan kepekaan (lolos atau tidak, beserta variannya dan expectancy dengan biaya 0,8% dan 1,2%).
- **Ringkasan semua uji** ada di `results_summary` dan di `signals/pullback/results/kamus_H1a.md`.

## 7. Keputusan terbuka (perlu jawaban user sebelum dibangun)

1. **Sinyal baru di saham yang posisinya masih terbuka.** Di hasil riset, posisi kedua tetap dibuka. 24% trade H1a tumpang-tindih di saham
   yang sama.
2. **Riwayat per saham di kartu sinyal.** Usulannya tiga tingkat: saham ini sebagai contoh, saham mirip dengan minimal 20 kejadian, lalu
   semua saham. Alasannya, per saham rata-rata hanya sekitar 4 kejadian H1a, dan BBRI hanya 3.

## 8. Batasan

- Data 1 jam baru ada sejak 2023, jadi hanya 457 kejadian H1a. Keluarga dipilih dari data yang sama dengan yang dipakai mengukurnya
  (keputusan user: semua data, tanpa pemisahan).
- Belum ada syarat tambahan yang terbukti di atas kebetulan. Pembuktiannya lewat uji maju.
- Turun terdalam di `capital_10m` dihitung dari modal terealisasi. Monte Carlo H1a: turun terdalam median 16%, 95% kasus di bawah 29%.
