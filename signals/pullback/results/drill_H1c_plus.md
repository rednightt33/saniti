# Drill H1c+ (2026-12-19)

User 2026-12-19: "coba h1c+ sekarang, drill down dulu".

> **Diganti** oleh drill di seluruh data dengan proses gabungan (`kamus_H1c_plus.md`, user 2026-12-19: "Catat ya, kalau gitu drillnya
> mesti diulang", "H1C+."). Dokumen ini tetap sebagai riwayat.

Dua versi dijalankan sekaligus, **tanpa IHSG** (fitur `fp5v3`) dan **dengan IHSG** (`fp6v3`). Susunannya:
- data latihan: cari sebelum 2025, cek Januari – Juni 2025;
- kolom teks terbaca;
- rentang 95% dan tumpang-tindih di setiap aturan dan sepertiga model.

H1c+ = B/O/A 1 jam + struktur V2 4 jam dan harian sama-sama turun + tidak ada bull divergence di candle sinyal + close 1 jam di atas EMA 55.

## Ringkasan

| | Sinyal | Win | RR | Expectancy | Rentang 95% | Hold (hari) |
|---|---|---|---|---|---|---|
| Semua latihan | 143 | 49,7% | 1,83 | +2,91% | +0,78 s/d +5,23 | 13,0 |
| Cari | 106 | 52,8% | 1,60 | +2,73% | +0,56 s/d +5,01 | 14,3 |
| Cek | **37** | 40,5% | 2,67 | +3,40% | −2,20 s/d +9,54 | 9,1 |

- **Tanpa IHSG:** 18.956 kondisi dicoba, 5.572 kotak.
- **Dengan IHSG:** 32.563 kondisi, 9.357 kotak.

## Temuan

- **Bagian cek terlalu kecil (37 sinyal) untuk menilai aturan.**
  - Tanpa IHSG: 20 dari 20 aturan kurang sampel (10–16 sinyal cek).
  - Dengan IHSG: 18 kurang sampel. Dua yang "bertahan" (IHSG mingguan swing high HH = 1, dan IHSG harian swing low terakhir LL) memilih
    **semua** 37 sinyal cek, jadi di bagian cek keduanya tidak menyaring apa pun.
- **Pola yang berulang:**
  - tanpa IHSG: "ATR Score 1 jam di luar pita 30–70" (volatilitas ekstrem), sering ditambah close harian di bawah SMA 10;
  - dengan IHSG: "SMI +2 IHSG 1 jam tidak sedang overbought/oversold".
- **Model skor, sepertiga H1c+ di cek** (12–13 sinyal per sepertiga):

  | Versi | Rendah | Tengah | Tinggi |
  |---|---|---|---|
  | Tanpa IHSG | −0,58% | +4,66% | +5,91% |
  | Dengan IHSG | −0,95% | +3,49% | +7,34% |

  Urutannya benar di kedua versi, tapi sampelnya sangat kecil.

## Kesimpulan
Drill H1c+ tidak bisa menilai aturan di bagian cek karena sinyalnya hanya 37. Penilaian yang berarti harus lewat kamus di seluruh data
(2023 – Desember 2026), lalu saringan dan uji 1–4. Untuk itu sinyal H1c+ di seluruh data perlu dibangun dulu: `dictionary.py build` sekarang
hanya membangun H1a.
