# ACCESS_MATRIX — hak akses setiap jenis pengguna di situs live

User, 2026-12-15 (EXEC-SYNC-15DES): "kalau bisa ini terus kita simpan dan perlu diupdate agar kita tahu hak akses setiap
paket ada apa saja." Dokumen ini adalah satu tempat untuk menjawab "siapa boleh membuka apa" di app.edgefinance.id. Situs
beta (edge-bff-dev) hanya untuk admin dan tidak diatur di sini.

Isinya tiga bagian:

1. **Hak yang dituju**: keputusan user, ditulis tangan. Berubah hanya dengan kata user.
2. **Hak sekarang**: dibuat skrip dari data paket, tahap rilis tab dan daftar halaman hanya-beta. Tidak diedit tangan.
3. **Selisih**: baris yang dituju tetapi belum dibangun, dan langkah yang menutupnya.

Empat jenis pengguna: tidak login (paket tamu), login tanpa langganan (paket bawaan, Free), login berlangganan (Paid) dan
admin (memegang semua hak, kecuali tab hanya-beta dan item tahap lab, yang mati di live untuk semua orang).

## 1. Hak yang dituju (keputusan user 2026-12-15; Free dan Paid untuk harga hari ini diubah user 2026-12-16)

| Modul | Tidak login | Login Free | Paid | Admin |
|---|---|---|---|---|
| Tab di dalam EDGE (beberapa halaman terbuka sekaligus; user 2026-12-27) | tidak ada | ya, isinya menurut haknya | ya | ya |
| Terminal | BBCA sejak 1 September 2025 (yang lebih lama tertutup tirai dan tidak dikirim); hanya grafik harian; Statistics, Flow Timeline, Events dan Broker activity terbuka tanpa nama broker; Broker summary, Foreign × Domestic map, Indicators, Alert, susunan chart dan semua timeframe membuka kotak Sign in (user 2027-01-01 dan 2027-01-02). Harga BBCA hari ini per jam dengan jeda di atas 10 menit | sama dengan kotak Upgrade; grafik harian, mingguan dan bulanan terbuka, 5M sampai 4H membuka kotak | semua ticker dan data, indikator rilis, gambar, layout, compare, aset lain, preset; harga tertunda paling lama 10 menit (user 2026-12-16: "bukan live, data kita saat ini maks hanya delay 10 menit") dan multi-chart di semua ticker; paling banyak 4 chart, untuk Free dan Paid sama ("free 4, paid 4") | semua yang rilis |
| Overview, Sector Analysis | halamannya sendiri; periode dan sebagian tombol membuka kotak Sign in; di Sector Analysis nama saham di tabel tertentu tertutup | sama dengan kotak Upgrade; periode terbuka | penuh | penuh |
| Watchlist | daftar LQ45; menambah saham, kolom dan kartu boleh dicoba, Done membuka kotak | sama dengan kotak Upgrade | penuh: 20 daftar, 50 ticker | penuh |
| Alerts (alert di Terminal, panel Alerts, halaman Alerts; user 2026-12-17: "Alert maksimal paid 25, di LIVE maks 25, unlimited di MAIN karna hanya nutuk admin") | halamannya sendiri dengan alert contoh buatan | sama dengan kotak Upgrade | paling banyak 25 alert, semua dihitung termasuk yang dijeda dan berhenti (UD336 "1A"); di antaranya paling banyak 5 alert garis: Above By / Below By (harga sekian di atas atau di bawah sebuah garis) atau harga terhadap garis Flow yang dibaca sepanjang hari (user 2026-12-18, UD465: "tetap 25 yang basic, maksimal 5 diantaranya jenis baru"; terbuka untuk semua pengguna yang boleh membuat alert saat alert dirilis ke live: "buka untuk semua pengguna ketika di live"); email alert paling banyak 20 per hari per orang, angka yang bisa diubah (user 2026-12-17: "Ok limit 20 per hari / orang - ensure ini sifatnya variable jadi bisa kita adjust") | tanpa batas, juga tanpa batas email (user: "di MAIN which untuk saya, tidak usah ada limit") |
| Radar | halamannya sendiri dengan data terbaru; nama yang tertutup tampil •••• dan tidak pernah dikirim | sama dengan kotak Upgrade | penuh | penuh |
| Screener (hanya Screener baru, `screener2`; user 2026-12-27) | lima layar siap pakai, filter dan kondisi boleh dicoba; halamannya sendiri dengan data terbaru; nama yang tertutup tampil •••• dan tidak pernah dikirim | sama dengan kotak Upgrade | penuh: semua preset, filter dan kondisi sendiri, semua saham yang lolos, 20 kondisi per screen, 50 screen tersimpan; ekspor belum ada | penuh |
| Backtest (user 2026-12-27: "tidak ada backtest") | hilang sepenuhnya (tidak di menu, tidak ada kartu) | hilang sepenuhnya | hilang sepenuhnya | hilang sepenuhnya (hanya beta) |
| Corporate Actions | halamannya sendiri dengan data terbaru; nama yang tertutup tampil •••• dan tidak pernah dikirim | sama dengan kotak Upgrade | penuh | penuh |
| Broker P&L (user 2026-12-27) | halamannya sendiri dengan data terbaru; nama yang tertutup tampil •••• dan tidak pernah dikirim | sama dengan kotak Upgrade | penuh | penuh |
| Leaderboard (user 2026-12-27) | halamannya sendiri; di panel dan tabel tertentu nama ditutup oleh halaman (di panel lain nama itu memang tampil) | sama dengan kotak Upgrade | penuh | penuh |
| Pattern Scan (user 2026-12-27) | halamannya sendiri dengan data terbaru; nama yang tertutup tampil •••• dan tidak pernah dikirim | sama dengan kotak Upgrade | penuh | penuh |
| Monitor, Admin | tersembunyi | tersembunyi | tersembunyi | tersembunyi (hanya beta) |
| Contact support | tidak | ya | ya | ya |
| Indikator I61-I68 dan FL53-FL62 (user 2026-12-27: "termasuk indikator baru"), di Terminal, Alerts dan Screener | tidak | tidak | ya | ya |
| Item yang masih tahap lab, timeframe intraday Screener lama dan Backtest | tidak | tidak | tidak | tidak |
| Strategy Monitor (user 2026-12-27: halaman terpisah, dibangun sebagai tab lab beta untuk admin, EXEC-STRATEGY-ENGINE) | tidak | tidak | tidak | tidak (hanya beta) |
| AI Screener (user 2026-12-27: "tidak ke live") | tidak | tidak | tidak | tidak (hanya beta) |
| Chat AI di panel kanan Terminal (UD1034, 2026-12-29; memakai hak AI Screener) | tidak | tidak | tidak | tidak (hanya beta) |
| Connector Screener untuk Claude (user 2026-12-28: "untuk saya dulu, for now."; satu kunci, memakai hak AI Screener) | tidak | tidak | tidak | tidak (hanya beta) |
| Aset di luar saham Indonesia di Terminal (crypto; data set `assets`, tahap lab; user 2026-12-24: beta, admin saja) dan indikator khusus crypto (funding dan sejenisnya; user 2026-12-27: "tidak ke live") | tidak | tidak | tidak | tidak (hanya beta) |

Catatan user untuk tidak login dan Free: klik di luar yang diizinkan membuka halaman login (tidak login) atau paywall
(Free); keadaan hover tetap aktif. Terminal "tahap berikutnya" dibangun tetapi mati sampai user memberi go ("Sampai saya
kasih go nanti"). Alat gambar Terminal: tombolnya membuka kotak Sign in (tidak login) atau kotak upgrade (Free)
(user 2026-12-15: "Tombol alat gambar membuka kotak sign in atau upgrade."). Multi-chart (SY6, user 2026-12-16: "boleh" dan "A"): halaman
Terminal membuka beberapa chart menurut hak `terminal.multichart` dan jumlah `terminal.charts_max`, bukan menurut nama
paket; tanpa hak, tombol susunan chart tampil terkunci dan membuka kotak Sign in (tidak login) atau kotak upgrade.
Tidak ada pertanyaan terbuka pada tabel ini.

**Keputusan user 2026-12-27 (EXEC-LIVE-PARITY), sudah masuk tabel di atas:** Paid membuka semua halaman beta, termasuk Leaderboard, Broker P&L, Pattern Scan, tab di dalam EDGE dan indikator baru
("B. Buka semua, termasuk indikator baru: paling mirip beta, tetapi rumusnya bisa dibaca orang."); di live hanya ada Screener baru ("yang ada di live nanti hanya new screener, old screener tidak ada"); Backtest hilang untuk semua, admin juga
("tidak ada backtest"); crypto tetap mati; Contact support tetap untuk yang login dan alamat situs membuka contoh Overview untuk yang tidak login ("A1 B1"). Ditanyakan, terbuka: EDGE algo di Flow Timeline, band candle, periode Custom di halaman
utama Broker P&L (`EXEC.md`, UD721) tetap di beta sampai dijawab.

**Keputusan user 2026-12-28 sampai 2027-01-02 (EXEC-VISITOR-LIVE), sudah masuk tabel di atas:** tidak login dan Free melihat kesebelas halaman itu sendiri, bukan contoh yang terkunci ("pakai yang ini", "ini langsung di pasang ke live", "Semua sekaligus"). Apa yang
boleh ditekan per halaman ada di `apps/edge-bff/catalog/visitor_rules.json`. Kalimat lama "klik di luar yang diizinkan membuka halaman login" berarti kotak di atas halaman yang diburamkan (`static/edge-gate.js`). Lewat EDGE_VISITOR_VIEW=old pada edge-bff-live
semuanya kembali seperti tabel 2026-12-15.

**Mengubah hak Screener untuk satu paket** (lima hak pilihan user 2026-12-27; `apps/edge-bff/app/screener2_rights.py`): satu baris `edge_bff.plan_capabilities` per hak, lewat langkah yang tercatat, tanpa deploy; server dan
halaman mengikuti pada permintaan berikutnya. Paket yang diberi `screener2.view` membuka halamannya, bukan lagi contohnya.

| Hak | Arti | Tanpa barisnya |
|---|---|---|
| `screener2.rows` | jumlah saham yang tampil, perusahaan terbesar dulu; halaman menulis "10 of 25" | semua saham |
| `screener2.run_presets` | menjalankan preset mana pun | hanya preset pembuka halaman |
| `screener2.change_filters` | mengubah filter, membuat kondisi sendiri, menyimpan dan membuka screen sendiri | terkunci, klik membuka kotak login atau upgrade |
| `screener2.conditions` | jumlah kondisi per screen, paling banyak 20; preset selalu utuh | 20 |
| `screener2.saved_screens` | jumlah screen tersimpan | 200 |

## 2. Hak sekarang, menurut kode di commit ini

Sumbernya `verification/records/plan_rights.json` (paket dan haknya menurut migrasi), `apps/edge-bff/catalog/releases.json`
(tahap tab) dan `principal.BETA_ONLY_PAGES`. Tabel ini menggambarkan kode di commit yang memuatnya: situs live
menjalankannya sesudah commit itu dipromosikan dan migrasinya diterapkan. Perubahan hak lewat halaman admin pada database
yang berjalan tidak terbaca di sini.

<!-- access-matrix:start -->

Ditulis oleh `scripts/access_matrix_doc.py --write`; jangan diedit dengan tangan.

### Hak per modul di situs live, menurut data paket sekarang

| Modul (tab) | Tidak login (paket `guest`) | Login tanpa langganan (paket `free`) | Paid (paket `paid`) | Admin (paket `admin`) |
|---|---|---|---|---|
| Terminal (`terminal`) | terbatas (Terminal data sets: price, live_hourly, broker_closed; Terminal indicators: tidak ada; Terminal tickers: BBCA) | terbatas (Terminal data sets: price, live_hourly, broker_closed, intraday; Terminal indicators: tidak ada; Terminal tickers: BBCA) | penuh | penuh |
| Backtest (`backtest`) | tidak ada (hanya beta) | tidak ada (hanya beta) | tidak ada (hanya beta) | tidak ada (hanya beta) |
| Screener (`screener`) | tidak ada (hanya beta) | tidak ada (hanya beta) | tidak ada (hanya beta) | tidak ada (hanya beta) |
| Watchlist (`watchlist`) | contoh | contoh | penuh | penuh |
| Radar (`radar`) | contoh | contoh | penuh | penuh |
| Market Overview (`overview`) | contoh | contoh | penuh | penuh |
| support (`support`) | tidak | ya (send) | ya (send) | penuh |
| plans (`plans`) | tanpa hak sendiri | tanpa hak sendiri | tanpa hak sendiri | tanpa hak sendiri |
| Sector Analysis (`sector`) | contoh | contoh | penuh | penuh |
| Corporate Actions (`corp_actions`) | contoh | contoh | penuh | penuh |
| Broker P&L (`broker_pnl`) | contoh | contoh | penuh | penuh |
| Leaderboard (`leaderboard`) | contoh | contoh | penuh | penuh |
| Pattern Scan (`pattern_scan`) | contoh | contoh | penuh | penuh |
| Screener (`screener2`) | contoh | contoh | penuh | penuh |
| AI Screener (`ai_screener`) | tidak ada (tahap lab) | tidak ada (tahap lab) | tidak ada (tahap lab) | tidak ada (tahap lab) |
| Strategy Monitor (`strategy_monitor`) | tidak ada (tahap lab) | tidak ada (tahap lab) | tidak ada (tahap lab) | tidak ada (tahap lab) |
| Alerts (`alerts`) | contoh | contoh | penuh | penuh |
| admin (`admin`) | tidak ada (hanya beta) | tidak ada (hanya beta) | tidak ada (hanya beta) | tidak ada (hanya beta) |
| Monitor (`monitor`) | tidak ada (hanya beta) | tidak ada (hanya beta) | tidak ada (hanya beta) | tidak ada (hanya beta) |

Aturannya (`apps/edge-bff/app/principal.py` `tab_state`): yang pertama dipegang dari `<tab>.view` ("penuh"; "terbatas" bila ada hak yang menyebut isinya satu per satu; admin lewat `*`), `<tab>.example` ("contoh") dan `<tab>.teaser` ("terkunci": tab tetap di menu dan membuka kartu Sign in atau kotak upgrade). Tidak memegang satu pun: "tidak ada", tab hilang dari menu dan alamatnya. Halaman hanya-beta dan tab tahap lab tidak pernah dibuka di live, juga untuk admin.

### Setiap hak yang dipegang sebuah paket

| Hak | Arti singkat | `guest` | `free` | `paid` | `admin` |
|---|---|---|---|---|---|
| `*` | Everything | - | - | - | ya |
| `alerts.example` | Alerts example | ya | ya | - | - |
| `alerts.teaser` | Alerts locked card | ya | ya | - | - |
| `alerts.view` | Alerts | - | - | ya | - |
| `broker_pnl.criterion` | Broker P&L criteria | - | - | tahap released | - |
| `broker_pnl.example` | Broker P&L example | ya | ya | - | - |
| `broker_pnl.teaser` | Broker P&L locked card | ya | ya | - | - |
| `broker_pnl.view` | Broker P&L | - | - | ya | - |
| `corp_actions.example` | Corporate Actions example | ya | ya | - | - |
| `corp_actions.teaser` | Corporate Actions locked card | ya | ya | - | - |
| `corp_actions.view` | Corporate Actions | - | - | ya | - |
| `leaderboard.example` | Leaderboard example | ya | ya | - | - |
| `leaderboard.teaser` | Leaderboard locked card | ya | ya | - | - |
| `leaderboard.view` | Leaderboard | - | - | ya | - |
| `monitor.example` | Monitor example | - | ya | ya | - |
| `overview.example` | Market Overview example | ya | ya | - | - |
| `overview.view` | Market Overview | - | - | ya | - |
| `pattern_scan.example` | Pattern Scan example | ya | ya | - | - |
| `pattern_scan.teaser` | Pattern Scan locked card | ya | ya | - | - |
| `pattern_scan.view` | Pattern Scan | - | - | ya | - |
| `radar.example` | Radar example | ya | ya | - | - |
| `radar.view` | Radar | - | - | ya | - |
| `screener.candle_pattern` | Screener candle patterns | - | - | tahap released | - |
| `screener.example` | Screener example | ya | ya | - | - |
| `screener.metric` | Screener metrics | - | - | tahap released | - |
| `screener.preset` | Screener presets | - | - | tahap released | - |
| `screener.run` | Run screens | - | - | ya | - |
| `screener.saved_items` | Saved screens (saved items) | - | - | 50 | - |
| `screener.view` | Screener | - | - | ya | - |
| `screener2.change_filters` | Your own conditions and filters | - | - | ya | - |
| `screener2.conditions` | Conditions per screen (conditions) | - | - | 20 | - |
| `screener2.example` | Screener example | ya | ya | - | - |
| `screener2.run_presets` | Ready-made screens | - | - | ya | - |
| `screener2.saved_screens` | Saved screens (saved screens) | - | - | 50 | - |
| `screener2.view` | Screener | - | - | ya | - |
| `sector.example` | Sector Analysis example | ya | ya | - | - |
| `sector.view` | Sector Analysis | - | - | ya | - |
| `support.send` | Contact support | - | ya | ya | - |
| `terminal.alert_emails_day` | Alert emails a day (emails) | - | - | 20 | - |
| `terminal.alerts` | Alerts | - | - | ya | - |
| `terminal.alerts_max` | Alerts held (alerts) | - | - | 25 | - |
| `terminal.assets` | Other assets | - | - | ya | - |
| `terminal.charts_max` | Charts at once (charts) | - | 4 | 4 | - |
| `terminal.compare` | Compare tickers | - | - | ya | - |
| `terminal.dataset` | Terminal data sets | price, live_hourly, broker_closed | price, live_hourly, broker_closed, intraday | semua | - |
| `terminal.drawings` | Chart drawings | - | - | ya | - |
| `terminal.drawings_max` | Places with drawings (places) | - | - | 5000 | - |
| `terminal.files_per_hour` | Data files per hour (files) | - | 300 | 1500 | - |
| `terminal.flow_indicator` | Terminal Flow indicators | - | - | tahap released | - |
| `terminal.history_days` | Terminal history (days) | 730 | 730 | - | - |
| `terminal.indicator` | Terminal indicators | tidak ada | tidak ada | tahap released | - |
| `terminal.layouts` | Saved layouts | - | - | ya | - |
| `terminal.layouts_max` | Saved layouts (layouts) | - | - | 50 | - |
| `terminal.line_alerts_max` | Line alerts held (alerts) | - | - | 5 | - |
| `terminal.live_streams` | Live price streams (streams) | - | 6 | 6 | - |
| `terminal.megabytes_per_day` | Data per day (megabytes) | - | 500 | 2000 | - |
| `terminal.multichart` | Multi-chart | - | ya | ya | - |
| `terminal.presets` | Indicator presets | - | - | ya | - |
| `terminal.presets_max` | Saved indicator presets (presets) | - | - | 100 | - |
| `terminal.tickers` | Terminal tickers (tickers) | BBCA | BBCA | - | - |
| `terminal.tickers_per_day` | Tickers per day (tickers) | - | 200 | 200 | - |
| `terminal.tickers_per_hour` | Tickers per hour (tickers) | - | 60 | 60 | - |
| `terminal.view` | Terminal | ya | ya | ya | - |
| `watchlist.example` | Watchlist example | ya | ya | - | - |
| `watchlist.indicators` | Watchlist indicators (indicators) | - | - | 8 | - |
| `watchlist.lists` | Watchlists (lists) | - | - | 20 | - |
| `watchlist.per_list` | Tickers per watchlist (tickers) | - | - | 50 | - |
| `watchlist.view` | Watchlist | - | - | ya | - |

Hak yang ada tetapi tidak dipegang paket mana pun (hanya admin lewat `*`, di luar yang hanya-beta atau lab): `admin.access`, `admin.manual`, `ai_screener.view`, `backtest.candle_pattern`, `backtest.example`, `backtest.flow_point_in_time`, `backtest.max_timeframes`, `backtest.queued_jobs`, `backtest.run`, `backtest.teaser`, `backtest.timeframe`, `backtest.view`, `broker_pnl_lab.custom`, `monitor.chat`, `monitor.model`, `monitor.teaser`, `monitor.view`, `overview.teaser`, `radar.teaser`, `screener.max_timeframes`, `screener.teaser`, `screener.timeframe`, `screener2.rows`, `screener2.teaser`, `sector.teaser`, `strategy_monitor.view`, `terminal.example`, `terminal.teaser`, `watchlist.teaser`.

<!-- access-matrix:end -->

## 3. Selisih antara yang dituju dan sekarang

| Modul | Sekarang | Dituju | Ditutup oleh |
|---|---|---|---|
| Terminal, Free | harga BBCA hari ini per jam (`live_hourly` released, migrasi `20261216_050`) | sama | berlaku di situs live sejak 2026-12-17 (`6151225e`, migrasi diterapkan; user: "Deploy semua: push main, pindah live, migrasi 050") |
| Terminal, tidak login | candle hari ini diperbarui per jam, berjeda di atas 10 menit (`live_hourly` released, migrasi `20261216_050`) | sama | berlaku di situs live sejak 2026-12-17 (`6151225e`; dibaca dari luar: candle BBCA 200, BBRI 403) |
| Terminal, Paid | harga tertunda paling lama 10 menit di semua ticker (`live` released; paket Paid memegangnya lewat `{"all": true}`); uji beban 1.000 aliran lolos 2026-12-17 | sama | berlaku di situs live sejak 2026-12-17 (`6151225e`) |
| Terminal tahap berikutnya | data broker BBCA tertutup | terbuka untuk tidak login dan Free, sesudah go user | migrasi `20261215_054` (ditulis, ditahan sampai go user; tidak ikut promosi) |
| Radar | contoh | contoh, klik membuka login atau paywall | langkah 3 |

Baris yang tidak ada di tabel ini sudah sama.

### Sudah berlaku di situs live

EXEC-LIVE-PARITY (promosi 2026-12-27, `live` `5827ebeaf`, migrasi `20261227_060` dan `_070`): Paid membuka Screener baru, Leaderboard, Broker P&L,
Pattern Scan, Alerts, tab di dalam EDGE dan indikator baru; Backtest dan Screener lama hanya di beta (sejak 2026-12-28 di beta pun tidak ada: kedua mesinnya dimatikan, UD974,
user: "Matikan keduanya"; halaman yang mesinnya tidak punya alamat tidak ditawarkan, `principal.engineless_pages`). Dicoba di situs live hari itu sebagai pengunjung, akun Free
dan akun Paid (`verification/edge_multiuser/live_parity/pages_check.cjs`).

Baris yang sebelumnya di bagian ini (Overview dan Sector Analysis hanya tampilan depan, Backtest hanya admin,
Leaderboard terkunci untuk tidak login dan Free, alat gambar dan multi-chart menurut hak, intraday BBCA untuk Free)
berlaku di situs live sejak promosi 2026-12-16 (`live` `2efd0af0`; migrasi `20261215_052` dan `_053` diterapkan hari
itu, `_050`, `_051`, `_055` sebelumnya; RAILWAY_CHANGELOG.md).

"Halaman login atau paywall" di tabel user dibangun sebagai kotak Sign in dan kotak upgrade yang sudah ada (belum ada
halaman paywall tersendiri); ini asumsi yang disampaikan ke user.

## 4. Cara memperbarui

- Hak paket, hak baru, tahap tab atau `BETA_ONLY_PAGES` berubah: di commit yang sama jalankan
  `EDGE_WRITE_PLAN_RIGHTS=1 pytest apps/edge-bff/tests/test_plan_rights_snapshot.py` (menulis ulang
  `plan_rights.json` dari database tes yang memuat semua migrasi) bila paket atau hak yang berubah, lalu
  `python3 scripts/access_matrix_doc.py --write`, lalu sesuaikan bagian 1 dan 3.
- Keputusan user tentang hak: ubah bagian 1 dengan tanggal dan kata user, catat di `EXEC.md`, lalu bagian 3.
- Selisih yang tertutup dihapus dari bagian 3 di commit yang menutupnya.
- Penjaga: `scripts/tests/test_access_matrix_doc.py` (bagian 2 sama dengan sumbernya, setiap push) dan
  `apps/edge-bff/tests/test_plan_rights_snapshot.py` (`plan_rights.json` sama dengan hasil migrasi).
