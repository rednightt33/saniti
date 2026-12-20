# Drill D2+ di seluruh data (2026-12-19)

User 2026-12-19: "siapkan data untuk d2+ dan drill d2+".

Drill ini memakai proses gabungan (`SETUP_TEST_METHOD.md` bagian 11), sekarang di timeframe harian:
- **bagian cari:** dari awal data harian (2018) sampai akhir 2025;
- **bagian cek:** 2026.

Kamus, saringan, dan uji 1–4 belum dijalankan.

## Setup

**D2+**, semua syarat harus terpenuhi:
- B/O/A harian: B dan/atau O sebelum atau pada tembus A;
- close mingguan di bawah EMA 26;
- SMI +2 oversold di bawah −40. SMI +2 dihitung di bar 4 jam (bawaan Alpha SMI Multitimeframe) dan dibaca di bar harian sinyal;
- Stochastic 4 jam oversold, di bar 4 jam terakhir hari itu.

Data 4 jam baru ada sejak 2020, jadi sinyal D2+ baru muncul sejak Maret 2020.

## Data yang disiapkan

- **Populasi harian:** semua sinyal B/O/A harian dari 2018 sampai Desember 2026:
  - 5.798 sinyal, 5.698 di-entry;
  - 84 belum selesai di akhir data, jadi disisihkan;
  - **5.114** punya label dan pembanding.
- **Ciri:** 2.800 kolom per sinyal, 1.201 di antaranya konstelasi IHSG.
- **Pembanding:** batas tersier kedalaman dan volatilitasnya dihitung dengan resep `label_v3.py` dari baris sebelum Juli 2025.
  Resep yang sama, bila dijalankan untuk 1 jam, menghasilkan batas yang persis sama dengan batas di lock.
- **Pemeriksaan terhadap ciri latihan harian:**
  - 3.895 dari 3.895 sinyal latihan ada di populasi;
  - label sama 100%;
  - 1.585 kolom ciri bernilai sama;
  - 28 sinyal tambahan di rentang latihan adalah trade yang dulu belum selesai sebelum Juli 2025 dan kini sudah selesai.

## D2+ sendiri

141 sinyal di 74 saham (Maret 2020 – November 2026): win 48,2%, RR 2,02, **expectancy +4,34% (rentang 95% +0,73 s/d +8,10)**,
alpha +2,72, hold 15 hari.

| Tahun | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|
| Sinyal | 25 | 14 | 14 | 27 | 15 | 17 | 29 |
| Win | 68,0% | 64,3% | 50,0% | 37,0% | 53,3% | 35,3% | 37,9% |
| Expectancy | +17,84% | +3,77% | +4,99% | +0,32% | +3,46% | +2,23% | −1,93% |

- **Bagian cari (2020–2025):** 112 sinyal, +5,96% (rentang +2,19 s/d +9,51).
- **Bagian cek (2026):** 29 sinyal, −1,93% (rentang −7,54 s/d +8,94).
- **Tanpa 2020** (rebound COVID): 116 sinyal, +1,43%.

**Konteks 2026:** semua sinyal B/O/A harian rata-rata **−7,71%** di 2026 (seluruh data +0,21%). Jadi D2+ di 2026 masih jauh lebih baik
dari populasinya, walaupun tetap rugi. Setup harian lain di 2026: D1 −5,57%, D2 −2,54%, D3 −4,88%.

## Drill (dua versi)

| | Tanpa konstelasi IHSG | Dengan konstelasi IHSG |
|---|---|---|
| Syarat dicoba | 18.357 | 32.249 |
| Ciri di peta nilai | 1.169 | 2.104 |
| Aturan 1–20 di bagian cari | 50–57 sinyal, +7,5 s/d +10,1% | 50–56 sinyal, +7,5 s/d +14,4% |
| Aturan 1–20 positif di cek 2026 | **1 dari 20** (+0,78%, 8 sinyal) | **0 dari 19** (satu aturan tanpa sinyal cek) |
| Sinyal cek per aturan | 8–17 | 0–22 |
| Model, sepertiga rendah / tengah / tinggi di cek (9–10 sinyal masing-masing) | −7,69 / +4,65 / −2,08% (tidak berurutan) | +6,41 / −2,57 / −9,68% (**terbalik**) |
| AUC populasi di cek | 0,574 | 0,521 |

## Bacaan

- **D2+ sendiri adalah yang terkuat di antara setup harian**, untung di setiap tahun 2020–2025. Tapi sekitar tiga perempat total
  untungnya datang dari 25 sinyal di 2020, dan di 2026 D2+ ikut rugi bersama pasar.
- **Aturan kombinasi tidak bertahan.** Semua aturan dicari di sekitar 50 sinyal dan untung besar di bagian cari, lalu hampir semua rugi
  di 2026. Pola ini sama dengan H1c+: aturan "menghafal" bagian cari.
- **Model skor tidak bisa dipakai untuk D2+.** Urutan sepertiganya di 2026 acak pada versi tanpa IHSG, dan terbalik pada versi
  dengan IHSG.
- **Sinyal cek sedikit:** 29 untuk D2+, dan 0–22 per aturan. 2026 adalah satu tahun pasar turun tajam, jadi tidak bisa menilai
  setup sendirian.

## Menang vs kalah di 2026 (user 2026-12-20)

User 2026-12-20: "coba identify di trade 2026 ini, mana yang berhasil dan mana yang gagal, bisa pisahkan apakah yang berhasil exhibit
fingerprint tertentu yang gagal tidak punya?". Alatnya `winners_losers.py`. Ia memindai setiap ciri, lalu mengukur seberapa
kuat ciri terkuat bisa muncul hanya karena kebetulan (hasil trade diacak 2.000 kali). Ciri terkuat kemudian dibaca di sinyal D2+
2020–2025.

- **29 trade, 11 berhasil.** 16 di antaranya muncul pada 20–22 Oktober 2026, dan hanya 2 yang berhasil (rata-rata −9,42%). Itu
  adalah pantulan sesudah IHSG jatuh 16% dalam tiga sesi (5.943 → 4.997), lalu IHSG membuat titik terendah baru di awal November.
  13 trade lainnya: 9 berhasil, rata-rata +7,29%.
- **Tidak ada fingerprint saham yang andal.**
  - Dari 2.796 ciri, yang terkuat (BOP tertinggi selama kaki pullback) memisahkan sedikit di atas batas kebetulan: p 0,039 untuk ciri
    terbaik dari semuanya. Di 2020–2025 batasnya tidak membantu: sinyal di sisi "menang" +4,72%, di sisi lain +8,48%.
  - Dari 25 ciri terkuat, 15 searah di 2020–2025. Kalau hanya kebetulan, jumlahnya sekitar 12–13.
  - Banyak ciri teratas sebenarnya hanya membedakan tanggal: ciri IHSG nilainya sama untuk semua sinyal di hari yang sama, dan
    volatilitas tinggi saat crash.
- **"Masuk sesudah IHSG crash" juga bukan pembeda.** Sinyal D2+ sesudah IHSG turun ≥ 8% dalam 5 sesi:
  - 2020 (COVID): 11 sinyal, win 72,7%, rata-rata +21,3%;
  - 2026 (Oktober): 16 sinyal, win 12,5%, rata-rata −10,7%.
  Hanya ada dua kejadian seperti ini, dengan hasil berlawanan. Semua sinyal harian sesudah crash menunjukkan pola yang sama: 2020
  +23,3%, 2026 −8,7%.
- **Bacaan:** kerugian D2+ di 2026 pada dasarnya satu taruhan, yaitu 16 sinyal di satu minggu saat pasar crash. Itu soal risiko
  portofolio (banyak posisi di satu kejadian), bukan ciri saham yang bisa disaring dari data ini.

## Grid EMA rendah IHSG di 2026 (user 2026-12-20)

User 2026-12-20: "coba apply grid EMA rendah di IHSG (dibawah 26) dan lihat apakah ada fingerprint kapan gagal dan kapan berhasil,
specific untuk 2026 saja". Alatnya `index_grid.py`.

**Grid yang diuji:** EMA 9, 10, 13, 20, 21 di IHSG 1 jam, 4 jam, harian, dan mingguan (bar yang sudah selesai saat sinyal). Untuk
setiap EMA diukur close di atas atau di bawahnya, jarak close ke EMA (ATR), kemiringan EMA dalam 5 candle (ATR), dan EMA cepat di atas
EMA lambat. Totalnya 100 ciri, 57 di antaranya bisa dibelah dengan minimal 5 trade di setiap sisi.

**Cara memeriksa:**
- Nilai IHSG sama untuk semua sinyal di satu tanggal, jadi 29 trade D2+ sebenarnya 15 tanggal. Batas kebetulan diukur dengan memindahkan
  hasil setiap tanggal ke tanggal lain (5.000 kali).
- Setiap belahan juga dibaca di 639 sinyal B/O/A harian lain di 2026 (161 tanggal, win 19,6%, rata-rata −7,97%).

**Hasil:**
- **Belahan terkuat tidak bertahan.** "Jarak close IHSG 1 jam ke EMA 9 ≤ 0,28 ATR" memisahkan 6 trade D2+ (5 tanggal) yang semuanya
  menang dari 23 trade dengan win 21,7%. Selisihnya tepat di batas kebetulan (p 0,023). Di sinyal lain 2026 belahan itu tidak berbeda:
  win 19,2% vs 19,8%. Belahan 1 jam dan 4 jam lainnya sama.
- **Dari 57 belahan, 30 searah di sinyal lain.** Itu sekitar separuh, seperti kebetulan.
- **Satu keluarga searah di sinyal lain: kemiringan EMA pendek IHSG mingguan.** Saat EMA 9–21 mingguan sudah turun tajam (misalnya
  EMA 10 turun ≥ 1,04 ATR mingguan dalam 5 minggu):
  - D2+: 9 trade (8 tanggal), win 66,7%, +11,86%; sisanya 20 trade, win 25,0%, −8,13%;
  - sinyal lain 2026: 297 sinyal, win 28,3%, −5,61%; sisanya 342 sinyal, win 12,0%, −10,02%.
  Kedua sisi tetap rugi di sinyal lain. Jadi di 2026 belahan ini hanya mengurangi kerugian, belum membuat untung.
- **Kemiringan EMA pendek IHSG harian yang sangat curam** (misalnya EMA 9 turun lebih dari 2,46 ATR dalam 5 hari) menandai hari crash.
  D2+: 16 trade di 4 tanggal, win 12,5%. Sinyal lain: 25 sinyal, win 8,0%. Pada dasarnya ini kejadian Oktober yang sama.
- **Bacaan:** di 2026, D2+ lebih sering gagal ketika sinyal muncul di hari crash IHSG, dan ketika tren turun mingguan IHSG belum curam
  (penurunan mendadak sesudah periode datar). Ini hasil satu tahun dengan 15 tanggal. Belum diperiksa di 2020–2025.

### Diperiksa di 2018–2025 (user 2026-12-20: "Cek tahun sebelumnya")

Batas dari 2026 dibekukan, lalu dibaca di D2+ 2020–2025 (112 sinyal) dan 4.334 sinyal harian lain 2018–2025
(`index_grid.py apply`).

| Belahan dari 2026 | D2+ 2020–2025 | Sinyal harian lain 2018–2025 | Bertahan? |
|---|---|---|---|
| EMA 10 mingguan IHSG turun ≥ 1,04 ATR dalam 5 minggu | curam: 31 sinyal, win 64,5%, +16,25%; tidak: 81, win 45,7%, +2,02% | curam: 293, win 39,9%, +6,87%; tidak: 4.041, win 36,9%, +0,88% | searah, tetapi lihat per bulan |
| Hari crash (EMA 9 harian turun > 2,46 ATR dalam 5 hari) | crash: 12 sinyal, win 66,7%, +18,48% (2020); lainnya +4,46% | 2020 crash +4,68%, 2025 crash −6,88% | **tidak**: 2020 kebalikan 2026 |
| Jarak close IHSG 1 jam ke EMA 9 ≤ 0,28 ATR | sisi itu win 38,5% vs 45,0% | 38,1% vs 36,8% | **tidak** |

**Kemiringan mingguan per bulan.** Kondisi "EMA 10 mingguan turun curam" hanya muncul di beberapa episode. Semua sinyal harian per
episode:

| Episode | Hasil |
|---|---|
| Mei–Juni 2019 | +2,5% dan +11,9% |
| Februari 2020 | −16,8% |
| **Maret–April 2020** (dasar COVID) | **+15,0% dan +20,8%** |
| Desember 2024 | −6,5% |
| Maret 2025 | −0,4% |
| **April 2025** (pantulan) | **+23,5%** |
| Maret–Juni 2026 | −3,8 s/d −9,8% |
| Juli 2026 | +8,3% |
| Oktober–Desember 2026 | −3,5 s/d −11,4% |

**Bacaan:** arah "tren turun mingguan curam lebih baik" terlihat di seluruh data. Tapi hampir semua keuntungannya datang dari dua
pantulan berbentuk V (Maret–April 2020 dan April 2025). Di bulan curam lainnya sinyal kebanyakan rugi. Ini menandai fase dekat dasar
crash, yang hasilnya bergantung pada apakah dasarnya sudah terbentuk. Belum andal sebagai saringan. Sebagai saringan "hanya ambil saat
curam", D2+ 2020–2025 akan membuang 81 dari 112 trade, padahal trade itu masih untung (+2,02%).

### D2+ ditambah syarat EMA 10 mingguan IHSG (user 2026-12-20)

User 2026-12-20: "D2+ punya empat syarat, kalau ditambah yang saya remark, gimana resultnya? Dan specifically yang saya remark angka
spesifiknya berapa. Perlu di-create dulu nggak supaya enhance the return."

**Syarat kelima:** kemiringan EMA 10 IHSG mingguan ≤ −1,04.
- Kemiringan = EMA 10 sekarang dikurangi EMA 10 lima minggu sebelumnya, dibagi ATR(14) mingguan IHSG.
- Yang dibaca adalah minggu lengkap terakhir sebelum minggu sinyal.
- Batas −1,0428 adalah batas yang ditemukan di 2026, lalu dibekukan.
- Contoh minggu 6 November 2026: EMA 10 di 5.667, turun 665 poin dalam 5 minggu, ATR mingguan 359, jadi −1,85 (memenuhi).

| | D2+ | D2+ + syarat kelima |
|---|---|---|
| Sinyal (2020–2026) | 141 di 102 tanggal | 40 di 21 tanggal |
| Win, RR | 48,2%, 2,02 | 65,0%, 2,38 |
| Expectancy (rentang 95%) | +4,34% (+0,55 s/d +8,01) | +15,26% (+6,95 s/d +21,81) |
| Per tahun | 2020 +17,8 / 2021 +3,8 / 2022 +5,0 / 2023 +0,3 / 2024 +3,5 / 2025 +2,2 / 2026 −1,9% | 2020 +18,4% (24) / 2025 +8,9% (7) / 2026 +11,9% (9); tahun lain tidak ada sinyal |
| Tanpa 2020 | 116 sinyal, +1,43% | 16 sinyal, +10,58% |
| Modal 10 juta | 14,14 jt (5,3% per tahun, turun terdalam 14,8%, 129 trade) | 14,19 jt (5,4% per tahun, turun terdalam 5,9%, 32 trade) |

**Kepekaan batas:**
- Di 2020–2025 hasilnya stabil untuk batas −0,5 sampai −1,5 (+11,6 s/d +18,4%), tetapi sebagian besar sinyalnya dari 2020.
- Di 2026, batas berada tepat di tepi:
  - pada ≤ −1,00 ada 24 sinyal 2026 dengan rata-rata −1,83%;
  - pada ≤ −1,04 tinggal 9 sinyal dengan rata-rata +11,86%.
- Minggu sebelum 15 sinyal 20–22 Oktober nilainya −1,01. Batas −1,04 hanya memisahkan kejadian Oktober dengan selisih 0,03.

**Bacaan:**
- Syarat ini menaikkan hasil per trade dan menurunkan turun terdalam. Tapi modal akhirnya hampir sama, karena trade-nya hanya 32 dalam
  hampir 7 tahun.
- Batasnya dipilih dari 2026, dan hanya beda 0,03 dari kejadian yang ingin dihindari.
- Bukti dari 2020–2025 sebagian besar dari crash COVID.
- Nilainya sudah ada di data (EMA 10 dan ATR IHSG mingguan), jadi tidak perlu membuat indikator baru untuk menghitungnya.

**Keputusan user 2026-12-20: "Oke lah, kita abaikan untuk D2++."** Syarat kelima tidak dijadikan setup. Di tiga bank besar, D2+ dengan
syarat kelima hanya muncul sekali per saham (semuanya Maret 2020) dan ketiganya gagal.

## Berkas

- Kode: `pipeline.py population … 1D` (populasi untuk timeframe mana pun) dan `run_pipeline.sh` (awal bagian cari mengikuti
  timeframe: 1 jam 2023, 4 jam 2020, harian 2018); `winners_losers.py WORK_DIR DARI SEBELUM OUT_JSON` (menang vs kalah di satu
  periode, dengan batas kebetulan dan pembacaan di sinyal lain); `index_grid.py WORK_DIR POP_PKL DARI SEBELUM OUT_JSON [INDEKS] [ema|sma]
  [BATAS]` (grid moving average indeks, dengan batas kebetulan per tanggal dan pembacaan di sinyal lain di periode yang sama).
- Halaman drill dua versi ada di bundel (di luar Git, karena memuat saham dan tanggal).
