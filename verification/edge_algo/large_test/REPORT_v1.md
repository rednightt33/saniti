# Uji besar EDGE algo, tahap 1 (versi 1, dijalankan 2026-12-17)

Definisi dan syarat lulus ditulis lebih dulu di `README.md` (commit `30804f4b`, ditambah penjaga gerakan ±35 % sebelum
dijalankan). Angka lengkap: `results_v1.json`. Data: `edge_algo_day` 2018-01-02 s.d. 2026-12-15, 862 saham, dibaca hanya
baca (pgweb); 31 saham yang dipakai menyusun aturan (30 terbesar nilai transaksinya + BBRI, BUMI, ANTM, ADRO, JECX)
dipisahkan, putusan membaca saham lainnya.

## Hasil utama (10 sesi, sesudah dikurangi IHSG, dibanding hari "harga turun" tanpa tanda)

| Algoritma | Kejadian | Selisih rata-rata | Interval 95 % (per bulan) | p placebo tanggal | p Holm | Separuh 1 / 2 | Lulus |
|---|---|---|---|---|---|---|---|
| A3 Price-explained | 2.896 | −0,61 pp | −1,25 s.d. +0,09 | 1,00 | 1,00 | −0,99 / −0,41 | tidak |
| A4 Correlation break | 280 | −0,31 pp | −1,47 s.d. +0,96 | 0,68 | 1,00 | −1,96 / +0,38 | tidak |
| A5 Style switch | 894 | +0,73 pp | −0,27 s.d. +1,76 | 0,17 | 0,85 | +1,10 / +0,55 | tidak |
| A6 Below cost | 15.329 | +0,17 pp | −0,55 s.d. +0,94 | 0,80 | 1,00 | +0,50 / −0,00 | tidak |
| A7 Valley divergence | 2.253 | −0,48 pp | −1,04 s.d. +0,15 | 0,91 | 1,00 | −0,09 / −0,70 | tidak |

**Tidak ada yang lulus.** Pada 20 sesi (horizon sekunder, bukan syarat lulus): A5 +1,60 pp (interval +0,26 s.d. +3,07,
p 0,015, positif di kedua separuh) — satu-satunya arah "beli" yang konsisten, tetapi hanya pada horizon sekunder dan
belum diuji dengan placebo anggota; A3 −1,16 pp dan A7 −1,25 pp (interval di bawah 0): sesudah tanda itu harga justru
lebih buruk dari hari turun biasa, seperti temuan kajian awal.

## A1/A2 (garis, bukan kejadian)

Per pemilihan anggota, di luar sampel (selama pilihan itu berlaku): korelasi arus pengikut dengan harga **tidak lebih
baik** dari seluruh sisi Foreign saham itu (median selisih −0,004; pengikut lebih mirip harga pada 49 % dari 22.775
pemilihan). Penyerap bergerak melawan harga jauh lebih kuat dari yang dilakukan sisi Foreign searah harga (median selisih
0,45; 83 % pemilihan).

## Batas uji ini

Placebo tahap 1 adalah tanggal acak di hari turun saham yang sama, bukan 200 kelompok anggota acak (tahap 2, belum
dibangun). Kejadian di dalam satu saham dibuat tidak tumpang tindih; antarsaham pada hari yang sama tidak.
