# Kamus H1a+: seluruh data, saringan, dan uji 1–4 (2026-12-19)

User 2026-12-19:
- "Lanjut kamus H1a+ ... kamus di seluruh data, saringan, uji 1–4, ini dulu, kita cek resultnya sama2";
- "Kita kan ada 2 versi, satu versi satu tidak ada versi pake IHSG", lalu "ya" untuk versi tanpa IHSG.

## Drill
Dua versi drill di data latihan:
- **Tanpa IHSG:** 16.763 kondisi dicoba, 5.409 kotak. Aturan 1–20: 19 bertahan di cek. Model: sepertiga skor tinggi +7,15% di cek, rendah +2,62%.
- **Dengan IHSG:** 40.721 kondisi, 9.242 kotak (`drill_H1a_plus.md`).

## Kamus (Maret 2023 – Desember 2026)
- **H1a+ sendiri:** 285 sinyal, win 50,5%, RR 1,86, **expectancy +2,74%, rentang 95% +1,04 s/d +4,36**, alpha +3,16. Per tahun +4,13 / +1,50 /
  +3,80 / +1,18%.
- **Setup detail:** 14.698 → 8.548 himpunan berbeda → 6.413 keluarga.
- **Cek terpisah:** 200/200 sama dengan halaman drill dan kamus.

## Saringan dan uji

| Langkah | Tersisa |
|---|---|
| 1. Kualitas dasar | 1.833 |
| 2. Kondisi IHSG | 843 |
| 3. Melawan tanggal acak (BH q ≤ 0,10) | **1: K919** |
| 4. Masuk akal / 5. Tidak dobel | 1 |
| Uji 1: Romano–Wolf melawan H1a+ (batas t 4,78) | **0** (terbaik t 4,23; SPA p 0,20) |
| Uji 1: Romano–Wolf melawan nol (batas t 4,51) | **4** (K2487, K2256, K932, K1176) |
| Uji 2: PBO | **0,15** (yang terbaik di separuh data: di separuh lain median +5,34%, rugi 4% kali, di bawah H1a+ 17% kali) |
| Uji 3: Monte Carlo H1a+ | turun terdalam median 7,6%, 95% kasus di bawah 13,1%; peluang berakhir di bawah 10 jt 0,2% |
| Uji 4: Kepekaan | 1.287 dari 1.833 lolos |
| Modal 10 jt (H1a+ sendiri) | 16,79 jt (14,7% per tahun, turun terdalam terealisasi 8,1%); 1.833 keluarga: median 12,53 jt, tertinggi 18,84 jt, tidak ada di bawah 10 jt |

**K919** ("selama kaki pullback, ROC 1 jam naik lebih dari 7,19 dari Candle 1 ke candle sinyal"):
- 65 sinyal, win 60%, RR 1,97, expectancy +8,95% (rentang 95% +4,05 s/d +13,30);
- per tahun +14,9 / +11,3 / +11,1 / +1,75%;
- lolos saringan 3 (q 0,061), masuk akal, dan kepekaan (dilebarkan satu kelompok: 116 sinyal, +6,46%, rentang bawah +3,18);
- tetap positif dengan biaya 0,8% dan 1,2%;
- uji 1 melawan H1a+: t 3,39, di bawah batas 4,78.

**Empat yang terbukti menghasilkan uang sesudah koreksi** (Romano–Wolf melawan nol); belum terbukti lebih baik dari H1a+ sendiri:

| Keluarga | Syarat | Sinyal | Win | RR | Expectancy | Rentang 95% | Kondisi IHSG |
|---|---|---|---|---|---|---|---|
| K932 | HV (historical volatility) 1 jam > 30,3 (kelompok 5) | 65 | 63,1% | 2,15 | +9,78% | +5,71 s/d +13,99 | tidak lolos |
| K2256 | Histogram PPO 1 jam > 0,386 (kelompok 5) | 58 | 58,6% | 2,02 | +7,80% | +3,46 s/d +11,95 | tidak lolos |
| K1176 | SMI +2 (4 jam) dari 1 jam di −77,9 s/d −66,9 | 63 | 65,1% | 2,30 | +6,70% | +3,63 s/d +9,55 | lolos |
| K2487 | Net Buy Intensity harian di 28 s/d 35,1 | 57 | 57,9% | 3,04 | +6,09% | +3,26 s/d +9,22 | lolos |

## Perbandingan dengan H1a
H1a+ lebih kuat dan lebih mudah dipilah:
- expectancy +2,74% dengan rentang 95% di atas nol, dibanding H1a +1,35% yang rentangnya menyentuh nol;
- PBO 0,15 dibanding 0,43;
- empat setup detail terbukti menghasilkan uang, dibanding nol di H1a.

Tetap belum ada syarat yang terbukti lebih baik dari H1a+ sendiri sesudah koreksi data-snooping (uji 1).

## Perbaikan yang ditemukan saat menjalankan H1a+
Langkah 3 kini memakai expectancy persis, bukan yang dibulatkan 2 desimal. Setup itu sendiri sekarang menjadi acuan saja, bukan kandidat:
di langkah 3, uji 1, dan PBO. Hasil H1a sudah dijalankan ulang; lihat koreksi di `kamus_H1a.md`.
