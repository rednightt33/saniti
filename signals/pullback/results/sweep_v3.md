# Sisir lengkap fingerprint B/O/A dan setup kandidat (data latihan, 2026-12-17)

User 2026-12-17: "Sisir ulang dulu baru setup candidate." Sebelumnya: "Ciri yang lolos jadi setup kandidat, lalu ukur dan
beri galeri" dan (tentang EMA) "untuk memfilter tren semua level EMA sudah dicoba. Misalkan yang common 250 ataupun 26 across
time frame."

## Yang disisir

- Semua 67 indikator harga EDGE di timeframe sinyal **dan** di setiap timeframe konstelasi (harian: 4 jam, 1 jam, mingguan;
  4 jam: 1 jam, harian, mingguan; 1 jam: 4 jam, harian, mingguan), tiap timeframe di candle terakhirnya yang sudah diketahui.
- Grid MA di setiap timeframe: EMA dan SMA 9, 10, 13, 20, 21, 26, 34, 50, 55, 89, 100, 144, 150, 200, 250; di atas atau di bawah,
  jarak dalam ATR, kemiringan 5 candle (EMA disamakan dengan Terminal, selisih ≤ 10⁻¹⁴).
- Nilai osilator selama kaki pullback (terendah, tertinggi, perubahan dari Candle 1 ke tembus), satuan diturunkan dari registry.
- Flow broker harian, jalur FL34/FL56, bentuk setup, likuiditas, IHSG (seperti putaran 2).
- Cermin sisi jual: harga dibalik (`mirror_prices.py`, K / harga), semua indikator dihitung ulang dengan kode EDGE, B/O/A dan
  pembanding dicari ulang; Flow tidak punya cermin.
- Ukuran: poin works di atas pembanding kondisi sama (`boa_cmp2.py`). Skrip: `fingerprint.py`, `sweep_merge.py`. Tabel lengkap:
  `sweep_v3_effects.csv`.

## Hasil sisir

- 4.279 uji; 989 lolos q ≤ 0,10; 911 juga stabil (semua sub-periode, likuid dan kurang likuid); 724 juga searah di cermin.
- EMA 26 dan 250 (pertanyaan user): sinyal harian dengan mingguan **di bawah EMA 26** +12,3 poin dibanding di atasnya (q 0,00,
  cermin searah); 4 jam: mingguan di bawah EMA 250 +6,3 dan 4 jam sendiri di bawah SMA 250 +6,2 (cermin searah); harian di
  bawah EMA 250 +5,8.
- Tema yang lolos: tren timeframe besar belum naik (mingguan di bawah EMA/SMA 20–34, KAMA mingguan turun, Supertrend mingguan
  turun); oversold di timeframe satu tingkat di atas (Stochastic harian, SMI 4 jam); struktur turun di 4 jam dan harian;
  momentum MA pendek berbalik naik di candle tembus (1 jam); outlier tidak tepat sebelum A (harian); bull divergence harian
  untuk sinyal 4 jam. Buruk: bull divergence tepat di candle sinyal 1 jam, Alpha Volatile mingguan kembali dari atas pita,
  swing high mingguan baru terkonfirmasi.
- Flow: FL56 membaik dari negatif di 1 jam tetap lolos (+5,2 vs −3,4, q 0,00, stabil; tanpa cermin); FL34 belum (q 0,14–0,38).

## Setup kandidat (`candidates.py`, `candidates_train.csv`)

Poin works di atas pembanding kondisi sama; periode = tiga sub-periode; cermin = setup yang sama di harga yang dibalik.

| Kode | Setup | Sinyal | Saham | Works | Kondisi sama | Selisih | Periode | Saham positif | t | Cermin |
|---|---|---|---|---|---|---|---|---|---|---|
| H1a | B/O/A 1 jam + Stochastic harian oversold | 299 | 67 | 44,8% | 36,1% | **+8,8** | +9,2 / +10,3 / +7,2 | 60% | 3,34 | +5,1 |
| H1c | B/O/A 1 jam + struktur 4 jam dan harian turun, tanpa bull div di candle sinyal | 572 | 88 | 39,9% | 33,0% | **+6,8** | +10,6 / +6,8 / +2,4 | 66% | 2,15 | +7,4 |
| H1b | B/O/A 1 jam + FL56 membaik dari negatif | 448 | 86 | 35,9% | 30,8% | **+5,2** | +3,8 / +6,2 / +5,6 | 56% | 2,79 | (flow) |
| D2 | B/O/A harian + mingguan di bawah EMA 26 + SMI 4 jam oversold | 185 | 75 | 56,8% | 49,9% | **+6,8** | +23,5 / +7,3 / −0,8 | 52% | 2,56 | +3,6 |
| H4c | Tembus A saja 4 jam + harian di bawah EMA 200 | 2.309 | 95 | 46,5% | 42,7% | **+3,9** | +7,2 / +2,7 / +2,4 | 61% | 3,37 | +3,6 |
| H4a | B/O/A 4 jam + bull divergence harian 30 hari | 278 | 82 | 50,4% | 43,9% | +6,5 | +11,6 / +5,2 / +5,5 | 62% | 1,21 | +0,1 |
| H4b | B/O/A 4 jam + mingguan di bawah EMA 26 + Stochastic harian oversold | 445 | 84 | 49,7% | 44,8% | +4,8 | +12,4 / +2,0 / +4,1 | 67% | 2,32 | −2,3 |
| D1 | B/O/A harian + mingguan di bawah EMA 26 | 1.479 | 94 | 43,3% | 45,7% | −2,4 | negatif | 47% | −1,13 | −2,6 |
| D3 | D1 + harian di bawah EMA 250 | 1.085 | 92 | 42,2% | 44,6% | −2,3 | negatif | 46% | −0,93 | −1,9 |

Cek 2R (hasil per transaksi, sinyal vs pembanding versi 1): D2 +1,46% vs −1,21%; H1a +0,36% vs −0,61%; H4c +0,20% vs −0,20%;
yang lain mendekati 0. Galeri gerakan kandidat (label data disembunyikan, `gallery_candidates.py`) dikirim ke user: harian 12
(D2), 4 jam 16 (H4c, H4a, H4b), 1 jam 16 (H1a, H1b, H1c).
