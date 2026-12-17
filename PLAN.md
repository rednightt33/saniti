# Rencana induk: sudah disetujui user, belum dieksekusi

Dokumen ini memuat pekerjaan yang sudah disetujui user tetapi belum punya rencana eksekusi (keputusan user 2026-10-06:
"tidak ada format plan PLAN_YYYY-MM-DD, semua plan harus jadi 1 kecuali future plan"). Eksekusi yang sudah disetujui
ada di `EXEC.md`, satu bagian per eksekusi (keputusan user 2026-10-06: "EXEC itu harusnya jadi 1 file").

Aturan:
- **Isi dokumen ini:** pekerjaan yang sudah disetujui user tetapi belum punya rencana eksekusi. Begitu rencana
  eksekusinya disetujui, butirnya pindah ke `EXEC.md`.
- **Usulan dan keputusan yang masih terbuka** ada di `FUTURE_PLAN.md`.
- **Setiap butir tetap dijalankan hanya atas perintah user.** Persetujuan masuk rencana bukan perintah eksekusi.
- **Persetujuan dicatat di sini pada tugas yang sama**, beserta tanggal dan kata-kata user, termasuk persetujuan
  "secara umum" (pelajaran R34 di `ERRORS_AND_SOLUTIONS.md`). Detail yang masih terbuka ditulis sebagai pertanyaan di
  butirnya.
- **Butir yang selesai** dipindah keluar: statusnya ke `ERRORS_AND_SOLUTIONS.md` / changelog, lalu baris di sini
  dihapus.
- **Dokumen rencana bertanggal yang lama** (`PLAN_2026-10-05.md`, `PLAN_*_2026-10-04.md`, `ROUND_PLAN_2026-10-03*.md`,
  dan `*_PLAN.md` lain) adalah riwayat diskusi. Butir yang belum selesai dari dokumen itu sudah dipindah ke sini atau
  ke `FUTURE_PLAN.md` (audit 2026-10-06, bagian akhir).

Kode masalah (M, P, S, G, W, R, C, D) merujuk ke `ERRORS_AND_SOLUTIONS.md`.

## MULTI-TIMEFRAME — dipindah ke `EXEC.md` EXEC-MULTI-TIMEFRAME (go user 2026-12-07)

## SECTOR-ANALYSIS — dipindah ke `EXEC.md` EXEC-SECTOR-ANALYSIS (2026-11-26)

## WORKSPACE-TABS — dipindah ke `EXEC.md` EXEC-WORKSPACE-TABS (go user 2026-12-10: "ok, mulai bangun tab, cache logo ikut dikerjakan - bangun dulu di branch")

## ALPHA-SMI-MTF — dipindah ke `EXEC.md` EXEC-ALPHA-SMI-MTF (dimulai 2026-12-14: "mulai kerjakan UD235 di branch")

## EDGE-ALGO-OPEN — open parts of check round agents_20261217-edgealgo-r1 (ERRORS M825-M827; found 2026-12-17)

- **C-10 (M825):** a fast run of choices then Escape moved the main chart's right axis 82 → 90 px; isolate the cause (an
  EDGE algo series on the main chart's scale, or any pop) and fix; trigger: the next change of the EDGE algo page.
- **The basis's other consumers (M826):** the Corporate Actions page, the Backtest's adjusted series and the publisher's
  broker basis read the same `corporate_action_price_basis()`; check whether a wrong action's terms (ATIC
  CA:rightissue:2670) reach them, and correct the ATIC record (UPDATE_TABLE.md part B, the user's token); trigger: the next
  Stockbit corporate-action round.
- **The date-index read (M822):** other functions that read Feature 05/06 for one entity plus a date range
  (`feature_09_*`, terminal-api's broker reads, the publisher's per-stock reads) may take the same `trade_date` index walk;
  measure their plans on dev cold; trigger: before the next full rebuild of any of them.
- **The hysteresis's exit rule (M827):** a test where a member leaves past rank 22 or under 0.05; trigger: the next change
  of `edge_algo_ticker`.
- **Owner:** the session that changes EDGE algo next.

## PG-MEMORY-SCRIPT — `scripts/set_postgres_memory.py` through the per-service limit call (ERRORS M823; found 2026-12-16)

- **What:** the script cannot change the Postgres limit any more (its cron margin counts postgres-memory-cron itself, its
  activity guard needs a role an agent does not have, and `railway config apply` carries the project's drift). On
  2026-12-16 the limit went 2 → 8 GB for the EDGE algo build (the user: "B lalu A / once done kembalikan ke awal") through
  the Railway API's per-service limit, which scaled the running Postgres without a restart.
- **To do:** the script sets the limit with the per-service call, reads the limit and `pg_postmaster_start_time` back, and
  applies nothing else; the restart guards only if a restart is seen; AGENTS.md "Postgres memory after large updates" and
  `apps/postgres-memory-cron/README.md` say so.
- **Owner:** the session that changes the limit next. **Trigger:** the next limit change (the user's own), before it runs.

## LOOK-CHECK-INVENTORY — Look check: Broker inventory items that follow the export (ERRORS M773; found 2026-12-15)

- **What:** `verification/terminal_api/terminal_look/look_check11.mjs` fails "the rule's 5 chips" and "Keep fades the A"
  of the right panel's Broker inventory on BBRI's rows read on 2026-12-15 (6 chips), on today's code and on the code of
  2026-12-14 alike; the page is not shown to be wrong.
- **To do:** confirm the suspected cause (the panel keeps the brokers of each view the check passed through), then make
  the two items count the rule's brokers of the measured view instead of a fixed 5.
- **Owner:** the next change of the Terminal's right panel or of the look check. **Trigger:** that change, or the user's
  go to fix the check alone. Until then a run of the look check reports these two items as known (M773), never as passed.

## STANDIN-RULES — Test stand-ins of terminal-api take the service's own rules (ERRORS M777; found 2026-12-16)

- **What:** `apps/edge-bff/tests/e2e_people.py` `FakeTerminalApi` (the browser tests' stand-in of terminal-api) writes
  some of the service's answers by hand; its intraday lock kept the rule terminal-api dropped in `08d58a68`, so no
  browser test saw what a capped plan really gets. The lock decision now uses terminal-api's own `caps.dataset_ok`; the
  shape of the answers (the lock object, the cut entry, the quota refusals) is still written by hand.
- **To do:** give terminal-api's bundle route small functions for those answers (the lock, the cut entry) and call them
  from the stand-in, as it already calls `entitlements.parse_capabilities`, `refcut.build` and `cut.build`; a test that
  fails when the stand-in answers a field the route does not.
- **Owner:** the next change of terminal-api's `/bundle` answer or of the stand-in. **Trigger:** that change, or the
  user's go to do it alone. It changes terminal-api (a deploy for both sites), so it is not done inside a page change.

## SCREENER-SMOKE-CI — the Screener's main smoke up to date and in CI (ERRORS M728; found 2026-12-15)

- What: `apps/edge-bff/screener/tests/smoke/smoke.mjs` fails 11 functional steps on the branch and on `51ae001c`
  alike; no workflow runs it, so its expectations drifted from the page.
- To do: read each failed step against the page (a page defect is fixed, an outdated expectation updated with the
  decision it follows), then run the smoke in a workflow (as `backtest-page-smoke.yml` runs `c_p1s_plan_refused_cache.mjs`).
- Owner: the agent of the next Screener page change; trigger: that change, or the user's go. Asked with the EXEC-MCAP
  check round report (MC23's neighbour: suites no workflow runs).

## SECTOR-WINDOWS-390 — Sector windows: whole rows at 390 px (ERRORS M727; found 2026-12-15 by the EXEC-MCAP check round, finding `agents_20261215-mcap/E-02`)

- What: at 390x844 the pair list of the Pair matrix window (`pmM`, `.xv-lb`) cuts its last visible row by 4 px
  (UI_TABLES_LAYOUT rule T2); 1440 and 900 pass. The look check measures T2 at 1440 only.
- To do: `apps/edge-bff/sector/src/xv.ts` `fitRows` for the stacked list, and a 390 step for every window of
  `tests/look/windows.mjs` XW-2/3 (the general class: a layout rule checked at one size).
- Owner: the agent of the next Sector page change. Trigger: the next change of `apps/edge-bff/sector`, or the user's go
  (not part of EXEC-MCAP: the cut is the same on the traded-value basis).

## RADAR — halaman Radar untuk library screener S1-S8 (desain disetujui 2026-11-12 s.d. 2026-11-14; rancangan, belum "go")

**Kata user:** "saya mau screener ini dijadikan page baru" (2026-11-12); "Sekarang kita akan fokus ke S1 sampai S7 tadi.
Saya akan nampilkan HTML untuk kita integrasikan ke front ke back-end. Bisa rancang atau desain terlebih dahulu karena
saya aware S1 dan S7 belum dibuild" (2026-11-14, dengan prototipe `index-r9.html`: papan kanban per filter dan halaman
detail filter). Kartu dan hitungan: `SCREENER_LIBRARY.md`.

- **Keputusan library (2026-11-12/13; belum tertulis di `SCREENER_LIBRARY.md`, ditulis saat eksekusi):**
  - Gerbang likuiditas bawaan "Luas" (buang 50% total beli 5 sesi terkecil), "Likuid" sebagai pilihan: "Ok pilihan A".
  - S1: syarat net asing 5 sesi ≥ 5% dari total beli 5 sesi: "1 ok pakai 5%".
  - S2 tetap kartu sendiri (peringkat Δ antar saham): "S2 ok A".
  - S3 dibandingkan di dalam 5 kelompok jumlah pembeli net (k), minimal 10 broker sementara: "S3 ok pakai kelompok".
  - S4 dan S5 ditunda: "S4 skip dulu", "S5 skip dulu".
  - S6: riwayat 252 sesi boleh melompati jeda ("A1 ok"); saham tanpa riwayat setahun hanya dibuang dari V2/V2Δ
    ("B1 ok"); S6 = V1 + V2 sebagai paket tetap ("V1 dan V2 adalah filter sendiri"; "1 benar").
  - S6Δ: satu kartu yang dibangun dari hasil S6 dengan pilihan V1Δ, V2Δ atau keduanya ("2 pilih A satu kartu").
- **Keputusan halaman (2026-11-14, atas klarifikasi R9):**
  - Kolom S1, S2, S3, S6, S6Δ, S7, S8; nama halaman tetap "Radar" ("A1 S8 ikut, dan halaman tetap bernama Radar").
  - Nama kartu bahasa Inggris (Heavy foreign accumulation, Strengthening foreign flow, Concentrated net buying, Foreign
    accumulation (5D), Foreign accumulation strengthening, Institutions in retail out, One-day foreign buying spike): "OK".
  - Pilihan Index/Group (`Stock_List`) adalah saringan tampilan atas hasil, bawaan Semua; persentil antar saham S2/S3
    tetap pada seluruh saham yang lolos gerbang: "B3 OK".
  - Kontrol likuiditas = Luas / Likuid dengan batas Rupiah hari itu sebagai keterangan: "B4 OK".
  - Tombol tingkat Longgar / Standar / Ketat, bawaan Standar: "B5 OK".
  - Pill tanggal data per sumber (harga, broker) menggantikan pill intraday; hasil pada tanggal yang dimiliki semua
    sumber: "B6 OK".
  - Kolom "Score" diganti ukuran urut milik tiap filter, tanpa skor gabungan: "C7 OK".
  - Kondisi A-D dan near miss seperti R9: "C8 as is tidak dirubah". Bacaan AI: syarat 5% tidak ditambahkan ke S2.
  - Ringkasan backtest dihapus: "C9 hapus dulu".
  - Follow tetap "Coming soon": "C10 ... nothing to do anything about it".
  - Tanpa ekspor CSV; Open in Terminal tanpa indikator padanan; peringatan baca per filter, penanda pencilan/aksi
    korporasi dan tata letak ponsel ditambahkan: "D11 ... Yang lain sudah OK".
- **Keputusan tampilan atas R10 (2026-11-14):** desain final = `verification/radar/index-r10.html` ("Versi final yang
  dipakai adalah R10 yang terakhir ya"); spesifikasi untuk pembangun front end: `verification/radar/RADAR_PAGE_SPEC.md`.
  - Ikon Radar di rail kiri EDGE setelah Screener: "Untuk icon sudah oke".
  - Garis harga 20 sesi di setiap kartu; tanpa blok "Why it is here" di pratinjau; titik terakhir sparkline kolom
    hitam; pilihan terpilih isi hitam teks putih ("kembalikan jadi hitam ya ... boleh dibuat fillnya hitam, teksnya putih?").
  - Halaman ini menu admin (pemilik); aturan filter boleh terlihat; versi pengguna biasa dibuat terpisah nanti: "tidak
    usah for now. Ini adalah menu admin (which owner) nanti kita buat lagi saja khusus untuk user normal."
  - Tinggi kolom mengikuti jumlah saham: "tinggi kotaknya itu menyesuaikan jumlah saham yang muncul di suatu filter".
  - Jumlah saham ditampilkan sebagai titik per saham (opsi 8 dari `verification/radar/radar_count_options.html`): "Opsi 8".
  - Jalur data: halaman membaca file harian yang ditulis publisher, bukan query per permintaan: "2. Ok".
- **Masih terbuka:**
  - ~~Ambang V1Δ dan V2Δ S6Δ~~: diputuskan 2026-11-14 ("1A", sesudah melihat hasil 20 tanggal di dev: V1Δ 10,4 / 18,2 /
    28,6, V2Δ 32,1 / 59,3 / 77,6, `verification/radar/DEV_RUN.md`): tetap 12 / 20 / 35 dan 40 / 65 / 90. Label
    "provisional" di dev dihapus lewat migrasi 004 setelah go (EXEC-RADAR).
  - ~~Ukuran urut S6 dan S7~~: diputuskan 2026-11-14 (D3 "ok"): S6 rasio asing, S7 FL34 sekarang, S8 z robust.
  - Rencana implementasi lengkap: `EXEC.md` EXEC-RADAR (ditulis 2026-11-14; D1-D7 dijawab 2026-11-14; menunggu go).
- **Data yang dibutuhkan:** tabel ukuran harian per saham untuk semua filter (juga membuka S7 V2/V2Δ, library 12.3 #6),
  backfill ≥ 250 sesi ditambah baseline 252 (update besar: restart Postgres sesudahnya), job harian setelah data broker,
  pendaftaran katalog, aplikasi halaman baru di frame EDGE seperti Screener.

## BACKTEST-REVAMP — tampilan Backtest mengikuti desain user, dan indikator Flow Terminal masuk Backtest (disetujui sebagai arah 2026-11-15; belum "go")

**Kata user, 2026-11-15:** "Hanya halaman backtest saja kita revive." Lalu, dengan file desain
`backtest-standalone.html` (unggahan user, 774.557 byte, dibuat di atas salinan statis halaman Backtest dari `main`
`bf2381d`): "terlampir untuk backtest HTML yang akan kita jadikan desain untuk front-end di bagian backtest ... coba kamu
cek di terminal mana indikator yang belum ada di backtest, karna kita juga akan tambahkan itu on this instance as well."

**Hasil pemeriksaan, 2026-11-15** (kode `main` `fff296a7`; edge-bff live `5b8f85b1` SUCCESS; halaman Backtest tidak berubah
sejak `bf2381d`, jadi salinan asli = halaman live kecuali datanya; uji di Chromium 1440 px dan 390 px, terang dan gelap):
- Desain = salinan asli + 6 blok CSS baru (Builder v2, Signals v3/v4, EDGE Design Spec v1 type A, jendela kondisi,
  header) + perubahan pada bundel JS hasil build (43 tempat, ~42 ribu karakter) + katalog `window.CWDATA` (178 baris,
  diambil dari Screener) + 2 skrip kecil. Desain dibuat pada kode hasil build, bukan sumber TypeScript, jadi eksekusi =
  menulis ulang di `apps/edge-bff/backtest/src` (markup `index.html`, `styles/backtest.css`, perender).
- Fungsi yang diuji jalan tanpa error: Run (single dan portfolio), tab hasil, jendela "Add a condition" (cari, Esc),
  tab builder Universe/Entry/Exit/Sizing/Costs, pemilih saham portfolio (PF7: combobox + filter Sector), tema gelap.
- Jendela kondisi: 53 indikator registry punya 332 pilihan kondisi, 230 bisa dijalankan mesin sekarang; 102 tidak
  (`between` 37, `rising` 11, `% distance` 27, `vs MA` 10, `band position` 9, lainnya 8) dan tidak bisa dipilih. 125
  baris lain (candlestick 20, flow FL 48+3, fundamental 32, teknikal Screener 21) diberi label "Not in backtest yet".
- Temuan tampilan: geser horizontal 58 px di ponsel hilang (asli: 58 px); di ponsel builder menutupi hasil sampai
  disembunyikan, lalu kartu statistik terpotong di kanan; tombol tema disembunyikan dan halaman tidak membaca tema EDGE
  (`edge-auth-monitor-theme`); di gelap kenop sakelar putih di atas lintasan terang; header kiri (`xsHd`) diisi skrip yang
  menyalin teks elemen tersembunyi; label "Search 53 indicators" padahal jendela berisi 192 baris; catatan sumber data
  ("Published data · long-only") disembunyikan.
- Indikator Terminal yang belum ada di Backtest: teknikal tidak ada (53 sama; Terminal hanya menyembunyikan I37, I41 dari
  menunya); Flow FL01-FL52 semuanya belum (menu Terminal menampilkan 49, FL07/FL35/FL36 disembunyikan). Backtest hanya
  punya 3 kondisi flow sendiri (fnet, broker, top5). Rumusnya ada di `terminal/src/calc/flow.ts`, murni dan dibuat untuk
  dipakai bersama. Yang perlu disiapkan: 9 indikator butuh jumlah transaksi `bf`/`sf` (FL01, FL02, FL04, FL05, FL06,
  FL08, FL09, FL10, FL33) yang sudah diterbitkan publisher tetapi tidak dibaca `backtest/src/core/datafile.ts`
  `brokerRows`; FL31 butuh baris insider dari file events. Risiko look-ahead (memilih broker dengan data sampai hari
  terakhir): FL51 (`loadersTable`, akhir = candle terakhir), FL23/FL52 bawaan (`defaultInventoryBrokers`, 20 sesi
  terakhir), anchored dengan cakupan Top-N (`frozen`: FL18, FL19, FL20, FL44, FL45). Persentil (`percentile`) hanya
  memakai data sebelum t, aman. Audit lengkap tiap FL untuk look-ahead belum dibuat.

**Keputusan user, 2026-11-15:** "1 setuju, 2a": (1) desain ini menggantikan `backtest.html` sebagai acuan 1:1
(CONTRACT.md bagian 10 dan tes pembanding visual dipindah ke desain ini); (2a) temuan tampilan di atas diperbaiki saat
eksekusi (builder di ponsel bisa ditutup, tema mengikuti tema EDGE `edge-auth-monitor-theme`, kontras sakelar gelap,
label pencarian, catatan sumber data kembali, header kiri dibangun di sumber, bukan skrip penyalin teks).

**Pemeriksaan lanjutan, 2026-11-15 (akar masalah kondisi yang belum bisa dijalankan):** mesin Backtest hanya menerima
tiga jenis kondisi (`conditions.ts` 19-21, 251-254: indicator `lhs op rhs` dengan gt/lt/crosses, price_action, flow);
Screener punya tata bahasa kondisi yang lebih luas (VALUE/STATE/EVENT atas `screener/src/core/transforms.ts`:
pct_distance, band_position, rising, vs average, between, percentile, z-score, dan pola) yang dihitung atas seluruh
riwayat lalu dinilai di satu hari (`evaluate.ts`). 20 pola candlestick sudah ada di inti Backtest
(`backtest/src/core/candles.ts`, keputusan 2A 2026-11-07 "dipakai Screener dan nanti Backtest") tetapi belum dibuka
sebagai jenis kondisi. Baris "Not in backtest yet" per akar masalah: tata bahasa kondisi (102 pilihan + 20 candlestick +
15 teknikal Screener), aliran broker (51, sama dengan pertanyaan 3), data belum ada (32 fundamental, KSEI, konstituen
indeks, papan, notasi khusus), indikator belum di registry (Ichimoku 2), lintas saham (RS rank 1).

**Keputusan user, 2026-11-15 (lanjutan):** "Saya sebenarnya tidak terlalu important untuk rilis dalam waktu dekat front
end. Kita bisa bereskan saja dulu kondisi back end. Setuju untuk usulanmu Usulan perbaikan: satu bahasa kondisi bersama
(permanen)". Tentang look-ahead: "seharusnya tidak terjadi ... Jika berlaku untuk seluruh indikator, maka ini perlu
diperbaiki." Dan: "Kalau A B C D mau di rilis bersama, tapi tidak ada lookahead bias, apa yang mesti kita buat?" Jadi:
back end lebih dulu, tampilan menyusul; satu tata bahasa kondisi bersama (permanen) disetujui; indikator Flow A-D
dirilis bersama dengan syarat tanpa look-ahead.

**Uji look-ahead, 2026-11-15** (ERRORS M448; uji potong data atas data BBCA dev): bersih 53 indikator, 8 operator pola
harga, 20 candlestick, 17 transform Screener, 44 dari 52 Flow; look-ahead hanya FL18, FL19, FL20, FL23, FL44, FL45,
FL51, FL52 (524 variasi parameter), semuanya karena pemilihan broker otomatis sampai candle terakhir. Di luar rumus:
FL31 (insider bertanggal transaksi, bukan pengumuman), FL34 (klasifikasi broker sekarang dipakai untuk semua tanggal),
ambang bawaan halaman (`regMedian`, median seluruh riwayat), serta yang sudah diperingatkan (survivorship K6, harga
campuran K4).

**Keputusan user, 2026-11-15:** "FL31 skip saja dulu karna kita belum ada data insider." FL31 tidak masuk Backtest
pada rilis ini (tetap berlabel "Not in backtest yet"); dibuka lagi bila data insider dengan tanggal tersedia ada.

**Keputusan user, 2026-11-15:** "Kelompok 1 di drop saja, tapi kelompok 2 dan 3 di retain, dan harus disiapkan
workaround supaya tidak ada luka head bias." Jadi: FL18, FL19, FL20, FL44, FL45 (kelompok broker beku) tidak masuk
Backtest; FL23, FL52 (broker bawaan 20 sesi) dan FL51 (Loaders) masuk dengan versi titik-waktu (pemilihan broker pada
hari t hanya dari data sampai t).

**Prototipe dan ukuran, 2026-11-15** (scratchpad, bukan kode repo; data BBRI dev: 243.810 baris broker 2016-2026, 111
broker, 2.140 bar harga): FL23 titik-waktu (top 3 pembeli bersih 20 sesi sampai t; nilai = posisi kumulatif kelompok) dan
FL51 titik-waktu (top 3 penambah lot dari awal sampai t; nilai = harga beli rata-rata dan jarak close) lolos uji potong
data (5 titik potong). Waktu hitung per saham: jumlah harian per broker 27 ms + FL23 20 ms + FL51 20 ms = 68 ms (Xeon
2,1 GHz, sandbox), tanpa unduhan tambahan (file broker yang sama dengan kondisi flow sekarang). Rujukan run dev
2026-10-27 (`apps/backtest-worker/README.md`): single dengan flow 1,31 s dingin / 0,45-0,58 s hangat; portofolio 12
saham terbesar 7,05 s / 5,5 s. FL52 = rumus FL23 kumulatif di grafik harga (`calc/flow.ts:852-853`), jadi sebagai
kondisi backtest identik dengan FL23.

**Keputusan user, 2026-11-15 (menggantikan "kelompok 1 di drop"):** "Terminal jangan disentuh. Kit ainclude saja untuk
seluruh indikator D, tapi artinya A-C dihitung berbeda dengan D kan? Arahnya adalah eksklutivitas, indikator D ini akan
hanya avail untuk admin saja." Jadi: Terminal (`apps/edge-bff/terminal/`, termasuk `src/calc/flow.ts`) tidak diubah; kedelapan
indikator D (FL18, FL19, FL20, FL23, FL44, FL45, FL51, FL52) masuk Backtest dalam versi titik-waktu yang tinggal di inti
Backtest; indikator D hanya tersedia untuk admin, ditegakkan di back end (worker menolak tanpa hak), bukan hanya
disembunyikan di halaman.

**Prototipe kelompok 1, 2026-11-15** (scratchpad; BBRI dev): FL18, FL19, FL20, FL44, FL45 titik-waktu (top 3 pembeli
bersih dari anchor sampai t; FL19 berjalan ulang saat kelompok berganti, 181 kali dalam 2.140 bar) lolos uji potong data;
kelimanya 27 ms. Kedelapan D bersama-sama sekitar 95 ms per saham (termasuk jumlah harian 27 ms).

**Catatan teknis:** EDGE belum punya peran; satu owner (`EDGE_OWNER`), Radar disebut "admin page" karena hanya owner
yang ada (`apps/edge-bff/app/radar.py:1`). Hak admin untuk indikator D butuh mekanisme hak akses (edge-bff mengirim hak
ke worker, worker menolak D tanpa hak, katalog menandai D) yang juga dipakai EDGE-MULTIUSER nanti.

**Keputusan user, 2026-11-15:** "1C / 2 OK / 3 OK prepare saja dulu, agar nanti persiapan multiuser tidak perlu tweak
arsitektur backtest terlalu banyak." Jadi: (1C) titik awal pemilihan broker FL51 dan anchor FL18, FL19, FL20, FL44, FL45
adalah tanggal yang ditetapkan admin; (2) FL52 tidak menjadi kondisi tersendiri di Backtest, FL23 saja (rumus sama); (3)
mekanisme hak akses disiapkan sekarang (edge-bff menentukan hak sesi, mengirimnya ke worker, worker menolak D tanpa hak,
katalog menandai D), dengan owner = admin sampai EDGE-MULTIUSER.

**Jawaban konfirmasi user, 2026-11-15:** "1A / 2 OK / 3 OK / 4 OK / 5 tidak apa2, leave as is untuk klasifikasinya karena
tidak ada perubahan. / 7B". Jadi: (1A) tanggal awal FL51 dan anchor FL18, FL19, FL20, FL44, FL45 wajib diisi admin; tanpa
itu permintaan ditolak; (2) internal Screener boleh diubah untuk tata bahasa bersama (Terminal tetap tidak); (3) uji
look-ahead menjadi gerbang CI wajib; (4) hasil yang memakai kondisi Flow dan periodenya mencakup 2016-2020 diberi
peringatan data broker tidak lengkap; (5) FL34 memakai klasifikasi `IDX_Broker_Profile` apa adanya untuk semua tanggal
(user: klasifikasi tidak berubah; dicatat sebagai batasan yang diterima di ERRORS M448); (7B) dokumen dan kode digabung
ke `main` bersama, lewat PR di Gerbang 2.

**Cara kerja yang disetujui user, 2026-11-15:** "use a workflow — user secara eksplisit mengizinkan orkestrasi
multi-agent untuk BACKTEST-REVAMP." Roadmap empat tahap: A (review rancangan, agent 1-4) lalu draft EXEC-BACKTEST-REVAMP;
B (review rencana, agent 5-8) lalu revisi EXEC dan Gerbang 1 (berhenti, tunggu "go"); eksekusi back end; C (code review
adversarial, agent 9) lalu Gerbang 2 (persetujuan PR, merge, deploy); D (port tampilan, agent 10) lalu Gerbang 3. Subagent
opus effort medium (user 2026-11-15: "Ganti saja jadi opus 5.5 medium ya untuk subagentsnya"), read-only, paling
banyak 4 paralel; prompt dari file user `111.txt` (Bagian Umum + Agent 1-10); laporan
subagent diverifikasi ulang sebelum dipakai.

**Tahap A selesai, 2026-11-15** (workflow `wf_44e981c7-788`, 4 agent opus medium, read-only; laporan di scratchpad sesi
`stageA/r0-r3.md`; setiap temuan dipakai di bawah diverifikasi ulang oleh main agent dengan kode, query pgweb atau run):
- Agent 1 (look-ahead, independen): 53 indikator (default + parameter pendek, panjang, ekstrem), kondisi inti, 20 candle,
  transform Screener, rank dan likuiditas bersih pada BBCA, ALKA, BTEK, IHSG; Flow: tepat 8 bocor (sama dengan M448); uji
  tingkat mesin (5 permintaan × 4 titik potong) bersih, diulang main agent: 0 beda selain `period_end` di hari potong.
  Baru: harga yang disesuaikan mundur adalah look-ahead dan peringatannya hanya saat melewati 2026-09-12; PBSA dimuat
  ulang setelah batas (ERRORS M449).
- Agent 2 (makna titik-waktu D): FL18/19/20/44/45 dengan re-rank harian layak (lompatan nyata, persilangan palsu 0-6 dari
  59-156; di hari terakhir sama persis dengan Terminal). FL23 titik-waktu "top 3 pembeli 20 sesi sampai t, posisi
  kumulatif" tidak layak sebagai sinyal: kelompok berganti 32-35% hari, lompatan 25-36× aliran harian, perubahan 20 sesi
  > 0 pada 100% hari (diulang main agent pada BBRI dan ACES). Koreksi main agent: broker bawaan FL23 di registry adalah
  `auto_c` (2 pembeli + 1 penjual dari awal sampai candle terakhir, `flow.ts` `autoInventoryBrokers`), bukan "top 3 pembeli
  20 sesi" (itu FL52, `defaultInventoryBrokers`); penjelasan ke user sebelumnya keliru. Juga: anchor yang salah format
  diam-diam menjadi candle pertama (`flow.ts:389-393`), broker tak dikenal digambar 0 (`flow.ts:609`), FL23 me-ranking di
  semua papan tetapi menjumlah di papan terpilih, Nego/Cash merusak VWAP, broker yang berhenti tetap di kelompok.
- Agent 3 (tata bahasa bersama): layak untuk kondisi per saham non-flow (`conditionSignal` cocok dengan `evaluate()` di
  setiap bar); impor dari inti Backtest ke Screener membuat siklus modul yang mematikan screener-worker saat start
  (diulang main agent: `ReferenceError ... SCREENER_REGISTRY`); bentuk lineage runtuh untuk jenis baru (M452); versi mesin
  tidak meng-hash subfolder; Donchian di Backtest tidak pernah terpicu (M451); perbedaan makna EVENT within vs jendela
  masuk, bar 0, NA vs INDICATOR_OUTPUT_EMPTY, sisi "price" = volume; atribut universe, return_rank, rank lintas saham dan
  flow Screener (jendela 60 sesi) belum bisa per hari tanpa look-ahead.
- Agent 4 (data Flow): premis BBCA keliru (penurunan 2024-2026 nyata, tanpa aksi korporasi); rights issue: lot broker
  skala asli, harga disesuaikan (COCO 1,82× sebelum ex-date, diulang main agent; 12 kejadian 1,26-19,5×); PBSA patah
  skala 2026-09-01; PSSI lot pecahan; `gap_bars`/`unmatched_rows` tak pernah ditampilkan; `bf`/`sf` belum dibaca (M450).
- Ditolak: Agent 2 F10 (lompatan garis Flow sebagai stop): stop dan trailing hanya boleh indikator overlay registry
  (`engine.ts:111-119`, CONTRACT bagian 3), jadi tidak berlaku.
- Operasional: memori Postgres 1,84-1,99 GB dari batas 2,0 GB sejak 15:00 UTC (sebelum agent membaca); skrip restart
  butuh Railway CLI yang tidak ada di sesi ini; dilaporkan ke user di Gerbang 1.

**Tahap B selesai, 2026-11-15** (workflow `wf_066acb26-8c2`, agent 5-8 opus medium, read-only; laporan di scratchpad sesi
`stageB/r0-r3.md`; temuan dipakai setelah diverifikasi main agent):
- Agent 5 (keamanan hak): halaman menghitung kondisi di browser dan asetnya terbuka tanpa sesi (live 200; M456), jadi D harus
  hanya di worker; rute edge-bff memakai `settings.owner` konstan (`backtest.py:1249`); /signals meneruskan badan user, jadi
  hak bisa dipalsukan tanpa amplop `{request, context}`; akses harus diperiksa di resolusi seri (kedalaman mana pun); Screener
  sudah menawarkan versinya sendiri dari FL18/19/20/23/44/45 ke semua sesi (K8).
- Agent 6 (performa): klaim 95 ms berlaku di setelan bawaan; top 20 = 291 ms per saham dan FL19 kuadratik; A-C 29 ms median per
  indikator, sampai 401 ms; grid 25 sel menghitung ulang seri baru tanpa memo; batas memori live worker 1 GB tak tercatat, di
  bawah puncak 1,31 GB (M455); biaya Railway ±USD 0,07-1,2 per 1.000 run; bangun dari tidur 3-15 detik.
- Agent 7 (statistik): rumus PSR/DSR benar; percobaan dihitung per lini sehingga pencarian lintas saham/indikator lolos dari
  DSR; OOS hanya pemisahan laporan; tanpa batas minimal transaksi; SURVIVORSHIP hanya portofolio; anchor yang dipilih admin
  adalah hindsight yang tidak terdeteksi uji potong data (M457).
- Agent 8 (kesesuaian rencana): urutan deploy draft mematikan semua backtest (worker lama menolak `context.rights`); versi
  tidak mencakup `calc/flow.ts`/`flowRegistry.json` (M453); CI tidak menahan deploy (M455); peringatan 2016-2020 salah
  diikat ke `gap_bars`; K1-K7 tanpa konteks; opsi K3(b)/K4(b)/K5(b)/K2 tanpa langkah; K2 tanpa opsi `auto_c` titik-waktu;
  penolakan belum empat bagian; A-C = 43 (bukan 44); cacat baru belum di ERRORS (M453-M457 dicatat).
- Tidak dipakai apa adanya: Agent 7 F1 "keluarkan ticker dari lineage" (membalik keputusan K3/PF4 di CONTRACT); diganti opsi
  K6 hitungan pencarian per owner. Agent 7 F9 (Monte Carlo menganggap transaksi independen): SUSPECTED, ditunda (belum diukur
  pada D). Agent 6 F6 (latensi bangun): hanya dokumen.
- EXEC-BACKTEST-REVAMP direvisi (revisi 2): D pindah ke `apps/backtest-worker/src/pit/`; owner dan hak dari sesi; amplop
  `{request, context}` untuk semua panggilan worker; worker dulu, edge-bff kemudian, rollback terbalik; memo seri dan satu
  lintasan untuk anchored D; anggaran flow per job; peringatan statistik; K1-K11 ditulis ulang dengan konteks dan dampak.

**Jawaban user di Gerbang 1, 2026-11-15:** "K9 B / yg lain ok": K9 (b) batas memori worker tetap 1 GB dengan isi job dibatasi;
K1-K8, K10, K11 mengikuti saran (rincian di `EXEC.md` EXEC-BACKTEST-REVAMP, "Jawaban user di Gerbang 1"). K8 dibaca (b)
(eksklusif admin juga di Screener) dari kata user "eksklutivitas, indikator D ini akan hanya avail untuk admin saja".

**Konfirmasi user, 2026-11-15:** "1B. done restart coba cek": K8 (b) dikonfirmasi (tabel hak yang sama juga untuk Screener);
Postgres di-restart user lewat Telegram (dibaca ulang: `pg_postmaster_start_time` 18:58:27 UTC, memori 2,0 → 0,09 GB pukul 19:00
UTC).

**"Go" user, 2026-11-15:** "Go". Eksekusi back end dipindah ke `EXEC.md` EXEC-BACKTEST-REVAMP (P0-P8, di branch; merge dan
deploy menunggu Gerbang 2).

## LEADERBOARD — 12 tabel peringkat (6 teknikal, 6 flow) (masuk to-do list 2026-11-14)

**Kata user, 2026-11-14:** "Ini semua dimasukkan ke to-do list ya. Jadi goal dari yang saya minta adalah nanti akan
dibuatkan page di mana saya akan minta ke kamu rekapan, kira-kira detail page-nya seperti apa." Spesifikasi:
[`LEADERBOARD_SPEC.md`](LEADERBOARD_SPEC.md). Diputuskan: F6 = Institusi vs Ritel ("F6 boleh institusi vs ritel",
2026-11-13). Terbuka: halaman (sendiri atau digabung), tanggal data, gerbang, slot T6, sudut tambahan (bagian 4 spesifikasi).

## ROTATION-MAP — halaman rotasi sektor dan panel Analisis Sektor (masuk to-do list 2026-11-14)

**Kata user:** "Ini akan menjadi page sendiri di luar screener yang tadi kita buat" (2026-11-13); "Ini semua dimasukkan
ke to-do list ya" (2026-11-14). Spesifikasi dan semua keputusan (lensa Harga / Breadth / Arus asing, median, pembanding
pasar sama bobot, excess return, sumbu asing nol mutlak, toggle median sektor/pasar, bawaan 60D): [`ROTATION_SPEC.md`](ROTATION_SPEC.md).
Terbuka: anggota minimum kelompok, kelompok Indeks/Grup dari `Stock_List` (bagian 8 spesifikasi).

## SCREENER-FLOW-FROM-TERMINAL — preset bandar aktif dan screener flow dari indikator Terminal (disetujui sebagai arah, 2026-11-06)

**Kata user, 2026-11-06:** "Iya, maksud saya screener-screener di bagian bandar tersebut semuanya menggunakan
variabel-variabel atau indikator-indikator yang ada di terminal. Goalnya adalah setelah dari sini kita mau aktivasi
semua yang berkaitan dengan bandar dan kita mau tambah screener-screener yang bersifat flow dari terminal."
Sebelumnya (EXEC-TERMINAL-IND-EDIT, 2026-11-05): "kita beresin dulu terminal. once indikator terminal beserta
parameter2nya done, baru kita translate it to screener agar tidak double work" dan "Ok untuk screener dan backtest bisa
dijalakan sekaligus setelah fase terminal selesai." Fase Terminal itu dirilis 2026-11-06 (`main` `b1ac95a0`). Ini
persetujuan arah dan rencana, belum "go" eksekusi.

- **Kode sekarang (diperiksa 2026-11-06, `main` `419d8867`):**
  - Screener: 22 metrik flow dengan definisi lama (penomoran FL01-FL20 laporan audit, bukan nomor Terminal), tanpa kode
    hitung (`flowmetrics.ts` belum ada, `screener/src/core/metrics.ts:131`); publisher hanya menerbitkan xsection
    `price` dan `actions` (`publisher.py:269`); worker `flow_data: null` (`screener-worker/src/snapshot.ts:258`). Delapan
    preset bandar/flow (bigacc, silent, bavg, follow, freq, fstreak, qflow, vacc) tidak tersedia.
  - Terminal: 48 indikator flow FL01-FL48 (`terminal/src/data/flowRegistry.json`; FL07, FL35, FL36 disembunyikan dari
    menu), dihitung oleh modul murni `terminal/src/calc/flow.ts`, yang dirancang agar Screener dan Backtest memakai
    hitungan yang sama dari baris broker (`flow.ts:11-13`).
- **Arah:** metrik flow Screener diganti dengan indikator Terminal (nama, nomor, parameter dan rumus sama, dihitung oleh
  `calc/flow.ts`); preset bandar dipetakan ke indikator Terminal; indikator flow Terminal lain ditambahkan sebagai
  pilihan filter.
- **Pertanyaan terbuka:** lihat jawaban AI 2026-11-06 (cara data broker sampai ke Screener, cakupan indikator,
  pemetaan Broker Follow, Backtest ikut atau tidak, ambang bandar).

## Anggaran reasoning dan penyajian — persetujuan target, audit dahulu

**Persetujuan target, 2026-10-19 (kata user):** "Saya setuju terkait reasoning 48, penyajian 48k"

**Permintaan lanjutan (kata user):** "Untuk point 1-3 boleh di cek sekali lagi apakah kodenya memang belum demikian?"

Target terbaru: kapasitas reasoning 48.000 token dan penyajian 48.000 token. Ini menggantikan angka usulan
sebelumnya; bukan perubahan konfigurasi yang sudah dijalankan. Apabila kedua komponen dibatasi dalam satu
panggilan, plafon gabungannya perlu menampung 96.000 token; pembagian angka terpisah tidak boleh diklaim
didukung semua model sebelum kontrak provider dan jalur implementasinya diverifikasi. Bila dipisah menjadi
beberapa panggilan, tiap panggilan masih memiliki kontrak output/reasoning sendiri. Pemakaian maksimum tidak
wajib dihabiskan. Model/level pilihan user tidak boleh diturunkan diam-diam.

Audit poin 1–3 terhadap source deployment Orc `5679bd5`, deployment SUCCESS `4138d8bd`:

1. **Batas dan level belum sesuai target.** Konfigurasi output total masih 24.000 per panggilan; MiMo On masih
   dibatasi 12.000 di `model_choices.py`, Qwen On memakai `reasoning.max_tokens=8000`. Timeout fastlane 90 detik
   dan penurunan Low/Off setelah timeout/output kosong pada batas masih ada; model berlevel juga menjadi Low
   setelah respons pertama fastlane. Target 48.000/48.000 dan penghapusan penurunan itu belum diimplementasikan.
2. **Penyimpanan hasil sebagian sudah ada, bukan fitur dari nol.** Sandbox mencatat eksekusi dan menyalin output
   sebelum model membacanya (`sessions.py`). Orc melacak hasil selama loop (`_track_results`), tetapi menyalin
   released output/kode ke penyimpanan percakapan melalui `_store_results` dan menyimpan run memory melalui
   `_save_memory` setelah loop/finalisasi kembali, termasuk jalur kegagalan yang tertangani. Ini bukan checkpoint
   penuh setiap langkah yang menjamin kelanjutan setelah proses Orc mati.
3. **Jatah baru dan perbaikan jawaban sebagian sudah ada.** Tiap panggilan memperoleh cap baru lewat `_payload`;
   `_request_structured_final`, `_echo_draft`, dan `_reject_final` sudah meminta final/perbaikan dengan konteks
   yang tersedia. Belum ada anggaran penyajian 48.000 terpisah, cadangan token jawaban yang dijamin, atau dua
   tahap reasoning/penyajian yang selalu dipaksakan. Jangan menambah panggilan final bila hasil normal sudah sah.

Mekanisme table directives/value references sudah aktif; ini tetap dipertahankan, bukan pekerjaan baru.
Open details: pemetaan batas reasoning yang benar-benar didukung per model/provider, jatah satu versus beberapa
panggilan, timeout dan retry, serta validasi bahwa keluaran terpotong tidak dinyatakan selesai. Angka token tidak
menjamin analisis sudah tuntas. Status: **target disetujui, audit desain; belum ada perintah eksekusi kode/deploy**.

### Implementation plan berdasarkan audit menyeluruh, 2026-10-19

User meminta audit dan plan: "lakukan pengecekan secara menyeluruh terkait orc dan dependensinya. dan buat
implementation plan. berdasarkan yang sudah di agree diatas. konfirmasi dulu", lalu "Ok" setelah ruang lingkup
inspeksi/rencana tanpa perubahan aplikasi dijelaskan. Ini otorisasi menyusun plan, bukan go deployment.
Bukti: `verification/orc_token_budget/README.md`, `INFRA_INSPECTION.json`, dan `CONFIG_AND_DATABASE.json`.
Commit catatan target `cf82949` sudah dipush setelah user menjawab "Ya, push dokumentasi".

#### A. Kontrak hasil dan gate kemampuan provider

1. Sasaran tetap 48.000 token reasoning dan 48.000 kapasitas output non-reasoning, termasuk struktur jawaban dan
   instruksi tool yang dihasilkan model. Token input di luar ini. Tabel yang dibangun backend bukan generasi
   sel-sel oleh model. Angka merupakan plafon kapasitas, bukan kewajiban pemakaian atau bukti pekerjaan tuntas.
2. **G0 sebelum mengaktifkan anggaran baru:** bangun matriks dari model/endpoint OpenRouter yang eligible pada
   routing sekarang: dukungan numeric reasoning budget, rentang nilai yang menerima 48k, output gabungan 96k,
   semantik native total-versus-answer-only, structured outputs, tool calling dan usage/incomplete fields.
   `supports_max_tokens=true` saja belum membuktikan bahwa angka 48000 diterima. Metadata publik diperiksa
   tanpa inference; uji kepatuhan nyata dimasukkan ke golden test sesudah go implementasi.
3. DeepSeek/GLM saat ini memakai effort; MiMo On/Off; hanya Qwen yang dikirimi numeric budget 8000. Tidak ada
   dasar mengklaim rasio Max=95% sebagai jaminan untuk model-model ini. Request penulisan terpisah dengan Max
   juga dapat menghabiskan token pada reasoning lagi. Jadi **96k total saja belum memenuhi jaminan 48k/48k**.
4. Untuk endpoint yang terbukti mendukungnya, adapter mengirim reasoning cap 48000 dan total 96000 bila native
   cap mencakup reasoning, atau parameter terpisah sesuai kontrak asli. Kapasitas sisa ketika reasoning lebih
   pendek tidak wajib dihabiskan; jangan memotong jawaban valid hanya untuk mengejar angka atau menyamakan
   persentase. Jangan mengklaim hard limit jawaban 48k bila provider hanya menyediakan total gabungan.
5. Bila G0 gagal untuk suatu model, laporkan tepatnya apa yang tidak didukung. Jangan silently mengirim angka
   lebih kecil, menurunkan level, mengganti model/provider, menghapus pilihan model, atau menjual 96k total
   sebagai split yang dijamin. Aktivasi kebijakan split menunggu bukti atau keputusan user mengenai alternatif
   yang transparan. Perubahan anti-downgrade dan timeout dapat dibangun/dites terpisah tanpa mengklaim split.

#### B. ORC: pilihan tetap, deadline, dan kontrak anggaran

1. `model_choices.py`, `orchestrator.py`, `lanes.py`: hilangkan penurunan setelah respons pertama fastlane,
   timeout, dan reasoning-runaway; request menyimpan pilihan model/level yang immutable untuk seluruh WORK,
   FINALIZING dan REPAIR. Off tetap Off; tanpa pilihan eksplisit gunakan default server yang didokumentasikan.
   Tidak mengubah router, klasifikasi, saran lanjutan, atau model Web Governor menjadi AI pilihan user. Model
   helper tetap kontrak terpisah, terbuka di dokumentasi; tidak menggantikan pilihan AI pelaksana.
2. Buat satu objek kebijakan anggaran yang di-resolve sekali per request, bukan kondisi cap tersebar. Kandidat
   settings baru: `AI_MAX_REASONING_TOKENS=48000`, `AI_MAX_PRESENTATION_TOKENS=48000`, ditambah capability mode
   dari adapter G0. `AI_MAX_OUTPUT_TOKENS=96000` hanya bila kontrak gabungan benar dan G0 lolos. Nama/default
   final ditetapkan saat implementasi dan diregenerasi ke AI_MODELS; semuanya settings, bukan edit hardcode
   di Railway. Cap MiMo 12000/Qwen 8000 baru diganti melalui policy yang terverifikasi, bukan dihapus membabi buta.
3. Hapus `FAST_CALL_SECONDS=90` beserta retry/downgrade khususnya. Usulan rilis awal: tetap batas provider umum
   600 detik, inner analysis 1800, Mode4 3600, BFF 3900; ini nilai awal untuk review, bukan persetujuan menaikkan
   waktu run. 600 detik tidak menjamin 96k token sempat terbit, terutama provider lambat. Jika golden test
   membuktikan perlu >600, usulkan angka beserta perubahan session-idle/lease dan biaya sebelum menaikkannya.
4. `openrouter_client.py`: satu absolute deadline per operasi termasuk attempts dan backoff, dibatasi sisa
   waktu inner/root. Jangan memulai call/repair bila tidak ada waktu tersisa. Deadline read/connect harus
   menghitung sisa aktual; jangan mengulang 600 detik penuh untuk tiap attempt atau mengandalkan pemeriksaan
   loop antar-call sebagai hard stop. Bedakan timeout transport, total deadline, output exhaustion dan Stop.
5. Timeout atau koneksi putus setelah dispatch bersifat ambigu: jangan auto-restart berbayar dari nol. Retry
   status sementara dibatasi satu kali, pada pilihan model/level yang sama dan dalam absolute deadline, dengan
   status retry terlihat. Malformed 2xx dan cap habis tidak menjadi retry transport. Jangan auto-rotate provider.
   Stop mencegah call/tool berikutnya, termasuk retries; pembatalan koneksi bukan bukti provider menghentikan
   tagihan. Semantik penghentian call berjalan perlu diuji dan ditampilkan jujur.
6. Context accounting harus memakai batas sebenarnya per call/phase. Pada soft ceiling 400k dari total 500k,
   cap 96k memberi headroom input sekitar 304k (sekarang 376k); hard headroom sekitar 404k (sekarang 476k).
   Jangan membuang hasil/history diam-diam untuk menghindari batas. Finalisasi memerlukan input yang cukup
   berisi hasil/sumber/kontrak user; kapasitas token dan waktu repair harus diperhitungkan sebelum lanjut kerja.

#### C. Hasil tersimpan sebelum final, tanpa membangun ulang sandbox

1. Pertahankan persistence sandbox dan R-STORE. Tambahkan batas fase logis WORK→READY_FOR_PRESENTATION→FINALIZING;
   ketika perhitungan selesai, panggil mekanisme penyimpanan released output/execution yang sudah ada sebelum
   generasi final yang berpotensi panjang. Operasi harus idempotent, tidak menyalin ulang file tersimpan.
   Bukan menambahkan panggilan LLM penulisan wajib bila respons normal sudah sah dan lengkap.
2. Usulan checkpoint minimum untuk retry setelah proses mati: satu kolom nullable JSONB internal
   `AI_conversation_turn.execution_checkpoint`, bukan memakai `response` seolah jawaban sudah selesai atau
   mengubah run memory yang terminal dan INSERT-once. Simpan versi, fase, sub-run Mode4, kontrak deliverables,
   model/level, referensi/checksum output dan sumber, data date, status validasi dan draf yang dibatasi. Jangan
   menyimpan data mentah/credential/duplikasi reasoning. Batas awal metadata 256 KiB; kalau lebih, simpan pointer
   ke hasil existing dan tandai isi yang tidak dimuat, jangan hilangkan deliverables.
3. Migration additive/rollback-compatible; update Table/Column_Catalog dan schema/changelog sesuai AGENTS.
   Hak UPDATE role conversation yang sudah ada cukup untuk kolom pada tabel tersebut; jangan memperluas akses
   data pasar. Checkpoint dibaca/ditulis hanya setelah owner, conversation, request, fase dan lease-generation
   tervalidasi, dan dihapus bersama conversation. Ini usulan migrasi, belum ada kolom yang ditambahkan.
4. Jangan menulis checkpoint READY sebelum semua output refs yang diperlukan tersimpan dan tervalidasi. Kalau
   penyimpanan gagal, jangan mengklaim recovery tersedia; normal run boleh selesai, tetapi UI harus tahu retry
   penyajian tidak aman. Released-only bukan bukti semua pekerjaan user sudah tuntas. Tidak menyimpan atau
   mengklaim melanjutkan reasoning dari provider yang tidak pernah diterima.
5. Audit idle sandbox sebelum setiap kelanjutan tool: idle default 900 detik, umur 3600, dan empat slots tetap
   berlaku. Beberapa call tanpa tool dapat melewati idle walau tiap call <600. Ketika aman, gunakan restore hasil
   yang sudah ada; jika tidak bisa, jelaskan keterbatasan sebelum menjalankan script. Jangan memperpanjang semua
   sesi atau membayar extraction ulang tanpa kebutuhan. Sesudah perhitungan tersimpan, lepaskan sesi yang tidak
   dibutuhkan selama penulisan; jangan mengubah CPU/memory/SQL budgets untuk mengatasi timeout model.

#### D. Finalisasi, kelengkapan, dan retry penyajian

1. Gunakan `_request_structured_final`, `_echo_draft`, `_reject_final`, value references dan table directives yang
   sudah ada. Tetap model/level user di call final/repair; bukan writer Low/Off yang diselipkan. Total call fresh
   budget sudah ada; yang baru adalah kebijakan yang jelas dan recovery, bukan mengisi ulang budget dari nol.
2. Klasifikasikan output dari status/incomplete/finish fields provider, usage, validitas JSON dan tool args.
   Pertahankan guard untuk provider yang menandai truncated tool call completed. Jangan menjalankan script atau
   tool args terpotong, termasuk JSON yang tampak bisa diparse tetapi provider menyatakan incomplete.
3. Maksimal satu repair otomatis untuk penyajian terpotong, memakai hasil/draf/checkpoint dan deadline tersisa.
   Tidak mengulang query/script karena narasi gagal. Bila hanya reasoning yang diterima dan output kosong pada
   batas, jangan blind retry berbayar. Tampilkan alasan dan opsi manual dengan pilihan model/level yang tetap.
4. Lengkap secara format berbeda dari tuntas secara pekerjaan: validasi deliverables yang dinyatakan AI atau
   approved plan/DataNeed (ticker, rentang, kolom, status perhitungan, sumber dan coverage). Jangan menambahkan
   heuristic regex yang menebak intent user atau mengklaim semua pertanyaan natural language dapat dibuktikan
   tuntas oleh JSON validator. Angka token/parseable JSON bukan success criterion.
5. Hasil tabel yang valid tetap dapat disajikan backend jika narasi gagal, dengan status LIMITATION/partial yang
   jelas. Jangan label ANSWER/complete untuk pekerjaan wajib yang belum selesai. Batas chat 50 baris/12 kolom
   tetap eksplisit; hasil lengkap lewat artifact yang sudah ada, bukan dianggap hilang atau diklaim seluruhnya
   tampil. Nilai, satuan, provenance dan gerbang statistik tetap berlaku.
6. Bila recovery lintas-request diperlukan, usulkan field `presentation_retry_of` pada kontrak run/BFF: job baru
   ber-ID baru, original checkpoint tetap immutable/fenced, pemilik dan conversation sama, model/level dipilih
   eksplisit, dan hanya checkpoint READY dapat dipakai. Tambahkan field ke fingerprint/normalisasi input agar
   replay berbeda ditolak; input asli BFF tetap tersimpan. Jika artifact hilang, return limitation, jangan auto
   mengambil harga terbaru yang mengubah hasil lama. Tidak membuat endpoint bypass antrean atau ownership.

#### E. Kontrak antarlayanan dan observability

| Komponen | Perubahan minimum yang direncanakan |
|---|---|
| ORC `config.py`, `model_choices.py`, `openrouter_client.py`, `lanes.py`, `orchestrator.py` | Policy per request, anti-downgrade, deadline/retry, klasifikasi exhaustion, fase finalisasi. |
| ORC `main.py`, `mode4.py`, `schemas.py`, `conversations.py`, `result_store.py` | Injeksi checkpoint callback; satu pilihan tetap pada semua sub-run; metadata additive; ownership/idempotency dan checkpoint phase. |
| ORC `progress.py`, `user_texts.py`, `audit_outbox.py` | Fase/retry/exhaustion sebagai status jujur; call metadata yang aman, bukan hidden reasoning. |
| BFF `app/main.py`, `worker.py`, `client.py`, `store.py` | Pertahankan job/lease/idempotency; teruskan retry penyajian hanya melalui antrean; jangan menganggap browser disconnect membatalkan ORC. |
| BFF `static/edge-view.js`, `edge-labels.js`, preview HTML bila perlu | Fase analisis/penulisan, alasan berhenti, requested/sent level dan retry penyajian. Pertahankan hasil, histori, pin, resize dan panel state. |
| Postgres conversation | Usulan satu kolom checkpoint dan katalog metadata; tidak menyentuh harga/Feature04. |
| Sandbox | Utamanya reuse hasil/restore dan validasi idle. Tidak perlu service/worker baru; perubahan API keepalive hanya jika test membuktikan restore tidak cukup, dengan kontrak versi. |
| SQL Governor | Tidak menaikkan SQL/read/row limits atau akses. Uji tidak ada extraction tambahan pada repair/retry. |
| Web Governor | Timeout internal 90 detik/output 8k dan budgets web terpisah; bukan timeout fastlane yang dihapus. Perubahan hanya bila contract test menunjukkan kebutuhan, tidak otomatis menaikkan cap model helper. |
| Audit Store/bucket | Pertahankan producer/outbox dan akses; metadata phase/policy/token usage masuk event. Uji batas artifact, tanpa mengirim reasoning rahasia ke UI/audit outbox. |

Log setiap call: request/sub-run/phase, requested dan sent model/level, cap total/reasoning yang benar-benar
dikirim, capability mode, attempt, deadline, status/incomplete reason, usage input/output/reasoning dan cost
yang dilaporkan. Sent level bukan klaim akses terhadap pikiran internal atau bukti provider mematuhinya.
Aggregasi tetap menganggap reasoning subset output, bukan menambahnya dua kali. Attempts tanpa usage tetap
UNKNOWN, bukan nol/refund. Tambahkan policy version ke hasil/checkpoint supaya deployment tidak mengubah run aktif.
Router/helper yang tetap Low harus teridentifikasi sebagai peran tersendiri, bukan disamarkan sebagai executor Max.

#### F. Acceptance sebelum rilis

1. Matriks empat model × level yang ditawarkan × FAST/standard/Mode4: payload awal, sesudah tool, final, repair,
   transient retry dan resume tetap pada pilihan user. Default tanpa pilihan eksplisit juga diuji. G0 menolak
   numeric split unsupported tanpa menurunkan cap/model/level diam-diam.
2. Fake provider menyelesaikan respons setelah >90 detik: satu call, tidak diulang/downgrade. Timeout 600,
   backoff, heartbeat byte, silence, Stop dan sisa inner/root budget tidak menghasilkan attempt baru di luar
   deadline. Uji kumulasi waktu termasuk parse/save overhead dan sandbox idle antar-call.
3. Reasoning-only pada cap; potongan teks/JSON/tool script; incomplete tetapi JSON valid; usage hilang atau
   sedikit melewati cap; draf >batas echo; final sah. Tidak ada partial code execution atau false completed.
4. READY checkpoint sebelum final; kill/restart hanya pada test fixture; output/execution tidak diduplikasi;
   owner/generation lama ditolak; Mode4 sub-run tidak saling menimpa; artifacts expired/fetch gagal; DB write
   gagal; retry presentasi tidak menjalankan query/script lama. Memory terminal tetap tersimpan satu kali.
5. Batas konteks dekat 304k/404k ketika total 96k, history pointer, draf panjang, final audit artifact dan
   conversation response penuh. Jangan menaikkan history/trace/SQL caps tanpa bukti kebutuhan.
6. Desktop dan mobile (termasuk touch keyboard, refresh/background/reconnect): status tidak menunjukkan gagal
   ketika retry masih berjalan; pilihan level tetap; Stop jujur; satu klik tidak membuat dua paid runs;
   history/pin/panel/resize tetap benar; respons panjang/tabel/export utuh dan tidak ada reasoning bocor.
7. Baseline mock sudah 15 passed/1 skipped. Saat implementasi: revisi test yang saat ini mengunci downgrade,
   jalankan suite affected lalu contract suites dependency. Golden terukur setelah go: pertanyaan kecil yang
   selesai jauh sebelum cap, perhitungan + tabel, dan kasus panjang; ukur kualitas/coverage, latency, actual
   tokens, retries dan biaya. Jangan sengaja menghabiskan 96k untuk membuktikan batas tanpa kebutuhan.

#### G. Biaya, rollout, dokumentasi, dan rollback

- Tidak perlu service atau replica baru. Biaya utama tambahan adalah model tokens dan input yang dibaca ulang,
  bukan memindahkan inference ke CPU Railway. Plafon 96k adalah 4× total lama atau 8× MiMo On; reasoning Qwen
  48k adalah 6× numeric budget lama bila diterima. Ini bukan perkiraan kenaikan tagihan aktual. Mempertahankan
  Max pada call lanjutan juga memengaruhi biaya, terlepas dari kenaikan plafon.
- BFF satu worker/owner membuat run lama menahan antrean. Pertahankan dedup dan ukuran infra awal; jangan
  autoscale untuk menyelesaikan masalah anggaran. Periksa headroom Postgres sebelum checkpoint; simpan refs,
  bukan duplikasi dataset, dan ikuti retention conversation. Critical notification tidak dinyatakan selesai.
- Urutan setelah user go: G0 dan policy contract → migration additive bila diperlukan → ORC code dengan
  kebijakan baru nonaktif → BFF contract/UI → mocked/contract/visual tests → golden yang disetujui → drain run
  aktif secara alami → aktifkan policy snapshot pada request baru → pantau 24–48 jam. Source tetap GitHub main;
  jangan menjalankan `railway up` sebagai upload source aplikasi atau config apply lintas-service.
- Default model, provider routing, SQL grants, sandbox CPU/memory dan price/Feature04 tidak diubah. Batas helper
  dan biaya web tetap terpisah. Rollout memerlukan source/variables read-back, deployment SUCCESS, kontrak ready
  dan bukti requested=sent pada executor. Perubahan vars diikuti IaC pull/plan yang ter-scope, bukan apply semua.
- Rollback utama: nonaktifkan budget/recovery baru, pertahankan kode anti-downgrade, cap/request policy versi
  lama diumumkan eksplisit untuk request baru. Jangan rollback diam-diam ke kode yang kembali menjalankan Low
  setelah user memilih Max. Bila rollback code penuh diperlukan, hentikan penerimaan inference baru selama
  transisi atau tampilkan perilaku legacy secara eksplisit sampai kebijakan pilihan user pulih. Jangan drop
  kolom checkpoint/data; gunakan deployment SUCCESS yang tercatat pada bukti sebagai referensi rollback.
- Update pada implementasi: `EXEC.md`, `PLAN.md`/`FUTURE_PLAN.md` M181, `ERRORS_AND_SOLUTIONS.md` M150/M181,
  `README.md`, app READMEs, `AI_MODELS.md` (generator), `AI_TOOLS.md` bila kontrak/tool berubah, prompt/schema
  snapshot history bila diubah, `PROJECT_CONTEXT.md`, `.railway/railway.ts`, `RAILWAY_CHANGELOG.md`; bila checkpoint
  schema diubah juga migration, `DATABASE_SCHEMA.md`, `DATABASE_CHANGELOG.md`, `DATABASE_CATALOG.md`, dan katalog
  tabel/kolom. Diagram dan evidence dirujuk, bukan menyatakan desain sudah live.

**Keputusan yang masih perlu review:** kemampuan split strict per model/provider (G0); pemetaan kapasitas
penyajian versus hard cap literal 48k; timeout di atas 600 bila perlu beserta dampak idle; dan aktivasi checkpoint/
retry lintas-request. Kebutuhan itu tidak mengurangi target 48k/48k atau mengizinkan downgrade diam-diam.
**Status:** audit dan implementation plan selesai ditulis; aplikasi/config/schema/deployment belum dieksekusi.

## Ringkasan

| No | Butir | Disetujui | Status | Urutan usulan |
|---|---|---|---|---|
| 8 | Round 2026-10-03 Fase E: E1 hit rate (M69 tahap 2), E2 ambil sekali beri label (G19 lapis 2) | 2026-10-03 (round disetujui) | Belum; E2 menunggu keputusan 6 | 8 |
| 9 | C06 1a-permanen dan D06 peringatan Telegram | 2026-10-02 | Belum (sisanya sudah live) | 9 |
| 10 | G2-B, S20, minimal 4 hipotesis, analisis faktor | 2026-10-02 (`G2_G3_REACTIVATION_PLAN.md` langkah 8, FINAL) | Belum; 4 keputusan rinci masih terbuka | 10 |
| 12 | Prosedur tabel baru (FX, indeks, makro) | 2026-10-01 "record now, run later" | Menunggu pemicu: tabel baru | Saat ada tabel baru |
| 13 | Feature04 otomatis setelah update harga, retry ticker/indikator gagal lewat Telegram | 2026-10-11 (implementation plan disetujui) | Selesai; dipindahkan ke `EXEC.md` EXEC-F04 | Selesai 2026-10-11 |
| 15 | Finality equity, pemeriksaan koreksi lima sesi, dan Feature04 incremental dengan checkpoint state | 2026-10-12 ("Ok jalankan.") | Selesai; migration, 868-instrument shadow, 6.076 checkpoint, live five-session run dan zero-change repeat lulus | Selesai 2026-10-12 |
| 16 | Target reasoning 48.000 dan penyajian 48.000 token; audit ulang batas, penyimpanan, dan finalisasi | 2026-10-19 (target) | Audit selesai; pemetaan per model dan rencana implementasi belum dieksekusi | Menunggu perintah eksekusi |

Eksekusi yang sudah disetujui (dulu butir 1–7 dan 1b–1k) ada di `EXEC.md`.

---

## 8. Round 2026-10-03 Fase E

**Asal:** `ROUND_PLAN_2026-10-03.md` §1, §4 Fase E, §9 (round disetujui 2026-10-03). Fase A–D sudah live; Fase E
belum dikerjakan.

- **E1. M69 tahap 2: hit rate di riset multi-sudut.**
  - research_plan/v2 memuat `success_rule {operator, value, unit}` di hipotesis akar.
  - `conditional_distribution` dan `threshold_sensitivity` menghitung porsi kejadian yang memenuhi aturan dan
    selisihnya terhadap pembanding (interval, p-value). Validator `research_validation.py` menghitung ulang.
  - REVISE menyimpan temuan lama `<id>@n`.
  - Library riset dan Tool_Catalog versi baru.

  Status M69: tahap 1 live; tahap 2 belum.
- **E2. G19 lapis 2: ambil sekali, beri label.**
  - Perencana menggabung pesanan per kelompok menjadi satu pesanan dengan kolom label kelompok.
  - Ciri kelompok yang belum menjadi kolom (contoh BUMN) didaftarkan lewat forward migration + Column_Catalog.
  - **Menunggu keputusan 6** (`FUTURE_PLAN.md` §3): nama, sumber data dan isi kolom ciri kelompok dikonfirmasi user
    sebelum dimuat (Part A).

## 9. C06 1a-permanen dan D06 peringatan Telegram

**Asal:** `UNDERADDRESSED_PLAN_CAT23.md` §7 butir 1 dan 3 (disetujui 2026-10-02); rincian di
`HIGH_ALERT_IMPLEMENTATION_PLAN.md` Langkah 1a dan 1c. Bagian 1a-TEMPORARY, 1b (rentang "LATEST") dan status
kesegaran sudah live.

- **1a-permanen:**
  - `coverage_job.py --datasets` dibuat;
  - `apps/idx-price-cron/price_update.py` menyegarkan cakupan `Price_Stock_Indonesia_IDX` setelah muat sukses;
  - feature-01-worker menyegarkan `Feature_01_Stock_Daily` saat antrean kosong (jeda ≥ 5 menit);
  - kegagalan hanya dicatat (`coverage_refresh_failed`), memakai kunci advisory `ai_data_coverage_job`;
  - job pagi tetap menjadi cadangan.
- **Telegram:**
  - `coverage_job.py` mengirim satu notifikasi per hari per sumber BASI ke `telegram-monitor`;
  - `telegram_monitor.py` menerima `source_table` `AI_data_coverage` dengan dedupe yang ada;
  - variabel berupa referensi Railway (hanya nama dicatat).
- **Catatan:** layanan pemuat dan telegram bersumber `main`, jadi deploy-nya dikonfirmasi user saat eksekusi.

## 10. G2-B, S20, minimal 4 hipotesis, analisis faktor

**Asal:** `G2_G3_REACTIVATION_PLAN.md` §8 langkah 8 (FINAL, disetujui 2026-10-02: "sesudahnya, sesuai hasil golden
test"); rincian di `FACTOR_EVENT_RESEARCH_PLAN.md` langkah 1–5.

- **S20:** fungsi lintas entitas di backend (prasyarat).
- **Return abnormal** dengan benchmark yang dideklarasikan.
- **Jalur di sekitar event:** AAR, CAAR, CAR beberapa jendela.
- **Minimal 4 hipotesis teruji.**
- **Analisis faktor** setelah langkah 1–4 terbukti.
- **Lingkup (user 2026-10-16):** "Yes, untuk minimal 4 hipotesis jalur standar": hanya jalur riset standar; jalur cepat
  (EXEC-IMPL-1017 insight v2) tidak mewajibkan hipotesis atau uji.
- **Keputusan yang masih terbuka** (`FACTOR_EVENT_RESEARCH_PLAN.md` §12, dijawab sebelum mulai): urutan langkah,
  `AI_RESEARCH_MIN_ANGLES=4`, perlakuan bila data < 4 angle, `AI_RESEARCH_MIN_FAMILIES`.
- **Status:** S20 OPEN, S22 PARTLY FIXED.

## 12. Prosedur tabel baru (FX, indeks, makro)

**Asal:** `NEW_TABLE_ONBOARDING_PLAN.md` (keputusan user 2026-10-01: "record now, run later").

Dijalankan saat tabel baru pertama dimuat, bersama Part A `ERRORS_AND_SOLUTIONS.md`. Tabel makro di database adalah
keputusan terpisah (`FUTURE_PLAN.md` §3).

**Rencana user 2026-10-09 (bukan perintah jalan):** "saya plan sehabis ini karena kuota weekly sudah habis tuk ingest habis2an data macro, fundamental, fx, cross market, commodities etc. kemudian feature.. ini adalah proses onboarding only. saya minta kamu cek, table onboarding plan MD apakah bisa solely cukup dijadikan dokumen onboarding table ini, yang mana pada akhirnya data2 ini juga bisa visible ke sisi AI?" Rencana diperiksa dan diperbarui hari yang sama (rantai visibilitas AI, butir 14–21, pertanyaan per kelas aset, tabel Feature, keadaan kode sekarang, daftar yang harus jadi sebelum tabel pertama dibuka ke AI). Usulan kode di dalamnya (ERRORS M136, M137) menunggu keputusan user.

---

## 14. Data tambahan ke sesi analisis yang sedang terbuka (ATTACH; desain disetujui untuk dirumuskan, belum "go")

**Dinyalakan di dev 2026-10-15** (user: "buka dan jalankan ya. Siapkan fallback apabila intended resultnya jelek"):
`AI_ENABLE_SESSION_ATTACH=true` di `market-ai-orc` dev (deploy `bb3738ea` SUCCESS, startup tanpa `session_attach_inactive`).
Temuan saat menyala: deteksi research findings v1 membaca nama kelas argumen, yang diganti pembungkus lampiran, sehingga
`hypothesis_plan_inactive` (ERRORS M165); diperbaiki di `5158381` (deteksi dari field), orc `fcda847e` SUCCESS tanpa `*_inactive`. Jalan balik: (1) otomatis per
pesan: lampiran yang ditolak sandbox membuka sesi baru dengan alasannya (perilaku lama); (2) seluruhnya: hapus
`AI_ENABLE_SESSION_ATTACH` di orc dev (`railway variables --service market-ai-orc --environment dev --remove
AI_ENABLE_SESSION_ATTACH` atau set `false`), orc redeploy dan alat `attach_data_bundle` tidak ditawarkan lagi. Tanda
"hasil jelek" yang dipantau di log orc: `mechanical_steps_merged` dengan `attach_data_bundle` ditolak berulang, penyelesaian
dengan lampiran INCOMPLETE, atau run dengan lampiran yang lebih lama dari run serupa tanpa lampiran. A/B berbayar belum
(saldo OpenRouter $0,42).

**Keputusan user 2026-10-15:** atas usulan di `FUTURE_PLAN.md`: "Ok untuk solusi. Also you should know bahwa yang live
sekarang adalah fastlane. Boleh dirumuskan designnya?" dan "Cara kerjanya: data tambahan tetap diminta lewat jalur biasa
(Governor, batas ukuran). Bedanya, paketnya dilampirkan ke sesi yang sedang terbuka. Variabel tetap ada, dan analisis
langsung dilanjutkan. --> ini sudah OK". Pertanyaan user tentang cek "kedua data dipakai" dan batas gabungan dijawab di
percakapan; desain di bawah sudah memuat jawabannya.

**Masalah (diperiksa di kode 2026-10-15):** satu sesi sandbox terikat pada satu paket data sejak dibuka
(`sessions.py` `_launch`: file paket di-link ke `input/`, daftar permintaan dikirim sekali ke proses sesi). Data
tambahan = data need baru, paket baru dan sesi baru (`open_analysis_session`); variabel dan tabel kerja sesi lama tidak
terbawa. A/B V5 j2: sesi kedua, muat ulang data dan tulis ulang kode, puluhan detik per kejadian. Kelas: setiap analisis
yang baru tahu kebutuhan datanya di tengah jalan (pengayaan, kolom yang terlewat, pembanding).

**Desain (jalur Cepat dulu; jalur Standar ANALYSIS memakai alat yang sama; jalur riset yang disetujui tidak berubah):**
1. AI di sesi S (data need N1) memutuskan butuh data tambahan (penilaian AI, kapan saja di tengah analisis).
2. AI mengirim data need N2 berisi hanya permintaan tambahan, dengan `attach_to_session: S`. N2 lewat jalur biasa:
   validator, Governor, batas ukuran, pakai ulang potongan dengan SQL sama (M134).
3. Paket N2 dilampirkan ke S (langkah mekanis, menggantikan pembukaan sesi): sandbox memeriksa S milik jawaban yang sama
   dan masih aktif, N2 punya tanggal referensi yang sama dengan N1, nama permintaan tidak bertabrakan, dan ukuran
   gabungan masih di bawah batas sesi; file N2 di-link ke `input/` S, proses sesi diberi tahu permintaan baru
   (operasi baru seperti `inspect`), `load('<permintaan baru>')` langsung bisa dipakai.
4. Variabel, tabel kerja (`save_table`) dan tabel yang sudah dibuat tetap ada; AI melanjutkan dengan `run_python`.
5. `complete_analysis`: cakupan diperiksa per data need seperti sekarang (data yang dipakai jawaban dibaca penuh). Data
   need lampiran yang tidak dibaca sama sekali **tidak menggagalkan** analisis: dicatat "tidak dipakai" dan tidak masuk
   catatan data jawaban (AI boleh memutuskan data itu ternyata tidak perlu).
6. Gagal melampirkan (sesi mati, batas ukuran, jalur riset) → jalan lama: buka sesi baru, dengan alasan dan sisa
   kapasitas di pesan.

**Jaminan yang tetap di kode:** data hanya lewat Governor; setiap angka bersumber; data yang dikutip dibaca penuh;
batas ukuran per sesi dihitung gabungan (melindungi memori dan disk mesin yang dipakai bersama, paling banyak 4 sesi);
batas jumlah lampiran per sesi (mencegah putaran tanpa ujung); jalur riset: data di luar rencana yang disetujui butuh
persetujuan user (EXEC-D).

**Kontrak dan dokumen:** kemampuan baru dilaporkan sandbox di `/v1/runtime` (orc memakainya hanya bila ada); argumen
`attach_to_session` di `submit_data_need_spec` → ronde `Tool_Catalog` dan `AI_TOOLS.md`; satu saklar orc untuk A/B dan
jalan balik (prinsip "harus selalu ada fallback" EXEC-FASTLANE).

**Tes dan ukuran:** lampiran berhasil (variabel tetap, `load` permintaan baru), nama bertabrakan, batas gabungan,
sesi milik jawaban lain ditolak, lampiran tidak dipakai tidak menggagalkan, data yang dipakai tetap diperiksa penuh;
A/B jalur Cepat dengan pertanyaan yang butuh data tambahan di tengah (pola j2): waktu, putaran, sesi per run.

**Keputusan user 2026-10-15:** atas penjelasan batas lampiran (2 per sesi; lampiran ke-3 ditolak dengan jalan ke data yang ada atau sesi baru) dan cara AI tahu (deskripsi alat `submit_data_need_spec` dan alat sesi, saran di pesan galat; kalimat system prompt hanya bila A/B menunjukkan AI belum memakainya): "Aight OK - masukan EXEC jangan execute dulu". Batas: 2 lampiran per sesi.

**Status 2026-10-15 (go "Ok jalankan", EXEC-IMPL-1015 Fase 4): dibangun, saklar mati.** Sandbox: route attach,
op worker `attach`, store v6 `sessions.attached`, penyelesaian per need (USED/INCOMPLETE/UNUSED), kapabilitas
`session_attach`, saran `missing_data_hint`. Orc: alat `attach_data_bundle`, argumen `attach_to_session_id`, langkah
mekanis dengan jalan balik ke sesi baru, saklar `AI_ENABLE_SESSION_ATTACH` (mati). Tool_Catalog ronde `round_u`,
AI_TOOLS.md. ERRORS M159. Sisa: A/B jalur Cepat pola j2 (berbayar, saldo OpenRouter saat ini $0,37) atas perintah user;
setelah A/B dan keputusan user butir ini dipindah ke selesai.

**Pertanyaan terbuka:** apakah A/B dulu dengan saklar mati di jalur Standar.

## Sudah dieksekusi, tinggal bukti live

Bukan rencana lagi; daftar dan statusnya ada di `OUTSTANDING_ISSUES.md` ("Sudah diperbaiki, hanya menunggu golden
test") dan `ERRORS_AND_SOLUTIONS.md`. Contoh: G19 lapis 1 dan 3, M69 tahap 1, M70, S28, S29 (R-STORE), C06 1b, S22.

## Audit dokumen rencana (2026-10-06)

| Dokumen | Hasil audit |
|---|---|
| `PLAN_2026-10-05.md` | Item 1–10 dan 12 dieksekusi (golden test 06b); sisa item 10/12 → EXEC-1; item 11 → EXEC-3 (`EXEC.md`) |
| `PLAN_FINAL_2026-10-04.md` | Fase 1–6 dieksekusi (golden test akhir dihentikan user di 23/32). Daftar "buntu" (P05/P08, G10, D06, M42) bukan butir yang disetujui |
| `PLAN_ROUND_2026-10-04.md`, `PLAN_EVIDENCE_GATE_2026-10-04.md` | Digantikan `PLAN_FINAL_2026-10-04.md` |
| `PLAN_BE_OPTIMIZATION_2026-10-04.md` | O2, O3, O4, P28-D live (label "belum dieksekusi" di judul O3 sudah basi); O1 tidak dikerjakan (keputusan user "as is") |
| `PLAN_ROUTER_MODELS_2026-10-04.md` | Dieksekusi (router, `AI_MODELS.md`, M80 a/b, uji R-STORE); P30 ditunda user → `FUTURE_PLAN.md` |
| `ROADMAP_FRONTEND_2026-10-04.md` | Usulan → `FUTURE_PLAN.md` |
| `ROUND_PLAN_2026-10-03.md` (+ Fase C, D) | Fase A–D live; Fase E → butir 8 |
| `G2_G3_REACTIVATION_PLAN.md`, `MODE4_CONVERSATION_PLAN.md` | Dieksekusi (judul masih "belum dijalankan", basi); langkah 8 → butir 10 |
| `FACTOR_EVENT_RESEARCH_PLAN.md` | Rincian butir 10 |
| `HIGH_ALERT_PLAN.md`, `HIGH_ALERT_IMPLEMENTATION_PLAN.md` | H1, H2, H5, Prioritas 2 dieksekusi; 1a-permanen dan Telegram → butir 9; H3 kamus istilah menunggu daftar istilah user → `FUTURE_PLAN.md` |
| `UNDERADDRESSED_PLAN_CAT23.md` | Kelompok 2–5, 7 (sebagian) dieksekusi; §7 sisa → butir 9; kelompok 1, 6, 8 → `FUTURE_PLAN.md` |
| `VALUE_DICTIONARY_PLAN.md` | → butir 11 |
| `NEW_TABLE_ONBOARDING_PLAN.md` | → butir 12 |
| `WAREHOUSE_AGGREGATION_PLAN.md` | Fase 1 dan 2 dieksekusi (fase 2 = D5 `query_metric`) |
| `EXTRACTION_AND_AUDIT_PLAN.md` | Bagian yang disetujui dieksekusi; "Proposed, not approved yet" → `FUTURE_PLAN.md` |
| `ANSWER_INTEGRITY_FIX_PLAN.md`, `MULTI_ANGLE_FIX_PLAN.md` | Dieksekusi; topik desain multi-angle yang belum disetujui → `FUTURE_PLAN.md` |
| `WEB_GOVERNOR_PLAN.md` | P1–P8 diimplementasikan; golden set dan antrean tinjauan manusia P4 → `FUTURE_PLAN.md` |
| `AI_ANALYST_IMPLEMENTATION_PLAN.md` (2026-09-13), `FEATURE_01_AUTOMATION_PLAN.md` | Dasar arsitektur lama / sudah aktif; tidak ada butir disetujui yang tertunda |
| `FUTURE_PLAN.md` | Tetap terpisah; §1 sudah dieksekusi di round 2026-10-03 |

## 13. Feature04 otomatis setelah update harga — selesai

Implementasi, deployment, canary, dan bukti final telah dipindahkan ke `EXEC.md` EXEC-F04
serta `verification/feature04/AUTOMATION.md`. Isi berikut dipertahankan sebagai riwayat
keputusan desain yang menghasilkan eksekusi tersebut.


Permintaan user: "cek bagaimana data price diupdate dan bagaimana trigger monitoing ke telegram terjadi ...
design job ketika harga update then indikator juga auto calculate fir eligible ticker ... design dulu baru confirm".
**Persetujuan desain secara umum, 2026-10-11:** user:

> Ok, monitoring update ke telegram setelah:
> 1. update ke telegram price selesai
> 2. feature 4 fully calculated?

Urutan notifikasi dicatat di bawah. Ini persetujuan rencana; belum ada perintah implementasi/deployment. Pemeriksaan menggunakan SELECT melalui role `pgweb`
dengan `transaction_read_only=on`, pembacaan kode, dan Railway describe; tidak menjalankan price job atau mengirim Telegram.
Bukti: `verification/feature04/automation_design_inspection.json` dan `automation_design_railway.json` dalam direktori yang sama.

**Tambahan scope, 2026-10-11:** user: "buat opsi di telegram, untuk re calculate hanya untuk yang gagal, baik ticker level /
column indicstor level. then inspect database, buat implementation plan. ada yg ambigu?".
Implementation plan di bawah mencakup otomatisasi dan menu retry. Permintaan ini diperlakukan sebagai penyusunan rencana;
kode runtime, migration, service dan pengiriman Telegram belum diubah.

**Keputusan dua ambiguitas, 2026-10-11:** user: "both ya" untuk (1) definisi gagal sebagai error kalkulasi/validasi,
termasuk NULL yang terbukti salah, dengan NULL sah dikecualikan; dan (2) retry kolom wajib mencakup dependency terkait,
dengan cakupan ditampilkan sebelum dijalankan. Kedua keputusan ditetapkan; belum merupakan perintah go implementasi/deployment.

**Klarifikasi failure per ticker, 2026-10-11:** user: "jika scriptnya failure saja untuk that ticker. possible?".
Failure boundary worker berada pada satu ticker: exception script saat memproses BBCA dicatat sebagai failure BBCA,
worker melanjutkan ticker lain, dan menu retry hanya mengambil ticker yang gagal. Exception script yang belum mempunyai
diagnosis per indikator memakai retry full-ticker; tidak menebak kolom gagal dari NULL atau menandai semua ticker gagal.
Contoh: BBCA FAILED, BBRI SUCCESS, BMRI SUCCESS -> ulang script untuk BBCA saja, dengan full available BBCA history;
BBRI/BMRI tidak masuk request tersebut. CLI backfill lama yang berhenti pada failure pertama tidak menjadi entrypoint worker.

**Persetujuan implementation plan, 2026-10-11:** user: "Ok agree, baagimana service telegram monitor dan telegram trigger dipakai".
Persetujuan ini menetapkan desain dan pembagian service di bawah; belum merupakan perintah untuk membuat migration,
service Railway, deployment, menjalankan price job, atau mengirim pesan Telegram live.

### Kondisi yang diverifikasi

- Railway `lucid-patience` / `dev`, database utama `Postgres`; service price, Feature01 dan Telegram memakai `rednightt33/saniti@main`.
- DAILY `idx-price-cron`: `python price_update.py --mode daily`, cron `0 10 * * *` UTC = 17:00 WIB.
  Scope seluruh `IDX_Stock_Universe`, saat diperiksa 844 ticker `IDX` / `stock`. Hanya candle bertanggal target diterima.
- RECOVERY `idx-price-recovery-cron`: `python price_update.py --mode recovery`, cron `0 23 * * *` UTC = 06:00 WIB
  hari berikutnya. Mengambil hanya ticker yang masih missing untuk hari kerja sebelumnya; weekend menargetkan Jumat.
- `bulk_upsert_prices()` menulis harga `(ticker,date)` dan `ingestion_time=statement_timestamp()`;
  pengulangan dengan OHLCV sama tetap memperbarui timestamp. Harga dan `Monitoring_Price_ALL` commit bersama.
  Shared advisory lock mencegah dua price run menulis bersamaan. Weekend DAILY dicatat SKIPPED.
- Sesudah commit, `commit_monitoring_and_notify()` POST `{source_table: Monitoring_Price_ALL, execution_id}`
  ke private `/notify`, autentikasi `X-Notify-Secret`; default empat percobaan, timeout 20 detik.
  `telegram-monitor` membaca monitoring, mengirim pesan, lalu mencatat `Telegram_Notification_Log`.
  Dedup key `(source_table,source_execution_id,notification_type)`; SENT dilewati, SENDING segar dianggap in-progress.
  Service tidur saat idle, tidak mempunyai cron/polling DB. Kegagalan Telegram tidak membatalkan harga.
- `/run_price` dan `/run_recovery` masuk melalui `telegram-trigger`: webhook secret + owner Chat ID,
  dedup Telegram update ID + cooldown, lalu Railway Run Now. Acknowledgement awal berbeda dari hasil akhir monitor.
- Pada 9 Oktober DAILY memperbarui 827/844 ticker, missing 17; pesan hasil SENT.
  RECOVERY terbaru 11 Oktober WIB menargetkan 9 Oktober, mendapat 0 dari 17, NEEDS_REVIEW; pesan juga SENT.
- Trigger harga yang aktif hanya enqueue Feature01 dan pencatatan status tabel. Feature01 mempunyai 14.907 queue item DONE,
  841 ticker status SUCCESS. Queue/status tersebut memiliki CHECK khusus `Feature_01_Stock_Daily`.
  Feature04 belum mempunyai trigger/worker otomatis; harga dan Feature04 saat pemeriksaan sama-sama 1.318.633 baris,
  844 ticker, tanggal maksimum 2026-10-09. Kelengkapan sekarang berasal dari backfill manual.
- Rujukan kode: `apps/idx-price-cron/price_update.py`, `apps/telegram-monitor/telegram_monitor.py`,
  `apps/telegram-trigger/telegram_trigger.py`, `apps/feature-01-worker/worker.py`, dan migration `20260913_004`, `20260913_006`.

### Rekomendasi alur dan eligibility

```text
TradingView -> price UPSERT + Feature04 enqueue + membership batch + monitoring (satu commit)
                    |                              |
                    |                              +-> pesan hasil harga yang sudah ada
                    v
             feature-04-worker -> replay per ticker -> Feature04 + audit (commit atomik)
                    |
                    +-> batch selesai -> notification outbox -> telegram-monitor -> pesan hasil indikator
```

Default usulan eligibility: semua ticker sumber yang mempunyai candle `Daily` valid dan baru masuk/berubah,
termasuk ticker baru; tidak mensyaratkan 200 bar, volume positif, ADX tertentu, atau breakout.
History pendek tetap dihitung; NULL warmup EMA200/ADX/SMI tetap mengikuti definisi masing-masing kolom.
Ticker tanpa candle target tidak dibuatkan candle/indikator palsu dan dihitung sebagai missing price, terpisah dari failed calculation.
Eligibility tersebut tetap default desain; user belum memberikan jawaban khusus mengenai filter universe/daftar pilihan.
Re-ingestion identik ketika output masih current tidak memicu kalkulasi; input relevant adalah tanggal, ticker,
timeframe dan OHLCV. Pergantian company_name/query_date/ingestion_time saja bukan perubahan rumus.
Jika output belum current atau versi kalkulasi berbeda, re-ingestion identik tetap dapat menjadwalkan perbaikan.

### Queue, worker dan jaminan konsistensi

1. Buat trigger enqueue Feature04 yang ringan pada perubahan harga relevan. Berbeda dari Feature01,
   enqueue tidak bergantung pada `ingestion_time` non-NULL: koreksi history dengan timestamp lama/NULL tetap tertangkap.
   Perubahan valid menjadi invalid juga harus enqueue: engine menulis NULL dan mereset state sesuai kontraknya,
   kemudian monitoring NEEDS_REVIEW; tidak boleh diam-diam mempertahankan indikator lama.
   Jika identitas ticker/date/timeframe berubah, tandai kelompok lama dan baru serta hapus target key yang ditinggalkan
   dalam penyelesaian worker. DELETE candle juga menjadwalkan kelompok lama; TRUNCATE di luar flow ini perlu rekonsiliasi eksplisit.
2. Gunakan queue khusus Feature04, satu row `(ticker,timeframe)`, menggabungkan beberapa perubahan dalam ticker.
   Simpan `dirty_from_date` paling awal, `requested_generation`, `completed_generation`, `calculation_version`,
   state PENDING/PROCESSING/DONE/FAILED, claim token/lease, retry dan error. Generation naik monotonik pada perubahan input;
   jangan memakai `max(date)` atau timestamp ingestion sebagai satu-satunya freshness marker.
   Queue baru tidak memakai FK ke satu candle agar koreksi/DELETE bisa diproses.
3. Worker Railway baru `feature-04-worker`, satu replica, proses ticker serial, polling idle 5 detik; tanpa cron dan TradingView.
   Claim pendek dengan `FOR UPDATE SKIP LOCKED`, lease 10 menit; lima percobaan per generation dengan exponential backoff
   mulai 30 detik, cap 30 menit. Retry ticker gagal tidak menghalangi ticker lain. Lease kedaluwarsa dapat direclaim.
4. Baca snapshot konsisten seluruh history ticker, tanggal paling lama sampai terbaru, dengan pinned engine v3
   `features/feature04/engine.py` dan `swing.py`. Jangan membatasi ke 200 atau 120 bar: EMA, ADX dan SMI/swing rekursif;
   koreksi lama bisa memengaruhi seluruh tanggal berikutnya. Full replay juga menjaga indeks `temp_*_bar`.
   Stage pertama mempertahankan batas aman 5.000 observasi/ticker; yang melebihi batas FAILED dengan alasan, bukan dipotong.
   Jika DELETE mengosongkan seluruh history, worker membersihkan target ticker dan mencatat SOURCE_EMPTY; tidak memanggil replay kosong.
5. Hitung dari snapshot tanpa menahan queue row lock selama CPU work. Snapshot harus membaca generation yang sesuai claim.
   Di transaksi final yang pendek, ambil existing Feature04 advisory lock dan queue row lock, periksa claim token,
   generation dan versi lagi. Jika sudah berubah, buang hasil lama sebagai SUPERSEDED dan proses ulang generation terbaru.
   Price update yang belum commit tetap akan membuka pekerjaan baru setelahnya. Tidak ada stale completion yang menutup perubahan baru.
6. Upsert suffix dari `dirty_from_date` sampai tanggal terbaru, reconcile key yang hilang/berubah, validasi seluruh payload
   yang ditulis, lalu commit output + completion generation + attempt SUCCESS bersama. Payload identik mempertahankan
   `calculated_at`. NULL yang sah bukan failed calculation. Source hash memakai input rumus, bukan ingestion metadata.
   Snapshot lama atau error fatal membatalkan transaksi. Sesuai tambahan retry indikator, error per kelompok formula dapat
   diisolasi: hanya kelompok yang selesai dan tervalidasi boleh commit, bersama status/audit per kolom; kelompok gagal tidak
   menulis output. Ticker dengan kelompok gagal tetap PARTIAL/FAILED, tidak DONE. Detail freshness parsial ada di implementation plan.
7. Freshness dinilai dari generation dan versi engine yang sesuai untuk **seluruh 50 kolom fitur**, bukan tanggal maksimum saja.
   `completed_generation=requested_generation` pada ticker hanya valid setelah semua kolom mencapai SUCCESS, termasuk NULL sah.
   Formula tetap v3, 55 kolom yang ada, termasuk `break_swing_high` INTEGER 1/0 pada bar valid.

### Batch monitoring dan Telegram

Untuk setiap price execution, price writer memasang transaction-local execution ID sebelum UPSERT dan membuat run
Feature04 OPEN di transaksi yang sama. Trigger mencatat membership ticker beserta required generation; setelah UPSERT,
writer menyegel run READY, atau SKIPPED bila tidak ada candle yang berhasil ditulis. Worker hanya membaca run committed/sealed.
Koreksi SQL tanpa execution ID tetap otomatis masuk queue; audit mencatat origin ADHOC, kegagalan terminal mempunyai alert
dedup per ticker/generation. Tidak membuat batch Telegram per satu candle history.

Worker memperbarui hasil member dari generation yang benar-benar selesai. Generation lebih baru yang selesai dapat
memenuhi member lama, dengan label bahwa hasil memakai source terbaru. Jangan mengklaim rekonstruksi snapshot historis
execution lama. Run final ketika semua member mencapai hasil terminal: SUCCESS, PARTIAL, NEEDS_REVIEW, FAILED atau SKIPPED;
pisahkan status kalkulasi dari status PARTIAL/NEEDS_REVIEW price run. Bedakan validasi output berhasil dari freshness current.
Batch yang macet melewati 30 menit mendapat satu alert keterlambatan; hasil akhir nanti tetap dikirim.

Usulan tujuh tabel baru setelah tambahan retry kolom (semua nama belum dibuat):

| Objek | Grain / fungsi |
|---|---|
| `Feature04_Calculation_Queue` | Satu row per ticker/timeframe; work coalescing dan status freshness. |
| `Feature04_Calculation_Log` | Satu completed attempt; SUCCESS/PARTIAL/FAILED/SUPERSEDED, generation, scope kolom, outcomes per kelompok, source/output hash, durasi dan changed rows. |
| `Monitoring_Feature04` | Satu run per source execution; price scope, updated/missing, calculation scope, counts, status dan waktu. |
| `Monitoring_Feature04_Ticker` | Satu ticker/timeframe per run; required generation, requested columns, outcome dan error. |
| `Feature04_Notification_Outbox` | Satu event per run/type, atau ADHOC ticker/generation/error; payload reference, lease, next retry dan delivery state. |
| `Feature04_Column_Status` | Satu ticker/timeframe/feature column; source generation, calculation version, readiness/error dan legitimate NULL evidence. |
| `Feature04_Retry_Request` | Satu owner request/preview token; selected failure scope, parent run, dedup identity, lifecycle dan child retry run. |

Commit run terminal + outbox event atomik; dispatcher dalam worker mengirim hanya referensi run/event ke notifier.
Perlu memperluas allowlist/formatter `telegram-monitor` karena sekarang hanya menerima `Monitoring_Price_ALL`.
Pesan harga tetap segera dikirim; pesan indikator menyusul satu ringkasan per batch yang berisi tanggal, berhasil/eligible,
failed/missing-price, durasi dan ticker bermasalah. Contoh hipotetis: "Feature04 DAILY — 827/827 calculated; price missing 17".

**Urutan delivery sesuai pertanyaan user:** pesan hasil price lebih dahulu, pesan hasil Feature04 sesudahnya.
Pesan Feature04 SUCCESS hanya boleh dilepas ketika kedua kondisi benar: (1) notification price untuk execution yang sama
tercatat SENT dengan Telegram message ID (bukan sekadar HTTP accepted/in_progress atau SENT tanpa pesan karena suppression),
(2) seluruh member eligible telah dihitung, divalidasi dan outputnya committed untuk generation/version yang dipersyaratkan.
Kalkulasi boleh berjalan segera setelah price commit, paralel dengan pengiriman Telegram price; hanya delivery ringkasan
Feature04 yang menunggu kedua kondisi. Jika Feature04 selesai lebih dahulu, outbox menunggu price delivery.
Bila price notify gagal, dispatcher melakukan retry delivery price dengan execution ID dan dedup yang sama; pekerjaan
kalkulasi tetap berjalan. Pending delivery bertahan di outbox dan dapat direplay, tanpa mengulang price fetch.
Jika ada ticker gagal atau antrean tertahan, laporan PARTIAL/FAILED/NEEDS_REVIEW atau keterlambatan tetap diperbolehkan
setelah price delivery, tetapi tidak boleh mengatakan fully calculated/SUCCESS. Fully calculated mencakup ticker
eligible yang mempunyai candle; missing price tidak menjadi denominator kalkulasi dan tetap ditampilkan terpisah.
Batch SKIPPED tanpa input baru tidak menambah pesan indikator. Ini monitoring kalkulasi; alert trading breakout merupakan scope terpisah.
Outbox bertahan jika worker/notifier mati dan dapat retry setelah restart; POST 202/in_progress bukan bukti delivery SENT.
Dispatcher memastikan status SENT melalui log delivery sebelum menutup outbox, menggunakan acknowledgement/status read internal.
Untuk FAILED Telegram retry dibatasi dengan backoff, lalu disimpan untuk replay operator, tanpa mengulang TradingView/kalkulasi.
Dedup menahan pengiriman normal berulang; timeout setelah Telegram menerima tetapi sebelum log commit masih bisa menghasilkan
duplikasi. Tidak menjanjikan exactly-once delivery ke API Telegram.

### Biaya, rollout, acceptance dan rollback (menunggu perintah eksekusi)

- Full v3 backfill 844 ticker sebelumnya memerlukan sekitar 344 detik. Ini baseline serial dengan banyak write/verification,
  bukan SLA daily; daily tetap replay history tetapi biasanya menulis satu candle baru per ticker. Ukur compute/DB/latency
  untuk BBCA dahulu. Tambahan biaya satu worker selalu aktif dan polling; jumlah perubahan ticker menentukan work, bukan 844 scan jobs tiap poll.
- Runtime baru membungkus pure engine, tidak langsung menjalankan CLI backfill/manual dengan run ID lama. Docker build perlu
  memasukkan shared `features/feature04` dan pinned dependencies; root build repo dengan Dockerfile khusus worker,
  watch paths worker + shared engine, supaya perubahan engine benar-benar deploy. Price/Telegram watch paths tetap scoped.
- Forward migration + semua catalog/schema docs, least-privilege worker role (SELECT harga, write Feature04/control saja),
  atomic enqueue routines dengan privilege terukur, index queue/member/outbox berdasarkan query plans yang diukur.
- Pasang trigger + durably capture perubahan sebelum worker aktivasi. Bootstrap queue untuk seluruh source ticker dan
  hitung/validasi sebagai baseline; jangan mengasumsikan current dari equal max date/count atau mengisi ingestion timestamp lama.
  Simpan activation generation/version; perubahan selama bootstrap tidak boleh hilang. Canary BBCA dahulu, lalu seluruh eligible ticker.
- Acceptance: insert candle baru; correction lama mengubah downstream sesuai full engine; identical re-ingestion no-op;
  history pendek dengan NULL sah; zero-volume valid; invalid input reset; ticker baru; perubahan ketika worker sedang menghitung;
  source rollback tanpa queue; lease/restart/retry; writer manual lock; identity/DELETE; partial price run; notifier outage
  dan duplicate/in-progress requests. Canary tidak membutuhkan TradingView query atau Telegram send tanpa otorisasi tahap eksekusi.
- Rekonsiliasi startup dan berkala (usulan 1x/hari dalam worker) memeriksa source input fingerprints, missing target keys,
  versi, stuck generations dan notification outbox; enqueue hanya drift. Biaya full fingerprint scan harus diukur, bukan
  mengandalkan freshness per max date yang tidak menangkap koreksi lama.
- Rollback operasional: pause worker/dispatcher, pertahankan price cron dan queue capture agar pending work tidak hilang;
  kembalikan deployment notifier/price integration bila perlu. Tidak drop output/control/history; perbaiki lalu replay antrean.

Desain secara umum dicatat disetujui; urutan price Telegram SENT kemudian hasil Feature04 ditetapkan.
Detail terbuka: filter eligibility bila berbeda dari default. Implementasi/deployment menunggu perintah eksekusi user.

### Implementation plan: otomatisasi + retry gagal di Telegram (disetujui 2026-10-11)

#### Hasil inspeksi tambahan, read-only

Bukti baru: `verification/feature04/retry_design_inspection.json` dan `retry_design_railway.json`.

- Feature04: 55 kolom fisik = 3 identity + 50 feature outputs + 2 metadata. Seluruh 1.318.633 baris / 844 ticker memakai v3;
  v3 backfill log mempunyai 844 COMPLETED, tidak mempunyai FAILED. Ini keberhasilan backfill yang tercatat, bukan bukti bahwa
  setiap kolom sudah mempunyai status operasional individual; status tersebut belum ada.
- Ketujuh objek kontrol Feature04 usulan belum ada. Engine `calculate()` monolitik: error satu call dapat menghentikan ticker.
  Log lama bergrain run/ticker, bukan column; tidak bisa menyimpulkan kegagalan kolom dari NULL.
- Latest bar per ticker: tidak ada missing Feature row. EMA200 NULL pada 11 ticker dengan 62–189 bar (<200).
  SMI latest tersedia untuk semua ticker; 1.048 historical NULL adalah leading zero-range yang sebelumnya divalidasi.
  Latest `temp_high` NULL 771 ticker, `temp_low` NULL 490, `last_swing_high` NULL 5; ketidaktersediaan state ini mengikuti
  formula, bukan daftar retry. Pola candlestick nol dan breakout nol juga hasil sah.
- `Telegram_Command_Log` baru menyimpan RUN_PRICE/RUN_RECOVERY; satu FAILED RUN_RECOVERY lama adalah kegagalan command
  Railway, **bukan** kegagalan Feature04. Bot menu sekarang hanya dua price controls. Retry Feature04 tidak boleh menjalankan keduanya.
- PK target `(ticker,trade_date,timeframe)` dan source `(ticker,date)` sudah mendukung akses ticker. Read BBCA 2.113 observasi
  memakai bitmap scan PK + in-memory sort, execution 2,198 ms pada pemeriksaan ini; tidak perlu index harga spekulatif.
  Index kontrol baru tetap perlu EXPLAIN setelah fixture/rehearsal, sebelum deploy.

#### Definisi gagal, scope dan perilaku menu

Definisi disetujui user (2026-10-11, "both ya"): retry hanya error kalkulasi/validasi yang terstruktur, termasuk NULL yang terbukti
unexpected berdasarkan aturan availability. NULL warmup, zero-range SMI, inactive tracking dan pre-confirmation swing
bukan failure. SOURCE_INVALID ditampilkan "Perlu perbaikan data harga"; tombol recalculation tidak akan memperbaiki source.
NULL yang sah tidak masuk daftar retry. Dependency closure untuk indikator yang saling terkait juga sudah disetujui.

Menu `/feature4`, label untuk pengguna:

```text
Feature 4
  [Lihat status]
  [Ulang ticker gagal]
  [Ulang indikator gagal]

Ulang ticker gagal
  Pilih batch bermasalah (default batch terbaru yang masih punya failure aktif)
  Pilih [Semua ticker gagal di batch ini] atau satu ticker
  Ringkasan pilihan -> [Jalankan] [Batal]

Ulang indikator gagal
  Pilih batch -> ticker -> hanya indikator yang statusnya gagal
  Pilih [Semua indikator gagal] atau satu indikator/kelompok terkait
  Ringkasan pilihan, termasuk indikator terkait yang harus ikut -> [Jalankan] [Batal]
```

- Daftar paginated; tampilkan hanya failure yang masih berlaku, bukan kegagalan lama yang sudah pulih. Batch/ticker boleh
  dipilih; tidak otomatis mencakup seluruh sejarah atau seluruh market. Retry ticker menghitung seluruh feature untuk
  ticker yang dipilih; ticker sukses lain tidak disentuh. Retry indikator memperbarui hanya scope kolom gagal + dependency closure.
- Preview dibuat read-only dengan token opaque server-side, TTL 15 menit, terikat owner Chat ID, batch, ticker,
  error attempt, source generation dan versi. Telegram callback membawa ID/action pendek (<64 bytes), bukan nama SQL.
  `Jalankan` transaksi atomik: dedup telegram_update_id/request token, cek failure/generation saat ini, lalu enqueue dan audit.
  Duplicate click mengembalikan request yang sama; request aktif dengan scope yang sama tidak membuka job ganda.
- Jika sudah pulih: "Sudah selesai, tidak perlu diulang". Jika source/failed scope berubah sejak preview: tunjukkan status
  terbaru dan minta pilih ulang; jangan diam-diam memperluas scope. Bila tidak ada failure: "Tidak ada kalkulasi gagal".
  PENDING/PROCESSING tidak dianggap failure; expired lease dipulihkan worker, bukan double claim dari tombol.
- Auto retry lima attempt/generation tetap berjalan. Manual retry yang valid membuka retry cycle baru dengan cap lima
  attempt, menjaga lifetime attempt monotonik dan audit lama. Cooldown/dedup berdasarkan scope, bukan global price-service
  cooldown yang akan memblokir perbaikan ticker berbeda. SOURCE_INVALID/BLOCKED_DEPENDENCY menyatakan akar masalahnya.
- Telegram-trigger hanya enqueue melalui routine EXECUTE dengan izin terbatas; tidak menulis Feature values, menjalankan
  arbitrary SQL, atau memanggil TradingView/Railway Run Now untuk retry Feature04. Semua handler tetap memeriksa webhook
  secret dan owner Chat ID. Existing command log dapat memakai TRIGGERED sebagai "request accepted/enqueued" dengan
  request ID di kolom reference baru; `railway_reference` tetap khusus price command.

#### Dependency dan per-column freshness

| Pilihan gagal | Scope kalkulasi/penulisan yang konsisten |
|---|---|
| ADX14, RSI14, ATR14, SMA20/50, EMA50/200, inside bar | Formula mandiri; full-history replay untuk warmup/state, write kolom terpilih. |
| EMA12 atau EMA26 | EMA terpilih serta downstream MACD, MACD signal, MACD histogram. EMA upstream lain dibaca/dihitung sebagai dependency, ditulis hanya bila juga gagal/stale. |
| MACD/MACD signal/MACD histogram | Kelompok tiga MACD; EMA12/26 dihitung sebagai upstream, tidak overwrite yang current. |
| Salah satu Bollinger band | Ketiga band dalam satu kelompok; SMA20 dihitung/dites sebagai dependency dan identitas middle-band. |
| SMI atau salah satu state/break swing | Sembilan kolom SMI/swing dalam satu replay causal. Tidak memperbarui SMI saja sambil meninggalkan state lama. |
| Satu pola candlestick | Hanya pola tersebut dengan candle settings/lookback asli; pola lain tidak diubah. |

Hitung dependency upstream dari source; jangan memakai nilai target lama sebagai seed. Closure juga menyertakan dependents
yang menjadi stale bila upstream berubah; tampilkan closure sebelum enqueue. Shared formula calls menghasilkan coherent
multi-column bundle. Kolom identity/metadata tidak boleh dipilih sebagai indikator; allowlist 50 outputs dari engine.
Provider/symbol mapping juga divalidasi; perubahan yang memengaruhi source contract harus invalidate pekerjaan, walaupun OHLCV sama.

`Feature04_Column_Status` mempunyai PK `(ticker,timeframe,feature_column)` (sekitar 42.200 row untuk 844 ticker),
bukan 66 juta row per candle/column. Simpan requested/completed generation, source-input fingerprint,
version, dirty_from/validated-through, status PENDING/PROCESSING/SUCCESS/FAILED/BLOCKED, error code/message,
last attempt/retry cycle dan latest availability + expected NULL counts/reasons. Attempt log menyimpan outcome/range
per kelompok/column sebagai structured JSON. SUCCESS berarti validated output current, termasuk expected NULL.
Actual unexpected NULL/mismatch/nonfinite post-availability = VALIDATION_FAILED; unavailable upstream = dependency failure
yang menunjuk root, bukan 50 error independen. Library/source/DB fatal failure dicatat di ticker attempt, kolom BLOCKED.
Validator memakai aturan per-segmen valid, native pattern codes dan toleransi float; tidak menganggap kode 80/200 atau
SMI floating overshoot kecil sebagai error. Definisi formula tetap v3.

Untuk generation sama dan versi sama, hasil kelompok sukses boleh commit walaupun kelompok lain gagal; kelompok gagal
tidak ditimpa, statusnya FAILED/stale. Retry indikator menulis hanya selected closure dari dirty date sampai latest.
Field target lama pada kelompok gagal bukan current: **status kolom wajib dipakai untuk readiness**; existing row-level
`calculation_version`/`calculated_at` tidak membuktikan semua kolom fresh. Ticker SUCCESS hanya jika seluruh 50 kolom SUCCESS
pada generation/version yang diperlukan; NULL sah tidak menghalangi sukses. Ini revisi kontrak atomisitas awal per-ticker:
set write terpilih + status/log commit atomik, masing-masing dependency bundle lengkap, bukan partially written bundle.
Formula-version upgrade tetap wajib full-ticker atomic recalculation; column retry tidak membuat mixed formula versions.
Generation berubah saat retry: hasil dibuang SUPERSEDED; queue otomatis full refresh menangani source terbaru,
request lama tidak boleh melaporkan seleksi kolom lama sebagai pemulihan source baru. Retry source unchanged tidak perlu
menambah source generation, tetapi memakai work/request revision terpisah agar gagal lama tidak menutup attempt baru.

Queue per ticker menambahkan requested column mask, work revision dan retry-cycle reference; claim memotret ketiganya.
Perubahan source selalu membuka scope ALL, sehingga prioritasnya mengalahkan retry parsial source lama. Scope dua request
boleh digabung hanya jika generation/version sama dan masing-masing membership tetap mencatat pilihan asli.
Trigger price cukup menaikkan ticker generation; tidak perlu memperbarui 50 status rows per candle dalam transaksi harga.
Readiness/failure views membandingkan completed column generation terhadap requested ticker generation; failure dari source
lama tidak ditampilkan sebagai failure aktif source baru. Worker membuat status PENDING untuk scope yang sedang diproses.
Reset retry budget manual berlaku untuk request/kelompok yang dipilih, tidak untuk indikator gagal lain yang tidak dipilih.

#### Monitoring retry dan urutan Telegram

Pembagian service yang disetujui:

| Service | Peran Feature04 | Tidak dikerjakan service ini |
|---|---|---|
| `telegram-trigger` | Menerima webhook/command owner, menampilkan menu status dan retry, memvalidasi callback/preview, dedup click, lalu memanggil routine DB terbatas untuk enqueue retry. Command price/recovery lama tetap memakai Railway Run Now. | Tidak menghitung indikator, tidak menulis Feature04, dan retry Feature04 tidak menjalankan price cron. |
| `feature-04-worker` (baru) | Membaca queue otomatis/retry, claim per ticker, replay history, menulis bundle kolom yang valid, memperbarui status/log/run/outbox, dan melanjutkan ticker berikutnya bila satu ticker gagal. | Tidak menerima Telegram webhook dan tidak mengambil data TradingView. |
| `telegram-monitor` | Menerima private notify untuk execution/run yang sudah committed, membaca monitoring/outbox, memformat dan mengirim hasil price/Feature04, serta mencatat delivery dedup. | Tidak menghitung ulang indikator dan tidak memutuskan scope retry. |

Kedua service Telegram tetap event-driven tanpa cron. `telegram-trigger` bangun karena webhook Telegram; `telegram-monitor`
bangun karena private notify dari price job/worker. Worker Feature04 satu-satunya service baru dan berjalan terus sebagai
consumer queue. Menu retry hanya membuat durable request; worker yang mengeksekusinya. Acknowledgement "diterima" berasal
dari trigger, sedangkan hasil final berasal dari monitor. Secret bot tetap di service Telegram; worker hanya memerlukan
database dan shared private-notify credential, tanpa token Telegram.

Retry menjadi child run bertipe `RETRY_TICKER` atau `RETRY_COLUMN`, menaut ke parent price/Feature04 run.
Parent summary historis tidak ditimpa; error attempt lama tetap ada, current status dan child recovery diperbarui.
Pesan awal: "Permintaan ulang diterima" dengan jumlah ticker/indikator dan scope terkait. Pesan akhir memakai child run ID
untuk dedup; laporkan selected scope yang pulih, yang masih gagal dan status keseluruhan ticker/batch.
Contoh: "ADX BBCA berhasil dihitung ulang; ticker masih PARTIAL karena SMI belum pulih" tidak boleh menjadi
"Feature04 fully calculated". Request selesai berbeda dari ticker semuanya current.
Auto batch dan child run tetap menunggu parent price Telegram SENT dengan message ID sebelum pesan hasil Feature04.
Acknowledgement command boleh langsung. ADHOC/rekonsiliasi tanpa price run memakai event origin sendiri, tidak menunggu
price execution yang tidak ada. Telegram failure tidak membuka ulang kalkulasi yang sudah sukses; outbox hanya retry delivery.

#### Fase implementasi dan kriteria selesai

| Fase | Perubahan konkret | Validasi / exit gate |
|---|---|---|
| 1. Kontrak & engine diagnostics | Registry dependency/50 columns + group result/error/availability di `features/feature04`; refactor memakai rumus/seed yang sama, strict `calculate()` tetap kompatibel. | Existing engine tests + exact equal outputs old/new pada fixtures dan source snapshot BBCA/GOTO serta ticker history pendek/flat; fault injection ADX dan SMI menunjukkan isolasi error/closure. |
| 2. Database control | Forward migration baru untuk tujuh tabel, routines enqueue/claim/retry/status, column/request revisions, price trigger dan permission roles; katalog seluruh tabel/kolom/routines. Forward alter `Telegram_Command_Log` tambah nullable `feature04_request_id`, tanpa mengubah histori price command. | Rollback DDL rehearsal, constraint/grant checks, source+enqueue atomic rollback, request dedup dan generation race; measured queue/failure/lease query plans. |
| 3. Worker | `apps/feature-04-worker`: serial ticker, full causal replay, selective bundle writes, per-column status, retry/backoff/leases, source and work revision checks, startup reconciliation dan notification outbox. | Commit/readback closure sesuai source; unrelated fields/tickers/timestamps unchanged; fatal DB exception rollback; duplicate/restart/superseded claims; 5.000-row guard. |
| 4. Price/monitor integration | Transaction-local execution ID, batch membership/sealing di `apps/idx-price-cron/price_update.py`; allowlist/format/status acknowledgement dan inline Feature04 menu di `apps/telegram-monitor`. | Partial/empty price batch, strict price-message SENT gate, restart between commit/POST, delivery 202/SENDING/FAILED, suppressed-message gate; mock Telegram, tanpa live send. |
| 5. Telegram control | `/feature4` + paginated failure views, token preview, run/cancel, atomic request enqueue/audit di `apps/telegram-trigger`; fungsi DB allowlisted, tidak lewat Railway Run Now. | Owner/webhook checks, forged/expired callback, stale selection, repeat Telegram update/click, no-failure no-op, per-scope cooldown; successful scopes excluded. |
| 6. Canary BBCA | Deploy satu worker dengan allowlist sementara BBCA dan per-column bootstrap dari source terbaru; test ticker retry dan ADX/SMI column retry via controlled fixtures/rollback rehearsal. | Readback semua 50 outputs, force group failure yang tidak merusak source, retry selected closure only; existing Feature01/price unaffected; live owner Telegram test hanya setelah tahap eksekusi diotorisasi. |
| 7. Semua eligible & docs | Lepas canary setelah pass; durable queue capture sebelum activation, baseline verify 844 ticker, reconcile drift. Catat service/watch paths/IaC dan version/readiness contract. | Semua queue/column statuses benar, 844 source coverage tepat tanpa menyamakan max date dengan freshness; error output tak dianggap current; operational monitoring+retry delivery diverifikasi, tepat deployment SUCCESS. |

File baru/utama yang direncanakan: worker Dockerfile/requirements/README/tests; shared Feature04 dependency/diagnostic
modules + tests; forward SQL migration (nomor ditentukan dari main saat implementasi, semua applied migrations immutable);
price/telegram handler dan tests; `.railway/railway.ts`; `FEATURE04_TECHNICAL_INDICATOR.md`, `FEATURE04_COLUMN_DEFINITIONS.md`,
`DATABASE_SCHEMA.md`, `DATABASE_CATALOG.md`, `DATABASE_CHANGELOG.md`, `RAILWAY_CHANGELOG.md`, `PROJECT_CONTEXT.md`, error ledger
dan verification evidence. AI allowlist/provider tidak masuk scope. Build harus membawa shared engine dan watch path-nya.

Acceptance khusus retry: (a) ticker A gagal, ticker B sukses tidak ikut recalculated; (b) ADX gagal hanya ADX ditulis,
(c) SMI gagal kesembilan state columns coherent, (d) EMA12 pulih dan MACD downstream ikut valid, (e) untouched columns
preserve value/calculated_at jika row payload tidak berubah, (f) valid NULL tidak menjadi infinite retry,
(g) unexpected NULL yang dibuktikan masuk failure, (h) same-generation manual retry membedakan cycle dari source version,
(i) new price ketika retry berlangsung tidak kehilangan refresh, (j) run selesai dengan selected indicators pulih tidak
mengklaim ticker seluruhnya sukses, (k) parent price notification mendahului Feature04 result, (l) DB/Telegram outage
tidak mengulang TradingView atau menghapus failure history.

Rollback: pause worker/retry enqueue endpoint, pertahankan durable price queue capture dan semua audit; restore deployment
handler bila perlu. Jangan menghapus status ketika output sebagian belum current. Replay pending setelah perbaikan;
monitor memberi status belum selesai sampai semua dependencies valid. Migrasi tidak dibatalkan dengan menghapus tabel/data.

Kedua ambiguitas material sudah diputuskan user (2026-10-11, "both ya"): error nyata termasuk unexpected NULL yang terbukti,
NULL sah dikecualikan, dan dependency closure wajib. Pilihan batch/ticker disediakan menu, default latest unresolved.
Implementation plan memakai keputusan tersebut dan disetujui user pada 2026-10-11; belum ada perintah go eksekusi/deployment.

## FASTLANE-UNIFIED — dua profil dan satu AI untuk memahami serta menjalankan permintaan

**Persetujuan menyusun prompt/desain, 2026-10-19 (kata user):** "Okay, buatkan prompt ya. Buat 2 lane terpisah. 1 existing, 1 lagi adalah AI router yang digabung dengan AI pelaksana. Jadi bisa fallback jika diperlukan. Also, sebelum buat prompt, please inspect current infra dulu agar prompt tidak contradict dengan kondisi backend. Semua yang berkaitan dengan ORC dependensinya harus di cek agar perubahan ini tidak hanya isolated."

Inspeksi read-only selesai terhadap Orc, BFF, SQL Governor, Python sandbox, Web Governor, audit store,
Postgres utama dan web, sumber Git, koneksi credential/reference, batas/flag nonrahasia dan tabel operasional.
Baseline main `7c8712b`, aplikasi Orc/BFF aktif `5679bd5`. Bukti nonrahasia:
`prompts/fastlane_unified/INFRA_INSPECTION.json`; batas verifikasi/notifikasi Postgres dicatat di brief.

Draft prompt: `prompts/fastlane_unified/DRAFT_SYSTEM_PROMPT.md`.
Spesifikasi dua jalur, perubahan kontrak antarlayanan, fallback dan acceptance:
`prompts/fastlane_unified/README.md`. Keduanya **belum dimuat ke runtime**.

Usulan dua pilihan EDGE: Fast — Existing dan Fast — Unified. Pertahankan lane=fast agar semua batas dan
perlakuan fastlane tetap konsisten; tambahkan routing_mode existing/unified yang tervalidasi dan disimpan
per request. Standard tidak diubah. Existing tetap default; Unified berada di balik gate baru yang belum
ada. Jangan mematikan router global atau hanya menempel prompt pada turn yang masih dikunci CLARIFY.
Pilihan model user tetap sama, backend tetap menjaga tool/data ownership, biaya melalui batas yang ada,
statistik, sumber angka, readiness, queue/lease/Stop, penyimpanan dan audit. Fallback tidak me-replay
pekerjaan yang sudah berjalan. Inspeksi menemukan output/metadata routing memengaruhi lebih dari prompt:
insight-v2, judul, facts/memori, pending plan, fingerprints, quick choices dan audit harus ikut ditangani.

User belum memerintahkan eksekusi kode atau deployment untuk item ini. Implementation agent brief siap
pada dokumen tersebut; uji A/B berbayar, default baru atau perubahan live menunggu perintah eksekusi.

## M209 — kolom tersimpan berjendela tetap dibaca, tidak dihitung ulang (disetujui 2026-10-23; execution plan di EXEC.md EXEC-M209)

User 2026-10-23: "Oke untuk opsi 1 dan 2." Disetujui:
- (1) katalog COLUMNS menampilkan sumber dan jendela setiap kolom `STORED_VARIANT`, diturunkan dari
  `AI_calculation_catalog`;
- (2) kalimat prompt tersimpan dibuat umum, dengan contoh benar dan salah.

Opsi 3 (uji ulang berbayar) belum diputuskan. Eksekusi menunggu execution plan dan "go". User juga meminta penelusuran
cara jendela F02, F03, F05 dan F06 dihitung (ERRORS M209). Hasilnya menentukan isi keterangan opsi 1.

Hasil penelusuran (ERRORS M209, job `b6a79f0d`): jendela F02/F06 = N sesi milik saham itu (hari saham diperdagangkan
siapa pun). Untuk 32 dari 844 saham, 20 sesi lebih panjang dari sebulan kalender (TGUK 280 hari). Keterangan opsi 1
harus menyebut definisi sesi ini, dan jawaban harus menyebut rentang tanggal jendela bila lebih panjang dari yang user
sebut.

## INDEX — next phase: propose daily update routing

User approved and completed the separate INDEX historical bootstrap and stock+INDEX vocabulary on
2026-10-25 ("Ok, jalankan"). Execution/results: EXEC.md, DATABASE_CHANGELOG.md,
FEATURE_VOCABULARY.md, verification/ihsg_feature_aggregation/bulk/. The accepted 31-Aug sample,
F05 INDEX five-column cleanup and historical load are complete; do not repeat their old initializer.

Next phase remains a **proposal**, not permission to enable daily jobs. Design the metadata-derived
split for existing price-driven Feature01/04 workers and broker-driven Feature02/03/05/06 outputs,
including queue/status/checkpoint/Telegram/retry and explicit AI-access dependencies. Preserve stocks
and bonds, source NULL volume/frequency, current formulas and exact recent-correction behavior.
Feature04 checkpoint fingerprints include asset_type; do not blindly rename equity state to index.

Current INDEX histories: F01/F04 2018-01-02..2026-10-23; F02/F03/F05/F06 2016-01-04..2026-08-31.
Broker aggregates retain all raw symbols/each board; not official historical IHSG constituents.
Do not manufacture broker dates beyond source availability or repair old source gaps implicitly.

Existing legacy workers can recreate IHSG rows in shared tables after new prices; no silent pause,
queue deletion, new schedule or routing patch was authorized by the historical bootstrap. Current
readback still has zero legacy IHSG rows. Propose the daily design and obtain the user's go before
its implementation. The vocabulary is static release metadata and needs no daily cron or service.

## EVENT-ANNOTATION — satu tabel anotasi corporate action + insider untuk EDGE (desain disetujui, belum "go")

**Keputusan user, 2026-10-25 (kata user):** "bikin satu table yang isinya adalah kombinasi dari corporate action dan
insider. Goal-nya adalah nanti di front end akan ada satu sumber source di mana setiap annotation akan refer ke satu
table ini"; atas pertanyaan desain: "1: A" (satu baris per kejadian, tanggal lain di kolom), "2: Tidak pakai kalender
ekonomi", "3. A" (dibaca front-end EDGE dulu, bukan AI), "4. B" (diperbarui terjadwal), dan "data origin perlu
dilampirkan di dalam sumber".

Usulan tabel `idx_event_annotation` (nama belum final): `event_key`, `event_family` (CORPORATE_ACTION, INSIDER),
`event_type`, `event_subtype`, `ticker`, `instrument_code`, `annotation_date` + `annotation_date_role`, tanggal
cum/ex/record/pay/start/end, angka bertipe numeric dengan satuan, kolom insider (`holder_*`, `broker_code`,
`data_origin` IDX/KSEI, `is_estimated_price`), `source_payload` jsonb verbatim, `source_endpoint`, `source_fetched_at`,
`ingestion_time`, `load_run_id`. Sumber: Stockbit `/corpaction/{type}?year=` (10 tipe, tanpa `economic` dan `ipo`)
dan `/insider/company/majorholder`. Uji tarik 2026-10-25: 22.019 baris corporate action (termasuk 2.760 economic yang
dikeluarkan), 103.788 baris insider unik, 964 ticker, 2017-10-12 s.d. 2026-10-23 (belum dimuat ke database).

**Arahan user, 2026-10-25 (kata user):** "Kalau insider, kita harus menunjukkan atau show current percentage compared to previous percentage. Siapa yang beli, apa broker dan sebagainya. Tapi kalau corporate action seperti dividend, stock split, dan lain-lain, hanya cukup tunjukkan tanggalnya saja dan jenis corporate action. Detailnya nggak gitu penting." Usulan diringkas: corporate action hanya `event_type` + `annotation_date` (+ peran tanggal), detail tetap di `source_payload`; insider membawa `action`, `holder_*`, `broker_code`, saham dan persen sebelum/sesudah/perubahan, `pct_quality_flag`, harga, nilai, `data_origin`. Contoh 10 + 10 baris dikirim ke user dalam Excel (belum disetujui).

**Keputusan user, 2026-10-25 (kata user):** "Kolom Excel sudah sesuai. Warna terstruktur ikut. Dilakukan di railway." (kolom usulan disetujui; waran terstruktur ikut; penarikan terjadwal berjalan di Railway).

**Keputusan user, 2026-10-25 (kata user):** "Current % Change % Ini saja yang perlu ada" (`pct_before` dikeluarkan; persen insider = `pct_after` dan `pct_change` dari Stockbit). Cek 2026-10-25: keduanya tidak bisa dihitung dari kolom saham saja (saham beredar tidak ada di sumber), tetapi saling mengecek dalam satu baris: `pct_change` ≈ `pct_after` × `shares_change` ÷ `shares_after` cocok di 100.788 dari 101.495 baris yang bisa dicek (99,3%); `pct_quality_flag` diganti ke cek dalam baris ini (OK, ROUNDING, INCONSISTENT, NOT_CHECKABLE, INVALID_SENTINEL), sehingga batas 30 hari tidak diperlukan.

**Arahan user, 2026-10-25 (kata user):** "update ini akan dilakukan secara daily atau secara ad hoc. Baca update data MD sudah ada di Git. Jadi nanti kamu kirim dulu scriptnya ... Yang tujuannya adalah untuk tarik data ... akan dapat dua kan, call action dan insider. Dari dua data ini nanti akan dibuatkan satu Excel yang seperti kamu kirim barusan. Propose ke saya nama tabelnya apa? Jadi total ada tiga table, right?" Usulan nama: `stockbit_corporate_action`, `stockbit_insider_transaction`, `idx_event_annotation` (menunggu konfirmasi). Pola mengikuti `UPDATE_TABLE.md`: tarik Stockbit dengan token di PC user, simpan di PostgreSQL Railway, tabel gabungan dihitung dari dua tabel sumber.

**Arahan user, 2026-10-25 (kata user):** "Kenapa tidak scriptnya di [Railway] saja? Dan saya akan kasih bearer token yang bisa dirunning oleh agent untuk mengupdate ... datanya tidak diupdate setiap hari ... Just need to ensure ketika diupdate, maka akan continue from latest data point. Tidak duplicate, tidak missing value, atau tidak ada gap. Mungkin di updated MD bisa dipisah ya, per table. Dan dibuat section khusus untuk 3 table ini". Usulan: job ad hoc di Railway, token diberikan user per putaran dan dipasang sementara sebagai variabel lalu dihapus (pola `scripts/onboarding/run_job.sh`); setiap putaran menarik ulang seluruh sumber (±10 menit) dan merekonsiliasi dengan isi tabel; `UPDATE_TABLE.md` dipisah per kelompok tabel.

**Keputusan user, 2026-10-25 (kata user):** "kalau misalkan saya tarik, maka datanya akan ditarik secara full"; "Untuk saat ini, tidak perlu bikin service baru. Tapi untuk source script dan lain-lain bisa ditaruh di Git"; "update [UPDATE_TABLE.md] juga boleh diupdate to let the AI and user know how the script works kemudian table tersebut sudah mulai diupload ke Postgres konfirmasi kalau masih ada yang ambigu". Service penarik Stockbit tersendiri dicatat di `FUTURE_PLAN.md` (STOCKBIT-PULLER).

Pertanyaan terbuka:
- Token di Railway: belum ada mekanisme pembaruan Stockbit JWT otomatis di repo (runner broker summary memakai token yang diganti manual, `apps/stockbit-broker-backfill/README.md`); JWT uji 2026-10-25 berlaku sekitar 1 hari.
- 20 baris dengan angka rusak (D21): `pct_after`/`pct_change` dikosongkan; tidak bisa dihitung dari baris itu sendiri.
- Kunci insider tanpa ID transaksi: aturan upsert saat refresh (D21).

## TERMINAL-CACHE-FIRST — chart langsung dari cache browser, lalu diperbarui (disetujui masuk rencana 2026-10-26)

**Persetujuan, 2026-10-26 (kata user):** "Oke, masukkan ke plan ya, inspek dulu arsitektur kita sebelum melakukan
perubahan terkait dengan hal ini."

Usulan (dari jawaban 2026-10-26 atas "Misalkan saya buka Antam ... kemudian saya close, kemudian saya buka Antam lagi"):
halaman mengingat daftar berkas terakhir per ticker (sha256), menggambar chart dari cache browser (IndexedDB
`terminal-files`, EXEC-TERMINAL-SPEED) tanpa menunggu sesi, daftar ticker dan `/bundle`, lalu menanyakan `/bundle` dan
memperbarui chart diam-diam bila ada berkas baru, dengan tanda "memperbarui…" selama data mungkin belum terbaru.
Dasar ukur: kunjungan kedua ANTM chart 2,5 s, 2,2 s di antaranya menunggu daftar ticker dan `/bundle` (`?perf=1`,
live check 2026-10-26).

Syarat user: inspeksi arsitektur dulu sebelum perubahan apa pun. Inspeksi mencakup: urutan muat `src/data/live.ts`
dan `src/main.ts`, alur worker (`src/data/worker.ts`), kapan sesi/kuota diperiksa (data tidak boleh tampil tanpa sesi
sah), penanganan berkas yang berganti sha256 sesudah publikasi, dan daftar referensi ticker/broker tanpa sha256.

Pertanyaan terbuka: apakah data lama boleh tampil sebelum sesi diperiksa (keamanan: perangkat bersama), dan bentuk tanda
"memperbarui…".

## MONITOR-REVAMP — tampilan halaman Monitor (AI) mengikuti AI_revamp.html (disetujui 2026-10-29, dieksekusi 2026-10-30)

**Status: dieksekusi, lihat EXEC-MONITOR-REVAMP di `EXEC.md`.**

**Permintaan, 2026-10-29 (kata user):** "boleh cek BFF sheet monitor ... HTML yang mana kita akan fully replace dan fully
revamp just the front end side ... Kita tidak akan menambah fitur apapun". Acuan: `AI_revamp.html` (prototipe statis:
CSS Design Spec + JavaScript tanpa API, data contoh di dalam file; diperiksa dari kodenya).

**Keputusan user, 2026-10-29:** fitur prototipe yang belum ada: A1 mode Full/Docked "tidak perlu ada dulu"; A2 Data scope
"non aktifkan dulu as kondisi sekarang"; A3 action bar di atas kotak pesan "abaikan"; A4 info run "sudah ada" (tab Flow,
`ResponseFlows`); A5–A10 "pakai existing" (halaman kosong, tombol Revise per field tidak dibuat, grafik CI tidak dibuat,
Stop & send, Enter untuk kirim, side chat sebagai panel sendiri). B "ensure tetap ada semua": tab Terminal / Backtest /
Screener, notifikasi, Support, Research, menu akun, "Show n more rows", "Hambatan proses" di Sources, alamat `/c/<id>`.
Lalu: "1. Agree, pastikan 1:1 ya tampilan, interaksi"; "2. HTML baru" (label mengikuti prototipe); "3. Terang dan gelap",
tema awal "Terang" (pilihan yang tersimpan tetap dipakai). Prinsip: "setiap keputusan ... berdasarkan kode dan live
condition", bukan asumsi.

Isi:
- Pendekatan: markup dan CSS `static/index.html` mengikuti prototipe 1:1 (tampilan dan interaksi) untuk bagian dalam
  ruang lingkup; logika, `edge-client.js`, `edge-view.js` tetap; kata-kata di `edge-labels.js` mengikuti prototipe.
- Tahap: (1) baseline: screenshot tiap keadaan halaman sekarang (pratinjau `preview/edge_preview.py`) dan semua tes
  edge-bff; (2) token Design Spec (terang + gelap), tema awal terang; (3) komponen per area: top bar (dengan item B),
  panel kiri, kartu jawaban, rencana, temuan, tabel, kotak pesan, Details (Flow / Sources), menu, dialog, side chat;
  (4) tes disesuaikan hanya di bagian tampilan, tidak ada tes perilaku yang dihapus; (5) file standalone hasil revamp
  untuk review user sebelum deploy; (6) deploy edge-bff, verifikasi live, catatan EXEC / README / RAILWAY_CHANGELOG.
- Halaman Terminal, Backtest dan Screener (aplikasi Vite terpisah dalam iframe) tidak berubah.

## TERMINAL-ASSETS — tambah aset lewat search, legend + pengaturan, Flow Timeline per aset, Brush/Text di Flow (dieksekusi 2026-10-28)

**Permintaan, 2026-10-28 (kata user):** "Saat ini yes, kita bisa gambar trendline langsung di panel bawah. Tapi untuk draw
dan lain-lain, brush function-nya tidak tersedia di panel yang bawah. ... ketika kita add asset, maka yang keluar adalah
search box exactly sama seperti kalau kita search ticker. Dan kemudian kalau kita add di asset, maksimal 2 lah ya.
Tampilannya seperti screenshot terlampir. ... gimana caranya kita bisa edit aset tersebut? Mau display it as a line
chart dan lain sebagainya. ... ketika kita add satu aset, maka saya minta untuk flow timeline juga keluar di bagian
bawahnya." Jawaban atas konfirmasi: "1. OK 2. Yes 3. A 4. Yes 5. OK", lalu "Coba jalankan dulu ... panel sebelah kanan
adalah belongs untuk main ticker. Menambah aset hanya menambah flow timeline di bawah. Badge untuk aset flow timeline
juga harus jelas."

Keputusan: (1) Brush dan Text ditambahkan ke Flow (Fib, XABCD, Long position tetap di chart harga); (2) maksimal 2 aset
selain ticker chart; (3) opsi A: setiap aset punya Flow Timeline sendiri, bertumpuk; (4) filter Flow aset diatur
sendiri, default sama; (5) setiap aset skala sendiri (aset pertama sumbu kanan, berikutnya skala sendiri tanpa label;
pilihan Scale di tab Style). Default yang saya pakai karena tidak dijawab: persentase legend = perubahan dari candle
sebelumnya (Return di mode Return); hanya mode live, fixture tetap 1:1.

Dieksekusi: EXEC.md EXEC-TERMINAL-ASSETS, ERRORS "EXEC-TERMINAL-ASSETS".

## TERMINAL-BS-SIDE — Broker summary kiri-kanan, Alt+B, crosshair biru (dieksekusi 2026-10-28)

Dieksekusi: EXEC.md EXEC-TERMINAL-BS-SIDE, ERRORS "EXEC-TERMINAL-BS-SIDE".

## BACKTEST-LOAD — halaman Backtest secepat Terminal (selesai 2026-10-27)

Dieksekusi dan selesai: EXEC.md EXEC-BACKTEST-LOAD, ERRORS "EXEC-BACKTEST-LOAD", M253, M254, BACKTEST_END_TO_END.md
bagian 17.

## BACKTEST-SPIN — putaran loading di halaman Backtest (selesai 2026-10-27)

Dieksekusi dan selesai: EXEC.md EXEC-BACKTEST-SPIN, ERRORS "EXEC-BACKTEST-SPIN".

## PUBLISHER-SPEED — dipindah ke `EXEC.md` EXEC-PUBLISHER-SPEED (go 2026-10-29)

Dipindah pada 2026-10-29 setelah "go" user; persetujuan, temuan dan rencana ikut dipindah.

## SCREENER — EDGE Screener dari prototipe `screener EDGE layout.html` (go 2026-10-28; dieksekusi di EXEC.md EXEC-SCREENER)

Dipindah ke `EXEC.md` EXEC-SCREENER pada 2026-10-28 setelah "go" user (persetujuan, jawaban P1-P23 dan pertanyaan yang
masih terbuka ikut dipindah). Laporan: `verification/screener/AUDIT.md`.

## EDGE-MULTIUSER — EDGE untuk user eksternal di semua tab (disetujui sebagai syarat 2026-10-28; DIPENDING 2026-10-28; dibuka lagi 2026-11-11: pendaftaran sendiri, login dibangun di BFF 2026-11-16)

**Persetujuan, 2026-10-28 (kata user):** "Also, ini nanti akan multiuse,r jadi infrastruktur harus bisa di scale UP + efficient
cost wise." Lalu atas pertanyaan P29 (siapa "banyak user"): "External / Ini termasuk tab2 lagi ya monitor, terminal, backtest juga".

- **Lingkup:** akun user dan login (saat ini satu owner `EDGE_OWNER`, satu login), identitas dan kuota terminal-api per user
  (saat ini satu akun gateway dengan override kuota TEMPORARY), keadilan dan batas komputasi per user di Backtest dan Screener,
  pembatas sign-in per user, edge-bff lebih dari satu replika (state di memori proses), biaya per user, dan izin data untuk
  user eksternal. Dasar: `verification/screener/AUDIT.md` bagian MULTI-USER SCALE AND COST (6d) dan keputusan P29-P34 di
  `EXEC.md` EXEC-SCREENER.
- **Hubungan dengan Screener:** Screener Phase 1 dibangun siap multi-user (semua data berkunci `owner_key`, batas per user,
  cache bersama tanpa data user) dan tidak menunggu item ini.
- **Pertanyaan terbuka:** cara user mendaftar (undangan saja, daftar sendiri, atau penyedia login luar); apakah ada paket atau
  kuota berbeda per user; izin data untuk tampilan ke user eksternal (harga, broker summary Stockbit, corporate action,
  insider); target jumlah user harian dan user bersamaan; apakah AI EDGE (chat) juga terbuka untuk user eksternal dan
  anggarannya per user.

**Rencana disusun, 2026-10-28 (read-only; belum "go"):** `verification/edge_multiuser/AUDIT.md` (rencana lengkap, enam tahap,
model biaya, keputusan MU1-MU26) dan ringkasan `verification/edge_multiuser/RINGKASAN.md`; bukti per area di folder yang sama.
- **Temuan utama:** chat AI (Monitor) memproses satu pesan untuk semua user (rata-rata 100-200 s per run); Backtest satu job
  untuk semua user, urut kedatangan; satu akun terminal untuk semua user dengan kuota dimatikan sementara; mode "manual" bisa
  memperlihatkan pertanyaan user lain begitu ada user kedua (M259 terkait); pembatas salah sandi berbagi alamat proxy; tidak
  ada anggaran AI per user; izin data per sumber belum tercatat.
- **Tahap:** (1) pengamanan, (2) akun user dengan undangan admin, `edge-private` menjadi admin, (3) akun terminal per user
  plus akun layanan worker, (4) keadilan dan anggaran per user, (5) privasi dan izin data, (6) siap luncur.
- **Biaya (perkiraan):** sekarang sekitar USD 33/bulan; sekitar USD 115 (10 user), 415 (50 user), 1.445 (200 user) per bulan
  dengan chat AI; tanpa chat AI sekitar USD 50, 80, 140.
- **Pertanyaan paling mendesak:** MU1 (setujui rencana, "go" Tahap 1 saja), MU2 (izin data tertulis dari TradingView, Stockbit,
  IDX/KSEI sebelum user eksternal), MU5 (perkiraan jumlah user), MU6 (chat AI untuk user eksternal), MU20 (environment
  produksi sebelum peluncuran terbuka).

**Dipending, 2026-10-28 (kata user):** "Untuk saat ini, rencana untuk multi-user bisa dipending dulu. Jadi please continue
sampai screener selesai terlebih dahulu." Keputusan MU1-MU26 tidak ditanyakan sekarang. Screener tetap dibangun sesuai
P29-P34 (data berkunci `owner_key`, batas per user, cache bersama tanpa data user).

**Arah user berikutnya, 2026-10-28 (kata user):** "Yang mesti dipastikan adalah screener worker beserta backtest machine secara
arsitektur harus bisa menghandle multi-user termasuk terminal. Untuk AI org, leave as is saja. Untuk terminal backtest dan
screener, efisiensi biaya dan efisiensi proses menjadi prioritas. Akurasi juga. Jadi untuk arsitektur bisa difokuskan untuk hal
ini. Kita tidak mau biaya terlalu mahal, tapi kita juga tidak mau user kalau memproses, melakukan screen dan lain-lain menjadi
terlalu lama."
- **Lingkup aktif:** arsitektur runtime multi-user untuk Terminal, Backtest (mesin backtest) dan Screener, dengan prioritas biaya,
  kecepatan proses dan akurasi. AI Orc (Monitor) tidak diubah. Bagian lain EDGE-MULTIUSER (akun, privasi, peluncuran) tetap
  dipending.
- **Langkah:** rancangan arsitektur dan model biaya disusun dulu (read-only), lalu diajukan ke user untuk "go" sebelum ada
  perubahan pada Backtest atau Terminal.

**Ide user, 2026-10-28 (kata user):** "jika screener, backtest, dan terminal adalah idle, dalam artian ketika user tidak
mengakses maka tidak ada biaya, we might as well to create more the same service. Jadi misalkan ada service, kita duplicate
service yang sama untuk serve user ID 123, kemudian kita duplicate lagi service yang sama untuk serve user 456 dan seterusnya.
Coba saja di explore pakai benchmark yang best practice."

**Rancangan disusun, 2026-10-28 (read-only; belum "go"):** `verification/edge_multiuser/runtime/` (`RUNTIME.md`,
`SILO_VS_POOL.md`, ringkasan `RINGKASAN_RUNTIME.md` dan `RINGKASAN_SILO.md`, studi `backtest.md`, `terminal.md`,
`silo_research.md`, `silo_bench.md`, model dan benchmark).
- **Satu service per user (silo) vs satu service bersama (pool):** rekomendasi pool per service, user dipisah lewat `owner_key`
  (antrean adil, batas per user, cache bersama tanpa data user). Biaya nol saat idle datang dari fitur tidur Railway, bukan dari
  duplikasi; pool juga bisa tidur. Salinan per user membuat Screener menunggu ±20-27 s di tiap sesi (pool hangat 0,003-0,26 s),
  mentok di batas 100 service per project dan 20 koneksi database terminal-api, dan versi data bisa berbeda antar user.
  Perkiraan biaya 10/50/200 user: silo USD 3,5/12,7/48,3; pool menyala terus USD 15,8/16,0/17,9; pool tidur saat idle
  USD 3,5/4,4/6,4. Salinan khusus hanya sebagai pengecualian (user berat atau berbayar: mesin Backtest sendiri ±USD 4/bulan).
- **Temuan diverifikasi di kode `main` `15ec418`:** Backtest satu job dan satu preview untuk seluruh EDGE, urut kedatangan
  (`apps/backtest-worker/src/server.ts:270`, `apps/edge-bff/app/backtest.py:516-527`); halaman Terminal menggambar file yang
  checksum-nya tidak cocok (`apps/edge-bff/terminal/src/data/worker.ts:36-42`, usulan T7); tidak ada service EDGE yang tidur
  (`.railway/railway.ts:113,147` hanya Telegram); satu switch `EDGE_WORKER_ENABLED` menyalakan loop AI Orc dan Backtest di
  setiap proses edge-bff (`apps/edge-bff/app/main.py:180,183`), jadi edge-bff kedua butuh pemisahan loop dulu; Backtest worker
  dan semua user berbagi satu akun terminal-api (T1 atau B7 sebelum Backtest menjalankan 4 job atau lebih sekaligus).
- **Urutan usulan (tiap tahap butuh "go"):** (0) ukur dulu; (1) bersama Screener: T1 akun layanan worker, T3, T5 file referensi
  ber-content-key, T7 cek sha256 sebelum menggambar, healthcheck; (2) Backtest: B1+B2 (tanpa polling tetap, cache seri yang
  sudah di-decode), lalu K thread dengan klaim adil, deploy aman, sisanya; (3) Terminal: satu grant per buka ticker, tampil dari
  cache dulu; (4) syarat sebelum user eksternal pertama.
- **Diputuskan 2026-10-28:** opsi A, eksekusi di `EXEC.md` EXEC-MU-RUNTIME (Tahap 0-3; Tahap 4 tetap dipending di sini).
- **Pertanyaan yang dulu terbuka (RT1-RT15, `RUNTIME.md` §12; kini mengikuti rekomendasi lewat opsi A):** yang terpenting RT1 pool bersama, bukan salinan per
  user; RT2 "go" Tahap 0 + 1 bersama Screener; RT3 target waktu; RT14 service menyala terus saat peluncuran (tidur di luar
  08:10-22:10 WIB hanya hemat ±USD 8,6/bulan, user pertama menunggu 14-27 s, dan kode harus diubah dulu).

**Dibuka lagi, 2026-11-11 (kata user):** "Goalnya adalah kita akan buat BFF ini bisa multi-user login ... Untuk stage pertama
adalah akan ada tombol registration di front end, yang mana ketika user klik tombol registration, they can fill mandatory
information dan mendapatkan email confirmation di Gmail, dan email confirmation tersebut harus kembali di-put sebagai
confirmation code untuk bisa eligible for a login. Konfirmasi dulu." Ini mengganti rekomendasi MU7 (undangan saja) dengan
pendaftaran sendiri plus kode email. Approval untuk merencanakan, belum "go" eksekusi.
- **Audit dependensi 2026-11-11 (read-only; job runner `b48035ae` dan job kedua, keduanya `VAR_REMOVED`):** live: tidak ada
  `edge_bff.users`; semua data `edge_bff` milik `edge-private` (414 jobs, 106 percakapan, 2 sesi); 10 tabel `edge_bff` berkunci
  `owner_key` teks tanpa FK; tidak ada RLS; `terminal.access_log` subscriber 2 (gateway EDGE) 11.841 baris, 5 override kuota.
  Kode (HEAD `ea87c5e`): `settings.owner` di 41 tempat `main.py` plus `backtest.py:1249`, `screener.py:648,916`, `layouts.py:215`,
  `presets.py:189`, `drawings.py:161`; sesi hanya menerima `settings.owner` (`main.py:277`); M259 masih OPEN; Orc memetakan
  header kosong ke `default` (`conversations.py:97-99`); `AI_research_run_audit` dan `ai_audit.*` menyimpan pertanyaan/jawaban
  tanpa owner dan tanpa penghapusan; `ml.drawings.*` di browser digabung ke akun yang login berikutnya
  (`terminal/src/data/drawingsApi.ts:50-69`); Backtest claim murni FIFO global (`backtest.py:638-648`); drawings sampai
  5.000 × 100 KB per owner (`drawings.py:32-33`).
- **Riset penyedia login dan email, 2026-11-11..16:** Supabase Auth bisa (kode OTP 6-10 digit, Google OAuth), tetapi paket
  gratis pause setelah 1 minggu tanpa aktivitas (Pro USD 25/bulan), email bawaannya hanya ke anggota tim dan 2 email/jam,
  dan direktori user terpisah dari Postgres Railway. FreeSend adalah relay self-host lewat SMTP sendiri (bukan pengirim email),
  tidak dipakai. `up.railway.app` ada di Public Suffix List (dicek 2026-11-16), jadi `edge-bff-dev.up.railway.app` bisa menjadi
  alamat redirect Google OAuth, tetapi SPF/DKIM tidak bisa dipasang di domain Railway.
- **Kontras Supabase OAuth vs bangun sendiri, 2026-11-16 (riset; user: "soa = supabase oauth"):** token Supabase di browser
  tidak bisa HttpOnly dan JWT tetap berlaku sampai kedaluwarsa (default 1 jam) setelah sign-out; kalau dipakai lewat BFF
  (token tidak sampai ke browser), batas per IP Supabase melihat IP BFF kecuali `Sb-Forwarded-For` dengan secret key; cek
  password bocor dan timeout sesi hanya di Pro; layar Google menampilkan `<ref>.supabase.co` kecuali add-on domain (sekitar
  USD 10/bulan) atau verifikasi merek. Kontrol akses halaman dan data per user tetap dikerjakan di BFF pada kedua pilihan.
- **Keputusan user, 2026-11-16:** "Bangun sendiri di BFF" (opsi A: tabel user di `edge_bff`, scrypt, kode email di database
  kita, sesi cookie BFF tetap seperti sekarang; tanpa Supabase dan FreeSend).
- **Keputusan user, 2026-11-16 (kata user):** "Resend / Beli domain / 5 menit, langsung masuk, 8 karakter saja, MFA untuk
  admin, menyusul. Semua for now, isian wajib seperti First Name, Last Name, ID, Email, Phone Number, email dll basic practice
  saja." Artinya: email lewat Resend dengan domain sendiri (user membeli domain dan menyiapkan Resend); kode email berlaku
  5 menit; user langsung masuk setelah kode registrasi benar (reset password tetap diarahkan ke halaman login); password
  minimal 8 karakter (catatan: NIST/OWASP meminta 15 bila password satu-satunya faktor; dimitigasi dengan cek password bocor
  dan pembatas per akun); MFA wajib untuk admin; login Google menyusul; semua orang boleh daftar untuk saat ini; isian
  wajib nama depan, nama belakang, ID, email, nomor telepon.
- **Arah arsitektur dari user, 2026-11-16 (kata user):** "setiap tab bisa diakses oleh user. Yang berbeda-beda, ada yang versi
  admin, ada yang versi free, ada yang versi berbayar. Begitupun juga informasi atau konten yang ada di dalam masing-masing
  setiap tab ... arsitektur harus se-fleksibel mungkin, dimana kita bisa gatekeep informasi-informasi di dalam satu tab
  tertentu, tapi membuka informasi-informasi yang lain." Ditambah dashboard admin (jumlah user terdaftar, kapan login,
  status/paket, tanggal kedaluwarsa) dan "ketika user klik login, they have to pay immediately. Nanti saya akan pilih payment
  gateway, tapi for now kita siapkan dulu arsitekturnya. Sehingga nanti tinggal plug and play."
- **Langkah berikut (disiapkan, belum dijalankan; user: "Konfirmasi saja dulu"):** inspeksi arsitektur read-only oleh 10
  sub-agent Opus 5.5 medium, prompt di `verification/edge_multiuser/access_tiers/INSPECTION_PROMPTS.md`; hasilnya menjadi
  rencana implementasi untuk "go".
- **Inspeksi dijalankan, 2026-11-16 (user: "Ok go."):** 10 sub-agent read-only selesai. Hasil gabungan dan rencana implementasi
  tujuh fase (0 pengamanan, 1 akun, 2 katalog kemampuan, 3 gate per tab, 4 dashboard admin, 5 pembayaran, 6 peluncuran;
  `EDGE_MULTIUSER` mati sampai fase 6) ada di `verification/edge_multiuser/access_tiers/FINDINGS.md`. Cacat baru dicatat di
  `ERRORS_AND_SOLUTIONS.md` M468-M475. Rencana ini belum di-"go".
- **Keputusan user, 2026-11-16 (kata user):** "ID = username / Free = user hanya bisa akses terminal (misalkan ticker BBCA) dan
  scroll sampai belakang, dan nanti mungkin ada 2 indikator yang di show. Tidak bisa tambah indikator dll. Bisa akses halaman
  lain, hanya scroll, tapi tidak bisa klik. Kalau klik maka upgrade for full feature. / Terminal API publik (hapus)".
  Artinya:
  - "ID" di form adalah username.
  - Free adalah paket nyata. Di Terminal: hanya ticker yang diizinkan (contoh BBCA; daftarnya data di katalog), seluruh
    histori bisa di-scroll, sekitar 2 indikator tetap ditampilkan, tanpa menambah indikator atau fitur lain.
  - Tab lain bisa dilihat dan di-scroll, tetapi setiap klik membuka ajakan upgrade.
  - Domain publik terminal-api dihapus. Sebelum eksekusi, akan dicek bahwa tidak ada pemakai login langsung (M470).
- **Penanganan tiga batasan untuk paket Free (usulan, 2026-11-16):**
  - **Dikunci lewat data, bukan tampilan.** terminal-api hanya memberi file harga harian dari ticker yang diizinkan katalog.
    Broker, event, intraday, IHSG pembanding dan ticker lain ditolak di server.
  - **Indikator.** Indikator flow (FL..) mustahil dihitung tanpa data broker. Daftar indikator (`flowRegistry.json`,
    `indRegistry.json`, sekarang ditanam di bundle publik) dipindah ke endpoint yang perlu login dan difilter per paket.
    Indikator harga di ticker gratis masih bisa dihitung sendiri lewat devtools; risiko ini diterima karena hanya satu
    ticker.
  - **File campuran dan kedalaman histori.** Tidak perlu dipecah untuk Free, karena Free tidak menerima broker/event dan
    boleh melihat seluruh histori. Nama kemampuan dibuat per jenis data sekarang. Pemecahan file (varian per kemampuan
    dari publisher) dan paket per kedalaman histori baru dibuat bila kelak ada paket yang membutuhkannya.
- **Keputusan user, 2026-11-16 (kata user):** "Tidak seluruh history, hanya misalkan 2 tahun. Atau nanti kita atur. / 1 A".
  Artinya:
  - Histori Free dibatasi, misalnya 2 tahun, sebagai batas angka di katalog.
  - Tab lain untuk Free menampilkan contoh statis, tanpa data nyata.
- **Arah dari user, 2026-11-16 (kata user):** admin adalah "playground untuk uji coba indikator-indikator yang baru rilis";
  user berbayar hanya mendapat indikator tertentu; usul "kenapa tidak rumus saja yang kita remove", berlaku juga untuk
  Backtest dan lainnya.
- **Usulan penanganan (2026-11-16; menunggu konfirmasi):** dua lapis.
  - **(1) Katalog rilis untuk definisi dan kode.**
    - Tahap rilis per item (indikator, indikator flow, indikator backtest, metrik screener, preset, fitur) dicatat di repo:
      `lab` (hanya admin) atau `released`. Item baru otomatis `lab`.
    - Item `released` dibagi ke paket lewat katalog database, tanpa deploy.
    - Definisi (registry) tidak lagi ditanam di bundle publik. Definisi disajikan lewat API yang difilter per user.
    - Kode hitung item `lab` dipisah ke chunk yang hanya disajikan ke admin.
    - Worker (backtest, screener) dan BFF menolak id yang tidak termasuk hak user. Bukti: worker memakai kode hitung yang
      sama dengan browser (`apps/backtest-worker/src/errors.ts:8`, `apps/screener-worker/src/catalog.ts:28`).
  - **(2) Pembatasan data.** Ticker, jenis data, dan kedaluwarsa histori tetap dibatasi di grant terminal-api. Untuk histori
    terbatas, terminal-api memberi file per tahun (`price/{ticker}/{year}`, sudah ditulis publisher) dan tidak memberi
    pack semua tahun.
- **Keputusan user, 2026-11-16:** dua lapis disetujui ("A dan B"); histori Free "Tepat N hari terakhir" (publisher
  menulis file histori terbaru per N yang dipakai katalog, Fase 3); website tetap menyala; go Fase 0 + 1, kini
  dieksekusi di `EXEC.md` EXEC-MU-ACCOUNTS. Fase 2-6 tetap di sini.
- **Pertanyaan terbuka:** dua indikator Free, isi paket berbayar, dan payment gateway dipilih nanti.

## TERMINAL-IND-CARDS — dipindah ke `EXEC.md` EXEC-IND-CARDS (go 2026-11-01: "jalankan TERMINAL-IND-CARDS as well")

## FI-TERMINAL — dipindah ke `EXEC.md` EXEC-FI-TERMINAL (go 2026-11-01; audit dan koreksi data selesai, EXEC-FI-DATE)

## INDEX-GROUP-HISTORY — riwayat 43 indeks dan 33 grup (KONGLO) untuk grafik kinerja (SELESAI 2026-11-15: tahap 1-9 dijalankan, hasil di EXEC.md EXEC-INDEX-GROUP-HISTORY; rencana di bawah sebagai catatan)

**Kata user, 2026-11-15:** "Harga bisa disimpan di price stock Indonesia IDX saja. Karena di sana juga sudah ada IHSG.
Dari 2018 enough terkait dengan riwayat." Lalu (tangkapan layar enam tabel `Feature_0x_..._INDEX`): indeks yang sudah ada
harganya dimasukkan ke Feature 1; "group tidak usah dimasukkan ke fitur 1 karena kita tidak bisa menghitung base
price-nya. Tapi kita bisa mulai dari fitur 2 sampai fitur 6"; contoh: net buy asing grup = kumulatif dari semua saham
grup; "saya tidak mau ada proses yang menghitung ulang dari awal yang sudah existing. Jadi kita hanya insert saja
sifatnya."

**Fakta (dev hanya baca, kode `main` 63f334e1, 2026-11-15):**
- `Stock_List`: 33 INDEX dan 33 KONGLO, dimuat dari Stockbit 2026-11-09; riwayat anggota baru sejak 2026-11-09.
- Harga: hanya IHSG (`Price_Stock_Indonesia_IDX`, 2018-01-02..2026-11-13). TradingView punya ke-32 indeks lain (data
  harian, tanpa volume), mulai 1990 (IHSG) s.d. 2024-09 (IDXVESTA28); lima nama berbeda: `BISNIS_27`, `SRI_KEHATI`,
  `IDXSMC_LIQ`, `IDXSMC_COM`, `I_GRADE`. IHSG TradingView = database 10-13 Nov (OHLC sama).
- Indeks dikenali dari `IDX_Stock_Universe."Security Type" = 'index'` (`is_universe_index`, migrasi 20261025_011): pipa
  Feature 01/04 saham melewatinya, jadi baris harga indeks baru tidak memicu hitung ulang fitur saham.
- `scripts/backfill_index_features.py` menulis per ticker (`apply_chunks`: `WHERE ticker=%s ... ON CONFLICT`); ticker baru
  hanya menambah baris; IHSG tidak tersentuh. Agregat broker IHSG = semua simbol `IDX_Broker_Summary`; grup butuh
  parameter daftar saham.
- Pembaruan harian `_INDEX` hanya IHSG (`apps/stockbit-updater/refresh.py:330-349`).
- Tidak ada kode indeks/grup yang bentrok dengan ticker saham.

**Jawaban user, 2026-11-15:** "Dari 2022 saja ya / 1A / 2A / 3A / 4A / 5 yes", lalu "Buat implementation plan dulu.
Inspect database, script, ensure semua dependensi termap. Bagaimana formula dihitung pada setiap fitur. Jangan sampai kita
menginsert data yang formula wise berbeda dengan data existing." Artinya: riwayat mulai 2022; Feature 04 INDEX juga untuk
indeks (1A); Feature 02-06 untuk indeks juga (2A); masa lalu memakai anggota hari ini (3A); diperbarui setiap hari (4A);
Barito = grup Prajogo Pangestu (5). Belum ada go eksekusi.

### Rencana implementasi (draft untuk review, 2026-11-15; diperiksa dari kode `main` 5d66612e dan dev hanya baca)

**A. Cara setiap fitur dihitung sekarang (IHSG) — dipakai apa adanya, hanya masukannya berbeda**

| Fitur | Fungsi yang menghitung (sama dengan fitur saham) | Masukan IHSG | Masukan baru |
|---|---|---|---|
| F01 | `refresh_feature_01_stock_daily`, disalin ke staging (`backfill_index_features.py:183-186`) | harga IHSG di `Price_Stock_Indonesia_IDX` | harga indeks dari TradingView di tabel yang sama |
| F04 | `features/feature04/engine.py` `calculate` (`:187-191`), `asset_type='index'` | sama | sama |
| F05 | jumlah `IDX_Broker_Summary` per tanggal, broker, jenis investor, papan (`:78-121`) | semua simbol | hanya anggota daftar (Stock_List) |
| F02 | SQL `INSERT_TICKER` Feature 02 saham, kalender = tanggal F05 agregat (`:124-136`) | dari F05 agregat | sama |
| F03 | `refresh_feature_03_stock_broker_daily`, HHI dikosongkan (kebijakan INDEX) (`:137-140`) | dari F02 | sama |
| F06 | `refresh_feature_06`; frekuensi hanya bila semua baris punya frekuensi (`:142-181`) | dari F05 | sama |

Yang bergantung pada titik mulai riwayat, bukan hanya rumus (Feature_Catalog `minimum_history`):
- F04: EMA 200, SMI, swing state rekursif dari bar pertama ("Full available ordered ticker history"). IHSG mulai 2018-01-02.
- F06: net kumulatif asing/domestik dijumlah sejak tanggal broker pertama (IHSG 2016-01-04); persentil butuh s.d. 312 sesi;
  F02 s.d. 312 sesi; F01 s.d. 121 observasi.
- Maka "dari 2022" yang sama rumusnya dengan IHSG = dihitung dari titik mulai yang sama (harga 2018-01-02, broker
  2016-01-04) di staging, lalu yang ditulis ke tabel hanya baris >= 2022-01-03. Bila dihitung mulai 2022, rumus sama tetapi
  nilai awal berbeda (EMA/SMI dimulai ulang, kumulatif mulai 0, persentil kosong s.d. 2023). Keputusan D1.

**B. Peta dependensi (dicek)**

| Bagian | Fakta | Akibat untuk rencana |
|---|---|---|
| `IDX_Stock_Universe` `Security Type='index'` | `is_universe_index()` (20261025_011): Feature 01/04 saham, recovery, intraday features melewati indeks | baris harga indeks tidak memicu hitung ulang fitur saham |
| Trigger `validate_index_feature_identity` di tabel `_INDEX` | menolak ticker yang bukan indeks di universe | grup akan DITOLAK: perlu migrasi (izinkan kode grup Stock_List, hanya F02/03/05/06) |
| `validate_idx_optional_volume` | volume kosong hanya untuk indeks universe | indeks TradingView tanpa volume: lolos |
| price cron (`price_update.py read_universe`) | membaca seluruh universe | harga harian 32 indeks otomatis (4A) |
| intraday (`intraday_update.py:279`) + `remark_intraday_sessions` | mengambil 5m-4h untuk semua universe; `index_bars` = jumlah bar SEMUA indeks; `intraday_bars_per_year` = 252 x rata-rata itu | WAJIB: intraday tetap hanya IHSG (filter di kode) sebelum indeks masuk universe, kalau tidak angka tahunan intraday salah ~33x |
| terminal-publisher (`publisher.py:233,251`) | tiap ticker universe `index` = grafik harga + broker dari F05 INDEX | 32 indeks otomatis tampil di Terminal sesudah run publisher (pembaruan besar); grup tidak (bukan universe) |
| terminal-api / edge-bff ticker `^[A-Z0-9]{1,12}$` (`terminal-api/app/main.py:40`) | tanda hubung dan >12 huruf ditolak | ticker indeks tanpa tanda hubung; ticker grup pendek (D3) |
| Screener (`snapshot.ts:133`), Radar, Backtest | hanya `type='stock'` / IHSG disebut eksplisit | tidak berubah |
| AI catalog `_INDEX` (20261025_005) | deskripsi "IHSG"; 43 kolom `cross_entity_aggregation = SUM` | migrasi katalog: SUM antar-ticker dilarang (IHSG + LQ45 + grup = dobel hitung), deskripsi ticker baru, versi semantik Feature_Catalog untuk himpunan simbol per ticker |
| ai-data-coverage (`coverage_job.py:637-666`) | tiap kode indeks diharapkan sejak 2016; grup tidak dikenal | ubah harapan per ticker (mulai riwayatnya), tambahkan grup |
| stockbit-updater `refresh_index` (`refresh.py:330-349`) | harian hanya IHSG | 4A: loop semua entitas, satu baca data untuk semua, inkremental (hanya hari baru) |

**C. Tahap (setiap tahap dicek sebelum tahap berikut; deploy/migrasi/job hanya dengan go)**
1. Kode intraday: hanya stok + IHSG (kalender). Tes. Sebelum langkah 2.
2. Migrasi: 32 baris universe `index` (nama dan simbol TradingView, tabel pemetaan); kolom penghubung `Stock_List` -> ticker
   INDEX (D3); trigger identitas menerima kode grup untuk F02/03/05/06 saja.
3. Job harga sekali jalan: 32 indeks dari TradingView (cara ambil `price_update.py`), mulai sesuai D1, `is_final`, OHLC.
   Cek: tanggal sama dengan kalender IHSG, sampel OHLC = TradingView.
4. `backfill_index_features.py`: himpunan simbol per entitas dari Stock_List, banyak entitas dalam satu baca, tulis hanya
   >= 2022-01-03 (D1); jalur IHSG tidak berubah (uji: IHSG dihitung ulang di staging = baris tersimpan, 0 beda, tidak ditulis).
5. Uji coba (rollback) LQ45 + Prajogo Pangestu: (a) F05 grup = jumlah F05 saham anggota (persis); (b) F06 harian = jumlah F06
   saham anggota per tanggal/papan; (c) sampel F02/F06 = hitung independen (`check_feature_06_sample.compute`);
   (d) F01/F04 LQ45 = hitung ulang independen; (e) hash baris IHSG sebelum = sesudah. Ukur waktu dan baris -> perkiraan penuh.
6. Isi penuh: job `run_job.sh` `large_write` (di luar B6 dan jadwal cron, cek M340), restart Postgres, baca balik jumlah.
7. Migrasi katalog AI dan coverage (B); `AI_TOOLS.md` tidak berubah (tidak ada tool baru).
8. Harian (4A): stockbit-updater semua entitas inkremental; deploy `deploy.sh` dengan go.
9. Publisher: run untuk 32 indeks (pembaruan besar, restart sesudahnya); cek Terminal LQ45.
10. Catatan: DATABASE_CHANGELOG, RAILWAY_CHANGELOG, ERRORS (bila ada), EXEC.

**D. Keputusan yang masih terbuka**
- D1 Titik mulai hitung: staging dari 2018 (harga) / 2016 (broker) dan tulis >= 2022 (sama dengan IHSG; harga 2018-2021
  32 indeks ikut tersimpan, ±30 ribu baris) ATAU semua dari 2022 (nilai awal berbeda dari cara IHSG).
- D2 Grafik grup di Terminal: rencana ini hanya data; tampilan grup jalur terpisah.
- D3 Ticker grup (<= 12 huruf/angka, tanpa tanda hubung, tidak bentrok saham), mis. `GSALIM`, `GPRAJOGO`.
- D4 Anggota berubah sesudah isi riwayat: hari baru memakai anggota terbaru, riwayat tidak dihitung ulang (insert saja),
  perubahan dicatat.

**Jawaban user, 2026-11-15:** "D1 A / D2 OK / D3 OK / D4 OK"; lalu: daftar grup diperbarui tiap putaran stockbit-updater,
"Misalkan hari ini ada update di grup Barito di mana ada penambahan satu saham. Hari ini tanggal 28. Berarti start tanggal
29. Table-table yang mengikutsertakan grup juga akan menambahkan satu saham tersebut per tanggal 29"; dan indeks sektor
IDX (IDXINFRA, IDXENERGY, IDXFINANCE, ...) ditambahkan (daftar Excel user, 24 indeks).
- D1 A: hitung dari titik mulai yang sama dengan IHSG (harga 2018-01-02 atau bar pertama indeks, broker 2016-01-04) di
  staging, tulis baris >= 2022-01-03; harga indeks 2018 dst. tersimpan di `Price_Stock_Indonesia_IDX`.
- D2: rencana ini data saja; tampilan grup jalur terpisah. D3: ticker grup berawalan G (<= 12, huruf/angka). D4: setuju.
- **Aturan anggota per tanggal (dicek 2026-11-15):** sudah ada di database sebagai kolom turunan
  `Stock_List_Member_History.pit_valid_from = greatest(valid_from, tanggal tercatat WIB + 1)` dan `pit_valid_to` (migrasi
  20261109_001:121-124): tercatat tanggal 28 -> dihitung mulai 29, keluar juga mulai hari berikutnya. Entitas pada tanggal
  d = saham dengan `pit_valid_from <= d < pit_valid_to`; sebelum catatan pertama (pit 2026-11-10) = anggota catatan pertama
  (3A). Hitung harian inkremental membaca aturan yang sama untuk hari pemanasan, jadi baris lama tidak berubah dan tidak
  ditulis ulang (`apply_chunks` hanya >= from_date).
- **Indeks sektor (11, dicek di TradingView 2026-11-15):** IDX:IDXBASIC, IDXCYCLIC, IDXNONCYC, IDXENERGY, IDXFINANCE,
  IDXHEALTH, IDXINDUST, IDXINFRA, IDXPROPERT, IDXTECHNO, IDXTRANS; semuanya ada sejak 2021-01-04 (klasifikasi IDX-IC). Ke-13
  indeks lain di daftar user sudah ada di 32. Total 43 indeks + 33 grup. Anggota sektor untuk F02-06 diturunkan dari
  `IDX_Stock_Universe."Sector"` (11 nilai = 11 sektor, 21 saham "Undefined" tidak masuk sektor mana pun) dengan aturan
  per tanggal yang sama dari `IDX_Stock_Universe_History.pit_valid_from/pit_valid_to` (dicatat sejak 2026-09-28).
- Belum ada go eksekusi.

**Perkiraan waktu (2026-11-15, dari log, bukan ukuran baru):**
- IHSG isi penuh 2026-10-24 (`verification/ihsg_feature_aggregation/bulk/apply_logs.jsonl`): 29,9 menit = baca broker
  2016-2026 15 menit (128 bulan, 903 s) + F02 11,7 menit (619 pasangan broker/jenis/papan, satu SQL per pasangan) + cek dan
  tulis 2,5 menit. Isi penuh IHSG 2026-11-09 sesudah batas memori 1 GB: 61 menit (`Monitoring_Stockbit_Update.index_result`
  3.672,8 s); pembaruan inkremental harian IHSG 6,3 menit (379,3 s).
- 76 entitas (43 indeks + 33 grup), F02 dihitung dari 330 sesi sebelum 2022 (cukup untuk jendela terpanjang 312; hanya
  kumulatif F06 butuh 2016): perkiraan 7-14 menit per entitas -> 9-18 jam hitung untuk isi riwayat, dijalankan bertahap.
  Harga 43 indeks dan F01/F04: menit. Ukuran pasti dari uji coba tahap 5 (LQ45 + Prajogo Pangestu).
- Risiko 4A: dengan cara sekarang, pembaruan harian 76 entitas x ±6 menit = ±7-8 jam per putaran stockbit-updater (putaran
  sekarang 61-84 menit). Perlu dipercepat dulu (F02 dihitung sekaligus untuk semua pasangan, bukan satu per satu; dibuktikan
  0 beda dengan IHSG) sebelum harian diaktifkan.

**Kata user, 2026-11-15:** "Apa hubungannya pembaharuan harian stok updater dengan bagaimana kita mengkalkulate harga dan
fitur? ... Menurut saya terlalu lama untuk prosesnya. Kita bisa mulai dari 2024 saja untuk pengupdatean indeks. Jadi nggak
apa-apa sedikit belang-belentong, IHSG sudah dari 2018, tapi indeks-indeks ini kita bisa mulai dari 2024."
- Baris fitur indeks dan grup ditulis mulai 2024-01-02 (bukan 2022-01-03). IHSG tetap.
- Yang tidak berubah (D1 A, menunggu konfirmasi): harga indeks tetap disimpan dari 2018 sebagai titik mulai EMA/SMI (murah);
  F02/F06 dihitung dari 330 sesi sebelum 2024 (±September 2022); kumulatif F06 dari 2016 (hanya baca data broker sekali).
- Perkiraan isi riwayat dengan kode sekarang: ±3,5-7 menit per entitas -> ±4,5-9 jam; lebih cepat bila F02 dihitung sekaligus
  (diukur di uji coba). Mulai 2024 tidak mengubah biaya harian: pembaruan harian menghitung ulang 330 sesi pemanasan.
- Usulan pembaruan harian: langkah INDEX dipisah dari putaran stockbit-updater (job sendiri sesudah data broker hari itu
  masuk), dan F01/F04 indeks sesudah cron harga, tidak menunggu putaran Stockbit.

**Ukuran nyata (dev hanya baca, 2026-11-15, data 2025):** kombinasi broker x jenis investor x papan dan baris per hari:
Prajogo Pangestu 277 kombinasi, 121 baris/hari; LQ45 319, 164/hari; IHSG 449, 216/hari. Perkiraan 7-14 menit per entitas
sebelumnya memakai 619 kombinasi IHSG 2016-2026, jadi terlalu besar. Koreksi (kode sekarang, F02 satu SQL per kombinasi
±0,4-1,2 s): mulai 2022 ±4-8 jam, mulai 2024 ±2,5-5 jam; F02 dan F05 masing-masing ±12 juta baris (2022) atau ±7 juta (2024)
untuk 76 entitas. Penyebab jam-jaman: ±23.000 SQL F02 terpisah (76 x ±300 kombinasi), bukan banyaknya data. F02 dihitung
sekaligus untuk semua kombinasi dan entitas diusulkan sebagai langkah pertama (dibuktikan 0 beda dengan IHSG, diukur).

## Unstable edge-bff tests (ERRORS M587, 2026-12-01)

Owner: the agent. Trigger: the next edge-bff test round, or the next red run of the test. `tests/test_admin.py` (the
step-up code test) is fixed (`1df06cbb`, 2026-12-09, after its red run on `902987d0`; ERRORS M587). Left: stabilise
`tests/test_live_terminal_locked.py` (the locked dialog's close after Escape on a loaded runner), then record the fix in
ERRORS M587.

## UI-CONSISTENCY — satu acuan tampilan dan interaksi untuk semua modul EDGE (disetujui sebagian 2026-12-12; belum ada rencana eksekusi)

Asal: usulan FUTURE_PLAN.md UI-CONSISTENCY (peta 2026-12-11 dari kode 10 modul dan beta admin; register EXEC.md UD205).
Persetujuan bukan perintah eksekusi: eksekusi dimulai sesudah rencana eksekusinya disetujui dan user memberi go.

**Keputusan user 2026-12-12 (kata user: "1A 3A 4 OK 5 OK 7 OK 8 OK 10 OK") — dibangun di EXEC-UI-CONSISTENCY (2026-12-12, ERRORS M657); yang masih terbuka ada di bawah:**
1. **Sort (1A):** gaya T9 untuk semua tabel yang bisa di-sort: ▼/▲ setelah label, angka urutan bila lebih dari satu
   kolom, multi (klik 1 tambah, klik 2 balik, klik 3 hapus), baris "Sorted by … · Clear sort"; komponen bersama
   `apps/edge-bff/shared/table-sort.ts`. Corporate Actions tetap mode single (UD92) dengan ikon yang sama.
3. **Klik titik di chart (3A):** pilih dan tandai, baris tabelnya ikut terpilih dua arah (CHART_INTERACTIONS.md C6);
   tanpa popover dan tanpa pindah halaman langsung.
4. **Jendela expand (4 OK):** satu komponen jendela: modal, bisa digeser dan di-resize, isi menyesuaikan saat ukuran
   berubah (L3), tutup dengan × / Esc / klik di luar, ikon `#i-expand` di kanan judul. Terminal tetap pengecualian
   ("Terminal jangan disentuh").
5. **Hover (5 OK):** C1 (garis putus-putus + chip nilai di sumbu) dan satu kelas tooltip `.ctip`.
7. **Format angka (7 OK):** satu modul format bersama (aturan 7 design system: `pct`, `rp`, `amount`, `price`) di semua
   modul; pengecualian format Indonesia di Backtest diakhiri.
8. **Baris tabel (8 OK):** aturan 6: baris 36 px (30 px padat untuk panel sempit), `tr.on` (biru 6% + garis kiri 3 px),
   header lengket 36 px.
10. **Legend (10 OK):** legend di atas chart, bisa diklik untuk menyembunyikan/menampilkan seri, di semua chart dengan
   lebih dari satu seri.

**Permintaan user 2026-12-12 (dieksekusi bersama butir ini):** "bagaimana dengan selected state di setiap panel yang
adai di tab? coba group by chart type dulu. kita execut ealongside diatas nanti biar barengan." (contoh: tile treemap
"Top net foreign buy / sell" Leaderboard yang terpilih berbingkai hitam). Peta selected state per jenis chart dibuat
dulu, lalu acuannya dipilih user.

**Masih terbuka (pertanyaan ke user, register UD205):**
- 2 (tampilan ticker), 6 (tombol segmen terpilih), 9 (state kosong/memuat): belum dijawab.
- 1: header yang bisa di-sort tapi belum di-sort polos (T9 sekarang) atau ⇅ samar.
- 3A: di mana "Open in Terminal" untuk item yang dipilih di chart yang sekarang memakai popover (Sector quadrant dan
  market map, Overview treemap).
- Terminal: pengecualian hanya untuk jendela (4), atau untuk semua dimensi (aturan 11 design system).
- Selected state per jenis chart: acuan per jenis. Peta 2026-12-12 (kode 10 modul + beta): lebih dari 40 tempat, sekitar
  50 tampilan; usulan per jenis (treemap: bingkai 2px `--text`; scatter: C6, lingkar 2px + crosshair dan chip tetap, titik
  lain tidak diredupkan; garis: seri terpilih 2,6px, lain abu, hari diklik = tanda C6; daftar batang dan baris: `tr.on`;
  batang tegak: isi `--text`; heatmap: sel bercincin dalam 1,5px, nama baris `tr.on`; kartu: cincin dalam 1,5px; legend
  mati: kotak berongga + teks abu; lightweight-charts: terpilih penuh, lain 20%, tanpa cahaya kuning; timeline: baris
  daftar + tanda C6) dan aturan umum (hover selalu lebih ringan dari terpilih; batal dengan klik lagi atau Esc kecuali panel
  yang wajib punya satu pilihan; tautan chart ↔ tabel dua arah). Ditanyakan ke user: A1/A2 (setuju semua atau kecuali
  jenis tertentu), R1/R2 (Sector Rotation map tetap meredupkan yang lain atau ikut acuan), P1/P2/P3 (pilihan disimpan di
  alamat halaman, di memori, atau seperti sekarang).
- Kolom cari dan dropdown yang bisa diketik (permintaan user 2026-12-12: "Yang search bar, kemudian bisa di type dengan
  keyboard seperti ini juga"): 41 kolom, 7 tampilan fokus. Penyebab garis abu tua di screenshot user: token fokus ditimpa
  tanpa layer di `overview.css:454` dan `radar.css:787` (juga `screener.css:943-944`). Usulan standar: aturan 8 di semua
  kolom, ikon kaca pembesar, ×, Esc menghapus lalu menutup, ↑↓ + Enter, fokus otomatis di layar bermouse, ticker berawalan
  dulu, satu kalimat "No … matches", centang untuk pilihan tunggal, satu komponen cari dan satu picker Universe bersama
  (sekarang 5 picker, 6 daftar broker, 3 jendela indikator, 2 palet). Ditanyakan: S1 (semua, termasuk menyatukan komponen)
  atau S2 (hanya tampilan fokus dan ikon).
- Peta semua yang bisa diklik (permintaan user 2026-12-12: "Jalan lagi, semua yang bisa di klik harus termap"): 89.163
  elemen dalam 13.395 kelompok di 10 modul dan setiap tab Sector dan Leaderboard; 8.795 kelompok diklik di beta, 929
  diwakili kelompok sejenis, 569 tidak diklik karena mengubah data, 380 tidak terjangkau, 2.722 belum diklik (batas 400
  klik per tab, 30 per jendela). Halaman peta dikirim ke user di chat; tidak disimpan di Git (berisi data pasar).

## UI-ENHANCE-BATCH-2 — perbaikan UI yang dikumpulkan user lalu dikerjakan sekaligus (dicatat 2026-12-13; belum dieksekusi)

Aturan user 2026-12-12 berlaku: "Setiap perbaikan dilakukan nanti setelah saya konfirmasi. Kita akan lakukan perbaikan
langsung secara menyeluruh."

1. **Leaderboard · semua panel · catatan "Whole market · not changed by Liquidity"** (dan varian b1Note, `leaderboard/src/
   words.ts` `wholeMarket`, `b1Note`). User 2026-12-13 (SS Net flow per session, kotak hitam): "berlaku utk semua module
   leaderboard: ynag punya tulisan terkotak hitam, hapus". Pertanyaan terbuka saat eksekusi: informasinya (panel tidak
   mengikuti filter Liquidity) hilang dari layar; tidak dipindah ke tempat lain kecuali user minta.
2. **Corporate Actions · Events · lebar kolom ditarik:** area tarik hanya garis tipis di header (`.crz` 8 px,
   `corp_actions.css:135`). User 2026-12-13 (SS kotak merah sepanjang tepi kolom): "expand kolom hanya berlaku kalua mouse
   hove rke titik ini; seharusnya kalua hover ke whole kolom yang kotak merah juga berlaku" → area tarik di tepi kolom
   sepanjang tinggi tabel (header dan baris), bukan hanya header.

## SECTOR-SUBPANEL-WINDOWS — jendela expand sub panel Sector Analysis seperti Leaderboard (dicatat 2026-12-13; mockup, belum dibangun)

User 2026-12-13: "setiap subpanel tersebut tidak represent atau tidak bisa membantu user ... tidak ada ticker yang di-show"; "Kita
akan go satu persatu, mulai dari tab overview cumulative return". Pola jendela Cumulative return disetujui: "Ok lock it"
(mockup statis di scratchpad sesi, `EDGE_mockup_sector_cumret_window_v2.html`). Daftar wajib untuk setiap sub panel Sector
Analysis berikutnya (user: "ini dicatat ya, karena saya tidak mau mengulang lagi ... supaya di-apply ke subpanel sektor
analisis lainnya"):

1. Interaktif penuh seperti jendela sub panel Leaderboard; isinya menunjukkan ticker (saham penggerak), bukan hanya agregat sektor.
2. Tanpa kartu KPI; tanpa footer "How to read".
3. Pembatas kiri|kanan dan chart|tabel bisa ditarik (tarik, panah, klik dua kali = ukuran awal); tombol Enlarge/Shrink table.
4. Tabel kiri: klik = pilih; Ctrl+klik = tambah/hapus pembanding sebagai series berwarna (chip legend dengan ×).
5. Chart sesuai CHART_INTERACTIONS.md: zoom halus, geser dengan lempar, Ctrl kotak zoom, klik dua kali reset, hover garis
   bantu + chip sumbu + tooltip, dan regangkan sumbu (tahan klik kiri di sumbu Y / sumbu bawah lalu tarik; klik dua kali di
   sumbu = otomatis).
6. Saat di-zoom, tabel menghitung ulang / hanya berisi yang terlihat.
7. Tabel: sort multi (Shift), catatan "Sorted by … · Clear sort" dengan Clear sort biru (`var(--blue)`, seperti `.lnk`
   Leaderboard), baris ↔ chart, hover = pratinjau. Lebar kolom TIDAK bisa ditarik di jendela Sector Analysis (user
   2026-12-13: "Kita bisa disable this function dulu, tidak perlu ada untuk subpanel di sektor analysis").
8. Rail filter = baris `.fw-k` jendela Leaderboard (padding 10px 18px, gap 8px 18px, `.seg.sm` 22 px, pilihan hitam); lebar
   awal panel kiri seperti `.fw-c` Leaderboard (minmax(340px, .9fr) : 1.2fr).
9. Ukuran jendela (user 2026-12-13: "subpanel semuanya tidak perlu menggunakan lebar dan panjang yang sama. Yang penting
   adalah ketika diklik oleh user, subpanel muncul di tengah layar dan user tidak perlu resize lagi untuk membuka semua
   panelnya"): tiap jendela terbuka di tengah layar seukuran isinya (tabel kiri selebar kolomnya, kanan selebar tabelnya,
   dibatasi layar); ini menggantikan lebar awal panel kiri di butir 8.
10. Titik scatter terpilih = opsi 2 (C6a); kotak peta terpilih = bayangan saja. Warna peta = langkah warna Sector Analysis
   (`sector/src/ui.ts` UP/DOWN).
11. Keputusan per panel (user 2026-12-13): Sector × horizon = kiri heatmap, kanan tabel biasa tanpa warna sel, tanpa chart
   ("tidak perlu ada stocks rank"); Market map = kiri label sektor dan industri, kanan atas peta, kanan bawah tabel saham.
12. "Enlarge table" = seluruh panel kanan menjadi tabel, tanpa sisa chart; tombolnya menjadi "Show chart" untuk
   mengembalikannya (user 2026-12-13: "enlarge table maksudnya adalah panel kanan entirely di full kan table tanpa ada sisa
   chart"). Jendela tanpa chart tidak menampilkan tombol itu.
13. Kotak pencarian saat fokus tanpa garis tepi hitam: hanya bayangan, standar fokus EDGE (`--focus-border` transparan,
   `--focus-shadow`; user 2026-12-13: "seharusnya tidak ada border hitam"). Slope chart Rank change berukuran standar seperti
   kartunya (tinggi baris tetap), tidak direntang setinggi jendela (user: "dibuat standardized saja in terms of di ukurannya").

Overview disetujui user 2026-12-13 ("Aigh G save ya"). Mockup tab Relative strength (Relative return, Rank change, Weekly
excess return, Sector drill-down, Sector · stocks): `EDGE_mockup_sector_rs_windows.html`. User 2026-12-13: "Semua oke
kecuali rank change. Rank change di sub panel di sebelah kiri kita bisa pakai rank change spt non expand. Sebelah kanan kita
pakai table saja" → Rank change: kiri slope chart kartu (`cards/rs.ts` rsB), kanan tabel saham saja. Disetujui user
2026-12-13 ("Sudah Ok"); versi final tab Overview dan Relative strength dikirim.
Tab Rotation (user 2026-12-13: "move to next tab which rotation"): Rotation map (kiri tabel sektor, kanan atas peta rotasi
dengan ekor mingguan + titik saham sektor terpilih, kanan bawah tabel saham), Direction and speed (kiri ubin kompas kartu,
kanan tabel), Rotation detail (kiri tabel sektor, kanan tabel saham), Stock momentum quadrant (kiri hitungan saham per
pojok, kanan atas scatter 1M × 5D, kanan bawah tabel) — `EDGE_mockup_sector_rot_windows.html`. User 2026-12-13: (a) Rotation map memakai selected state kartunya sendiri (warna
kuadran, sektor terpilih besar dan tebal dengan ekor kuat, lainnya pudar), bukan opsi 2; saham yang diklik di tabel hanya
ditandai di tabel, peta menandai pilihan hanya untuk sektor yang diklik di peta ("Kuadran hanya untuk selected state apabila
kita mengklik sector on the map"); peta rotasi hanya berisi sektor, tanpa titik saham ("purely sektor kuadran saja"); sahamnya ada di
tabel bawah; label titik tidak boleh tumpang tindih (diletakkan di salah satu dari delapan posisi yang kosong, yang
terpilih dulu, dengan halo putih) dan sektor yang tidak terpilih dibuat lebih pudar ("Gimana caranya agar tulisan tidak
tumpang tindih"; berlaku untuk semua scatter jendela Sector); disetujui user ("Ok save").
Tab Pair matrix: Sector pair matrix (kiri matriks kartu, kanan tabel saham kedua sektor), Pair ratio (kiri daftar pasangan,
kanan atas rasio A ÷ B dengan pita ±2σ, kanan bawah saham), Beta and correlation (kiri tabel sektor, kanan atas scatter beta ×
korelasi saham, kanan bawah saham), Stretched pairs (kiri tabel pasangan, kanan tabel saham) —
`EDGE_mockup_sector_pm_windows.html`. User 2026-12-13: header tabel yang tiga baris tidak di tengah → header paling banyak dua
baris, hanya dipecah di tempat yang ditulis, kolomnya selebar baris header terpanjang + tanda sort (berlaku semua tabel jendela
Sector). Disetujui user ("Ok lanjut breadth").
Tab Breadth: Breadth vs price (kiri tabel sektor, kanan atas % di atas EMA dengan IHSG di sumbu kanan, kanan bawah status saham),
Breadth heatmap table (kiri heatmap kartu, kanan tabel saham biasa), Breadth by sector (kiri batang per sektor, kanan tabel),
Advancers and decliners (kiri batang naik/tetap/turun kartu, kanan tabel), Stock detail (kiri hitungan per sektor, kanan tabel
saham vs EMA) — `EDGE_mockup_sector_br_windows.html`. User 2026-12-13: sumbu Y kanan terlalu jauh, mepet tepi panel → label sumbu kanan langsung
di samping area plot (nama garis pindah ke legend); bingkai hitam muncul saat chart diklik → cincin fokus chart hanya setelah Tab,
warnanya biru muda, tidak pernah hitam (berlaku semua jendela Sector).
Legend hover = opsi 8 "spotlight" (user 2026-12-13: "8 aja"; CHART_INTERACTIONS.md C16): hover item legend menebalkan garisnya di
chart, garis lain dan item legend lain memudar, tanpa pill/bayangan; diterapkan di semua mockup.
**Final** (user 2026-12-13: "finalize all sub panel"): semua mockup jendela expand Sector Analysis final — Cumulative return,
Overview (Momentum, Sector × horizon, Market map), Relative strength (5), Rotation (4), Pair matrix (4), Breadth (5). Langkah
berikutnya: pembangunan di aplikasi (`apps/edge-bff/sector`), menunggu go user; yang perlu dicek dulu: data publisher Sector untuk
bobot dan kontribusi per saham, rotasi dan EMA per saham.
Mockup final disimpan di repo: `verification/sector/mockups/` (6 file jendela + `EDGE_options_legend_hover.html`; angka contoh,
bukan data pasar). User 2026-12-13: "Yes, feel free to do so. Kemudian cek data publisher kita apakah datanya sudah ready.
Kemudian propose implementation plan ke saya."

### Cek data publisher Sector (2026-12-13, dari `apps/terminal-publisher/sector.py`, `verification/sector_analysis/CONTRACT.md` §3, `SECTOR_FORMULAS.md`)

File yang sudah ada: `sector-meta` (saham, sektor, industri, 20 tanggal), `sector-series` (300 sesi: IHSG, LQ45, 11 indeks
sektor; breadth per kelompok: anggota, di atas EMA50/EMA200, naik/tetap/turun; level dan anggota tiap industri),
`sector-day-<tanggal>` (20 tanggal terbaru: tiap saham close, volume, return 1D/1W/1M/3M, bobot, status/jarak/sejak EMA50 dan
EMA200), `sector-stocks-<indeks>` (per sektor, dibaca sesuai kebutuhan: close harian 300 sesi tiap saham).

- Siap tanpa perubahan publisher: return saham dan sektor di rentang mana pun sampai 300 sesi (1Y = 252), horizon 1D–1Y, peringkat
  dan perubahan peringkat, return mingguan, garis saham, rotasi per saham (rumus kartu dari close vs IHSG), beta dan korelasi per
  saham, rasio pasangan dan pitanya, breadth per kelompok EMA50/EMA200 300 sesi, naik/tetap/turun, status EMA per saham pada
  tanggal halaman, peta pasar per industri, RS rating saham 1W/1M/3M (file harian berisi semua saham).
- Sebagian: (1) **bobot** hanya ada di 20 file harian dan basisnya **nilai transaksi rata-rata 20 hari** (keputusan D1), bukan
  bobot indeks resmi IDX (free-float market cap; market cap belum ada di database, EXEC-MCAP menunggu go) → "kontribusi" yang
  jumlahnya sama dengan return sektor hanya benar untuk keranjang EDGE berbobot nilai transaksi, dan bobot di awal rentang lama
  tidak tersedia; (2) status EMA per saham hanya pada 20 tanggal pilihan, bukan di ujung zoom chart; (3) RS rating saham YTD perlu
  close semua saham (11 file, sekitar 0,7 MB terkompresi, perkiraan).
- Tidak ada: EMA20 (keputusan kontrak C1: hanya EMA50/EMA200); market cap.

### Keputusan user 2026-12-13 (SW, register EXEC-MU-ACCOUNTS "Pending decisions")

- SW1 "A --> siapkan port nanti utk updoate ke MCAP": kontribusi terhadap keranjang EDGE berbobot nilai transaksi 20 hari, dengan
  riwayat bobot per saham dari publisher; basis bobot dibuat bisa diganti (nama basis dan labelnya ditulis di file, halaman
  membacanya), sehingga market cap (EXEC-MCAP) nanti cukup basis baru tanpa mengubah halaman.
- SW2 "1": EMA50/EMA200 saja (kontrak C1 tetap), opsi EMA20 di mockup Breadth dihapus saat dibangun.
- SW3 "1": tabel saham Breadth vs price mengikuti tanggal halaman.
- SW5 "1": legend spotlight (C16) di jendela Sector dulu.
- SW6 "2": satu kali deploy beta setelah semua tab selesai.
- SW4 "2 biarkan": pilihan "Tile size" Market map tetap. Go: "Boleh" → eksekusi EXEC-SECTOR-WINDOWS (EXEC.md).

### Rencana implementasi (dieksekusi: EXEC-SECTOR-WINDOWS)

1. Persiapan: amandemen `verification/sector_analysis/CONTRACT.md` (data jendela), keputusan dicatat di EXEC (eksekusi baru).
2. Mesin jendela bersama di `apps/edge-bff/sector/src`: tata letak kiri|kanan dan chart|tabel dengan pembatas, Enlarge table,
   ukuran sesuai isi di tengah layar, rail `.fw-k`, tabel (sort multi, Clear sort biru, tanpa tarik kolom, header ≤ 2 baris),
   chart di atas `shared/chart-zoom.ts` (C15) + regangkan sumbu + sumbu kanan + label tanpa tumpang tindih + legend spotlight (C16);
   menggantikan `windows.ts` (jendela lama dengan "How to read").
3. Overview (Cumulative return, Momentum, Sector × horizon, Market map) → 4. Relative strength (5) → 5. Rotation (4) →
   6. Pair matrix (4) → 7. Breadth (5); tiap kelompok dengan uji model (kontribusi, rotasi saham, beta, RS rating) dan look check.
8. (Bila SW1 = A) publisher: riwayat bobot per saham di `sector-stocks-*` (300 sesi, dibawa dari publikasi sebelumnya seperti
   close), tes, `SECTOR_FORMULAS.md`; perubahan hanya menambah field (aman untuk situs live yang membaca file yang sama).
9. Catatan: `SECTOR_FORMULAS.md` (angka baru), tabel kepatuhan CHART_INTERACTIONS/UI_TABLES_LAYOUT, `PAGE_PERFORMANCE.md`
   (ukur waktu buka jendela), baris `to_check` di ledger RECHECK; deploy beta dengan konfirmasi user; live hanya bila diminta.
 (b) baris tabel paling banyak dua
baris teks; (c) setiap chart kuadran punya judul sumbu X dan Y ("kalau dia quadrant, jangan lupa tambahkan Y dan X axis
title"; juga Momentum horizon vs horizon di Overview). v2 dikirim, menunggu konfirmasi.

Mockup berikutnya (tab Overview): Momentum horizon vs horizon, Sector × horizon, Market map —
`EDGE_mockup_sector_overview_windows.html` (dikirim 2026-12-13). Terbuka: data publisher Sector
untuk bobot dan kontribusi per saham belum dicek; pembangunan di aplikasi menunggu go user.

## LIVE-SYNC-ACCESS — dipindah ke `EXEC.md` EXEC-SYNC-15DES (nama dari user 2026-12-15: "kita sebut ini EXEC SYNC 15 DES ya")

## TERMINAL-ALERTS — alert ala TradingView di Terminal: indikator, Alpha, Flow dan alat gambar, siap multi-user (disetujui sebagai arah 2026-12-17; belum ada rencana eksekusi, belum "go")

**Permintaan user (2026-12-16):** "Arahnya adalah kita mau membuat alert sama seperti trading view. Yang mana nanti alert
ini bisa di-trigger sesuai dengan kondisi-kondisi yang mirip dengan trading view." Lampiran: 13 kondisi TradingView
(Crossing, Crossing Up, Crossing Down, Greater Than, Less Than, Entering/Exiting/Inside/Outside Channel, Moving Up/Down,
Moving Up/Down %), daftar indikator A-D dengan sumber alertnya, dan screenshot alert trendline. "Coba kamu assess dulu
untuk saat ini mesin alert akan kita buat dan desain harus sedemikian rupa sehingga alert ini bisa untuk multi-user
nantinya. Tapi ya kita akan buat di main dulu."

**Keputusan user (2026-12-17), atas penilaian dan pertanyaan dengan konteks:**
- "1. semua alert termasuk alpha alert - coba propose setiap alpha alert harus ada alert apa saja": versi pertama memuat
  semua jenis: indikator umum dengan 13 kondisi, Alpha, Flow, alat gambar.
- "2. Telegram per pengguna (nantinya) notifikasi browser, apps dan email - nanti akan ada alert center page, but that's
  for later", lalu "A dulu": versi pertama memberi tahu di dalam situs EDGE, lewat notifikasi browser dan email (pengirim
  email yang sudah ada); Telegram per pengguna dan halaman Alert Center menyusul.
- "3. It's ok": harga live terlambat sekitar 10 menit (umpan TradingView untuk IDX, `apps/idx-redis-worker/README.md`).
- "4. Tambahkan juga": sumber "smoothing" yang belum ada di Terminal (MA dan Smoothing BB pada SMA, EMA, RSI, CCI, OBV)
  ditambahkan ke indikatornya, lewat `INDICATOR_BETA_TO_LIVE.md`.
- "5. Alert mengikuti gambar kalau gambar dihapus maka ada notif seperti terlampir": alert ikut bila gambarnya digeser;
  menghapus gambar yang memakai alert meminta konfirmasi ("This drawing is used in an alert. Remove it anyway?", Cancel /
  Remove) lalu alertnya ikut terhapus; gambar yang punya alert diberi ikon jam.
- "1A 2A 3A": (1A) I61 Alpha Bullish Price Structure mendapat output "swing high/low terkonfirmasi" seperti I64 (indikator
  lab, lewat `INDICATOR_BETA_TO_LIVE.md`), supaya alert berbunyi di setiap swing baru, juga bila kelasnya tidak berubah;
  (2A) trendline dan garis lain diperpanjang ke kanan per bar, seperti yang tampak di grafik (akhir pekan dan libur tidak
  dihitung); (3A) mesin alert adalah layanan baru `alert-worker` yang memakai rumus Screener, seperti `backtest-worker`.

**Kondisi `main` saat penilaian (`07f2d55`, diperiksa 2026-12-16):**
- Belum ada alert untuk pengguna; yang ada hanya pesan Telegram operasional untuk admin.
- Rumus server: inti Screener memegang 67 indikator teknikal (I01-I67), 55 indikator Flow dan 20 pola candle
  (`apps/edge-bff/screener/src/core/screener-registry.json`); FL49-FL52 belum ada di sana. Bahasa kondisinya dipakai
  bersama Screener dan Backtest (keputusan user 2026-11-15, `apps/backtest-worker/src/grammar.ts`).
- Operator yang sudah ada (`apps/edge-bff/screener/src/core/contract.ts:188-199`): gt, lt, ge, le, between, outside
  (batas angka tetap), crosses_above, crosses_below, dan perubahan dalam N bar (transform `change`, `change_pct`). Belum
  ada: Crossing dua arah, Entering / Exiting Channel, Inside / Outside Channel dengan batas berupa garis.
- Harga live: Redis `idx-redis-worker`, 5m, 15m, 1h, 4h, D, sekitar 950 ticker, kanal `idx:live`
  (`apps/idx-redis-worker/README.md`). Flow: data broker harian, jadi alert Flow dicek sekali sehari setelah data masuk.
- Gambar disimpan di akun (`edge_bff.terminal_drawings`, `apps/edge-bff/app/drawings.py`) sebagai daftar apa adanya;
  server tidak membaca bentuknya.
- Jenis output Alpha (kejadian satu bar, keadaan, kategori, angka) tidak bisa dibaca aman dari teks `cond` registry:
  `outside_up` I54 tertulis "1 when ..." padahal keadaan; 14 output Alpha berupa kategori atau angka.

**Desain yang disetujui sebagai arah:**
- Satu bahasa kondisi: operator baru (Crossing dua arah, Entering / Exiting / Inside / Outside Channel dengan batas garis)
  ditambahkan ke bahasa kondisi bersama, sehingga Screener dan Backtest ikut memilikinya dan gerbang look-ahead mengujinya.
- `alert-worker` mengecek alert ticker yang candle-nya selesai (harga live) dan alert Flow sesudah data broker harian
  masuk; alert yang sama (ticker, timeframe, indikator, parameter) dihitung sekali untuk semua pemiliknya.
- Multi-user sejak awal: tabel alert per pemilik dan tabel riwayat alert berbunyi (migrasi expand-only), hak lewat paket
  seperti `terminal.drawings`; mulai di tahap `lab` (beta saja).
- Alert gambar: trend line, ray, horizontal line, horizontal ray (Crossing, Crossing Up, Crossing Down, Greater Than,
  Less Than); parallel channel, rectangle, price range (kondisi channel); fib retracement (menembus level terpilih);
  long position (target atau stop tercapai); gambar di panel indikator atau Flow membaca nilai panel itu. Brush, text,
  arrow dan pola (XABCD, Elliott, H&S) tanpa alert.
- Garis di panel Flow atau indikator (user 2026-12-17, screenshot horizontal line 12,8% di panel FL34 Institutional vs
  Retail Net: "horizontal ini bisa kita kasih alert apabila spike hijau mengenai line tersebut lho"): alert membaca seri
  yang digambar panel itu (pengguna memilih seri bila panel menggambar lebih dari satu), dengan 5 kondisi garis; alert
  Flow dicek sekali sehari sesudah data broker hari itu masuk, juga pada grafik intraday.
- Pengaturan panel berubah (user 2026-12-17: "Alert mengikuti aturan panel yang baru dong... Kan yang still adalah letak
  horizontal linenya 12.7% kalau poengaturan yang baru hit 12.7% then alert supposedly triggered right?"): yang tetap
  adalah letak garisnya; alert membaca panel dengan pengaturannya yang sekarang, jadi `alert-worker` membaca pengaturan
  panel dari akun, bukan salinan saat alert dibuat.
- Alert yang dibuat langsung dari indikator tanpa gambar (misalnya "RSI(14) Crossing 70" atau "Close Crossing SMA(20)";
  ditanyakan 2026-12-17 dengan konteks, user: "B"): alert menyimpan indikator dan parameternya saat dibuat, seperti
  TradingView, dan tidak berubah bila pengaturan indikator di grafik diubah; versi baru dibuat sebagai alert baru.
  Turunannya (user 2026-12-17, jawaban 7: "7A"): nama alert memuat parameternya, dan menghapus indikator dari grafik tidak
  menghapus alert seperti itu.

**Jawaban user 2026-12-17 atas tujuh pertanyaan terbuka (ditanyakan dengan konteks): "1A 2A 3B (bis di setting spt SS
terlampir) 4B 5A 6A 7A"**, dengan lima screenshot dialog alert TradingView (Notifications, Edit message, Message,
Expiration, Trigger):
- 1A: daftar alert per indikator Alpha (I54-I67, FL53, FL54) seperti usulan di chat 2026-12-16: semua kondisi Screener dan
  Backtest yang sudah disetujui per indikator, 13 kondisi umum pada garis-garisnya, dan sinyal swing terkonfirmasi I61 (1A
  sebelumnya).
- 2A: registry indikator mendapat kolom jenis output (kejadian / keadaan / kategori / nilai); menu alert dibentuk dari
  kolom itu, sehingga indikator baru otomatis mendapat alertnya.
- 3B: pemicu bawaan "Once per bar"; pengguna memilih di dialog seperti TradingView: Once only (sekali saat kondisi
  terpenuhi), Once per bar, Once per bar close, Once per minute (selama kondisi tetap terpenuhi).
- 4B: keputusan 4 hanya smoothing (MA dan Smoothing BB pada SMA, EMA, RSI, CCI, OBV); Bollinger Bandwidth Highest Expansion
  / Lowest Contraction dan VWAP band 2-3 tidak ditambahkan.
- 5A: hak per paket dan batas email diputuskan sebelum alert keluar dari lab (register EXEC-MU-ACCOUNTS "Pending
  decisions", UD324); selama lab hanya admin di beta.
- 6A: Moving Up % / Down % hanya ditawarkan untuk nilai yang selalu positif, diturunkan dari satuan (`unit`) registry.
- 7A: lihat butir alert dari indikator di atas.

**Dialog alert (dari screenshot user 2026-12-17):** Trigger (empat pilihan di atas), Expiration (Open-ended, End of day,
1 week, 1 month, Custom date), Message (Alert name, Message dengan teks bawaan seperti "LQ45, 15 Crossing trendline", Add
placeholder), Notifications. Turunan (ditanyakan 2026-12-17 dengan konteks, user: "2A"): pemicu yang ditawarkan mengikuti
seberapa sering sumbernya diperbarui (alert Flow diperbarui sekali sehari, jadi Once per bar dan Once per minute di sana sama
dengan sekali per hari); placeholder diambil dari isi alert (ticker, timeframe, harga, nilai indikator, waktu).

**Notifikasi versi pertama (ditanyakan 2026-12-17 dengan konteks, register UD325, user: "1A"):** toast di pojok halaman,
notifikasi browser (pengganti "Notify in app": EDGE belum punya aplikasi ponsel), email, bunyi (Play sound, hanya saat
halaman terbuka) dan jadwal notifikasi (dibisukan di luar jam yang dipilih). Webhook URL dan Send plain text menyusul
bersama Telegram per pengguna dan halaman Alert Center.

**Mockup v1 (2026-12-17; user: "jika sudah tidak ada yang di confirm, kirimkan ke saya mockup (tiap kotak dll) - lihat
page interaction, layout dll baca agents MD to ensure consistency. jangan buat 1:1 dengan SS karena itu punya trading
view, beda dikit tdk apa"):** `verification/terminal_api/alerts/ALERTS_MOCKUP.html`, 11 kotak dengan tampilan Terminal
(`terminal.css`: dialog `.idlg`, menu `.dr-menu`, daftar `.cs-pop`, konfirmasi `.lay-dlg`), angka contoh, diperiksa di
1440, 1152, 390 dan 360 px tanpa geser ke samping.

**Mockup v1 disetujui (user 2026-12-17: "Sudah OK", register UD326):** termasuk toast yang menetap sampai ditutup ("+N
more" lewat dari 3) dan bawaan notifikasi (toast dan browser menyala, email mati, setelan terakhir dipakai lagi). Daftar
alert kecil di kotak 11 digantikan oleh panel Alerts di Terminal dan halaman Alerts (di bawah).

**Tambahan cakupan (user 2026-12-17: "Sudah OK, we might as well buat ini sekalian 1. alert own page 2. di sebelah kanan
terminal - ada fungsi watchlist (ini link ke watchlist page yang sudah ada, yang ada di watchlist page akan appear disini
vice versa) dan alert page (di nomor 1) 3. suggest panel kanan di terminal appear di mana icon to open those 2 new
panels", lalu "kasih saya mockup"):**
- Halaman Alerts sendiri (tab baru EDGE): semua alert akun dan Log, dengan filter, aksi massal, Export CSV.
- Panel kanan Terminal: panel Watchlist (list yang sama dengan halaman Watchlist, dua arah) dan panel Alerts (Alerts dan
  Log), di samping Broker activity.
- Usulan letak ikon: rel ikon tetap 41 px di tepi kanan Terminal (Broker activity, Watchlist, Alerts), menggantikan rel
  lipat bertuliskan "Broker activity"; panel terbuka di kirinya, klik ikon aktif melipat panel; laci di 1100 px ke bawah
  seperti sekarang.
- Mockup: `verification/terminal_api/alerts/TERMINAL_RIGHT_PANELS_MOCKUP.html` (tampilan Terminal) dan
  `verification/terminal_api/alerts/ALERTS_PAGE_MOCKUP.html` (design system EDGE, terang dan gelap), diperiksa di 1440,
  1152, 390 dan 360 px tanpa geser ke samping. Usulan di dalamnya yang belum dikonfirmasi: panel terakhir diingat, Log
  panel 30 hari, log disimpan 90 hari.

**Keputusan user 2026-12-17 ("327 A / 328 A"), ditanyakan dengan konteks:**
- UD327 A: panel Watchlist memakai harga live (~10 menit tertunda), jadi aliran live edge-bff harus melayani sampai 50
  ticker satu list (sekarang 8, `apps/edge-bff/app/live_prices.py` `MAX_TICKERS`): perubahan server.
- UD328 A: tab Alerts dibangun di branch dan masuk `main` sekaligus sebagai `released`, dengan go user; tidak ada tahap
  lab untuk tab ini. Akibatnya UD324 (hak per paket, batas email) dibutuhkan sebelum merge ke `main`, bukan sebelum
  keluar dari lab.
- Tinjauan kedua mockup: dijawab user 2026-12-17 ("Sudah baik, cuma icon yang saya screenshot sepertinya perlu di-refine
  lagi. Supaya tidak terlalu seperti kartun."): ikon rel kanan diganti garis tipis seukuran ikon rel alat gambar kiri
  (28 px, garis 1,3): Broker activity tiga batang, Watchlist mata (sama dengan menu kiri EDGE), Alerts jam alarm tanpa kaki;
  titik merah kecil di samping jam menggantikan gelembung angka (angkanya di tab Log dan tooltip); tooltip hanya saat
  hover ("Rapikan mockup"). Jam alarm tanpa kaki dipakai juga di ketiga mockup.

**Jawaban user 2026-12-17 atas delapan pertanyaan terbuka (ditanyakan dengan konteks): "Alert maksimal paid 25, di LIVE
maks 25, unlimited di MAIN karna hanya nutuk admin / 2A / 3A / 4B / 5A / 6A / 7B / 8A":**
- UD324: Paid paling banyak 25 alert di situs live; admin tanpa batas (di beta hanya admin). Tidak login dan Free tanpa
  alert (pilihan A yang ditawarkan; angkanya diubah user). `ACCESS_MATRIX.md` bagian 1 dan 3 diperbarui.
- UD329 → 2A: data broker yang masuk beberapa hari sekaligus dicek hari demi hari berurutan; setiap bunyi menyebut tanggal
  datanya.
- UD330 → 3A: bar yang terlewat saat `alert-worker` mati dicek saat ia hidup lagi dan dikirim bertanda "late", sampai 1 jam
  ke belakang; yang lebih lama hanya dicatat.
- UD331 → 4B: split, bonus, rights issue dan suspensi tidak menjeda alert; alert tetap berjalan.
- UD332 → 5A: notifikasi browser hanya selama ada tab EDGE terbuka; Web Push menyusul bersama Telegram.
- UD333 → 6A: garis smoothing baru bawaannya mati.
- UD334 → 7B: halaman Watchlist ikut harga live (perubahan cakupan halaman Watchlist; `WATCHLIST_FORMULAS.md` ikut
  diperbarui saat dibangun).
- UD335 → 8A: panel kanan terakhir diingat; Log panel 30 hari; log disimpan 90 hari.

**UD336 (user 2026-12-17: "1A / 2 kita pakai apa ya sekarang, resend ya, coba cek ada batasnya gimana / 3A"):**
- 1A: 25 alert dihitung dari semua alert, termasuk yang dijeda dan berhenti.
- 3A: tidak login dan Free melihat tab Alerts; klik membuka kotak Sign in atau kotak upgrade.
- 2: email EDGE dikirim lewat Resend (`apps/edge-bff/app/mailer.py`, antrean `edge_bff.email_outbox`, satu antrean untuk
  kode masuk, MFA dan email lain). Batas Resend (dibaca 2026-12-17 dari resend.com): paket Free 100 email per hari (hari
  UTC) dan 3.000 per bulan, tanpa kelebihan; Pro USD 20 untuk 50.000 per bulan tanpa batas harian; laju 10 permintaan per
  detik per tim; kuota habis = HTTP 429 dan email tidak dikirim. Keputusan user 2026-12-17 (pilihan A yang ditawarkan):
  "Ok limit 20 per hari / orang - ensure ini sifatnya variable jadi bisa kita adjust. - ini berlaku di LIVE - di MAIN which
  untuk saya, tidak usah ada limit." Jadi: email alert paling banyak 20 per orang per hari di situs live, sebagai angka
  hak paket (seperti `terminal.drawings_max` dan batas Watchlist), sehingga diubah dengan mengganti angka paket tanpa
  mengubah kode; admin tanpa batas, jadi beta (hanya admin) tanpa batas. Penjaga kuota bersama (bagian pilihan A): email
  alert seluruh EDGE berhenti untuk hari itu sebelum menyentuh kuota Resend, agar kode masuk dan MFA selalu terkirim;
  alert yang tidak dikirim lewat email tetap muncul sebagai toast dan notifikasi browser, dan Log mencatat "Email not
  sent: daily limit". Angka penjaganya mengikuti paket Resend EDGE, yang belum diketahui (register UD337).

### Rencana eksekusi (draft untuk review, 2026-12-17; diperiksa dari kode `main` `6151225`; belum "go")

Permintaan user 2026-12-17: "Susun rencana eksekusi". Setelah "go", bagian ini pindah ke `EXEC.md` sebagai
EXEC-TERMINAL-ALERTS. Semua pekerjaan di branch sesi; tidak ada deploy tanpa konfirmasi user per deploy (AGENTS.md
"Deploys").

**Bentuk sistem (dari kode yang ada):**
- edge-bff memegang tabel dan rute, seperti Backtest: worker privat tanpa Postgres, dipanggil edge-bff dengan kunci
  (`apps/edge-bff/app/backtest.py`, `BACKTEST_WORKER_URL`/`_KEY`).
- `alert-worker` (layanan baru, TypeScript) memakai inti Screener untuk rumus dan kondisi (`apps/edge-bff/screener/src/core`,
  seperti `apps/backtest-worker/src/grammar.ts`), membaca riwayat harga lewat terminal-api (`apps/backtest-worker/src/terminal.ts`)
  dan harga live dari Redis `idx-redis-worker` dengan user baca-saja (`EDGE_LIVE_REDIS_URL`, D-1 A), mengambil daftar
  alert dari edge-bff dan mengirim setiap bunyi kembali ke edge-bff.
- edge-bff menulis Log, mengantrekan email lewat antrean yang ada (`apps/edge-bff/app/mailer.py` `enqueue`, Resend, daftar
  supresi), menegakkan batas paket, dan mengirim bunyi ke halaman yang terbuka lewat SSE (seperti `/api/v1/live/bars`).

**Tahap:**

| Tahap | Isi | File utama | Uji |
|---|---|---|---|
| A0 Kontrak | `apps/edge-bff/alerts/CONTRACT.md`: bentuk alert (kondisi dalam bahasa kondisi bersama; acuan gambar atau panel; indikator dengan parameter tersimpan, 7A/B), pemicu, kedaluwarsa, Log, rute publik dan rute worker, batas; baris `to_check` di `verification/records/recheck_ledger.json` per fitur (aturan UD125) | kontrak, ledger | `scripts/tests/test_recheck_ledger.py` |
| A1 Bahasa kondisi | operator baru di inti Screener: Crossing dua arah, Entering / Exiting / Inside / Outside Channel dengan batas garis atau angka; Moving Up/Down (%) lewat `change`/`change_pct` dalam N bar; operator % hanya untuk satuan selalu positif (6A, dari `unit`) | `screener/src/core/contract.ts`, `condition.ts`, `validate.ts`, inti Backtest `conditions.ts` | gerbang look-ahead (`apps/backtest-worker/tests/lookahead.test.ts` mengambil operator dari registri), golden Screener (tambahan saja) |
| A2 Registri | kolom jenis output (kejadian / keadaan / kategori / nilai) di `indRegistry.json` dan `flowRegistry.json`, diturunkan ke `screener-registry.json` (2A); I61 mendapat `confirmed_high` / `confirmed_low` (lab, `INDICATOR_BETA_TO_LIVE.md` Part A); garis smoothing (MA dan Smoothing BB) pada SMA, EMA, RSI, CCI, OBV, bawaan mati (4B, 6A): indikator rilis berubah, jadi tripwire, golden dan cek look-ahead data nyata | `terminal/src/data/*.json`, `calc/indicators.ts`, `lab/index.ts`, `screener/scripts/build-screener-registry.mjs` | uji calc per indikator, registri, look-ahead, `look_check11.mjs` |
| A3 Database | migrasi expand-only: `edge_bff.alerts`, `alert_events` (Log; dibersihkan setelah 90 hari, 8A), `alert_settings` (notifikasi, jadwal, panel terakhir); migrasi hak paket: hak alert, maks 25 alert (semua dihitung, 1A), maks 20 email per hari (variabel paket), Paid; admin `*` tanpa batas | `database/migrations/2026MMDD_*`, `DATABASE_SCHEMA.md`, `DATABASE_CHANGELOG.md` | uji migrasi edge-bff, `test_plan_rights_snapshot.py`, `ACCESS_MATRIX.md` |
| A4 Rute edge-bff | `/api/v1/alerts` (buat, ubah, jeda, lanjut, salin, hapus, massal), `/log` (baca, tandai dibaca, CSV), `/stream` (SSE), pengaturan notifikasi; rute privat worker; batas 25 dan 20 email (beta: admin tanpa batas); penjaga kuota Resend bersama (angka dari UD337); gambar yang dihapus lewat `PUT /terminal/drawings` menghapus alertnya di server juga (keputusan 5 dijamin backend, bukan hanya dialog) | `apps/edge-bff/app/alerts.py`, `main.py`, `drawings.py`, `mailer.py` | uji rute, batas, penolakan (aturan "Gates and evidence": pesan menyebut batas dan cara memperbaiki) |
| A5 alert-worker | langganan Redis `idx:live`; kelompok (ticker, timeframe, seri) dihitung sekali; pemicu Once only / per bar / per bar close / per minute; kedaluwarsa WIB; bar terlewat sampai 1 jam dikirim "late" (3A); Flow hari demi hari dengan tanggal datanya (2A); gambar: trend line per bar (2A), ray, horizontal line/ray, channel, rectangle, price range, fib, long position; garis panel membaca pengaturan panel sekarang; indikator membaca parameter tersimpan | `apps/alert-worker/src/*` | uji pemicu dan geometri, replay bar rekaman (angka buatan), uji "nilai di t hanya membaca data sampai t" |
| A6 Terminal | dialog alert (mockup v1), tombol Alert (`Alt + A`), menu legend, menu klik kanan gambar, ikon jam di gambar, konfirmasi hapus di semua jalan hapus; rel kanan + panel Watchlist + panel Alerts, laci di 1100 px ke bawah (mockup panel kanan) | `terminal/src/app/*`, `index.html`, `styles/terminal.css`, `shared/edge-session.ts` (kunci penyimpanan baru) | `look_check11.mjs` (setiap judul, saklar, baris kontrol baru), cek ukur `CHART_INTERACTIONS.md` / `UI_TABLES_LAYOUT.md` (L7, T2, T4, T9), `tests/test_storage_registry.py` |
| A7 Harga live list | rute kutipan live ringan untuk sampai 50 ticker (harga terakhir dan perubahan, bukan seluruh bar; `MAX_TICKERS` 8 tetap untuk grafik); panel Watchlist dan halaman Watchlist memakai harga live (UD327 A, UD334 B) | `apps/edge-bff/app/live_prices.py`, `watchlist/src/*`, `WATCHLIST_FORMULAS.md` | uji rute, uji beban, `test_watchlist_formulas_doc.py`, `PAGE_PERFORMANCE.md` |
| A8 Halaman Alerts dan shell | sub-app `apps/edge-bff/alerts` (design system, mockup halaman), entri rel shell, tab `released` di `catalog/releases.json` (UD328 A), kotak Sign in / upgrade untuk tidak login dan Free (3A); toast, notifikasi browser, bunyi dan jadwal di shell untuk semua halaman | `apps/edge-bff/alerts/*`, `static/index.html`, `static/edge-labels.js`, `catalog/releases.json` | `tests/test_live_switch.py`, `test_ui_consistency.py`, `test_table_rove.py`, cek tampilan 1440/1152/390/360 terang dan gelap |
| A9 Dokumen | `ALERTS_RULES.md` (setiap kondisi, pemicu, batas dan jalur data dalam bahasa Indonesia sederhana dengan contoh), `ACCESS_MATRIX.md`, `RAILWAY_CHANGELOG.md`, `.railway/railway.ts`, daftar kepatuhan `CHART_INTERACTIONS.md` / `UI_TABLES_LAYOUT.md`, `PAGE_PERFORMANCE.md` | dokumen | uji dokumen yang ada |
| A10 Cek | uji terarah tiap tahap (CI menjalankan suite penuh); `docs/known-slop/CHECKLIST.md` dan probe sebelum cek sub-agent; cek sub-agent dan cek ulang hanya dengan persetujuan user, model dan tingkat berpikir pilihan user (AGENTS.md aturan 8) | | |

**Deploy (setiap langkah dengan konfirmasi user):**
1. Migrasi di database bersama (dev), expand-only: situs live yang memakai kode lama tidak terpengaruh.
2. Layanan Railway baru `alert-worker`: membuat layanan atau menghubungkan repo adalah tindakan akun (ERRORS M514), jadi
   dilakukan user, atau diunggah lewat CLI seperti backtest-worker; variabelnya (kunci worker, URL terminal-api, Redis
   baca-saja) dicatat namanya saja.
3. Push `main`: beta (edge-bff) menerima semuanya; CI dibaca sampai selesai setelah push dan merahnya dilaporkan.
4. Situs live hanya atas permintaan user (`LIVE_PROMOTION.md`, `scripts/live_diff.py --sites`).

**Masih terbuka:**
- UD337: paket Resend (angka penjaga kuota). Tidak menahan A0-A3.
- Usulan, perlu jawaban: operator baru A1 hanya di bahasa kondisi dan alert; menampilkannya di halaman Screener dan
  Backtest bukan bagian eksekusi ini.
- Usulan, perlu jawaban: deploy beta dua kali: M1 sesudah A0-A6 (alert bekerja dari Terminal, toast dan Log) dan M2
  sesudah A7-A9 (halaman Alerts, panel Watchlist dan harga live), atau sekali di akhir.
