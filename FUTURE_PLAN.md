# Rencana ke depan: usulan dan keputusan yang masih terbuka

Sejak 2026-10-06 (keputusan user), pekerjaan yang **sudah disetujui** tetapi belum dieksekusi ada di `PLAN.md`, dan
eksekusi yang sudah disetujui ada di `EXEC.md`.
Dokumen ini berisi sisanya:
- usulan yang belum disetujui;
- rencana masa depan;
- keputusan user yang masih terbuka.

Butir yang disetujui user dipindah ke `PLAN.md` atau `EXEC.md` pada tugas yang sama. Kode masalah merujuk ke
`ERRORS_AND_SOLUTIONS.md`.

## 0. PRIORITAS TINGGI

### M157 — total beli ≠ total jual di Broker Summary 2016–2020 (HIGH PRIORITY, user 2026-10-15: "describe di future plan dan remark as high priority ... agar agent lain bisa bantu investigate")

**Ringkasan untuk agen yang menyelidiki.** Di `Feature_03_Stock_Broker_Daily`, `total_buy_value` (jumlah `buy_value_1d`
semua broker per saham, tanggal, papan) seharusnya sama dengan `total_sell_value`: setiap transaksi punya broker pembeli
dan broker penjual dengan nilai yang sama. Ternyata tidak sama di 47.768 dari 2.268.015 baris. Hampir semuanya di
2016–2020. Feature_03 sudah direkonsiliasi persis ke sumber mentah, jadi celahnya ada di data sumber
`IDX_Broker_Summary` (Stockbit, lewat `apps/stockbit-broker-backfill`), bukan di rumus Feature.

**Fakta yang sudah terverifikasi** (pgweb read-only 2026-10-15, `lucid-patience/dev`; bukti
`verification/feature03/BUY_SELL_IDENTITY.md`):

| Papan | 2016 | 2017 | 2018 | 2019 | 2020 | 2021–2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|
| Regular, baris tidak sama | 14.270 / 97.000 | 7.849 / 118.461 | 9.084 / 136.753 | 10.647 / 145.085 | 5.446 / 154.717 | 0 | 2 / 261.053 | 2 / 203.536 |
| Regular, rata-rata selisih relatif | 3,8% | 5,1% | 4,0% | 3,4% | 5,4% | – | 2,5% | 80% |
| Nego, baris tidak sama | 76 | 53 | 9 | 139 | 116 | 0 | 0 | 0 |
| Tunai, baris tidak sama | 41 | 10 | 15 | 7 | 2 | 0 | 0 | 0 |

- Selisih terbesar Rp 291.005.760.675 dalam satu baris.
- `foreign_net_value + domestic_net_value = total_buy_value − total_sell_value` berlaku di setiap baris (DATABASE_CHANGELOG,
  rebuild Feature 03 v2), jadi selisih itu juga muncul sebagai net asing + domestik yang tidak nol di level saham.
- Rekonsiliasi Feature_02/03 ke `IDX_Broker_Summary`: nol baris hilang, nol baris lebih, nol selisih nilai
  (DATABASE_CHANGELOG, backfill Feature 02 dan rebuild Feature 03). Artinya angka sumber diteruskan apa adanya.
- Sampel lama "1 dari 89.933 baris" hanya mencakup data sejak 2026-06-01. Sampel itu tidak boleh dipakai sebagai bukti
  untuk seluruh riwayat.

**Belum terverifikasi: dugaan penyebab dan cara mengeceknya.** Semua cek bersifat read-only.
1. **Broker hilang di halaman sumber lama.** Mungkin Stockbit mengembalikan daftar broker terbatas, atau broker yang
   sudah tutup tidak tercatat. Cek: per (Symbol, Date, Market Board) yang tidak sama, bandingkan jumlah broker baris
   tersebut dengan baris yang sama di hari sekitarnya, lalu lihat apakah selisihnya cocok dengan satu broker yang hilang.
   Cek juga apakah broker di `IDX_Broker_Profile_History` yang aktif saat itu tidak muncul.
2. **Batas jumlah baris per halaman atau paginasi di backfill.** Cek kode `apps/stockbit-broker-backfill`: apakah
   respons dibatasi top-N atau diputus per halaman. Hitung juga apakah baris yang tidak sama cenderung yang jumlah
   brokernya mendekati angka bulat (misalnya 50 atau 100).
3. **Pembagian Investor Type.** Apakah Domestic/Foreign untuk satu broker kadang hanya satu sisi. Cek: di baris yang
   tidak sama, jumlahkan `Buy Value` dan `Sell Value` per `Investor Type`.
4. **Pembanding luar.** Bandingkan nilai transaksi saham itu di hari itu (`Price_Stock_Indonesia_IDX` volume × harga,
   atau nilai IDX bila ada) dengan `total_buy_value` dan `total_sell_value`. Sisi yang lebih dekat ke nilai bursa
   menunjukkan sisi mana yang kurang.
5. **Muatan ulang parsial.** Cek `ingestion_time` dan log muatan untuk tanggal yang tidak sama: apakah dimuat dalam batch
   yang sama, terputus, atau diulang.
6. **Empat baris 2025–2026.** Pemeriksaan per baris (Symbol, Date, Board), karena pola ini berbeda dari 2016–2020.

Kueri awal per tahun dan papan ada di bukti `verification/feature03/BUY_SELL_IDENTITY.md`. Jalankan per partisi
(tahun atau rentang ticker) sesuai Part A A3.23, jangan sebagai satu kueri besar.

**Dampak.**
- Jawaban yang menjumlah net broker atau net asing/domestik di level saham, sektor atau pasar untuk 2016–2020 bisa
  membaca celah sumber sebagai akumulasi. Contohnya pertanyaan "akumulasi broker", "net asing tahunan" atau backtest
  aliran dana.
- Fitur turunan yang memakai jumlah net (Feature_02 rolling di level saham, Feature_03 net totals) membawa celah yang
  sama.

**Yang sudah dilakukan.** Katalog sudah menyatakannya (migrasi `20261015_011`, ERRORS M154 a dan M157): selisihnya nol
atau celah sumber, bukan permintaan; akumulasi dibaca dari net per broker atau per tipe investor.

**Yang belum.**
- Akar penyebab di sumber (cek 1–6).
- Catatan cakupan per tahun di `AI_data_coverage` atau penanda per baris (misalnya `source_balance_gap`) supaya AI dan
  ekspor bisa memilah baris yang tidak seimbang.
- Keputusan user: muat ulang 2016–2020 dari sumber (bila sumber sekarang lengkap), tandai saja, atau keluarkan dari
  analisis aliran.

Setiap perubahan data atau skema mengikuti AGENTS.md (migrasi baru, baca balik, changelog) dan butuh persetujuan user.

### EDGE-CTX — dipindah ke EXEC.md (EXEC-EDGE-CTX), 2026-10-15

## 1. Antrean perbaikan dekat

### M68 — catatan untuk AI kehilangan nilai saringan (HIGH ALERT, disetujui masuk rencana 2026-10-03)

- **Masalah:**
  - Gudang (sandbox) menyimpan saringan pesanan data dalam bentuk baku berlabel `values` (daftar).
  - Orc (`app/data_record.py` `scope_text`) mencari label `value`, sehingga buku catatan untuk AI tertulis
    "Industry EQ" tanpa "Banks".
  - Di g7 giliran 2, AI bingung, mengulang pesanan 3 kali, sempat mendapat angka yang salah, lalu pulih.
- **Kenapa lolos:** tes langkah 4 memakai contoh nota karangan, bukan nota asli buatan gudang.
- **Perbaikan (permanen, kontrak antar-service):**
  1. `scope_text` membaca `values`. `value` tetap diterima untuk catatan lama. Daftar panjang diringkas.
  2. Tes kontrak memakai fungsi asli sandbox `canonical_scope` untuk semua jenis saringan (EQ, IN, AND/OR/NOT,
     angka).
  3. Pelajaran di `ERRORS_AND_SOLUTIONS.md`: kode yang menampilkan atau menyalin keluaran service lain dites dengan
     keluaran asli service itu.
- **Risiko dan mitigasi:**
  - *Catatan lebih panjang.* Diringkas; batas catatan 8.000 karakter tetap berlaku.
  - *Bentuk saringan baru.* Tes membuat semua jenis node langsung dari sandbox.
- **Verifikasi:**
  - tes orc dan sandbox;
  - deploy dev;
  - g7 giliran 1–2: catatan memuat "Market Board EQ Nego", dan giliran 2 tidak mengulang pesanan.

### S28 — ruang kerja analisis tidak dikembalikan

**Kapan ruang kerja dianggap "selesai":**
- Ruang kerja dianggap selesai di akhir **setiap jawaban** (setiap giliran), bukan di akhir percakapan.
- Percakapan bisa berhenti kapan saja tanpa tanda, sehingga sistem tidak pernah tahu kapan percakapan benar-benar
  berakhir. Satu jawaban selalu punya akhir yang jelas.

**Yang tetap disimpan setelah ruang kerja dilepas** (nilai dari konfigurasi sandbox sekarang):

| Barang | Disimpan di | Bertahan | Kalau user kembali |
|---|---|---|---|
| Data yang sudah diambil (bundle) | Disk sandbox | 24 jam (`PY_SANDBOX_BUNDLE_RETENTION_HOURS`) | Dibaca ulang dari disk tanpa query ke database; ruang baru siap dalam hitungan detik |
| Tabel hasil yang sudah dirilis | Sandbox | 24 jam (`PY_SANDBOX_RESULT_RETENTION_HOURS`) | Dibuka dengan `load_output` |
| Buku catatan percakapan (definisi, temuan, rencana) | Database percakapan | Sepanjang percakapan | Langsung dibaca AI |
| Variabel sementara di memori Python | Ruang kerja | Hilang saat dilepas | Dihitung ulang dari tabel atau bundle bila perlu |

**Contoh: user pergi coffee break 1 jam, lalu kembali.** Model tidak mengulang dari awal.
- AI membaca buku catatan.
- Sistem membuka ruang kerja baru di atas data yang sudah ada di disk.
- AI memuat tabel hasil sebelumnya.

Yang hilang hanya hitungan sementara yang tidak dirilis. Kalau user kembali **lebih dari 24 jam** kemudian, data
diambil ulang dari database, tetapi rencana dan definisinya tetap sama karena ada di buku catatan.

**Langkah dekat (permanen):**
1. Di akhir setiap jawaban, orc meminta sandbox melepas semua ruang kerja milik jawaban itu:
   - ruang yang punya hasil → "siap dipakai ulang" (bisa diambil percakapan yang sama, atau digusur bila slot
     dibutuhkan);
   - ruang lain → ditutup.

   Batas menganggur 15 menit tetap ada sebagai jaring pengaman.
2. Satu ruang aktif per jawaban. Membuka ruang kedua otomatis menjadikan ruang pertama "siap dipakai ulang". Kasus g7:
   3 ruang dibuka dalam satu jawaban.
3. Antrean menggantikan penolakan "penuh": permintaan menunggu slot dengan batas waktu, lalu AI dan user diberi tahu
   bila tetap penuh.

**Risiko dan mitigasi:**
- *Giliran berikutnya butuh ruang yang sudah dilepas.* Ruang dijadikan "siap dipakai ulang", bukan dihapus, dan data
  tetap di disk.
- *Orc mati sebelum melepas ruang.* Batas 15 menit tetap ada.
- *Antrean membuat jawaban lebih lama.* Ada batas tunggu, posisi antrean diumumkan, dan ada pesan jelas bila habis
  waktu.

### R-STORE — tabel hasil tahan lama, ruang kerja sementara (masuk round 2026-10-03; DEPLOYED dev 2026-10-03, belum diverifikasi live: `OUTSTANDING_ISSUES.md` S29 / R-STORE)

**Benchmark:**
- [OpenAI Code Interpreter](https://developers.openai.com/api/docs/guides/tools-code-interpreter): ruang kerja
  kedaluwarsa setelah 20 menit tidak dipakai, isinya dibuang, dan OpenAI menyarankan data disimpan di sistem sendiri.
- [Claude code execution](https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool): setelah
  sekitar 5 menit menganggur, ruang kerja di-checkpoint dan bisa dipulihkan sampai 30 hari.
- Platform data besar (Databricks, Snowflake, BigQuery, QuantConnect): data tinggal di gudang, mesin hitung sementara,
  dan yang disimpan lama adalah resep serta hasil kecil.

**Kondisi sekarang:**

| Barang | Disimpan di | Bertahan | Saat percakapan aktif lagi |
|---|---|---|---|
| Riwayat tanya-jawab | Postgres (orc) | 30 hari | Ke AI, hanya ±4.000 token terbaru (`AI_MAX_HISTORY_TOKENS`) |
| Buku catatan | Postgres (orc) | 30 hari | Ke AI, maks. 8.000 karakter (`MAX_NOTE_CHARS`) |
| Tabel hasil | Disk sandbox | 24 jam (`PY_SANDBOX_RESULT_RETENTION_HOURS`) | Lewat 24 jam hilang, harus dihitung ulang |
| Data mentah (bundle) | Disk sandbox satu mesin | 24 jam | Lewat 24 jam diambil ulang; angka bisa bergeser karena data bertambah |
| Memori sesi Python | Sandbox | 15 menit menganggur | Mulai kosong |

**Kondisi ideal:**

| Barang | Disimpan di | Bertahan | Saat percakapan aktif lagi |
|---|---|---|---|
| Riwayat | Postgres | Selama percakapan ada | Ke AI |
| Buku catatan + resep lengkap (pesanan data, kode, **batas tanggal data**) | Postgres | Selama percakapan ada | Ke AI |
| Tabel hasil | **Postgres** (tabel besar: file di bucket, alamatnya di Postgres) | Selama percakapan ada | Hanya tabel yang **dibuka AI** (`load_output`) dimuat ke sesi baru |
| Data mentah | Cache bersama | Jam | Dipakai ulang, atau dibuat ulang dari resep dengan batas tanggal yang sama |
| Memori sesi Python | Sandbox | Dilepas di akhir setiap jawaban | Mulai kosong |

**Alur saat percakapan aktif lagi:**
1. Orc mengambil riwayat dan buku catatan dari Postgres, lalu memberikannya ke AI. Keduanya tidak masuk ke sandbox.
2. Kalau jawabannya sudah ada di catatan, AI menjawab tanpa sandbox.
3. Kalau perlu hitung, sesi baru dibuka dalam keadaan kosong. Tabel lama yang dipanggil AI diambil dari Postgres; data
   mentah diambil dari cache atau resep.
4. Jawaban selesai: tabel baru disimpan ke Postgres, lalu sesi dilepas.

**Tiga celah yang ikut ditutup:**
- **Persetujuan basi.** Tiket rencana riset kedaluwarsa 1 jam (`AI_RESEARCH_PLAN_TTL_SECONDS`). Usulan: rencana yang
  kedaluwarsa diajukan ulang otomatis dari catatan, dengan pesan "rencana ini dibuat kemarin, setujui ulang?".
- **Ingatan percakapan panjang.** Giliran lama terbuang dari riwayat. Usulan: buku catatan wajib memuat ringkasan setiap
  jawaban (angka utama + definisi), sehingga giliran lama tetap bisa dirujuk; AI tidak boleh menebak isi giliran yang
  tidak terlihat.
- **Angka bergeser.** Hitung ulang memakai batas tanggal data yang sama. Kalau user minta data terbaru, AI wajib
  menyebut bahwa angkanya berbeda dari jawaban sebelumnya.

**Hubungan dengan S28:** penyimpanan tahan lama membuat pelepasan ruang kerja di akhir setiap jawaban aman (tidak ada
yang hilang). S28 tetap butuh tiga langkahnya sendiri (lepas di akhir jawaban, satu ruang aktif per jawaban, antrean).
Untuk 100 pengguna bersamaan tetap perlu bagian 2.

**Keputusan terbuka:**
- batas ukuran tabel hasil di Postgres (usulan: 50.000 baris; lebih dari itu disimpan sebagai file di bucket);
- bawaan saat user kembali: batas tanggal lama + tawaran hitung ulang dengan data terbaru.

**Risiko dan mitigasi:**
- *Biaya penyimpanan.* Batas ukuran per tabel, dan tabel dihapus bersama percakapan.
- *Migrasi skema baru di Postgres.* Forward migration + catalog, sesuai AGENTS.md.
- *Tabel lama di disk sandbox saat transisi.* Dibaca dari keduanya selama masa peralihan.

**Verifikasi:**
- tes lokal;
- golden test baru: percakapan panjang dengan jeda lebih dari 24 jam (simulasi dengan memajukan waktu kedaluwarsa)
  yang membuka tabel lama dan mendapat angka sama.

## 2. Masa depan: banyak pengguna bersamaan (contoh 100 orang)

**Kondisi sekarang:**
- 1 mesin sandbox (replika 1) dengan 2 ruang kerja (`PY_SANDBOX_MAX_SESSIONS`, maksimal 4).
- Data bundle disimpan di disk mesin itu.
- Paling banyak 2–4 analisis bisa berjalan serentak; permintaan berikutnya ditolak "penuh".

**Yang perlu dibangun sebelum dibuka ke banyak pengguna:**

| No | Kebutuhan | Penjelasan |
|---|---|---|
| 1 | Pelepasan ruang di akhir jawaban | Bagian S28 di atas |
| 2 | Antrean | Menunggu slot, bukan langsung ditolak |
| 3 | Beberapa mesin sandbox | Pengatur membagi jawaban ke mesin yang punya ruang kosong |
| 4 | Penyimpanan data bersama | Bundle disimpan di tempat yang bisa dibaca semua mesin, supaya giliran berikutnya bisa jalan di mesin mana saja |
| 5 | Jatah per percakapan | Satu percakapan tidak boleh memakai banyak ruang sekaligus |
| 6 | Pertanyaan sederhana tanpa ruang Python | Total, ranking, dan min/maks dijawab lewat ringkasan database (G18) |
| 7 | Uji beban | Simulasi 100 percakapan untuk mengukur jumlah ruang yang dibutuhkan |

- **Perkiraan kasar (belum diukur):** satu ruang dipakai 1–3 menit per pertanyaan. Untuk 100 orang aktif, perkiraannya
  10–20 ruang serentak, atau 3–5 mesin sandbox dengan antrean. Angka pastinya diukur lewat uji beban (no. 7).
- **Benchmark:** JupyterHub (satu kernel per user di kumpulan mesin yang bisa ditambah, plus pembersih kernel
  menganggur) dan pool koneksi database (dipinjam, lalu dikembalikan di akhir permintaan).
- **Keputusan user yang masih terbuka:** tambahan biaya server dan perubahan arsitektur untuk no. 3–4.

## WORKSPACE-TABS — dipindah ke `PLAN.md` WORKSPACE-TABS (disetujui user 2026-12-10: "ok semua"), lalu ke `EXEC.md` EXEC-WORKSPACE-TABS (go 2026-12-10)

## TERMINAL-MULTICHART — dipindah ke EXEC.md EXEC-TERMINAL-MULTICHART (2026-12-14)

Rencana implementasi, keputusan user (UD235, UD237, UD238, M682 2A, M679) dan catatan mockup kini di `EXEC.md`
EXEC-TERMINAL-MULTICHART (user 2026-12-14: "Siapkan implementation plan"). Catatan mockup lengkap ada di riwayat Git
berkas ini sebelum commit pemindahan.

## SHARED-SERVICES-LIVE — layanan bersama tanpa tahap beta (usulan 2026-12-16; terminal-api DISETUJUI 2026-12-16, pindah ke EXEC.md EXEC-SYNC-15DES "SY8 A"; yang tersisa di sini: pekerja dan AI, "pekerja menyusul")

Pertanyaan user 2026-12-16: "terminal API better dipisah khusus live dan main better dipisah atau tidak?"

**Fakta (dibaca 2026-12-16).**
- Satu layanan terminal-api melayani beta, situs live dan tiga pekerja: `EDGE_TERMINAL_URL` edge-bff dan edge-bff-live
  serta `TERMINAL_URL` screener-worker, backtest-worker dan broker-pnl-worker semuanya
  `terminal-api.railway.internal:8080` (nama variabel dan alamat saja, `railway variables`).
- terminal-api tidak punya sumber GitHub (`.railway/railway.ts` `terminalApi`): setiap versinya unggahan CLI, dan
  langsung melayani situs live. Sejak `live` terakhir dipindah (2026-12-06, `37ef9a05`) terminal-api diunggah 5 kali
  (12-07, 12-08, 12-10, 12-11, 12-13) untuk kebutuhan beta; situs live menerima kelimanya tanpa tahap uji di beta.
  Penjaganya: aturan "hanya menambah" (`LIVE_PROMOTION.md` bagian 2 butir 4), tes CI dan healthcheck `/ready`.
- Satu replika, 2 proses × 8 koneksi = 16 dari batas 20 koneksi `terminal_api_login`
  (`verification/edge_multiuser/capacity_fairness_scale_cost.md`): layanan kedua butuh login sendiri atau batas baru.
- Mekanisme yang sama berlaku untuk screener-worker (Screener penuh untuk Paid di live), backtest-worker dan
  market-ai-orc: di-deploy dari `main` atau unggahan, langsung sampai ke live (AGENTS.md "Deploys").
- ERRORS M779: urutan "terminal-api dulu, baru migrasi `20261215_053`" diatur tangan dan sempat tertulis keliru.

**Kelas masalah.** Layanan yang dipakai situs live tetapi tidak mengikuti branch `live`: perubahan untuk beta sampai ke
pengguna live tanpa tahap beta, dan versi halaman live bisa tertinggal dari versi layanan datanya.

**Usul (lapisan: topologi deploy, bukan aturan tertulis).** Setiap layanan yang dipanggil edge-bff-live punya kembaran
`-live` yang di-deploy dari branch `live` (cara edge-bff-live): satu promosi memindahkan halaman dan layanannya dari
commit yang sama. Mulai dari terminal-api; pekerja menyusul saat fiturnya ada di live (pemicu UD204). Penjaga yang
diturunkan dari `.railway/railway.ts`: tes gagal bila edge-bff-live menunjuk layanan yang tidak di-deploy dari `live`.
Data tetap satu salinan (Postgres, bucket berkas, terminal-publisher): migrasi tetap hanya menambah.

**Tidak tercakup.** Beban Postgres dari beta tetap dirasakan live; perubahan format berkas publisher tetap sampai ke
keduanya. **Biaya.** Satu layanan kecil tambahan (terminal-api saat diam sekitar 0,14 GB; perkiraan lama sekitar USD 1,5
per bulan), satu login database, kunci layanan, pembaruan `LIVE_PROMOTION.md`. **Verifikasi.** `/version` terminal-api
live = commit `live`; perubahan di terminal-api beta tidak mengubah jawaban live; uji asap live; tes penjaga di atas.

## PRE-RALLY — Terminal: panel untuk mengenali fase pra-reli (usulan 2026-11-07, menunggu pilihan user)

- Kata user, 2026-11-07: "bisa siapkan lagi kira-kira, just using a dummy data, mungkin 20 opsi dalam satu HTML, yang
  kira-kira panel bisa kita tambahkan sebagai indikator terpisah atau panel di sebelah kanan. Benchmark dulu terhadap
  research dulu supaya ... rekomendasi yang kamu kasih relevan. Take into account data yang saat ini ada di indikator
  flow. Goalnya dari user tahu fase-fase yang menjadi potensial pre-rally."
- Usulan: `verification/terminal_api/pre_rally_panels/pre_rally_options.html` (20 opsi, data contoh, acuan riset dan
  sumber data per opsi: indikator Flow yang ada, harga, atau hitungan baru). Menunggu pilihan user; belum ada go.

## CI-TESTS-AND-FL51 — tiga usulan dari EXEC-TERMINAL-LAG-2 (2026-11-22, menunggu keputusan user)

Ditemukan saat rilis perbaikan drag Terminal; masing-masing dengan penyebab terverifikasi di ERRORS_AND_SOLUTIONS.md:
- **M539** (tes CI edge-bff "too many clients"): fixture `store` menutup pool koneksinya sesudah setiap tes, `Store(...)`
  yang dibuat langsung di tes ditutup juga, dan satu tes penjaga jumlah koneksi. Hanya kode tes. Tanpa ini deploy beta
  bisa tertahan acak (sudah dua kali 2026-11-22).
- **M541** (tes admin dari `/backtest` menghitung 404 halaman Backtest): server tes melayani sub-app dari tempat langkah CI
  mem-build-nya (satu helper untuk semua tes browser); tes tetap menolak 404 yang tidak diharapkan. Hanya kode tes.
  **Sudah dibangun** di branch `claude/pensive-feynman-4ahfe3` (`6b3edc6c`, ERRORS M546: `tests/conftest.py` `built_pages`,
  diturunkan dari baris COPY Dockerfile; 10 dari 10 run lulus); sampai di `main` bersama branch itu, dengan konfirmasi
  user (AGENTS.md "Deploys").
- **M540** (judul FL51 menulis "Sell" saat Show = Loaders): kata sisi di judul indikator Flow diambil dari label pilihan
  registry. Mengubah teks legenda yang user lihat.

## FI-SPEED — Terminal: sisa waktu muat di sisi server (usulan 2026-11-01, menunggu keputusan user)

User 2026-11-01: "untuk load data obligasi kayaknya lama banget deh ... Coba cek deh, kenapa bisa selama ini ya?". Dua
penyebab di halaman sudah diperbaiki (ERRORS M333). Penyebab berikut terukur tetapi butuh keputusan karena menyentuh
server, region, atau biaya:

| # | Penyebab terukur | Usulan | Hemat | Biaya / risiko |
|---|---|---|---|---|
| S1 | terminal-api (sfo) membaca `state.json` dari bucket Singapura di jalur permintaan, paling lama setiap 60 detik: permintaan yang memicunya menunggu sekitar 0,6–1 s | Pembacaan pindah ke latar belakang. Permintaan memakai salinan terakhir, dibaca ulang sebelum kedaluwarsa | Sampai 1 s per kunjungan sesudah jeda | Sekitar 2.900 GET kecil per hari (2 proses × 1 per menit) |
| S2 | Manifest tiap ticker dibaca dari bucket sekali per publikasi: ticker yang belum dibuka sejak publikasi terakhir menunggu sekitar 0,6 s | Sesudah publikasi baru, terminal-api memuat semua manifest di latar belakang | Sekitar 0,6 s untuk ticker pertama kali dibuka | Sekitar 870 GET per publikasi per proses |
| S3 | Bucket menjawab file kecil dengan waktu tunggu awal sekitar 0,55 s (diukur dari AS; dari Jakarta belum diukur) | (a) ukur dulu dari lokasi user dengan `?perf=1`; (b) file kecil (di bawah ~64 KB) dikirim langsung di jawaban /bundle | Satu putaran ke bucket per file | Mengubah kontrak /bundle (terminal-api, edge-bff, halaman) |
| S4 | Ganti ticker = halaman dimuat ulang (sekitar 0,5 s tetap dengan jeda 200 ms) | Ganti ticker tanpa muat ulang | Sekitar 0,5 s per ganti | Perubahan besar: setiap bagian Terminal membaca datanya sekali saat dimuat |
| S5 | terminal-api dan Postgres di sfo, bucket di sin | Satu region untuk keduanya | Paling besar | Keputusan infrastruktur |


### Before the first lab item or tab (3f's ultracode checker, 2026-11-21; approved 2026-11-22 to run after Phase 4 is on the beta, EXEC.md EXEC-MU-ACCOUNTS; not built)

3f (EXEC option A item 4) built what keeps a lab item out of the public page builds and the tab catalogs. Its checker
(ERRORS M523) found the ways a lab item or tab would still reach people who do not hold it. The item guard was lifted on 2026-11-23 (the user: "Cabut tes penjaga lab"; ERRORS M548): `tests/test_releases.py`
`LAB_KIND_HELD` holds only the kinds without a lab path (a candle pattern; a Flow indicator has one since 2026-11-23, ERRORS M551); the tab guard
(`tests/test_live_switch.py` `LAB_TAB_HELD_UNTIL`) was closed on 2026-12-17 by EXEC-CHART-PATTERNS CP53 B (the shell row
below). Each item below needs the user's go.

| Item | What still happens | The fix at its layer |
|---|---|---|
| Screener worker refusals (checker L2, CAT-3) | BUILT on the branch 2026-11-22 (the user's go): screener-worker `run.ts` `gateSent` runs the rights and the allow walk on the definition as sent, before the normalizer, and names the item by its id only (edge-bff's display name was already the family and the id, `tests/test_releases.py` locks it); `tests/allow.test.ts` (HTTP, the whole answer searched). The worker is shared: it holds for both sites once it is deployed from `main`. Was: `/v1/validate`, `/run`, `/preview` and `/counts` look items up before the plan check: `UNKNOWN_INDICATOR` lists every registry id in `details.allowed`, other refusals name an item, its outputs or parameters, and `CAPABILITY_REQUIRED` names the item; edge-bff relays them. M521 closed the admin-only part. | The worker runs its allow walk on the definition as sent, before the normalizer, as the Backtest worker does, and names an item outside allow by its id only (edge-bff words it). A worker test plants an id outside allow and searches the whole answer. Changes the Screener engine version. |
| Lab formulas for the workers (checker TR-2, B3) | BUILT on the branch 2026-11-22 (the user's go): `'@edge-lab'` mapped by `apps/backtest-worker/loader/resolve.mjs` to `terminal/src/lab/index.ts`, imported first by both workers, their compute threads and both registry generators (by path in the generators, which vitest loads too); `terminal/src/lab` in both engine versions, both Dockerfiles and the screener-worker's watch patterns (`.railway/railway.ts`, applied with the deploy); `apps/backtest-worker/tests/lab_registration.test.ts` (entries derived from the services' own files), `scripts/check_image_imports.mjs` follows the alias. Holds once both workers run it (the backtest-worker by its CLI upload). Was: the registry generators and both workers do not load `terminal/src/lab/index.ts`: the first lab indicator turns `registry:check` red and could not run in a backtest or a screen. | One registration point loaded by both generators and both workers (main and compute threads), `terminal/src/lab` in both engine versions' sources, and the Screener's overlay entry. Changes both engine versions. All or none. |
| The live site's edge-bff (checker L5) | CLOSED 2026-11-21: `live` moved to `4b35b5ed`, which holds 3f's server part (`ec1bd29c`), with the user's go (RAILWAY_CHANGELOG.md 2026-11-21). | Closed; kept here as the record. |
| The shell (checker SERVE-3, TR-13) | BUILT on the branch 2026-12-17 (EXEC-CHART-PATTERNS CP53 B, the user: "membangun dukungan tab lab dulu"; for the first lab tab, Pattern Scan): `catalog/lab_tabs.json` declares each lab tab (id, label, icon); edge-bff (`app/lab_tabs.py`) hands the entries of the lab tabs a principal holds in the session answer's `lab_tabs` (the admin on the beta past the second factor holding `<tab>.view`; `[]` for everyone else and on the live site, `*` included) and answers the tab's address `/<id>` with the shell's page to those principals only (404 otherwise); the shell (`static/edge-app.js` `labTabs`) draws, routes, frames and titles what it is handed. Pattern Scan's rail entry, route, frame wrapper, icon and words left the public shell (the storage registry's texts too); `test_no_tab_is_at_the_lab_stage_yet` became `test_a_tab_is_lab_only_when_the_shell_keeps_it_from_visitors`, and `test_no_lab_tab_is_named_in_the_public_shell` holds a lab tab's name out too; `tests/test_lab_tabs.py` (a made-up lab tab, a Chromium test included). Tested by its author only (RECHECK.md, `feature/chart-patterns-cp53-lab-tabs`); on the beta once the session branch reaches `main`. Earlier part BUILT 2026-11-22 (the user's go): `auth/config` names no lab tab (`app/auth_flows.py`), and `test_no_lab_tab_is_named_in_the_public_shell` holds a lab tab's id out of every public shell file. Was: a lab tab's rail entry, route, frame wrapper and words are in the public `static/edge-app.js` and `edge-labels.js`; the live site's public `auth/config` names it in `hidden_tabs`. A tab that is a page of the shell ships its whole code there. | The shell builds its rail and routes from the session's tabs, a lab tab's words leave `edge-labels.js` until release, `auth/config` names no lab tab, and every new tab is its own `<tab>-app`. The part still open has its owner and trigger in EXEC.md EXEC-MU-ACCOUNTS "Carried open parts" (rule 1); the test-out fix round of 2026-11-22 added to the built part (ERRORS M523). |
| Optional (checker SERVE-2, SERVE-4, CAT-5, L11) | BUILT on the branch 2026-11-22 (the user's go): sign-out answers `Clear-Site-Data: "cache"` (SERVE-2, `tests/test_3f_lab_pages.py`); the Terminal's worker error ends every waiting stage (SERVE-4, `terminal/src/data/live.ts` `failAll`, `tests/data/inputs.test.ts`); a released entry's text names no lab item (CAT-5, `tests/test_releases.py`). L11 (a fixed-name probe file in the lab build for the live smoke) still open. Was: the lab files stay in the admin's private browser cache after sign-out; the Terminal's Web Worker has no error handler; a released entry's text could name a lab item; the live smoke's lab probe passes by absence once the builds differ. | `private, no-cache` with a 304 after the check, or `Clear-Site-Data` at sign-out; `worker.onerror` as the Backtest loader has; a catalog test over all text; a fixed-name probe file in the lab build. The part still open has its owner and trigger in EXEC.md EXEC-MU-ACCOUNTS "Carried open parts" (rule 1); the test-out fix round of 2026-11-22 added to the built part (ERRORS M523). L11 BUILT 2026-11-23 (`6ab63c15`: the lab build's `assets/lab-probe.svg`, `shared/release-filter.mjs` `LAB_PROBE`; ERRORS M548). |
| The admin's synced chart layout (round 2, CRIT-1) | BUILT on the branch 2026-11-22 (the user's go, "termasuk butir 4"): `terminal/src/data/inputs.ts` `restoreSaved` parks an entry whose definition the build lacks; `tests/data/inputs.test.ts` (public build then lab build, the round trip, bound to `indicators.ts`); closed once `live` runs it. Was: the Terminal's `restore()` drops a saved indicator whose definition its build lacks and saves the shorter list (`terminal/src/app/indicators.ts`). One public-build session of the admin's own account deletes its lab indicators from `ml.ind.v1`: the live site always serves the public build, and both sites share the preferences (keyed by owner, no site). An item the principal does not hold is parked and kept instead (3c C3-8). | Park an entry whose definition the build lacks, as a locked one is parked, and never save during restore when entries were dropped. A browser test: the lab build, then the public build, then the lab build again, the layout unchanged. A Terminal change, so the user's go ("Terminal jangan disentuh" is about its indicators; this is its layout code). |
| The stored examples (the example-mode checker, ERRORS M527) | BUILT on the branch 2026-11-22 (`app/examples.py` `released_view`, `tests/test_examples_release_cut.py`); closed for the live site once `live` runs it. Was: the Screener's and the Backtest's example catalogs are cut by the release file when captured (`examples.py` `narrowest_catalog`, `backtest_shown`, each held to edge-bff's `catalog_for` by a test), and then served as stored: an item put at the lab stage after a capture stays in them for every visitor and free account. | edge-bff cuts a stored catalog file by the release file when it serves it (as `catalog_for` cuts the live one), or the release step captures the examples again before a lab item ships; a test plants a lab id in a stored catalog. |
| Items code names or computes (round 2, CRIT-3) | CLOSED 2026-11-22 (the user's go): `apps/edge-bff/tests/test_releases.py` `test_an_item_the_shipped_code_names_is_never_lab` derives the ids the shipped page and worker code names (an id with a digit as a word, `BY_ID.I07` included; one without as a quoted literal; comments, tests and `terminal/src/lab` left out) and refuses the lab stage for them, with its self-test. Was: every Flow formula is keyed by its id in `terminal/src/calc/flow.ts` (FL51's entry is read with `find(...)!`), page modules name about 30 more ids, and built-ins compute some without their id (the Backtest's rank items for I07, I35, I13; the ATR stops for I30; the transform `ma`). Putting one back at the lab stage would keep it in the public bundles or running for everyone. | A test that derives the ids named in page code and the ids built-ins compute, and refuses the lab stage for them, as the standing rule does for the items no worker gates by id (`tests/test_releases.py`). |

Decided (round 2, not held): an item no worker gates by id (a Screener metric with a `ref`, a universe attribute every
answer shows) can never be at the lab stage (`tests/test_releases.py` test_an_item_no_worker_gates_by_id_is_never_lab;
LIVE_PROMOTION.md section 3). A lab build goes only to the admin who holds every item, a lab tab only with its own
`<tab>.view` (CONTRACT.md 8 "Lab code").

Decided 2026-11-22 (the user: "pisahkan per situs ... OK fix it"; built on the branch, ERRORS M526; on the live site once it is promoted). Was open for the user (round 2, W4, ERRORS M526; older than 3f): the live site lists the admin's own beta Backtest jobs
(their requests, a point-in-time condition included, and results) and can cancel a queued beta job, because the job
routes read by owner only and user #1 has one owner on both sites. Nobody else reaches them and no formula is returned.
Whether a job is read and cancelled only on the site that queued it is the user's choice (`BacktestStore` job, jobs,
part, has and cancel with the site; queueing stays per owner).

### 3a. Usulan yang belum disetujui

| Usulan | Asal | Catatan |
|---|---|---|
| Pengecekan ulang otomatis oleh backend untuk metrik baku (pengganti `get_evidence`, yang dihapus 2026-10-06, `EXEC.md` EXEC-E) | Keputusan 2026-10-06 | Menutup sebagian S23 tanpa beban ke AI |
| Cek angka di dalam kutipan web (angka yang ditulis AI wajib ada di kutipan) | Analisis route web orc (2026-10-06) | Celah: kutipan asli, angka atau periode salah |
| Paket 1 sisanya: eksekusi alat paralel umum, kunci relasi otomatis, perubahan mode 4 lain. (Tanggal terbuka `query_metric` dan jatah perbaikan per penyebab disetujui 2026-10-06 → `EXEC.md` EXEC-R R5) | `PLAN_2026-10-05.md` (di luar cakupan item 10/12) | — |
| Tingkat berpikir model (`AI_REASONING_EFFORT=high` di dev) | Analisis waktu (2026-10-06) | Setelan model, perlu izin user; sesudah P1–P3 |
| S23 bertahap: hitungan umum ke helper teruji, cek rekonsiliasi, hitung ulang independen | `UNDERADDRESSED_PLAN_CAT23.md` §8 | Paling mahal |
| A1, A3, A4, D (perkiraan per bagian, pesan tolak lengkap, EXPLAIN broker, tabel jawaban lebih pendek) | `EXTRACTION_AND_AUDIT_PLAN.md` "Proposed, not approved yet" | — |
| Mode EXPLORATION yang dirancang ulang | `MULTI_ANGLE_FIX_PLAN.md` "To be designed" | Sebagian tertutup mode 4 |
| Golden set dan antrean tinjauan manusia untuk klasifikasi kepentingan peristiwa | `WEB_GOVERNOR_PLAN.md` P4 | — |
| Roadmap antarmuka pengguna (tugas asinkron, progres, notifikasi) | `ROADMAP_FRONTEND_2026-10-04.md` | Usulan |
| Banyak pengguna bersamaan | §2 di atas | Biaya server |
| Multi-tugas dalam satu pesan: penyortir memecah pesan menjadi daftar tugas (jalur, nilai, perlu persetujuan atau tidak); tugas murah dijawab bersama, tugas riset digabung jadi satu rencana; hasil sebagian per tugas bila satu gagal | Diskusi "free will" 2026-10-06 (butir 1+4) | Tidak dipilih user 2026-10-06; varian + koreksi uji berganda masuk EXEC-3/EXEC-A (`EXEC.md`) |
| Cek cakupan oleh kode: setiap tugas dan varian yang diminta dijawab atau dinyatakan tidak bisa | Diskusi 2026-10-06 (butir 3) | Tidak dipilih 2026-10-06 |
| Batas ukuran multi-tugas + tanya balik "mana yang didahulukan"; memo mencatat tugas selesai/belum | Diskusi 2026-10-06 (butir 7+8) | Tidak dipilih 2026-10-06 |
| P-d: giliran UNRELATED (balasan untuk rencana yang menunggu yang ternyata pertanyaan baru) boleh langsung menjawab pertanyaan itu sambil rencana tetap menunggu, bukan hanya bertanya setuju/ubah/batal | Pemeriksaan aturan read-only 2026-10-07; `EXEC.md` EXEC-D (tidak masuk cakupan, pilihan "Rekomendasi + P-g") | Di mode 4 rencana v2 sudah ditangani router giliran (CLARIFY/INSIGHT/NEW_TOPIC); yang tersisa jalur mode 1/3 dan rencana v1 |
| Batas "maksimal dua pertanyaan berturut-turut" untuk CLARIFICATION model di giliran biasa dan di giliran UNRELATED. EXEC-D membatasi pertanyaan router dan pertanyaan giliran CANCEL; CLARIFICATION model di giliran lain belum dibatasi (sudah begitu sejak dulu, tidak ada penanda di riwayat) | `EXEC.md` EXEC-D (2026-10-07) | Perlu penanda tetap di setiap pertanyaan model |
| Router giliran mode 4 juga membaca balasan untuk rencana v1 (rencana hipotesis): perlu ringkasan rencana v1 di konteks router | `EXEC.md` EXEC-D P-b (2026-10-07) | Sekarang rencana v1 dibaca penyortir balasan rencana (bisa bertanya balik lewat UNRELATED dan giliran CANCEL) |
| Pilihan cepat yang membawa labelnya sendiri (misalnya `chosen_option` + `chosen_label`), supaya pilihan berjalur sama tetap bisa diklik dengan maknanya | `EXEC.md` EXEC-M109 (2026-10-07, tidak termasuk) | Mengubah API antara aplikasi depan dan backend |
| "Setuju, jalankan" saat rencana sudah dijalankan: jawab "rencana sudah dijalankan, ini hasilnya" alih-alih bertanya balik | `EXEC.md` EXEC-M109 (2026-10-07, tidak termasuk) | Router perlu tahu rencana yang sudah selesai |
| M127a: mode 4 menampilkan bagian riset dan usulan hanya bila ada isinya; deskripsi EXPLORE router tidak lagi mencakup pertanyaan yang tidak dijawab data pasar (outlook makro, berita), yang pergi ke FACT | `ERRORS_AND_SOLUTIONS.md` M127 (2026-10-08) | User 2026-10-08: "M137a nanti saja" (M127a) |

### 3b. Keputusan user yang masih terbuka

| Keputusan | Asal | Menghambat |
|---|---|---|
| Keputusan 6: sumber dan nama kolom ciri kelompok (contoh BUMN) | `ROUND_PLAN_2026-10-03.md` §8 | `PLAN.md` butir 8 (E2) |
| Empat keputusan rinci G2-B (urutan, min 4 angle, data < 4 angle, min families) | `FACTOR_EVENT_RESEARCH_PLAN.md` §12 | `PLAN.md` butir 10 |
| H3 kamus istilah: daftar istilah dari user | `HIGH_ALERT_PLAN.md`, `UNDERADDRESSED_PLAN_CAT23.md` kelompok 1 (M66, M13) | — |
| Toleransi pemanasan indikator (usul 0,1%) | `UNDERADDRESSED_PLAN_CAT23.md` kelompok 6 (G11, D12, G08, D14, P05) | — |
| Label "ambang diubah setelah melihat hasil" | `HIGH_ALERT_IMPLEMENTATION_PLAN.md` Langkah 5 | — |
| D02 `Undefined` vs Part A A1.4 (NULL + alasan): ubah Part A atau catat pengecualian | `UNDERADDRESSED_PLAN_CAT23.md` §7 | — |
| Otomatisasi refresh broker (D06; token Stockbit manual) | `UNDERADDRESSED_PLAN_CAT23.md` §7 | — |
| Daftar entitas dari web dipakai menyaring perhitungan (sekarang hanya label) | `HANDOFF_2026-10-05.md` (M71) | — |
| Proyek data pemegang saham | `HANDOFF_2026-10-05.md` | Jawaban "saham grup Bakrie" dari database |
| Saran aturan keluar (exit) di buku metode backtest | `HANDOFF_2026-10-05.md` | — |
| `pg_trgm` untuk salah ketik (ditunda: "No need for now") | `HANDOFF_2026-10-05.md` | `PLAN.md` butir 11 sebagian |
| Tabel makro di database (Part A) | `PLAN_2026-10-05.md` item 12 keputusan 9 | — |
| P30 trade setup (ditunda user) | `PLAN_ROUTER_MODELS_2026-10-04.md` | — |
| O1 rute penyedia berdasarkan kecepatan (keputusan "as is dulu") | `PLAN_BE_OPTIMIZATION_2026-10-04.md` | — |
| Biaya server dan arsitektur banyak mesin sandbox | §2 di atas | — |
| Bagian user: secret `RAILWAY_TOKEN` di GitHub (R33), rotasi kunci (R21), kredit OpenRouter | `ERRORS_AND_SOLUTIONS.md` | Uji live |
| EXEC-T butir 3: kalimat system prompt yang menyebut alat dipindah ke deskripsi alat atau catatan per langkah, sehingga prompt tidak menyebut alat di luar meja. Kode kunci dan "tidak bisa ditemukan" sudah jalan (P41). Biaya: prompt per meja memecah cache antar langkah mode 4; manfaat terukur 0 (tidak ada panggilan alat di luar meja di 06b, 06e, 06f). Usul: ukur token dan cache dulu bila mau dikerjakan | `EXEC.md` EXEC-T (gelombang 3, 2026-10-06) | — |
| M121 (g) batas langkah dan waktu: jeda dengan pertanyaan "lanjutkan?" saat langkah/panggilan/waktu/konteks habis, AI diberi tahu sisa anggaran, dan nilai bawaan kode (8 / 12 / 600 detik) disamakan dengan dev (60 / 60 / 1.800) | `EXEC.md` EXEC-V M121; user 2026-10-08: "—> ini pending" | Lingkungan baru memakai bawaan kode; audit: 43% jawaban memakai ≥10 langkah |
| P42: ambang sukses 0 yang tersirat dari "naik"/"turun" diterima gerbang PLAN_SUCCESS_RULE (sekarang ditolak sekali, diperbaiki edit dalam 6 dtk) | `ERRORS_AND_SOLUTIONS.md` P42 | — |

## Jalur khusus pertanyaan kualitatif murni ke `/v1/ask` (usulan 2026-10-09, ditunda)

Pertanyaan yang tidak butuh data pasar (makro murni, berita) langsung ke riset berita `/v1/ask` tanpa langkah analisis
data, lebih cepat dan murah. Butuh perubahan kriteria router, `AI_ROUTER.md` dan benchmark router. User 2026-10-09:
"bisa untuk explore jalur khusus v1/ask di exclude dulu. jalurnya lain keep as is".

## Kelengkapan Excel: hari tanpa transaksi yang tersaring (usulan 2026-10-09, menunggu keputusan)

Bukti: uji live EXEC-Y Fase 3 (`edge_58b3a299…`): data diambil dengan saringan `Investor Type = Foreign`, jadi hari
papan Nego tanpa broker asing (2026-05-26) tidak pernah masuk; model tidak bisa menulis nol, dan baris kelengkapan dengan
saringan yang sama menulis "210 dari 210". Kelas: setiap data yang disaring pada atribut di luar kunci tabel lalu
disusun per kalender (broker, tipe investor, kategori makro nanti).
- P1 (backend, jaminan): baris kelengkapan juga menghitung hari aktif kelompok dengan saringan dilonggarkan (hanya
  saringan pada kolom entitas dan kolom kelompok dipertahankan, diturunkan dari katalog); satu kueri Governor tambahan.
- P2 (panduan model): bila ada tabel dengan butir yang sama dengan hasil yang diminta dan sudah memuat ukurannya
  (contoh Feature_03), pakai tabel itu.
- Bahasa teks backend untuk pembaca selalu Indonesia, sedangkan model menulis dalam bahasa pertanyaan (limitations
  bercampur di uji yang sama). Kelas: semua teks backend untuk pembaca.
User 2026-10-09: "lanjut fase 4 dan 5 dulu" (belum diputuskan).

Desain Feature04 setelah update harga dipindahkan ke `PLAN.md` butir 13 pada 2026-10-11 setelah user menyetujui
secara umum dan mengonfirmasi urutan Telegram price lalu hasil kalkulasi Feature04. Implementasi belum dimulai.

## Perplexity Search API sebagai backend pencarian `market-web-governor` (usulan 2026-10-12, belum dikerjakan)

User 2026-10-12: "masukan perplexity API ke future plan". Riset dari dokumen resmi Perplexity dan OpenRouter
(dibaca 2026-10-12); belum ada key, kode, atau uji live.

- **Sekarang:** semua pencarian web governor (`/v1/orc/web`, `/v1/fact`, Exa di `/v1/ask`, web need) memakai
  `openrouter:web_search` engine Exa lewat satu panggilan model yang hanya menjalankan query. `config.py` mengunci
  `WEB_PROVIDER=openrouter`, dan `orc_web.py`, `fact.py`, `ask.py` menulis `"engine": "exa"` langsung di kode.
- **Opsi A, engine `perplexity` di OpenRouter** (sudah ada di `ENGINES`): USD 0,005 per request (Exa 0,007), tetapi
  filter tanggal tetap tidak diteruskan OpenRouter dan panggilan model pembungkus tetap ada. Tidak menyelesaikan W07/W16.
- **Opsi B, `POST https://api.perplexity.ai/search` langsung (usulan utama):** tanpa model; USD 5 per 1.000 request
  (`search_type: fast` USD 1 per 1.000); `search_after_date_filter` / `search_before_date_filter`,
  `last_updated_*_filter`, `search_recency_filter`, `country`, `search_language_filter`, `search_domain_filter`
  (maksimal 20, allowlist atau denylist tidak bisa dicampur); tiap hasil membawa `title`, `url`, `snippet`, `date`,
  `last_updated`; panjang teks lewat `max_tokens_per_page`. Batas 50 query per detik, tidak tergantung tier.
  Menjawab W07 (tanggal terbit) dan W16 (jendela pra-event) bila filter terbukti bekerja pada hasil.
- **Opsi C, model Sonar / Agent API:** tidak diusulkan; model yang memilih query dan menulis jawaban bertentangan
  dengan prinsip governor (query dan bukti dipegang kode, kutipan verbatim).
- **Yang perlu disiapkan:** akun API Perplexity, kredit dan alert billing (pelajaran W11); secret
  `PERPLEXITY_API_KEY` hanya di `market-web-governor`; keputusan route pertama (usul `/v1/orc/web`, lalu `/v1/fact`,
  lalu pengganti Google News RSS di `/v1/ask`) dan Standard atau Fast; konfirmasi retensi data Search API ke Perplexity
  (dokumen menyatakan zero data retention untuk Sonar API).
- **Kode (usulan):** antarmuka `SearchBackend` yang mengembalikan `{url, title, text, date, last_updated}`, dengan
  `OpenRouterExaSearch` (yang ada) dan `PerplexitySearch`; `WEB_SEARCH_BACKEND` (default `openrouter_exa`); hapus
  `"engine": "exa"` yang terkunci di kode; biaya dihitung di kode karena respons tidak membawa biaya; tanggal
  MM/DD/YYYY; deadline, retry dan pemetaan 401/402/429 seperti adapter sekarang; blocklist tetap di kode.
- **Uji:** fixture unit test; A/B Exa vs Perplexity pada 20 kasus `tests/fixtures/orc_web_cases.json`
  (web-governor-test-runner fase `orc_web`): recall, kutipan yang lolos cek verbatim, cakupan tanggal, latensi, biaya;
  uji efek filter tanggal dari hasil, bukan dari request yang diterima (pelajaran W16), misalnya kasus pra-event ULTJ;
  cek apakah filter domain `.go.id` bekerja.
- **Rollout:** dev saja, flag default mati; rollback dengan mengganti `WEB_SEARCH_BACKEND`.

## Mode insight: dimatikan? (penilaian 2026-10-16; diputuskan 2026-10-16: INSIGHT tetap dengan hipotesis dari AI, lihat EXEC-IMPL-1017 Fase 1)

Pertanyaan user 2026-10-16: "boleh tau mode insight apakah berguna? bagaimana kalo di disable? jadi hanya mode hitung
biasa dan mode jawab. coba assess". Data dari 110 giliran tersimpan di dev:

| Jalur | Jumlah | Median waktu | Median biaya | Hasil uji eksploratif |
|---|---|---|---|---|
| CLARIFY | 20 | 67 dtk | USD 0,010 | – |
| ANALYSIS | 17 | 106 dtk | USD 0,023 | – |
| INSIGHT (giliran lanjutan) | 7 | 247 dtk | USD 0,021 | 0 dari 7 |
| EXPLORE (pesan pertama) | 3 | 242 dtk | USD 0,08 | 0 dari 3 |

- 3 dari 7 giliran INSIGHT adalah permintaan cari atau hitung (run `edge_2f7523a7…`, return bulanan GOTO, broker
  penjual). Ketiga EXPLORE adalah pertanyaan sentimen atau komentar analis (web).
- User 2026-10-14: "saya hanya butuh nama brokernya saja, bukan uji research".
- Penyebab: kelas router dibedakan oleh kemampuan di belakangnya (uji multi-sudut), bukan oleh maksud user, sehingga
  batasnya dengan ANALYSIS, CLARIFY dan FACT kabur.
- Usulan (router dan catatan orc, permanen, bisa dikembalikan lewat saklar):
  - INSIGHT dan EXPLORE dihapus dari pilihan router;
  - "kenapa" atas hasil lama masuk ANALYSIS di data percakapan, dengan aturan "mulai dari tabel lama, keterkaitan bukan
    sebab";
  - penjelasan tanpa hitungan baru masuk CLARIFY;
  - sentimen atau berita masuk FACT, atau router bertanya balik;
  - uji riset hanya bila diminta jelas.
- Biaya dan pemeriksaan: benchmark router sebelum dan sesudah (±USD 0,35), `AI_ROUTER.md`, snapshot prompt; 10
  pertanyaan nyata di atas diulang dan diukur.
- Langkah sementara: `AI_FASTLANE_EXPLORE_TESTS=false` hanya menghapus uji multi-sudut; salah rute tetap terjadi.
- Fakta kode jalur cepat (diperiksa 2026-10-16, atas pertanyaan user):
  - Jalur cepat punya dua mode (`app/lanes.py` ANSWER/INSIGHT). ANSWER (Mode Jawab): rute ANALYSIS dan RESEARCH pesan
    pertama, dan giliran lanjutan selain INSIGHT. Mode ini menghitung; bila user menanyakan apakah sesuatu berlaku,
    AI menguji satu pertanyaan itu dengan kodenya sendiri, tanpa hipotesis lain dan tanpa pemeriksaan sistem.
  - INSIGHT: rute EXPLORE pesan pertama dan kelas INSIGHT giliran lanjutan. AI membuat sudut (hipotesis) sendiri,
    paling banyak 5, masing-masing satu metode pustaka riset lewat `saniti.explore_test`. Sistem mencatat setiap uji,
    mengoreksinya bersama (Benjamini–Hochberg) dan menulis baris bukti.
  - Gerbang riset (Research Plan, persetujuan user, Research Governor) tidak pernah berjalan di jalur cepat: meja
    FASTLANE melarang `start_research_run`, `run_research_code`, `complete_research_run`. Gerbang itu hanya ada di jalur
    standar atau saat membalas rencana yang menunggu.
- Keputusan terbuka:
  1. "Mode jawab" = CLARIFY?
  2. Uji riset yang diminta jelas tetap ada?
  3. Ide insight di bawah jawaban ikut dihapus?

## Data tambahan ke sesi analisis yang sedang terbuka (usulan 2026-10-15)

Dipindah ke `PLAN.md` butir 14 (user 2026-10-15: "Ok untuk solusi ... Boleh dirumuskan designnya?").

## Audit system prompt dan router 2026-10-16 (diminta user 2026-10-16, belum dieksekusi)

Permintaan user: "sekarang saya mau kamu lakukan audit terhadap system prompt dan router. review apa yang sudah ada dan
apa yang belum ada. setelah itu cek dengan best practice yang saat ini ada." Bahan: prompt dev yang dirakit dengan saklar
dev sesungguhnya (orc `771be370`), teks kedua router, benchmark 2026-10-16, dan log penalaran tiga pertanyaan live
EXEC-1018. Pembanding: Anthropic "Effective context engineering for AI agents" dan "Writing effective tools for agents",
OpenAI GPT-4.1 Prompting Guide (dipakai juga di `PROMPT_AUDIT_2026-10-05.md`).

**Ukuran yang dibaca model per panggilan (jalur cepat, dev):**
- System prompt 41.503 karakter (±13,8 rb token), 23 bagian; 84 kata mutlak (never/always/must/only).
- Catatan giliran (turn brief) ±8,7 rb karakter, 6 bagian, setiap giliran.
- 22 alat ditawarkan di setiap panggilan; skema jawaban akhir ±19 rb karakter.
- Q1: 229 rb token input untuk 5 panggilan (±46 rb per panggilan).

### Yang sudah ada (sesuai praktik baik)

- Bagian Markdown berjudul; kalimat yang menyebut alat hanya ditulis bila alat itu ditawarkan (P31).
- Satu prefiks statis per deployment, sehingga cache prompt terpakai.
- Catatan giliran sudah disatukan menjadi satu brief (O3).
- Router: keluaran terstruktur dengan enum, kartu kemampuan diturunkan dari kode (O2), tanya balik dengan batas, fallback
  tetap, tanggal hari ini, set benchmark 84 + 128 kasus yang dijalankan sebelum deploy.
- Jaminan di kode, bukan di prompt: alat dikunci per langkah, angka bersumber, uji tercatat (M171), lampiran dicek persis.

### Yang belum ada

| No | Temuan | Bukti | Praktik baik |
|---|---|---|---|
| A1 | 37,7% system prompt (±15,6 rb karakter: RESEARCH PLANS, MULTI-ANGLE PLAN, HYPOTHESIS PLAN, RESEARCH PLAN FORMS, MULTI-ANGLE/HYPOTHESIS FINDINGS) berisi aturan rencana riset jalur standar, padahal jalur cepat (default) melarang alat riset | ukuran bagian prompt dev | konteks minimal dan relevan per tugas; satu prefiks statis per jalur tetap bisa di-cache |
| A2 | Instruksi tersebar di tiga lapis (system prompt, brief, deskripsi alat) dan bisa bertentangan | Q2: "the fast-lane notes say to send a data need. However, the DATA SOURCES rule says query_metric" | satu sumber per aturan; instruksi yang bertentangan dihapus |
| A3 | Riwayat prompt tidak mencatat yang benar-benar dibaca dev: profil snapshot 39.099 karakter vs dev 41.503 (tanpa run memory, merged steps, table directives, daftar alat asli); catatan giliran (v2, lampiran, jalur cepat) tidak pernah di-snapshot, jadi perubahan prompt EXEC-IMPL-1017 tidak punya versi | `scripts/snapshot_system_prompt.py` DEV | versi untuk setiap instruksi yang dibaca model |
| A4 | Kuantitas di kata-kata user tidak dikunci di kode (M173) | Q1 | jaminan di kode, bukan aturan prompt |
| A5 | Bacaan papan pasar tidak punya default: Q2 menggabung semua papan, Q3 hanya Regular | jawaban Q2/Q3 | default tafsir tertulis (seperti O5) |
| A6 | Batas alat hanya ada di skema JSON: `query_metric` maks 20 entitas ditolak sekali (Q3); arti agregasi bila dimensi dihilangkan tidak jelas ("presumably sums across boards", Q2 dan Q3) | log | deskripsi alat menyebut batas, default dan apa yang terjadi |
| A7 | Hasil yang ditulis ulang dalam satu request tetap bisa dikutip (M174) | Q3 | — (kontrak backend) |
| A8 | Katalog tanpa identitas pasar (M175) | Q3 | — (metadata) |
| R1 | Gerbang benchmark router satu kali jalan, padahal hasil berbeda pada kode yang sama (126/128 FAIL lalu 127/128 PASS) | benchmark 2026-10-16 | ulang k kali, putuskan dengan mayoritas, catat kasus tidak stabil |
| R2 | Tidak ada umpan balik dari produksi: kasus benchmark ditulis tangan; salah rute live tidak dikumpulkan | — | pantau salah rute, masukkan ke set evaluasi |
| R3 | Router giliran condong ke kelas giliran sebelumnya (CLARIFY berulang, EXEC-IMPL-1017 Fase 3) | live 2026-10-16 | rute dari pesan sekarang; riwayat hanya konteks |
| R4 | Kartu kemampuan router teks tetap; bila saklar v2 dimatikan, kartu tetap menyebut v2 | kode | turunkan dari saklar saat start |

### Usulan (menunggu keputusan user)

- **U1 (M173), kuantitas user dikunci.** Penyebab terverifikasi: model menghitung "3 bulan" sebagai 21 hari bursa;
  kode tidak membaca atau memeriksa. Kelas: setiap kuantitas bersatuan di pesan user pada giliran analisis, di semua
  tabel. Perbaikan (orc, backend): baca rentang relatif dari pesan (angka × kata satuan; hari bursa per satuan dari
  `FASTLANE_DEFAULTS`), tulis sebagai fakta di brief, dan cek tanggal awal dan akhir tabel rilis; beda ditolak sekali.
  Menutup juga "minggu", "tahun", "hari". Tidak menutup "top N" dan ambang (tahap kedua). Risiko: kalimat dengan dua
  rentang ("3 bulan terakhir dibanding 1 tahun") harus menghasilkan dua fakta, bukan satu. Uji: kasus 1 minggu, 6 bulan,
  2 tahun, dua rentang, rentang bernama (Agustus 2026, tidak kena). Permanen.
- **U2 (M174), keluaran yang digantikan berhenti jadi sumber.** Nama yang dirilis ulang dalam satu request menggantikan
  yang lama; rujukan ke yang lama ditolak sekali dengan alamat baru. Berlaku untuk penolakan penutupan, perbaikan kode,
  rilis ulang satuan. Tidak berlaku antar giliran (hasil giliran lalu tetap sah). Uji: rilis ulang lalu kutip yang
  lama. Permanen.
- **U3 (M175), identitas di katalog.** Cek baca-saja di database bahwa total beli = total jual di setiap baris; bila
  benar, Column_Catalog Feature_02, Feature_03, IDX_Broker_Summary menyebut identitas dan cara menghitung nilai
  transaksi; profil data melaporkan kolom yang sama persis. Lapisan: metadata. Permanen.
- **U4 (A1–A3), prompt per jalur.** Dua prefiks statis: jalur cepat tanpa bagian rencana riset, jalur standar seperti
  sekarang; aturan yang dobel di brief dan system prompt disatukan; snapshot memakai profil dev asli dan ikut mencatat
  brief per jenis giliran. Risiko: cache dua prefiks; perubahan perilaku jalur cepat, jadi butuh A/B kecil. Permanen.
- **U5 (A5), default bacaan papan.** Entri `flow_board_scope` di `FASTLANE_DEFAULTS` (unit "reading"), nilai dipilih
  user (semua papan atau Regular). Berlaku untuk net asing, net broker, aliran investor. Permanen.
- **U6 (A6), batas alat di deskripsi.** Deskripsi `query_metric` menyebut batas entitas dari `MAX_ENTITIES` dan bahwa
  dimensi yang dihilangkan dijumlahkan; diturunkan dari kode. Permanen.
- **U7 (R1–R4), router.** Benchmark diulang 3 kali dan diputuskan mayoritas; log keputusan router plus sinyal salah
  rute (giliran berikut minta hitung setelah CLARIFY, tanya ulang) dikumpulkan mingguan sebagai kasus baru; kartu
  kemampuan dari saklar. Permanen.

### Tambahan 2026-10-16 (pertanyaan user atas temuan uji)

- **Kenapa AI tidak tahu batas 20 entitas (terverifikasi di kode):** `tools/registry._provider_schema` hanya mengirim
  kata kunci `type, properties, required, additionalProperties, items, anyOf, enum, description` ke penyedia model.
  `maxItems`, `minItems`, `maxLength`, `minLength`, `minimum`, `maximum` dan `pattern` dibuang; Pydantic tetap
  menegakkannya. Di model alat ada 159 ruas berbatas, 143 di antaranya tanpa angka di deskripsinya, jadi model baru
  tahu batas setelah ditolak.
  - **U6 (diganti):** saat membuang batas, `_provider_schema` menulis batas itu ke deskripsi ruas secara otomatis
    ("at most 20 items", "1–260", pola tanggal). Berlaku untuk semua alat, termasuk yang ditambah nanti. Lapisan:
    registry alat. Tidak menutup batas yang hanya diperiksa di backend (Governor, sandbox): batas itu ditulis di
    deskripsi alatnya dari konstanta kode. Risiko: deskripsi alat sedikit lebih panjang (cache sekali). Uji: setiap ruas
    berbatas memuat batasnya di skema yang dikirim; `AI_TOOLS.md` dibuat ulang.
- **U8, arti `query_metric`:** deskripsi alat dan catatan METRICS tidak menyebut bahwa dimensi yang dihilangkan
  dijumlahkan (Governor memutuskan apakah boleh); Q2 dan Q3 menulis "presumably". Perbaikan: catatan METRICS menulis
  per metrik dimensi mana yang dijumlahkan bila dihilangkan, diturunkan dari katalog metrik dan aturan Governor.
- **U2 (penyebab terverifikasi):** saat penutupan lolos, `dataneed_service` merilis semua keluaran dari setiap run yang
  berhasil di sesi, termasuk keluaran sebelum penutupan yang ditolak; nama yang sama jadi dirilis dua kali. Perbaikan di
  sandbox: untuk nama yang sama dalam satu request hanya yang terbaru dirilis, yang lama ditandai digantikan; orc
  menolak sekali rujukan ke yang lama dengan alamat baru.
- **U9, kata kategori user vs nilai tersimpan:** "perbankan" tidak cocok dengan Sector ("Financials"); nilai benar ada
  di Industry ("Banks"); butuh 3 panggilan. Perbaikan: `get_dimension_values`/`search_values` yang tidak menemukan
  kecocokan di kolom yang diminta menyebut kolom kategori lain di tabel yang sama yang cocok (diturunkan dari kamus
  nilai). Terjemahan "perbankan" ke "bank" tetap penilaian model.
- **R2, benchmark ditulis tangan:** maksudnya kasus uji router di `tests/fixtures/turn_router_cases.json` (84 kasus)
  dan `first_message_router_cases.json` (128 kasus), ditulis pengembang; bukan di system prompt. Prompt router sendiri
  memuat ±30 contoh kalimat pendek. Usulan U7 tetap: kumpulkan pesan live yang salah rute sebagai kasus baru.

- **U1b (pengganti U1, 2026-10-16):** U1 membaca kalimat user dengan aturan tetap, sehingga rapuh terhadap salah ketik
  dan bentuk lain ("tiga bulan", "3bln", "kuartal terakhir"); user mempertanyakannya. Alternatif yang tidak membaca
  kalimat: AI menyatakan rentang yang ia pakai dalam ruas terstruktur (angka, satuan, kutipan kata user), membaca
  bahasa tetap tugas AI; kode menghitung jumlah hari bursa dari `FASTLANE_DEFAULTS` dan mencocokkan dengan tanggal
  tabel hasil. Menangkap salah hitung, tidak menangkap salah baca AI atas kata user (kutipannya tampil di jawaban).
  Belum diputuskan.
- **U5, tempat penegakan pilihan papan (2026-10-16):** tiga lapisan, dari yang paling kuat:
  (1) katalog metrik: `default_scope` metrik aliran (`net_foreign_value`, `broker_net_value`) diisi papan baku, jadi
  `query_metric` memakainya kecuali AI meminta papan lain secara eksplisit (database yang menerapkan);
  (2) jalur data mentah: entri bacaan `flow_board_scope` di `FASTLANE_DEFAULTS`, dibaca AI sebagai asumsi tertulis;
  (3) teks katalog yang sudah ada ("jangan gabung tanpa sengaja") tetap. Usulan: (1) + (2). Nilai baku menunggu user.

## Export dan pilihan yang ditawarkan (usulan 2026-10-16, M176, menunggu keputusan)

Dari percakapan `conv_bef8e72a…`: tiga permintaan "minta … dalam bentuk excel" untuk data yang belum dirilis masuk kelas
CLARIFY (baca saja), AI menulis tawaran "jalankan di langkah berikutnya", dan "Gas" / "Yg saya remark" / "Cek remark"
tidak pernah menjalankannya.
- (a) Router melihat tabel hasil percakapan (nama, satu baris = apa, kolom), diturunkan dari data record.
- (b) Jalan keluar: langkah baca saja yang menemukan permintaan butuh hitungan memindahkan giliran sekali ke kelas yang
  menghitung, dalam giliran yang sama, tercatat di log.
- (c) Tawaran langkah berikut di jawaban menjadi pilihan terstruktur, sehingga "gas", "ok", "jalan" menjalankannya.
- (d) Ekspor data mentah yang sudah diambil: `export_result` menerima kebutuhan data yang sudah terkirim (baris dari database, lineage dan saringan diketahui), tanpa hitungan, sehingga boleh di giliran baca saja; di #5 AI mencobanya dengan alamat kebutuhan data dan ditolak. Menutup "minta data harian" tanpa perpindahan kelas.
- Catatan METRICS seharusnya dikirim hanya di giliran yang menawarkan `query_metric` (meja ANALYSIS, FASTLANE): `_offer_metrics` membaca alat giliran, bukan daftar alat terdaftar.
- Juga: catatan METRICS dikirim di setiap run (`_offer_metrics`) termasuk giliran yang tidak menawarkan `query_metric`
  (CLARIFY); masuk tinjauan E3.

## Memaksimalkan `query_metric` dalam batas SQL Governor (saran 2026-10-16, menunggu keputusan)

Permintaan user 2026-10-16: "saya mau maximize this feature, tapi dengan constrain yang ada dari sql governor juga.
please advise metric baiknya seperti apa. berapa batas SQL governor?"

**Batas Governor untuk `/v1/summary` (jalur `query_metric`), dibaca dari kode dan konfigurasi dev:**
- hasil paling banyak 200 baris (`summary.MAX_ROWS`); periode paling panjang 260 hari bursa atau 3.660 hari kalender;
- nilai dalam satu daftar (IN) paling banyak 500 (`extract_max_in_values`);
- perkiraan baris yang dipindai paling banyak 2.000.000; biaya rencana paling banyak 600.000;
- batas waktu query 20 detik; fungsi SUM, MIN, MAX, FIRST, LAST, COUNT; dimensi hanya boleh dilepas bila katalog kolom
  mengizinkan penjumlahannya (`cross_entity_aggregation`).

**Saran:**
1. Satu baris per saham sebagai bentuk baku: papan baku (U5) membuat net asing 1 baris per saham, bukan 3; dengan 200
   baris, 100 saham (keputusan user) selalu muat.
2. Peringkat di database: tambahkan urut dan N teratas (`ORDER BY` ukuran, `LIMIT` N ≤ 200) ke summary, sehingga
   "5 saham net beli asing terbesar 2024" dari seluruh pasar selesai dalam satu panggilan tanpa mengirim semua saham.
   Pemindaian `Feature_03` seluruh pasar setahun ±900 saham × 260 hari × 3 papan ≈ 0,7 juta baris, di bawah 2 juta
   (diukur dengan EXPLAIN sebelum dibangun).
3. Kelompok saham dari tabel referensi: saringan "Industry = Banks" (atau indeks) lewat `restrictions` yang sudah ada
   di spesifikasi summary, jadi AI tidak mengetik daftar saham.
4. Batas saham diturunkan, bukan diketik: min(100, 200 ÷ baris per saham menurut dimensi yang diminta), ditulis di
   catatan METRICS.
5. `broker_net_value` paling berat (±200 baris sumber per saham per hari): banyak saham hanya untuk periode pendek atau
   satu broker; batas pastinya dari EXPLAIN.
6. Metrik baru cukup satu baris di `AI_metric_catalog` bila tabel dan kolomnya sudah ada; kandidat ditinjau user
   (nilai transaksi tetap ditunda, keputusan D-b).

## Rujukan jauh ke belakang dan lampiran (pertanyaan user 2026-10-16, usulan)

- Yang ada sekarang: data record (tabel, hasil, temuan, fakta) mencakup seluruh percakapan; langkah analisis menerima
  riwayat sampai 50 item (25 giliran) dan `read_conversation_memory` untuk run yang lebih lama; router menerima tiga
  pertanyaan user terakhir, nama tabel dan hasil, temuan, fakta, saran yang menunggu.
- Celah: rujukan router hanya PENDING_SUGGESTION, NEWEST_RESULT, UNCLEAR, NONE; rujukan ke hasil lama menjadi UNCLEAR
  lalu ditanya balik. Usulan: router boleh menyebut satu hasil dari daftar nama hasil yang sudah ia terima (rujukan
  EARLIER_RESULT + nama), dan langkah analisis membukanya dengan alat yang ada (load_output, memori run).
- Lampiran sudah sampai ke router (baris lampiran di pesan) dan ke langkah analisis (catatan lampiran, angka yang
  dilampirkan) dan tersimpan di riwayat; celah M178 (lampiran hilang setelah run gagal).

## Rumus Excel hidup untuk angka yang dihitung ulang (penilaian 2026-10-16, menunggu keputusan)

User 2026-10-16: "apakah heavey? if so how heavy? coba bandingkan best practice apakah ini memang diperlukan."

- **Kenapa berat:** AI menghitung dengan Python bebas (pandas); kode semacam itu tidak bisa diterjemahkan otomatis ke
  rumus Excel secara umum.
- **Opsi A (ringan, ±0,5 hari):** file memuat semua input mentah (termasuk input di luar periode, lihat
  M-harga-dasar di bawah), lembar "langkah" berisi input, rumus dalam teks, dan hasil. Tanpa risiko beda angka.
- **Opsi B (sedang, ±2–3 hari):** AI menyatakan rumus reproduksi dalam bahasa ekspresi terbatas (+ − × ÷, pangkat,
  ROUND, SUM/AVERAGE rentang) atas sel input bernama. Backend menghitung ekspresi yang sama dengan Python untuk cek
  sama persis, lalu menulis rumus Excel beserta nilai tersimpannya. Risiko: pembulatan Excel (setengah ke atas) beda
  dengan Python, simpangan baku sampel vs populasi, nilai tersimpan (openpyxl tidak menghitung rumus).
- **Opsi C (berat):** menerjemahkan semua kode: tidak layak.
- **Praktik baik:** standar pemodelan keuangan (FAST, ICAEW Financial Modelling Code) meminta rumus hidup untuk model
  yang dibangun di Excel. Ekspor data dari platform analitik dan penyedia data umumnya nilai saja ditambah dokumentasi.
  Untuk tujuan user ("bisa hitung sendiri, hasilnya sama persis"), yang wajib adalah input lengkap dan langkah yang
  jelas; rumus hidup menambah kenyamanan, bukan kebenaran.
- **Rekomendasi:** belum diperlukan. Kerjakan opsi A dan kelengkapan input lebih dulu; opsi B nanti bila user ingin
  rumus yang bisa diklik.

**Harga dasar di luar file (dijelaskan ke user 2026-10-16):** return 41,3% BMRI 2022 = (penutupan 30 Des 2022 ÷
penutupan 30 Des 2021) − 1. File Excel yang diekspor hanya memuat 246 baris tahun 2022 (3 Jan–30 Des 2022), jadi
harga dasar 30 Des 2021 (Rp 3.512,5) tidak ada di file; orang yang menghitung dari file saja akan memakai 3 Jan 2022 dan
mendapat angka lain. Kelas: setiap angka yang inputnya keluar dari jendela yang diekspor (return dengan harga dasar,
jendela bergulir yang butuh pemanasan, YoY, jendela estimasi event study). Usulan: ekspor di giliran reproduksi memuat
semua baris input tabel kerja (atau backend menolak ekspor yang tanggalnya tidak mencakup input reproduksi).

## Claude "di posisi AI" dan jejak run lengkap (usulan 2026-10-17, menunggu keputusan)

Permintaan user 2026-10-17: "boleh pikirkan cara agar kita bisa buat kamu yg di AI shoes instead of a/b testing terus?
so ketika saya tanya, coba kamu run pakai model kita end to end supaya lebih cepat trouble shoot".

- **Akar masalah (terverifikasi pada run `edge_7a07`, `edge_98750`):** log tidak menyimpan apa yang dilihat dan ditulis
  model per panggilan (masukan, keluaran mentah, argumen dan hasil alat, galat sandbox, endpoint penyedia); log Railway
  terpotong per deployment. Tanpa itu setiap dugaan harus diuji ulang dengan run baru (A/B).
- **Kelas:** setiap investigasi run (lambat, salah tafsir, gerbang, galat kode), di semua model dan jalur.
- **T1 Jejak run (dev saja, saklar `AI_CAPTURE_TRACE`):** setiap panggilan model disimpan per `request_id`: payload
  ringkas (hash prefiks statis + bagian giliran), keluaran mentah termasuk teks pendek, panggilan alat dan hasilnya,
  galat sandbox, waktu per langkah, endpoint penyedia. Disimpan di Postgres dengan masa simpan 14 hari. Skrip
  `scripts/trace_run.py <request_id>` mencetak garis waktu.
- **T2 Ulang dari langkah N:** panggilan ke-N diulang dengan payload yang sama (model kita, satu panggilan, biaya kecil),
  atau dengan perubahan prompt yang diuji, tanpa menjalankan seluruh run.
- **T3 Claude di posisi AI:** endpoint dev `POST /v1/dev/agent-step` menjalankan satu panggilan alat atas nama run
  (alat yang sama, gerbang yang sama, persetujuan data tetap berlaku). Claude memakai alat persis seperti model untuk
  menemukan instruksi atau pesan galat yang kurang jelas, tanpa variasi model.
- **T4 Uji ujung ke ujung atas permintaan:** pertanyaan user dikirim ke EDGE dev dengan model pilihannya
  (`live_submit.py`, sudah ada), lalu laporan T1 dibuat otomatis.
- **Batas:** tidak menggantikan A/B ketika yang diukur adalah variasi model antar-run. T3 memakai kredensial dev,
  tidak pernah prod.
- **Uji:** jejak `edge_7a07` serupa menunjukkan panggilan 622 s dan endpointnya; ulang langkah 2 dari `edge_98750`
  menunjukkan teks 10 token; satu panggilan T3 yang ditolak gerbang menghasilkan pesan yang sama dengan model.

## Run lambat (M181, usulan 2026-10-17, menunggu keputusan)

Audit dan implementation plan 2026-10-19 untuk target yang disetujui user (reasoning 48k, penyajian 48k,
tanpa penurunan level diam-diam) ada di `PLAN.md`, bagian "Anggaran reasoning dan penyajian"; bukti di
`verification/orc_token_budget/`. Belum dieksekusi. Rencana tersebut membatasi retry/deadline dan mewajibkan
verifikasi kemampuan provider; daftar berikut adalah usulan M181 sebelumnya, bukan tambahan yang otomatis
disetujui atau jaminan bahwa byte keepalive menunjukkan kemajuan reasoning.

- Batas waktu per panggilan berdasarkan kemajuan, untuk semua panggilan dan jalur: tanpa keluaran pertama dalam N detik,
  atau tanpa byte baru selama M detik, panggilan dipotong dan diulang sekali.
- Anggaran waktu per run yang terlihat di EDGE.
- Endpoint penyedia tercatat di setiap panggilan (memperbaiki `lookup: NOT_FOUND`).
- Mengulang di endpoint lain dari model yang sama termasuk perubahan penyedia, jadi perlu persetujuan user.
- Uji: penyedia tiruan yang diam 30 detik dipotong di N; penyedia yang lambat tapi terus mengalir tidak dipotong.

## Onboarding Feature 05/06 ke AI dan indeks Governor (usulan 2026-10-22, menunggu keputusan)

Permintaan user 2026-10-22: "cek feature 1, 2, 3, 4 dan onboarding table terkait dengan bagaimana membuat feature 5 dan 6
visible ke AI … Setiap query yang dilakukan harus menggunakan indeks apabila melewati SQL Governor … cek apakah saat ini
query di SQL Governor juga melewati indeks". Semua butir di bawah dibaca dari kode `main` (`33cf07b`) dan database live
(pgweb, read-only) 2026-10-22.

**Keadaan F05/F06:** Table_Catalog, Column_Catalog (15 dan 87 kolom), Feature_Catalog (CALCULATION_VERIFIED) dan CHECK
papan/tipe investor sudah ada. Lapisan AI belum ada: tidak ada baris `AI_table_catalog`, `AI_column_catalog`,
`AI_calculation_catalog`, `AI_catalog_relationships`, `AI_data_coverage`, dan `market_ai_sql_reader` belum punya SELECT
(EXEC-F05-F06: "Tidak dibuka ke AI").

**Pola F01–F04 (NEW_TABLE_ONBOARDING_PLAN.md bagian 0, 1 dan 4, migrasi `20261020_001`):** GRANT ke
`market_ai_sql_reader`; `AI_table_catalog` BOUNDED_READ; `AI_column_catalog` dari Feature_Catalog (kolom internal
`ai_allowed = false`, mis. `source_balance_gap`); satu `AI_calculation_catalog` per kolom; relasi; coverage turunan
dari `IDX_Broker_Summary`; daftar tulis-tangan `APPROVED`, `RAW_SOURCES`/`FORBIDDEN_FEATURE_TABLES`, preview,
`WAREHOUSE_SCOPE` (sudah menyebut "broker and foreign flows").

**Indeks yang dipakai Governor (diukur, ms):**

| Tabel | Saham + 90 hari | Satu tanggal semua saham | Kalender 20 tanggal |
|---|---|---|---|
| F01 | 54 (PK) | 9 (indeks tanggal) | 25 |
| F02 | 455 (indeks tanggal) | 10.014 (indeks tanggal, baca heap dingin) | 46 |
| F03 | 94 (PK) | 12 (indeks tanggal) | 17 |
| F04 (live) | 27 (PK) | 2.506 (PK, skip scan) | **10.893** (tanpa indeks tanggal) |
| F05 | 368 (PK) | 7.408 (PK, skip scan) | **Seq Scan 45 juta baris** (tidak dijalankan) |
| F06 | 75 (PK) | 585 (indeks tanggal) | 20 |

**Usulan (urutan):**
1. **Direvisi 2026-10-22 (DATABASE_INDEX_ACCEPTANCE.md, uji F04/F05 di bawah gerbang Governor):** jalur ekstraksi F04
   dan F05 lolos dengan PK (tanpa Seq Scan); F02 dengan indeks `(date, market_board, ticker)` justru lebih lambat untuk
   cross-section, jadi tidak ada indeks tanggal umum. Yang perlu diperbaiki hanya query kalender (M204): indeks
   `(trade_date)` sempit yang diukur dulu dalam transaksi DRYRUN (buat, EXPLAIN ANALYZE, ROLLBACK), atau gerbang
   EXPLAIN untuk kalender di Governor.
2. Governor: kalender ringkasan hanya lewat indeks yang diawali kolom waktu, atau di-EXPLAIN dulu (M204), sehingga
   jaminan "lewat indeks" berlaku di semua jalur.
3. Migrasi onboarding F05/F06 dengan template `20261020_001`: GRANT, `AI_table_catalog`, `AI_column_catalog` dari
   Feature_Catalog, `AI_calculation_catalog`, relasi (F05 ↔ F06, Price, Universe, Broker Profile), preview bila
   dipilih; `APPROVED`, `coverage_job.RAW_SOURCES["IDX_Broker_Summary"]["reference_for"]` dan
   `FORBIDDEN_FEATURE_TABLES` ditambah; Tool_Catalog/router bila teksnya berubah.
4. Validasi L0–L3 (NEW_TABLE_ONBOARDING_PLAN.md bagian 5) dan penerimaan indeks (bagian 3, `scripts/onboarding/measure_indexes.py`), termasuk satu pertanyaan per tabel lewat model.

**Keputusan user yang dibutuhkan:** indeks F05 (±0,4 GB, disk 49 GB dari 75 GB); indeks F04; perbaikan Governor (2);
F05 dibuka seluruhnya atau hanya F06; preview; refresh harian F05/F06 masih manual (freshness akan BASI tanpa job).

## STOCKBIT-UPDATER — satu service Railway: token → IDX_Broker_Summary → F05/F02/F03/F06 → INDEX → tiga tabel event (usulan 2026-10-25, menunggu go)

**Permintaan user, 2026-10-25 (kata user):** "Bisa nggak buat satu service di mana ketika kita running the service, maka
data IDX Broker Summary di-ingest atau di-update dari latest updated data. Ada variable bearer token yang bisa saya update
karena tokennya akan update setiap hari. Dan ketika saya update, maka table IDX Broker Summary akan terupdate. Kemudian
feature 2, 3, 5, dan 6 juga otomatis terupdate. Termasuk 3 table yang baru saja ada terkait dengan [corporate] action dan
insider ... Script ini harus digunakan agar [Railway] bisa mengquery data. Bukan melalui lokal saya." Script yang
dilampirkan: `import_full_broker_summary.py` + `stockbit_ihsg_daily.py` (loader yang memuat 2026-09-01…10-23, M217),
`FULL_BROKER_IMPORT.md`, `audit_full_broker_import.py`. Ini menggantikan keputusan sebelumnya "untuk saat ini tidak perlu
bikin service baru" (branch `claude/keen-keller-cq1d96`, STOCKBIT-PULLER) begitu user memberi go.

**Keadaan yang diperiksa 2026-10-25** (job read-only `eb43c1ec`, `verification/broker_consistency_20261025/`):
- semua Feature 01–06 saham dan `_INDEX` sampai 2026-10-23, sama dengan tanggal terbaru harga dan `IDX_Broker_Summary`;
- 12 objek aktif di `AI_table_catalog` (BOUNDED_READ) dan bisa dibaca `market_ai_sql_reader`; F05/F06 lewat view
  `_Stock`, tabel dasarnya tertutup;
- rantai sumber (kode live): `IDX_Broker_Summary` → F05 → F02 → F03, F05 → F06; F02/F03 juga membaca `IDX_Broker_Profile`;
- per tanggal 2016-01-04…2026-10-23 (2.599 tanggal): sumber = F05 (baris, beli, jual, net, frekuensi, net asing), F05 = F02
  (baris, beli, jual, net), F02 = F03 (grup saham-papan, beli, net), F05 = F06 (net asing, total beli): 0 tanggal berbeda.

**Uji lokal script user** (Stockbit palsu, PostgreSQL lokal dengan skema live `IDX_Broker_Summary`,
`loader_local_test.py`): dua tanggal × 520 simbol masuk dan cocok dua arah; jalan ulang melewati tanggal yang sudah
selesai; nilai sumber yang dikoreksi memperbarui baris; baris warrant yang ada tidak disentuh; tanggal awal yang bukan
hari bursa ditolak (tidak dimundurkan). Yang harus diubah untuk Railway: daftar simbol dari SQLite di PC
(`--historical-state`) dan path Windows; simbol hanya 4 huruf (`^[A-Z]{4}$`, M218); state (raw, checkpoint) perlu disk
tetap; baris yang tidak lagi dikirim Stockbit membuat tanggal itu berhenti (tidak dihapus diam-diam).

**Usulan (lapisan: service Railway + fungsi refresh yang sudah ada, tanpa rumus baru):**
1. Service `stockbit-updater` (`apps/stockbit-updater/`), `restartPolicyType: NEVER`, satu putaran per deploy. Variabel
   rahasia `STOCKBIT_TOKEN` diisi user di dashboard Railway (tidak lewat chat atau Git); mengganti token lalu Deploy =
   satu putaran update. `DATABASE_URL` referensi Postgres privat. Volume kecil untuk raw response dan checkpoint.
2. Tanggal diturunkan dari data, bukan dari argumen: tanggal bursa di `Price_Stock_Indonesia_IDX` yang belum ada di
   `IDX_Broker_Summary` (termasuk gap lama), sampai tanggal harga terbaru. Tanggal yang harganya belum masuk ditunda.
3. Muat per tanggal dengan logika script user (enam filter per simbol, validasi, satu transaksi, cek dua arah 15 kolom,
   `stockbit_full_broker_import_status`), token kedaluwarsa dicek dari `exp` JWT sebelum mulai.
4. Refresh berantai untuk tanggal yang berubah (diturunkan dari selisih sumber vs F05, seperti `UPDATE_TABLE.md`
   bagian 4): F05 → F02 → F03 → F06 → INDEX (`backfill_index_features.py`), cek setiap langkah, `ANALYZE`, lalu tiga tabel
   event (loader `apps/stockbit-event-annotation/` dari branch keen-keller) dan `Database_Table_Status`.
5. Ringkasan satu baris per putaran (log, opsional Telegram).

**Yang perlu diputuskan user:** K1 warrant/rights sesudah 2026-08-31 (temukan simbol lewat endpoint aktivitas broker,
seperti loader lama, atau tetap 4 huruf); K2 hanya saat deploy (token baru) atau juga cron harian; K3 lama simpan raw
response; K4 tiga tabel event ikut dalam putaran yang sama (perlu merge branch keen-keller; migrasinya bernama
`20261025_011`, bentrok dengan `20261025_011_exclude_index_from_stock_features.sql` yang sudah diterapkan, jadi harus
diganti nomor sebelum diterapkan); K5 notifikasi Telegram.

**Risiko:** Stockbit belum terbukti bisa diakses dari IP Railway (perlu satu uji dengan token); token berlaku ±1 hari;
F02 ±3 detik per ticker (±45 menit per putaran berapa pun jumlah tanggalnya).

## STOCKBIT-PULLER — satu service Railway untuk semua tarikan Stockbit (usulan user, belum disetujui untuk dibuat)

**Usulan user, 2026-10-25 (kata user):** "Saya berpikir untuk dibuat satu service yang goalnya adalah menarik data dari Stockbit. Dengan variabel bearer token tersebut. Jadi setiap hari atau setiap saya mau update, saya tinggal update saja. Variabel bearer token dan kemudian saya tinggal minta [AI] untuk update. Data-data yang diperlukan. Masuk broker summary." Untuk saat ini tidak dibuat ("tidak perlu bikin service baru"); skrip corporate action dan insider (PLAN.md EVENT-ANNOTATION) disusun supaya bisa dipindah ke service itu. Terbuka: loader broker summary yang menulis `buy_freq`/`sell_freq` belum ada di Git (`UPDATE_TABLE.md` bagian 2); cara token disimpan (variabel tetap vs dipasang per putaran).

## Biaya Railway U1–U5 (usulan 2026-10-24 di chat, ERRORS M215; dicatat 2026-10-25, menunggu keputusan)

Diagnosis biaya ada di ERRORS M215 (bagian "Biaya"). Usulan yang diberikan di chat 2026-10-24, belum ada yang dijalankan
kecuali U2:

| # | Usulan | Lapisan | Status |
|---|---|---|---|
| U1 | Cek penyebab sandbox ±0,7 GB saat diam (daftar proses di kontainer), lalu perbaiki di sumbernya | kode sandbox | DICEK 2026-10-25 (go EXEC-GO-1025), perbaikan menunggu keputusan; lihat di bawah |
| U2 | Staging `IDX_Broker_Summary_Freq` (±10 GB) | data | SELESAI: dihapus `20261025_004`/`007` (user "Hapus saja") |
| U3 | Aturan Part A: sebelum tabel turunan baru dibuat, hitung biaya disknya; bila bisa diturunkan saat dibaca (view), jangan disimpan penuh | standar data | SELESAI 2026-10-25: ERRORS Part A butir 25 |
| U4 | Fitur sleep Railway untuk layanan yang jarang dipakai (sandbox, web-governor, audit-store, pgweb); janitor M215 (usulan A) harus dibereskan dulu supaya layanan bisa tidur | konfigurasi Railway | DICEK 2026-10-25, TIDAK dinyalakan; lihat di bawah |
| U5 | Ukur lonjakan memori Postgres per job; bila terbukti cache halaman, jadwalkan job berat berdekatan | operasional | DIUKUR 2026-10-25; penjadwalan tidak perlu; lihat di bawah |

Urutan yang disarankan: U1 → M215 usulan A → U4.

**Hasil 2026-10-25 (go EXEC-GO-1025 butir 4), dibaca dari metrik dan kode:**
- **U1.** `railway metrics --memory --raw` 7 hari: sesudah restart sandbox ±0,19-0,21 GB (2026-10-18; 2026-10-25 13:00),
  naik pada hari ada analisis (2026-10-25 18:00 0,21 → 19:00 0,75 GB) dan tidak turun saat diam (2026-10-22…24 tetap
  0,57-0,70 GB), walau session ditutup sesudah 15 menit diam (`PY_SANDBOX_SESSION_IDLE_SECONDS` 900,
  `app/sessions.py`:513). Proses utama meng-import `duckdb`/`pyarrow` saat dipakai pertama kali (`app/carried.py`:81,
  `app/dataneed_service.py`:1470, 1506) dan memorinya tinggal sampai restart. **Dugaan, belum terverifikasi:** sisa
  memori itu ada di proses utama, bukan di worker. Cek yang memastikan: RSS per proses di kontainer. `railway ssh`
  butuh kunci SSH yang didaftarkan ke akun Railway (tidak dilakukan tanpa izin user), atau satu baris log RSS per proses
  di janitor sandbox (perubahan kode kecil). Usulan sesudah terverifikasi: kerja Parquet/DuckDB proses utama dijalankan
  di subproses berumur pendek, supaya memorinya kembali ke OS. Penghematan ±0,5 GB ≈ USD 5/bulan.
  - 2026-10-26 (user: "ya, saya kasih kamu akses SSH"): SSH belum bisa dari sesi cloud ini. `railway ssh keys add` →
    "SSH key management is not supported with project tokens (`RAILWAY_TOKEN`)", dan `railway ssh` dengan token proyek
    → "Unauthorized". Klien OpenSSH dipasang dan kunci sesi dibuat, tetapi koneksi butuh token akun atau workspace
    Railway (`RAILWAY_API_TOKEN`) di secret environment, dibaca oleh sesi baru.
  - 2026-10-26, terverifikasi live (user: "Boleh juga dijalankan untuk pilihan satu"). SSH tetap tidak bisa: port 22 tidak
    dijangkau dari sesi cloud (proxy hanya HTTPS); kunci yang sempat didaftarkan sudah dihapus. Sebagai gantinya janitor
    sandbox mencatat `sandbox_memory` (commit `4db9a30`, deploy `0712bf35`):
    - sesudah restart: proses utama uvicorn 187 MB, import `pyarrow`, `numpy`; cgroup 273 MB;
    - sesudah dua analisis, saat worker masih hidup: uvicorn 469 MB, dua worker 208 dan 168 MB; cgroup 855 MB;
    - diam, worker sudah keluar: uvicorn **481 MB**, import `duckdb`, `pyarrow`, `pandas`, `numpy`; cgroup 669 MB (anon 387,
      page cache 190).
    Penyebab terbukti: memori diam ada di proses utama, yang membesar ±290 MB setelah memakai DuckDB/pandas/Arrow di
    jalurnya sendiri (`carried.py`:81, `dataneed_service.py`:1470-1510, validasi dan temuan riset, `service.py`:839). Worker
    session ditutup dengan benar.
  - Percobaan perbaikan di lapisan allocator (commit `e1715cb`, deploy `5ec6b936`): janitor memanggil
    `release_unused()` pool Arrow (mimalloc) dan `malloc_trim(0)`. Hasil live dengan dua pertanyaan yang sama:
    baseline 154 MB; sesudah analisis 470 → 434 MB; diam 479 → **447 MB**; Railway 0,57 GB. Hanya ±35 MB kembali.
    Secara lokal cara ini memulihkan 213 → 143 MB, jadi sisa memori live bukan heap bebas glibc/Arrow, melainkan
    allocator DuckDB sendiri atau objek yang masih hidup (belum dibedakan). Langkah ini dibiarkan karena aman dan
    memberi ±35 MB.
  - Usulan berikut (perlu go): kerja DuckDB/Parquet/pandas di proses utama dijalankan di subproses berumur pendek; memori
    kembali ke OS saat subproses selesai, apa pun allocator-nya. Target: diam kembali ke ±155 MB (hemat ±290 MB ≈ USD 3/bulan).
    Biaya: ±0,3-0,5 detik per pemanggilan untuk start subproses dengan import library.
- **U3.** Selesai: Part A butir 25 (biaya disk dihitung di header migrasi; view bila bisa diturunkan saat dibaca).
- **U4.** Tidak dinyalakan. docs.railway.com/reference/app-sleeping: layanan tidur sesudah 5-10 menit tanpa lalu lintas
  keluar, dan permintaan pertama yang membangunkannya bisa mendapat 502. Temuan per layanan:
  - `market-audit-store` membaca Postgres tiap `outbox_poll_seconds` (`app/ingest.py`:60-66) dan pgweb memegang koneksi
    database, jadi keduanya tidak akan tidur;
  - sandbox dan web-governor bisa tidur, tetapi klien orc tidak mencoba ulang 502 atau gagal koneksi
    (`app/tools/analysis.py`:612-621, `app/tools/web_research.py`:78-83). Pertanyaan pertama sesudah layanan tidur bisa
    gagal.
  - Alur bila sandbox sedang tidur (dibaca dari kode 2026-10-26): EDGE → BFF → worker → orc tidak tidur, jadi run
    mulai seperti biasa. orc sudah menyimpan runtime sandbox sejak start (`app/runtime_recovery.py`:39-57), jadi fitur
    tidak mati. Panggilan alat pertama ke sandbox membangunkannya; bila Railway menjawab 502, `_rejected`
    (`app/tools/analysis.py`:640-648) mengembalikan "sandbox unavailable (HTTP 502)", dan bila koneksi putus
    `_call`:612-621 mengembalikan "unreachable". Keduanya sampai ke model sebagai galat alat
    (`app/tools/registry.py`:480-483); model yang memutuskan mencoba lagi atau menjawab dengan keterbatasan. Di EDGE,
    langkah itu tampil di daftar progres; jawaban bisa lebih lambat atau berisi keterbatasan. Session analisis tidak
    bertahan saat restart (`app/sessions.py`:16): sandbox tidur 5-10 menit sesudah diam, lebih cepat dari batas diam
    session 15 menit, jadi pertanyaan lanjutan sesudah jeda kehilangan session hangat. Proses aplikasi siap ±1 detik
    sesudah kontainer jalan (deploy `8f1d3d53`: `sandbox_started` 12:31:35,5, `Application startup complete` sesudahnya);
    waktu Railway menyalakan kontainer tidak tercatat.
  - Usulan (perlu go): orc memanggil `/ready` sandbox dengan retry terbatas sebelum langkah pertama yang memakainya
    (GET aman diulang), lalu sleep dinyalakan untuk sandbox saja. Penghematan maksimal RAM diam sandbox ±0,7 GB ≈ USD 7/bulan,
    dibayar dengan jeda bangun di pertanyaan pertama.
- **U5.** `railway metrics -s Postgres --memory --raw` 7 hari: sebelum batas 4 GB (2026-10-22) puncak 14,71 GB
  (2026-10-20) dan 13,56 GB (2026-10-21); sesudahnya puncak harian 0,85-1,86 GB, saat diam 0,24-0,28 GB. Puncak
  2026-10-25 sejalan dengan job (10:00 1,86 GB; 18:00 1,48 GB saat putaran stockbit-updater) dan turun kembali dalam
  satu jam. Batas memori sudah memotong biaya cache halaman; menjadwalkan job berdekatan tidak diperlukan sekarang.

## U1 dan U4 — tinjauan ulang dan rencana implementasi (2026-10-29; U4 SELESAI 2026-10-29 lewat EXEC-GO-1029, U1 DITUNDA)

Keputusan user 2026-10-29: "Oke, U4 masukkan exec. U1 ditunda dulu aja."

**U4 diperluas 2026-11-02 (EXEC-U4-WORKERS, "Jalankan U4 sekarang"): SELESAI.** screener-worker dan backtest-worker kini tidur saat tidak dipakai dan dibangunkan oleh edge-bff (`app/wake.py`); hasil di EXEC.md.

User 2026-10-29: "U1 dan U4, coba ditinjau, inspect database, dan come up with implementation plan." Belum disetujui;
tidak ada yang dijalankan. Semua angka dibaca 2026-10-29 dari Railway, log dan kode (read-only).

**Keadaan sekarang (terverifikasi):**
- Sandbox diam terus 28–29 Okt (tidak ada analisis sampai ±17:30): log `sandbox_memory` tiap 3 jam menunjukkan satu
  proses `uvicorn` 440 MB dengan `duckdb`, `pyarrow`, `pandas`, `numpy` termuat; cgroup 460 MB. Metrik per menit Railway
  0,515–0,519 GB sepanjang 12:09–17:09. Rata-rata 7 hari 0,63 GB (`railway metrics --memory --raw`). Sesudah restart
  proses utama 154–187 MB (log 2026-10-26).
- Hanya orc yang memanggil sandbox, lewat jaringan privat (`PY_SANDBOX_URL` internal). orc tidak memanggilnya berkala:
  sapuan orc hanya ke Postgres (`app/conversations.py`:699-717), `runtime_recovery` hanya saat run butuh
  (`app/runtime_recovery.py`:39-57). Governor dan audit-store hanya menerima panggilan dari sandbox.
- Sandbox tidak mengirim lalu lintas keluar saat diam: janitor dan antrean audit membaca SQLite lokal; audit hanya
  mengirim bila ada item (`app/audit.py`:285-298, `app/service.py`:1126-1131). Jadi sandbox bisa tidur.
- Sleep Railway sudah terbukti di proyek ini: `telegram-monitor` (`sleepApplication: true`) berhenti 5–10 menit setelah
  aktivitas terakhir dan **dibangunkan lewat jaringan privat** oleh `/notify` dari layanan lain (deployment `26ebe202`,
  27–29 Okt: 14 kali bangun, `Starting Container` → `server_started` 0,2–9 detik).
- Permintaan pertama saat bangun bisa gagal: `stockbit-updater` 27 Okt 14:53:47 `telegram_notify_failed URLError`,
  percobaan kedua 14:53:51 berhasil (`apps/stockbit-updater/updater.py`:103-117 mencoba ulang 4×). Klien sandbox di orc
  tidak mencoba ulang (`app/tools/analysis.py`:612-621, 640-648), begitu juga klien web-governor
  (`app/tools/web_research.py`:82-89).
- Batas waktu eksekusi sandbox 120 s (`PY_SANDBOX_MAX_RUNTIME_SECONDS`, `app/config.py`:227), jauh di bawah 5 menit
  tanpa lalu lintas yang memicu tidur; session hangat ditutup sesudah 15 menit diam (`app/sessions.py`:513), jadi tidur
  memotong session hangat lebih awal (data tetap di volume; output dipulihkan lewat `carried_restored`).
- Catatan ukur: metrik **per jam** Railway meneruskan nilai terakhir sesudah wadah berhenti (`stockbit-updater` tampak
  0,26 GB per jam, padahal per menit 0 GB). Ukuran biaya memakai data per menit.

**Kelas masalah:** layanan yang hanya dipakai sesekali membayar memori penuh sepanjang hari; dan pemanggil layanan yang
bisa tidur harus tahan terhadap permintaan pertama yang gagal saat bangun. Berlaku untuk sandbox, web-governor, dan
layanan baru nanti (worker backtest/screener, sumber makro).

### U4 — sandbox tidur saat diam (disarankan lebih dulu)

1. **orc: penjaga bangun bersama** (`app/wake.py`, lapisan kontrak antarlayanan). Sebelum panggilan ke layanan yang bisa
   tidur, bila kontak sukses terakhir lebih lama dari ambang (default 240 s, di bawah 5 menit minimum Railway), orc
   memanggil `GET /ready` (aman diulang) dengan jeda 1, 2, 4, 8, 8 s sampai maksimal 30 s; langkah progres memakai
   `PROGRESS_SERVICES_WAIT` yang sudah ada. POST (buka session, jalankan kode) tidak pernah diulang, jadi tidak ada
   eksekusi ganda. Bila anggaran habis: galat alat `SERVICE_WAKING` dengan pesan yang menyebut layanan dan langkah
   berikutnya. Log `downstream_wake` (layanan, percobaan, detik). Daftar layanan yang dijaga diambil dari konfigurasi
   klien (sandbox dan web-governor), bukan diketik di tempat lain.
2. Tes orc: koneksi ditolak 2× lalu siap → panggilan jalan; 502 lalu siap; anggaran habis → `SERVICE_WAKING`; kontak
   baru saja → tidak ada `/ready` tambahan (jalur hangat tanpa tambahan waktu). Tes juga untuk web-governor (kasus kedua
   dari mekanisme yang sama). Kasus yang tidak berlaku: POST yang gagal di tengah tidak diulang.
3. Deploy orc sampai SUCCESS, lalu `sleepApplication: true` untuk `market-python-sandbox` di `.railway/railway.ts`
   (`railway config plan/apply`, lalu `railway config pull --force`), RAILWAY_CHANGELOG.
4. Cek live tanpa biaya model: tunggu ≥ 10 menit diam → status deployment `SLEEPING` dan `Stopping Container` di log;
   job `orc-test-runner` memanggil `/ready` sandbox lewat jaringan privat dan mencatat waktu bangun serta kegagalan
   pertama. Satu pertanyaan EDGE berbayar kecil hanya dengan izin user.
5. Tahap 2 (opsional, mekanisme sama): `market-web-governor` (0,13 GB; janitor SQLite lokal, `app/store.py`:362-367).
- Tidak dicakup: `market-audit-store` (membaca Postgres tiap `outbox_poll_seconds`, tidak akan tidur tanpa ganti cara
  kerja) dan `pgweb` (memegang koneksi database, alat dev 43 MB).
- Biaya bagi user: pertanyaan pertama sesudah ±10 menit diam menunggu bangun ±2–10 detik; pertanyaan lanjutan sesudah
  jeda itu kehilangan session hangat (data dimuat ulang dari volume).
- Penghematan perkiraan (harga RAM ±USD 10 per GB per bulan): sandbox ±0,52 GB × ±90% waktu diam ≈ USD 4–5/bulan;
  web-governor ≈ USD 1/bulan. Kembali: `sleepApplication: false`.

### U1 — kerja data proses utama di proses pembantu

1. `app/data_helper.py`: satu proses anak `spawn` (tidak mewarisi memori induk) yang menjalankan fungsi dari daftar
   izin; menerima path dan dict kecil, mengembalikan dict kecil (data besar lewat berkas, bukan pipa); keluar sendiri
   sesudah diam 60 s (`PY_SANDBOX_DATA_HELPER_IDLE_SECONDS`), sehingga memorinya kembali ke OS.
2. Jalur yang dipindah (dibaca dari kode 2026-10-29): `carried.py`:81-85, `dataneed_service.py`:1470-1510,
   `service.py`:839-890, `sessions.py`:1477-1680, `stored_tables.py`, `outputs.py`:24 (impor pyarrow di tingkat modul
   dijadikan malas), `research_findings.py`:92-95, `research_validation.py`:65-240, `event_study_validation.py`:127-133,
   `backtest_validation.py`:88-91.
3. Penjaga turunan, bukan daftar: tes menjalankan endpoint suite lalu memeriksa `duckdb`, `pandas`, `pyarrow` tidak ada
   di `sys.modules` proses induk; jalur baru yang mengimpornya di induk langsung gagal. Live: `sandbox_memory.main_imports`
   tanpa ketiganya dan proses utama diam ±155–190 MB.
- Biaya: ±0,3–0,5 s pada panggilan pertama sesudah diam (spawn dan impor; diukur saat dibangun). Risiko sedang-tinggi:
  sepuluh modul, termasuk validasi angka; suite sandbox lengkap dan pertanyaan golden wajib.
- Penghematan: ±0,29 GB ≈ USD 3/bulan bila sandbox selalu menyala; **sesudah U4 hanya ≈ USD 0,3/bulan** di pemakaian dev
  sekarang, karena sandbox lebih sering tidur dan bangun dengan proses segar.
- Saran: jalankan U4 dulu; U1 ditinjau ulang sesudah sebulan U4 dengan data per menit (berapa jam sandbox bangun), atau
  saat pemakaian banyak pengguna membuat sandbox jarang tidur.

## AI: pakai nilai tersimpan Feature 04 sebelum menghitung ulang (usulan 2026-10-25, menunggu keputusan)

Temuan (EXEC-TERMINAL-API, `verification/terminal_api/INDICATOR_ALIGNMENT.md`): system prompt orc menulis "TA-Lib first
for standard indicators" (`apps/market-ai-orc/app/orchestrator.py`) dan alat analisis "TA-Lib first, then
AI_formula_reference, then CUSTOM" (`app/tools/analysis.py`); tidak ada aturan memakai nilai Feature 04 yang tersimpan
lebih dulu. Indikator rekursif (EMA, RSI, MACD, ATR, ADX) yang dihitung ulang dari riwayat pendek berbeda dari Feature 04
selama ratusan sesi (EMA 200 ±310–430). Usulan: untuk kolom yang tersimpan di Feature 04, pakai nilai tersimpan; jangan
menghitung ulang dari riwayat yang lebih pendek. Ini perubahan system prompt (snapshot `prompts/SYSTEM_PROMPT_HISTORY.md`).
User 2026-10-25: "let me decide later."


## Terminal: keputusan terbuka setelah eksekusi T1–T6 (2026-10-25, menunggu keputusan)

Bukti: `verification/terminal_api/FRONTEND_ARCHITECTURE.md` bagian 6–7, `apps/edge-bff/terminal/tests/calc/PARITY.md`,
`verification/terminal_api/terminal_live_check.py`.

1. **Deploy tab Terminal ke `edge-bff-dev`.** Selesai 2026-10-26: digabung ke `main` (`c34614f`), edge-bff `e812c274`
   SUCCESS (RAILWAY_CHANGELOG).
2. **Kuota unduhan bawaan.** Akun gateway pemilik tanpa batas untuk masa testing (user 2026-10-26 "Untuk batas asat ini
   di eliminate saja dulu"). Bawaan untuk subscriber sungguhan (`terminal.quota`, 60 file/jam) masih terbuka; satu
   ticker sekarang ±32 file (broker sejak 2016) sebelum subscriber login.
3. **Rentang broker vs harga.** Selesai 2026-10-26 (T8): broker di rak sejak 2016, sama dengan database.
4. **Detail aksi korporasi.** Selesai 2026-10-26 (T9): baris detail per jenis dari `source_payload`, nilai kosong tampil
   "Unavailable". Kolom bertipe menunggu EXEC-M223.
5. **Gauge "Broker action" dan "Bandar detector":** disembunyikan di data asli (rumus belum disetujui, DESIGN.md S5/S6).
6. **Konvensi indikator yang ditemukan T1** (PARITY.md, "Findings"): ambang nol TA-Lib 1e-14; I39 Volume ROC null vs
   TA-Lib 0; WILLR/CCI/ROC/PVO/MFI 0 pada penyebut nol (mengikuti TA-Lib); StochRSI dan %B/Bandwidth tidak stabil pada
   jendela datar (saham tidak likuid); parameter RVOL `include_current_bar` di registry tidak dipakai (selalu termasuk
   bar hari ini).
7. **HV populasi vs sampel:** indikator Historical Volatility (HTML) memakai stdev populasi, panel Statistics memakai
   sampel (n−1); CALC_062 (RVOL) tanpa bar hari ini, keputusan user dengan bar hari ini.
8. **Kategori broker:** warna tag broker di data asli dari `IDX_Broker_Profile.broker_type` (Foreign/Domestic); kategori
   BUMN referensi (CC NI OD DX) tidak ada di database.
9. **Kecepatan:** 2026-10-26 sesudah broker 2016: BBCA 21 file data, 2,45 MB, ±2 detik API + ±3 detik unduhan paralel
   dari sandbox; masih di sekitar batas target user (< 5 detik). Pilihan bila perlu: gabungkan tahun lama per ticker.

Jawaban user 2026-10-26 (rinci di EXEC.md, EXEC-TERMINAL-API T7–T10): T7 jadwal 07:30 dan 19:00 WIB, T8 dan T9 dijalankan
dan selesai; item 6: riset hari harga datar dihentikan user ("Stop the research ya"), T10 opsi A (hari bursa dengan harga
tetap dihitung; konvensi TA-Lib di item 6 tetap berlaku sampai user memutuskan lain).

## Terminal: tinggi mengikuti layar (ERRORS M233)

Selesai 2026-10-26 (EXEC-TERMINAL-UI-1026 U1; ERRORS "EXEC-TERMINAL-UI-1026 — selesai").

## Terminal: muat bertahap (usulan 2026-10-26; ERRORS M234)

User 2026-10-26: "Also saat ini kalau kita mau load chart, maka akan sedikit lag, karena semua chart data load at once
ya? Dan semua panel otomatis terbuka (yang kiri, kanan dan bawah) - boleh optimized?"

Butir 1, 3, 4 dan 6 selesai 2026-10-26 (EXEC-TERMINAL-UI-1026 U5–U7). Tetap usulan, belum disetujui:
2. Tahun terbaru dulu: harga dan broker untuk rentang tampilan awal (±1 tahun) dan 30 sesi Broker activity diminta
   pertama; tahun lama menyusul di latar belakang.
5. Cache file di browser menurut sha256 manifest (IndexedDB): tahun lama tidak berubah, membuka ticker yang sama lagi
   hampir seketika.
(Catatan: bagian ini terhapus oleh commit `294aa68` dan dipulihkan dari percakapan 2026-10-26.)

## Kesegaran dari waktu muat untuk tabel berjadwal (ERRORS M235, usulan 2026-10-26, menunggu keputusan)

Sesudah EXEC-M224, tanggal sesudah hari ini dipisah, tetapi event yang dimuat lebih dulu tetap lewat hari demi hari, jadi
`idx_event_annotation` tetap SEGAR walau muatan berhenti. Usulan, lapisan katalog dan job cakupan:
- `AI_table_catalog` mencatat kolom waktu muat tabel (untuk tabel ini `source_fetched_at`); kosong untuk tabel observasi.
- Job cakupan menyimpan waktu muat terakhir per dataset (kolom baru di `AI_data_coverage`), dibaca dari kolom itu.
- orc menghitung kesegaran dari yang lebih tua di antara tanggal terakhir yang sudah terjadi dan waktu muat terakhir.
- Berlaku juga untuk kalender makro, jatuh tempo obligasi dan jadwal IPO nanti; tabel harga, broker dan Feature tidak
  berubah karena kolomnya kosong. Tes: tabel berjadwal dengan muatan lama menjadi TERLAMBAT/BASI; tabel harga sama.

## Terminal: logo per ticker (dijalankan 2026-10-26, EXEC-TERMINAL-LOGO; terbuka: hak pakai logo)

User 2026-10-26: "sudah waktunya kita untuk tarik icon atau logo untuk setiap chart, atau setiap ticker, atau setiap
emiten. Can you source di mana caranya kita bisa dapat logo tersebut ... Mungkin bisa lihat dari Stockbit atau lihat dari
Trading View. Coba propose ke saya. Dan di mana kita akan store logo ini."

Pengukuran 2026-10-26 (read-only): database belum punya kolom logo. Universe 844 saham.
- Stockbit `assets.stockbit.com/logos/companies/{TICKER}.png`: sampel acak 60 ticker 60 ada (PNG 2,9–11,6 KB, median
  4,6 KB), tanpa ukuran kembar (tidak terlihat gambar pengganti).
- TradingView: scanner `indonesia/scan` kolom `logoid` ada untuk 835 dari 844 (kosong: ADHI, BACH, CSMI, EMMI, INPS, IPAC,
  PPGL, PTPP, XSPI); gambar SVG di `s3-symbol-logos.tradingview.com` tidak terjangkau dari sandbox (perlu dibuka di
  kebijakan jaringan).
- IDX resmi (`idx.co.id`, LogoEmiten): 403 untuk akses otomatis.
Hak pakai: logo adalah merek emiten; Stockbit dan TradingView menyalinnya untuk layanan mereka sendiri, dan menyalin
ulang ke layanan berbayar kita perlu dicek terhadap syarat penggunaan masing-masing (belum diperiksa).

Usulan:
1. Sumber utama Stockbit (cakupan sampel 100 %, PNG kecil), cadangan TradingView SVG untuk yang tidak ada, terakhir
   monogram buatan sendiri (huruf ticker dan warna sektor) — tidak ada ticker tanpa ikon.
2. Simpan di bucket `terminal-display` `v1/logo/{TICKER}.{png|svg}` (±4 MB untuk semua) oleh publisher, dengan catatan
   muat di PostgreSQL (`terminal.ticker_logo`: ticker, sumber, URL sumber, sha256, ukuran, waktu ambil, status), dan
   pengecekan mingguan untuk ticker baru atau logo yang berubah (sha256).
3. Disajikan lewat edge-bff dengan URL tetap dan cache browser panjang (logo bukan data berbayar), bukan URL presigned
   per permintaan, supaya daftar pencarian dan pembanding tidak meminta izin per ikon.
4. Tampil di tombol simbol, daftar pencarian, pembanding (Add Series) dan legenda.

## Terminal: waktu muat dan banyak pengguna (laporan 2026-10-26, EXEC-TERMINAL-1026C C6; usulan menunggu keputusan)

Status 2026-10-26: butir (b) audit satu baris, (c) dan (d), serta usulan baru 1 dan 3 dikerjakan di EXEC-TERMINAL-SPEED
(ERRORS "EXEC-TERMINAL-SPEED — selesai"). Usulan baru 2 (cache server di depan bucket) tidak dikerjakan: cache browser
per sha256 dan pack sudah menurunkan 21 → 5 objek tanpa biaya server. Masih terbuka: (a) akun terminal per pengguna
EDGE dan penghitung kuota, lalu uji 50–100 pengguna; daftar referensi ticker/broker dengan sha256 agar ikut di-cache.

User 2026-10-26: "explore B abis diman awaktunya. Inga tini untuk multiuser kedepannya. Kalau 1 user saja lambat,
bagiamana kalau user banyak".

Ukuran (live dev, dari sandbox; jaringan sandbox ikut menambah):
- terminal-api: manifest 0,26–0,34 s (permintaan pertama 1,18 s: manifest belum di cache server), referensi 0,27–0,37 s,
  `/bundle` ANTM 0,35 s (21 URL).
- Unduhan bucket ANTM: 21 file 2,38 MB; median 0,84 s per file, terlama 2,33 s — waktu terbesar ada di sini (jarak ke
  bucket per file, bukan ukuran).
- Browser (file sudah di cache tes): chart tampil 1,2–1,9 s; beku terlama ±0,4 s (gambar chart pertama).
- Beban bersamaan `/bundle`: 1 → 0,35–3,2 s, 5 → median 1,17 s, 10 → median 1,28 s (maks 1,65), 20 → median 1,39 s,
  maks 3,39 s.

Penyebab yang akan memburuk dengan banyak pengguna (dari kode):
1. Semua pengguna EDGE masuk sebagai SATU akun terminal (gateway, subscriber 2): satu kunci kuota
   (`pg_advisory_xact_lock` per akun, `store.py`:45) membuat `/bundle` semua pengguna mengantre satu per satu.
2. Setiap `/bundle` menulis 21 baris audit dan menghitung pemakaian dari `terminal.access_log` hari itu untuk akun yang
   sama; tabel itu tumbuh dengan jumlah pengguna, jadi hitungan makin lambat.
3. Setiap buka ticker mengunduh ulang ±2,4 MB (URL presigned berganti, tidak bisa di-cache browser) dalam 21 file kecil.
Usulan (belum disetujui): (a) satu akun terminal per pengguna EDGE (kunci dan kuota per orang); (b) pemakaian dihitung
dari penghitung per akun per jam/hari, bukan dari log; audit satu baris per `/bundle`; (c) gabungkan tahun lama broker
menjadi satu berkas arsip per ticker (21 → ±6 berkas); (d) cache berkas di browser menurut sha256 (usulan lama butir 5);
(e) uji beban 50–100 pengguna bersamaan sesudahnya.

Benchmark lanjutan 2026-10-26 (ERRORS M240; user: "Apakah memang 21 file itu harus dipanggil secara langsung? ... Coba
benchmark dan research lebih dahulu."):
- Yang lambat adalah latensi per objek bucket (±0,8 s per berkas, HTTP/1.1, maks 6 koneksi), bukan ukuran (ANTM 2,4 MB).
  Jalur chart (9 berkas harga, ±30 KB) saja 1,34 s; semua 21 berkas 3,74 s. Railway edge (HTTP/2) mengirim 203 KB dalam
  0,27–0,54 s.
- Cara TradingView (praktik umum): satu koneksi tetap (WebSocket), meminta hanya jumlah bar yang terlihat, data dari
  server mereka sendiri dekat pengguna; tidak ada satu berkas per tahun.
Usulan urutan baru (belum disetujui; menggantikan butir (c) dan (d) di atas):
1. Jalur chart = satu permintaan: satu berkas "chart" per ticker (harga semua tahun + events, ±40 KB).
2. Berkas tampilan dilayani lewat Railway edge (HTTP/2) dari cache server (memori/disk, kunci sha256) di depan bucket;
   bucket tetap sumber. URL bernama sha256 → `Cache-Control: immutable`, kunjungan berikutnya tanpa unduh ulang.
3. Broker: dua berkas per ticker (2 tahun terakhir untuk Flow, arsip tahun lama di latar), dari cache yang sama.
4. Akun terminal per pengguna EDGE dan penghitung kuota (butir (a), (b) di atas), lalu uji beban 50–100 pengguna.
Target ukur: chart tampil < 1 s sesudah halaman terbuka pada koneksi biasa; kunjungan ulang tanpa unduh berkas data.

## Baris kembar dan nilai tak diketahui di idx_event_annotation (ERRORS M241, M242; usulan 2026-10-26, menunggu go)

1. **Data (M241):** `refresh_idx_event_annotation()` menulis dua kolom baru, `report_group_key` (pasangan lintas sumber:
   ticker, nama pemegang dilipat huruf kecil, tanggal, perubahan saham, sumber berbeda) dan `is_primary_report` (baris
   IDX bila nilainya ada, selain itu baris yang bernilai). Baris tidak dihapus. Katalog AI: kolom baru dijelaskan, dan
   deskripsi `value_idr`/`shares_change` menyebut "jumlahkan hanya `is_primary_report`". Tidak menyentuh 1.078 kunci yang
   berulang di satu sumber (bisa transaksi berbeda). Batas: KSEI memakai tanggal laporan, jadi kembar yang beda tanggal
   tidak terpasang; sebelum memilih aturan, ukur dulu berapa pasangan dalam jendela ±N hari.
2. **Loader (M242):** `stockbit_events.py` menyimpan NULL bila `formatted` sumber "-"; 0 dengan tampilan "0" tetap 0.
   Muat ulang lewat ronde event berikutnya; deskripsi `value_idr` menyebut harga perkiraan (`is_estimated_price`).
3. **Standar (Part A butir baru, nomor sesudah 28):** tabel multi-sumber wajib punya penanda baris utama; angka "tidak ada" wajib NULL
   menurut penanda sumber.
- Verifikasi: hitung ulang jendela 19–23 Okt BUY dari `is_primary_report` = Rp12.414.182.494.587; 0 baris `formatted`
  "-" yang bernilai 0; satu pertanyaan live sejenis `edge_8233fa7f` tanpa langkah buang kembar.

## Biaya run panjang (analisis `edge_8233fa7f`, usulan 2026-10-26, menunggu keputusan)

Bukti (log orc, read-only): 10 panggilan MiMo v2.6 flash di Cohere, input 1.017.184 token (58% dari cache), USD 0,0677.
Prefiks statis sama di semua panggilan (`static_prefix_sha256` 70fecd4e02f7e086), daftar tool sama, riwayat hanya
ditambah. Panggilan 1, 5, 10 tanpa cache sama sekali (USD 0,0090 + 0,0137 + 0,0241), panggilan 9 sebagian.
1. **Cache meleset di penyedia (dugaan):** sisi kita stabil (terverifikasi); 0 token cache padahal instruksi dan tool sama
   hanya bisa dari penyedia (replika lain atau cache terbuang). Cek yang memastikan: dari log orc beberapa hari, per
   penyedia × model, porsi panggilan iterasi ≥ 2 dengan `cached_input_tokens` 0. Bila satu penyedia jauh lebih buruk,
   kriteria hit-rate terukur ditambahkan ke `app/provider_policy.py` (perubahan penyedia: perlu persetujuan user).
   Potensi: ±USD 0,032 (47%) di run ini.
2. **Konteks yang selalu dikirim:** catatan data record 31.818 karakter, sumber percakapan 11.087, memori run 10.398,
   catatan giliran 9.466 (±16 rb token) ikut di 10 panggilan (±16% input), padahal giliran NEW_TOPIC dan 0 dari 12 output
   lama dibaca (`conversation_reuse_summary released_outputs_read=[]`). Usulan: giliran baru menerima indeks singkat
   (nama dan satu baris per tabel) dan membuka rincian lewat alat yang ada (`load_output`).
3. **Iterasi tambahan** (petunjuk error tanggal: EXEC-C3, SELESAI 2026-10-29, sandbox `b02a5e72`): dua SCRIPT_ERROR (merge_asof pada tanggal object; tabel hilang setelah error) dan buang kembar
   (M241). Usulan: petunjuk error terarah seperti `IN_PERIOD_HINT` (`apps/market-python-sandbox/app/sessions.py`) untuk
   galat kunci merge bertipe object, yang menyebut `saniti.join` (AS_OF) atau `pd.to_datetime`.

## Terminal: data broker tertinggal dari harga (ERRORS M243; usulan 2026-10-27 — disetujui dan dikerjakan, EXEC-TERMINAL-FRESH)

User 2026-10-27: "Misalkan data broker saat ini stale, tapi terlihat seolah2 update.. How we should handle this visually
dan data di RAK?"
- Data (rak): tidak perlu kolom baru; manifest per ticker dan `state.json` sudah membawa `data_through` per dataset.
  Publisher menambah satu fakta turunan: berapa sesi harga sesudah `data_through` broker (`behind_sessions`), dan
  mengirim satu peringatan Telegram bila broker tertinggal ≥ 1 sesi sesudah putaran 19:00 WIB (pengingat memasang token
  Stockbit).
- Tampilan: sesi sesudah `data_through` broker tidak bernilai 0 — batang Flow dan garis kumulatif berhenti, daerahnya
  diarsir dengan tulisan "Broker data not yet loaded"; tooltip di sesi itu "No broker data yet (through Fri 23 Oct)";
  label kuning di judul Flow dan Broker activity "Broker through 23 Oct · price 26 Oct" saat tertinggal; Net Buy Flow
  di chart utama dan indikator yang memakai flow mengikuti aturan yang sama.
- Berlaku juga untuk dataset lain dengan jadwal sendiri (makro, lintas aset); tidak berlaku untuk events (titik, bukan
  deret yang dijumlah).

## Terminal: timeframe weekly dan monthly (usulan 2026-10-27 — disetujui "G1 / K1" dan dikerjakan, EXEC-TERMINAL-WM)

User 2026-10-27: "bisa nggak untuk time frame ditambah weekly dan monthly as well? Coba explore kira-kira bagaimana kita
bisa display juga candle chart weekly dan monthly".
- Fakta: `Price_Stock_Indonesia_IDX` hanya menyimpan `timeframe = 'Daily'` (BBCA 2.125 baris final, 2018-01-02 ..
  2026-10-27; pgweb 2026-10-27). Halaman sudah memegang semua harian ticker (pack harga).
- Usulan: candle W/M disusun di browser dari harian yang sudah dimuat (tanpa unduhan dan biaya server): open = open
  sesi pertama, high = max, low = min, close = close sesi terakhir, volume = jumlah; minggu Senin–Jumat (tanggal candle
  = sesi pertama minggu itu), bulan kalender. Flow: net broker dijumlah per minggu/bulan; kumulatif tetap. Indikator
  dihitung ulang di atas candle W/M (panjang = jumlah candle). Penanda anotasi di candle yang memuat tanggalnya.
  Statistics mengikuti candle yang tampil. Broker activity tetap harian. Gambar: tersimpan per timeframe atau
  dipetakan ke candle yang memuat titiknya (keputusan).
- Pertanyaan terbuka: gambar per timeframe atau bersama; candle minggu/bulan berjalan (belum selesai) ditampilkan atau
  tidak.

## Terminal: jendela panel — sisa yang belum dibuat (EXEC-TERMINAL-POPOUT, 2026-10-27; menunggu keputusan user)

- Kolom frekuensi beli/jual di jendela Broker summary: user 2026-10-27 "tanpa frekuensi dulu." Untuk menambahkannya,
  publisher harus ikut mengirim `buy_freq`/`sell_freq` dari Feature 05 (file broker sedikit lebih besar, satu kali kirim
  ulang semua tahun). Tanggal yang frekuensinya kosong di sumber (loader di Git tidak menulisnya, `UPDATE_TABLE.md`)
  tampil "–", bukan 0.
- Broker yang dipilih di Broker inventory (panel dan jendela) belum diingat setelah reload; setelah reload kembali ke
  tiga net buyer terbesar 20 sesi terakhir (perilaku panel sejak awal).

## EDGE Backtest: halaman lambat tampil (ukuran 2026-10-27; pindah ke PLAN.md BACKTEST-LOAD 2026-10-27)

User 2026-10-27: "di Edge ada kata-kata which is backtest ... proses display ke front end-nya sangat lambat. Kalau bisa
disesuaikan agar sama dengan terminal. Coba baca read dulu aja."; atas pilihan ukur dulu atau langsung rencana: "1".
Ukuran read-only di dev (`verification/backtest/page_timing_dev.py`, tanpa Run; dari sandbox, bukan dari Indonesia):

| Langkah | Waktu |
|---|---|
| Buka pertama (cache kosong), sampai tombol Run aktif | 8,83 s; katalog sendiri 3,66 s (cache 60 s di edge-bff habis), halaman menunggu katalog lalu harga dan broker MAPI (strategi bawaan memakai flow) |
| Buka lagi (file di cache browser, katalog masih di cache) | 2,36 s; tidak ada unduhan file |
| Ganti saham ke BBRI | 2,4 s jaringan; layar beku 0,97 s (arsip broker 2,2 MB gzip dibuka di jalur utama halaman) |
| Layar beku saat buka halaman | 0,83–0,87 s total, terlama 0,53 s |
| `/auth/session` per panggilan | median 240 ms (cek sesi membuka koneksi database baru) |
| Hasil backtest yang sudah ada (`/result`, 283 KB) | 343 ms |

Akar (dari kode, dikonfirmasi ukuran): (1) halaman menunggu katalog (dibangun worker dari ±845 manifest, disimpan
hanya 60 s) sebelum menggambar apa pun (`backtest/src/app.ts` `boot`); (2) halaman menunggu semua file saham yang
tampil, termasuk broker, sebelum tombol aktif; (3) file dibuka dan dicek di jalur utama halaman, bukan di pekerja latar
seperti Terminal (`src/api/live.ts`); (4) harga dan broker diminta berurutan, satu `/bundle` per jenis data.
Kelas: setiap halaman yang membaca rak (Terminal, Backtest, kelak makro/lintas aset) punya cara muat sendiri, dan
katalog dibangun ulang dari rak tiap 60 s padahal rak hanya berubah dua kali sehari.
Usulan (belum disetujui): (a) katalog berlaku sampai `state.json` `finished_at` berubah, cakupan flow ditulis publisher
di `state.json`; (b) satu pemuat data bersama Terminal dan Backtest (satu `/bundle` per saham, pekerja latar, harga
dulu lalu broker, cache yang sama, pengukur `?perf=1`); (c) pool koneksi database untuk cek sesi edge-bff. Lama Run
di worker (1 saham 5,3 s, 12 saham 13,4 s menurut uji E2E sesi backtest) di luar usulan ini.

## Screener: usulan perbaikan data dan Feature 04 dari audit (usulan 2026-10-28, menunggu keputusan)

Ditemukan oleh audit read-only EDGE Screener (laporan `verification/screener/AUDIT.md`, bagian CHANGES AWAITING APPROVAL
14.6; item PLAN.md SCREENER). Kelimanya di luar cakupan Screener, dan masing-masing butuh persetujuan dan "go" sendiri.
Audit tidak mengubah apa pun di database, Feature 04 atau Railway. Screener tidak menunggu butir-butir ini: sampai E2
selesai, Screener memakai aturan TEMPORARY P4 (d) (sel turunan harga yang jendela hitungnya melewati tanggal ex
dikosongkan dengan alasan, sahamnya ditandai).

1. **E1 — Jadwal rak lebih segar (terkait keputusan P1).**
   - Apa: menambah (atau memindah) satu publikasi rak tepat sesudah cron harga (`idx-price-cron` 10:00 UTC = 17:00 WIB,
     `.railway/railway.ts`:93), supaya Terminal, Backtest dan Screener sama-sama memuat sesi hari itu lebih awal. Jadwal
     sekarang, 07:30 dan 19:00 WIB, adalah keputusan user 2026-10-26 (T7, `apps/terminal-publisher/publisher.py`:17-18),
     jadi perubahan ini mengubah keputusan user.
   - Mengapa: tidak memperbaiki entri ERRORS. Dengan satu sumber data (P1 a), setiap hari bursa database sudah memegang
     sesi terbaru ±3 jam sebelum rak (cron harga 17:00 WIB; publikasi 19:00 WIB selesai ±20:03 WIB, ERRORS M250), jadi
     jawaban AI bisa memakai sesi yang belum tampil di Terminal, Backtest dan Screener.
   - Risiko: lebih banyak run publisher; backtest-worker membangun ulang katalognya setiap ada `finished_at` baru
     (`apps/backtest-worker/src/catalog.ts`:58-81) dan screener-worker membangun ulang snapshot-nya (±8-10 detik); satu
     jendela publisher lagi yang harus dihindari saat deploy (M250).
   - Rollback: kembalikan `TERMINAL_RUN_TIMES_WIB` dan cronSchedule terminal-publisher ke 07:30 dan 19:00 WIB.
2. **E2 — Perbaikan lapisan data untuk split dan rights yang belum disesuaikan (ERRORS D22).**
   - Apa: saat ada split, saham bonus atau rights (tercatat di `idx_event_annotation`), tarik ulang atau skalakan
     seluruh riwayat harga saham itu di `Price_Stock_Indonesia_IDX`, lalu Feature 04 menghitung ulang bagian yang
     terdampak. Sekarang `apps/idx-price-cron/price_update.py` hanya meminta 5 bar terakhir yang sudah disesuaikan split
     dan tidak pernah menulis ulang baris lama.
   - Mengapa: D22 (OPEN). Contoh: PBSA (split, ex 2026-10-14; Feature 04 2026-10-27 `rsi_14` 22,8 dan `sma_50` 706,4
     dengan close ±300) dan FORU (rights, ex 2026-09-22; close 2.560 → 176; `bb_lower_20` negatif). Audit menghitung 8
     aksi yang memengaruhi harga antara `ADJUSTED_HISTORY_BOUNDARY` (2026-09-12) dan 2026-10-27. Semua pemakai harga
     (Feature 01/04, Terminal, Backtest, Screener, jawaban AI) ikut terdistorsi; Backtest dan Screener hanya memberi
     peringatan atau mengosongkan sel.
   - Risiko: menulis ulang riwayat harga; perhitungan ulang Feature 04 atas bagian yang terdampak berakhir
     `REPAIR_REQUIRED` per saham tanpa perbaikan manual, dan alat perbaikan manual itu sekarang berhenti di IHSG (E4).
   - Rollback: belum ada; ditetapkan di rencana eksekusi D22 sebelum "go" (usulan: simpan salinan baris harga lama per
     saham sebelum ditimpa).
   - Usulan S8 dari EXEC-PRICE-GAP-0917 (2026-10-31; tidak disetujui, user: "S7 saja"):
     - run harga harian membandingkan bar tumpang tindih dengan yang tersimpan;
     - rasio tetap ≠ 1 di semua bar → saham diantre untuk tarik ulang penuh, lalu Feature 01/04 dihitung ulang penuh
       (Feature 04 butuh jalur hitung ulang penuh per saham, D26);
     - satu bar yang beda dilaporkan, tidak ditulis (M313);
     - `ADJUSTED_HISTORY_BOUNDARY` dibaca dari data.
     Sampai itu ada, aksi berikutnya (MGLV 2026-11-02, PPGL dan CBRE 2026-11-03, BMAS 2026-11-24, PRDA 2026-12-18)
     ditangani manual dengan prosedur `verification/price_gap_0917/` (S0–S6) per saham. Loader intraday sudah menolak
     seri yang skalanya berubah (`SCALE_CHANGED`) dan melaporkannya.
3. **E3 — Kembalikan `Sector` dan `Industry` di `Universe_Equity_Description` (ERRORS D23).**
   - Apa: tukar isi dua kolom itu dalam satu transaksi, lalu verifikasi terhadap `IDX_Stock_Universe`; deskripsi dua
     kolom itu di `Column_Catalog` diperiksa ikut (AGENTS.md, Metadata).
   - Mengapa: D23 (OPEN): kolomnya tertukar (ADRO: Sector `Coal`, Industry `Energy`). Audit menghitung 841 dari 844
     baris berbeda dari `IDX_Stock_Universe`; 3 lainnya `Undefined` di kedua tabel
     (`verification/screener/evidence/fundamentals_universe/ued.txt`; AUDIT.md §7.5 mengoreksi angka D23). Perbaikan
     D01 (2026-09-12) hanya membetulkan `IDX_Stock_Universe`. Screener tidak membaca tabel ini.
   - Risiko: hasil pembaca tabel itu berubah, terutama AI backend yang memuatnya di daftar tabelnya
     (`apps/market-ai-backend/app/tools.py`).
   - Rollback: tukar lagi dalam satu transaksi.
4. **E4 — Isi harga 17–18 Sep 2026 bersama perbaikan Feature 04, dan alat perbaikan yang tidak berhenti di IHSG.**
   - Apa: (a) isi harga 2026-09-17/18 (EXEC.md EXEC-TERMINAL-1026B F3, ditunda user "nanti saja") hanya bersama rencana
     perbaikan Feature 04 yang terjadwal: `backfill.py`, lalu `bootstrap_states.py` per saham, lalu antrean ulang,
     dengan worker dijeda (`apps/feature-04-worker/README.md`); (b) `features/feature04/backfill.py` dan
     `apps/feature-04-worker/bootstrap_states.py` melewati ticker indeks lewat fungsi yang sudah ada,
     `public.is_universe_index()` (migrasi `20261025_011`), bukan daftar nama.
   - Mengapa: ERRORS M238 (OPEN, harga dua tanggal itu hilang) dan dua temuan Feature 04 dari audit yang dicatat di
     ERRORS pada Phase 0 (AUDIT.md §7.5 butir 6 dan 7; id ERRORS-nya ditetapkan saat dicatat). F3 menyebut "Feature 04
     ikut dihitung ulang lewat jalur normal", tetapi kode tidak bisa: setiap baris yang disisipkan menandai 2026-09-17
     kotor dan menghapus checkpoint pada atau sesudah tanggal itu; worker butuh checkpoint 2026-09-16 dan sisa paling
     banyak 5 baris, padahal sisanya ±28 baris (checkpoint live 2026-10-15..10-27), jadi ±840 saham berakhir
     `REPAIR_REQUIRED` (`verification/screener/audit/verify_feature04.json`). Perbaikannya manual, dan kedua alat
     berhenti di IHSG: `backfill.py` mengambil semua ticker harga termasuk IHSG (:146-151), trigger
     `stock_feature_index_guard` menolak baris IHSG, dan run `--write` berhenti di kegagalan pertama (:158-171);
     `bootstrap_states.py` memasukkan IHSG sebagai saham (:100-118) dan gagal "Shadow row-count mismatch" (:72-76), juga
     saat dry-run, kecuali dijalankan per `--ticker`.
   - Risiko: Feature 04 tidak tersedia untuk saham terdampak sampai diperbaiki (jawaban AI dan pembaca Feature 04 lain).
   - Rollback: menurut runbook Feature 04 (`apps/feature-04-worker/README.md`).
5. **E5 — Kepadatan heap Feature 04 (4,36 baris per halaman).**
   - Apa: tidak menjalankan `VACUUM FULL` sekarang. Perbaikan umum di lapisan pemiliknya: prosedur penulisan ulang
     massal (tabel baru lalu ditukar, atau penulisan ulang bertahap dengan `VACUUM` di antara batch) untuk kenaikan
     VERSION Feature 04 berikutnya, refresh Feature 01 dan refresh fitur broker. `VACUUM FULL` atau `pg_repack` tetap
     pilihan bila scan banyak hari perlu dipercepat.
   - Mengapa: temuan Feature 04 dari audit (AUDIT.md §7.5 butir 8; id ERRORS-nya ditetapkan saat dicatat di Phase 0).
     Fakta live (pgweb, dibaca ulang 2026-10-28): `relpages` 317.373 untuk 1.383.577 baris (heap 2.479 MB), lebar
     rata-rata 359 B, padahal ±21 baris muat per halaman; `n_dead_tup` hanya 4.775, autovacuum terakhir 2026-10-11.
     Dugaan, belum terverifikasi: ruang kosong sisa penulisan ulang seluruh tabel 2026-10-11 (`n_tup_upd` 9,36 juta
     dibanding 1,39 juta insert), sudah di-vacuum dan bisa dipakai lagi; cek: `pg_stat_user_tables`, `relpages`
     dibanding `reltuples` × lebar. Scan tanggal terakhir lambat karena baris tersusun per ticker (±1 baris per
     halaman), dan `VACUUM FULL` tidak mengubahnya.
   - Risiko: `VACUUM FULL` mengunci tabel 2,5 GB secara eksklusif selama berjalan (worker dan pembaca Feature 04
     tertahan) dan butuh ruang disk sementara sebesar tabel.
   - Rollback: tidak berlaku: isi data tidak berubah.

## Screener dan EXEC-MU-RUNTIME: sisa terbuka setelah Phase 1 (2026-10-29, usulan, menunggu keputusan)

Ditemukan saat build dan tinjauan Phase 1 (log build di sesi; entri ERRORS M278, M279, M298-M300). Tidak satu pun
memblokir deploy Phase 1 ke dev.
- **S1 CI untuk pemeriksaan Screener.** Repositori hanya punya `.github/workflows/database-schema-docs.yml`; tidak ada CI yang
  menjalankan `npm run registry:check`, vitest Screener, tes worker atau tripwire Backtest. Penjaga cost_class (M300) dan
  tripwire hanya berlaku bila dijalankan lokal. Usulan: satu workflow per PR untuk paket yang berubah.
- **S2 Kerja di dalam built-in tidak terhitung (M279, terbuka).** Kernel yang memindahkan loop jendelanya ke built-in
  (`Math.max(...slice)`) terukur O(N) dan kehilangan cap; penjaga M300 hanya menangkap parameter yang turun kelas
  terhadap registry yang di-commit, bukan parameter baru atau yang diganti nama. Pilihan: aturan tinjauan (sekarang) atau
  instrumentasi probe.
- **S3 File opsional untuk Phase 2.** Urutan "worker dulu" di onboarding bertentangan dengan aturan refresh 2 (file yang
  dibaca worker harus sudah ada di indeks publisher). File flow Phase 2 butuh aturan file opsional dulu.
- **S4 Skrip typecheck worker.** `apps/screener-worker` tidak punya skrip typecheck ketat (M266 kelas terbuka).
- **S5 Cache review saved item di edge-bff** dikunci (definisi, versi) dan tidak berubah saat advance; aman di Phase 1, perlu
  diperiksa saat file opsional ada.
- **S6 `verification/backtest/e2e_dev.py`** belum diperiksa untuk kebocoran kredensial lewat pesan error Playwright (M293).

## Run lambat `edge_f9a9164a` (2026-10-29, usulan menunggu keputusan)

Bukti (log orc, read-only): 240 s total, 228 s di panggilan model (95%); data dan sandbox ±8 s. Dua panggilan memakan
187 s: iterasi 1 57 s (2.620 token penalaran, token pertama 28 s, 68.675 token input tanpa cache) dan iterasi 3 130 s
(6.209 token penalaran dari 7.493 output). Semua panggilan di Relace, 48–58 token/s pada panggilan panjang (run
`edge_8233fa7f` di Cohere: 77 token/s).
1. **Kecepatan penyedia (dugaan, satu run):** gabung dengan cek biaya C1 di atas: dari log orc beberapa hari, per
   penyedia × model, median `output_tokens_per_second` dan porsi cache 0. Perubahan preferensi penyedia perlu persetujuan.
2. **Penalaran pada aturan format:** penalaran iterasi 3 banyak membahas aturan satuan, rujukan nilai dan apakah tanggal
   boleh diketik, lalu kode ditulis dua kali (draf di penalaran, lalu argumen). Usulan ukur dulu: hitung porsi penalaran
   yang menyebut aturan format di 20 run terakhir sebelum mengubah prompt.
   **Diukur 2026-10-29** (user: "silakan dilakukan pengecekan dulu"; `verification/reasoning_format_share/`): 26 run,
   156 panggilan, 166.581 token penalaran (2026-10-25..10-29). Aturan format ±18,6%: menulis draf rujukan `{{…}}` 6,5%,
   menimbang aturan 12,1% (bagian jawaban 30%, satuan/persen 27%, rujukan/angka diketik 24%, gerbang 13%, instruksi
   tabel 6%). Panggilan jawaban akhir 36%, panggilan lain 15%. Rata-rata ±1.200 token per run (±20 s pada 55 token/s).
   Klasifikasi kata kunci, kira-kira batas bawah. Kesimpulan: nyata tetapi bukan penyebab utama run lambat; sisanya
   keputusan analisis (periode, tabel, metode). Bila dikerjakan, sasaran pertama: satuan/persen yang bisa diturunkan
   backend dari katalog (model menimbang "apakah ini sudah persen?").
3. Cacat kecil di run yang sama: ERRORS M304 (complete otomatis) dan M305 (tabel ditolak karena huruf besar-kecil).

## Flow indicators: keputusan yang masih terbuka (EXEC-TERMINAL-FLOW-IND, 2026-10-30; menunggu keputusan user)

Ditemukan oleh Reviewer A dan B. Angka di bawah dibaca langsung dari modul dan data dev.

1. **FL19/FL20: harga pokok saat inventori model negatif (Reviewer A, A2).**
   - Spreadsheet: `Indicator_SPECS_reviewed` L27 hanya menulis kasus "net add > 0". `Parameter_Terminal` D11 menulis
     inventori awal 0, dan harga kosong bila inventori ≤ 0.
   - Modul (`FORMULAS.md`, FL19): pembelian yang mengangkat inventori dari ≤ 0 hanya menghitung bagian di atas 0.
   - Tiga pilihan, dengan contoh BBCA (anchor 2026-08-03, Top 3) pada 2026-10-23:
     - (a) modul sekarang: 5.636,58;
     - (b) teks spreadsheet apa adanya: 6.196,87;
     - (c) inventori tidak pernah di bawah 0: 5.674,39.
   - Usulan: (a), dengan teks spreadsheet dilengkapi.
   - **DIPUTUSKAN user 2026-10-30: "1 pakai A".** Aturan modul yang sudah live tetap berlaku (`FORMULAS.md` FL19): bila
     inventori ≤ 0, pembelian hanya dihitung untuk bagian yang mengangkat inventori di atas 0. Kode tidak berubah.
2. **FL36/FL37: cakupan default (A3).**
   - `Parameter_Terminal` menulis Top-N cohort.
   - `Indikator_baru_dari_Screener` H14/H15 dan `Screener_ke_Chart` F6/F8 menulis "Semua broker" (Foreign), yaitu metrik
     Screener fpart/fsurprise.
   - Registry mengikuti `Parameter_Terminal`.
   - Contoh FL37 TLKM 2026-10-23: 84,0 (Top 3) lawan 0,8 (semua broker).
   - **DIPUTUSKAN user 2026-10-30: "2A pakai top 3".** Default FL36/FL37 tetap Top-N cohort, Top 3, Foreign, seperti
     `Parameter_Terminal` dan registry yang sudah live. Kode tidak berubah. "Semua broker" di sheet Screener berlaku
     untuk metrik Screener fpart/fsurprise sendiri, bukan default indikator Terminal.
3. **Pengelompokan menu (Reviewer B, B7).** "Flow · Other" berisi 8 indikator yang tidak saling terkait:
   - FL09, FL27, FL28, FL29, FL30, FL31, FL32, FL33 (lihat registry).

   FL12 dan FL35 (Net Buy Persistence) ada di "Net Flow". Perlu dikonfirmasi, atau keluarga baru untuk spreadsheet.
4. **Teks spreadsheet yang tertinggal (A6):**
   - `Keputusan` baris 20 masih menyebut FL01 "Average Lot per Transaction". Pola nama keluarga dari baris 36 dipakai:
     "Transaction Size · Lot".
   - Baris 8 dan `Indikator_baru` H3 masih Top 5 (sekarang Top 3).
5. **Celah harga 17–18 September 2026 (M238).** Setiap jendela Flow yang melintasinya mundur dua sesi. Perbaikannya
   pengisian harga F3, yang ditunda user ("nanti saja").

## VOLUME-80 — volume Postgres 80% sesudah backfill intraday (temuan 2026-11-01; volume diperbesar ke 100 GB 2026-11-01, RAILWAY_CHANGELOG)

- **Fakta (Railway GraphQL `volumes` dan `metrics`, 2026-11-01 06:00 UTC):**
  - `postgres-volume` terpakai 59.971 dari 75.000 MB (80%, ambang alert 80%); database 53 GB.
  - Disk naik 47,1 → 60,0 GB pada 2026-10-31: 12:00–13:00 UTC bar intraday plus perbaikan harga, Feature 01 dan
    Feature 04; 15:00–16:00 UTC backfill fitur intraday.
- **Pertumbuhan:** perkiraan ±12 GB per tahun (bar intraday ±2,3 GB, fitur intraday ±10 GB; keputusan D1 = A). Sisa
  15 GB cukup untuk sekitar satu tahun.
- **Pilihan:**
  - perbesar volume (`allowOnlineResize` sudah aktif);
  - retensi fitur 5m/15m;
  - merapikan ruang kosong Feature 04 harian (±1,9 GB, `VACUUM FULL` mengunci tabel).
- **Keputusan user 2026-11-01:** "coba kita expand dulu ke 100 giga".
  - Dikerjakan 06:10 UTC: 60% terpakai, sisa sekitar 40 GB, cukup untuk sekitar 3 tahun pada laju sekarang.
  - Retensi dan merapikan ruang kosong tetap usulan.

## SCREENER-FLOW-CANDLES — dipindah ke EXEC.md (2026-11-07)

Usulan ini disetujui sebagai rencana (user 2026-11-07: "2A ... Jangan jalankan. Masukan exec.") dan kini ada di
`EXEC.md` EXEC-SCREENER-FLOW-CANDLES.

## Screener: indikator flow khusus Terminal (dicatat 2026-11-08)

- User 2026-11-08 memilih "A": FL49–FL52 dan garis rata-rata FL14 hanya di Terminal (`terminal_only` di
  `flowRegistry.json`). Bila nanti ingin di Screener: FL50 dan rata-rata FL14 berjenis K (persen/kontinu); FL49 (nama
  kuadran) butuh jenis nilai baru yang hanya "sama dengan / tidak sama dengan"; FL51 (kotak per periode) dan FL52 (ikut
  daftar panel kanan) bukan satu nilai per sesi. Perlu keputusan user dan QA Screener.

## PUBLISH-PER-TABLE — publisher menunggu per tabel yang ia baca, bukan per putaran Stockbit (usulan 2026-11-09, user: "Yasudah masukin future plan saja")

**Fakta (dicek di kode 2026-11-09):**
- Storage diisi hanya oleh `apps/terminal-publisher/publisher.py`, dari 12 tabel. Dari yang ditulis stockbit-updater
  hanya tiga yang dibaca: `Feature_05_Foreign_Domestic_Broker_Detail`, `Feature_05_Foreign_Domestic_Broker_Detail_INDEX`,
  `idx_event_annotation`. Feature 02/03/06, tabel INDEX lain, daftar indeks/grup dan `Database_Table_Status` tidak.
- Sinyal ke publisher dikirim sekali, di akhir putaran (`apps/telegram-monitor/telegram_monitor.py` `publish_changed`),
  dan publisher menunggu selama ada putaran RUNNING (`loaders_writing`). Putaran `5e252779` (2026-11-09): Feature 05
  siap 19:41 WIB, putaran selesai 20:32 WIB, jadi broker saham tertunda sekitar 50 menit.
- Cron harga, obligasi dan intraday sudah memakai kunci tulis bersama (`WRITE_LOCK`) dan sinyal sesudah commit; hanya
  stockbit-updater memakai status RUNNING (ERRORS M413).

**Usulan:**
1. stockbit-updater memegang `WRITE_LOCK` (shared) hanya selama menulis tabel yang dibaca publisher, dan mengirim
   `Terminal_Publish_Request` setelah tiap tabel itu commit (Feature 05, Feature 05 INDEX, event).
2. Publisher tidak lagi membaca status RUNNING; penahannya hanya kunci tulis (lepas sendiri bila proses mati).
   `ROUNDS_RUNNING_SQL` dan `ROUND_STALE_MINUTES` (EXEC-ROUND-HEARTBEAT nomor 3) dihapus.
3. Tes mencocokkan tabel yang dibaca publisher dengan tabel yang dikunci pengisi data, agar tabel baru (lintas aset,
   makro) tidak terlewat.

**Akibat:** broker saham sekitar 10 menit setelah putaran mulai, IHSG sekitar 45 menit, event sekitar 60 menit;
publisher jalan 2–3 kali per putaran (hanya yang berubah). Bila putaran gagal di langkah INDEX, broker saham sudah
terbit dan IHSG menunggu putaran berikutnya.

**Status:** usulan, belum disetujui untuk dieksekusi.

## GEN-CHECK — dipindah ke EXEC.md (2026-11-14)

Diputuskan user 2026-11-14 ("1. B / 2. A"): lihat `EXEC.md`, EXEC-GEN-CHECK.

## RESTART-GUARD — restart Postgres tidak boleh memotong job yang sedang berjalan (ERRORS M443, M445; usulan 2026-11-16, DITOLAK: known error)

**Keputusan user, 2026-11-16:** "Ya udah, masukin aja ke known error. Tidak usah diperbaiki." Rencana di bawah disimpan
sebagai usulan bila suatu saat diperlukan.

**Kata user, 2026-11-16:** "M443 berkaitan dengan apa ya? kalau seandainya sedang ada job entah itu mengupdate row atau
apapun itu, maka bisa di restart Postgres-nya karena tidak melihat job tersebut?", lalu "buatkan rencana eksekusinya ya."

**Fakta (kode `main` 6fcc17c6 dan dev, dibaca 2026-11-16):**
- Pemeriksa (`scripts/restart_postgres.py:299-303`) hanya menghitung koneksi berstatus `active` pada satu detik; cron
  mengulang cek tiap 5 menit sampai 60 menit (`:428-435`) lalu restart begitu sekali saja tidak ada yang `active`.
  Koneksi yang sedang jeda di antara perintah (`idle`) atau transaksi terbuka (`idle in transaction`) tidak dihitung (M443).
- Jalur tangan (agen, dan restart otomatis di akhir `scripts/onboarding/run_job.sh:71-76`) memakai akun `pgweb`, yang
  tidak punya `pg_read_all_stats`: status koneksi akun lain kosong (2026-11-15 11:07 UTC, sesi `index-entities-backfill`
  tampil tanpa status), jadi perintah job lain yang sedang berjalan pun tidak terhitung (M445). Cron memakai
  `${{Postgres.DATABASE_URL}}` (akun utama) dan bisa melihat semuanya.
- Sinyal "sedang menulis" yang sudah ada: loader harga/intraday/obligasi memegang `pg_advisory_lock_shared` kunci
  `terminal_publish_write`, publisher memegang `terminal_publish_run` (`apps/terminal-publisher/publisher.py:433-442`),
  ronde stockbit-updater punya baris RUNNING dengan detak < 10 menit (`apps/stockbit-updater/updater.py:63-65`). Job di
  orc-test-runner dan pengisian fitur tidak punya sinyal apa pun.

**Rencana (setiap langkah dicek sebelum lanjut):**
1. Ukur dulu (hanya baca, 1-2 hari): job kecil merekam tiap 5 menit status koneksi per `application_name` (tanpa isi
   perintah), terutama `idle in transaction` dan umurnya, supaya aturan baru tidak menahan restart karena koneksi
   layanan biasa (edge-bff, Governor, publisher). Hasil menentukan batas umur di langkah 3.
2. Migrasi: fungsi `public.restart_guard_sessions()` (SECURITY DEFINER milik pemilik database, hanya baca) yang
   mengembalikan per koneksi klien: `application_name`, status, umur transaksi, umur status, dan apakah memegang salah
   satu kunci job; tanpa isi perintah. GRANT EXECUTE ke `pgweb` dan peran cron. Jalur tangan dan cron memakai fungsi yang
   sama, jadi keduanya melihat hal yang sama (M445 selesai tanpa memberi `pgweb` hak baca semua statistik).
3. Pemeriksa (`restart_postgres.py checks()`), menolak restart (soft: cron menunggu seperti sekarang) bila:
   (a) ada perintah `active` (seperti sekarang, kini terlihat dari semua akun);
   (b) ada transaksi terbuka (`idle in transaction`) lebih tua dari batas langkah 1;
   (c) ada yang memegang kunci job: kunci baru `long_job` (shared) ditambah kunci yang sudah ada
       (`terminal_publish_write`, `terminal_publish_run`), atau ronde broker hidup.
   Pesan penolakan menyebut koneksi dan jam mulainya, mis. "job orc-test-runner index-entities-backfill sejak 13:58 UTC".
4. Kunci `long_job` dipasang tanpa mengubah tiap job satu per satu:
   - orc-test-runner: pembungkus di `scripts/onboarding/Dockerfile` dan `Dockerfile.l2` memegang kunci selama `job.py`
     berjalan (satu proses kecil dengan `DATABASE_URL` yang sama), jadi semua job runner tercakup;
   - `scripts/backfill_index_entities.py` dan `backfill_index_features.py` (dipanggil ronde dan job) memegangnya saat
     menulis; ronde stockbit-updater sudah tercakup oleh detaknya.
   Kunci dilepas sendiri saat koneksi putus, jadi tidak ada kunci yang tertinggal bila job mati.
5. Uji: tes unit `scripts/tests/test_restart_postgres.py` (tiap aturan menolak, pesan menyebut koneksi; job selesai ->
   restart jalan), uji lokal fungsi SQL dan pembungkus Dockerfile; uji di dev: job runner kecil yang tidur 3 menit sambil
   memegang kunci, lalu `restart_postgres.py` (check) harus menolak dengan namanya, dan sesudah job selesai menerima.
6. Deploy (dengan go): migrasi DRYRUN lalu APPLY; `apps/postgres-memory-cron/deploy.sh`; stockbit-updater `deploy.sh`
   (skrip INDEX); berkas runner berlaku untuk job berikutnya. Dokumen: `apps/postgres-memory-cron/README.md`, AGENTS.md
   bagian Postgres memory, `DATABASE_CATALOG`/`Table_Catalog.related_functions`, ERRORS M443/M445, changelog.

**Akibat yang perlu diketahui:** pada hari ada job panjang, restart terjadwal 09:45/20:45 WIB tertunda paling lama 60
menit lalu dibatalkan untuk jadwal itu (pesan Telegram ⚠️ menyebut job-nya); job besar tetap me-restart sendiri sesudah
selesai (`large_write`). Tidak ada perubahan pada batas memori atau jam restart.

**Perkiraan:** langkah 1 satu sampai dua hari (pasif); langkah 2-5 sekitar setengah hari kerja; langkah 6 sekitar 1 jam.

## BROKER-PICKER-LATER — dikerjakan 2026-12-08 (UD165)

Dua pilihan yang sempat ditunda (baris kelas di kotak Chosen Leaderboard; tombol Domestic/Foreign abu-abu di Broker P&L)
dikerjakan atas permintaan user 2026-12-08 ("Both itu dikerjakan juga dong. di run sekarang. Sblm deploy ke beta ya."):
`7ea5a64e` dan `05c484fc`, di branch, belum di-deploy. Register EXEC.md UD165.

## UI-CONSISTENCY — keputusan user 2026-12-12 dipindah ke PLAN.md UI-CONSISTENCY (usulan 2026-12-11, UD205)

Permintaan user 2026-12-11: "banyak di antara modul-modul yang in terms of how we display the interaction, itu tidak
konsisten antara satu dengan yang lain ... boleh propose bagaimana caranya kita merubah atau memastikan semua desain
konsisten. Mungkin kamu boleh mapping terlebih dahulu, and then I'll decide mana yang bisa dijadikan patokan sebelum kita
exercise it ke seluruh sub-panel, panel, tab yang ada di setiap modul." Dan: "Cuma mengambil screenshot ... you miss
something ... Ada interaksi". Peta dibuat dari kode 10 modul dan dari beta admin (`edge-bff` dev, Playwright, hanya aksi
baca: sort diklik 3 kali, expand dibuka, chart di-hover dan diklik, dropdown dibuka; 10 modul, 13 tab). Halaman peta
dengan screenshot dikirim di chat (scratchpad, berisi data nyata, tidak masuk Git).

**Akar masalah (terverifikasi di kode):** komponen bersama ada (`apps/edge-bff/shared/table-sort.ts`, `chart-zoom.ts`,
`issuer-logos.ts`, `company-name.ts`), tetapi tiap modul menulis versinya sendiri dan tidak ada tes yang menolaknya:
`table-sort.ts` hanya diimpor `terminal/src/app/instRetail.ts`; Leaderboard menyalin aturannya (`leaderboard/src/model.ts`);
Sector, Radar, Watchlist, Corporate Actions, Broker P&L, Screener dan Backtest punya kode sort sendiri; Terminal tidak
memakai `issuer-logos.ts`; setiap modul punya fungsi format angka sendiri.

**Varian yang ditemukan (beta, 2026-12-11):**
1. Sort: 6 gaya ikon (▼/▲ + angka urutan: Leaderboard, Terminal IR, standar T9; ▼/▲ tanpa angka: Broker P&L; ↓/↑ setelah
   label: Sector; ↓ sebelum label: Corporate Actions, Watchlist; ⇅ samar + panah SVG: Screener; ↓/↑ + superscript:
   Radar), 3 perilaku (multi; single kembali ke default; single tanpa kembali).
2. Ticker: logo + ticker + nama di bawah (Broker P&L, Corporate Actions, Radar); ticker + nama tanpa logo (Leaderboard);
   sebaris (Watchlist Table); kolom Company terpisah (Screener); ticker saja (Sector, Overview, Terminal); logo 16-36 px.
3. Klik titik chart: pilih + baris tertaut (C6: Broker P&L depth, Terminal F×D window); pin sektor (Sector); popover
   "Open in Terminal" (Sector quadrant, Overview treemap); pilihan tanpa tanda terlihat (Leaderboard scatter); langsung ke
   Terminal (Overview Top Movers); tidak ada (Terminal panel F×D, Stats, Backtest SVG).
4. Jendela expand: modal geser + resize (Sector 1280 px); modal tetap 1400×860 (Leaderboard); modal geser 1240×780 dan
   layar penuh (Broker P&L); mengambang dengan pin (Terminal, Esc tidak menutup); mode fokus (Backtest).
5. Tooltip 8 gaya; 6. tombol segmen terpilih 3 gaya; 7. format: Backtest id-ID, Radar minus ASCII sebagian, "<0.1%" vs
   "0.00%", Top Movers naik = biru tua; 8. tinggi baris 20-48 px, 7+ class baris terpilih; 9. kosong/memuat 4 gaya;
   10. legend statis vs bisa diklik.

**Usulan (setelah user memilih acuan per dimensi):** keputusan ditulis ke `UI_TABLES_LAYOUT.md`, `CHART_INTERACTIONS.md`
dan design system; satu komponen bersama per dimensi di `apps/edge-bff/shared/` (header sort, sel ticker Lengkap/Ringkas,
jendela, tooltip, format angka, state kosong/memuat); tes penjaga yang gagal bila sebuah modul menulis versinya sendiri
(seperti `tests/test_storage_registry.py`); migrasi per modul dengan cek tampilan terukur dan batas PAGE_PERFORMANCE.md.
Usulan acuan per dimensi dan pertanyaannya: register EXEC.md UD205.

## EDGE-ALGO-FLOW — mode "EDGE algo" di Flow Timeline (usulan 2026-12-15, menunggu keputusan UD274-UD276)

Diputuskan dan dibangun 2026-12-15: eksekusinya di `EXEC.md` EXEC-EDGE-ALGO-FLOW (penerapan migrasi, deploy dan uji besar
menunggu go user); bagian ini tetap sebagai catatan usulan dan kajiannya.

Permintaan user 2026-12-15: "Sekarang kamu lihat how broker inventory works. Secara spesifik, apa yang menentukan sebuah
line broker inventory harus ada di sana. Arahnya adalah flow timeline akan dibuatkan satu toggle, di mana default seperti
sekarang, dan apabila menggunakan edge algo, yang mana flow timeline akan diusahakan sedemikian rupa mengikuti harga
saham. Arahnya ada dua. Kita mau tahu apakah ada divergence, which is ketika harga turun, tapi flow timeline yang
sebelumnya berkorelasi positif dengan harga saham, dia berkorelasi negatif, artinya dia sudah mulai membeli. Sebelumnya
ini tidak mungkin karena kita cuma bisa menggrup berdasarkan investor type dan broker level. Tapi karena sekarang kita
sudah bisa turun ke broker level, di breakdown each of the investor type, this should be possible. Coba kamu assess dan
minta advice stronger model bagaimana kita bisa membuat algo ini sedemikian rupa. This one part of algo, coba kamu
propose minimum 5 algo untuk kita apply di flow timeline. 6 stronger model for advice. You are feel free to read the
database, not write." Tambahan user hari yang sama: "By the way, setiap flow timeline pasti akan memiliki kombinasi
broker inventory dan investor type yang berbeda untuk setiap brokernya. Algo ini sifatnya prosedur, atau kalau bisa
dibuatkan perhitungan terlebih dahulu di database, it's okay untuk diupdate secara berkala untuk setiap ticker
sahamnya." dan "Ini adalah pekerjaan terpisah."

**Cara kerja sekarang (dibaca dari kode 2026-12-15).** Flow Timeline (`apps/edge-bff/terminal/src/app/flow.ts`
`recomputeFlow`) menjumlahkan net value kombinasi broker x tipe investor x papan yang dipilih filter (bawaan: semua broker,
semua papan, Foreign), batang per sesi dan garis kumulatif dari candle pertama yang terlihat. Broker Inventory
(`calc/invPick.ts`, dipakai panel kanan, FL23, FL52 dan FL23 point-in-time Backtest) memilih atas sesi yang terlihat di
chart: kolam 20 broker dengan gross terbesar, Corr. Broker P&L tiap broker (Pearson return close terhadap net broker /
nilai transaksi, minimal 20 sesi), 3 penggerak (Corr. positif tertinggi yang net beli), 2 penjual (net jual terbesar),
pengisi dari net pembeli berikutnya, paling banyak 5; daftar tumbuh sampai 7 (panel, FL23) atau 10 (FL52) saat chart
digeser (`data/invPick.ts` `growList`). Aturan itu sudah memakai "ikut harga", tetapi per broker (sisi Foreign dan
Domestic dijumlah) dan atas periode yang terlihat.

**Kajian 2026-12-15 (hanya baca database; angka dihasilkan para penasihat, diuji oleh pembuatnya saja).** Data:
`Feature_05_Foreign_Domestic_Broker_Detail` papan Regular, 20 saham likuid 2022-01 sampai 2026-12-11 (126-174 anggota
broker x tipe per saham), ditambah 7 saham tipis yang dibaca dua penasihat. Enam penasihat (Opus), masing-masing satu
sudut pandang: ekonometrika, mikrostruktur BEI, statistical learning, metodologi uji, produk Terminal, skeptis. Skrip dan
data di scratchpad sesi (data pasar nyata, tidak masuk Git).
- Identitas data: net semua anggota setiap sesi berjumlah 0 (diperiksa: sisa terbesar 1,7e-16 dari nilai transaksi). Jadi
  kelompok yang "ikut harga" selalu punya cermin persis pada anggota lainnya; "mereka membeli saat harga turun" sama
  artinya dengan "sisanya menjual lebih keras".
- Garis "ikut harga" bisa dibuat dan bertahan di luar sampel bila anggotanya dipilih hanya dari data sebelum tanggalnya
  (point-in-time, anggota disambung per tanggal): korelasi harian dengan return sekitar +0,40 sampai +0,46, anggota acak
  sekitar 0, All Foreign +0,31 sampai +0,41. Menang terhadap All Foreign di 18 dari 20 saham pada aturan terbaik (15-20
  anggota teratas Corr. dari kolam 40 anggota teraktif, jendela 120-250 sesi, dengan histeresis); paling berguna di saham
  yang asingnya lemah. Selisih "pengikut minus penyerap" mengikuti harga paling baik (+0,42 sampai +0,53).
- Itu adalah dampak harga di hari yang sama, bukan ramalan: korelasi dengan return hari berikutnya sekitar +0,02, dan
  kelompok yang dipilih karena "meramal" 5 sesi ke depan memberi -0,006 di luar sampel (sama dengan acak).
- Peran anggota jelas: sisi Foreign broker Institutional-heavy searah harga (+0,25, positif di 20 dari 20 saham); sisi
  Domestic broker Retail-heavy berlawanan (-0,32, negatif di 20 dari 20).
- Memecah broker per tipe investor tidak menambah kemiripan dengan harga (rata-rata +0,40 per anggota dan +0,40 per
  broker, 20 saham); nilainya ada pada peran dan pada perubahan perilaku per anggota.
- Memilih anggota atas periode yang terlihat (cara Broker Inventory) membuat garis mirip harga karena pilihannya sendiri:
  pada harga yang diacak pun korelasinya +0,15 sampai +0,41. Divergensi yang terlihat dengan cara itu adalah hindsight dan
  berubah bila chart di-zoom.
- "Korelasi berbalik negatif" dalam 20 sesi terjadi kira-kira sesering kebetulan (5,6-6% sesi, sedangkan kebisingan
  sampel saja memberi 5-7,5%).
- Divergensi sebagai sinyal beli belum terbukti. Versi sederhana (kelompok pengikut net beli saat harga turun) justru
  diikuti return 20 sesi yang lebih buruk dari harga turun biasa (sekitar -1% sampai -2%, beberapa penasihat), terpusat di
  minggu crash atau hari batas bawah. Satu aturan per anggota (A5 di bawah) mengalahkan placebo (+5,25%, n=23, t 1,9)
  tetapi rapuh. Daya uji 20 saham hanya cukup untuk melihat efek di atas 2-3% per 20 sesi.
- Syarat data: return harus dari harga yang disesuaikan aksi korporasi (diperiksa: ADRO 3.670 lalu 2.760 lalu 2.080 pada
  2024-11-26 sampai 2024-11-29, periode dividen khusus, terbaca sebagai "akumulasi" palsu); hari ARA/ARB dikeluarkan atau
  ditandai; minimal 120 sesi; saham dengan banyak hari tanpa perubahan harga (GOTO, DEWA, SIDO 23-30%) diberi gerbang.

**Algoritma yang diusulkan** (semua point-in-time: nilai sesi t hanya membaca data sampai t; papan Regular):

| No | Nama | Apa yang ditampilkan | Bukti sejauh ini |
|---|---|---|---|
| A1 | Garis Pengikut Harga | 15-20 anggota broker x tipe dengan Corr. tertinggi (kolam 40 teraktif, jendela 120-250 sesi, dipilih ulang berkala dengan histeresis, disambung per tanggal); batang dan garis kumulatif seperti Default; popover "siapa dan kenapa" | kuat untuk mengikuti harga |
| A2 | Dua Kubu | garis pengikut dan garis penyerap (Corr. terendah, kebanyakan Domestic retail-heavy), atau selisihnya | paling mirip harga; menjawab "siapa menjual ke siapa" |
| A3 | Aliran di Luar Harga | garis "yang dijelaskan harga" (a + b x return, dari jendela pemilihan) di samping aliran nyata; celahnya dihitung z 10 sesi; penanda saat harga turun dan celah besar | netral sampai negatif; hanya deskripsi |
| A4 | Pemutusan Korelasi | uji Fisher-z: korelasi 20 sesi terakhir dibanding 60 sesi sebelumnya, anggota dipilih di luar kedua jendela; bentuk teruji dari permintaan literal | jarang (8-42 kejadian), sedikit positif, tidak signifikan |
| A5 | Pengubah Gaya per Anggota | anggota yang biasanya searah harga (Corr. panjang >= 0,15) kini membeli saat harga turun (Corr. 20 sesi <= -0,10, net beli, satu arah >= 10%); penanda saat harga turun 1 sigma dan net mereka >= 2% nilai transaksi | satu-satunya yang mengalahkan placebo, rapuh |
| A6 | Pembeli di Bawah Modal | anggota yang tetap membeli di bawah harga rata-rata belinya sendiri saat harga turun; modal mereka di chart harga | lemah, arah yang diharapkan |
| A7 | Divergensi Lembah | harga membuat lembah lebih rendah, kelompok pengikut net beli di antara dua lembah (cara chartist) | +1,2%, tidak signifikan |

Ditolak oleh uji: kelompok "peramal" (lead-lag), konsentrasi pembeli atau penyerapan banyak penjual (arah terbalik), basket
optimasi (lasso, greedy, PCA: kalah di luar sampel), versi sederhana sebagai sinyal beli.

**Tabel per saham (masukan user).** Semua kecuali pilihan atas periode yang terlihat cocok: simpan "siapa" (anggota per
saham dengan `valid_from`, Corr., peringkat, a, b, simpangan sisa, versi aturan; sekitar 0,5-1,3 juta baris untuk 950
saham sejak 2016), opsional nilai harian (sekitar 2,5 juta baris). Diperbarui setiap hari sesudah data broker masuk,
hanya menambah baris; koreksi data lama menghitung ulang saham itu dengan versi baru. Browser hanya menjumlahkan
kombinasi yang sudah ia muat. Uji look-ahead: hitung ulang pada data yang dipotong di t dan bandingkan baris t.

**Uji besar sebelum penanda menjadi sinyal** (protokol penasihat 4): definisi dan kriteria ditulis dulu; anggota hanya
dari data lalu; masuk di t+1, disesuaikan pasar; kejadian tidak tumpang tindih; dibanding harga-turun saja; 200 placebo
anggota acak setara aktivitas; CI per bulan; per saham dan per paruh waktu; koreksi Holm; konfirmasi sekali pada saham
yang tidak dipakai menyusun aturan. Uji ini membaca seluruh `Feature_05` (sekitar 47 juta baris, 10 GB): pekerjaan besar
menurut AGENTS.md (job yang dideklarasikan, cache Postgres dibuang sesudahnya).

**Pertanyaan ke user:** UD274 (di mana perhitungannya), UD275 (bangun dulu atau uji dulu), UD276 (apa yang digambar);
register EXEC.md.

**Arahan user 2026-12-15 (sesudah usulan):** "a1-a3 + a5 / ini akan menambah line flow timeline. ada toggle mau tambah
edge algo atau tidak, jika toggle on maka ada opsi ke 4 tersebut. ini masih draft, saya perlu liat dulu how it looks like
on front end linenya gimana", lalu bertanya "ini sifatnya auto atau gimana? misal, kalkulasi hanya di hitung saat chart
dilihat?", "bagaimana pop up box ketika user mau liat detailnya? sama spt pop up broker inventory?" dan "UD274 opsi A atau
simply just harga masuk, then ada job yg masuk? apakah perlu worker pnl juga?". Algoritma terpilih: A1, A2, A3, A5;
garisnya ditambahkan ke Flow Timeline (Default tetap), lewat satu toggle EDGE algo yang membuka empat pilihan itu.
Mockup HTML dibuat 2026-12-15 dari halaman Terminal yang asli (struktur dan stylesheet hasil build, data nyata BUMI, ANTM,
BBRI papan Regular sampai 2026-12-11; berkas di scratchpad sesi, tidak masuk Git): tombol "EDGE algo" sesudah By type,
pop dengan saklar dan empat pilihan, garis EDGE pada skala sendiri (garis kumulatif Default menjadi abu-abu tipis,
batang tetap Default), nilai tiap garis di legenda pada titik kursor, dan jendela "Members" berbingkai jendela Broker
inventory (tab Followers, Absorbers, Style switch; tabel anggota tanpa tombol x atau +, karena anggota dipilih aturan).
Yang terlihat di mockup: kecocokan 120 sesi terakhir followers lawan Foreign BUMI 0,50 lawan 0,29, ANTM 0,50 lawan 0,49,
BBRI 0,52 lawan 0,50; A5 hanya satu episode sejak 2024 (BBRI, Feb 2025, ZP sisi Foreign, 3 sesi). Masih menunggu:
tanggapan user atas tampilan, UD274 dan UD275. Arahan tampilan user 2026-12-15: "EDGE algo boxnya taro di sebelah kiri Board All" (mockup kedua: tombol EDGE algo
tepat di kiri filter Board). Keputusan user 2026-12-15: UD275 "agree" (A); UD274 menurut aturan user ("Kalau
prosesnya lebih cepat, perhitungan dilakukan di SQL ... publisher langsung memindahkan data all at once bersama dengan yang
lain") dan hasil ukur hari yang sama (hanya baca): pemilihan anggota di SQL membaca sekitar 6,5 juta baris papan Regular
untuk 250 sesi semua saham, sekitar 1-2 menit sebulan sekali dan beberapa detik di hari lain, di dalam putaran publisher
yang sudah ada (27 menit sesudah putaran broker 2026-12-13): A, SQL di putaran publisher. User 2026-12-15: HTML interaktif
tidak bisa diklik di penampilnya; gambar statis setiap keadaan (pop, garis, jendela Members) dikirim. User 2026-12-15 (screenshot baris filter): "ini seharusnya tidak boleh berwarna biru. Seharusnya
warnanya apa kalau kamu refer ke Agents MD?" Jawaban dari design system yang diwajibkan AGENTS.md
(`.claude/skills/edge-design-system/`): keadaan terpilih atau terbuka di Terminal = latar putih, garis tepi hilang,
bayangan lembut `--sel-shadow` (rule 8, 11; `terminal.css` 436-442), cincin fokus abu-abu, tidak pernah biru (rule 13);
saklar yang menyala (Cumulative, Auto-pick) berwarna tinta `--text`. Jadi tombol EDGE algo: garis tepi abu-abu biasa,
"On" bertinta `--text` tebal, dan bayangan lembut saat terbuka (mockup diperbaiki 2026-12-15). Satu aturan biru yang ada:
nilai parameter yang berubah dari bawaan bertinta biru (spec v1.2 `.custom-val`, `terminal.css:315` `.fl.mod .fl-v`, mis.
Board "Regular"); EDGE algo adalah saklar mode, bukan parameter, jadi tidak memakainya.
User 2026-12-15: "ketika nanti kita jalankan, maka Edge Algo ini tidak hanya appear untuk 3 ticker saja kan di beta, tapi
untuk seluruh ticker?" Ya: mockup memakai 3 saham dari data sampel; eksekusinya menghitung semua saham yang punya data
broker (861 saham pada 2026-12-11) di putaran publisher. Saham dengan riwayat broker kurang dari sekitar 120 sesi (baru
tercatat) atau anggota yang lolos syarat kurang dari 3 (saham sepi) menampilkan alasan "belum tersedia" di tombolnya,
bukan garis; nilai batasnya ditanyakan saat rencana eksekusi.

## Operator alert di halaman Screener dan Backtest (EXEC-TERMINAL-ALERTS A1, keputusan 1A user 2026-12-17)

- Bahasa kondisi bersama kini punya `crosses` (persilangan dua arah) dan tes `channel` (enters, exits, inside, outside;
  batas garis atau angka), dipakai alert (`apps/edge-bff/screener/src/core/condition.ts` `bindChannel`; inti Backtest
  `conditions.ts` `channel`). Halaman Screener dan Backtest belum menawarkannya: `validate.ts` menolak keduanya.
- Usulan (belum diputuskan): menawarkannya di Screener dan Backtest (form, label, uji golden, gerbang look-ahead untuk
  Backtest). Ditanyakan ke user bila diminta; user 2026-12-17: "Go 1A 2A" (1A: bukan bagian eksekusi alert).

## SCREENER-PARAM — modul Screener baru dengan pilihan tetap (usulan 2026-12-23; rencananya `EXEC.md` EXEC-SCREENER-SIMPLE, menunggu go)

- User 2026-12-23: "kita akan bikin modul baru, yang mana modul ini saat ini ada di main. Kemudian setelah nanti review dan
  lain-lain, modul ini akan digunakan untuk live site. Bisa nggak kamu review dulu indikator-indikator baik technical, edge,
  dan FL ... pilihan filternya ada apa saja ... indikator radar ... bisa dijadikan gabungan juga."
- User 2026-12-24: "semua filter yangsaat ini ada di OLD screener, harus ada di NEW screener, tapi bedanya yang new screener
  parametrized." dan "Jadi NEW screener filter = OLD screener filter parameterized + Radar filter". Usulan 20 filter
  (2026-12-23) batal. Ini menentukan isi, belum go untuk membangun.
- Isi: 200 filter Screener lama (163 bisa dipakai dengan 872 pilihan tetap, 37 tampil tanpa data) dan 7 filter Radar.
  Tabel lengkap: `verification/screener/PARAMETRIZED_REVIEW.md`; aturan persis: `verification/screener/param_catalog.json`.
- Terbuka, ditanyakan 2026-12-24 (register "Pending decisions" di EXEC.md):
  - UD351: dijawab 2026-12-24, A: "Buat mockup Screener". Aturan desain dari user pada hari yang sama: "Jangan pakai tampilan
    screener yang lama karena itu bukan desain Edge. Anggaplah tampilan screener yang lama tidak ada. Feel free untuk buat from
    scratch menggunakan Edge design agar konsisten dengan page-page lainnya kecuali page screener." Go ini hanya untuk mockup.
    Mockup dikirim 2026-12-24; kode tanpa data pasar: `verification/screener/param_mockup/`.
  - UD625: tinjauan user atas mockup itu, sebelum rencana pembangunan ditulis.
    2026-12-25: user: "lanjut mockup screener baru, angka batas dan length bisa diketik bebas". Batas angka di 107 filter dan length
    SMA/EMA/RSI (1-250) sekarang bisa diketik di mockup; menunggu tinjauan versi ini.
    2026-12-25: user mengirim file opsi B: "pake template yang ini, coba edit dulu". Screener baru dibuat di atas template opsi B.
    2026-12-25: user: "Untuk length, coba siapkan yang umum saja deh ... Kita buat parameterize saja semua": tidak ada angka yang diketik, semua dari daftar; menunggu tinjauan.
    2026-12-25: user meminta daftar indikator, filter, dan parameternya, dengan contoh "Greater than [value atau angka fix input user] ... not in ..., Change 5D, change 10D | Invetor Board
    (Dom/ Foreign), Rolling days (5/20)": dikirim sebagai Excel (159 indikator). Angka batas diketik user, parameter tetap; data broker perlu 100 hari (sekarang 60). Menunggu tinjauan.
    2026-12-25: arah dari user: "karena kita akan membuat page screener baru, yang mana rencananya screener ini akan kita rilis di live, tapi pertama-tama kita akan buat dulu di main. Assume
    semuanya pakai worker ... Kita mau bikin screener yang simple, yang straightforward, terutama dari sisi filter atau operator dan angkanya." Ini arah, belum go untuk membangun. Usulan agen:
    worker baru yang terpisah, memuat data lalu menghitung semua kombinasi tetap sekaligus ke satu tabel di memori, permintaan user hanya membandingkan; tiga jenis filter (angka, garis, sinyal).
    Diukur 2026-12-25 di wadah agen (700 saham, data asli): 4.900 SMA hari ini 3 ms, 250 hari 0,15 detik; Net Flow / Turnover untuk 89 broker x 4 rolling x 2 board x 21 hari 0,1 detik sesudah
    persiapan 0,4 detik, 42 MB; satu filter 0,013 ms atau kurang. Perkiraan sebelumnya (49 menit untuk 1 broker pilihan) berasal dari worker lama yang menghitung satu per satu dan tidak berlaku.
    Indikator Flow lain belum diukur.
    2026-12-25: arah biaya dari user: "Saya lebih arahnya juga ke arah cost." lalu "Kenapa tidak datanya ada di DuckDB dan worker bisa sewaktu-waktu mengakses datanya DuckDB on demand? ... RAM-nya
    idle saja, misalkan 200 MB." Diukur di wadah agen (DuckDB, 2 thread, 700 saham): tabel siap pakai 2.300 deret x 21 hari (angka buatan) = file 127 MB; program Python diam 84 MB, sesudah 120
    permintaan 128 MB; 1 filter 1,3 ms, 3 filter 4,7 ms, 8 filter 12,6 ms (median); 7 SMA dari harga asli lewat SQL 0,05 detik (setahun) dan 0,18 detik (seluruh riwayat). Belum diuji: banyak
    user bersamaan, deret 1 broker pilihan (sekitar 10.000 deret), dan di Railway. Usulan: pekerjaan harian menghitung dengan rumus Terminal lalu menulis file; server kecil membacanya per permintaan.
    2026-12-25: garis besar rencana dikirim ke user (pertanyaannya: "Kalau yang ini kira-kira plan-nya apa? Berarti semua data akan dihitung in advance dulu kan setiap kali ada perubahan data
    atau data baru masuk?"), belum disetujui: (0) uji di Railway: banyak user, 1 broker pilihan, memori; (1) tugas hitung: 159 indikator dengan rumus Terminal ke satu file, dihitung ulang penuh
    setiap terbitan baru, file lama tetap dipakai bila gagal; (2) server kecil: tiga jenis filter (angka, garis, sinyal), Radar, batas per user; (3) halaman di template opsi B, beta untuk admin;
    (4) angka dicocokkan dengan Screener lama; (5) live sesudah go user, lalu worker lama dimatikan bila tidak ada pembaca lain. Tiga jenis filter (angka, garis, sinyal) dijelaskan
    ulang; user menjawab "ok" untuk menambah perubahan 5 / 10 hari ("terutama untuk Flow") dan "ok" untuk menunda perbandingan dengan kebiasaan saham itu sendiri, lalu meminta Excel diperbarui:
    `Daftar_Screener_Baru_v2.xlsx` dikirim 2026-12-25 (158 indikator, FL01 tidak dimasukkan). User 2026-12-25: "Crosses boleh" (Crosses above / below angka masuk ke jenis
    Angka). N pada "dalam N hari terakhir" diketik user, 1-20 ("Ya, boleh diketik", 2026-12-25).
    `Daftar_Screener_Baru_v3.xlsx` dikirim 2026-12-25 (158 indikator; 114 Angka, 79 di antaranya Crosses; 43 Garis; 50 Sinyal; perkiraan tabel 423 MB, 131 MB tanpa Crosses untuk 1 broker pilihan).
    Alur data yang dibaca 2026-12-25 (Monitoring_Price_ALL, terminal_publish_signal, Monitoring_Stockbit_Update, log terminal-publisher dan screener-worker; WIB): harga dimuat 17:01-17:06,
    terbit 17:12-17:24 (15-23 Desember), koreksi pagi 06:00 terbit sekitar 06:10-06:15; broker hanya masuk sesudah putaran Stockbit manual (24 Desember 13:06-15:24 untuk enam hari, terbit 15:50; putaran
    satu hari sekitar satu jam), jadi tertinggal 6 sesi pada 23 Desember; screener-worker baru membaca terbitan saat ada yang memakainya, 19-157 detik. File lama dihapus 10 menit sesudah terbit.
    Usulan: tugas hitung Screener baru dimulai oleh terbitan, bukan oleh jam.
    User 2026-12-25: "sembari buat rencana. sekaligus kirimkan HTML-nya. Yang akan dijadikan page nanti di admin. Plus mockup-nya.": rencana detail di `EXEC.md`
    EXEC-SCREENER-SIMPLE (menunggu go, UD921), halamannya `verification/screener/new_screener/`. User bertanya "belum ada indikator trade flow ya?" lalu mengirim gambar
    FL58-FL62: lima indikator itu masuk (`Daftar_Screener_Baru_v4.xlsx`: 163 indikator, 119 Angka, 87 di antaranya Crosses, 43 Garis, 50 Sinyal, perkiraan tabel 485 MB).
  - UD626: tinjauan user atas mockup statis Screener LAMA dengan tema EDGE (user 2026-12-24: "coba sekarang screener OLD di
    refine saja, agar temanya mirip dengan EDGE.. kasih saya HTMl statis"). Hanya tampilan, fungsi tetap; belum go untuk
    mengubah halamannya. Kode tanpa data pasar: `verification/screener/old_refined_mockup/`.
    Revisi user pada hari yang sama: panel saham tanpa chart ("hanya why it passed"), HTML yang bisa diklik dengan data dummy,
    kolom angka mengikuti Screener lama, jendela Add indicator mengikuti Terminal. Versi interaktif dikirim 2026-12-24; opsi A
    (kode halaman asli, tema dirapikan) dan B (tata letak ringkas, fitur dilengkapi) dikirim sebagai dua HTML pada hari yang sama,
    pilihan A atau B belum dijawab
    (`old_refined_mockup/interactive/`); menunggu tinjauan.
    2026-12-24: user memilih opsi B dengan perubahan ("Opsi B tapi dengan catatan yang saya SS 1 di OPSI B diganti dengan HTML terlampir SS 2", "saya minta dikasih 10 opsi, bagaimana kita bisa display informasi yang sama di X dengan layout yang baik", "di panel kanan opsi B, tidak perlu ada fundamental dan market cap, purely tulisan why it passed"). Sudah dibuat di mockup; yang terbuka: bar filter nomor berapa dari 10 (saran: 1).
    2026-12-24: user: "pake opsi 1", "more filters (di SS) pakai modelan old screener saja, di sesuaikan font dll mengikuti yang baru", "liat SS A - jarak kolomnya terlalu jauh", "bagian indicators yang ada di HTMl contoh, tidak 1:1 dengan yang ada di OLD screener saat ini". Sudah dibuat di mockup (bar 1, dua jendela memakai kode halaman asli, jarak kolom rata; ERRORS M1067); menunggu tinjauan.
    2026-12-24 (ronde ketiga): user: "kotak merah itu bisa dijadikan tooltip definisi indikator preset", "liat A ini adalah tinggi kolom ideal... bisa kita apply ke garis vertical biru". Selesai di mockup: tanda "!" dalam lingkaran di tiap preset, baris setinggi judul tabel; menunggu tinjauan. Diminta juga daftar indikator Screener dalam Excel (dikirim di chat, tidak disimpan di Git).
    2026-12-24 (ronde keempat): user: "ini kembalikan seperti sediakala deh" (tinggi baris), "tanpa tombole export ini, tidak perlu ada". Tinggi baris dikembalikan, tombol Export di atas dihapus dari mockup.
  - UD352: modul baru memakai data hari berjalan selama jam bursa, atau data terbitan sesudah tutup seperti sekarang. Bila
    ya: biaya hitung ulang diukur dulu (belum diukur).
  - UD353: perbaikan M1123 di Screener lama.

## STOCKBIT-DAILY-SPEED — the daily Stockbit round and publication faster (explore; asked 2026-12-13)

**The user's words, 2026-12-13:** "Rencananya ini proses akan kita lakukan secara daily. Bagaimana kita bisa membuat
proses menjadi lebih cepat? Apakah seharusnya kita memprioritaskan item-item yang directly ... terreflect ke front-end?";
"Kenapa tidak fitur dihitung secara bersamaan? ... Ini kan data turunan yang bisa di calculate right."; "RAM atau memori
di Postgres tidak apa-apa karena kan kita pada akhirnya cache itu bisa dibuang ... Ini akan kita explore further untuk
proses efisiensi pengupdatean data daily pada run selanjutnya setelah kuota Cloud Weekly reset." Trigger: the next
session after the user's weekly quota resets; nothing is built before the user's go.

**Measured (round `ba6fb701`, 24 dates, and the daily rounds of 3-9 Nov, 1 date):** broker fetch 3.5 min a date (the
only step that grows with dates); changed-date search in SHADOW mode 6.4 min (both plans every round); Feature 05 under
1 min; Feature 02 about 33 min (894 per-ticker calls, about 2.2 s each, nearly the same for 1 or 24 dates); Features 03
and 06 about 3-5 min; INDEX IHSG 5-8 min; the 76 indexes, sectors and groups about 15 min (9 min of it staging 18 months
of warm-up); corporate actions and insider about 13 min (full reload); stock lists, Radar and table status about 8-10
min; the publisher 12-20 min (a run with nothing new: 12.4 min, intraday check 6.5 min, cross-section rebuild 4.6 min).
A daily round today: about 1.5-1.75 hours from Run Now to the pages.

**Dependencies (the SQL functions):** F05 <- IDX_Broker_Summary; F02 <- F05; F06 <- F05; F03 <- F02. Corporate actions,
insider and stock lists do not depend on the broker rows. Today every step runs one after the other (updater.py:306-340),
Features only after every date is fetched.

**Ideas, largest effect first (estimates, to measure):**
1. Feature 02 set-based per date (one statement for every ticker) instead of 894 calls: about 25-30 min saved.
2. Publish early: run the publisher once the broker rows and Features 02/06 are in (the broker pages), again at the end.
3. Features per date as each date is committed, while the next date is fetched; F02 and F06 at the same time.
4. Corporate actions, insider and stock lists from the start, beside the broker fetch (other endpoints, tested); then
   loaded incrementally instead of in full.
5. The changed-date search: BOUNDED instead of SHADOW once the two plans proved equal.
6. The index/sector/group step without re-staging 18 months each day.
7. The publisher skips the intraday check and the cross-section rebuild when their sources did not change.
Estimated with 1+2+5: broker pages about 25-30 min after Run Now, everything about 60 min; with all: about 20-25 and
40-45 min. Risk to measure: Postgres working memory (sorts, joins) with two heavy statements at once on 2 GB (the page
cache is dropped by postgres-memory-cron; working memory above the limit restarts Postgres).

**Measured 2026-12-14 (the user: "Oke, jalankan ketiga pengukurannya sekarang"; "Oke, lanjutkan pengukuran dan cek
dependensi indeks"). Read-only through pgweb; nothing written. Scripts and plans:
`/tmp/.../scratchpad/f02` of the session (not kept).**
- **Postgres has 1 vCPU** (`.railway/railway.ts:20`, `limitOverride.cpu: 1`). Feature 02 for 16 tickers at 1, 2 and 4
  calls at once: 1.74 / 1.57 / 1.65 s a ticker (JIT off); the work is CPU-bound, so parallel database steps share one
  processor and gain at most about 10-20%. Parallel steps help only where a step waits on Stockbit: the event step
  took 787 s on 2026-12-13, of which 694 s were Stockbit requests (corporate actions 31.5 s, insider ticker list 369.3 s,
  insider pull 293.6 s) and about 90 s the database.
- **Feature 02 per call (30 random tickers, 2026-12-11, EXPLAIN ANALYZE):** 2.14 s on average as it runs now (JIT on,
  the server default; the updater does not turn it off), 1.85 s with JIT off. Of a large ticker's 9.0 s (BBRI), the JIT
  took up to 2.8 s and the 252-session history (`array_agg`, `stddev_samp` over a 252-row window) about 5.9 s, computed
  for all 312 sessions of every broker pair although only the rows from `p_from` are written.
- **A prototype with the same formula** (history, day counts and largest buy only for the written rows, joined over
  their own 252 and 60 sessions; the 60-day sums as three 20-day sums, since a 60-row numeric window recomputed its
  frame): identical output to the stored function for 30 tickers on one date (EXCEPT ALL both ways, 0 rows) and for
  4 tickers with 24 dates and a ticker with fewer than 311 sessions (row hashes equal). Time with JIT off: 0.80 s
  against 2.14 s now (30 tickers), 0.68 s against 2.71 s per ticker for 16 tickers run in a row. With 24 dates it was
  slower than the current function (BBRI 8.7 s against 6.4 s; ASLC passed pgweb's 30 s limit), so a build keeps the
  window method for many dates or improves that join first. Estimated Feature 02 for a one-date round: about 33 min now,
  about 10 min with the prototype and JIT off.
- **Changed-date search:** one SHADOW comparison so far (2026-11-09 15:08: equal, bounded 0.1 s against full 364.5 s);
  the other two rounds used the full plan by rule (no full plan in 7 days; `IDX_Stock_Universe` changed). For the round
  of 2026-12-13, the dates stamped in `broker_summary_date_quality` since the previous watermark (25) held every one of
  the 24 changed dates, so the bounded plan would have found them.
- **Index dependencies (code):** the IHSG and 76-entity INDEX steps read `IDX_Broker_Summary`, the index prices and
  `Stock_List` members and compute their own Feature 01-06 copies in temporary tables
  (`scripts/backfill_index_features.py:79-201`, `scripts/backfill_index_entities.py:82-135`); neither reads the stocks'
  Feature 02/03/05/06 nor the IHSG INDEX rows of the other. They can start once the broker rows and the changed-date plan
  are in.
- **Design study, 70-90% less feature time (2026-12-15; the user: "Consult a stronger model ... cut down perhitungan
  fitur-fitur dan lainnya 70-90% dari waktu sekarang", "dari sisi waktu"):** `verification/stockbit_daily_speed/REPORT.md`.
  Verdict: reachable with the same formulas; steps 3-8 of a 1-date round about 58 min -> about 6.5 min at 4 vCPU
  (Feature 02 and 06 measured on all 861 tickers traded 2026-12-11; INDEX and Radar estimated). Batch functions for
  Feature 02 and 06 (many tickers per statement, history only for the written rows) equal the stored rows for every
  ticker on 1 date (20,141 rows) and 24 dates (516,868 rows), EXCEPT ALL both ways 0. The INDEX steps would take their
  warm-up from the stored `Feature_05_..._INDEX` rows instead of re-staging 18 months daily (needs one small internal
  table). The disk (about 37 MB/s) and the 2 GB memory, not the CPU, limit the rest: 8 vCPU adds about 1 min a round.
  Decisions asked: UD588, UD580-UD582 (EXEC.md register).
- **On 4 vCPU (2026-12-15, the user raised the limit in the dashboard for the test):** the same 16 tickers at 1 / 2 / 4
  calls at once: 2.21 / 1.10 / 0.63 s a ticker as the function runs now (JIT on), 1.78 / 0.95 / 0.50 with JIT off;
  nearly linear, so with more CPU the parallel steps of the plan (B1-B4, per-ticker loops) do pay. Memory peak 0.47 GB.
  Estimated Feature 02 of a one-date round with 4 calls at once: about 9 min (JIT on) or 7.5 min (JIT off), from 33.
- **JIT of the other calls (2026-12-15, EXEC-STOCKBIT-DAILY-SPEED P0):** Feature 06 per ticker halves without JIT
  (2.87 -> 1.44 s for 12 tickers; the JIT fires on large tickers, 0.26-0.37 s); Feature 03 per date 165 -> 126 ms;
  Feature 05 and the Radar per ticker never trigger the JIT. Feature 02 on 12 tickers 28.7 -> 21.1 s (-26%; 1.5-1.8 s of
  JIT on large tickers). The INDEX steps (scripts, not functions) are not measured.

## STOCKBIT-INTRADAY-FLOW — Trade Flow and Broker Flow per minute from Stockbit (asked 2026-12-24)

**The user's words, 2026-12-24:** "Sekarang kita akan lihat data lain. Ini data juga menggunakan stock bit. ... Coba kamu
identifikasi apakah kamu bisa menarik data, mungkin kita mulai BBCA dulu, historically." The answer is yes for BBCA:
`verification/stockbit_intraday_flow/README.md` (addresses, fields, first dates, reconciliation, traps). Nothing is stored.

**Size (computed from the probe):** BBCA Trade Flow 472 requests; BBCA Broker Flow of every broker (54-74 a date, 7 a
request) about 7,000 requests and 15 million minute rows. For about 870 stocks: Trade Flow about 410,000 requests, Broker Flow
about 6 million, so Broker Flow needs a chosen list of stocks or brokers.

**Daily flow (the user 2026-12-24: "kalau tradeflow daily saja gimana, per saham, 5 tahun kebelakang", "apakah bisa per date
saja"):** one read of about 12 pages gives every stock's buy and sell of one date, from 2023-09-01 (README, last section);
about 40 minutes for the whole history. Five years do not exist at Stockbit.

**Daily full-day flow:** approved for the backfill 2026-12-24, in `EXEC.md` EXEC-STOCKBIT-FLOW; what follows here is not built.
**Second version, without the auctions, as the user's screen:** computed from the raw trades, exact on 6 of 6 stocks,
about 2.5 minutes a date, from 2025-10-01 (README, last section).

**Open:** what to pull first and where to keep it; a table needs the checks of ERRORS_AND_SOLUTIONS.md Part A first.

**Indicator candidates from the daily full-day flow (the user 2026-12-24: "Propose ke saya 5 indikator yang bisa kita build
dengan data trade flow yang sudah ada", "Nama Indikator | Rumus | Apa artinya | Dari sisi mana indikator ini bisa dipakai"):**
approved to build on 2026-12-24 ("mulai dulu dari indikator trade flow yang tadi sudah kamu buat mockupnya") and built on the
session branch as the lab Flow indicators FL58-FL62: `EXEC.md` EXEC-TRADE-FLOW-IND holds the work, its settings and what waits
for the user. B and S are a stock's aggressive buy and sell value of a day.
1. Trade Flow Net Ratio: sum(B - S) / sum(B + S) over N sessions; the pressure of the day, not a forecast.
2. Trade Flow Up-Day Net: the same over the rising days of 20 sessions (its mirror on falling days beside it).
3. Trade Flow Price Gap: the aggressive buyers' average price over the aggressive sellers', per day, 20 sessions.
4. Trade Flow Unexplained Move: the 5-session return the stock's own flow does not explain, in its volatility.
5. Trade Flow Ticket Size Ratio: value a trade of the aggressive buys over that of the aggressive sells, 20 sessions.
Evidence, formulas and what was rejected: `verification/stockbit_intraday_flow/README.md`, last section, and
`indicator_study/`. They need the flow in a table first (EXEC-STOCKBIT-FLOW F3, UD591: its migration and loader are
written and tried on a test database, not applied on dev).

## BLOCK-MONEY — a filter for brokers that buy or sell in steps (the user's idea 2026-12-24; not defined, nothing computed)

The user, 2026-12-24, with a picture of one broker's inventory line in MIKA and two drawings: "kita juga akan menyiapkan satu
indikator ... ini bisa mengcater block money ... A adalah bagaimana biasanya broker biasa trade, sedangkan B adalah tipikal
smart money atau block money yang dipakai institusi karena they have a system to purchase or to acquire shares in regular
market. Saya tidak tahu gimana caranya agar kita bisa mendetek broker inventory seperti B. Jadi mungkin ini lebih ke sifatnya
filter saja ... user melakukan filter 60 hari ke belakang, saham-saham yang terindikasi ada block money masuk ataupun block
money keluar, dan kemudian di net. Nah, cara mendeteksi block money-nya itu yang sebenarnya saya butuh dibantu untuk
di-formalize." And: "Jangan jalankan perhitungan apapun, konfirmasi apa yang saya maksud."

- **Read as (to be confirmed by the user):** A is a line that drifts a little every day, both ways. B is a staircase: one
  broker's cumulative net in one stock stands still for many days, jumps by a large net in one direction within a few days,
  stands still again. Block money in is a step up, block money out a step down; a stock's figure is the steps in minus the
  steps out of all its brokers over the user's window.
- **The user's answers 2026-12-24:** the flat part is a net near zero ("(b)"); daily data ("Ya, pakai data harian"); the net
  in rupiah of the steps of every staircase broker ("Iya benar"). Then: "Coba kamu refine dulu rumusnya, dan get back to me.
  Kemudian assume rumus kamu sudah di-apply, kasih tickernya biar saya cek di terminal, bener nggak? Kalau bisa sama periodenya
  sekalian, dan nama broker yang tangga tersebut during that period."
- **Done 2026-12-24 (a study, nothing built):** the rule as tried, its evidence on the user's example and on every stock, and
  what it does not cover: `verification/block_money/README.md`. The list was given to the user to check in the Terminal (UD629).
- **The definition is confirmed (the user 2026-12-24, after the check in the Terminal: "Benar, hitung beruntun"):** the rule of
  `verification/block_money/README.md` as tried, a run of step days in a row counted. Not approved: any build.
- **A second example the rule does not find (the user 2026-12-24: AALI, ZP and BK, eleven months):** the causes and the
  measurements are in `verification/block_money/README.md`; what marks it as block money is asked (UD631).
- **The rule by stretches, the user's drawing 2026-12-24 (not tested, not run: "jangan jalankan dulu"):** A the height of a
  broker's net jump, B how long it stays flat, C how far it moves while flat, in % of A ("tinggi loncatat A"). The rule as tried
  judges each day alone against the stock's daily value; this one judges a whole jump and a whole flat stretch against each
  other. To test when the user says so: AALI (ZP, BK) and the stocks named in this conversation (MIKA, the December list),
  and the whole market for retail brokers coming in.
- **Two kinds, the user's second drawing 2026-12-24:** a very tall A with a short B, and a small A with a long B; B is not a
  fixed number but taken from the distribution of proven cases (the user's words in UD633, UD634). Proposed, not run: one rule,
  the proof coming from the height of the jump or from how long the line stays within C % of A, the B needed falling as A
  rises, the curve derived per size of A from marked cases.
- **Proven cases (the user 2026-12-24: "Tandai daftar netral"):** the user marks a sample of a neutral list of jumps; the
  list is prepared only on the user's go (UD635).
- **The neutral list is prepared (2026-12-24, "Siapkan daftarnya"):** 48 jumps and six reference jumps on a marking page given
  to the user; how it was made is in `verification/block_money/README.md`.
- **Open (pending-decisions register):** UD636 (the user's marks), UD628 a mark in the Terminal, UD630 the Screener's parameters and columns, UD631,
  UD633 (a jump shown from its day as a candidate, or only once the flat stretch after it is met). Answered: UD643, UD627, UD629 and the net in rupiah of UD628.
- **On hold (the user 2026-12-24, to "Mau saya buatkan rencana eksekusinya?"): "catat dulu, saya akan minta indikator lain untuk
  di tambah sekalian".** No execution plan yet: it is written together with the other indicators the user will name.
- **Trigger and owner:** the user names the other indicators or gives the go for an execution plan; the main agent then proposes the definition with its evidence, as
  the user's rules for a proposal ask (root cause is not the case here: the general class, what it covers and does not, how it is
  verified).

## TERMINAL-LATE-INDICATOR — garis Chart Patterns menyusul di komputer yang sibuk (ERRORS M1080, 2026-12-24)

Halaman menunggu hitungan berat paling lama 150 milidetik sesudah bagian lain siap. Di komputer yang sibuk garisnya bisa datang
17 sampai 50 milidetik (sekali ±0,5 detik) sesudah chart tampil, lalu skala harga bergeser ±0,3 detik. Terjadi pada 5 dari 25 reload
saat layar direkam, tidak pernah pada 28 reload tanpa perekam. Batas 350 milidetik dicoba: tidak terbukti lebih baik. Pemicu: user melihatnya
di komputernya, atau pengukuran berikutnya atas pembukaan Terminal; pemilik: agen utama.

## TERMINAL-PHONE-NOTE — tulisan "No broker data yet" terpotong di ponsel (ERRORS M1083, 2026-12-24)

Di layar ponsel (390 dan 360 px) catatan di samping nama indikator broker berakhir "No broke…". Kalimat lengkapnya ada di atas
chart. Dikerjakan bersama perubahan berikutnya pada baris legenda indikator atau tata letak ponsel Terminal; pemilik: agen utama.

## CHANNEL-PATTERN — pola channel (arah user 2026-12-23, belum ada go membangun)

User 2026-12-23, galeri wedge I2 gambar i17: "mirip channel, tapi di catat saja spek ini karna nanti kita juga akan bentuk
channel pattern."; di galeri I1: "lebih ke channel" untuk i02, i10, i14, i16, i19, i24 dan "lebih ke channel atau double
top" untuk i23. Pola baru dibangun lewat CHART_PATTERNS.md bagian 6 (riset standar dulu) sesudah user memberi go.

Contoh pertama (gambar dan sahamnya di kunci galeri `verification/chart_patterns/out/wedge_gallery/key-I1.json` dan
`key-I2.json`, di luar Git; jawabannya di `labels/wedge_answers.txt`). Kedelapannya channel NAIK yang ditembus ke bawah
(mesin menyebutnya Rising Wedge):

| Gambar | Garis menyempit | Candle di dalam | Lebar (ATR) | Naik garis atas / bawah (kali lebar) |
|---|---|---|---|---|
| I1 i02 | 11% | 59 | 5,2 | 0,64 / 1,36 |
| I1 i10 | 3% | 66 | 4,1 | 0,46 / 0,56 |
| I1 i14 | 12% | 27 | 3,5 | 1,00 / 1,00 |
| I1 i16 | 8% | 40 | 2,6 | 0,09 / 0,18 |
| I1 i19 | 6% | 45 | 3,3 | 0,83 / 1,16 |
| I1 i23 | 19% | 55 | 5,6 | 0,07 / 0,16 |
| I1 i24 | 15% | 44 | 5,8 | 0,44 / 0,47 |
| I2 i17 | 25% | 102 | 3,2 | 0,44 / 0,63 |

- Yang sudah terbaca: dua garis searah dan hampir sejajar (menyempit 3% sampai 25%). Wedge sekarang mulai di 18% (Strict),
  jadi antara 18% dan 25% kedua nama bertemu: wedge yang user terima mulai dari sekitar 18%, i17 (25%) channel.
- Belum diketahui: channel turun (belum ada contoh), channel mendatar lawan `resistance_breakout` / `support_breakdown`
  (keluarga sideways), jumlah sentuhan minimum, dan breakout mana yang dilaporkan (searah atau berlawanan channel).
- Di mesin sekarang: wedge yang nyaris sejajar ditolak `converges` (`wedge.minConverge`), jadi channel tidak dilaporkan
  sebagai pola apa pun sampai pola ini ada.

## PUBLISHER-SPEED-2 — dari selesainya putaran Stockbit sampai data terbit: sisa usulan percepatan publisher (P1-P4 disetujui dan dibangun lalu ditunda user 2026-12-25 dan dikeluarkan dari branch, `EXEC.md` EXEC-PUBLISHER-SPEED-2; P5 dan P6 usulan, belum disetujui)

**The user, 2026-12-24:** "lakukan pengecekan dari sisi bagaimana data Postgres dipindahkan ke storage business as usual.
Karena proses pemindahan data dari Postgres ke terminal atau storage lama Feel free to suggest cara-cara agar kita bisa
membuat perpindahan data dari Postgres ke storage lebih cepat. Arahnya adalah ketika run stock-based selesai, maka data bisa
terbit secepat mungkin, baik di beta ataupun di main." **2026-12-25, to "Boleh saya bangun P1-P3 di branch dulu (hanya
publisher, tanpa deploy)?": "Tambah P4 juga".** P1 to P4 are an execution now (`EXEC.md` EXEC-PUBLISHER-SPEED-2: the
measurements, what was built, what waits). What stays here as proposals:

| | Root cause (verified unless said) | Proposed fix and its layer | Saves | Does not cover | Risk and cost | How it is verified |
|---|---|---|---|---|---|---|
| P5 | suspected: the 901 broker year files cost 0.29 s each, read and encoded one after the other on one connection (the timing is measured, the split between the statement and the encoding is not) | Publisher: several reading connections for the files step; or EXEC-BROKER-DELTA (accepted 2026-11-07, not executed: the last 5 sessions and the changed dates instead of the whole year), which removes most of the work and changes the three readers | 3 to 4 minutes of a broker day | | more load on Postgres while it runs (2 GB limit: measured first); BROKER-DELTA is a larger change | the files step's seconds before and after |
| P6 | every run reads 951 manifests one by one (26 s on 16 threads) | Publisher: one index object of the manifests, the single ones still written | about 25 s of every run | | one more object to keep in step | the planning line's seconds |

**Not measured yet:** the time from the end of the round to the publisher's start (the feature refresh, the signal, the
container's start), and from state.json to each page (terminal-api's cache, the workers' refresh). Proposed as the next
measurement once P1 to P4 run on dev (EXEC-PUBLISHER-SPEED-2 "Carried open parts").

## AI Screener: the daily figures of Broker P&L, Leaderboard and Sector Analysis (UD943, proposed 2026-12-27, not approved)

The user, 2026-12-27: "apakah AI ini juga sudah connect ke sektor analisis dan leaderboard serta broker PNL?"; "sepertinya kita mesti buat jalur lagi yang mirip-mirip dengan currently how the screener works";
"buat plannya gimana. Pakai DuckDB kah atau gimana? Cara AI membaca data yang digunakan oleh page-page tersebut."

**The way in: the Screener's own, one source more.** The three pages read files the publisher writes every day (`broker_pnl-*`, `leaderboard-*`, `sector-*`). The Screener's job reads them as it already reads the Radar's
(`apps/screener-table/src/publication.ts`; `apps/terminal-api/app/main.py` `PAGE_FILE_SERVICES`) and puts each figure into its table as one more indicator. The AI goes on choosing a name from the dictionary; the program takes the
figure. So a figure is the page's own, the chips, the history, "jelaskan", "Open in Screener" and the DuckDB file have it by themselves, and no formula is written twice.

**Not DuckDB for the questions.** Measured on the table and the DuckDB file of 23 December (`FL11`, one broker, 5 days; the same stocks both ways, 36 and 229):

| | first question | after it |
|---|---|---|
| The Screener's table | 1.9 ms | 0.5 ms (one condition), 0.8 ms (two) |
| The DuckDB file | 565 ms | 2.4 ms, 4.5 ms |

Both are fast enough; the reason is the other one: for DuckDB the model would write SQL, and a wrong query gives a wrong list that nobody sees. In the form a wrong condition is a chip that can be read and taken off. DuckDB stays
what it is, a copy of the same table for free analysis by another AI.

**What is there already, so nothing is made twice** (the user 2026-12-26: "Buang yang kembar"): of the Leaderboard the top-3 score (FL24), institutions against retail (FL34), foreign net (`fnet`), days in a row (FL26), concentration
(FL15, FL16, FL38), the share of Nego and Cash (FL30); of Broker P&L an estimated cost of shares held by the top buyers or one broker over 10 to 59 days (FL19, FL20); of Sector Analysis a stock's sector and industry, and the average of either.

| Stage | New figures | Source |
|---|---|---|
| 1. Broker P&L, by stock and by one broker | brokers under water and in profit (count, percent), unrealized result (Rp, % of cost), average cost and the gap to it, nearest cost, the correlation; of one broker: in profit or under water, its result, its behaviour. Periods 20D, 1M, 3M, 6M, YTD; all, domestic, foreign | `broker_pnl-stocks-<period>`, `broker_pnl-sides-<period>` |
| 2. Sector Analysis, given to each stock of the sector or industry | gain against IHSG (1W, 1M, 3M), RS rating, quadrant (Leading, Weakening, Improving, Lagging), percent of its stocks above EMA50 and EMA200 | `sector-meta`, `sector-series`; the page's own functions (`apps/edge-bff/sector/src/model.ts` `rotation`), not a copy |
| 3. What the Leaderboard has beside | z-score of foreign net (252 days), Nego: value, premium or discount to the close | `leaderboard-day`, `leaderboard-nonreg-recent` |
| 4. Answers that are no list of stocks | the brokers of one stock by their result; the sectors beside each other | a new kind of answer, with a mockup first |

**Limits to be said.** The files hold their newest day only: no "crossed", no change over 5 days and no "kapan" for these figures, unless a copy of each day is kept from now on. Broker figures are of the broker date, as on the page. A period of the page is one of five.

**Guarantees and tests.** For every new figure: the same number as the page's file for every stock (a test over the whole file, and a read back on the beta); no figure where the page has none; a missing or late file leaves its figures
out with the reason and never holds the table back. Trials: about 40 questions for stages 1 and 2, with the sets of today unchanged (questions 103, follow 31, typo 28, like 39, explain 21) and the time of an answer.

**Who sees it.** New indicators are held back everywhere but for the admin on the beta until they are released (`apps/edge-bff/app/screener2_rights.py`: what the release file does not list is lab). Deploys, each with the user's go: terminal-api (one line: which service may
read which page's files; it serves the live site too), then `screener-table-beta`, then the beta's edge-bff.

**Cost.** The dictionary grows by some 15 to 20 names of 162 (about 1,500 to 2,000 words of the 20,800 the model is sent; kept ones cost a fiftieth). The job reads some more files once a day.
