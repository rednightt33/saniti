# Menambah saham baru (IPO) atau saham yang diperdagangkan lagi

Prosedur baku untuk memasukkan saham yang sudah diperdagangkan di bursa tetapi belum ada di data kita, dari daftar saham
sampai tampil di semua halaman EDGE. Dipakai kira-kira sebulan sekali (user 2026-12-27: "saham pasti ada IPO setiap bulan,
jadi kita buat prosedur baku saja nanti").

Prosedur ini ditulis dari pilot BUAT, ANDA, dan WSKT (27 Desember 2026). Log pilot lengkap: `EXEC.md`, EXEC-NEW-LISTINGS;
contoh params dan log tiap job: `verification/new_listings_20261227/`.

- **Setiap langkah yang menulis ke database butuh izin user** (sekali untuk seluruh daftar saham, sebelum langkah 1).
- Setiap job jalan di `orc-test-runner` lewat `scripts/onboarding/run_job.sh`, satu per satu, uji kering dulu, baru tulis.
- Hambatan baru ditambahkan ke tabel di bagian 6, dalam commit yang sama dengan perbaikannya.

Jadwal berikutnya: **WANG** (rencana 11 Januari 2027) dan **RAIN** (12 Januari 2027).

## 1. Ringkasan

| # | Langkah | Siapa yang menjalankan | Lama di pilot |
|---|---|---|---|
| 0 | Cek: saham apa yang belum ada | agen | 10 menit |
| 1 | Masuk ke daftar saham | agen (migration), sesudah izin user | 5 menit |
| 2 | Harga harian | agen (job) | 10 menit |
| 3 | Indikator harian | Feature 01 sendiri; Feature 04 agen (job) | 10 menit |
| 4 | Market cap | agen (job), bila TradingView sudah punya jumlah sahamnya | 5 menit |
| 5 | Angka sektor untuk hari-hari pertama | agen (job) | 5 menit |
| 6 | Data broker | **user**: token Stockbit dan Run Now; pengisian mundur jalan sendiri | 40 menit sampai 3 jam |
| 7 | Candle intraday | loader sendiri, 17:30 WIB hari bursa berikutnya | - |
| 8 | Terbit ke EDGE | terminal-publisher sendiri sesudah putaran broker | 20 menit |
| 9 | Pemeriksaan akhir | agen, lalu user | 30 menit |

Langkah 1 sampai 5 selesai di hari yang sama. Data broker menunggu putaran Stockbit berikutnya.

**Dua jenis saham.** *IPO baru*: riwayatnya mulai dari hari pertama di bursa. *Kembali diperdagangkan* (contoh WSKT, disuspensi
3,5 tahun): punya riwayat lama, sebagian mungkin sudah ada di tabel broker. Perbedaannya ditandai **[kembali]** di bawah.

## 2. Langkah

### 0. Cek saham yang belum ada (tidak menulis)

1. Bandingkan daftar bursa dari TradingView (screener, bursa IDX) dengan `IDX_Stock_Universe`.
2. Untuk tiap kode yang belum ada: nama, ISIN, jumlah candle, tanggal candle pertama; tanggal IPO dari berita.
3. Yang masuk hanya kode empat huruf (aturan user 2026-11-05), jadi ETF seperti R-LQ45X tidak.

**Belum boleh dimasukkan:** kode berstatus `pre-ipo` di TradingView, tanpa ISIN dan tanpa candle (contoh RAIN dan WANG pada 27 Desember).
Tunggu hari pertama perdagangannya.

**Lapor ke user dengan konteks, lalu minta izin:** tabel kode, nama, tanggal mulai, dan sektornya. Bila sumber sektor berbeda, sebutkan
(BUAT: Kabarbursa menulis konsumsi primer, Kontan menulis industri dasar).

### 1. Daftar saham

Migration baru, contohnya `database/migrations/20261227_010_universe_add_buat_anda_wskt.sql`:

- `IDX_Stock_Universe`: nama, ISIN, simbol TradingView, sektor dan industri **dengan kata yang sudah dipakai daftar itu**.
- `Universe_Equity_Description`: di tabel ini kolom Sector berisi industri dan Industry berisi sektor. Ikuti, jangan dibalik.
- Migration menolak bila kodenya sudah ada atau pasangan sektor-industrinya belum dikenal.

**Lulus bila:** jumlah saham bertambah sebanyak kode yang ditambah, dan `IDX_Stock_Universe_History` punya barisnya (ditulis otomatis).

### 2. Harga harian

Job `verification/universe_63/backfill_job.py`.

1. `{"mode": "PREFLIGHT", "start": "2018-01-02", "end": "<hari bursa terakhir>", "tickers": [...]}`. Mulai 2018 boleh untuk semua kode;
   hari sebelum IPO dihitung "tidak ada transaksi".
2. Baca hasilnya: jumlah candle sama dengan jumlah hari sejak IPO, tidak ada hari yang hilang.
3. `"mode": "APPLY"` dengan `fingerprints` dari preflight, **segera** sesudahnya.

**[kembali]** Riwayat panjang dibandingkan dulu dengan data broker yang sudah ada (volume dan harga rata-rata per hari) sebelum ditulis:
`verification/new_listings_20261227/source_stable_job.py`.

**Lulus bila:** 0 selisih saat dibaca kembali.

### 3. Indikator harian

- **Feature 01** (return, volatilitas): dihitung sendiri oleh worker-nya dalam beberapa menit. Cek jumlah barisnya sama dengan harga.
- **Feature 04** (EMA, RSI, dan lain-lain): worker berhenti di `REPAIR_REQUIRED` untuk setiap kode baru. Ini memang begitu (ERRORS D26). Jalankan
  `verification/universe_63/f04_job.py`: `{"write_from": "<hari ini>", "full_tickers": [...], "processes": 2, "dry_run": true, "reopen_repair":
  false, "claim_repair": true}`, lalu `"dry_run": false`.

**Lulus bila:** baris Feature 01 = baris Feature 04 = baris harga, dan antrean semuanya `DONE`.

### 4. Market cap

`verification/mcap/m3_history_job.py`: `{"dry_run": true, "tickers": [...], "workers": 2, "max_dev_pct": 1.0, "bars_margin": 250}`, lalu
`"dry_run": false`.

IPO baru biasanya **belum bisa**: TradingView belum punya jumlah sahamnya, atau masih memakai jumlah sebelum IPO (ditolak job). Kolom market cap
di Screener kosong dan saham itu belum berbobot di indeks sektor sampai angkanya ada. Catat, lalu coba lagi di pemeriksaan bulan berikutnya.

### 5. Angka sektor

`verification/sector_analysis/db/backfill/backfill_job.py`: `{"mode": "DRYRUN", "from": "<tanggal IPO paling awal>", "sample_dates": 11}`, lalu
`{"mode": "APPLY", "from": "...", "check_dates": [...]}`. Run harian tidak menghitung ulang hari-hari pertama saham baru, jadi langkah ini wajib.

**Lulus bila:** 0 selisih pada tanggal yang dicek.

### 6. Data broker

1. User menaruh token Stockbit baru di Railway (bukan di chat), lalu menekan Run Now, atau menunggu putaran berikutnya.
2. Loader sendiri yang mencari hari saham itu yang belum punya data broker, sampai 90 hari ke belakang. Tidak ada yang perlu diatur.
3. Tabel turunannya (Feature 02, 03, 05, 06, 09, dan Trade Flow) dihitung dalam putaran yang sama.

**[kembali]** Saham dengan riwayat broker lama membuat indeks sektornya dihitung ulang dari awal: putaran WSKT 3 jam, bukan 40 menit (ERRORS M1472;
perbaikannya ditahan user 2026-12-27). **Tanyakan lagi ke user sebelum saham seperti ini dimasukkan.**

**Lulus bila:** untuk setiap hari saham itu, jumlah lot broker di pasar Regular sama dengan volume hariannya, dan total IHSG sama dengan total semua
saham.

### 7. Candle intraday (5m sampai 4h)

Loader (17:30 WIB, hari kerja) menarik seluruh riwayat saham yang belum pernah tersimpan. Tidak ada yang dijalankan tangan. Cek besoknya: candle
terakhir setiap hari sama dengan penutupan harian. Laporan Telegram "Basis harga lawan data broker" menyebut hari yang tidak cocok (ERRORS M1477).

### 8. Terbit

terminal-publisher jalan sendiri pukul 07:30 dan 19:00 WIB, dan sesudah setiap putaran harga atau broker selesai. File broker yang tanggalnya diisi mundur
ikut diterbitkan sendiri sejak 27 Desember 2026 (ERRORS M1473), jadi mode tangan `broker-range` tidak diperlukan lagi.

### 9. Pemeriksaan akhir

- [ ] Log semua layanan yang membaca file terbitan (screener-worker, screener-table, pattern-worker, broker-pnl-worker) sesudah penerbitan pertama: tidak ada kegagalan.
- [ ] Terminal: candle, tanggal, dan volume saham itu sama dengan TradingView untuk seluruh harinya.
- [ ] Broker: lot beli = lot jual = volume, per hari.
- [ ] IHSG: total beli hari-hari yang diisi mundur sama antara tabel indeks dan file yang terbit.
- [ ] Overview, Watchlist, Leaderboard: 1D benar; 5D, 1M, dan EMA kosong sampai harinya cukup.
- [ ] Screener dan Pattern Scan: saham itu ada; tidak ada pola yang memakai candle dari sebelum suspensi **[kembali]**.
- [ ] Broker P&L dan Radar: sesuai tabel di bagian 3.
- [ ] Angka sektor hari pertama sampai hari ini.
- [ ] Baris baru di log `EXEC.md` EXEC-NEW-LISTINGS, dan hambatan baru di bagian 6.
- [ ] User melihat sahamnya dan bilang sudah benar.

## 3. Kapan setiap halaman menampilkan saham baru

| Halaman | Harga dan indikator | Data broker |
|---|---|---|
| Terminal, Backtest | penerbitan pertama sesudah harga masuk | sesudah putaran broker |
| Screener | sama | sama |
| Leaderboard, Broker P&L | tampil bila sudah ada data broker | sama |
| Overview, Watchlist, Sector Analysis | penerbitan pertama sesudah harga masuk | sama |
| Corporate Actions | putaran corporate action berikutnya | - |
| Radar | - | sesudah saham itu punya 5 hari bursa |
| Pattern Scan | sesudah candle-nya cukup (sekitar 40 sampai 60 hari) | - |
| Harga live | hari bursa berikutnya (daftarnya dibaca 08:30 WIB) | - |
| Intraday | sesudah loader 17:30 WIB, lalu penerbitan 19:00 WIB | - |

## 4. Angka yang memang kosong di awal

Ini benar, bukan kerusakan:

- **Return 5D, 1M, 3M; EMA; RSI; volatilitas**: kosong sampai jumlah harinya cukup. Total asing "5D" di Leaderboard adalah jumlah dari hari yang ada.
- **Market cap**: lihat langkah 4.
- **Saham yang kembali setelah lebih dari 60 hari bursa** (user 2026-12-27, UD670): hitungannya mulai dari awal. 5D, 1M, rata-rata, dan pola
  hanya memakai hari sejak saham itu kembali. 1D tetap ada, dibanding penutupan terakhir sebelum suspensi, seperti di bursa. Aturannya ada di
  `apps/terminal-publisher/restart.py` dan `apps/edge-bff/screener/src/core/restart.ts`. Terminal tetap menggambar seluruh riwayatnya.

## 5. Yang belum otomatis

- **Mengetahui ada saham baru.** Langkah 0 masih dijalankan tangan. Pertanyaannya masih terbuka untuk user (UD667): saham baru ditambahkan
  sendiri lalu lapor Telegram, atau Telegram saja.
- **Feature 04, market cap, dan angka sektor** (langkah 3 sampai 5) masih dijalankan tangan untuk setiap kode.
- **Radar untuk saham yang kembali**: jendelanya masih membaca hari dari sebelum suspensi. WSKT baru memenuhi syarat Radar sesudah 5 hari bursa baru
  (awal Januari 2027), jadi ini diputuskan sebelum itu (`EXEC.md`, UD670).

## 6. Hambatan yang pernah ditemui

| Hambatan | Sebab | Yang dilakukan |
|---|---|---|
| Harga ditolak saat ditulis (WSKT) | jawaban TradingView berubah sedikit antara preflight dan penulisan | ulangi preflight, tulis segera; ERRORS M1466 |
| Feature 04 berhenti di `REPAIR_REQUIRED` | worker hanya melanjutkan, tidak pernah memulai dari nol | langkah 3, ERRORS D26 |
| Railway menolak memulai job (`SET_FAILED`, `DEPLOYMENT_LIST_FAILED`), atau job mulai tanpa alamat database | gangguan sesaat | belum ada yang tertulis; jalankan lagi sampai baris pertama job muncul |
| `RUNNER_BUSY` | sesi lain memakai `orc-test-runner` | tunggu, coba lagi; jangan menghentikan job orang lain |
| Putaran broker 3 jam | saham yang kembali punya riwayat broker lama | langkah 6 **[kembali]**, ERRORS M1472 |
| Penghapusan baris Feature 02 dan 06 lambat | syarat hapus ditulis di dalam penggabungan tabel | selesai, migration `20261227_040`, ERRORS M1471 |
| File broker hari-hari yang diisi mundur tidak terbit; IHSG hari itu terlalu kecil | penerbit hanya melihat tanggal terbaru | selesai, ERRORS M1473 |
| Tabel Screener baru berhenti diperbarui untuk **semua** saham | saham baru belum punya candle intraday, dan penyusun tabel menganggap pasti ada | selesai, ERRORS M1483 |
| Run Now penerbit tidak menerbitkan apa pun | ditekan dalam 20 menit sesudah 07:00, 08:00, 08:30, atau 19:30 WIB: dianggap jadwal cadangan, yang hanya memeriksa | tekan lagi sesudah 20 menit |
| "5D" WSKT menghitung dari Mei 2023 | jendela menghitung hari saham itu sendiri | selesai untuk halaman angka dan pola, UD670, ERRORS M1478 |
