# Kamus strategi H1a: semua setup detail, seluruh data (2026-12-18)

## Keputusan dan cakupan

User 2026-12-18:
- "Waktu yang dipakai juga semua yang ada. Bukan dipisah2 ya";
- pilihan 1A, 2A, 3A;
- "Ya wes, oke, coba kita lihat dulu lah hasilnya".

Kode: `verification/research/pullback/dictionary.py` (build, run) dan `dictionary_page.py`.

## Data

- Sinyal H1a: 457 sinyal yang selesai, 100 saham, Maret 2023 – 11 Desember 2026. Per tahun: 2023 107, 2024 84, 2025 126, 2026 140.
- Sebelum dipakai, pipeline diperiksa ulang: 293 sinyal latihan sama persis dengan drill di 4.142 kolom, dan labelnya 100% sama.
- Setup detail: 14.832.
  - Aturan 1–20 dari setiap drill.
  - Sepertiga skor model setiap drill.
  - Setiap kotak peta nilai dari dua drill.
  - Batas nilainya persis seperti di halaman drill.
- Setup detail yang memilih sinyal persis sama dihitung sekali, sehingga tersisa 8.646 himpunan sinyal berbeda.
- Keluarga: anggota dengan Jaccard ≥ 0,8 terhadap pemimpinnya.

## Hasil

| | Jumlah |
|---|---|
| H1a seluruh data | expectancy +1,35%, rentang 95% −0,04 s/d +2,78; alpha +1,97; per tahun +2,05 / +0,86 / +2,05 / +0,47% |
| Keluarga | 6.506 (5.523 berisi satu himpunan sinyal) |
| Pemimpin keluarga dengan ≥ 50 sinyal | 6.308 |
| ... rentang 95% di atas nol | 718 (11,4%) |
| ... dan expectancy positif di setiap tahun | 439 |
| Pemimpin dengan rentang di atas nol yang dijelaskan oleh level IHSG mentah | 11 (penanda waktu, ditandai) |

## Pembanding kebetulan

Pembandingnya adalah sinyal H1a yang dipilih acak, dengan ukuran kelompok yang sama dengan setup detail.

- **Rentang 95% di atas nol:** 15,2% pada kelompok sinyal acak, 11,4% pada setup detail.
- **Expectancy:** dibandingkan dengan dua cara memilih kelompok acak.

  | Expectancy | Setup detail | Sinyal acak | Tanggal acak (satu hari diambil utuh) |
  |---|---|---|---|
  | persentil 95 | +3,48% | +3,05% | +4,12% |
  | porsi di atas 4% | 2,3% | 0,7% | 5,7% |

- **Kesimpulan:** setup detail sedikit lebih menyebar daripada sinyal acak, tapi tidak lebih menyebar daripada tanggal acak. Expectancy setup detail
  teratas sebagian besar dijelaskan oleh **tanggal tempat sinyalnya jatuh**, bukan oleh syaratnya.

## Batas

1. Jaccard ≥ 0,8 terlalu ketat untuk kotak peta nilai. Satu kotak berisi sekitar seperlima sinyal H1a, dan kotak dari indikator yang berbeda
   jarang berbagi 80% sinyalnya. Akibatnya jumlah keluarga jauh di atas perkiraan "beberapa ratus".
2. Kolom IHSG yang berupa level harga mentah, belum diubah menjadi jarak dalam ATR, berfungsi sebagai penanda waktu. Di halaman, kolom ini
   ditandai sebagai perbaikan sementara. Perbaikan permanennya: skala garis harga indeks diputuskan dari deret indeks itu sendiri.
3. Tanpa data yang disisihkan, pembuktiannya hanya lewat uji maju.

## Saringan lima langkah (user 2026-12-19: "Ok. Pilih yg expentancy and wrnya bagus while take into account above", "Ok")

Kode: `verification/research/pullback/dictionary_filter.py`.

| Langkah | Tersisa |
|---|---|
| Pemimpin keluarga | 6.506 (6.308 dengan ≥ 50 sinyal) |
| 1. Kualitas dasar: ≥ 50 sinyal, ≥ 20 tanggal, 3 saham ≤ 40%, rentang 95% > 0, PF ≥ 1,5, tanpa 5 terbaik > 0 | 710 |
| 2. Positif di setiap kondisi IHSG yang berisi ≥ 10 sinyal (IHSG di atas atau di bawah SMA 200 × 60 hari naik atau turun) | 552 |
| 3. Mengalahkan kelompok tanggal acak dengan ukuran sama (20.000 kali), q ≤ 0,10 sesudah koreksi untuk 6.308 kandidat | **0** |
| 4–5 | 0 |

**Pembanding kebetulan.** Dari 6.308 pemimpin, hanya 27 yang p < 0,01 melawan tanggal acak. Kalau semuanya kebetulan dan p-nya
tersebar rata, kita akan mengharapkan sekitar 63. Pembanding tanggal acak memang lebih ketat dari pembanding sinyal acak, tapi tetap
tidak ada satu pun setup detail yang menonjol di atas kebetulan.

**Yang paling mendekati lolos.** Keduanya belum terbukti:

| Keluarga | Syarat | Sinyal | Win rate | Expectancy | Rentang 95% | p (acak) | q |
|---|---|---|---|---|---|---|---|
| K1665 | IHSG harian: CCI di kelompok 2 (−160 s/d −123) | 97 | 62,9% | +6,72% | +2,20 s/d +9,38 | 0,00005 | 0,32 |
| K213 | ROC mingguan saham ≤ −19,4 & swing low V2 IHSG 1 jam LL & … IHSG 4 jam | 179 | 59,2% | +4,47% | +1,65 s/d +6,89 | 0,0002 | 0,42 |

Keduanya bertumpu pada kondisi IHSG yang sedang jenuh jual. Sebagian besar sinyalnya terjadi saat IHSG di bawah SMA 200 dan 60 hari turun
(69 dari 97 sinyal; 150 dari 179 sinyal). Daftar lengkap 710 kandidat beserta status setiap langkah ada di `saringan_710.csv` (di luar Git).

## Modal Rp 10 juta mengikuti setiap sinyal (user 2026-12-19: 1A "iya", 2A "ok")

Kode: `verification/research/pullback/portfolio.py`, `portfolio_page.py`.

Aturan simulasi:
- setiap sinyal dibeli 10% dari modal saat itu, dibulatkan ke lot 100 lembar;
- maksimal 10 posisi bersamaan;
- keluar sesuai label versi 3;
- biaya 0,4%.

| | Modal akhir (dari Rp 10 juta, Maret 2023 – Desember 2026) |
|---|---|
| H1a sendiri (393 trade diambil, 55 dilewati karena penuh) | 12,51 jt (+6,1% per tahun; turun terdalam modal terealisasi 15,2%) |
| 710 keluarga: terendah / median / tertinggi | 10,85 / 12,69 / 16,94 jt |
| Keluarga yang berakhir di bawah 10 jt | 0 |
| K1957 (94 sinyal, semua diambil) | 16,03 jt (+60,3%; 13,3% per tahun; turun terdalam 5,5%; rugi beruntun 8; 80% bulan positif) |

**Catatan:**
- Semua untung karena 710 keluarga ini dipilih dari data yang sama (saringan kualitas).
- Turun terdalam dihitung dari modal terealisasi. Posisi yang masih terbuka tidak dinilai ulang ke harga pasar.
- Hasil per keluarga yang sinyalnya sedikit dibatasi oleh modal yang menganggur, karena setiap posisi hanya 10% modal.

## Uji 1–4 (user 2026-12-19: "Jalankan 1 sampai 4")

Kode: `verification/research/pullback/dictionary_tests.py`.

**Cek terpisah sebelumnya** (`dictionary_verify.py`): 204 setup detail dipilih ulang tanpa kode kamus. Hasilnya 204/204 sama dengan halaman
drill (di sinyal latihannya sendiri) dan 204/204 sama dengan kamus (jumlah sinyal dan expectancy di seluruh data).

| Uji | Hasil |
|---|---|
| 1. Data-snooping yang memperhitungkan kemiripan antar strategi (bootstrap tanggal stasioner, blok 5, 5.000 kali; 6.308 pemimpin) | Romano–Wolf: batas t 4,69 (lawan H1a) dan 4,60 (lawan nol). Terbaik t 4,07 (K797). **Tidak ada yang lolos**, baik "lebih baik dari H1a" maupun "menghasilkan uang". SPA p 0,26 (lawan H1a) dan 0,22 (lawan nol); Reality Check sama. |
| 2. PBO (CSCV, 16 blok waktu, 12.870 pembagian) | **PBO 0,43**: strategi terbaik di separuh data jatuh ke separuh bawah di separuh lainnya 43% kali (0,5 = memilih sama dengan acak). Expectancy-nya di separuh lain median +1,46% (H1a +1,35%); rugi 22,5% kali; di bawah H1a 46% kali. |
| 3. Monte Carlo modal (10% per trade, urutan tanggal diacak dalam blok, 10.000 kali) | H1a: turun terdalam median 16,4%, 95% kasus di bawah 29,1%. Peluang turun lebih dari 20% = 29%, lebih dari 30% = 4%. Peluang berakhir di bawah 10 jt = 5,4%. Uji ini tidak memakai batas 10 posisi dan pembulatan lot, jadi angka modal akhirnya lebih tinggi dari simulasi historis. Pakai untuk risiko turun, bukan untuk modal akhir. |
| 4. Kepekaan (ambang dilonggarkan satu langkah; biaya 0,8% dan 1,2%) | 223 dari 710 tetap di atas H1a dengan rentang 95% > 0 sesudah ambangnya dilonggarkan. Semua 710 tetap positif dengan biaya 0,8% dan 1,2%. |

**Corong baru:** 710 (kualitas) → 552 (kondisi pasar) → **0** (uji 1) → 0 → 0.

Kesimpulan: dengan uji yang memperhitungkan kemiripan antar strategi pun, tidak ada syarat tambahan yang terbukti di atas kebetulan. PBO
juga menunjukkan bahwa memilih strategi teratas dari daftar hampir sama dengan memilih H1a. Yang paling mendekati (t lawan H1a): K797 4,07,
K503 3,75, K874 3,70, K1665 3,58, K437 3,41. Batas lolosnya 4,69.

## Koreksi 2026-12-19 (ditemukan saat menjalankan H1a+)

Langkah 3 (melawan tanggal acak) membandingkan expectancy yang sudah dibulatkan 2 desimal, dan ikut menguji setup itu sendiri sebagai
kandidat. Pembulatan membuat setup itu sendiri seolah selalu di atas kelompok acak, sehingga q kandidat lain ikut turun. Sekarang:
- yang dibandingkan adalah expectancy persisnya;
- setup itu sendiri hanya menjadi acuan, bukan kandidat.

Untuk H1a hasil lolos/gagal tidak berubah (tetap 0). q terendah naik: K1665 dari 0,16 ke 0,32, dan K213 dari 0,32 ke 0,42. Uji 1 dan PBO
juga dijalankan ulang tanpa setup itu sendiri di daftar kandidat, dan hasilnya sama. `H1a_spec.json` sudah dibuat ulang; pemeriksa
tetap 710/710.
