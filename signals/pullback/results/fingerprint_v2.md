# Fingerprint B/O/A, putaran 2: pembanding kondisi sama dan jalur flow (data latihan, 2026-12-17)

User 2026-12-17 (sesudah opsi A ditawarkan): "Setelah itu perhatikan indikator institutional versus individual FL. Perhatikan
value tersebut ketika di posisi candle A dan bandingkan dengan value sebelum candle A. Apakah posisi candle A lebih baik
dibanding value indikator tersebut sebelumnya? Misalkan, value institutional versus individual pada saat candle A terjadi
adalah minus 40. Sementara value 5 candle sebelumnya adalah minus 45. lalu value sebelumnya ternyata -50 artinya ada
perbaikan dr sisi flow juga / bisa juga kebaikan kalo ternyata sudah diatas value candle A 20 value 5 candle sblm A 15
value 8 candle sblm A 10".

Skrip: `verification/research/pullback/boa_cmp2.py` (pembanding kondisi sama), `fingerprint.py` (CMP=c2_works; ciri jalur
flow). Pembanding kondisi sama: per sinyal 20 candle acak dari saham dan timeframe yang sama, tahun yang sama, dengan
struktur (Alpha Bullish Price Structure), Stochastic oversold, kedalaman di bawah SMA 50 (tersil) dan volatilitas (NATR,
tersil) yang sama di candle-nya sendiri (95% cocok di keempatnya). Jalur flow: nilai harian di candle A (sinyal 4 jam / 1 jam:
sesi sebelumnya) dibanding 5 dan 8 hari sebelumnya; membaik = A > 5 sebelum > 8 sebelum; dipisah menurut tanda nilai di A.

## Kelas B/O/A terhadap pembanding kondisi sama

- Tidak ada urutan B/O/A yang lebih baik dari candle acak dalam kondisi yang sama; harian semua sinyal −2,1 poin (q 0,02).
- Satu-satunya yang positif: tembus Candle A **tanpa** B/O di 4 jam saat harian di bawah EMA 200: +3,9 poin (2.603 sinyal,
  59% saham positif, 3 dari 3 periode, q 0,03); di bawah EMA 100 +3,4 (q 0,04).

## Ciri yang tetap memisahkan terhadap pembanding kondisi sama (stabil, q ≤ 0,10; 169 dari 1.180)

- Sinyal 4 jam dengan bull divergence harian dalam 30 hari: +6,5 vs −3,5 poin (q 0,01, 3/3 periode).
- Sinyal 1 jam dengan Broker Strength (FL56) membaik tapi masih negatif: +5,2 vs −3,4 untuk "positif tapi tidak membaik"
  (q 0,01, 3/3).
- Bull divergence terkonfirmasi tepat di candle sinyal 1 jam: −12 poin (buruk).
- Harian: outlier tepat sebelum A (kuintil terdekat) −9,3 poin; outlier jauh sebelum A +2,4.
- Harian: harga jauh di atas garis Supertrend (tren naik) −13,5 poin.
- Harian: SMI 4 jam oversold (SMI MTF) +3,6 vs −5,7.

## Jalur flow (permintaan user), poin works di atas pembanding

| Keadaan di candle A | FL34 harian | FL34 4 jam | FL34 1 jam | FL56 1 jam |
|---|---|---|---|---|
| Membaik, masih negatif (−50 → −45 → −40) | −0,1 / −7,1 | +5,1 / +2,5 | **+6,6 / +3,3** | **+6,5 / +5,2** |
| Membaik, sudah positif (10 → 15 → 20) | +1,7 / −5,3 | −1,2 / −2,8 | +1,2 / +2,0 | −1,9 / +0,2 |
| Tidak membaik, negatif | +3,5 / −3,3 | 0,0 / −3,0 | +1,4 / −1,2 | +3,2 / +0,2 |
| Tidak membaik, positif | +0,7 / −4,9 | −2,9 / −3,0 | −1,2 / −1,4 | −2,4 / −3,4 |

(angka kiri: pembanding versi 1; kanan: pembanding kondisi sama). Perbaikan flow dari wilayah negatif adalah keadaan terbaik
untuk sinyal 1 jam dan 4 jam; di harian tidak ada efek. Terhadap pembanding kondisi sama, FL56 di 1 jam signifikan (q 0,01),
FL34 belum (q 0,16–0,24).
