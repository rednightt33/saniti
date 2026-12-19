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

## Berkas

- Kode: `pipeline.py population … 1D` (populasi untuk timeframe mana pun) dan `run_pipeline.sh` (awal bagian cari mengikuti
  timeframe: 1 jam 2023, 4 jam 2020, harian 2018).
- Halaman drill dua versi ada di bundel (di luar Git, karena memuat saham dan tanggal).
