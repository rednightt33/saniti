# TEMUAN pemeriksaan EDGE: bukti dan rincian

Lampiran `SYSTEM_HEALTH.md` (di akar repo), yang berisi keadaan sekarang, daftar yang diperiksa, yang belum selesai, dan riwayatnya. Di sini: sebab dan bukti tiap temuan, yang memang selalu begitu, uji Screener, dan perubahan yang dipantau.
Pertanyaan pengguna Screener tidak pernah ditulis di sini: hanya jenis masalahnya dan contoh buatan sendiri.

## 1. Temuan

Status: BARU, DISELIDIKI, MENUNGGU IZIN (branch perbaikannya disebut), SELESAI, WAJAR.

| Id | Waktu (WIB) | Layanan | Angka | Penyebab dan bukti | Status |
|---|---|---|---|---|---|
| T1 | 30/12 17:24 dan 22:54 | screener-table (live) | 3.883 dan 4.000 MB; batasnya 4.000 MB | Terjadi saat tabel harian dibuat ulang (log `table` 17:24:16 dan 22:54:01) dan sesudah pemasangan ulang 22:52. Tidak ada mesin mati, memorinya kembali ke 126 MB. Belum terbukti: berapa yang cache berkas (bisa dilepas) dan berapa yang benar-benar dipakai. Dekat dengan ERRORS M1662. 31/12 16:25: menurut log `table` sendiri, prosesnya memakai 1,8 GB (perbarui sebagian) sampai 2,75 GB (hitung penuh); sisanya sampai 4,0 GB dugaan kuat cache berkas yang ditulisnya, yang boleh dibuang sistem. 9 pembuatan dalam 4 hari selesai, tidak ada yang mati karena memori; lonjakannya 1 sampai 4 menit. | WAJAR. Batas 4 GB jangan diturunkan di bawah 3 GB; bila angka proses di log melewati 3,3 GB, laporkan |
| T2 | 30/12 17:19 | screener-table (live) | satu TABLE_FAILED | Penerbit sedang menulis berkas baru, jadi daftar dan berkasnya dari dua penerbitan berbeda (`radar granted ... of another publication`). Tabel lama tetap dipakai; percobaan berikutnya berhasil 17:24. | WAJAR bila berhasil dalam 10 menit |
| T3 | 28/12 | harga intraday PKPK | penutupan 70, harian 700 | TradingView membagi hari itu dua kali sesudah stock split 1:10. Sudah tercatat di EXEC, ada pengingat sesi lain 31/12 18:05. | SUDAH DIKETAHUI |
| T4 | 30/12 17:09 | indikator F04 PKPK | 857 dari 858 selesai | `RepairRequired` sesudah riwayat PKPK ditarik ulang. Barisnya sudah lengkap lagi (30/12 = 695, sama dengan harga harian). | SELESAI |
| T5 | 30/12 23:39 | sesi pemeriksaan | 0 alat EDGE MCP (beta) | Konektornya terpasang dan tersambung di akun, tetapi `enabledInChat: false`: alatnya tidak dimuat di sesi terjadwal. Sebabnya tidak disebut oleh alat. Akibatnya C2 dan pengulangan hasil C1 tidak bisa dikerjakan. | SELESAI: alatnya ada dan dipakai pada pemeriksaan 31/12 01:50 |
| T6 | 30/12 23:41 | asset-indicator-worker | 417 ke 723 MB (23:47), masih 573 MB pukul 23:51; biasanya 315 sampai 510 | Mulai 4 menit sesudah pemasangan ulang 23:37. Pola yang sama sesudah pemasangan 20:04: 500 sampai 714 MB pukul 20:06 sampai 20:22, lalu kembali ke 303 pukul 20:38; saat itu RAILWAY_CHANGELOG mencatat 117 strategi AI trader dihitung ulang, selesai 20:23. Dugaan: hitung ulang yang sama; log layanan tidak menyebutnya. | WAJAR: kembali ke 319 MB pukul 01:43. Naik sementara lagi sesudah pemasangan 00:31 (puncak 702 pukul 00:32). Penyebab pastinya tetap dugaan |
| T7 | 30/12 23:50 | watch.py (skrip pemeriksaan) | 2 jadwal 06:00 WIB (idx-price-recovery-cron, fixed-income-price-us-cron) tertulis "TIDAK JALAN" pukul 23:00 | Salah alarm: `ticks()` membaca jam WIB dari TEMUAN.md sebagai jam UTC. Keduanya berjalan 30/12 06:02 dan 06:03. Diperbaiki (awalnya diubah ke UTC dulu), diuji dengan awal WIB dan UTC. | SELESAI |
| T8 | 31/12 00:39 | AI Screener (beta) | 10 saham urut abjad dari 38 yang angkanya sama (102,4) | Contoh buatan: tabel satu sektor dibuka, lalu diminta "tambahkan yang paling banyak dibeli asing". Kolom pembeliannya ditambahkan, tetapi urutannya tetap memakai momentum sektor, yang sama untuk semua saham sektor itu (terbaca di `rank` pada bacaan AI). Yang tampil penjualan bersih asing (HEAL -1,70, DKHH -1,72, DGNS -0,18 miliar, 5 hari sampai 23/12); yang benar KLBF 15,67, MIKA 3,00, SIDO 2,15. ERRORS M1817 (dipasang di beta sesudah itu) hanya membuat urutan yang seri itu diberitahukan; permintaan urutan baru yang terlewat belum tercatat di sana. Belum diuji ulang ke AI (berbayar). | BARU: usul ke sesi AI Screener yang sedang bekerja |
| T9 | 31/12 00:04 | AI Screener (beta) | 1 saham (UNIC), naik 3 dari 5 hari | Kata "konsisten" pada "naik tajam 5 hari secara konsisten" tidak menjadi syarat dan tidak diberitahukan: yang dibaca hanya "lebih tinggi dari 5 hari lalu". Angka UNIC 0,837, 0,835, 0,814, 0,898, 1,035, 1,102: turun dua hari dulu. Penyebab di sisi model belum dibuktikan. | BARU |
| T10 | 31/12 00:34 sampai 00:43 | AI Screener (beta) | 5 pertanyaan | Sudah dicatat sesi lain dari pengguna: ERRORS M1813, M1814, M1815 (dua pertanyaan), M1816. Perbaikan M1813 sampai M1815 ada di beta (`2f1459dd`, memuat `e230c83`; screener-table-beta diunggah 01:15), diuji pembuatnya saja. M1816 (nama 3 broker per saham) ikut dibuat dan ada di beta sejak 30/12 (`428e3a608`). | SUDAH DIKETAHUI |
| T11 | 31/12 03:22 | AI Screener (beta) | 35 saham, seharusnya 6 | Contoh buatan: sesudah "yang asing beli 3 hari berturut-turut" dan "hanya yang sektornya menguat", orang meminta "institusi jual 20 hari tapi beli 5 hari". Syarat sektor ikut, syarat asing hilang; catatannya hanya menyebut peringkat yang dilepas. Terbukti dari `read_as` pertanyaan sebelum dan sesudahnya. Dengan syarat asing: SDRA, TLKM, ARTO, PRDA, NAIK, TSPC. Jenis yang sama dengan baris pertama AI_SCREENER.md bagian 7. Sebab di sisi model belum dibuktikan. | BARU; mungkin ikut beres dengan M1821 (syarat tambahan kini digabung oleh program), belum dibuktikan |
| T12 | 31/12 03:23 | AI Screener (beta) dan konektor | tidak terjawab; seharusnya 5 saham | Contoh buatan: "beli 5 harinya lebih besar dari jual 20 harinya". Log `ask` 03:23:28: 4 percobaan, 51 detik; satu jawaban terpotong, satu ditolak di `same` (pertanyaan lanjutan salah ditulis; penolakan yang mana tidak tercatat), lalu menyerah. Bentuk yang benar pun belum ada: `minus` hanya mengurangi, dan `per` menganggap kosong setiap pembagi yang tidak di atas 0 (`screen.ts:441`), jadi hasilnya 0. Konektor lalu memberi alasan yang salah: "507 stocks have no figure here, most of them for too short a history" (`screener_connector.py:266`); tanpa pembagian itu hanya 11. Benar menurut database (miliar, 5 hari / 20 hari): BRIS 16,03 / -14,86; ARTO 5,50 / -0,21; BNBR 0,74 / -0,29; KETR 0,29 / -0,10; PRDA 0,29 / -0,19. | SELESAI di beta: ERRORS M1821 (`4a097f555`, di beta sejak 31/12 `48e6e0c8f`). Dicoba ulang 31/12 16:53 lewat konektor: BRIS 16,03 / -14,86, WIFI 5,30 / -2,84, BUVA 5,07 / -3,17, sama dengan `IDX_Broker_Summary`. Pertanyaannya ke AI sendiri belum diuji ulang (berbayar) |
| T13 | 31/12 03:17 | AI Screener (beta) | MIKA 14,6 miliar; pasar reguler saja 4,7 | "Dibeli institusi" dihitung di semua pasar, padahal aturannya sendiri pasar reguler (`chat.ts:208`), dan catatannya kosong. Angkanya benar untuk semua pasar; tiga teratas (ASII, BBCA, SINI) sama. | BARU, kecil |
| T14 | 31/12 04:53 | terminal-api (beta) dan Postgres | 2 permintaan grafik gagal (`QueryCanceled` sesudah 10 detik), 1 lambat (5,6 detik) | Bersamaan dengan dua pertanyaan berat pemeriksaan ini sendiri yang kena batas 30 detik (04:52:37 `IDX_Broker_Summary` 20 hari, 04:53:50 F04 1h satu hari). Yang terbukti waktunya; sebabnya dugaan kuat. Tidak ada kegagalan serupa lain dalam 24 jam, dan tidak ada di situs live. | SELESAI dengan aturan: `--sql` satu per satu, dan lewat indeks (saring `trade_date`, atau per saham dengan LATERAL ... LIMIT). Tiga uji 07:50 dengan cara itu masing-masing sekitar 1 detik |
| T15 | 31/12 09:08 | Situs: untung-rugi broker (Screener, Broker P&L) | PKPK -89,3% dan PRDA -82,7% (3 bulan); rata-rata beli PKPK Rp 6.631 padahal harganya 540 sampai 782,5 | Harga sudah dibagi sesudah split, lot broker belum. VWAP broker dibagi harga: PKPK sekitar 10 di semua hari sampai 23/12 (split 1:10, ex 29/12); PRDA 5 sampai 15/12, lalu 1 sejak 16/12 (split 1:5, ex 18/12; sebagian datanya diunduh ulang). `publisher.py broker_basis` menunggu 21 hari sesudah ex (`pending`, faktor 1) dan melewati aksi yang ex-nya sesudah hari broker terakhir; `broker_step` yang bisa menemukan pergantian skalanya sengaja tidak dijalankan selama `pending`. Terminal sudah punya jalan keluarnya di browser (`shared/price-basis.ts brokerSteps`, ERRORS M1402), jadi PRDA benar di Terminal (terbaca dari kode, belum dilihat di layar); PKPK tidak, karena barisnya tidak ditulis sama sekali. Seluruh pasar diperiksa: hanya dua saham ini. RDTX (split 24/11, sudah lewat 21 hari) benar | MENUNGGU IZIN: U1 (mengubah keputusan user 16/11 "A") |
| T16 | 31/12 09:08 | Harga PKPK dibanding TradingView (lanjutan T3) | Harian benar: 108 bulan sejak 2018 sama (buka, tertinggi, terendah, tutup, volume). Intraday salah satu hari: 28/12 di 5m, 15m, 1h, 4h, 66,5 sampai 71,25; hariannya 665 sampai 712,5; hari lainnya benar (4h sejak 2020). Pola grafik 1h dan 15m ikut salah (breakout 66,5) | TradingView sendiri masih memberi bar yang salah itu (dibaca 31/12 09:06), jadi tarik ulang tidak menolong. Jalur perbaikannya menunggu data broker 28/12 sebagai penentu (`judge_unclear`). Penentu lain tersedia sekarang: hari sebelum dan sesudahnya (707,5 dan 675) hanya cocok dengan candle harian | MENUNGGU IZIN: U3 |
| T17 | 28/12 17:04 | Kapitalisasi pasar | 46 saham salah sehari (28/12): BEEF 0,21x, BBRM 0,42x, MNCN 0,50x, DEWA 0,66x | TradingView hari itu tidak memberi `total_shares_outstanding_calculated`; 789 dari 794 saham memakai kolom cadangan `total_shares_outstanding`, yang untuk sebagian saham jumlahnya lain (`price_update.py daily_market_values`). Kembali benar 29/12. Dampak ke bobot sektor (Feature 08) 28 dan 29/12 belum diukur | MENUNGGU IZIN: U4 |
| T18 | 31/12 09:16 | Aksi korporasi | Stock split ADES 1:10 belum ada di database | RUPSLB 16/12 menyetujuinya (journalarta.com 19/12/2026); berita sebelum rapat menyebut nominal baru mulai diperdagangkan 15/01/2027 (investor.id). Database hanya punya barisnya RUPS 16/12; aksi korporasi terakhir ditarik 27/12 dan hanya lewat token Stockbit. Belum terbukti: apakah Stockbit sudah memuatnya. ADES sekarang Rp 28.675, jadi sekitar Rp 2.870 sesudah split | MENUNGGU user: token Stockbit (U7); perbaikan jenisnya U1 dan U2 |
| T19 | 31/12 09:06 | edge-bff (beta) dan skrip pemeriksaan | preferensi pengguna gagal dibaca 2x (`statement timeout`, 09:06:37); skrip sendiri gagal membaca 1 sampai 2 bagian pukul 09:20 dan 10:50 (`too many connections for role "pgweb"`) | Pukul 09:02 sampai 09:12 pemeriksa menjalankan kueri berat berturut-turut untuk membuat bagian B2 (satu di antaranya 24 detik); memori Postgres naik 285 ke 1.996 MB. Waktunya bersamaan; sebabnya dugaan kuat (jenis yang sama dengan T14). Skrip juga membuka sampai 8 koneksi sekaligus | SELESAI di skrip: semua kueri satu per satu lewat satu kunci, diulang bila koneksi penuh, rentang YTD dihapus. Sesudahnya semua bagian terbaca, 7 detik. Kueri tangan tetap harus ringan |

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
- `holders` di log postgres-memory-cron berisi waktu koneksi dibuka, bukan lama transaksi: `ai_trader_engine_login ... idle in transaction` dengan jam lama bukan sesi yang menggantung (`restart_postgres.py:340`; mesinnya memutus sesi seperti itu sesudah 90 detik, `apps/ai-gateway/app/engine/main.py:62`).
- asset-publisher pagi (07:35) lama, 30/12 49,5 menit: 486 koin diterbitkan ulang sesudah harga harian masuk. Selesai baik.

## 3. Memori: proses yang sudah dinilai (sekali saja)

| Proses | Kebiasaan | Penilaian |
|---|---|---|
| Postgres saat harga dan intraday masuk (17:00 sampai 18:00) | naik ke 2.000 MB (batasnya), turun ke 340 MB | wajar: cache, dibersihkan postgres-memory-cron |
| postgres-memory-cron | membersihkan cache tiap 30 menit | wajar |
| asset-indicator-worker | naik turun 315 sampai 510 MB dalam hitungan menit, selalu kembali ke sekitar 320; ditagih 388 MB (sekitar $3,9/bulan) | wajar, tidak tertahan. Pekerjaannya melihat candle hidup tiap 5 detik dan berkas tiap 300 detik (`src/config.ts`), heap Node dibatasi 256 MB (Dockerfile). Dugaan: naik turunnya sampah memori Node di antara pembersihan. Hemat belum diukur, jadi belum diusulkan |
| terminal-api-live | batas bawah 230 MB sampai 27/12, lalu 319, 346, 352 MB | wajar: naik sekali 27/12 malam, lalu mendatar (346 pada 29/12, 354 pada 30/12). Lognya `manifests_ahead` menyimpan daftar 978 saham dan 486 koin. Yang terbukti hanya waktunya bersamaan. Batas layanannya 7.000 MB. Kalau lewat 450 MB, selidiki |
| orc-test-runner | menyala sebentar berkali-kali (24x malam 31/12), sampai 154 MB, puncak 542 | wajar: pekerjaan sekali jalan sesi lain (migrasi, pemeriksaan), berhenti sendiri |
| Postgres-Assets pagi (07:00 sampai selesainya asset-publisher) | 216 ke 1.700 sampai 1.950 MB, batasnya 2.000; 6 dari 6 hari | wajar: cache dari pengambilan harga kripto 07:14 dan penerbitan ulang 486 koin 07:38. asset-price-cron membuangnya sendiri (07:22, 07:23), lalu asset-publisher mengisinya lagi |
| Postgres pagi (06:35 sampai sesudah 08:45) | 276 ke 2.000 MB; 6 dari 6 hari | wajar: cache dari terminal-publisher. Pembersih menahan diri 07:00 sampai 08:45 (jendela B6). Perkiraan bila boleh dibuang begitu penerbit selesai sekitar 07:36: 1.650 MB selama sekitar 1,5 jam sehari = rata-rata 100 MB, $1 per bulan. Usulkan sesudah P2 selesai dipantau |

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
| 31/12 07:50 | screen siap pakai | "Oversold in an Uptrend" (harga di atas SMA 200, RSI di bawah 40; bawaannya nilai minimal Rp 1 miliar dan harga minimal Rp 50) | benar: 3 dari 3 (ASGR, SEMA, CSMI). Nyaris masuk TMPO (RSI 40,59), TGUK (40,72), MPXL (nilai Rp 0,92 miliar) memang tidak |
| 31/12 07:50 | volatilitas | ATR di atas 10%, nilai transaksi di atas Rp 10 miliar | benar: 12 dari 12, urutannya sama. BIKE 11,59, database 11,56 (jarang diperdagangkan; bedanya tidak diselidiki). Nyaris masuk DOOH (Rp 9,88 miliar) dan CSMI (8,90) memang tidak |
| 31/12 07:50 | timeframe 4h | RSI 14 di 4h di atas 70 | benar: 16 dari 16, angkanya sama; nyaris masuk OBMD (69,91) dan MSTI (69,62) memang tidak |
| 31/12 09:00 | MACD | MACD menembus ke atas garis sinyalnya hari ini, nilai transaksi minimal Rp 10 miliar sehari | benar: 6 dari 6 (BBCA, BREN, WIFI, EXCL, JSMR, GPRA), histogramnya sama. HUMI (25,1 miliar hari itu) dan ASPI (11,5) memang tidak: batasnya memakai rata-rata 20 hari (2,39 dan 1,62) |
| 31/12 09:00 | asing, 3 bulan | net buy asing 3 bulan di atas Rp 300 miliar | benar: ASII 1.587,1, MEDC 399,0, INDF 384,1, sama dengan `Feature_09_Broker_Stock`. Jumlah langsung dari `IDX_Broker_Summary` sejak 28/09 beda sampai 0,4% (1.590,8, 397,5, 383,6), sebabnya tidak dirinci |
| 31/12 09:00 | musiman | Januari, saham LQ45 | benar untuk 4 saham yang dicocokkan (MEDC, BMRI, ELSA, EXCL): tahun naik dan turun, rata-rata, terbaik, terburuk. ELSA 5 naik dan 1 turun dari 8: dua tahun sisanya tidak berubah |
| 31/12 10:50 | timeframe mingguan | RSI 14 mingguan di bawah 30, nilai transaksi minimal Rp 10 miliar | benar: 10 dari 10, dihitung ulang dari penutupan mingguan, angkanya sama; nyaris masuk CTRA (30,27) dan NCKL (30,67) memang tidak |
| 31/12 10:50 | perbandingan sektor | net beli asing 5 hari per sektor | benar: 11 sektor, angkanya sama dengan Feature 06. Infrastructures -618,4 lawan -621,2: selisihnya WSKT (-2,80), yang sengaja tidak dihitung (UD670) |
| 31/12 10:50 | untung-rugi satu broker | YP rugi lebih dari 20% dan lebih dari Rp 10 miliar, 3 bulan | benar: PACK (-34,24%, -11,49) dan BRMS (-23,34%, -20,27); nyaris masuk AADI (-11,31%) memang tidak |
| 31/12 13:50 | screen siap pakai | Minervini Trend Template | benar: 5 dari 5 (IDEA, PKPK, GULA, DEWI, AYAM), semua syarat harganya dihitung ulang; peringkat kenaikannya tidak. Nyaris masuk TRUK memang tidak (nilai Rp 4,7 miliar, batasnya 5) |
| 31/12 13:50 | tertinggi 52 minggu | paling jauh 5% di bawah tertinggi 52 minggu, nilai minimal Rp 5 miliar | benar: GULA, POLA, INDF (-4,90%). Nyaris masuk DEWI (-6,10%) memang tidak; ANDA dilewati karena riwayatnya belum setahun |
| 31/12 13:50 | persilangan SMA | SMA 20 menembus ke atas SMA 50 dalam 5 hari, nilai minimal Rp 5 miliar | benar: 9 dari 9, juga jumlah harinya. DOID dan INCO menembus satu hari lebih awal, memang tidak |
| 31/12 16:50 | institusi, dua periode | beli bersih institusi 5 hari lebih besar dari jual bersih 20 harinya, pasar reguler, nilai minimal Rp 10 miliar | benar: 3 dari 3 (BRIS, WIFI, BUVA), sama dengan data mentah |
| 31/12 16:50 | nama broker | tiga pembeli domestik terbesar 5 hari di BBCA, TLKM, BREN | benar: 9 dari 9 nama dan angkanya |
| 31/12 16:50 | tanggal lampau, asing | net beli asing 5 hari di atas Rp 50 miliar pada 30/11 | benar: 9 dari 9; berikutnya di bawah 45 memang tidak |

Pemeriksaan 30/12 23:39: tidak ada uji, alat konektor tidak ada (T5). Pemeriksaan 23:50: sama.

Belum diuji: pola grafik (tidak ada tabelnya di database, jadi hanya bisa dicocokkan dengan harga), screen siap pakai selain "Oversold in an Uptrend" dan "Minervini Trend Template".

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

31/12 07:50: 0 pertanyaan sejak 04:50. Jumlah sejak 31/12 01:50: 23 pertanyaan, 10 benar, 9 salah, 4 belum bisa diperiksa. Paling sering: "tidak bisa dijawab" padahal datanya ada (3 kali),
dan bagian pertanyaan yang hilang tanpa diberitahukan (T8, T9, T11).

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

Pemeriksaan 31/12 07:50: tidak ada tanda bahaya P1 sampai P4. P1: tujuh layanan tetap berhenti. P2: cache dibuang 05:20 dan 06:20 (sekitar 1.980 ke 280 MB); terminal-publisher 06:00 12,8 menit
(sebelumnya 12,9). P3: belum pernah dibuang oleh pembersih (memorinya selalu di bawah 0,5 GB atau di dalam jendela B6); asset-price-cron 9,2 menit, asset-publisher pagi masih berjalan saat diperiksa.

Pemeriksaan 31/12 09:00 (dipicu sekali di chat user): 0 pertanyaan orang sejak 07:50. Tidak ada tanda bahaya P1 sampai P4. P2: 08:15 dilewati (jendela B6), 08:50 dibuang (1.275 ke 279 MB). P3: dua giliran, dilewati karena
memorinya di bawah 0,5 GB. asset-publisher pagi selesai 48,0 menit (biasanya 49,5), 486 koin. Lonjakan 08:27 sampai 08:56 (alert-worker, edge-bff, screener-table-beta) bersamaan dengan pemasangan sesi lain.
Tiga `/v1/said 400` di screener-table-beta 08:40 sampai 08:41 terjadi 2 sampai 3 menit sesudah unggahan 08:38, tanpa pertanyaan orang; kemungkinan besar uji sesi lain lewat konektor.

## 7. Bagian B2: integritas skala harga (user 31/12: "Tambahkan juga pengecekan database read only yang arahnya adalah untuk mendeteksi seperti case PKPK")

Tujuh pemeriksaan, seluruh pasar, tanpa nama saham (`watch.py --integrity`, sekitar 9 detik, satu per satu). Dasarnya bukan ambang buatan: rata-rata tidak mungkin di luar rentang angka yang dirata-rata, dan candle pendek tidak mungkin di
luar candle hariannya. Kelonggaran: 1% (rata-rata beli), 3% (intraday, sama dengan publisher), 0,1% (SMA). Diukur 31/12: yang tertangkap hanya T15, T16, T17.
- Yang tertangkap harus sampai ke situs: buka sahamnya dengan `look_at_stock` dan bandingkan harga lamanya dengan TradingView (`mcp-tv-get-ohlcv`), sebelum disebut salah atau benar.
- Tidak tercakup: data broker sesudah hari broker terakhir, harga yang salah skala di SEMUA tabel sekaligus dan mulus (hanya terlihat dari TradingView), aksi di bawah kelonggaran di atas, dan koin.
- "patahan tersisa" di daftar aksi tetap terisi sampai idx-price-cron berikutnya (17:00) menutupnya: PKPK sudah ditarik ulang 30/12 17:06.
