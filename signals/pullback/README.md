# Strategi pullback (riset, dimulai 2026-12-17)

**Keputusan user 2026-12-17:** "Ini entirely different ya, dengan strategi-strategi sebelumnya. Jadi melalui chat ini kita
akan build library of signal yang 3 di atas, tadi sudah kita lock." "Timeframe daily perlu dipakai. Jadi nanti arahnya
kita akan buat another page di Edge yang isinya adalah signal-signal yang ke-trigger berdasarkan karakteristik saham
tersebut ... Tapi untuk fase pertama kita akan mencari sebuah baseline case yang mana kalau kita apply di baseline case,
kepada most of the stocks, maka it's work. Untuk seluruh saham pilihan, kita bisa go with IDX 100 ... Silakan kamu tarik
dulu harga-harganya, kemudian indikator-indikator yang relevan, termasuk juga indikator alpha divergence dan alpha price
structure V2 untuk setiap timeframenya."
Sebelumnya (2026-12-17): metode "AI + mata manusia" (handoff EXEC-CHART-PATTERNS) dipakai; strategi buy on pullback di
timeframe lebih kecil (contoh 1 jam), pemicu selalu Alpha Price Action BUY (tembus Candle A), indikator: Alpha Extract,
Alpha Stochastic, Alpha Volatile, Alpha SMA Band.

## Library sinyal (posisi 2026-12-17)

| No | Sinyal | Status | Dokumen |
|---|---|---|---|
| 1 | Teknikal INDY | dikunci, disimpan | `../notes/01_indy_technical.md` |
| 2 | BSPA (Broker Strength × Price Action), K0/K1/K2 | dikunci | `../bspa/RULE.md` |
| 3 | K3 (BSPA buy on pullback) | dikunci | `../bspa/RULE.md` |
| 4 | Pullback teknikal (dokumen ini) | riset fase 1: baseline yang bekerja di sebagian besar saham | ini |

## Fase 1: data

- Saham: **KOMPAS100** (`Stock_List` INDEX:555, 100 anggota per 2026-12-16). Tidak ada indeks bernama IDX100 di
  database; KOMPAS100 satu-satunya indeks 100 saham (bisa diganti). Catatan: daftar anggota saat ini, bukan riwayat
  (bias saham yang bertahan).
- Harga: harian sejak 2018 (`Price_Stock_Indonesia_IDX`), 4 jam sejak 2020 dan 1 jam sejak 2023
  (`price_stock_idx_intraday`); hanya dibaca, tidak masuk Git (`verification/research/pullback/export_prices.py`).
- Indikator dihitung dengan kode Terminal sendiri (`verification/research/pullback/compute_indicators.ts`, setelan
  bawaan): Alpha Price Action BUY dan SELL (Candle 1/A/B, lookback 30, tembus wick), Alpha Extract, Alpha Stochastic,
  Alpha Volatile, Alpha SMA Band, Alpha Divergence, Alpha Price Structure V2, Alpha Bullish Price Structure, Alpha ATR
  Score; per timeframe 1D, 4h, 1h.
- Catatan: "Candle A" di sini adalah definisi Alpha Price Action BUY (bukan "close > high kemarin" yang dipakai BSPA).
