# Fingerprint B/O/A, putaran 1 (data latihan, 2026-12-17)

User 2026-12-17: "Yes, kita lanjut cari lagi finger print. Dengan catatan kita harus perhatikan apakah di setiap sampling
yang kamu kasih ada bool divergence, dan bagaimana the structure, apakah dia downtrend apa uptrend. Konstelasinya di time
frame yang lebih kecil dan lebih besar seperti apa ... kamu bisa lihat ke alpha price structure indicator ... Ini hanya salah
satu advice on top of bunch of indicator that you capture the fingerprint from." Lalu: "Lanjut cari fingerprint".

Skrip: `verification/research/pullback/fingerprint.py` (ciri dan uji), indikator mingguan dari `compute_all.ts` (WEEKLY=1).
Sinyal: B/O/A versi 3 dengan B atau O (8.892 sinyal: harian 2.008, 4 jam 2.889, 1 jam 3.995), label works (`../LOCK.json`
version_2). Ukuran efek: poin works di atas 20 entri acak yang dicocokkan dari saham yang sama (bukan proporsi works mentah,
karena saham yang bergejolak lebih mudah naik 10%). 1.145 uji (ciri × timeframe); Benjamini-Hochberg; stabil = arah sama di
semua sub-periode dan di saham likuid dan kurang likuid.

## Struktur dan divergence (permintaan user)

Struktur dari Alpha Bullish Price Structure (`structure`: turun = LH+LL, naik = HH+HL, campur), juga dari swing Alpha Price
Structure V2. Poin works di atas entri acak:

| Timeframe sinyal | Struktur turun | Struktur naik | Selisih | Stabil |
|---|---|---|---|---|
| Harian | +7,2 | −1,0 | +8,2 (V2: +10,2) | 3/3 periode, likuid dan tidak |
| 4 jam | +6,0 | −5,3 | +11,3 (V2: +12,4) | 3/3 |
| 1 jam | +4,7 | −1,2 | +5,8 (V2: +7,7) | 3/3 |

Konstelasi (struktur timeframe sinyal × timeframe besar, poin di atas entri acak; n di `fingerprint_v1` skrip):
- Harian × mingguan: turun×naik +8,4 (101 sinyal), turun×campur +5,5 (125), turun×turun +4,4 (76); naik×naik −5,2 (143).
- 4 jam × harian: turun×campur +7,9 (306), turun×turun +7,7 (318), turun×naik −0,9 (145); naik×turun −10,7 (68).
- 1 jam × 4 jam: turun×turun +8,5 (374), turun×campur +4,1 (517); naik×campur −2,8.
- Struktur mingguan sendiri tidak memisahkan (q 0,39–0,98); harian sebagai timeframe besar untuk 4 jam dan 1 jam: turun lebih
  baik (q 0,04–0,09).

Divergence:
- Bull divergence di timeframe satu tingkat di atas dalam 30 candle: 4 jam dengan bull div harian +7,9 vs −1,3 (+9,2, q 0,00);
  1 jam dengan bull div 4 jam +5,3 vs +0,5 (+4,9, q 0,02). Di timeframe sinyal sendiri: harian +6,6 vs +1,6 (q 0,16, belum
  signifikan).
- Bear divergence dalam 30 candle memperburuk di semua timeframe (harian q 0,03; 4 jam q 0,00–0,01; 1 jam q 0,00–0,07).

## Ciri terkuat lainnya (stabil, q ≤ 0,10; 414 dari 1.145)

Sebagian besar satu tema, "jatuh dalam lalu rally":
- Alpha Stochastic WT1 di bawah Oversold (−60): harian +15,4 vs −2,2; 4 jam +12,2 vs −4,1.
- Harga jauh di bawah SMA 50 (Alpha SMA Band, dalam ATR): harian kuintil terdalam +15,3 vs −2,7.
- Volatilitas tinggi (NATR, ATR Score kuintil teratas): harian +10,3 vs −4,2.
- Alpha Block Money spike di candle sinyal: harian +15,2 vs 0,0.
- Harga di bawah Buy VWAP top broker (FL42): harian +9,4 vs −3,2.
- SMI 4 jam oversold (SMI MTF) untuk sinyal harian: +12,7 vs −0,2.

## Uji kejujuran: apakah pemicu B/O/A menambah nilai?

Works semua candle (beli di open candle berikutnya, aturan works yang sama) dibanding sinyal B/O/A, dalam kondisi yang sama:

| | Harian: semua candle | Harian: B/O/A | 4 jam: semua candle | 4 jam: B/O/A |
|---|---|---|---|---|
| Semua | 45,3% | 41,8% | 44,4% | 41,8% |
| Stochastic oversold | 52,2% | 50,4% | 49,8% | 44,5% |
| Struktur turun | 46,3% | 45,0% | 46,1% | 45,0% |
| Struktur naik | 45,0% | 39,8% | 43,8% | 41,2% |

Kesimpulan: ciri di atas menandai **kondisi pasar** saat membeli lebih sering works (jatuh dalam, oversold, volatil, struktur
turun), tetapi pemicu B/O/A sendiri tidak lebih baik dari membeli di candle mana pun dalam kondisi itu. Pembanding versi 1
(kuartal dan tren harian yang sama) tidak mencocokkan kondisi oversold, jadi poin di atasnya sebagian besar dari kondisi itu.
Label works juga longgar: 45% candle harian acak sudah works.
