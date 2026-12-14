# 1. Pola teknikal INDY

**User 2026-12-13:** "untuk indy technical indikatornya kita save dulu untuk kita ekspor nanti. Dan kita akan tes pada
saham-saham lain nanti."

- **Temuan:** di INDY (2021-2026, walk-forward, biaya tidak dihitung di riset awal), model XGBoost dengan fitur teknikal saja
  mengalahkan kebetulan: 17 trade, menang 71%, rata-rata +6,7% (uji geser p < 0,001). Hari sinyalnya: ADX sekitar 12
  (harga sepi), harga dekat EMA50, IHSG di atas EMA50, RSI 46-54. Aturan EMA50 + ADX > 40 + DI naik justru rugi (6 trade,
  rata-rata -15%).
- **Uji di saham lain (13 saham, 2022-2026):** tidak bertahan, +0,29% per trade setelah biaya 0,4% vs +0,94% bila masuk
  setiap hari.
- **Status:** disimpan; bentuk ekspor (indikator, preset Screener, kondisi Backtest) belum diputuskan.
- **Bukti:** `research.py`, `indy_technical.py`, `results_2026-12-13.txt`, `results_signals_2026-12-13.txt` (T1).
