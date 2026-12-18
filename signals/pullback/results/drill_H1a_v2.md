# Drill kedua H1a: konstelasi IHSG dan kolom teks (2026-12-18)

## Keputusan dan cakupan

User 2026-12-18:
- "Coba untuk H1A kita drill down lagi ... include konstelasi IHSG accross timeframe, diatas atau dibawah EMA tertentu";
- pilihan 1A (data latihan saja), 2B (semua indikator EDGE dan grid MA di IHSG), 3 "ya" (kolom teks);
- "Next harus di show semua di each H1A yang di drill ... Confidence expentancy harus di show, trade overlapo metrics kasih saya
  ringkasannya";
- "Go drill ulang".

Data latihan saja: cari sebelum 2025, cek Januari – Juni 2025. Periode akhir tidak dibaca.

## Yang berubah dari drill pertama

| | Drill pertama | Drill kedua |
|---|---|---|
| Ciri | 2.941 | 4.142 (ditambah 1.201 ciri IHSG: 1 jam, 4 jam, harian, mingguan) |
| Kolom teks (urutan B/O/A, jalur flow FL34/FL56) | tidak terbaca | terbaca: di aturan, peta nilai, dan model |
| Kondisi yang dicoba | 35.294 | 57.600 |
| Baris peta nilai | 1.238 | 2.238 (9.358 kotak) |
| Rentang 95% dan tumpang-tindih | hanya setup (semua latihan) | setup (semua, cari, cek), setiap aturan (cari, cek), setiap sepertiga model |
| Aturan 1–20 bertahan di cek | 4 (16 sampel cek kurang) | 20 (median 37 sinyal cek) |
| AUC model di cek (populasi) | 0,54 | 0,519 |
| Sepertiga model H1a di cek | +0,77 / +2,20 / +4,03% | +2,64 / +0,73 / +3,63% (tidak berurutan) |

Uji kausal IHSG: dipotong di 60% dan 85%, 4.281.712 nilai, 0 yang membaca masa depan.

## Temuan

- **IHSG sangat dominan.**
  - 14 dari 25 ciri terkuat model adalah ciri IHSG, hampir semuanya dengan arah "IHSG lebih lemah → H1a lebih sering works".
  - Contohnya kemiringan EMA 200 harian IHSG, BDO mingguan IHSG, dan Stochastic harian IHSG.
- **Aturan teratas berisi "IHSG 1 jam di bawah EMA 200/250"** dan "swing IHSG 4 jam yang sedang turun".
- **Data latihan H1a berdasarkan posisi IHSG terhadap EMA:**
  - IHSG 1 jam di bawah EMA 200: 224 sinyal, alpha expectancy +2,91.
  - IHSG 1 jam di atas EMA 200: 69 sinyal, −0,55.
  - IHSG harian di atas atau di bawah EMA 200: tidak berbeda (+2,08 vs +2,13).
- **Jalur flow sekarang terbaca.** FL56 "membaik_positif" (30 sinyal) punya alpha expectancy +4,07 di latihan dan +8,13 di cek. FL34
  "membaik_positif" +2,77 dan +7,26. Sampelnya kecil.

## Batas yang penting

1. **Bagian cek H1a pada dasarnya satu kejadian pasar.**
   - 102 sinyal cek jatuh di Januari 5, Februari 32, Maret 47, April 18. Mei – Juni tidak ada sinyal yang selesai sebelum akhir
     latihan.
   - Aturan 1: 30 dari 39 sinyal ceknya di Maret 2025, hanya di 11 tanggal.
   - Artinya, cek ini mengukur penurunan IHSG Februari – April 2025 dan pantulannya.
2. **Bagian cek tidak bisa menguji kondisi IHSG di atas EMA 200 harian.** Semua 102 sinyal cek terjadi saat IHSG di bawah EMA 200
   harian, dan 100 dari 102 saat di bawah EMA 200 1 jam.
3. **Arah yang ditemukan adalah beli saat pasar lemah, karena pelemahan di data latihan selalu memantul.**
   - Uji akhir drill pertama: 2026 (IHSG −41,3%) justru masa H1a paling lemah (expectancy +0,47%).
   - Jadi syarat "IHSG di bawah EMA" dari latihan kemungkinan tidak melindungi saat crash yang terus berlanjut.
   - Ini belum diuji. Periode akhir H1a sudah terpakai, dan user memilih 1A.
4. **Riwayat 1 jam hanya sejak 2023, jadi tidak ada pasar bearish berkepanjangan di data latihan H1a.** Untuk mempelajari saringan
   rezim IHSG, perlu setup dengan riwayat yang melewati beberapa penurunan besar: 4 jam sejak 2020 (crash 2020), harian sejak 2018.
5. **57.600 kondisi dicoba.** Angka cari (+4,3 s/d +7,3%) terangkat kebetulan. Rentang 95% di cek melewati nol di 16 dari 20 aturan.
   Aturan 4, 5, 7 dan 8 batas bawahnya +0,22 s/d +0,40, dengan 37 sinyal di 11 tanggal.
6. **Beberapa aturan pada dasarnya sama.** Misalnya aturan 1, 3, 6, 13, 15, 17, 19 dan 20 memilih 39 sinyal cek yang sama.
7. **Rentang dan ESS berbeda sedikit dari ringkasan setup** (+0,29 vs +0,26; ESS 149 vs 155). Penyebabnya, `setup_stats.py` memakai
   satu urutan acak untuk semua setup dan drill memakai urutannya sendiri.
