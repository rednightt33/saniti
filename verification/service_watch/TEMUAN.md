# TEMUAN pemeriksaan EDGE tiap jam

Pemeriksaan terakhir: 2026-12-30T23:50:48+07:00

Dibaca dan diperbarui oleh scheduled task "Pemeriksaan EDGE tiap jam" (perintah user 2026-12-30). Baris "Pemeriksaan terakhir" dipakai `watch.py` sebagai
awal pemeriksaan berikutnya. Pertanyaan pengguna Screener tidak pernah ditulis di sini: hanya jenis masalahnya dan contoh buatan sendiri.

Jadwal sejak 31/12/2026 (user: "Setiap 3 jam saja deh."): 01:50, 04:50, 07:50, 10:50, 13:50, 16:50, 19:50, 22:50 WIB. Kata "setiap jam" dan "jam ini" di teks tugas dan di sini berarti
"setiap pemeriksaan" dan "sejak pemeriksaan terakhir": tiga pertanyaan uji C2 per pemeriksaan, dan semua yang terjadi dalam tiga jam itu dibaca.

## 1. Temuan

Status: BARU, DISELIDIKI, MENUNGGU IZIN (branch perbaikannya disebut), SELESAI, WAJAR.

| Id | Waktu (WIB) | Layanan | Angka | Penyebab dan bukti | Status |
|---|---|---|---|---|---|
| T1 | 30/12 17:24 dan 22:54 | screener-table (live) | 3.883 dan 4.000 MB; batasnya 4.000 MB | Terjadi saat tabel harian dibuat ulang (log `table` 17:24:16 dan 22:54:01) dan sesudah pemasangan ulang 22:52. Tidak ada mesin mati, memorinya kembali ke 126 MB. Belum terbukti: berapa yang cache berkas (bisa dilepas) dan berapa yang benar-benar dipakai. Dekat dengan ERRORS M1662. | DISELIDIKI |
| T2 | 30/12 17:19 | screener-table (live) | satu TABLE_FAILED | Penerbit sedang menulis berkas baru, jadi daftar dan berkasnya dari dua penerbitan berbeda (`radar granted ... of another publication`). Tabel lama tetap dipakai; percobaan berikutnya berhasil 17:24. | WAJAR bila berhasil dalam 10 menit |
| T3 | 28/12 | harga intraday PKPK | penutupan 70, harian 700 | TradingView membagi hari itu dua kali sesudah stock split 1:10. Sudah tercatat di EXEC, ada pengingat sesi lain 31/12 18:05. | SUDAH DIKETAHUI |
| T4 | 30/12 17:09 | indikator F04 PKPK | 857 dari 858 selesai | `RepairRequired` sesudah riwayat PKPK ditarik ulang. Barisnya sudah lengkap lagi (30/12 = 695, sama dengan harga harian). | SELESAI |
| T5 | 30/12 23:39 | sesi pemeriksaan | 0 alat EDGE MCP (beta) | Konektornya terpasang dan tersambung di akun, tetapi `enabledInChat: false`: alatnya tidak dimuat di sesi terjadwal. Sebabnya tidak disebut oleh alat. Akibatnya C2 dan pengulangan hasil C1 tidak bisa dikerjakan. | Konektornya tersimpan di scheduled task sejak 30/12 23:59 (daftarnya terbaca dari pengaturan): pastikan alatnya ada pada pemeriksaan berikutnya, lalu SELESAI |
| T6 | 30/12 23:41 | asset-indicator-worker | 417 ke 723 MB (23:47), masih 573 MB pukul 23:51; biasanya 315 sampai 510 | Mulai 4 menit sesudah pemasangan ulang 23:37. Pola yang sama sesudah pemasangan 20:04: 500 sampai 714 MB pukul 20:06 sampai 20:22, lalu kembali ke 303 pukul 20:38; saat itu RAILWAY_CHANGELOG mencatat 117 strategi AI trader dihitung ulang, selesai 20:23. Dugaan: hitung ulang yang sama; log layanan tidak menyebutnya. | DISELIDIKI: pastikan sudah kembali ke sekitar 320 MB pada pemeriksaan berikutnya |
| T7 | 30/12 23:50 | watch.py (skrip pemeriksaan) | 2 jadwal 06:00 WIB (idx-price-recovery-cron, fixed-income-price-us-cron) tertulis "TIDAK JALAN" pukul 23:00 | Salah alarm: `ticks()` membaca jam WIB dari TEMUAN.md sebagai jam UTC. Keduanya berjalan 30/12 06:02 dan 06:03. Diperbaiki (awalnya diubah ke UTC dulu), diuji dengan awal WIB dan UTC. | SELESAI |

## 2. Yang memang selalu begitu (jangan dilaporkan sebagai masalah)

- Saham EDGE gagal setiap hari: `Monitoring_Price_ALL` PARTIAL, lalu RECOVERY NEEDS_REVIEW "1 saham gagal ditarik". Log idx-redis-worker menyebut EDGE juga.
- Obligasi ID20Y sering tidak punya candle: `Monitoring_Fixed_Income` ID PARTIAL.
- WSKT, BUAT, ANDA tidak punya angka indikator di Screener: riwayatnya terlalu pendek atau terputus (UD670). Di database WSKT punya RSI; bedanya disengaja.
- "Left out ... no trade on ...": saham yang tidak diperdagangkan hari itu tidak masuk hasil Screener, walau angkanya memenuhi.
- pattern-worker menjawab 503 selama beberapa detik saat baru bangun.
- Sengaja dihentikan user 30/12 23:36 WIB, bukan gangguan: market-ai-orc, market-web-governor, market-sql-governor, market-audit-store, Postgres-E8GM, DB2, market-brief-staging-poc (sekitar 471 MB). Kalau salah satunya menyala lagi, sebut: push ke `main` yang menyentuh foldernya menyalakannya sendiri.
- Baris F04 pada hari terakhir lebih sedikit (869, hari sebelumnya 885 sampai 895): 13 obligasi AS baru masuk paginya (06:00), sisanya kode yang tidak punya baris hari itu (30/12: BBMD, MAPB, NATO, SMMA, TCID, beberapa ETF).
- terminal-publisher juga berjalan di luar jamnya: dipicu harga baru (sekitar 17:04) dan intraday baru (sekitar 17:42).
- `watch.py` mengambil 30 jalan terakhir tiap cron. Dengan `--since` lebih dari sekitar 14 jam, postgres-memory-cron tertulis "TIDAK JALAN" untuk jam yang lebih lama: batas daftar, bukan gangguan.
- asset-publisher pagi (07:35) lama, 30/12 49,5 menit: 486 koin diterbitkan ulang sesudah harga harian masuk. Selesai baik.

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

Pemeriksaan 30/12 23:39: tidak ada uji, alat konektor tidak ada (T5). Pemeriksaan 23:50: sama.

Belum diuji: broker, sektor, pola grafik, Radar, screen siap pakai, tanggal lampau, timeframe 1h dan 4h, volatilitas, untung-rugi broker, musiman, candlestick.

## 5. Kesalahan Screener per jenis (untuk laporan pagi)

Belum ada.

## 6. Perubahan yang dipantau (perintah user 2026-12-30: "setiap perubahan yang kamu lakukan ini dimasukkan ke dalam schedule. Takutnya kamu ada unintended impact yang kita overload")

Setiap jam, bandingkan bagian D keluaran `watch.py` dengan tabel ini. Tanda bahaya yang muncul dilaporkan sebagai PERLU DILIHAT, dengan usul mengembalikannya; mengembalikan
tetap menunggu izin user. Perubahan baru yang dipasang (oleh sesi mana pun atas pemeriksaan ini) mendapat barisnya sendiri di sini pada hari yang sama.

| Id | Sejak (WIB) | Perubahan | Yang diharapkan | Tanda bahaya | Cara kembali | Dipantau sampai |
|---|---|---|---|---|---|---|
| P1 | 30/12 23:36 | 7 layanan dihentikan: market-ai-orc, market-web-governor, market-sql-governor, market-audit-store, Postgres-E8GM, DB2, market-brief-staging-poc | Tetap berhenti; memori total turun sekitar 471 MB | Salah satunya menyala lagi; edge-bff atau mesin Screener mencatat error baru yang menyebut layanan itu; AI Screener tidak bisa menjawab (kunci OpenRouter-nya disimpan di market-ai-orc) | RAILWAY_CHANGELOG 2026-12-30 "Seven idle services stopped" (branch `claude/zen-albattani-v2h88f`) | 06/01/2027, lalu ringkas |
| P2 | 30/12 23:53 | postgres-memory-cron `cf905360`: cache Postgres dibuang di sela pekerjaan (hanya ditahan 10 menit sebelum jadwal, dulu 45 menit di kedua sisi) | Lebih sering "dibuang" sekitar 06:15, 16:45, 17:15, 18:45; rata-rata memori Postgres turun dari 850 MB | Pekerjaan sore atau pagi LEBIH LAMA; prosesor Postgres jauh di atas 7 hari terakhir; error "statement timeout"; `action failed` | Unggah lagi versi `main` dengan `apps/postgres-memory-cron/deploy.sh` (sebelumnya `09c483bb`) | 02/01/2027 malam: bandingkan 3 hari sebelum dan sesudah, laporkan hemat yang sebenarnya |
| P3 | 30/12 23:53 | Database kripto ikut dibersihkan pembersih yang sama (`EVICT_URL_POSTGRES_ASSETS`) | Baris "Postgres-Assets" muncul di Pembersih cache; rata-ratanya turun dari 432 MB (30/12) | `action failed`; asset-publisher atau asset-price-cron LEBIH LAMA; harga kripto di Redis terlambat | Hapus variabel itu, lalu unggah lagi | sama dengan P2 |
| P4 | 31/12 00:03 | Jendela baca `edge_bff.ai_screener_questions` (migrasi 20261230_150): pertanyaan Screener tanpa identitas, 7 hari terakhir | Bagian C1 terisi; tabel aslinya tetap menolak | Skrip menulis "BELUM BISA DIBACA"; ada identitas yang ikut; AI Screener gagal menyimpan riwayatnya (`ai_screener_history_not_written` di log edge-bff) | `DROP VIEW edge_bff.ai_screener_questions;` | 06/01/2027, lalu ringkas |

Angka sebelum P2 dan P3 (menit): idx-price-cron 1,8 sampai 2,1; indikator F04 harian 6,1 sampai 7,2 (22/12: 14,5); idx-intraday-cron 11,7 sampai 14,2; terminal-publisher sesudah harga 5,9 dan 25,2, sesudah
intraday 19,1 dan 19,9, pukul 19:00 3,4 dan 16,6, pukul 06:03 12,9; asset-price-cron 8,9 sampai 10,2; asset-publisher pagi 49,5, biasanya 0,3 sampai 11,6. Prosesor Postgres tertinggi pukul 17:00 sampai 18:00: 0,30 inti.
"terminal-publisher 30/12 19:00: 16,6 menit" terjadi SEBELUM P2: bukan dampaknya.
