# Galeri gerakan B/O/A versi 3: jawaban user dibanding label data (2026-12-17)

Jawaban user 2026-12-17 (apa adanya):
`BOA1D d01=N d02=Y d03=Y d04=Y d05=N d06=N d07=N d08=Y d09=Y d10=N d11=Y d12=N d13=Y d14=N d15=N d16=N`
`BOA1H h01=Y h02=N h03=Y h04=Y h05=N h06=N h07=Y h08=N h09=N h10=N h11=N h12=Y h13=N h14=N h15=Y h16=N`

Galeri: `verification/research/pullback/gallery_moves.py` (data latihan, label data disembunyikan, tampilan 60 candle harian
/ 140 candle 1 jam sesudah entri). Kolom: R% = jarak entri ke titik batal (low Candle 1); naik% = puncak tertinggi dalam
tampilan dibanding entri; turun% = titik terendah sebelum puncak itu; puncak = candle ke berapa sesudah entri; akhir% = close
candle terakhir tampilan.

| Gambar | Urutan | User | Label 2R | R% | naik% | turun% | puncak | akhir% |
|---|---|---|---|---|---|---|---|---|
| d01 | B→A | N | gagal | 1.6 | 12.2 | -10.3 | 54 | 6.2 |
| d02 | O→B+A | Y | gagal | 14.9 | 50.7 | -15.9 | 49 | 37.3 |
| d03 | O→B→A | Y | berhasil | 12.2 | 65.2 | -4.3 | 15 | 6.1 |
| d04 | O→B→A | Y | berhasil | 5.3 | 18.9 | -5.0 | 37 | 13.3 |
| d05 | O→A | N | gagal | 4.5 | 5.8 | -5.8 | 28 | -10.4 |
| d06 | B→A | N | kedaluwarsa | 12.3 | 6.1 | -1.8 | 6 | -14.7 |
| d07 | O→B+A | N | kedaluwarsa | 16.6 | 1.8 | -1.8 | 1 | -8.6 |
| d08 | O→B→A | Y | gagal | 5.0 | 17.5 | -6.8 | 52 | 14.6 |
| d09 | A only | Y | berhasil | 21.5 | 129.8 | -5.5 | 44 | 79.8 |
| d10 | B+A | N | kedaluwarsa | 7.1 | 2.9 | -16.0 | 54 | -4.3 |
| d11 | O→A | Y | berhasil | 4.2 | 11.7 | -1.9 | 35 | -5.1 |
| d12 | O→A | N | kedaluwarsa | 7.4 | 5.1 | -1.6 | 8 | -9.5 |
| d13 | A only | Y | berhasil | 0.8 | 45.2 | -0.4 | 58 | 39.1 |
| d14 | A only | N | berhasil | 3.2 | 17.4 | -12.4 | 45 | 8.5 |
| d15 | O→B+A | N | gagal | 3.1 | 6.5 | -6.6 | 42 | -15.4 |
| d16 | B+A | N | gagal | 2.8 | 12.7 | -16.0 | 47 | 5.5 |
| h01 | A only | Y | berhasil | 1.0 | 93.1 | 0.0 | 24 | 33.7 |
| h02 | B→A | N | kedaluwarsa | 4.2 | 4.2 | -1.4 | 15 | -4.2 |
| h03 | O→B→A | Y | gagal | 3.0 | 10.7 | -5.6 | 47 | 5.8 |
| h04 | O→A | Y | gagal | 0.6 | 5.3 | -5.5 | 132 | 3.2 |
| h05 | O→B+A | N | gagal | 3.5 | 2.0 | -14.4 | 88 | -1.0 |
| h06 | O→B→A | N | kedaluwarsa | 5.9 | 9.3 | -3.4 | 71 | 1.0 |
| h07 | B+A | Y | berhasil | 4.3 | 14.5 | -1.1 | 75 | -2.6 |
| h08 | O→B→A | N | kedaluwarsa | 3.7 | 6.5 | -0.9 | 31 | -12.0 |
| h09 | B→A | N | berhasil | 0.7 | 31.6 | 0.0 | 129 | 27.7 |
| h10 | O→A | N | gagal | 1.3 | 0.0 | -0.3 | 1 | -7.1 |
| h11 | O→A | N | gagal | 1.3 | 1.3 | -4.4 | 116 | -1.7 |
| h12 | A only | Y | berhasil | 9.2 | 31.7 | -6.7 | 132 | 18.3 |
| h13 | O→B+A | N | kedaluwarsa | 5.8 | 8.7 | -1.7 | 6 | -12.7 |
| h14 | B→A | N | gagal | 2.0 | 1.1 | -6.2 | 132 | -0.9 |
| h15 | O→B+A | Y | berhasil | 1.1 | 11.3 | -0.2 | 140 | 10.4 |
| h16 | A only | N | berhasil | 0.7 | 4.3 | 0.0 | 9 | 3.2 |

## Temuan

- Label 2R cocok dengan mata user di 25 dari 32 gambar (78%). Semua "kedaluwarsa" dinilai Tidak (8 dari 8); "berhasil"
  9 dari 12 Ya; "gagal" 4 dari 12 justru Ya.
- Beda utama: (1) user menilai Ya bila harga akhirnya naik besar walau sempat menembus low Candle 1 dulu (d02 +50,7% sesudah
  turun 15,9%; d08, h03, h04); (2) user menilai Tidak bila "berhasil 2R" hanya karena R-nya sangat kecil sehingga targetnya
  kecil (h16: R 0,7%, target +1,4%) atau turun dalam lebih dulu (d14).
- Aturan sederhana yang paling cocok dengan mata user: **naik ≥ 10% dari entri dalam tampilan dan kenaikan itu ≥ 2× penurunan
  sebelum puncak**: 29 dari 32 cocok (91%); dengan 1,5× 30 dari 32. Angka di sekitar 10% paling stabil (8%: 27–28, 12%: 25–27).
  Tidak cocok: h04 (Ya, naik hanya 5,3%), h09 (Tidak, naik 31,6% tetapi di candle 129 dari 140), dan satu lagi pada 2×.
- Ini 32 gambar; ambang ini usulan untuk diputuskan user, bukan hasil uji.
