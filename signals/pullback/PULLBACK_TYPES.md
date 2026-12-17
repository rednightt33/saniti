# Jenis sinyal pullback (draf 1, 2026-12-17, dikoreksi lewat galeri bentuk)

Kode: `verification/research/pullback/detect.py` (satu tempat definisi, `TYPES`). Aturan main yang dikunci: `LOCK.json`.
Galeri: `verification/research/pullback/gallery.py` (HTML-nya berisi chart harga nyata, tidak masuk Git).

## Dasar (setiap jenis)

Polanya mengikuti standar buy on pullback yang umum: tren di layar pertama, gerakan melawan tren di layar kedua, lalu
masuk dengan buy stop di atas high sebelumnya. Ini "Triple Screen" Elder. Bentuk serupa ada di "Holy Grail" Raschke dan
pullback RSI(2) Connors dengan filter SMA 200.

- **Tren (layar pertama):** candle harian terakhir yang sudah diketahui close di atas SMA 50, dan SMA 50 itu di atas
  nilainya 20 hari sebelumnya. Di harian: candle sinyal itu sendiri. Di 4 jam dan 1 jam: candle harian sesi sebelumnya.
- **Pullback (layar kedua):** kaki pullback = candle dari Candle A sampai candle tembus, dengan Candle 1 (low terendah 30
  candle) di dalamnya.
- **Pemicu:** Alpha Price Action BUY tembus Candle A (wick, lookback 30, setelan bawaan).
- **Satu gerakan, satu sinyal:** satu sinyal per saham, timeframe dan Candle 1 (tembus pertama).

## Jenis (kondisi Alpha di kaki pullback)

| Kode | Kondisi | Catatan draf |
|---|---|---|
| BASE | tanpa kondisi Alpha | pembanding antar-jenis |
| STOCH | Alpha Stochastic: WT1 turun di bawah level tengah (0) | Draf pertama memakai Oversold −60 dan tidak memberi satu pun sinyal harian: di tren naik harian, WT1 terendah di kaki pullback bermedian +14,5 (persentil 5% = −23,5). Di 1 jam, 28% kaki turun di bawah −30. |
| EXTRACT | Alpha Extract: label BULL (BDO naik dari bawah pita) | |
| VOLATILE | Alpha Volatile: jarak ke EMA26 di bawah pita Z | |
| SMABAND | Alpha SMA Band: low Candle 1 menyentuh pita SMA 50 dan semua close kaki bertahan di atas pita bawah | Versi "low menyentuh pita" saja kena 92% sinyal harian (hampir sama dengan BASE), jadi ditambah syarat bertahan. |
| DIVERGENCE | Alpha Divergence: bullish divergence terkonfirmasi | Dicatat di candle konfirmasinya, bukan di candle swing. |
| SMI_MTF | Alpha SMI Multitimeframe: SMI timeframe sendiri turun ke Oversold (−40) dan SMI harian di atas 0 saat tembus | Di harian hanya SMI harian (tidak ada timeframe lebih tinggi). |
| PSV2_HL | Alpha Price Structure V2: swing low lebih tinggi terkonfirmasi | |

Satu sinyal bisa punya beberapa jenis sekaligus.

## Jumlah sinyal di data latihan (sebelum Juli 2025; hasil belum dihitung)

| Jenis | Harian | 4 jam | 1 jam |
|---|---|---|---|
| BASE (semua) | 749 (92 saham) | 1.326 (95) | 2.704 (97) |
| STOCH | 187 | 289 | 1.636 |
| EXTRACT | 84 | 220 | 711 |
| VOLATILE | 100 | 302 | 608 |
| SMABAND | 178 | 272 | 585 |
| DIVERGENCE | 28 | 29 | 171 |
| SMI_MTF | 592 | 147 | 1.248 |
| PSV2_HL | 70 | 132 | 246 |

Per saham sampelnya kecil (di harian tidak ada saham dengan ≥ 20 sinyal), jadi fase 1 mengukur gabungan 100 saham (baseline),
sesuai arah user.
