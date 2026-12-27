# Update table

Panduan memperbarui tabel yang diisi dari Stockbit. Setiap kelompok tabel punya bagiannya sendiri:

| Bagian | Tabel | Cara |
|---|---|---|
| **0. Cara biasa: service `stockbit-updater`** | semua tabel A dan B dalam satu putaran | Ganti `STOCKBIT_TOKEN` di service, lalu tekan **Run Now** (deploy tidak menjalankan putaran sejak 2026-11-09) |
| **A. Tabel broker** (nomor 1–7 di bawah) | `IDX_Broker_Summary` → Feature 05, 02, 03, 06, `_INDEX` | Loader lokal + job refresh di `orc-test-runner` |
| **B. Corporate action, insider dan anotasi** (B1–B7) | `stockbit_corporate_action`, `stockbit_insider_transaction`, `idx_event_annotation` | Satu job di `orc-test-runner` dengan token dari user |
| **C. Sesudah aksi korporasi** (C1–C4) | `Price_Stock_Indonesia_IDX` saham itu → Feature 01, 04 → berkas Terminal/Backtest | Tarik ulang harga per saham dengan go user; data broker tidak perlu diapa-apakan |

# Bagian 0 — service `stockbit-updater` (cara biasa sejak 2026-10-25)

Keputusan user 2026-10-25 (EXEC-STOCKBIT-UPDATER, EXEC-GO-1025): satu service di Railway, token Stockbit sebagai variabel,
dan Feature 02, 03, 05, 06 serta tiga tabel event ikut terbarui. K2 A (putaran saat deploy) diganti 2026-11-09 oleh
EXEC-STOCKBIT-CRON: service ini layanan cron, deploy (kode, variabel, pemulihan Railway) tidak menjalankan apa pun.
K3 (respons mentah 3 hari) diganti 2026-11-09: `RAW_RETENTION_DAYS=0`, respons mentah tidak disimpan; checkpoint,
salinan `before_*` dan `issues_*` tetap di volume. K4: ya. K5: ringkasan dikirim ke Telegram. Kode:
`apps/stockbit-updater/` (README di folder itu). Service `c197c9c5-99e7-492c-9c10-be0c165acf31`, cron `0 15 1 1 *`
(hanya syarat cron Railway, 1 Januari 22:00 WIB), restart `NEVER` di setelan service (ERRORS M416), volume di `/data`.

**Menjalankan satu putaran:** ganti variabel `STOCKBIT_TOKEN` di service `stockbit-updater` dengan JWT baru (dashboard
Railway → service → Variables, atau `railway variable set STOCKBIT_TOKEN --stdin -s stockbit-updater` dengan token
lewat stdin). Railway men-deploy ulang tanpa menjalankan putaran. Lalu tekan **Run Now** di service itu (dashboard
Railway → stockbit-updater → Cron → Run now): satu putaran berjalan. Run Now saat putaran lain masih hidup (tanda hidup
`updated_at` < 10 menit) langsung berhenti tanpa menarik data (`round_refused`). `UPDATER_MODE=CHECK` lalu Run Now
memeriksa volume, database dan masa berlaku token tanpa menghubungi Stockbit. Token tidak pernah ditulis ke Git, log
atau tabel; yang disimpan hanya waktu kedaluwarsanya (`token_expires_at`). Token kedaluwarsa menghentikan putaran
dengan pesan yang menyebutnya.

**Kelengkapan per tanggal (EXEC-LOADER-M217, sejak 2026-10-29):** setiap tulisan ke `IDX_Broker_Summary`, oleh loader
mana pun, memicu `remark_broker_summary_date(date)` lewat trigger, yang mengisi satu baris `broker_summary_date_quality`
per tanggal: COMPLETE, INCOMPLETE dengan `remark` (apa yang kurang dan cara memperbaikinya), atau UNCHECKED. Muatan tidak
pernah ditolak. Yang diperiksa, dibanding median 20 tanggal sebelumnya yang lolos: jumlah broker dan saham (toleransi
5 x MAD, minimal 10 %), cakupan frekuensi baris saham, dan hilangnya semua simbol non-saham (M218). Pesan Telegram
putaran menyebut tanggal INCOMPLETE beserta remark-nya. AI tidak membaca tabel ini (keputusan user 2026-10-29).
Cek cepat: `SELECT trade_date, status, remark FROM broker_summary_date_quality WHERE status <> 'COMPLETE' ORDER BY 1
DESC LIMIT 20`.

**Isi satu putaran APPLY** (`updater.py` `main`):
1. Broker Summary (`broker_import.py`, importir user): tanggal harga harian yang lebih baru dari `max("Date")`
   `IDX_Broker_Summary`, atau 30 hari terakhir yang belum punya baris broker. Simbol = universe 4 huruf ∪ harga ∪
   broker terbaru (minimal 500). Menulis `buy_freq`/`sell_freq`. Per tanggal dicatat di
   `stockbit_full_broker_import_status`.
   Saham atau ETF universe yang bervolume pada tanggal yang sudah termuat (90 hari terakhir) tetapi belum punya baris broker
   di tanggal itu, misalnya saham yang baru masuk universe, dilengkapi sendiri: tanggalnya dibaca lagi dan hanya baris kode
   itu yang ditambahkan (`holes`, `fill_day`; ERRORS M1465, sejak 2026-12-27, `3d865de1`). Baris yang sudah ada tidak
   disentuh. Rencananya ada di log `broker_plan` (`holes`), hasilnya di `broker.filled`.
1b. Trade Flow (`trade_flow_day.py`, EXEC-STOCKBIT-FLOW F4, UD640; berlaku sejak upload 2026-12-27, `a71391e6`): `IDX_Stock_Flow_Daily`, beli dan
   jual per saham per hari di papan Regular, tanpa pemisahan tipe investor. Tanggal yang ada di data broker tetapi belum ada di
   tabel ini dibaca (±3 detik per tanggal), dicocokkan dengan nilai Regular data broker (selisih paling banyak 0,1 %), lalu ditulis
   utuh per tanggal. Gagal = peringatan di `broker.trade_flow` dan di Telegram, putaran tetap SUCCESS (seperti 4b); putaran
   berikutnya mencoba tanggal itu lagi.
2. Feature (`refresh.py`): F05 per tanggal yang berubah, F02 dan F06 per ticker dari tanggal ubah terkecilnya, F03
   untuk setiap tanggal ≥ tanggal ubah pertama, lalu cek dan rekonsiliasi F06. Tanggal tanpa perubahan dilewati.
3. INDEX: hanya bila ada tanggal broker berubah atau harga IHSG lebih baru (`index_needed`).
4. Event: muat ulang penuh corporate action dan insider, lalu `idx_event_annotation` (`events/job.py` APPLY; ±13 menit).
4b. Indeks dan grup Stockbit (`stock_lists.py`, EXEC-STOCK-CATALOG): 66 daftar `Stock_List` yang aktif dan anggotanya,
   semua atau tidak sama sekali (`apply_stock_list_snapshot`); riwayat di `Stock_List_Member_History`, per putaran
   `Stock_List_Load_Log`. Gagal = peringatan di kolom `stock_lists`, putaran tetap SUCCESS (keputusan D2). ±1 menit.
4c. Radar (`refresh.refresh_radar`, EXEC-RADAR, migrasi `20261114_001`): `refresh_feature_07` per ticker universe yang
   baris Regular F06-nya lebih baru dari baris ukuran Radar-nya, lalu `refresh_feature_07_day` per tanggal dari tanggal
   ubah terkecil, berurutan; bila muatan event mengubah aksi korporasi, juga 20 tanggal hasil terbaru (catatan Outlier).
   Dilewati sebelum migrasi ada, sebelum backfill pertama (`verification/radar/backfill_job.py`), dan selama backfill
   memegang kuncinya. Cek: baris, jumlah harian net asing dan beli sama dengan F06, satu baris gerbang per tanggal.
   Gagal = peringatan di `features.radar`, putaran tetap SUCCESS (seperti 4b). ±5 menit per putaran harian.
5. `Database_Table_Status` (`scripts/sync_database_schema.py`).
6. Satu baris `Monitoring_Stockbit_Update` (status, langkah, jumlah, galat) dan ringkasan Telegram lewat
   `telegram-monitor`.

**VERIFY tanpa menulis:** set `UPDATER_MODE=VERIFY` dan `UPDATER_VERIFY_DATE=YYYY-MM-DD`. Putaran mengambil satu tanggal
yang sudah tersimpan dan membandingkan 15 kolom dua arah; beda apa pun membuat status FAILED. Kembalikan
`UPDATER_MODE=APPLY` sesudahnya. `UPDATER_VERIFY_DATE` diabaikan pada mode APPLY.

**Membaca hasil:** `SELECT * FROM public."Monitoring_Stockbit_Update" ORDER BY started_at DESC LIMIT 1;` dan log deploy
(`event="round_finished"`). Putaran pertama 2026-10-25: VERIFY `70aa6c1b` (2026-10-23: 23.711 = 23.711, 0 beda), APPLY
`a02b83df` SUCCESS (tidak ada tanggal broker baru; event 123.047 baris).

**Memori Postgres (2026-11-09):** dengan limit 512 MB, rebuild INDEX (setiap bulan sejak 2016) membuat Postgres OOM
dan container dijalankan ulang berkali-kali; dengan 1 GB putaran selesai (INDEX ±61 menit). Jangan turunkan limit di
bawah 1 GB sebelum INDEX inkremental (EXEC-STOCK-CATALOG) dipakai. Ganti token dengan
`railway variable set STOCKBIT_TOKEN --stdin` lalu Run Now (sejak 2026-11-09 perubahan variabel tidak memulai putaran).

**Deploy kode:** `apps/stockbit-updater/deploy.sh` (unggah folder yang disusun; tidak ada sumber GitHub). Sejak
2026-11-09 deploy tidak memicu putaran (layanan cron, dicek: upload `bd54aebc` dan deploy variabel `773f10df` tanpa log). Bagian A dan B di bawah tetap berlaku untuk perbaikan manual dan riwayat.

# Bagian A — tabel broker

Panduan ini menjelaskan cara memperbarui semua tabel yang berasal dari data broker Stockbit, setelah
`IDX_Broker_Summary` diisi tanggal baru atau tanggal lama dikoreksi. Isinya diturunkan dari kode dan dari
pelaksanaan 2026-10-25 (EXEC-REFRESH-1025, EXEC-INCR-1025; hasilnya ada di `DATABASE_CHANGELOG.md`). Skrip yang
benar-benar dijalankan hari itu disimpan di `verification/broker_update_20261025/`.

Aturan AGENTS tetap berlaku: cek infra live sebelum mengubah apa pun, satu job saja di `orc-test-runner` pada satu
waktu (M210), klaim berhasil hanya setelah dibaca ulang, dan setiap putaran update dicatat di
`DATABASE_CHANGELOG.md` dan `RAILWAY_CHANGELOG.md`.

## 1. Tabel yang terlibat

**Sumber**

| Tabel | Isi | Diisi oleh |
|---|---|---|
| `IDX_Broker_Summary` | Satu baris per tanggal × saham × broker × tipe investor (Domestic/Foreign) × papan (Regular/Nego/Tunai): nilai, lot, harga rata-rata, `buy_freq`/`sell_freq` | Loader Stockbit lokal di PC user, memakai token JWT Stockbit (lihat bagian 2) |
| `stockbit_broker_summary_load_log` | Status per tanggal (`COMPLETED`, `NEEDS_REVIEW`, …) | Loader di Git; loader yang dipakai untuk 2026-09-01…10-23 **tidak** menulis log ini |

**Dihitung dari sumber.** Urutan baris di tabel ini adalah urutan refresh.

| # | Tabel | Rutin | Membaca |
|---|---|---|---|
| 1 | `Feature_05_Foreign_Domestic_Broker_Detail` | `refresh_feature_05(p_from, p_to, p_tickers)` | `IDX_Broker_Summary` |
| 2 | `Feature_02_Broker_Rolling` | `refresh_feature_02(ticker, p_from)` (migrasi `20261025_008`) | Feature 05 |
| 3 | `Feature_03_Stock_Broker_Daily` | `refresh_feature_03_stock_broker_daily(date, tickers)` | Feature 02 |
| 4 | `Feature_06_Foreign_Domestic` | `refresh_feature_06(ticker, p_from)` | Feature 05 |
| 5 | `Feature_01…06_*_INDEX` (IHSG) | `scripts/backfill_index_features.py` `prepare` + `apply_chunks` | `IDX_Broker_Summary` dan harga indeks |

Feature 01 dan 04 saham dihitung dari harga, bukan dari broker. Keduanya diurus `feature-01-worker` dan
`feature-04-worker` (Railway), jadi tidak termasuk panduan ini.

**Ikut berubah sendiri**

| Objek | Kenapa tidak perlu langkah sendiri |
|---|---|
| View `Feature_05_Foreign_Domestic_Broker_Detail_Stock` dan `Feature_06_Foreign_Domestic_Stock` | View biasa (bukan materialized), jadi langsung membaca tabelnya |
| `AI_data_coverage` (rentang tanggal yang dilihat AI) | Service `ai-data-coverage`, cron `30 0,10 * * *` UTC (`.railway/railway.ts`) |
| Kamus nilai Governor (kode saham dan broker untuk `search_values`) | Dibangun dari tabel dengan cache di `apps/market-sql-governor/app/value_dictionary.py` |

**Perlu dicek, jarang berubah**

| Tabel | Kapan |
|---|---|
| `IDX_Broker_Profile` / `IDX_Broker_Profile_History` | Bila ada kode broker baru di `IDX_Broker_Summary` yang belum ada di profil. Loader membaca daftar broker Stockbit tetapi tidak menulis profil. |
| `Database_Table_Status` | Status dokumentasi. Diperbarui dengan `scripts/sync_database_schema.py`, yang sekarang perlu go (26 baris basi untuk tabel yang sudah dihapus). |

## 2. Memuat `IDX_Broker_Summary` dari Stockbit

**Loader di Git:** `apps/stockbit-broker-backfill/stockbit_marketwide_broker_activity.py`. Cara kerjanya:
- berjalan di PC lokal, bukan di Railway;
- token JWT dibaca dari `STOCKBIT_TOKEN`, `--token-stdin` atau prompt, dan tidak pernah ditulis ke Git;
- per tanggal: menghapus tanggal itu, menulis ulang semua baris (`COPY`), lalu menandai `COMPLETED` di log, semuanya
  dalam satu transaksi;
- lima kali berturut-turut 401/403 menghentikan job dengan `STOPPED_INVALID_TOKEN`. Ambil token baru lalu jalankan
  ulang; tanggal yang sudah `COMPLETED` dilewati.

**Celah yang sudah diverifikasi (2026-10-25)**
- Loader di Git **tidak menulis `buy_freq`/`sell_freq`**: `CANONICAL_KEYS` tidak memuat kolom itu, dan tidak ada
  branch yang memuatnya.
- Tanggal 2026-09-01…10-23 punya frekuensi di 100 % baris tanpa baris log, jadi dimuat oleh loader lain yang belum
  ada di Git.
- Akibatnya, kalau loader Git dipakai untuk tanggal yang sudah ada, tanggal itu dihapus lalu ditulis ulang **tanpa
  frekuensi**. Kolom frekuensi di F05/F06 untuk tanggal itu jadi kosong. Staging `IDX_Broker_Summary_Freq` sudah
  dihapus (`20261025_007`), jadi tidak ada cadangan.
- Sampai loader yang menulis frekuensi masuk Git, **pakai loader yang sama dengan yang memuat 2026-09-01…10-23**.
- **Sejak 2026-10-25** loader itu (importir user) ada di Git sebagai `apps/stockbit-updater/broker_import.py` dan menulis
  frekuensi; pakai service di Bagian 0. Loader lama `apps/stockbit-broker-backfill/` tetap tidak boleh dipakai untuk
  tanggal yang sudah berfrekuensi (ERRORS M217).
- **Sejak 2026-10-29** loader lama menolak menulis `IDX_Broker_Summary` (keluar dengan kode 2 dan pesan yang menunjuk ke
  Bagian 0; `--check-database-only` dan tabel tujuan lain tetap jalan). Bila tanggal tetap dimuat tanpa frekuensi oleh
  cara lain, `broker_summary_date_quality` menandainya INCOMPLETE.

## 3. Sebelum refresh: pastikan sumber selesai dan utuh

Semua cek ini read-only dan dijalankan sebagai job (`scripts/onboarding/run_job.sh`).

1. **Tidak ada penulis aktif.** `pg_stat_activity` tidak boleh punya sesi yang menulis `IDX_Broker_Summary`. Loader
   di Git menghapus lalu menulis satu tanggal dalam satu transaksi. Cara kerja loader frekuensi belum bisa dicek dari
   Git. Jadi jangan refresh sebelum user memastikan pemuatan selesai.
2. **Tanggal yang berubah diturunkan dari data, bukan ditebak.** Bandingkan per tanggal `IDX_Broker_Summary` dengan
   Feature 05: jumlah baris dan baris yang nilainya berbeda. Ini query `DIFF` di
   `verification/broker_update_20261025/r1_feature_05_06_job.py`. Tanggal pertama yang berbeda menjadi `p_from`.
   Koreksi tanggal lama juga tertangkap dengan cara ini.
3. **Keutuhan per tanggal baru:** jumlah baris, jumlah broker, dan bagian baris dengan `buy_freq` kosong. Bandingkan
   dengan tanggal-tanggal sebelumnya. Penurunan tajam berarti tanggal itu belum lengkap; tanyakan ke user sebelum
   lanjut.

## 4. Langkah refresh

Semua langkah dijalankan sebagai job di `orc-test-runner`:
- bungkus dengan `flock` pada satu file kunci;
- `run_job.sh` menunggu 90 × 20 detik (30 menit). Job yang lebih lama memerlukan salinan dengan tunggu lebih
  panjang supaya kunci tidak lepas saat job masih berjalan;
- akhir job wajib mencetak `VAR_REMOVED`.

Waktu di bawah diukur untuk 39 tanggal baru × 912 ticker.

**Langkah 1. Feature 05** (`refresh_feature_05(p_from, p_to)`, `p_to` eksklusif; 74 detik)
- Cek: jumlah baris = sumber, baris berbeda = 0. Gagal → rollback.
- Lalu `ANALYZE`.

**Langkah 2. Feature 02** per ticker yang punya baris F05 baru (`refresh_feature_02(ticker, p_from)`; ±3 detik per
ticker, 47 menit)
- Fungsi membaca 311 sesi sebelum `p_from`: jendela 60 sesi ditambah 252 sesi untuk z-score dan persentil. Fungsi
  hanya menghapus dan menulis baris ≥ `p_from`.
- Ticker baru yang riwayatnya kurang dari 311 sesi dihitung dari awal riwayatnya.
- Cek: jumlah baris F02 = jumlah baris F05 untuk rentang itu.

**Langkah 3. Feature 03** per tanggal baru (`refresh_feature_03_stock_broker_daily(date, NULL)`; kurang dari 2 menit
untuk 39 tanggal)
- Cek: jumlah baris F03 = jumlah grup `(date, ticker, market_board)` di F02.

**Langkah 4. Feature 06** per ticker (`refresh_feature_06(ticker, p_from)`; 312 sesi dasar; 8 menit)
- Cek: rekonsiliasi terhadap Σ F05 per `(trade_date, ticker, market_board)`, selisih = 0.

**Langkah 5. INDEX (IHSG).** Driver `verification/broker_update_20261025/i2_index_job.py` dengan `params.json`
`{ticker, sample_date, run_id}`. Bahan job: `scripts/`, `features/feature04/`, dan `requirements.txt` (psycopg,
numpy, TA-Lib, pandas, versi persis seperti di job 2026-10-25).
- `prepare` menghitung ulang seluruh riwayat di tabel sesi dan menjalankan validasi independen F02/F03/F06 serta
  sampel 2026-08-31.
- `apply_chunks` menulis per tahun hanya baris yang berubah (`IS DISTINCT FROM`), menjalankan ulang (harus 0), lalu
  membandingkan isi tabel dengan payload.
- `archive_and_migrate` **tidak** dijalankan, karena itu bootstrap sekali jalan.
- Cek: tahun lama menulis 0 baris (riwayat tidak berubah). Hanya tanggal baru atau yang dikoreksi yang ditulis.

**Langkah 6. `ANALYZE`** setiap tabel yang ditulis.

## 5. Bukti bahwa rumus baris baru sama dengan riwayat

Setiap putaran membuktikan dua hal pada sampel ticker. Pilih ticker besar, ticker tipis, warrant, dan ticker yang
punya papan Nego. Pembuktian dijalankan dalam transaksi yang di-rollback, jadi tidak ada yang tertulis.

**1. Inkremental = hitung penuh**
- F02: tulis ulang dari tanggal yang lebih awal (misalnya tiga bulan sebelum `p_from`), lalu bandingkan semua kolom
  kecuali `calculated_at` dengan `EXCEPT` dua arah. Hasilnya harus 0 selisih. Contoh:
  `i1_feature_02_03_job.py` (bagian akhir) dan `i1_feature_02_validate_job.py`.
- F06: `r1_feature_06_incremental_check.py`.

**2. Riwayat tidak berubah**
- Baris sebelum `p_from` tidak ikut ditulis. Untuk INDEX, jumlah tulis per tahun lama = 0.

## 6. Sesudah refresh

**Memori Postgres (EXEC-PG-EVICT, `AGENTS.md` "Postgres memory after large updates"):** pekerjaan ini adalah update
besar. Sesudah pemeriksaan hasilnya:
1. tidak ada restart: `postgres-memory-cron` membuang cache-nya sendiri pada menit :15 atau :45 berikutnya, sesudah job
   dan autovacuum-nya selesai; untuk sekarang juga, jalankan `python3 scripts/restart_postgres.py --evict-now` (Run Now
   cron itu, laporannya di Telegram);
2. bila ditolak (cron dekat, jendela B6, job atau query masih berjalan), biarkan: tick berikutnya mencoba lagi;
3. catat di `RAILWAY_CHANGELOG.md` bila memakai `--evict-now`.


1. Baca ulang tanggal terbaru setiap tabel (F02, F03, F05, F06, dan keempat tabel INDEX broker) dan ukuran database.
2. Pastikan `AI_data_coverage` sudah memuat tanggal terbaru setelah cron berikutnya.
3. Cek kode broker baru terhadap `IDX_Broker_Profile` (bagian 1).
4. Catat di `DATABASE_CHANGELOG.md`:
   - rentang tanggal sumber;
   - jumlah baris per tabel dan hasil setiap cek;
   - ID job.
5. Catat di `RAILWAY_CHANGELOG.md`: job yang dijalankan, dan `DATABASE_URL` di `orc-test-runner` sudah dihapus.

## 7. Yang belum ada (usulan, perlu go user)

- ~~**Loader frekuensi di Git.**~~ Selesai 2026-10-25: `apps/stockbit-updater/broker_import.py` (Bagian 0).
- **Satu job update di repo.** Langkah 3–6 digabung menjadi satu skrip berparameter (`p_from` diturunkan dari
  data), bukan salinan per putaran.
- ~~**Pembaruan harian otomatis**~~ Diganti 2026-10-25 oleh service `stockbit-updater` (Bagian 0). Putaran berjalan
  lewat Run Now (EXEC-STOCKBIT-CRON, 2026-11-09).

# Bagian B — corporate action, insider dan anotasi

Keputusan user 2026-10-25 (`EXEC.md` EXEC-EVENT-ANNOTATION): data ditarik **penuh** setiap kali user minta update (tidak
harian), job jalan di Railway (`orc-test-runner`, tanpa service baru), dan user memberi token Stockbit untuk tiap putaran.
Kode: `apps/stockbit-event-annotation/` (README di folder itu).

## B1. Tabel

| Tabel | Isi | Satu baris = |
|---|---|---|
| `stockbit_corporate_action` | Dividen, stock split, reverse split, saham bonus, rights issue, waran (waran terstruktur di ticker induknya), tender offer, RUPS, public expose. Tanggal-tanggal penting + baris asli Stockbit (`source_payload`) | Satu kejadian Stockbit (`<jenis>:<id Stockbit>`) |
| `stockbit_insider_transaction` | Transaksi insider IDX dan perubahan pemegang ≥5 % KSEI: pemegang, peran, broker, saham sebelum/sesudah/perubahan, Current %, Change %, harga, nilai, `data_origin` | Satu transaksi berbeda (kunci hash; salinan persis digabung, `source_copies`) |
| `idx_event_annotation` | Satu sumber anotasi grafik EDGE: corporate action (jenis + tanggal) dan insider (detail lengkap) | Satu kejadian; dibangun ulang oleh `refresh_idx_event_annotation()` |

Kalender ekonomi dan IPO tidak ditarik (keputusan user). Dua tabel sumber tidak pernah menghapus baris: baris yang tidak
lagi dikirim Stockbit diberi `source_removed_at` dan keluar dari `idx_event_annotation`.

## B2. Sebelum menjalankan

1. **Token.** Minta user memberi token Stockbit (JWT) yang masih berlaku. Token habis sekitar 1 hari setelah dibuat (lihat
   `exp` di bagian tengah JWT). Simpan hanya di file sementara di scratchpad, jangan di repo atau log.
2. **`orc-test-runner` sepi** (aturan M210: satu deploy baru menggantikan yang sedang jalan). Cek deploy terakhir dan
   variabelnya; jangan mulai bila ada deploy dalam beberapa menit terakhir atau `DATABASE_URL` masih terpasang dari job
   orang lain:
   ```bash
   railway deployment list -s 09358b92-09d4-4da2-b547-bf8f621e226c -e 4d3e5af2-302b-4a2e-84e2-7d7476d6ff49 -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --json
   railway variable list -s 09358b92-09d4-4da2-b547-bf8f621e226c -e 4d3e5af2-302b-4a2e-84e2-7d7476d6ff49 -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --json  # hanya nama
   ```
3. **Railway CLI 5.x** di `PATH` (perintah `railway variable ...`; CLI 4.x memakai `variables` dan gagal).

## B3. Menjalankan

Dari root repo:

```bash
echo '{"mode": "DRYRUN"}' > /tmp/params.json       # opsional: tarik + rekonsiliasi, lalu rollback
echo '{"mode": "APPLY"}'  > /tmp/params.json       # menulis
apps/stockbit-event-annotation/run_on_railway.sh load /tmp/params.json /tmp/load.log < token.txt
```

Skrip memasang `STOCKBIT_TOKEN` (lewat stdin, tidak pernah di command line) dan `DATABASE_URL`, mengunggah job,
menunggu `JOB_DONE`, lalu menghapus keduanya dan mencetak `TOKEN_REMOVED` dan `VAR_REMOVED`. Lama jalan sekitar
15 menit: corporate action ±360 request, daftar insider seluruh pasar ±2.100 halaman (untuk daftar ticker), lalu insider
per ticker ±1.000 ticker. Batas tunggu `run_job.sh` 30 menit.

## B4. Jaminan per putaran

Semua dicek di dalam satu transaksi; bila satu gagal, tidak ada yang ditulis (`ERR ...`, exit bukan 0).

| Jaminan | Cara |
|---|---|
| Tidak ada gap | Tarik penuh setiap kali: semua jenis × tahun 1995 s.d. tahun depan, dan insider setiap ticker (daftar ticker = `IDX_Stock_Universe` ∪ ticker tersimpan ∪ seluruh daftar insider pasar ∪ ticker corporate action). Laporan terlambat bertanggal lama tetap masuk. |
| Tidak dobel | Kunci tetap: `<jenis>:<id>` untuk corporate action; insider = hash (ticker, id pemegang, tanggal, aksi, saham sebelum/sesudah/perubahan, harga, asal) + nomor varian. Salinan persis dari Stockbit menjadi satu baris (`source_copies`). |
| Tidak hilang diam-diam | Baris yang tidak dikirim lagi diberi `source_removed_at` (tidak dihapus). Bila hasil tarik < 99,5 % baris aktif sebuah tabel (`min_ratio`), job berhenti `pull_too_small`. |
| Nilai wajib terisi | Constraint tabel (ticker, tanggal anotasi, jenis, kolom insider wajib); baris corporate action tanpa id atau tanggal anotasi menghentikan job; jumlah baris anotasi = baris aktif kedua sumber. |
| Request gagal | Satu request yang tetap gagal setelah 4 percobaan menghentikan job. Tahun corporate action yang menjawab HTTP 5xx diterima sebagai kosong hanya bila tabel memang tidak punya baris untuk jenis dan tahun itu (Stockbit menjawab 500 untuk tahun tanpa data, mis. dividen sebelum 2009). |
| Token kedaluwarsa | HTTP 401/403 menghentikan job dengan `STOPPED_INVALID_TOKEN`; minta token baru dan jalankan ulang. |
| Dua job bersamaan | Advisory lock `stockbit_event_annotation`; job kedua berhenti `lock`. |

## B5. Membaca hasil

`OUT` di log: `pull_corporate_action`, `insider_ticker_list`, `pull_insider`, `reconcile_corporate_action` dan
`reconcile_insider` (`pulled`, `new`, `changed`, `reappeared`, `unchanged`, `removed`), `refresh_annotation`, ringkasan
per jenis/asal/flag, lalu `committed`. Putaran ulang tanpa perubahan di sumber menghasilkan `new` = `changed` =
`removed` = 0.

## B6. Excel gabungan

```bash
apps/stockbit-event-annotation/run_on_railway.sh export /tmp/export.log      # read-only, tanpa token
python apps/stockbit-event-annotation/build_excel.py --log /tmp/export.log --output idx_event_annotation.xlsx
```

`build_excel.py` menolak log yang tidak lengkap (chunk hilang atau sha256 berbeda), jadi Excel sama persis dengan isi
tabel. Sheet: tabel, definisi kolom (dari `Column_Catalog`), ringkasan per jenis dan flag.

## B7. Sesudah menjalankan

**Memori Postgres (EXEC-PG-EVICT, `AGENTS.md` "Postgres memory after large updates"):** pekerjaan ini adalah update
besar. Sesudah pemeriksaan hasilnya:
1. tidak ada restart: `postgres-memory-cron` membuang cache-nya sendiri pada menit :15 atau :45 berikutnya, sesudah job
   dan autovacuum-nya selesai; untuk sekarang juga, jalankan `python3 scripts/restart_postgres.py --evict-now` (Run Now
   cron itu, laporannya di Telegram);
2. bila ditolak (cron dekat, jendela B6, job atau query masih berjalan), biarkan: tick berikutnya mencoba lagi;
3. catat di `RAILWAY_CHANGELOG.md` bila memakai `--evict-now`.


1. Catat di `DATABASE_CHANGELOG.md`: run id, mode, angka `reconcile_*`, rentang tanggal, ID deploy.
2. Catat di `RAILWAY_CHANGELOG.md`: deploy di `orc-test-runner`, `TOKEN_REMOVED` dan `VAR_REMOVED`.
3. Data baru atau aneh dari Stockbit (jenis aksi baru, tipe corporate action baru tanpa tanggal anotasi) → catat di
   `ERRORS_AND_SOLUTIONS.md` dan perbarui `CORP_TYPES` di `stockbit_events.py` beserta tesnya.
4. **Halaman Corporate Actions dan berkas events Terminal** (EXEC-CORP-ACTION, ca-check1 B-6): job ad hoc ini tidak
   mengirim laporan putaran ke Telegram, jadi publisher tidak dijalankan otomatis (berbeda dengan putaran
   `stockbit-updater`, yang dilaporkan dan langsung memicu Run Now publisher, EXEC-PUBLISH-FLOW). Sesudah APPLY, dengan
   persetujuan user, tekan Run Now `terminal-publisher` (mode `daily`; `corp_actions` membangun ulang hanya berkas
   halaman ini); tanpa itu halaman menunggu run terjadwal berikutnya (07:00-08:30 atau 19:00-19:30 WIB). Hal yang sama
   berlaku untuk putaran `stockbit-updater` yang gagal sesudah event-nya ter-commit (laporannya FAILED, tidak memicu
   publisher).


# Bagian C — sesudah aksi korporasi (split, saham bonus, rights issue)

EXEC-BACKTEST-REVAMP P9 (user 2026-11-16: "opsi A", P9 + laporan harian + daftar langkah ini). Konteks: TradingView
menulis ulang riwayat harga sesudah split, saham bonus dan rights issue, tetapi run harga harian
(`apps/idx-price-cron/price_update.py`) hanya mengambil 5 bar terakhir, jadi riwayat tersimpan tetap di skala lama sampai
ditarik ulang (ERRORS D22). Data broker Stockbit sudah menyesuaikan split dan saham bonus, tetapi tidak rights issue
(`verification/backtest/basis/`: 98 dari 107 rights issue di bawah harga pasar). Backtest menyamakan skala harga broker
dengan faktor yang diukur publisher per aksi (blok `basis` berkas events, ERRORS M458 butir 2).

## C1. Cara tahu ada yang perlu dikerjakan

- Telegram harian "⚠️ Basis harga lawan data broker" (sumber `Broker_Basis_Report`, dikirim terminal-publisher bila ada;
  daftar yang sama sekali sehari, daftar yang berubah dikirim lagi): aksi dalam 60 hari terakhir yang riwayat harganya
  belum ditarik ulang, atau belum cocok. Aksi baru selalu `pending` selama 21 hari sesudah tanggal ex (keputusan diambil
  sekali sesudah jendelanya lengkap, user 2026-11-16 "A"); itu wajar dan tidak dilaporkan. Selama itu Backtest
  memakai nilai Flow yang rentangnya melewati tanggal ex apa adanya dan menandai trade-nya "Flow distorted"
  (EXEC-PRICE-DISTORTION, user 2026-11-24: "value harus tetap ditampilkan as is dengan badge"; dulu nilainya
  dikosongkan).
- Badge di Screener dan Backtest (EXEC-PRICE-DISTORTION, satu aturan `apps/edge-bff/screener/src/core/pricecheck.ts`):
  saham yang lompatan harga di tanggal ex-nya masih ada di riwayat tersimpan mendapat badge "Price break" di baris
  Screener dan di trade Backtest yang membacanya, di tanggal berapa pun; sesudah tarik ulang (C2) badge itu hilang
  sendiri. Badge "Price anomaly" (gerak sehari lebih dari 35 % tanpa aksi tercatat) tidak
  hilang dengan tarik ulang bila TradingView menyimpan bar yang sama (UD45: badge tetap, data apa adanya; sejak 2026-12-27
  dikecualikan untuk candle yang terbukti disesuaikan dua kali, langkah 1b, misalnya WGSH 2026-03-31). Tidak ada
  saham yang disembunyikan: kedua chip penyembunyi mati kecuali user menyalakannya.
- Pesan Telegram yang sama juga memuat bagian "Patahan harga" (ERRORS M668, user 2026-12-11: "60 bar, gabung saja
  dengan pesan telegram Basis harga lawan data broker"). Setiap hari `idx-price-cron` mencocokkan 60 bar terakhir
  TradingView dengan harga tersimpan semua saham. Saham yang harga lamanya beda skala dengan TradingView dicatat di
  `public.price_scale_break` dengan rasio dan tanggal terakhir skala lama, lalu muncul di pesan ini sampai ditarik
  ulang. Cara ini juga menangkap aksi yang efeknya di bawah 10 % (PSSI, BMAS), yang tidak ditandai oleh baris "belum
  ditarik ulang" di atas.
- Log terminal-publisher, event `broker_basis` (jumlah per status, `price_breaks`) pada setiap run harian.
- Daftar aksi saja tidak cukup: TradingView tidak menyesuaikan setiap aksi (BAJA dan BRNA 2026 tidak disesuaikan,
  `verification/price_gap_0917/README.md`). Bandingkan dulu harga tersimpan dengan TradingView:
  `verification/price_gap_0917/scale_scan.py` (read-only).

## C2. Langkah (tiap tarik ulang dengan go user; menulis ke database)

Semua job di bawah jalan di `orc-test-runner` lewat `scripts/onboarding/run_job.sh`, satu per satu, selalu dry run dulu
(`"dry_run": true`, tidak menulis). Pakai `price_update.py`, `intraday_update.py` dan `intraday_features.py` dari kode
yang sedang jalan di cron (`origin/main`), bukan dari branch kerja.

1. **Harga harian.** Tarik ulang seluruh riwayat harga saham itu dari TradingView, seperti EXEC-PRICE-GAP-0917
   (`verification/price_gap_0917/jobs/price_job.py`, params `{"dates": [], "six": [kode], "request_bars": 40,
   "skip_part_a": true, "dry_run": ...}`; extras `price_update.py` dan `requirements.txt` idx-price-cron). Jangan hanya
   sebagian rentang: patahan skala pindah ke awal rentang.
   - Waktu: sesudah cron harga harian selesai (17:00 WIB), sebelum publisher 19:00 WIB.
   - Job hanya menulis saham yang polanya jelas (`six_check` `pattern: true`: satu rasio tetap sampai tanggal ex, 1
     sesudahnya, tidak ada tanggal tersimpan yang hilang di TradingView).
   - Satu hari boleh berasio lain (`six_odd_day`): candle harian TradingView hari itu disesuaikan dua kali, sedangkan
     bar intraday-nya tidak. Hari itu ditulis dari candle tersimpan ÷ rasio utama (aturan M313, user 2026-10-31).
     Contoh 2026-12-11: PSSI 2026-11-02 dan BMAS 2026-11-18. Laporkan hari seperti ini ke user.
   **1b. Candle harian yang disesuaikan dua kali** (ERRORS M1499, UD672, user 2026-12-27). Satu atau beberapa hari sebelum
   tanggal ex, TradingView kadang memasang faktor aksi dua kali pada harga dan volume satu hari (PUDP 28 Juni 2024: 200, 100,
   200). Tarik ulang mengembalikan kesalahannya. Telegram harian menyebutnya "candle harian salah skala" beserta pengalinya
   (`apps/terminal-publisher/price_scale.py`: volume candle ÷ lot bursa hari itu melompat sendirian).
   - Job: `verification/price_gap_0917/jobs/daily_scale_job.py`, params `{"days": [["PUDP", "2024-06-28"], ...], "dry_run": ...,
     "snapshot_id": "<uuid baru>"}`; extras `verification/price_gap_0917/jobs/intraday_job.py`, `price_update.py`, `recovery_window.py`,
     `requirements.txt` idx-price-cron. Hanya untuk hari yang disetujui user.
   - Sebuah hari hanya ditulis bila dua sumber terpisah memberi faktor yang sama: candle intraday-nya dan volume terhadap lot
     bursa. Harga dan kapitalisasi dikali faktor, volume dibagi; baris lama masuk arsip.
   - Sesudahnya langkah 3 sampai 5 di bawah, dengan angka sektor mulai dari hari pasar sebelum hari pertama yang ditulis.
2. **Bar intraday** (5m, 15m, 1h, 4h; `verification/price_gap_0917/jobs/intraday_job.py`, params `{"tickers": [kode],
   "timeframes": ["5m","15m","1h","4h"], "dry_run": ..., "features": true}`; extras `price_update.py`,
   `intraday_update.py`, `intraday_features.py`, folder `features/feature04` dan sebuah `requirements.txt` berisi paket
   image intraday). Hanya untuk saham yang harga hariannya patah (UD219, user 2026-12-11); loader intraday sendiri
   melewati saham seperti itu (`SCALE_CHANGED`), jadi tanpa job ini bar barunya tidak pernah masuk.
   - Bar yang masih diberikan TradingView ditulis apa adanya. Bar 5m/15m yang sudah di luar jangkauan TradingView
     dikali faktor: harga × faktor, volume ÷ faktor (UD222, user 2026-12-11). Faktor diukur dari bar lama deret itu
     sendiri, dan semua bar lama harus cocok dengan faktor itu (open, high, low, close, volume) sebelum ada yang dikali.
   - Deret yang polanya tidak jelas tidak ditulis; `series_check` menyebut alasannya (`verdict`). Yang ditulis hanya
     `rescale` atau `same`.
   - Job memegang kunci loader intraday, jadi tidak bisa jalan bersamaan dengan cron intraday (17:30 WIB hari kerja):
     jalankan sesudah cron itu selesai.
   - Dengan `"features": true` job mengerjakan antrean fitur intraday (Feature 01/04 intraday) dengan langkah loader
     yang sama (`intraday_features.run_queue`) di run itu juga, jadi tidak menunggu cron berikutnya.
   - Publikasi: perubahan tercatat di `intraday_publish_change`; run harian terminal-publisher berikutnya menerbitkan
     ulang deret itu.
   **2b. Hari yang candle intraday-nya beda skala dengan candle hariannya** (ERRORS M1477, UD669, user 2026-12-27). Di
   sekitar tanggal ex TradingView kadang menyesuaikan candle satu atau dua hari terlalu banyak atau terlalu
   sedikit (RDTX 23 November 2026: 32, padahal hariannya 640), kadang mulai di tengah hari atau hanya di sebagian
   timeframe. Tarik ulang tidak menolong, karena sumbernya sendiri yang salah. Telegram harian "Basis harga lawan data
   broker" menyebut hari-hari itu sampai sudah benar.
   - Job: `verification/price_gap_0917/jobs/intraday_scale_job.py`, params `{"days": [["RDTX", "2026-11-23"], ...],
     "dry_run": ..., "features": true, "snapshot_id": "<uuid baru>"}`; extras seperti langkah 2 ditambah
     `verification/price_gap_0917/jobs/intraday_job.py`. Hanya untuk hari yang disetujui user.
   - **Yang salah bisa juga candle hariannya** (PUDP 28 Juni 2024: harian 200, 100, 200; intraday 200, benar; ERRORS
     M1499). Job menentukannya dari sumber ketiga: harga harian dibanding harga rata-rata data broker, lawan hari-hari
     sebelumnya. Hari seperti itu ditolak dengan `daily_is_off`: candle hariannya yang diperbaiki, dengan izin user.
     Jangan pernah menyamakan satu deret ke deret lain tanpa penentu ini.
   - Mengembalikan hari yang keliru ditulis: `"restore": [[kode, tanggal, "<snapshot_id lama>"]]`.
   - Yang dinilai tiap candle, bukan satu hari penuh: candle yang sudah di dalam rentang low-high harian dibiarkan; yang
     lain dikali faktornya (volume dibagi). Candle yang berganti skala di tengah dibentuk ulang dari candle yang lebih
     pendek. Hari yang tidak pasti tidak ditulis; `verdict` menyebut alasannya.
   - Baris lama tersimpan di `migration_archive.index_feature_rows` dengan `snapshot_id` itu.
   - Sesudahnya: run harian terminal-publisher menerbitkan ulang deretnya dan memeriksanya sekali lagi.
3. **Feature 01 harian:** dihitung ulang sendiri oleh `feature-01-worker` dari antreannya. Tunggu sampai jumlah baris
   Feature 01 = jumlah baris harga saham itu.
4. **Feature 04 harian:** jalur harian tidak bisa (ERRORS D26): sesudah harga ditulis ulang, baris antrean saham itu
   berakhir `FAILED` / `REPAIR_REQUIRED` di worker. Hitung ulang penuh dengan
   `verification/universe_63/f04_job.py`, params `{"write_from": tanggal hari ini, "full_tickers": [kode], "processes":
   4, "dry_run": false, "reopen_repair": false, "claim_repair": true}` (extras `apps/feature-04-worker/worker.py`,
   `bootstrap_states.py`, `requirements.txt`, folder `features`). Dengan `claim_repair` job mengambil langsung baris
   `REPAIR_REQUIRED` kode-kode itu, yang tidak pernah diambil worker, jadi `feature-04-worker` tetap jalan. Sebelum
   menjalankan, pastikan baris antrean keempat-empatnya sudah `REPAIR_REQUIRED` (bukan `PENDING`/`PROCESSING`).
   Cara lama (`verification/price_gap_0917/jobs/f04_job.py` dengan worker dihentikan lalu di-deploy ulang) adalah
   deploy dan perlu konfirmasi user.
   **Angka sektor (Feature 08) sesudahnya.** `feature-04-worker` menghitung ulang Sector Analysis hanya sesudah sebuah run
   harian selesai, dan `f04_job.py` tidak menutup run seperti itu (ERRORS M1117). Bila tanggal ex ada di dalam rentang Feature 08, hitung ulang dari hari pasar
   sebelum ex sampai hari terakhir: `verification/sector_analysis/db/backfill/backfill_job.py`, params `{"mode": "DRYRUN", "from":
   hari pasar sebelum ex, "sample_dates": 5}` lalu `{"mode": "APPLY", "from": sama, "check_dates": [tanggal ex, hari sesudahnya]}`
   (extra `verification/sector_analysis/db/validate_feature_08.py`). Kalau tidak, hari ex tetap mencatat jatuhnya harga yang tidak
   terjadi, dan level indeks sektornya bergeser untuk semua hari sesudahnya.
   **Jumlah saham hari ex.** Lihat baris `IDX_Shares_History` DAILY saham itu di sekitar tanggal ex. TradingView bisa memberi jumlah
   yang dihitung terbalik pada hari itu (PRDA 2026-12-18: 187,5 juta, sebelumnya 937,5 juta, sesudahnya 4.687,5 juta; M1111).
   Betulkan dengan `verification/price_gap_0917/jobs/shares_row_job.py`, params `{"tickers": [kode], "dry_run": ...}`: job hanya
   menulis baris yang polanya tepat terbalik, dan kapitalisasi serta free float hari itu di tabel harga ikut dibetulkan. Kerjakan
   sebelum angka sektor, karena bobot sektor memakai kapitalisasi.
5. Run harian terminal-publisher berikutnya menerbitkan ulang tahun harga yang berubah dan mengukur ulang basis broker
   saham itu (otomatis, P9). Overview dan Sector Analysis menemukan sendiri riwayat harga yang ditulis ulang dan
   menerbitkannya pada run itu juga (ERRORS M1118, sejak terminal-publisher `21860291`, 25 Des 2026). Perubahan tanggal lama
   yang lain (Feature 01/04/06 tanpa perubahan harga, bar IHSG) masih diterbitkan ulang dengan tangan (`AGENTS.md`, Postgres memory
   butir 4: variabel mode, upload CLI, Run Now, lalu kembali ke `daily` dan upload lagi; kedua upload = deploy, tanya
   user; tanpa upload Run Now menjalankan mode `daily`, ERRORS M671).
6. Ini update besar: langkah restart Postgres di `AGENTS.md` ("Postgres memory after large updates").
7. Besoknya: aksi itu tidak lagi muncul di Telegram (status `terms` atau `same` dengan harga `adjusted`; aksi yang
   21 harinya belum lewat tetap `pending` sampai lewat), dan saham itu hilang dari bagian "Patahan harga".

## C3. Data broker

Tidak perlu diapa-apakan. Bila tetap diunduh ulang, unduh **seluruh** riwayat broker saham itu (Bagian A), jangan
sebagian: PBSA (split 2026-10-14) hanya diunduh ulang mulai 2026-09-01, sehingga data brokernya sendiri bercampur dua skala
(ERRORS M450). Sejak cek C1207 (temuan B01, 2026-12-07) publisher menemukan sesi tempat lot broker sebuah split, reverse
split atau saham bonus berganti basis dari datanya sendiri (VWAP Regular ÷ close melompat sebesar faktor aksi, mulai dari
tanggal ex aksi sebelumnya, paling jauh 730 hari, `publisher.py broker_step`) dan menulisnya sebagai baris basis
tersendiri (status `terms`, faktor aksi, tanggal sesi itu); Leaderboard, Broker P&L, Backtest dan Screener memakainya tanpa
perubahan, jadi lot PBSA sebelum 2026-09-01 ikut diskalakan. Unduhan sebagian tetap sebaiknya dihindari: langkah yang
lebih dari satu (rentang lama di tengah) atau yang lebih tua dari 730 hari tidak ditemukan. Rights issue tidak pernah
disesuaikan Stockbit, jadi tidak dicari. Sesudah unduh ulang, jalankan publisher mode `broker-range` untuk rentang itu:
basis saham itu diukur ulang.

## C4. Catatan

`DATABASE_CHANGELOG.md` (saham, rentang, jumlah baris, rasio), `RAILWAY_CHANGELOG.md` (job, deploy, restart Postgres),
status ERRORS D22 untuk saham itu.
