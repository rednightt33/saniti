# Chart Pattern Engine — audit arsitektur dan rekonsiliasi (Tahap A)

- **Tanggal:** 2026-12-06. **Commit yang diperiksa:** `23ab24b` (session branch dari `main`).
- **Masukan:** dua handoff dari user, disimpan apa adanya di `handoff/`:
  `RESEARCH_COMPUTE_WORKER_CHART_PATTERN_HANDOFF.md` (backend) dan `FRONTEND_ALL_CHART_PATTERNS_INDICATOR_HANDOFF.md`
  (frontend).
- **Sifat dokumen:** hasil Tahap A, hanya membaca. Tidak ada kode, skema, variabel, deploy, bucket atau service yang
  diubah. Dokumen ini bukan persetujuan implementasi. Keputusan yang dibutuhkan ada di bagian 8.
- **Label bukti** mengikuti handoff: VERIFIED (kode, dokumen primer, catatan pengukuran, Railway), USER-REPORTED,
  INFERENCE, PROPOSED, UNKNOWN/BLOCKED.

## 1. Rekomendasi terbaik

Bangun Chart Pattern Engine sebagai **indikator baru di jalur indikator yang sudah ada**:
- deteksi pola sebagai output kausal di `F`, sinyal jatuh pada tanggal konfirmasi;
- gambar pola (garis, neckline, label, target) di `DRAWINGS`;
- satu modul TypeScript murni.

Dengan cara ini Terminal (browser), Screener (screener-worker) dan Backtest (backtest-worker) otomatis memakai kode yang
sama, dan gerbang look-ahead di CI otomatis mengujinya.

Untuk V1 tidak perlu research storage, results storage, atau Research Compute Worker baru:
- OHLCV dan volume sudah ada di `terminal-display`, dan ketiga konsumen membaca byte yang sama;
- kedua worker sudah menjalankan core bersama dan masih punya sisa memori besar.

Ini **bertentangan** dengan arah storage yang user tulis di handoff (dua bucket riset). Karena itu jalur ini diajukan
sebagai keputusan (D1–D3), bukan diambil diam-diam.

## 2. Arsitektur saat ini (as-built)

```
Postgres (Railway "Postgres", 1 vCPU, 2 GB)            [VERIFIED .railway/railway.ts:20]
  Price_Stock_Indonesia_IDX (OHLCV harian final)        [VERIFIED DATABASE_SCHEMA.md:92]
  price_stock_idx_intraday (5m/15m/1h/4h)              [VERIFIED DATABASE_SCHEMA.md:109]
     │ login baca-saja
     ▼
terminal-publisher (cron 0,30 0,1,12 UTC; jalan 07:30 & 19:00 WIB)   [VERIFIED railway.ts:116, BACKTEST_END_TO_END.md:27]
     │ satu-satunya penulis
     ▼
bucket terminal-display (sin)                                         [VERIFIED railway.ts:30]
  price/{T}/{Y}, pack/{T}/price  (d,o,h,l,c,v)          per saham
  xsection/price                 (t,d,o,h,l,c,v)        semua saham, harian
  intraday/{T}/{tf}-*            (5m,15m,1h,4h)         per saham       [VERIFIED publisher.py:101-106]
  state.json + manifest/{T}.json (sha256 tiap file)
     ▲ hanya terminal-api memegang kunci; memberi link 120 detik
terminal-api ──┬── browser (lewat edge-bff / edge-bff-live, sesi + hak paket)
               ├── screener-worker (privat; tarik /state tiap 60 detik)
               └── backtest-worker (privat; baca saat job jalan)
```

### 2.1 Fakta terverifikasi per domain

| Domain | Fakta | Bukti |
|---|---|---|
| Data harian | OHLCV final sejak 2018-01-02; 845 ticker (844 saham + IHSG); volume dalam **lembar**; volume IHSG NULL; tidak ada saham delisting (survivorship) | `DATABASE_SCHEMA.md:92`; `BACKTEST_END_TO_END.md` §3; `publisher.py:960` (`'v': 'shares'`) |
| Data intraday | Bar diambil per timeframe langsung dari TradingView (tidak diagregasi dari 5m). Kedalaman: 4h sejak 2020-01-02, 1h sejak 2023-01-02, 15m sejak 2025-11-03, 5m sejak 2026-07-06. 15,35 juta baris (~2,3 GB) saat dimuat | `DATABASE_CHANGELOG.md:1344-1380` |
| Intraday ≠ harian | Sejak 2024-12-09 bar intraday tidak memuat pra-pembukaan; volume intraday median 99,8% dari harian (terendah 68%). Aturan katalog: jangan menurunkan candle harian dari intraday | `DATABASE_SCHEMA.md:109` |
| Jadwal intraday | Dimuat sekali sehari 17:30 WIB (Senin–Jumat), lalu diterbitkan publisher pada putaran berikutnya. **Tidak ada terbitan per 15 menit** | `railway.ts:128` (`30 10 * * 1-5`); `publisher.py:22-23` |
| Basis harga | Saham split-adjusted versi TradingView saat dimuat; riwayat bisa bercampur; tidak ada adjusted close; Backtest menandai distorsi (`priceDistortions`) | `BACKTEST_END_TO_END.md` §3 |
| Tabel Feature_04 (screenshot) | `_15m/_1h/_4h/_5m` adalah partisi `Feature_04_Technical_Indicator_Intraday`; berisi indikator TA-Lib untuk AI, bukan sumber OHLCV | `DATABASE_SCHEMA.md:56-62, 2615-2934` |
| Kesamaan data | Potongan satu ticker di `xsection/price` = baris `pack/{T}/price` yang dibaca Terminal (sha256 dicatat). Terminal, Screener dan Backtest membaca **byte yang sama** | `BACKTEST_END_TO_END.md` §5; `terminal/src/data/live.ts:133-139` |
| Library chart | `lightweight-charts` **5.2.1** dan `lightweight-charts-drawing` 0.6.2; series primitive sudah dipakai (`attachPrimitive`) | `terminal/package.json`; `app/chart.ts:28`; `app/indicators.ts:712-872` |
| Kontrak gambar indikator | `Drawing` = `marks` (marker/label), `segments` (garis dua titik, opsi `ray`, `dash`), `shades` (rentang latar). `DrawingPrim` menggambarnya di seri harga. Komentar kode: gambar boleh hindsight, **tidak pernah dibaca** Screener, Backtest atau gerbang look-ahead | `calc/indicators.ts:276-289`; `app/indicators.ts:868-880` |
| Contoh yang sudah jalan | Alpha Divergence (I60): swing dikonfirmasi belakangan, sinyal pada tanggal konfirmasi di `F`, label SH/SL di candle swing lewat `DRAWINGS`. Pola persis yang dibutuhkan chart pattern | `calc/indicators.ts:907-1000` |
| Hitung di Terminal | `F` dihitung di main thread; Web Worker hanya untuk unduh/parse file | `app/indicators.ts:89`; `data/worker.ts` |
| Timeframe Terminal | D dari file; W dan M dibangun di browser; intraday 5m/15m/1h/4h sesuai manifest | `data/timeframe.ts` |
| Timeframe Screener/Backtest | **Harian saja.** Tidak ada field timeframe di kontrak keduanya; worker tidak membaca intraday | grep `timeframe\|intraday` di `backtest/src/core/contract.ts`, `screener/src/core/contract.ts`, `apps/*-worker/src` → kosong |
| Registry indikator | 60 entri (I01–I60; I54–I60 `released`). Generator registry Screener dan Backtest menjalankan rumusnya, jadi entri baru otomatis masuk | `indRegistry.json`; `catalog/releases.json`; `INDICATOR_BETA_TO_LIVE.md` Part A langkah 6 |
| Jalur lab | Indikator boleh `lab` (hanya build admin di beta; worker menghitung hanya untuk pemegang hak). **Jenis baru tidak boleh lab**: `candle_pattern` ditahan oleh `LAB_KIND_HELD` | `INDICATOR_BETA_TO_LIVE.md` §"What the lab stage does"; `shared/release-filter.mjs`; `tests/test_releases.py:128` |
| Gerbang look-ahead | Uji prefix: nilai dengan data penuh = nilai dengan data dipotong di t, untuk setiap seri di registry (indikator, transform, pola, candle, Flow) plus engine; uji-diri moving average terpusat. CI tiap push. Data sintetis; uji data asli terpisah (`verification/backtest/lookahead/`) | `apps/backtest-worker/tests/lookahead.test.ts:1-9`; `AGENTS.md` "Backtest look-ahead gate" |
| Output kategori | Screener punya bentuk uji `state_category` dan `event_category_change` (cocok untuk status siklus pola) | `SCREENER_ONBOARDING.md:1525` |
| Garis harga di Backtest | Output harga dari indikator yang digambar di chart otomatis jadi garis stop (`stop.mode = 'line'`). **Take-profit tidak bisa di garis:** mode hanya `pct`, `r`, `atr`, `none` | `backtest/src/core/engine.ts:166-172`; `contract.ts:92-93`; `priceLevels.ts` |
| Antrean job | Backtest: antrean di `edge_bff.backtest_jobs`, satu job sekaligus, hasil di `edge_bff.backtest_results` (30 hari). Screener: sinkron, jalur per pemilik, cache di memori | `BACKTEST_END_TO_END.md:39-46, 694, 799`; `apps/screener-worker/README.md` |
| Kredensial worker | Kedua worker **tidak memegang** kunci Postgres maupun bucket; screener-worker hanya menulis cache disknya sendiri | `BACKTEST_END_TO_END.md:59, 68`; `apps/screener-worker/README.md` "Data access" |
| Pemicu setelah terbit | Sudah ada: screener-worker membaca `/state` tiap 60 detik dan membangun ulang snapshot saat `finished_at` berubah | `apps/screener-worker/README.md` "Refresh" |
| Pra-hitung bawaan | Screener sudah menyimpan di memori "pinned tails" 53 indikator default per publikasi (bukan disk) | `apps/screener-worker/README.md` `src/snapshot.ts` |
| Pemakaian worker, 7 hari (env `dev`, 2026-11-29 s.d. 2026-12-06) | screener-worker: memori rata-rata 1,02 GB, maks 1,19 GB dari batas 2,75 GB; CPU rata-rata ~0, maks 0,93 vCPU. backtest-worker: memori rata-rata 0,054 GB, maks 0,076 GB dari batas 2,0 GB | Railway metrics (`get-service-metrics`, service `bad6feef…`, `9156a5c3…`) |
| Bucket lain | Ada 4 bucket: `market-sql-datasets`, `market-ai-conversation-outputs`, `terminal-display`, `market-ai-audit-artifacts` | `railway.ts:28-31` |
| Alat gambar user | Template gambar manual (XABCD, Head and Shoulders, Triangle pattern, dan lainnya) dari pustaka drawing, digambar user, bukan deteksi otomatis | `app/drawings.ts:1-9`; `EXEC.md:13182-13190` |

### 2.2 Batas inspeksi (UNKNOWN/BLOCKED)

- **Postgres live tidak di-query** karena sesi ini tidak punya kredensial database. Jumlah baris dan kedalaman di atas
  berasal dari catatan load 2026-10-31 dan dokumen skema, bukan hitungan hari ini.
- **Isi bucket tidak di-list**, jadi ukuran dan biaya transfer belum diukur. Dokumen hanya menulis INFERENCE ±0,7 GB.
- **Halaman TradingView tidak dibaca ulang** dalam audit ini. Daftar sumber di handoff dianggap USER-REPORTED sampai
  rule sheet per pola dibuat (fase 1).
- **Biaya hitung deteksi pola belum diketahui** karena kodenya belum ada. Belum ada angka CPU/RAM untuk browser maupun
  worker.

## 3. Matriks kontras

Kolom: kebutuhan | keadaan sekarang | bukti | usulan handoff | status | dampak | rekomendasi | perlu persetujuan.

| # | Kebutuhan | Sekarang (verified) | Bukti | Handoff | Status | Dampak | Rekomendasi | Persetujuan |
|---|---|---|---|---|---|---|---|---|
| K1 | Input OHLCV untuk compute | OHLCV + volume harian dan intraday sudah di `terminal-display` | §2.1 | Bucket research input terpisah | **Kontradiksi** dengan arah user | Bucket kedua = pipeline kedua, beban Postgres 1 vCPU/2 GB naik, dan kesamaan data Terminal vs riset tidak lagi otomatis (handoff frontend §11 sendiri mengakui risiko ini) | V1 pakai `terminal-display`. Bila nanti Screener intraday dibutuhkan, publisher menambah file `xsection` intraday (expand-only) | **D1** |
| K2 | Mesin hitung server | screener-worker dan backtest-worker sudah menjalankan core TS bersama; sisa memori besar | §2.1 | Satu Research Compute Worker baru | **Kontradiksi / gap** | Service baru = biaya idle, kontrak baru, rantai rilis baru | V1 pakai kedua worker. Service baru hanya bila pengukuran membuktikan beban mengganggu | **D2** |
| K3 | Hasil pola tersimpan permanen | Tidak ada inventaris sinyal; semua on demand + cache memori; worker tidak boleh punya kredensial tulis | §2.1 | Results bucket berisi inventaris dan event append-only | **Kontradiksi** dengan aturan kredensial worker | Penulis hasil butuh kunci tulis: aturan keamanan berubah | V1 tanpa penyimpanan. Bila perlu, tulis lewat edge-bff ke Postgres `edge_bff` (pola `backtest_results`), bukan oleh worker | **D3** |
| K4 | Pemicu per terbitan 15m/1h/4h | Intraday dimuat sekali sehari 17:30 WIB; publisher 2x sehari; screener polling `/state` 60 detik | §2.1 | Pemicu per bar final per timeframe | **Kontradiksi** | Pembaruan "per 15 menit" tidak mungkin tanpa mengubah jadwal pengambilan data | Pemicu = publikasi baru (polling yang sudah ada). Tidak ada pembaruan intraday real-time | Informasi (ikut D4) |
| K5 | Screener/Backtest di 15m/1h/4h | Keduanya harian saja | §2.1 | 15m, 1h, 4h, 1D | **Gap besar** | Butuh dukungan intraday di kontrak, data dan engine Backtest (jam buka/intraday/tutup per hari) | V1 Screener/Backtest harian; Terminal semua timeframe. Intraday untuk Screener/Backtest jadi proyek terpisah | **D4** |
| K6 | Timeframe Terminal | Terminal juga punya W, M dan 5m | `timeframe.ts` | Hanya 15m, 1h, 4h, 1D; 5m dilarang | Gap kecil | Indikator dihitung di timeframe apa pun yang tampil kecuali diblokir | Blokir 5m dengan pesan jelas; W/M diizinkan atau diblokir sesuai D5 | **D5** |
| K7 | Satu baris per pola (banyak pola per saham) | Output indikator = satu nilai per bar per output | `calc/indicators.ts` `def` | Kontrak hasil per pola | **Kontradiksi parsial** | Screener/Backtest hanya membaca pola yang dipilih aturan tetap (misal yang terbaru dikonfirmasi); inventaris lengkap ada di gambar Terminal | V1: output = pola terpilih per bar + jumlah pola aktif; list penuh di gambar | **D6** |
| K8 | Tiga indikator (Bullish, Bearish, All) | Registry per entri; preset pribadi user sudah ada | `indRegistry.json`; README edge-bff "presets" | Tiga entri katalog | Kompatibel | Tiga entri = biaya registry dan Screener x3 | Satu entri + parameter pilihan arah (default Bullish); atau tiga entri berbagi satu formula | **D6** |
| K9 | Target sebagai take-profit Backtest | Stop bisa di garis indikator; take-profit tidak | `contract.ts:92-93` | Backtest memakai target | **Gap** | Perlu ubah engine Backtest bila target jadi take-profit | V1: exit signal "close ≥ target" (isi di open berikutnya) + stop di garis invalidasi. Mode `take_profit.line` sebagai pekerjaan terpisah | **D7** |
| K10 | Satu rumus browser/server | Terpenuhi untuk indikator: core TS diimpor halaman dan worker | `apps/backtest-worker/README.md` "What computes a result" | Shared TS library | Kompatibel | — | Pakai jalur ini; core pola tanpa dependensi npm dan sintaks yang bisa di-strip Node 22 | — |
| K11 | Sinyal pada tanggal konfirmasi; CI anti look-ahead | Gerbang prefix registry-derived sudah wajib | `lookahead.test.ts` | Prefix-invariance | Kompatibel | Output `F` otomatis diuji; gambar dikecualikan secara desain | Output kausal di `F`, geometri hindsight hanya di `DRAWINGS` | — |
| K12 | Masuk `lab` dulu | Indikator boleh lab; jenis baru (seperti candle pattern) ditahan | `test_releases.py:128` | lab → beta → live | Kompatibel **bila** berbentuk indikator | Jalur jenis baru memblokir lab | Wajib berbentuk indikator `I61+`, kode di `terminal/src/lab/` | — |
| K13 | Renderer overlay | LWC 5.2.1 + `DrawingPrim` (segment, ray, label, shade) | §2.1 | Series primitive | Kompatibel; kurang kurva dan kotak target | Cup and handle perlu lengkung (bisa didekati segmen); zona target perlu kotak | Perluas kontrak `Drawing` secara additive (misal `polyline`, `box`) bila rule sheet membutuhkannya | Ikut implementasi |
| K14 | Basis harga konsisten | Riwayat bisa bercampur di sekitar split; ditandai, tidak dikoreksi (keputusan K4) | `BACKTEST_END_TO_END.md` §3 | Basis harga konsisten | Risiko | Pola palsu di sekitar split/bonus | Pakai `pricecheck.ts` untuk menandai pola yang melewati distorsi; tidak ada adjusted close | Informasi |
| K15 | Job control | Antrean Backtest dan jalur Screener sudah ada | §2.1 | Reuse atau antrean baru | Kompatibel | — | Reuse | — |
| K16 | Validasi pakai data asli | Gerbang CI memakai data sintetis; ada skrip data asli terpisah | `lookahead.test.ts:8-9` | Sintetis perlu persetujuan | Gap prosedural | Fixture sintetis adalah praktik CI yang sudah ada | Tetap pakai fixture gerbang yang ada; uji akurasi pola pakai data asli dari bucket | Informasi |

## 4. Arsitektur target (PROPOSED, jalur rekomendasi)

```
terminal-display (tetap)
   ├─ browser Terminal ── F (sinyal kausal) + DRAWINGS (geometri) ──▶ DrawingPrim di chart harga
   ├─ screener-worker ─── F yang sama, harian, cache memori ──▶ filter "pola", status, target
   └─ backtest-worker ─── F yang sama, harian ──▶ kondisi masuk, stop di invalidasi, exit di target
                     ▲
       terminal/src/lab/chartPatterns/  (PROPOSED: satu core TS murni, tanpa npm, tanpa I/O)
```

Komponen yang **dipakai ulang tanpa diubah:** Postgres, publisher, `terminal-display`, terminal-api, edge-bff,
edge-bff-live, antrean Backtest, gerbang look-ahead, `releases.json`.

Komponen **PROPOSED** (nama sementara, belum ada):

| Komponen | Isi |
|---|---|
| `terminal/src/lab/chartPatterns/` | pivot kausal (kejadian vs konfirmasi), ATR/swing, pencarian kandidat berbatas, detektor 16 pola, target/invalidasi, identitas dan dedup, siklus status |
| Entri registry `I61` (atau `I61`–`I63`, lihat D6) | output kausal, misalnya `pattern_type` (kategori), `status` (kategori), `direction`, `breakout_level`, `target`, `invalidation`, `bars_since_confirm`, `active_count`. Nama final ditetapkan di rule sheet |
| `DRAWINGS.<key>` | anchor pola, neckline/batas, marker breakout di tanggal konfirmasi, garis target dan invalidasi, label |
| Overlay Screener | bentuk uji untuk output kategori dan level harga (`screener-overlay.json`) |
| Bukti data asli | `verification/chart_patterns/` (rule sheet, sampel ticker/timeframe/tanggal, hasil) |

Alur rilis mengikuti `INDICATOR_BETA_TO_LIVE.md` Part A, termasuk tripwire, generator registry, dan deploy beta dengan
konfirmasi user. Live hanya atas permintaan user (Part B/C).

## 5. Risiko dan trade-off

| Risiko | Penjelasan | Mitigasi |
|---|---|---|
| Look-ahead | Pivot baru pasti setelah N bar kanan; breakout bisa terjadi sebelum pivot terakhir terkonfirmasi | Output hanya di bar konfirmasi pertama yang kausal; gerbang prefix; uji data asli |
| Beban browser | `F` dihitung di main thread; pencarian pola bisa berat pada 4h (6 tahun) atau 1h | Anggaran kandidat; ukur p50/p95 di perangkat nyata; pindah ke Web Worker hanya bila terbukti perlu |
| Beban Screener | 845 saham × ~2.100 bar per permintaan; ada batas `SCREENER_MAX_CPU_MS` | Kelas biaya diukur generator; default bisa di-pin per publikasi seperti 53 indikator |
| Satu pola per bar | Output skalar tidak bisa memuat semua pola yang tumpang tindih | Aturan pemilihan deterministik (D6); inventaris lengkap di gambar |
| Versi engine | Perubahan file rumus mengubah `registry_version` dan versi engine; screen tersimpan direview ulang sekali | Proses yang sudah ada (tripwire, catatan rilis) |
| Lab bocor ke live | Worker dipakai bersama beta dan live | Gate `allow` worker yang sudah ada; uji `test_3f_*` |
| Basis harga | Split dan bonus membuat lompatan palsu | Tanda distorsi (`pricecheck.ts`) |
| Target ≠ probabilitas | Target geometris bukan janji imbal hasil | Label "estimasi"; tidak ada probabilitas sampai divalidasi out-of-sample |
| Kesamaan dengan TradingView | Algoritma TradingView tertutup | Benchmark fungsional; selisih diselidiki, bukan otomatis gagal |

## 6. Urutan implementasi (setelah D1–D7 diputuskan)

| Fase | Hasil | Gerbang |
|---|---|---|
| 0 | Keputusan D1–D7 dicatat di `EXEC.md` dengan kata-kata user | persetujuan user |
| 1 | Rule sheet 16 pola dari dokumentasi TradingView per pola: topologi pivot, toleransi, breakout, target, invalidasi, konfirmasi kausal. Default ditandai PROPOSED | review user |
| 2 | Core: pivot kausal, swing, ATR, pencarian kandidat berbatas, identitas/dedup | unit test + gerbang look-ahead hijau |
| 3 | Detektor dasar: double/triple top/bottom, H&S dan inverse, triangle, rectangle; lalu flag, pennant, wedge, cup | uji per pola pada data asli (ticker, timeframe, tanggal dicatat) |
| 4 | Entri registry lab, `DRAWINGS`, overlay Screener, generator registry, tripwire | `INDICATOR_BETA_TO_LIVE.md` Part A langkah 1–10 |
| 5 | Profil performa Terminal (15m/1h/4h/D) dan biaya Screener/Backtest | angka terukur; batas disetujui user |
| 6 | Deploy beta (lab, admin saja) | konfirmasi user per deploy; baris `to_check` di ledger RECHECK |
| 7 | Live atas permintaan user | `LIVE_PROMOTION.md`, Part B/C |

## 7. Bukti benchmark

Sumber TradingView di handoff backend §7 belum dibaca ulang dalam audit ini (§2.2). Fase 1 membaca dokumentasi tiap
pola satu per satu, mencatat aturan yang terdokumentasi, dan menandai setiap angka yang tidak terdokumentasi sebagai
PROPOSED. Kompatibilitas LWC sudah terverifikasi: versi 5.2.1, dengan `attachPrimitive`/`detachPrimitive` dan series
primitive yang sudah dipakai di kode (§2.1).

## 8. Keputusan yang dibutuhkan dari user (ditanyakan 2026-12-06)

| ID | Pertanyaan | Opsi (rekomendasi lebih dulu) | Yang tertahan |
|---|---|---|---|
| D1 | Sumber OHLC untuk compute | A: `terminal-display` yang ada. B: bucket riset baru diisi publisher yang sama. C: bucket riset dengan publisher baru | fase 2 ke atas |
| D2 | Mesin hitung server | A: screener-worker + backtest-worker. B: Research Compute Worker baru | fase 4 |
| D3 | Simpan hasil pola permanen | A: tidak untuk V1. B: ya, lewat edge-bff ke Postgres `edge_bff`. C: ya, bucket hasil dengan penulis baru (mengubah aturan kredensial worker) | fase 4 |
| D4 | Timeframe Screener/Backtest | A: harian dulu; intraday proyek terpisah. B: intraday sekarang (kontrak, data, engine berubah) | fase 4–6 |
| D5 | Timeframe Terminal | A: 15m/1h/4h/D aktif, 5m diblokir, W/M juga aktif. B: W/M ikut diblokir | fase 4 |
| D6 | Bentuk indikator dan pola yang dibaca Screener/Backtest | A: satu entri dengan pilihan arah (default Bullish); Screener/Backtest membaca pola terbaru yang dikonfirmasi. B: tiga entri berbagi satu formula | fase 4 |
| D7 | Target di Backtest | A: exit signal "close ≥ target" + stop di invalidasi. B: tambah mode take-profit di garis indikator (ubah engine) | fase 6 |
