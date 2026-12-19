# Handoff setup H1c+ dan 142 setup detail-nya (proses gabungan)

User 2026-12-19:
- "Kenapa nggak langsung drill dan kamus langsung dijadikan satu?", "Catat ya, kalau gitu drillnya mesti diulang.", lalu "H1C+.";
- untuk setiap handoff: "top 10 deh dari strategi setup detailnya yang likely, balance, win rate, ekspektansi bagus tapi juga bukan
  merupakan kebetulan".

Ini handoff pertama dari proses gabungan (`SETUP_TEST_METHOD.md` bagian 11): drill dan kamus di seluruh data, aturan dicari di
2023–2025 dan dicek di 2026. Aturan umum H1a tetap berlaku (`HANDOFF_H1A.md` bagian 2–5): pemicu B/O/A, candle yang dibaca,
penyetaraan, dan arti syarat. Bedanya, setup H1c+ **tidak** memakai Stochastic harian.

## 0. Status

| | |
|---|---|
| **H1c+ sendiri** | 236 sinyal (Februari 2023 – Desember 2026, 79 saham), win 43,2%, RR 1,85, expectancy +1,76% (rentang 95% +0,03 s/d +3,51). **2023–2025: +3,32% (182 sinyal). 2026: −3,51% (54 sinyal).** Modal 10 jt menjadi 14,06 jt. |
| Setup detail | 142 keluarga lolos saringan kualitas (dari 6.635) |
| Terbukti **lebih baik dari H1c+ sendiri** sesudah koreksi (Romano–Wolf) | **3: K476, K384, K287**, ketiganya positif di 2026 (+2,73 / +2,71 / +1,50%) |
| Lolos uji ketat "menghasilkan uang" (Romano–Wolf melawan nol) | 14 |
| PBO | 0,048 |
| **Peringatan** | aturan dan model dipilih di 2023–2025, jadi angka seluruh datanya terlalu bagus. Dari 99 keluarga dengan ≥ 10 sinyal di 2026, hanya 13 yang positif di 2026. Angka 2026 setiap keluarga ada di `measures.check_part`. |

Ringkasan lengkap: `signals/pullback/results/kamus_H1c_plus.md`.

## 1. Setup H1c+

Syaratnya dibaca langsung dari definisi setup (`candidates.py`) dan ditulis di spec sebagai `setup_H1c+.setup_conditions_all_must_hold`.
Semua syarat harus terpenuhi:

| Syarat | Arti |
|---|---|
| `cls` ≠ "A only" | ada B dan/atau O pada bar tembus A atau dalam 30 bar sebelumnya |
| `higher_4h:v2_structure == 0` | struktur V2 di bar 4 jam terakhir yang sudah selesai sedang turun |
| `higher_1D:v2_structure == 0` | struktur V2 di sesi harian terakhir sebelum tanggal sinyal sedang turun |
| `1h:alpha_divergence.bull_div == 0` | tidak ada bull divergence di candle sinyal |
| `1h:ma:ema55_above == 1` | close 1 jam candle sinyal di atas EMA 55 |

Entry, stop, target, dan keluar sama dengan H1a: entry di open bar berikutnya; stop = close di bawah low Candle 1; target = close ≥ 2R;
tanpa batas waktu; biaya 0,4%.

## 2. Top 10 (aturan yang disepakati)

Aturannya sama dengan H1a+:
- **Tingkat A:** lolos uji 1 melawan nol, atau lolos saringan tanggal acak.
- **Tingkat B:** t melawan nol ≥ 3, plus lolos kondisi IHSG, masuk akal, dan kepekaan.
- Di dalam satu tingkat: kelemahan lebih sedikit dulu, lalu skor seimbang.
- Keluarga yang tanggal masuknya lebih dari 70% sama dengan yang sudah terdaftar dilewati. Contoh: K287 lolos semua langkah,
  tetapi tanggalnya sebagian besar sama dengan K384.

Aturan ini **tidak membaca 2026**. Kolom 2026 ditambahkan supaya terlihat.

| # | Sinyal | Syarat (ditambah ke H1c+) | Sinyal | Win | RR | Expectancy (rentang 95%) | t vs nol | Lebih baik dari H1c+ (uji 1) | **2026** |
|---|---|---|---|---|---|---|---|---|---|
| 1 | H1c+-K476 | model skor versi dengan IHSG, sepertiga tinggi | 56 | 73,2% | 2,15 | +10,77% (+6,91 s/d +14,63) | 4,55 | ya | 18 sinyal, **+2,73%** |
| 2 | H1c+-K384 | −DI 1 jam ≤ 18,2; bar harian IHSG terakhir bukan inside bar; close 4 jam tidak di dalam Alpha SMA Band | 70 | 68,6% | 2,27 | +7,85% (+4,30 s/d +11,50) | 4,57 | ya | 18 sinyal, **+2,71%** |
| 3 | H1c+-K345 | model skor versi tanpa IHSG, sepertiga tinggi | 74 | 71,6% | 1,95 | +9,31% (+5,72 s/d +13,14) | 3,66 | tidak | 18 sinyal, **−5,34%** |
| 4 | H1c+-K475 | jarak close 4 jam ke SMA 21 ≤ −0,635 ATR; close 1 jam IHSG tidak di luar Alpha SMA Band | 56 | 67,9% | 1,80 | +7,02% (+3,46 s/d +10,55) | 3,68 | tidak | 5 sinyal, −5,76% |
| 5 | H1c+-K474 | −DI terendah selama kaki pullback ≤ 16,7; bar harian IHSG terakhir bukan inside bar; close mingguan IHSG di atas EMA 150 | 56 | 69,6% | 2,07 | +6,43% (+3,40 s/d +9,59) | 3,61 | tidak | 6 sinyal, −6,05% |
| 6 | H1c+-K426 | −DI terendah selama kaki pullback ≤ 16,7; bar harian IHSG terakhir bukan inside bar; SMI +2 harian IHSG tidak oversold | 64 | 67,2% | 1,90 | +6,16% (+3,19 s/d +9,33) | 3,44 | tidak | 14 sinyal, −2,07% |
| 7 | H1c+-K561 | jarak close mingguan IHSG ke SMA 10 > 1,15 ATR | 51 | 56,9% | 2,08 | +4,92% (+2,06 s/d +7,64) | 4,23 | tidak | 2 sinyal, −1,09% |
| 8 | H1c+-K387 | jarak close 4 jam ke SMA 26 ≤ −0,558 ATR; Alpha Frequency Analyzer harian above_avg = 0 | 69 | 60,9% | 1,89 | +6,88% (+2,82 s/d +10,94) | 3,28 | tidak | 19 sinyal, +0,07% |
| 9 | H1c+-K375 | Candle 1 High Alpha Price Action BUY mingguan IHSG 6.310 – 6.710 (level IHSG mentah) | 71 | 52,1% | 2,36 | +5,75% (+2,22 s/d +9,25) | 3,70 | tidak | 5 sinyal, +11,52% |
| 10 | H1c+-K551 | %K Stochastic mingguan IHSG > 87,6 | 51 | 62,7% | 1,74 | +4,86% (+2,01 s/d +7,43) | 4,01 | tidak | 3 sinyal, −7,47% |

Semua peringkat ada di tingkat A. Ambang persisnya (angka penuh), candle yang dibaca, dan penyetaraan ada di `families` dan
`features` di spec, dengan `signal_id` yang sama. **K375 memakai level IHSG mentah** (6.310 – 6.710), yang hanya berlaku di
rentang harga masa lalu. Ini sudah ditandai sebagai batasan sementara di kamus.

## 3. Isi handoff

| File | Isi | Di Git |
|---|---|---|
| `H1c_plus_spec.json` | setup (termasuk `setup_conditions_all_must_hold`), aturan baca, penyetaraan, 283 definisi ciri, 142 sinyal (syarat persis, statistik, `search_part` dan `check_part`, uji, status, anggota), `top10` (dengan `check_part`) | ya |
| `H1c_plus_conditions.csv` | 165 syarat, satu baris per syarat | ya |
| `HANDOFF_H1C_PLUS.md` | dokumen ini | ya |
| `vectors/` | 236 kejadian H1c+ (entry, stop, target, hasil), sinyal per keluarga, nilai 283 ciri per kejadian, termasuk skor model | bundel saja |
| `model_drill1.json`, `model_drill2.json` | model skor yang dibekukan, untuk tiga sinyal berbasis model (K476, K345, K336) | bundel saja |
| `handoff_check.py` | pemeriksa | Git |

**Uji terhadap spec:** `handoff_check.py` (hanya spec dan vektor) membangun ulang **142/142 sinyal sama persis**.

**Perubahan dibanding spec H1a+:**
- syarat setup ditulis sebagai data (`setup_conditions_all_must_hold`), tidak lagi sebagai teks `daily_filter` dan
  `extra_conditions_of_this_setup`;
- nama kunci uji 1 kini mengikuti setup: `test1_t_vs_setup` dan `test1_romano_wolf_pass_vs_setup`;
- setiap keluarga punya `measures.search_part` (2023–2025) dan `measures.check_part` (2026).

## 4. Keputusan terbuka dan batasan

- **Top 10 belum membaca 2026.** Lihat pertanyaan di laporan sesi ini. Usulannya: 2026 menjadi syarat atau kelemahan di aturan
  top 10, dan itu perlu keputusan user.
- **Sinyal baru di saham yang posisinya masih terbuka:** di hasil riset, posisi kedua tetap dibuka. 24,6% trade H1c+ tumpang-tindih
  di saham yang sama.
- **Riwayat per saham di kartu:** usulan tiga tingkat, sama dengan H1a.
- **Ukuran sampel:** 54 sinyal H1c+ di 2026, dan 18–25 per setup detail teratas. Tidak cukup untuk membuktikan apa pun di 2026
  saja; pembuktiannya lewat uji maju.
