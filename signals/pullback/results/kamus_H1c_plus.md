# H1c+ dengan proses gabungan: drill dan kamus di seluruh data (2026-12-19)

User 2026-12-19:
- "Semua data drill sudah dites menggunakan data dari 2023 sampai 2026 belum? ... Aturannya kan dicek seluruh populasi."
- "Kenapa nggak langsung drill dan kamus langsung dijadikan satu?", lalu "Catat ya, kalau gitu drillnya mesti diulang."
- "H1C+." (bangun proses gabungan dan jalankan untuk H1c+ dulu).

Ini hasil pertama proses gabungan (`SETUP_TEST_METHOD.md` bagian 11). Hasil ini menggantikan drill H1c+ di data latihan
(`drill_H1c_plus.md`).

## Setup

**H1c+** = H1c + close 1 jam di atas EMA 55. H1c sendiri adalah:
- B/O/A 1 jam (B dan/atau O sebelum atau pada tembus A);
- struktur V2 4 jam dan harian sedang turun;
- tanpa bull divergence di candle sinyal.

**Tidak ada syarat Stochastic.**

## Populasi dan pemeriksaan

- **Populasi:** semua sinyal B/O/A 1 jam dari Januari 2023 sampai 16 Desember 2026, sebanyak 17.912 sinyal:
  - 17.196 di-entry;
  - 84 belum selesai di akhir data, jadi disisihkan;
  - 16.753 punya pembanding.
- **Ciri:** 2.800 kolom per sinyal, 1.201 di antaranya konstelasi IHSG.
- **Pemeriksaan:** H1a yang dipilih dari populasi ini sama persis dengan bangunan kamus H1a sebelumnya. Sinyalnya 457 dari 457, dan
  2.792 kolom ciri bernilai sama.
- **Cek terpisah kamus:** 200 setup detail dibangun ulang tanpa kode kamus. Hasilnya 200/200 sama dengan jumlah di halaman drill,
  dan 200/200 sama jumlah dan expectancy-nya dengan kamus.

## H1c+ sendiri

236 sinyal di 79 saham (Februari 2023 – Desember 2026): win 43,2%, RR 1,85, **expectancy +1,76% (rentang 95% +0,03 s/d +3,51)**,
alpha +2,52.

| Bagian | Sinyal | Win | Expectancy |
|---|---|---|---|
| Cari (2023–2025) | 182 | 50,5% | **+3,32%** (rentang +1,46 s/d +5,06) |
| Cek (2026) | 54 | 18,5% | **−3,51%** (rentang −7,05 s/d +1,22) |

Per tahun: +3,29 / +2,17 / +4,14 / −3,51%. **H1c+ gagal di 2026.** Dengan modal 10 juta, H1c+ menjadi 14,06 juta (9,2% per
tahun, turun terdalam 19,9%).

## Drill (dua versi, seluruh data)

| | Tanpa konstelasi IHSG | Dengan konstelasi IHSG |
|---|---|---|
| Syarat dicoba | 25.090 | 44.738 |
| Ciri di peta nilai | 1.332 | 2.304 |
| Aturan 1–20 positif di cek 2026 | 6 dari 20 | 3 dari 20 |
| Sinyal cek per aturan | 12–24 | 5–25 |
| Model, sepertiga rendah / tengah / tinggi di cek 2026 (18 sinyal masing-masing) | −7,12 / +1,93 / −5,34% (tidak berurutan) | −7,39 / −5,87 / **+2,73%** (berurutan) |
| AUC populasi di cek | 0,513 | 0,534 |

"Tanpa IHSG" artinya tanpa konstelasi IHSG. Empat ciri IHSG dasar (jarak ke SMA 50 dan 200, return 20 dan 60 hari) tetap ada,
sama seperti drill-drill sebelumnya.

## Kamus, saringan, dan uji

- **Setup detail:** 15.234 → 8.897 himpunan sinyal berbeda → 6.635 keluarga.

| Langkah | Tersisa |
|---|---|
| ≥ 50 sinyal | 628 |
| 1. Kualitas dasar | 142 |
| 2. Kondisi IHSG | 125 |
| 3. Melawan tanggal acak (BH q ≤ 0,10) | 16 |
| 4. Masuk akal | 15 |
| 5. Tidak dobel | 10 |

| Uji | Hasil |
|---|---|
| Uji 1, Romano–Wolf **melawan H1c+ sendiri** | **3 lolos**: K476, K384, K287 (t kritis 3,87; SPA p 0,028; White p 0,031). H1a dan H1a+: 0. |
| Uji 1, Romano–Wolf melawan nol | 14 lolos (t kritis 3,60) |
| Uji 2, PBO | **0,048**: yang teratas di separuh tanggal hampir selalu tetap di atas di separuh lainnya (H1a 0,43; H1a+ 0,15) |
| Uji 4, kepekaan | 43 dari 142 lolos; 3 yang lolos uji 1 melawan H1c+ juga lolos |
| Modal 10 juta, 142 keluarga | 11,59 – 18,78 juta, tidak ada yang di bawah 10 juta |

### Tiga yang lolos semua langkah

| Keluarga | Syarat (ditambah ke H1c+) | Sinyal | Win | Expectancy (rentang 95%) | Cari 2023–2025 | **Cek 2026** | Modal 10 jt |
|---|---|---|---|---|---|---|---|
| K476 | model skor versi dengan IHSG, sepertiga tinggi | 56 | 73,2% | +10,77% (+6,91 s/d +14,63) | 38 sinyal, win 89,5%, +14,58% | **18 sinyal, win 38,9%, +2,73%** | 17,42 jt |
| K384 | −DI 1 jam ≤ 18,2, **dan** bar harian IHSG terakhir bukan inside bar, **dan** close 4 jam terakhir tidak di dalam Alpha SMA Band | 70 | 68,6% | +7,85% (+4,30 s/d +11,50) | 52 sinyal, win 80,8%, +9,63% | **18 sinyal, win 33,3%, +2,71%** | 16,70 jt |
| K287 | −DI 1 jam ≤ 18,2, **dan** bar harian IHSG terakhir bukan inside bar (K384 tanpa syarat ketiga) | 88 | 63,6% | +6,34% (+3,39 s/d +9,73) | 63 sinyal, win 76,2%, +8,26% | **25 sinyal, win 32,0%, +1,50%** | 16,88 jt |

Monte Carlo modal (10.000 kali, 10% per trade): median akhir K476 18,13 jt, K384 17,22 jt, K287 17,35 jt. Peluang di bawah 10 juta 0%,
turun terdalam p95 3,9–6,4%. H1c+ sendiri: median 14,89 jt, peluang di bawah 10 juta 5,1%, turun terdalam p95 25,5%.

## Peringatan utama: 2026

- **Aturan dan sepertiga model dipilih di 2023–2025.** Angka seluruh data mereka memuat data yang dipakai untuk memilih, jadi
  cenderung terlalu bagus. Satu-satunya bagian yang tidak dipakai untuk memilih adalah 2026.
- **Dari 99 keluarga yang punya ≥ 10 sinyal di 2026, hanya 13 yang positif di 2026.** Kamus H1c+ sebagian besar mencerminkan
  2023–2025.
- **Ketiga yang lolos semua langkah positif di 2026**, saat H1c+ sendiri −3,51%. Tapi sinyalnya sedikit (18–25), dan win
  rate-nya turun tajam dari bagian cari ke 2026:
  - K476: 89,5% → 38,9%;
  - K384: 80,8% → 33,3%;
  - K287: 76,2% → 32,0%.
  Win rate setinggi itu di bagian cari adalah tanda bahwa aturan dan model ikut "menghafal" data tempat mereka dipilih. Angka
  2026 lebih dekat ke yang bisa diharapkan.
- **Top 10 handoff disusun dengan aturan top 10 yang disepakati**, yang tidak membaca 2026. Akibatnya:
  - 3 dari 10 positif di 2026 dengan ≥ 10 sinyal (K476, K384, dan K387 +0,07%);
  - K345 (model versi tanpa IHSG, peringkat 3) −5,34% di 2026;
  - lima lainnya punya 2–14 sinyal di 2026, kebanyakan negatif.
  Angka 2026 setiap keluarga ada di spec (`measures.check_part`).

## Berkas

- Kode: `pipeline.py`, `run_pipeline.sh`, `drill.py` (periode lewat lingkungan), dan langkah kamus yang sudah ada.
- Handoff: `signals/pullback/handoff/HANDOFF_H1C_PLUS.md`, `H1c_plus_spec.json`, `H1c_plus_conditions.csv`.
- Halaman, tabel, dan vektor ada di bundel (di luar Git, karena memuat saham dan tanggal).
