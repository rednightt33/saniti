# Uji akhir pilot H1a (2026-12-18)

Keputusan user (2026-12-18): "Go uji akhir H1a"; cakupan "2. Aturan kombinasi ... DARI aturan 1-20 / 3. Peta nilai ... semua yang
ada di HTML"; "Ikutkan model dan H1a+". Kunci: `LOCK.json` version_4 dan `lock_final_H1a.json`, di-commit (`4cf15ceb`)
sebelum periode akhir dibaca. Kode: `verification/research/pullback/final_test.py`. Angka lengkap: `final_H1a_summary.json`.

## Periode dan data

- Periode akhir: 1 Juli 2025 sampai 16 Desember 2026 (akhir data), 1 jam, 100 saham KOMPAS100.
- Sinyal B/O/A 1 jam (semua kelas): 7.279.
  - Masuk: 6.977.
  - Selesai: 6.893.
  - Belum selesai di akhir data: 84, disisihkan.
  - Dengan pembanding: 6.888.
- Sebelum dijalankan, pipeline akhir diperiksa ulang pada sinyal latihan 24 saham (2.368 sinyal). Pesan commit `994fe33e`
  menulis 26 saham dan 2.501 sinyal: dua saham terhitung dua kali. Hasilnya:
  - 1.244 kolom drill (12 saham) dan 2.941 kolom model (14 saham) sama persis;
  - label 100% sama;
  - aturan 20/20, kotak peta nilai 5.427/5.427, dan sepertiga model sama dengan halaman.

## Hasil

### Setup

| | Label | Sinyal | Win rate | Expectancy | Rentang 95% | Alpha | Candle acak | PF | Tanpa 5 terbaik | ESS |
|---|---|---|---|---|---|---|---|---|---|---|
| H1a | bertahan | 157 | 44,6% | +0,61% (latihan +1,81%) | −2,54 s/d +3,72 | +2,22 (latihan +2,09) | −1,61% | 1,15 | −0,36% | 44 |
| H1a+ | bertahan | 90 | 47,8% | +1,51% (latihan +3,25%) | −1,71 s/d +4,42 | +2,88 (latihan +3,22) | −1,37% | 1,43 | −0,09% | 45 |

- **Alpha bertahan dengan besar yang hampir sama.** H1a tetap sekitar 2 poin di atas candle acak berkondisi sama, sama seperti di latihan.
- **Expectancy mutlak turun.** Penyebabnya, candle acak di periode ini rugi −1,61%, sedangkan di latihan −0,29%.
- **Bukan "kuat".** Rentang 95% melewati nol, dan tanpa 5 trade terbaik expectancy menjadi negatif.
- **Lainnya:** rugi beruntun terpanjang 16 (H1a), trade terburuk −22,1%.

### Model skor

Sinyal H1a per sepertiga skor, dengan batas dari latihan:

| Sepertiga | Expectancy | Alpha | Sinyal |
|---|---|---|---|
| rendah | −1,05% | +0,61 | 55 |
| tengah | +0,40% | +1,07 | 61 |
| tinggi | +3,15% | +6,07 | 41 |

- Urutannya sama dengan bagian cek di latihan (+0,77 / +2,20 / +4,03).
- Di populasi semua sinyal 1 jam, AUC 0,51 (acak), dan sepertiga populasi tidak berurutan.

### Aturan 1–20

- 12 bertahan, 8 tidak bertahan, 0 tidak terbaca.
- Semua 20 aturan alpha-nya positif.
- **Tapi hanya 10 dari 20 yang expectancy-nya di atas H1a sendiri**, sama dengan kebetulan.
- Expectancy di bagian cari +4,6 s/d +7,2%. Di uji akhir −1,6 s/d +3,4% (median +0,74%).

### Peta nilai

- Kelompok terbaik di latihan tetap di atas kelompok terburuk di 661 dari 1.152 baris (57%). Kalau kebetulan, 50%.
- Baris-baris ini saling terkait (ciri yang sama di timeframe lain, grid MA), jadi angka ini bukan 1.152 bukti terpisah.
- Per kotak: 2.912 dari 5.298 (55%) berada di sisi setup yang sama seperti di latihan.

### Tambahan, tidak dikunci sebelumnya

Baris dengan beda terbesar di latihan lebih sering bertahan, tapi bedanya menyusut sekitar lima kali:

| Baris (urut beda latihan) | Urutan bertahan | Beda di latihan | Beda di uji akhir |
|---|---|---|---|
| 80 teratas (yang tampil pertama di halaman) | 69% | 4,97 poin | 1,02 poin |
| 200 teratas | 67% | 4,69 poin | 0,86 poin |
| 500 teratas | 62% | 4,01 poin | 0,74 poin |
| semua | 57% | 3,11 poin | 0,41 poin |

## Kesimpulan

1. **Keunggulan H1a nyata secara relatif:** alpha +2 poin bertahan. Tapi sesudah biaya, keuntungannya tipis dan bergantung pada
   beberapa trade besar di periode yang lebih berat.
2. **Aturan kombinasi drill tidak menambah apa-apa yang bisa diandalkan.** Angka bagian cari terangkat oleh 35.294 kondisi
   yang dicoba.
3. **Model skor adalah satu-satunya alat drill yang urutannya bertahan di H1a.** Sampelnya kecil (41 sinyal di sepertiga
   teratas), jadi ini petunjuk, belum bukti.
4. **Peta nilai memberi arah yang sedikit lebih baik dari kebetulan,** terutama di baris dengan beda terbesar. Tapi besar efeknya
   kira-kira seperlima dari yang terlihat di latihan. Angka di peta nilai harus dibaca sebagai arah, bukan besaran.
5. **Periode akhir H1a sekarang sudah terpakai.** Ujian berikutnya untuk H1a dan turunannya adalah uji maju (fase alpha).
