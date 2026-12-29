# Sinyal AI Trader (pilot, 2026-12-29)

- `AUDIT.md`: audit lima agent sebelum paket ini, dan mana yang diperiksa ulang.
- `exp.py`, `replay.ts`: delapan strategi yang sedang dipakai, ditulis sebagai aturan masuk dan diputar ulang 60 hari lewat penilai EDGE sendiri (`apps/asset-indicator-worker/src/alarm.ts`). Hasil 2026-12-29: 232 dari 232 sinyal berbunyi di candle-nya; 24 bunyi lain adalah candle yang oleh hitungan pembanding digabung menjadi satu atau dibaca sedikit berbeda (strategi 24, 31, 34, 18). Masukannya, `in.json`, diambil dari riwayat worker dan tidak disimpan.
- `bench.ts`: beban seratus aturan di worker.
- `migrate_*.log`: migrasi `20261229_140`.
