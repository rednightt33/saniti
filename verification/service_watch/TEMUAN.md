# TEMUAN pemeriksaan EDGE tiap jam

Pemeriksaan terakhir: 2026-12-31T04:50:46+07:00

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
| T5 | 30/12 23:39 | sesi pemeriksaan | 0 alat EDGE MCP (beta) | Konektornya terpasang dan tersambung di akun, tetapi `enabledInChat: false`: alatnya tidak dimuat di sesi terjadwal. Sebabnya tidak disebut oleh alat. Akibatnya C2 dan pengulangan hasil C1 tidak bisa dikerjakan. | SELESAI: alatnya ada dan dipakai pada pemeriksaan 31/12 01:50 |
| T6 | 30/12 23:41 | asset-indicator-worker | 417 ke 723 MB (23:47), masih 573 MB pukul 23:51; biasanya 315 sampai 510 | Mulai 4 menit sesudah pemasangan ulang 23:37. Pola yang sama sesudah pemasangan 20:04: 500 sampai 714 MB pukul 20:06 sampai 20:22, lalu kembali ke 303 pukul 20:38; saat itu RAILWAY_CHANGELOG mencatat 117 strategi AI trader dihitung ulang, selesai 20:23. Dugaan: hitung ulang yang sama; log layanan tidak menyebutnya. | WAJAR: kembali ke 319 MB pukul 01:43. Naik sementara lagi sesudah pemasangan 00:31 (puncak 702 pukul 00:32). Penyebab pastinya tetap dugaan |
| T7 | 30/12 23:50 | watch.py (skrip pemeriksaan) | 2 jadwal 06:00 WIB (idx-price-recovery-cron, fixed-income-price-us-cron) tertulis "TIDAK JALAN" pukul 23:00 | Salah alarm: `ticks()` membaca jam WIB dari TEMUAN.md sebagai jam UTC. Keduanya berjalan 30/12 06:02 dan 06:03. Diperbaiki (awalnya diubah ke UTC dulu), diuji dengan awal WIB dan UTC. | SELESAI |
| T8 | 31/12 00:39 | AI Screener (beta) | 10 saham urut abjad dari 38 yang angkanya sama (102,4) | Contoh buatan: tabel satu sektor dibuka, lalu diminta "tambahkan yang paling banyak dibeli asing". Kolom pembeliannya ditambahkan, tetapi urutannya tetap memakai momentum sektor, yang sama untuk semua saham sektor itu (terbaca di `rank` pada bacaan AI). Yang tampil penjualan bersih asing (HEAL -1,70, DKHH -1,72, DGNS -0,18 miliar, 5 hari sampai 23/12); yang benar KLBF 15,67, MIKA 3,00, SIDO 2,15. ERRORS M1817 (dipasang di beta sesudah itu) hanya membuat urutan yang seri itu diberitahukan; permintaan urutan baru yang terlewat belum tercatat di sana. Belum diuji ulang ke AI (berbayar). | BARU: usul ke sesi AI Screener yang sedang bekerja |
| T9 | 31/12 00:04 | AI Screener (beta) | 1 saham (UNIC), naik 3 dari 5 hari | Kata "konsisten" pada "naik tajam 5 hari secara konsisten" tidak menjadi syarat dan tidak diberitahukan: yang dibaca hanya "lebih tinggi dari 5 hari lalu". Angka UNIC 0,837, 0,835, 0,814, 0,898, 1,035, 1,102: turun dua hari dulu. Penyebab di sisi model belum dibuktikan. | BARU |
| T10 | 31/12 00:34 sampai 00:43 | AI Screener (beta) | 5 pertanyaan | Sudah dicatat sesi lain dari pengguna: ERRORS M1813, M1814, M1815 (dua pertanyaan), M1816. Perbaikan M1813 sampai M1815 ada di beta (`2f1459dd`, memuat `e230c83`; screener-table-beta diunggah 01:15), diuji pembuatnya saja. M1816 (nama 3 broker per saham) belum dibuat: menunggu user, UD1089. | SUDAH DIKETAHUI |
| T11 | 31/12 03:22 | AI Screener (beta) | 35 saham, seharusnya 6 | Contoh buatan: sesudah "yang asing beli 3 hari berturut-turut" dan "hanya yang sektornya menguat", orang meminta "institusi jual 20 hari tapi beli 5 hari". Syarat sektor ikut, syarat asing hilang; catatannya hanya menyebut peringkat yang dilepas. Terbukti dari `read_as` pertanyaan sebelum dan sesudahnya. Dengan syarat asing: SDRA, TLKM, ARTO, PRDA, NAIK, TSPC. Jenis yang sama dengan baris pertama AI_SCREENER.md bagian 7. Sebab di sisi model belum dibuktikan. | BARU: usul ke sesi AI Screener |
| T12 | 31/12 03:23 | AI Screener (beta) dan konektor | tidak terjawab; seharusnya 5 saham | Contoh buatan: "beli 5 harinya lebih besar dari jual 20 harinya". Log `ask` 03:23:28: 4 percobaan, 51 detik; satu jawaban terpotong, satu ditolak di `same` (pertanyaan lanjutan salah ditulis; penolakan yang mana tidak tercatat), lalu menyerah. Bentuk yang benar pun belum ada: `minus` hanya mengurangi, dan `per` menganggap kosong setiap pembagi yang tidak di atas 0 (`screen.ts:441`), jadi hasilnya 0. Konektor lalu memberi alasan yang salah: "507 stocks have no figure here, most of them for too short a history" (`screener_connector.py:266`); tanpa pembagian itu hanya 11. Benar menurut database (miliar, 5 hari / 20 hari): BRIS 16,03 / -14,86; ARTO 5,50 / -0,21; BNBR 0,74 / -0,29; KETR 0,29 / -0,10; PRDA 0,29 / -0,19. | BARU: usul ke sesi AI Screener |
| T13 | 31/12 03:17 | AI Screener (beta) | MIKA 14,6 miliar; pasar reguler saja 4,7 | "Dibeli institusi" dihitung di semua pasar, padahal aturannya sendiri pasar reguler (`chat.ts:208`), dan catatannya kosong. Angkanya benar untuk semua pasar; tiga teratas (ASII, BBCA, SINI) sama. | BARU, kecil |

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
| terminal-api-live | batas bawah 230 MB sampai 27/12, lalu 319, 346, 352 MB | wajar: naik sekali 27/12 malam, lalu mendatar (346 pada 29/12, 354 pada 30/12). Lognya `manifests_ahead` menyimpan daftar 978 saham dan 486 koin. Yang terbukti hanya waktunya bersamaan. Batas layanannya 7.000 MB. Kalau lewat 450 MB, selidiki |
| orc-test-runner | menyala sebentar berkali-kali (24x malam 31/12), sampai 154 MB, puncak 542 | wajar: pekerjaan sekali jalan sesi lain (migrasi, pemeriksaan), berhenti sendiri |

Belum dinilai: pembuatan tabel screener-table-beta (3.193 MB), pattern-worker saat memindai (2.189 MB), ai-gateway, idx-redis-worker, asset-redis-worker.

## 4. Screener: yang sudah diuji sendiri (C2)

Pilih jenis yang belum ada atau yang paling lama tidak diuji.

| Waktu (WIB) | Jenis | Yang diuji | Hasil |
|---|---|---|---|
| 30/12 23:25 | momentum dan tren | RSI 14 di bawah 30 dan harga di bawah SMA 50 | benar: 153, database 154 dengan WSKT (sengaja dilewati) |
| 30/12 23:25 | breakout dan volume | menembus tertinggi 20 hari, volume di atas 2x | benar: 9 dari 9; nyaris masuk (penutupan sama dengan tertingginya, volume 1,73x) memang tidak |
| 30/12 23:25 | asing | net buy asing 5 hari di atas Rp 20 miliar | benar: 11 dari 11, angkanya sama; BUVA (17,51) memang tidak |
| 31/12 01:50 | broker | broker YP beli bersih 5 hari di atas Rp 5 miliar | benar: 9 dari 9, angkanya sama; nyaris masuk VKTR (4,305) memang tidak |
| 31/12 01:50 | candlestick dan volume | Bullish Engulfing hari ini, volume di atas 1,5x | benar: 11 dari 11. DILD dan ZYRX memenuhi versi TA-Lib di database tetapi dilewati: rentang candle sebelumnya 2 tick, aturan EDGE minimal 3 |
| 31/12 01:50 | tanggal lampau | RSI 14 di bawah 30 pada 30/11, nilai transaksi minimal Rp 10 miliar | benar: 2 dari 2 (MTEL 23,56; CTRA 29,17); nyaris masuk MMIX (Rp 8,75 miliar) memang tidak |
| 31/12 04:50 | sektor | sektor di posisi Leading, dan kenaikan sektor dibanding IHSG sebulan | benar: 189 saham dari 3 sektor (Healthcare, Financials, Infrastructures); kekuatan dan momentumnya sama dengan hitungan dari indeks IDX. Nyaris masuk IDXPROPERT (kekuatan 99,92) memang tidak. "1 month" dihitung sejak 30/11 |
| 31/12 04:50 | Radar | ada di minimal 2 daftar, Standard | benar: 17. Database 19 bila varian S6D dihitung terpisah; BELL dan BUVA hanya S6 dan S6D_RANK (bukan varian bawaan) |
| 31/12 04:50 | timeframe 1h | RSI 14 di 1h di bawah 30 | benar: 57. Database 53 pada bar 16:00, dan DCII serta KOPI dari bar terakhirnya sendiri (2 sisanya tidak dirinci). 14 saham dicocokkan satu per satu, 13 sama. Nyaris masuk AVIA (30,43) memang tidak. WSKT 0 di Screener, 7,49 di database: riwayatnya dimulai ulang (UD670) |

Pemeriksaan 30/12 23:39: tidak ada uji, alat konektor tidak ada (T5). Pemeriksaan 23:50: sama.

Belum diuji: pola grafik (tidak ada tabelnya di database, jadi hanya bisa dicocokkan dengan harga), screen siap pakai, timeframe 4h, volatilitas, untung-rugi broker, musiman.

## 5. Kesalahan Screener per jenis (untuk laporan pagi)

31/12 01:50, 17 pertanyaan: 6 benar, 7 salah, 4 belum bisa diperiksa (hari-hari di grafik Terminal, dihitung di browser).

| Jenis | Kali | Status |
|---|---|---|
| "Tidak bisa dijawab" padahal datanya ada (harga rata-rata beli) | 2 | M1815, diperbaiki di beta |
| Harga rata-rata beli tercampur sebelum dan sesudah stock split | 1 | M1814, diperbaiki di beta |
| Filter yang dibuang bukan yang diminta | 1 | M1813, diperbaiki di beta |
| Nama broker per saham diganti satu angka gabungan | 1 | M1816, terbuka |
| Urutan yang diminta terlewat | 1 | T8, baru |
| Syarat "konsisten" terlewat tanpa diberitahukan | 1 | T9, baru |

31/12 04:50, 6 pertanyaan (semuanya halaman Screener, tidak ada dari Terminal): 4 benar, 2 salah (T11, T12). Dicocokkan dengan database: net institusi 5 dan 20 hari 15 saham, net asing harian, rata-rata beli Top 3 (RATU, POLA, IDEA), indeks sektor.

| Jenis | Kali | Status |
|---|---|---|
| Syarat dari pertanyaan sebelumnya hilang tanpa diberitahukan | 1 | T11, baru |
| "Tidak bisa dijawab" padahal datanya ada (dua periode dibandingkan) | 1 | T12, baru |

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
