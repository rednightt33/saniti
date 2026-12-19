# Handoff setup H1a+ dan 1.832 setup detail-nya

User 2026-12-19:
- "Oke, nggak apa-apa. Siapkan dulu handoff ya";
- "nanti pada saat hand off saya minta juga untuk dikasih top 10 deh dari strategi setup detailnya yang likely, balance, win rate,
  ekspektansi bagus tapi juga bukan merupakan kebetulan".

Dokumen ini melengkapi `HANDOFF_H1A.md`. **Semua aturan H1a berlaku** (bagian 2–5 di dokumen itu: pemicu, candle yang dibaca,
penyetaraan, arti syarat). H1a+ menambahkan satu syarat pada setup, lalu setiap setup detail menambahkan syarat lagi di atasnya.

## 0. Status

| | |
|---|---|
| **H1a+ sendiri** | 285 sinyal (Maret 2023 – Desember 2026, 67 saham), win 50,5%, RR 1,86, **expectancy +2,74% (rentang 95% +1,04 s/d +4,36)**, alpha +3,16. Modal 10 jt menjadi 16,79 jt. |
| Setup detail | 1.832 keluarga lolos saringan kualitas (dari 6.413) |
| Lolos uji ketat "menghasilkan uang" sesudah koreksi (Romano–Wolf melawan nol) | 4 keluarga |
| Lolos saringan tanggal acak (q ≤ 0,10) | 10 keluarga, 1 di antaranya (K919) juga lolos kondisi IHSG |
| Terbukti **lebih baik dari H1a+ sendiri** | **0**: setiap setup detail adalah hipotesis untuk uji maju |
| PBO | 0,15: memilih yang teratas bekerja jauh lebih baik dari H1a (0,43) |

Ringkasan lengkapnya ada di `signals/pullback/results/kamus_H1a_plus.md`.

## 1. Setup H1a+ = H1a + satu syarat

| Unsur | Definisi |
|---|---|
| H1a | lihat `HANDOFF_H1A.md` bagian 2: tembus Candle A 1 jam, B dan/atau O dalam 30 candle, Stochastic harian oversold |
| **Syarat tambahan** | `higher_4h:v2_structure == 0`: struktur V2 saham di **bar 4 jam terakhir yang sudah selesai** saat bar sinyal close sedang turun. Swing high terkonfirmasi terakhir di bawah swing high sebelumnya, **dan** swing low terkonfirmasi terakhir di bawah swing low sebelumnya (Alpha Price Structure V2, I64, bawaan). |
| Entry, stop, target, keluar | sama dengan H1a: entry di open bar berikutnya; stop = close di bawah low Candle 1; target = close ≥ 2R; tanpa batas waktu; biaya 0,4% |

## 2. Top 10 (permintaan user)

**Aturan urutan** (juga ditulis di `top10.rule` di spec):
- **Tingkat A** = ada bukti bukan kebetulan: lolos uji 1 melawan nol (Romano–Wolf), atau lolos saringan tanggal acak.
- **Tingkat B** = t melawan nol ≥ 3, serta lolos kondisi IHSG, masuk akal, dan kepekaan.
- Di dalam satu tingkat: yang kelemahannya lebih sedikit didahulukan, lalu skor seimbang (rata-rata persentil win rate, batas bawah
  rentang 95% expectancy, dan t melawan nol).
- Keluarga yang tanggal masuknya lebih dari 70% sama dengan yang sudah masuk daftar dilewati. Contoh: K932, volatilitas historis 1 jam
  tinggi, lolos uji 1, tapi 79% tanggalnya sama dengan K622.

| # | Tingkat | Sinyal | Syarat (ditambah ke H1a+) | Sinyal | Win | RR | Expectancy | Rentang 95% | t vs nol | Bukti bukan kebetulan | Kelemahan |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | A | H1a+-K1176 | SMI +2 (4 jam, dibaca dari grafik 1 jam) di −77,9 s/d −66,9 | 63 | 65,1% | 2,30 | +6,70% | +3,63 s/d +9,55 | 4,67 | uji 1 lolos | – |
| 2 | A | H1a+-K919 | ROC 1 jam naik > 7,19 dari Candle 1 ke candle sinyal | 65 | 60,0% | 1,97 | +8,95% | +4,05 s/d +13,30 | 3,99 | tanggal acak (q 0,061) | – |
| 3 | A | H1a+-K622 | NATR 1 jam > 2,43 (volatilitas tinggi) | 70 | 68,6% | 1,90 | +9,90% | +4,86 s/d +14,64 | 4,17 | tanggal acak | kondisi IHSG |
| 4 | A | H1a+-K713 | Sinyal PPO harian ≤ −4,98 | 68 | 67,6% | 2,25 | +8,68% | +4,19 s/d +12,62 | 3,64 | tanggal acak | kondisi IHSG |
| 5 | A | H1a+-K2487 | Net Buy Intensity harian 28 s/d 35,1 | 57 | 57,9% | 3,04 | +6,09% | +3,26 s/d +9,22 | 4,59 | uji 1 lolos | masuk akal |
| 6 | A | H1a+-K2254 | Ultimate Oscillator 1 jam > 58,5 | 58 | 58,6% | 2,42 | +8,82% | +3,73 s/d +12,88 | 3,25 | tanggal acak | kondisi IHSG |
| 7 | A | H1a+-K2256 | Histogram PPO 1 jam > 0,386 | 58 | 58,6% | 2,02 | +7,80% | +3,46 s/d +11,95 | 4,69 | uji 1 lolos | kondisi IHSG, masuk akal |
| 8 | B | H1a+-K2636 | jarak close 4 jam ke SMA 89: −7,58 s/d −6,51 ATR | 57 | 68,4% | 2,06 | +6,53% | +3,30 s/d +9,92 | 3,75 | t ≥ 3 (tanpa koreksi) | – |
| 9 | B | H1a+-K4371 | Top Brokers Imbalance harian −0,273 s/d −0,181 | 51 | 66,7% | 2,03 | +5,94% | +2,93 s/d +9,17 | 3,61 | t ≥ 3 (tanpa koreksi) | – |
| 10 | B | H1a+-K3618 | Signal Alpha Extract harian −2,43 s/d −2,05 | 54 | 66,7% | 1,89 | +6,11% | +2,93 s/d +9,34 | 3,52 | t ≥ 3 (tanpa koreksi) | – |

Syarat persisnya (ambang angka penuh, candle yang dibaca, penyetaraan) ada di `families` dan `features` di spec, dengan `signal_id`
yang sama.

## 3. Isi handoff

| File | Isi | Di Git |
|---|---|---|
| `H1a_plus_spec.json` | setup (termasuk `extra_conditions_of_this_setup`), aturan baca, penyetaraan, 1.594 definisi ciri, 1.832 sinyal (syarat persis, statistik, uji, status, anggota), `top10` | ya |
| `H1a_plus_conditions.csv` | 1.837 syarat, satu baris per syarat | ya |
| `HANDOFF_H1A_PLUS.md` | dokumen ini | ya |
| `vectors/` | 285 kejadian H1a+ (entry, stop, target, hasil), sinyal per keluarga, nilai 1.594 ciri per kejadian, termasuk skor model | bundel saja |
| `model_drill1.json`, `model_drill2.json` | model skor yang dibekukan, untuk satu sinyal berbasis model (H1a+-K66) | bundel saja |
| `handoff_check.py` | pemeriksa | Git |

**Uji terhadap spec:** `handoff_check.py` (hanya spec dan vektor) membangun ulang **1.832/1.832 sinyal sama persis**.

**Dua jenis syarat yang tidak ada di handoff H1a:**
- `equals_g6`: lihat tabel arti syarat di `HANDOFF_H1A.md`. Dipakai untuk kolom dengan sedikit nilai, misalnya level IHSG mentah, yang
  dicocokkan dalam 6 digit bermakna.
- **Skor model** (`model_score:drillN`, satu sinyal): skor = peluang "works" dari booster XGBoost di file model. Kolom dimasukkan
  sesuai urutan `columns_in_order`, kolom teks diubah ke kode dengan `text_columns_codes`, dan kolom yang tidak ada dibiarkan kosong.
  Sinyalnya berlaku kalau skor ada di dalam rentang.

## 4. Keputusan terbuka dan batasan

- **Sinyal baru di saham yang posisinya masih terbuka:** di hasil riset posisi kedua tetap dibuka. 28,4% trade H1a+ tumpang-tindih di
  saham yang sama.
- **Riwayat per saham di kartu:** usulan tiga tingkat, sama dengan H1a.
- **Ukuran sampel:** hanya 285 kejadian H1a+, dan setiap setup detail sekitar 50–70 kejadian. Tidak ada syarat tambahan yang terbukti
  lebih baik dari H1a+ sendiri; pembuktiannya lewat uji maju.
- **Pemilihan:** keluarga dipilih dari data yang sama dengan yang dipakai mengukurnya (keputusan user: semua data, tanpa pemisahan).
