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

## 1. Hak yang dituju (keputusan user 2026-12-15)

| Modul | Tidak login | Login Free | Paid | Admin |
|---|---|---|---|---|
| Homepage tab workspace | tidak ada | tidak ada | tidak ada | tidak ada (hanya beta) |
| Terminal | BBCA; harga 730 hari; Statistics; Flow Timeline, Broker activity, Events tampil terkunci; klik lain membuka halaman login. Harga BBCA hari ini diperbarui per jam dengan jeda di atas 10 menit, satu chart, D/W/M; tanpa intraday dan multi-chart ("Data update per jam saja for now"; "Ok A saja."); tombol susunan chart tampil terkunci dan membuka kotak Sign in (user 2026-12-16: "A") | sama, klik lain membuka paywall; ditambah harga live BBCA di jam bursa, timeframe intraday, multi-chart | semua ticker dan data, indikator rilis, gambar, layout, compare, aset lain, preset; harga live dan multi-chart di semua ticker; paling banyak 4 chart, untuk Free dan Paid sama ("free 4, paid 4") | semua yang rilis |
| Terminal, tahap berikutnya (disiapkan, mati sampai go user) | data broker BBCA; Statistics dan Broker activity bisa diklik | sama | - | - |
| Overview, Sector Analysis | hanya tampilan depan; setiap klik membuka halaman login; hover tetap | sama, setiap klik membuka paywall | penuh | penuh |
| Watchlist | contoh (LQ45) | contoh | penuh: 20 daftar, 50 ticker | penuh |
| Radar, Screener | contoh; klik membuka halaman login | contoh; klik membuka paywall | penuh (Screener 50 screen tersimpan) | penuh |
| Backtest | hilang sepenuhnya (tidak di menu, tidak ada kartu) | hilang sepenuhnya | hilang sepenuhnya | penuh |
| Corporate Actions | kartu Sign in | kotak upgrade | penuh | penuh |
| Broker P&L | kartu Sign in | kotak upgrade | terkunci (belum ada paket) | terbuka |
| Leaderboard | kartu Sign in | kotak upgrade | tersembunyi | tersembunyi |
| Monitor, Admin | tersembunyi | tersembunyi | tersembunyi | tersembunyi (hanya beta) |
| Contact support | tidak | ya | ya | ya |
| Indikator lab, timeframe intraday Screener dan Backtest | tidak | tidak | tidak | tidak |

Catatan user untuk tidak login dan Free: klik di luar yang diizinkan membuka halaman login (tidak login) atau paywall
(Free); keadaan hover tetap aktif. Terminal "tahap berikutnya" dibangun tetapi mati sampai user memberi go ("Sampai saya
kasih go nanti"). Alat gambar Terminal: tombolnya membuka kotak Sign in (tidak login) atau kotak upgrade (Free)
(user 2026-12-15: "Tombol alat gambar membuka kotak sign in atau upgrade."). Multi-chart (SY6, user 2026-12-16: "boleh" dan "A"): halaman
Terminal membuka beberapa chart menurut hak `terminal.multichart` dan jumlah `terminal.charts_max`, bukan menurut nama
paket; tanpa hak, tombol susunan chart tampil terkunci dan membuka kotak Sign in (tidak login) atau kotak upgrade.
Tidak ada pertanyaan terbuka pada tabel ini.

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
| Terminal (`terminal`) | terbatas (Terminal data sets: price; Terminal indicators: tidak ada; Terminal tickers: BBCA) | terbatas (Terminal data sets: price, intraday; Terminal indicators: tidak ada; Terminal tickers: BBCA) | penuh | penuh |
| Backtest (`backtest`) | tidak ada | tidak ada | tidak ada | penuh |
| Screener (`screener`) | contoh | contoh | penuh | penuh |
| Watchlist (`watchlist`) | contoh | contoh | penuh | penuh |
| Radar (`radar`) | contoh | contoh | penuh | penuh |
| Market Overview (`overview`) | contoh | contoh | penuh | penuh |
| support (`support`) | tidak | ya (send) | ya (send) | penuh |
| Sector Analysis (`sector`) | contoh | contoh | penuh | penuh |
| Corporate Actions (`corp_actions`) | terkunci (kartu Sign in) | terkunci (kotak upgrade) | penuh | penuh |
| Broker P&L (`broker_pnl`) | terkunci (kartu Sign in) | terkunci (kotak upgrade) | terkunci (kotak upgrade) | penuh |
| Leaderboard (`leaderboard`) | terkunci (kartu Sign in) | terkunci (kotak upgrade) | tidak ada (hanya beta) | tidak ada (hanya beta) |
| admin (`admin`) | tidak ada (hanya beta) | tidak ada (hanya beta) | tidak ada (hanya beta) | tidak ada (hanya beta) |
| Monitor (`monitor`) | tidak ada (hanya beta) | tidak ada (hanya beta) | tidak ada (hanya beta) | tidak ada (hanya beta) |

Aturannya (`apps/edge-bff/app/principal.py` `tab_state`): yang pertama dipegang dari `<tab>.view` ("penuh"; "terbatas" bila ada hak yang menyebut isinya satu per satu; admin lewat `*`), `<tab>.example` ("contoh") dan `<tab>.teaser` ("terkunci": tab tetap di menu dan membuka kartu Sign in atau kotak upgrade). Tidak memegang satu pun: "tidak ada", tab hilang dari menu dan alamatnya. Halaman hanya-beta dan tab tahap lab tidak pernah dibuka di live, juga untuk admin.

### Setiap hak yang dipegang sebuah paket

| Hak | Arti singkat | `guest` | `free` | `paid` | `admin` |
|---|---|---|---|---|---|
| `*` | Everything | - | - | - | ya |
| `broker_pnl.teaser` | Broker P&L locked card | ya | ya | ya | - |
| `corp_actions.teaser` | Corporate Actions locked card | ya | ya | - | - |
| `corp_actions.view` | Corporate Actions | - | - | ya | - |
| `leaderboard.teaser` | Leaderboard locked card | ya | ya | - | - |
| `monitor.example` | Monitor example | - | ya | ya | - |
| `overview.example` | Market Overview example | ya | ya | - | - |
| `overview.view` | Market Overview | - | - | ya | - |
| `radar.example` | Radar example | ya | ya | - | - |
| `radar.view` | Radar | - | - | ya | - |
| `screener.candle_pattern` | Screener candle patterns | - | - | tahap released | - |
| `screener.example` | Screener example | ya | ya | - | - |
| `screener.metric` | Screener metrics | - | - | tahap released | - |
| `screener.preset` | Screener presets | - | - | tahap released | - |
| `screener.run` | Run screens | - | - | ya | - |
| `screener.saved_items` | Saved screens (saved items) | - | - | 50 | - |
| `screener.view` | Screener | - | - | ya | - |
| `sector.example` | Sector Analysis example | ya | ya | - | - |
| `sector.view` | Sector Analysis | - | - | ya | - |
| `support.send` | Contact support | - | ya | ya | - |
| `terminal.assets` | Other assets | - | - | ya | - |
| `terminal.charts_max` | Charts at once (charts) | - | 4 | 4 | - |
| `terminal.compare` | Compare tickers | - | - | ya | - |
| `terminal.dataset` | Terminal data sets | price | price, intraday | semua | - |
| `terminal.drawings` | Chart drawings | - | - | ya | - |
| `terminal.drawings_max` | Places with drawings (places) | - | - | 5000 | - |
| `terminal.files_per_hour` | Data files per hour (files) | - | 300 | 300 | - |
| `terminal.flow_indicator` | Terminal Flow indicators | - | - | tahap released | - |
| `terminal.history_days` | Terminal history (days) | 730 | 730 | - | - |
| `terminal.indicator` | Terminal indicators | tidak ada | tidak ada | tahap released | - |
| `terminal.layouts` | Saved layouts | - | - | ya | - |
| `terminal.layouts_max` | Saved layouts (layouts) | - | - | 50 | - |
| `terminal.megabytes_per_day` | Data per day (megabytes) | - | 500 | 500 | - |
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

Hak yang ada tetapi tidak dipegang paket mana pun (hanya admin lewat `*`, di luar yang hanya-beta atau lab): `admin.access`, `admin.manual`, `backtest.candle_pattern`, `backtest.example`, `backtest.flow_point_in_time`, `backtest.max_timeframes`, `backtest.queued_jobs`, `backtest.run`, `backtest.teaser`, `backtest.timeframe`, `backtest.view`, `broker_pnl.criterion`, `broker_pnl.view`, `broker_pnl_lab.custom`, `leaderboard.view`, `monitor.chat`, `monitor.model`, `monitor.teaser`, `monitor.view`, `overview.teaser`, `radar.teaser`, `screener.max_timeframes`, `screener.teaser`, `screener.timeframe`, `sector.teaser`, `terminal.example`, `terminal.teaser`, `watchlist.teaser`.

<!-- access-matrix:end -->

## 3. Selisih antara yang dituju dan sekarang

| Modul | Sekarang | Dituju | Ditutup oleh |
|---|---|---|---|
| Terminal, Free | harga penutupan BBCA, D/W/M dan intraday (dalam 730 hari); satu chart (situs live menjalankan kode lama; migrasi `20261215_055` belum diterapkan) | ditambah harga live BBCA di jam bursa dan multi-chart sampai 4 chart di halaman ("free 4, paid 4") | EXEC-SYNC-15DES langkah 4 (harga live tahap 2); multi-chart: migrasi `20261215_055` lalu promosi `live` (kode sudah di branch) |
| Terminal, tidak login | harga penutupan BBCA, diperbarui sesudah penutupan | candle hari ini diperbarui per jam, berjeda di atas 10 menit (user: "Ok A saja.") | langkah 4 (mekanisme per jam, baru) |
| Terminal, Paid | tanpa harga live; satu chart (situs live menjalankan kode lama; migrasi `20261215_055` belum diterapkan) | harga live dan multi-chart di semua ticker (user: "Y"), sampai 4 chart ("free 4, paid 4") | langkah 4; multi-chart: migrasi `20261215_055` lalu promosi `live` (kode sudah di branch) |
| Terminal tahap berikutnya | data broker BBCA tertutup | terbuka untuk tidak login dan Free, sesudah go user | migrasi `20261215_054` (ditulis, ditahan sampai go user; tidak ikut promosi) |
| Radar, Screener | contoh | contoh, klik membuka login atau paywall | langkah 3 |

Baris yang tidak ada di tabel ini sudah sama.

### Sudah sama di kode commit ini, belum di situs live

Bagian 2 dibaca dari kode dan migrasi commit ini. Hal-hal di bawah baru berlaku di situs live sesudah migrasinya
diterapkan dan `live` dipindahkan (keduanya dengan konfirmasi user, `LIVE_PROMOTION.md`); sampai saat itu situs live masih
seperti kolom "Sebelumnya".

| Modul | Sebelumnya (situs live sekarang) | Di kode commit ini | Berlaku sesudah |
|---|---|---|---|
| Overview, Sector Analysis | contoh: filter dan tab berjalan | hanya tampilan depan; hover tetap, setiap klik membuka kotak Sign in (tidak login) atau kotak upgrade (Free) | promosi `live` |
| Backtest | contoh untuk tidak login dan Free, penuh untuk Paid | hanya admin; tidak ada di menu dan alamatnya dialihkan untuk yang lain | migrasi `20261215_052`, diterapkan bersama promosi `live` |
| Leaderboard | tersembunyi untuk semua (hanya beta) | kartu Sign in (tidak login) dan kotak upgrade (Free); tidak ada untuk Paid dan admin | migrasi `20261215_051` lalu promosi `live` |
| Terminal, alat gambar (tidak login dan Free) | tombol alat gambar berjalan tanpa kotak; gambarnya tidak disimpan | setiap tombol alat gambar, isi menunya dan pintasan Alt membuka kotak Sign in (tidak login) atau kotak upgrade (Free); tombol kursor, Magnet dan hapus gambar tetap; Paid menggambar seperti biasa. Diukur di browser 2026-12-15: klik lain di luar hak (Add asset, Corporate actions, Saved layouts, Broker data, ticker selain BBCA, indikator) sudah membuka kotak; Statistics, D/W/M, Candle/Line, Price/Return dan layar penuh memang hak Free | promosi `live` |
| Terminal, multi-chart | satu chart untuk semua (grid hanya di build lab, yang dilihat admin di beta) | grid ada di build publik dan mengikuti hak: tidak login satu chart, tombol susunan tampil terkunci dan membuka kotak Sign in; Free dan Paid sampai 4 chart (jumlah dari `terminal.charts_max`; susunan di atas jumlah paket tampil terkunci dan membuka kotak upgrade); layout tersimpan memuat susunannya hanya untuk pemegang `terminal.layouts` (Paid). Chart baru memakai timeframe yang dipegang paket, tanpa kotak. Diukur di browser 2026-12-16 (`multichart_rights_check.mjs`, `tests/test_tab_states_browser.py`) | migrasi `20261215_055`, lalu promosi `live` |
| Terminal, Free: intraday | timeframe intraday terkunci | timeframe intraday BBCA terbuka, dipotong ke 730 hari terakhir | deploy terminal-api commit ini, lalu migrasi `20261215_053` bersama promosi `live` |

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
