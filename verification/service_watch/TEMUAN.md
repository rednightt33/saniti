# TEMUAN pemeriksaan EDGE tiap jam

Pemeriksaan terakhir: 2026-12-30T23:39:18+07:00

Dibaca dan diperbarui oleh scheduled task "Pemeriksaan EDGE tiap jam" (perintah user 2026-12-30). Baris "Pemeriksaan terakhir" dipakai `watch.py` sebagai
awal pemeriksaan berikutnya. Pertanyaan pengguna Screener tidak pernah ditulis di sini: hanya jenis masalahnya dan contoh buatan sendiri.

## 1. Temuan

Status: BARU, DISELIDIKI, MENUNGGU IZIN (branch perbaikannya disebut), SELESAI, WAJAR.

| Id | Waktu (WIB) | Layanan | Angka | Penyebab dan bukti | Status |
|---|---|---|---|---|---|
| T1 | 30/12 17:24 dan 22:54 | screener-table (live) | 3.883 dan 4.000 MB; batasnya 4.000 MB | Terjadi saat tabel harian dibuat ulang (log `table` 17:24:16 dan 22:54:01) dan sesudah pemasangan ulang 22:52. Tidak ada mesin mati, memorinya kembali ke 126 MB. Belum terbukti: berapa yang cache berkas (bisa dilepas) dan berapa yang benar-benar dipakai. Dekat dengan ERRORS M1662. | DISELIDIKI |
| T2 | 30/12 17:19 | screener-table (live) | satu TABLE_FAILED | Penerbit sedang menulis berkas baru, jadi daftar dan berkasnya dari dua penerbitan berbeda (`radar granted ... of another publication`). Tabel lama tetap dipakai; percobaan berikutnya berhasil 17:24. | WAJAR bila berhasil dalam 10 menit |
| T3 | 28/12 | harga intraday PKPK | penutupan 70, harian 700 | TradingView membagi hari itu dua kali sesudah stock split 1:10. Sudah tercatat di EXEC, ada pengingat sesi lain 31/12 18:05. | SUDAH DIKETAHUI |
| T4 | 30/12 17:09 | indikator F04 PKPK | 857 dari 858 selesai | `RepairRequired` sesudah riwayat PKPK ditarik ulang. Barisnya sudah lengkap lagi (30/12 = 695, sama dengan harga harian). | SELESAI |
| T5 | 30/12 23:39 | sesi pemeriksaan | 0 alat EDGE MCP (beta) | Konektornya terpasang dan tersambung di akun, tetapi `enabledInChat: false`: alatnya tidak dimuat di sesi terjadwal. Sebabnya tidak disebut oleh alat. Akibatnya C2 dan pengulangan hasil C1 tidak bisa dikerjakan. | MENUNGGU USER (pengaturan konektor pada scheduled task) |

## 2. Yang memang selalu begitu (jangan dilaporkan sebagai masalah)

- Saham EDGE gagal setiap hari: `Monitoring_Price_ALL` PARTIAL, lalu RECOVERY NEEDS_REVIEW "1 saham gagal ditarik". Log idx-redis-worker menyebut EDGE juga.
- Obligasi ID20Y sering tidak punya candle: `Monitoring_Fixed_Income` ID PARTIAL.
- WSKT, BUAT, ANDA tidak punya angka indikator di Screener: riwayatnya terlalu pendek atau terputus (UD670). Di database WSKT punya RSI; bedanya disengaja.
- "Left out ... no trade on ...": saham yang tidak diperdagangkan hari itu tidak masuk hasil Screener, walau angkanya memenuhi.
- pattern-worker menjawab 503 selama beberapa detik saat baru bangun.
- Sengaja dihentikan user 30/12 23:36 WIB, bukan gangguan: market-ai-orc, market-web-governor, market-sql-governor, market-audit-store, Postgres-E8GM, DB2, market-brief-staging-poc (sekitar 471 MB). Kalau salah satunya menyala lagi, sebut: push ke `main` yang menyentuh foldernya menyalakannya sendiri.
- Baris F04 pada hari terakhir lebih sedikit (869, hari sebelumnya 885 sampai 895): 13 obligasi AS baru masuk paginya (06:00), sisanya kode yang tidak punya baris hari itu (30/12: BBMD, MAPB, NATO, SMMA, TCID, beberapa ETF).
- terminal-publisher juga berjalan di luar jamnya: dipicu harga baru (sekitar 17:04) dan intraday baru (sekitar 17:42).

## 3. Memori: proses yang sudah dinilai (sekali saja)

| Proses | Kebiasaan | Penilaian |
|---|---|---|
| Postgres saat harga dan intraday masuk (17:00 sampai 18:00) | naik ke 2.000 MB (batasnya), turun ke 340 MB | wajar: cache, dibersihkan postgres-memory-cron |
| postgres-memory-cron | membersihkan cache tiap 30 menit | wajar |
| asset-indicator-worker | naik turun 315 sampai 510 MB dalam hitungan menit, selalu kembali ke sekitar 320; ditagih 388 MB (sekitar $3,9/bulan) | wajar, tidak tertahan. Pekerjaannya melihat candle hidup tiap 5 detik dan berkas tiap 300 detik (`src/config.ts`), heap Node dibatasi 256 MB (Dockerfile). Dugaan: naik turunnya sampah memori Node di antara pembersihan. Hemat belum diukur, jadi belum diusulkan |

Belum dinilai: pembuatan tabel screener-table-beta (3.193 MB), pattern-worker saat memindai (2.189 MB), ai-gateway, idx-redis-worker, asset-redis-worker.

## 4. Screener: yang sudah diuji sendiri (C2)

Pilih jenis yang belum ada atau yang paling lama tidak diuji.

| Waktu (WIB) | Jenis | Yang diuji | Hasil |
|---|---|---|---|
| 30/12 23:25 | momentum dan tren | RSI 14 di bawah 30 dan harga di bawah SMA 50 | benar: 153, database 154 dengan WSKT (sengaja dilewati) |
| 30/12 23:25 | breakout dan volume | menembus tertinggi 20 hari, volume di atas 2x | benar: 9 dari 9; nyaris masuk (penutupan sama dengan tertingginya, volume 1,73x) memang tidak |
| 30/12 23:25 | asing | net buy asing 5 hari di atas Rp 20 miliar | benar: 11 dari 11, angkanya sama; BUVA (17,51) memang tidak |

Pemeriksaan 30/12 23:39: tidak ada uji, alat konektor tidak ada (T5).

Belum diuji: broker, sektor, pola grafik, Radar, screen siap pakai, tanggal lampau, timeframe 1h dan 4h, volatilitas, untung-rugi broker, musiman, candlestick.

## 5. Kesalahan Screener per jenis (untuk laporan pagi)

Belum ada.
