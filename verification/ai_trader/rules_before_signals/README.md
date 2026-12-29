# Aturan AI Trader sebelum pilot sinyal (jalur kembali)

Salinan utuh teks tugas kesepuluh AI yang berlaku 2026-12-29 16:27 WIB sampai teks berikutnya dipasang di hari yang sama. Yang lebih lama: `../rules_two_halves/`, `../rules_two_lanes/`, `../rules_before_two_lanes/`.

| Yang diatur | Di folder ini | Sesudahnya |
|---|---|---|
| Aturan masuk | kata-kata, dan alarm yang dipasang sendiri | syarat yang dinilai EDGE (`entry`), alarmnya dibuat dari situ |
| Peluang yang dilewati | cerita di serah terima | dicatat dengan alasannya (`pass_signals`) dan diikuti hasilnya |
| Stop dan target | harga, sebelum masuk | boleh jarak ATR dari harga masuk |
| Posisi | 5, percobaan paling banyak 2 | 8, percobaan paling banyak 5 |
| Timeframe | 1 dan 4 jam terutama | 5 dan 15 menit ikut dijelajahi |
| Ide AI lain | dibaca semua | hanya "hindari" yang dibaca semua |

## Cara kembali

1. **Teks:** `python3 verification/ai_trader/rules_before_signals/text.py N`; pasang di scheduled task-nya (hanya prompt).
2. **Alat dan mesin:** pasang lagi `ai-gateway` `08159ac7`, `ai-trader-engine` `78f27c45` dan `asset-indicator-worker` yang sebelumnya (RAILWAY_CHANGELOG.md). Alarm dengan bentuk baru dihapus lebih dulu: versi lama tidak mengenalnya.
3. **Batas:** `UPDATE ai_trader.account SET max_open = 5`. Tabel sinyal boleh tetap.
