# RECHECK: perbaikan yang menunggu uji ulang

> Ditulis oleh `scripts/recheck_doc.py` dari `verification/records/recheck_ledger.json`. Jangan edit file ini:
> ubah ledger, lalu jalankan `python3 scripts/recheck_doc.py --write` (dicek oleh
> `scripts/tests/test_recheck_doc.py`).

Daftar setiap perbaikan yang belum diuji oleh agen selain pembuatnya, untuk semua eksekusi (AGENTS.md "Findings
and fixes", aturan 8; keputusan user 2026-11-24, EXEC-RECHECK-LIST). Ledger memuat satu baris per temuan, dengan
kunci run + id temuan.

- Uji ulang berjalan hanya dengan persetujuan eksplisit user, setiap kali, dengan model dan tingkat berpikir
  (effort) yang dipilih user. Agen tidak pernah memulainya sendiri.
- Uji ulang yang disetujui mengambil itemnya dari daftar di bawah. Setiap agen menerima temuan asli dari ledger
  (`finding`; untuk baris dari ledger langkah 8: `title` dan `recheck_action`), bukan ringkasan perbaikan.
- Agen mereproduksi kegagalan asli, mencari mekanisme yang sama di tempat lain, dan memeriksa collateral damage:
  tes dari file yang disentuh commit perbaikan, serta halaman dan worker yang memakai file itu.
- Hasilnya (fixed, partly, not fixed, cannot tell) ditulis ke ledger di tugas yang sama, lalu file ini ditulis
  ulang.

## Fitur baru menunggu cek pertama: 347 item

Fitur yang belum pernah dicek oleh agen mana pun (UD125, keputusan user 2026-12-05: daftar dulu, lalu dicek
sekaligus). Satu ronde cek yang disetujui user mengambil item ini bersama perbaikan di bawah; setiap agen menerima
`finding` (apa yang harus dicek), lalu temuannya menjadi baris sendiri dan baris fitur ini menjadi `checked`.

| Area | Kunci | Yang dicek | Commit | Berjalan di |
|---|---|---|---|---|
| Fitur: state terpilih dan hover grafik (EXEC-SELECT-HOVER) | `feature/select-hover-W1` | Corporate Actions: one selected event row, its mark on the History timeline, the tender "check the terms" mark | `d682ecc0` | live |
| Fitur: state terpilih dan hover grafik (EXEC-SELECT-HOVER) | `feature/select-hover-W2W3` | Sector page: one selected-row ribbon on every panel (UD109) | `40057d91`, `7236e39d` | live |
| Fitur: state terpilih dan hover grafik (EXEC-SELECT-HOVER) | `feature/select-hover-W4` | Hover, zoom and pan on eight charts (handoff v2, UD113 A, UD114 A) | `40398f1c`, `dd9be840` | live |
| Fitur: situs live sesudah promosi 2026-12-05 | `feature/live-2026-12-05-paid` | Sector Analysis and Corporate Actions as a paid account on the live site; free and visitor views | `c5ddd6a5` | live |
| Fitur: halaman Broker P&L (EXEC-BROKER-PNL) | `feature/broker-pnl` | The Broker P&L page end to end: database, publisher files, terminal-api queries, edge-bff routes, the page, the Accumulation criteria | `e6f30302`, `4bf18a9a`, `ccfa9199`, `a37c6ae0`, `b94d31ab`, `6c3c7e9e`, `26e91b82`, `4186ae92`, `73afa2cc` | live |
| Fitur: halaman Broker P&L (EXEC-BROKER-PNL) | `feature/broker-pnl-layout` | The Broker P&L page without its side panel: the Stocks table on the whole row, the Ticker picker in its head, Open in Terminal on the cost card | `886c7e33` | live |
| Fitur: halaman Broker P&L (EXEC-BROKER-PNL) | `feature/broker-pnl-returns-topn` | The Broker P&L Stocks table's Price 1W/1M/3M/YTD to the newest price, Depth and Nearest cost columns (UD129); Depth vs size Top 30/100/All (UD130) | `d8c43ef4`, `af0493a1` | live |
| Fitur: halaman Broker P&L (EXEC-BROKER-PNL) | `feature/broker-pnl-interactions` | Broker P&L: the scatter marker, the Custom popover, the full depth window with Ctrl-drag box zoom, issuer logos, the ticker search box | `b7b1d9bd`, `bfd0b0c9` | live |
| Fitur: halaman Broker P&L (EXEC-BROKER-PNL) | `feature/broker-pnl-ticker-box` | Broker P&L: the ticker filter as a search box with a floating, draggable picker; Top N within the zoomed view; the net lots pane note | `751f6984` | live |
| Fitur: halaman Broker P&L (EXEC-BROKER-PNL) | `feature/broker-pnl-universe-window` | Broker P&L: the Universe filter (sector, industry, index), the stock window's filters and stock search, type-to-search in windows, net lots by selection, picker placement | `c81edd5d` | live |
| Fitur: halaman Broker P&L (EXEC-BROKER-PNL) | `feature/broker-pnl-inventory-strips` | Broker P&L: the inventory panel's 10 layers and per-broker Corr. (definition A), one filter strip for every window, remove all brokers, pickers centred | `b64eba2a` | live |
| Fitur: halaman Broker P&L (EXEC-BROKER-PNL) | `feature/broker-pnl-window-revision` | Broker P&L: the windows revised by the user (each window's own filters, ten inventory layers, the Corr. as a number) | `eb36d620`, `a4f961df`, `835bef2f`, `3c5b3221`, `9971aaa6`, `fb8481f2`, `26910c68` | live |
| Fitur: halaman Broker P&L (EXEC-BROKER-PNL) | `feature/UD1047-depth-mark` | Broker P&L: Depth vs size marks the chosen stock on both axes | `872cd3542` | branch |
| Fitur: service broker-pnl-worker (EXEC-BROKER-PNL BP-SVC) | `feature/broker-pnl-worker` | The broker-pnl-worker (aggregate and Custom from the broker day files in memory), the publisher's broker days from 2025-01-02 and edge-bff's switch | `3271848c`, `1d722720`, `fafdc56b`, `cf0680bf` | live |
| Fitur: service broker-pnl-worker (EXEC-BROKER-PNL BP-SVC) | `feature/broker-pnl-worker-key` | The broker-pnl-worker's own terminal-api service account (UD132): /state, /xsection and the Broker P&L files only | `d5712fda` | live |
| Fitur: logo perusahaan di Screener dan Backtest | `feature/logos-screener-backtest` | Issuer logos beside the tickers of the Screener and the Backtest (the user 2026-12-06: "tambahkan company logo di screener dan backtest") | `62112bab` | live |
| Fitur: indikator lab baru (EXEC-ALPHA-INDICATORS) | `feature/alpha-indicators-I61-I62` | Lab technical indicators I61 Alpha Bullish Price Structure and I62 Alpha Block Money Anomaly | `4238b841` | live |
| Fitur: indikator lab baru (EXEC-ALPHA-INDICATORS) | `feature/alpha-indicators-FL53-FL56` | Lab Flow indicators FL53 Alpha Frequency Analyzer, FL54 Alpha Block Frequency Anomaly, FL55 Foreign Strength, FL56 Broker Strength | `4238b841` | live |
| Fitur: grup Alpha, FL53 dan Screener (EXEC-ALPHA-GROUP) | `feature/alpha-group-pickers` | An Alpha group in the indicator pickers of the Terminal, the Screener and the Backtest | `1f2b4241` | live |
| Fitur: grup Alpha, FL53 dan Screener (EXEC-ALPHA-GROUP) | `feature/fl53-colour-bars-above` | FL53 'Colour bars above': the FA bars above the chosen line in the user's colour | `1f2b4241` | live |
| Fitur: grup Alpha, FL53 dan Screener (EXEC-ALPHA-GROUP) | `feature/screener-ticker-plain` | The Screener table's ticker as plain dark text, no filled badge | `1f2b4241` | live |
| Fitur: grup Alpha, FL53 dan Screener (EXEC-ALPHA-GROUP) | `feature/screener-filter-icons-more-filters` | The Screener's active-filter icons open More filters at the filter's group | `1f2b4241` | live |
| Fitur: Terminal Broker Inventory dan tampilan (EXEC-TERMINAL-INV-UI) | `feature/terminal-inv-ui` | Terminal: Broker Inventory 3 movers + 2 sellers of the 20 most active that follow the chart (panel, FL52, FL23 and the point-in-time Backtest FL23), saved lists with added brokers marked by a circled A, the Auto-pick switch, the FL52 box redesign (two-row head, compact table, row highlight, axis badges), centred boxes; Indicators/Events underline, Price/Return pill, Brokers row B7, Loaders dropdowns, box switch and legend box button | `e4a7251a`, `08bcf1ef`, `0af0b2ca`, `3876a362`, `6a98a539`, `888d53ca`, `a7e28e48`, `c6bd8ead`, `d44d60ad` | live |
| Fitur: Leaderboard, data (publisher, terminal-api, broker-pnl-worker) | `feature/leaderboard-data` | Leaderboard data: leaderboard-day and leaderboard-nonreg (publisher), their terminal-api routes, the worker module for groups and Custom windows | `cb27a8f5`, `37f02224`, `f049bfa7`, `68e178a0`, `e102cdfd`, `b752dcac`, `85caaa23`, `2a0acd73`, `30802007` | live |
| Fitur: Leaderboard, halaman (Flow, Participants, Nego + Cash; beta saja) | `feature/leaderboard-page` | Leaderboard page: 20 panels over three tabs with expand windows, the sp-net/sp-cons windows as approved, b4/b5 windows, beta only | `c4fcd05b`, `113433d9`, `92d8ac92`, `b752dcac`, `2a0acd73` | live |
| Fitur: pemilih broker bersama Broker P&L dan Leaderboard (UD162) | `feature/ud162-broker-picker` | Broker: All \| Chosen on Broker P&L and the Leaderboard with one shared picker (revision 3): Domestic and Foreign per broker, a press on the code or name picks both, class chips with their own switches (Broker P&L), Selection card, Apply; Investor type All \| Domestic \| Foreign (Broker P&L) and Foreign \| Domestic (Leaderboard), greyed while Chosen; the Leaderboard group of brokers each with its own investor types (mix key); the meta broker_profile; MAX_BROKERS 240 | `08ce031a`, `179bfb22`, `95d06b87`, `aeacf11c` | live |
| Fitur: pemilih broker, kelas di Leaderboard dan tombol abu-abu (UD165) | `feature/ud165-picker` | The Leaderboard Chosen box has the class row (a class with its investor types; the toolbar Broker class back to All meanwhile); the Broker P&L picker greys a Domestic or Foreign switch without data in the period (the meta period_sides) | `7ea5a64e`, `05c484fc` | live |
| Fitur: daftar kode broker bernama, A pudar, kotak pas, label Y, label zoom (UD166-UD171) | `feature/ud166-ud171` | Terminal broker code lists with names, class dots and the chosen first (UD166); the faded A that gives a kept broker back to Auto-pick (UD170); boxes as tall as their rows to the chart area (UD171); Leaderboard Y value chip (UD167), stuck toolbar band (UD168), zoomed scatter labels (UD169); Broker P&L depth labels on faint dots (UD169) | `9d09ce5c` | live |
| Fitur: Backtest dan Screener intraday (EXEC-MULTI-TIMEFRAME) | `feature/multi-timeframe-data` | Intraday data for the Backtest and the Screener: the publisher's intraday-{tf} cross-sectional files and terminal-api /state intraday | `cb827f13`, `f8313907`, `7c2bf5a4`, `eb83b8e8` | live |
| Fitur: Backtest dan Screener intraday (EXEC-MULTI-TIMEFRAME) | `feature/multi-timeframe-backtest` | The Backtest on intraday bars (5m, 15m, 1h, 4h): as-of alignment, 2A, per-bar statistics, trials per timeframe | `6d797ade`, `9172e930` | live |
| Fitur: Backtest dan Screener intraday (EXEC-MULTI-TIMEFRAME) | `feature/multi-timeframe-screener` | The Screener on intraday bars (5m, 15m, 1h, 4h): a base timeframe, per-condition timeframes, the worker's intraday frames held on demand | `c2b4deef`, `a6638715`, `eb83b8e8` | live |
| Fitur: Backtest dan Screener intraday (EXEC-MULTI-TIMEFRAME) | `feature/multi-timeframe-plan-limit` | A plan's limit on the different timeframes one Screener screen or one Backtest combines (UD179 B, UD180 A: daily counts, one limit per product) | `5b25ab5d` | live |
| Fitur: Backtest dan Screener intraday (EXEC-MULTI-TIMEFRAME) | `feature/multi-timeframe-pages` | The Screener and Backtest pages offer only the timeframes the principal's worker accepts and choose them within the plan's cap (F4) | `2333be61`, `2eda9171`, `e8357c52` | live |
| Fitur: Backtest dan Screener intraday (EXEC-MULTI-TIMEFRAME) | `feature/multi-timeframe-verification` | The real-data checks of F5: daily golden tests (Backtest, Screener) and the intraday look-ahead check on real bars | `ff92b2f5` | live |
| Fitur: panel dan jendela Institutional vs Retail (UD188) | `feature/ud188-ir` | Institutional vs Retail small panel and window per the approved HTML (revision 10) | `559ab366` | live |
| Fitur: zoom Broker inventory dan peta Foreign x Domestic (UD188) | `feature/ud188-invfd` | Broker inventory and Foreign x Domestic map: zoom, stretch, refresh; the map window fills its height; point and row linked | `18e2c109`, `7770386c`, `21f8a09f` | live |
| Fitur: kontras garis referensi seperti Block Money (UD188) | `feature/ud188-contrast` | Reference-line contrast as Alpha Block Money on the 28 Flow indicators | `722554c5` | live |
| Fitur: tarik sumbu dari tampilan awal di semua chart (UD188) | `feature/ud188-zoom-all` | Every chart's axis stretches from its first view (the module's default view on every page) | `559ab366`, `21f8a09f` | live |
| Fitur: Broker P&L dan Leaderboard, pil Chosen dan catatan broker tanpa transaksi (UD188) | `feature/ud188-bp-lb` | Chosen pill "XA +1" with the full list on hover; the picker without grey; a chosen broker without a trade or position named on the toolbar | `c895321e` | live |
| Fitur: tab workspace EDGE (EXEC-WORKSPACE-TABS) | `feature/workspace-tabs` | Workspace tabs in the EDGE shell (beta only): strip, new tab search, Terminal ticker per tab, kept pages | `a7088265` | live |
| Fitur: tab workspace EDGE (EXEC-WORKSPACE-TABS) | `feature/workspace-tab-logo` | A Terminal workspace tab shows its issuer's logo in place of the page icon (beta tabs only) | `a6db5cc2` | live |
| Fitur: tab workspace EDGE (EXEC-WORKSPACE-TABS) | `feature/workspace-tab-price` | A Terminal tab shows its last close and daily change (UD194, shape C6) | `bf3252e0` | live |
| Fitur: worker candle 15m IDX ke Redis (EXEC-IDX-REDIS-PILOT) | `feature/idx-redis-pilot` | IDX 15m Redis pilot worker: universe from IDX_Stock_Universe by Ticker, per-type rules from Security Type, index bars without volume kept; closed-bar marking, 5-day retention and --compare (choices A and X, 2026-12-10) | `96d03663`, `b211ad0d`, `2acc1c11`, `dcfb19ff` | live |
| Fitur: harga live IDX (EXEC-IDX-REDIS-PILOT) | `feature/idx-redis-worker-v2` | IDX Redis worker v2: 5m, 15m, 1h, 4h and D, scope from the data, the sites' read-only Redis user | `565395dd` | live |
| Fitur: harga live IDX (EXEC-IDX-REDIS-PILOT) | `feature/edge-live-stream` | edge-bff live price stream GET /api/v1/live/bars (lab on the beta) | `00024232` | live |
| Fitur: harga live IDX (EXEC-IDX-REDIS-PILOT) | `feature/terminal-live-candles` | Terminal: live candles from Redis (last candle, volume, price indicators, Statistics, compare lines; lab on the beta) | `d6a6d6b4` | live |
| Fitur: harga live IDX (EXEC-IDX-REDIS-PILOT) | `feature/idx-redis-daily-check` | IDX Redis daily check: the session's closed Redis bars against the database, differences to Telegram | `7adda574` | live |
| Fitur: harga live IDX (EXEC-IDX-REDIS-PILOT) | `feature/terminal-live-glide` | Terminal: the newest live candle glides to its new values in 250 ms (UD228, CHART_INTERACTIONS.md C17) | `9b751e96066d16063907550e305c4a7b6ffc3115` | live |
| Fitur: harga live IDX (EXEC-IDX-REDIS-PILOT) | `feature/terminal-live-countdown` | Terminal: the countdown to the newest live candle's close under its price on the axis (UD229, CHART_INTERACTIONS.md C18) | `e7bb0f3cdfc5fd6f115791e2cd33ec849d69fc19` | live |
| Fitur: Terminal Institutional vs Retail (EXEC-IR-TIDY) | `feature/ir-section-controls` | Institutional vs Retail section: Rolling days and Display on one line when they fit, the formula line removed | `d30449f1` | live |
| Fitur: Terminal Institutional vs Retail (EXEC-IR-TIDY) | `feature/ir-window-rev9` | Institutional vs Retail window rebuilt from the approved revision 9 mockup | `27b59a8b` | live |
| Muat halaman: file shell, petunjuk baca, logo, Corporate Actions, katalog | `feature/first-read-hints` | The Screener, the Backtest and the Terminal start their first reads with their frame's document (UD199 option 2) | `0be09280` | live |
| Tampilan dan interaksi seragam di semua modul EDGE (sort, pilihan, jendela, hover, format angka, baris, legend, kolom cari) | `feature/ui-consistency` | One look and interaction across the EDGE pages (decisions 1A 3A 4 5 7 8 10, search-field focus, treemap selection) | `fa20310`, `bd637de`, `bf4632b`, `355a967`, `8063839`, `beb26dd`, `57b9ef9`, `347a713`, `3132bbc`, `437a27f`, `ee3a99e`, `ad38044`, `7136058`, `4fe507c8` | live |
| Tampilan dan interaksi seragam di semua modul EDGE (sort, pilihan, jendela, hover, format angka, baris, legend, kolom cari) | `feature/ui-enhance-batch` | The user's batch of UI items 1-13 (Leaderboard rank chart, scatter selection opsi 2, tabs, windows, Corporate Actions sort and widths, the workspace tab strip) | `e449e25b`, `608ee5f3`, `dd002770` | live |
| Terminal: geser dan zoom chart yang halus (main chart, Flow Timeline, Flow Timeline aset) | `feature/terminal-smooth-nav` | The Terminal's smooth navigation (the user's guide, interactions only) | `b5dd2bfc` | live |
| Smooth di semua chart EDGE yang bisa di-zoom; opsi 2 di semua scatter; heatmap Breadth berbentuk kotak | `feature/smooth-all` | Smooth on every chart that zooms, opsi 2 on every scatter, Breadth heat tiles | `8404d989`, `2fccf0c7` | live |
| EDGE: pemuatan halaman (PAGE_LOAD_ARCHITECTURE) | `feature/page-files-warm` | edge-bff fills its page-file caches at start, as the site's owner | `6af5df38` | live |
| Terminal multi-chart (EXEC-TERMINAL-MULTICHART fase 1, lab di beta) | `feature/terminal-multichart` | Terminal multi-chart: charts 2-4 as chart frames, arrangement picker, toolbar on the selected chart, Sync across charts, Maximise, Change interval | `2ca88231`, `72ea8de8` | live |
| Terminal multi-chart (EXEC-TERMINAL-MULTICHART fase 1, lab di beta) | `feature/terminal-multichart-layout-grid` | Terminal multi-chart: a saved layout holds the grid (arrangement, Sync switches, every chart's ticker, the settings of charts 2-4) | `230f19c6` | live |
| Delapan scatter (Terminal, Broker P&L, Leaderboard, Sector) di canvas dengan opsi B: luncuran 350 ms, angka sumbu memudar, titik membesar | `feature/smooth-scatter` | Opsi B on the eight scatters, card and window each (canvas, 350 ms ease-out, fading axis numbers, growing dots) | `84e56444` | live |
| Terminal multi-chart (EXEC-TERMINAL-MULTICHART, lab di beta) | `feature/terminal-multichart-batch-20261214` | Multi-chart batch of 2026-12-14 evening: Main badge, candle change, draggable borders, no menu scroll bar; full-height column borders (Corporate Actions) | `7f41db98` | live |
| Akun: notifikasi registrasi ke admin (EXEC-SYNC-15DES) | `feature/exec-sync-15des-registration-notice` | A verified registration tells the admins by email and Telegram, at once and as a daily summary | `18b4560f` | live |
| Hak akses: ACCESS_MATRIX.md (EXEC-SYNC-15DES) | `feature/exec-sync-15des-access-matrix` | ACCESS_MATRIX.md: the rights per kind of user, generated from the plan data and guarded | `18b4560f` | live |
| Hak akses: keadaan tab per jenis pengguna (EXEC-SYNC-15DES) | `feature/exec-sync-15des-tab-states` | Tab states: Backtest for the admin only, the Leaderboard's card, Overview and Sector as covers | `1afda0bf` | live |
| Hak akses: tahap berikutnya Terminal, ditahan (EXEC-SYNC-15DES) | `feature/exec-sync-15des-terminal-next-stage` | The Terminal's next stage as a held rights change: broker data for the visitor and the default plan | `8ad699e1` | live |
| Hak akses: intraday untuk paket berbatas riwayat (EXEC-SYNC-15DES) | `feature/exec-sync-15des-intraday-cut` | Intraday bars cut to a plan's history window; the default plan gains intraday | `08d58a68` | live |
| Hak akses: alat gambar Terminal tanpa hak terminal.drawings (EXEC-SYNC-15DES) | `feature/exec-sync-15des-drawing-lock` | Terminal drawing tools open the sign-in or the upgrade box for whoever does not hold terminal.drawings | `e5e8ec09` | live |
| Hak akses: multi-chart sebagai hak paket, bagian server (EXEC-SYNC-15DES) | `feature/exec-sync-15des-multichart-right` | Multi-chart layouts follow the plan: terminal.multichart and terminal.charts_max (server part) | `9bd13cdf` | live |
| Hak akses: multi-chart di halaman Terminal build publik (EXEC-SYNC-15DES) | `feature/exec-sync-15des-multichart-page` | Multi-chart in the public Terminal build, shown by the plan's right (page part) | `8020c8fd` | live |
| Dokumentasi KNOWN SLOP (R2) | `feature/known-slop-r2` | docs/known-slop: classes, checklist, probe, guard test, AGENTS.md mandate | `743402dc` | bukan kode |
| Pencarian indikator (Terminal, Screener, Backtest; R18) | `feature/r18-indicator-search` | one indicator search: abbreviations, initials, word starts, one typing slip | `05f4c9f98`, `8603bd064` | live |
| Tab baru: logo emiten di Recently opened (R8) | `feature/r8-recent-logos` | issuer logos on the new tab's Recently opened chips | `e968e9b4d` | live |
| Menu tambah broker: satu tampilan baris (R9) | `feature/r9-broker-rows` | one look for broker rows in every add-broker menu (option 1) | `8603bd064`, `8c641dc57` | live |
| Radar: ruang di atas kepala tabel Candidates (R11) | `feature/r11-radar-stuck-head` | room above the stuck Candidates head | `7b1728ea2` | live |
| Radar: kartu terpilih dengan bayangan lembut (R12) | `feature/r12-radar-card-selected` | the selected Radar card: a soft shadow, no black ring | `7b1728ea2` | live |
| Leaderboard: Shift + scroll di grafik peringkat (R13) | `feature/r13-rank-chart-shift-wheel` | Shift + wheel moves the rank chart along the ranks | `3fa71824a` | live |
| Sector Analysis: titik terpilih di scatter kartu (R14) | `feature/r14-sector-selected-dot` | the selected dot of the Sector card scatters as the Leaderboard's Net foreign vs price | `52c23d4ff` | live |
| Broker P&L: garis atas kepala tabel Stocks (R15) | `feature/r15-bpnl-stocks-rule` | a rule over the Stocks table's column heads, as the Radar's | `e782d0fb5`, `15fd10aed` | live |
| Broker P&L: perbesar tabel di jendela saham (R16) | `feature/r16-bpnl-enlarge-tables` | Enlarge table on the stock window's two tables | `e782d0fb5`, `15fd10aed` | live |
| Leaderboard: perbesar tabel di jendela peringkat (R17) | `feature/r17-lb-enlarge-table` | Enlarge table in the Leaderboard windows with a chart above a table | `3fa71824a` | live |
| Design system: kepala kolom signal matrix (R21) | `feature/r21-signal-matrix` | the signal matrix's column heads never run into each other | `547bb821d` | live |
| Terminal: Institutional vs Retail, angka di samping pilihan (R1) | `feature/r1-inst-retail-figures` | Now, vs mean and Outside band beside the two choices (Opsi 3b) | `a7dcbaa8e` | live |
| Terminal: sorot broker di Broker inventory (R3) | `feature/r3-inventory-spotlight` | pointing at a broker spotlights it (C16), panel and window | `a7dcbaa8e` | live |
| Terminal: warna broker tetap per broker (R4) | `feature/r4-broker-colours` | a broker keeps one colour on the panel, its window, FL23 and FL52 | `a7dcbaa8e` | live |
| Terminal: jendela Broker inventory dengan harga (R5) | `feature/r5-inventory-window` | the Broker inventory window: the close above the brokers, the standard chart interactions | `a7dcbaa8e`, `6d1ed6e05` | live |
| Terminal: halaman di belakang jendela diredupkan (R6) | `feature/r6-window-dim` | one dim layer under every open window, the chart behind still usable | `a7dcbaa8e` | live |
| Terminal: garis legenda di ponsel (R19) | `feature/r19-legend-wrap` | legend lines wrap between their units inside narrow charts, with a steady height | `6d1ed6e05` | live |
| Terminal: Flow Timeline di ponsel (R20) | `feature/r20-flow-phone` | the Flow Timeline scrolls inside itself on a phone | `6d1ed6e05` | live |
| Terminal: format rupiah pendek (R10) | `feature/r10-rupiah-short` | one rupiah short form: Rp 200M, Rp 13.3B, Rp 8T | `7f7f55fdb` | live |
| Terminal: definisi indikator FL ramah pemula (R7) | `feature/r7-texts` | beginner-friendly definitions of the 57 Flow indicators | `37cbb3620` | live |
| Terminal: kotak "Arti angka ini" di setelan FL (R7) | `feature/r7-arti-angka` | the 'Arti angka ini' box in a Flow indicator's settings | `37cbb3620` | live |
| Terminal: baris daftar indikator FL utuh (R7) | `feature/r7-indicator-list` | each Flow row's grey line in the Indicators window is one whole sentence | `37cbb3620` | live |
| EDGE algo: pemilihan anggota di SQL | `feature/edge-algo-sql` | the EDGE algo member pick and day rows in SQL (migration 20261215_100, not applied) | `7094c6e1f`, `73003cef8` | live |
| EDGE algo: langkah publisher | `feature/edge-algo-publisher` | the publisher's EDGE algo step and its two file parts | `7094c6e1f` | live |
| EDGE algo: terminal-api /bundle | `feature/edge-algo-terminal-api` | /bundle answers the EDGE algo parts with algo: true | `c7205188c` | live |
| EDGE algo: tombol dan garis di Terminal (lab) | `feature/edge-algo-terminal` | the lab Terminal's EDGE algo button, pop, lines and Members window | `73003cef8` | live |
| Terminal: garis referensi Standard deviation | `feature/sdref-terminal` | the Standard deviation Reference line in the Terminal | `54b60b7d4`, `68ce81f8a`, `24648484a`, `696d8ef56`, `db539b041` | live |
| Screener: syarat garis Average, Percentile dan pita SD | `feature/sdref-screener` | Reference line conditions in the Screener | `54b60b7d4`, `68ce81f8a`, `24648484a`, `696d8ef56`, `db539b041` | live |
| Backtest: syarat garis referensi | `feature/sdref-backtest` | Reference line conditions in the Backtest | `54b60b7d4`, `68ce81f8a`, `24648484a`, `696d8ef56`, `db539b041` | live |
| Pemisahan terminal-api untuk situs live: persiapan kode dan penjaga (EXEC-SYNC-15DES SY8) | `feature/exec-sync-15des-sy8-terminal-api-live-prep` | A terminal-api of the live site's own: code preparation and the live-branch check | `6a43a888`, `481a2bfd` | live |
| Screener: kotak centang tinta, bukan biru (R22) | `feature/r22-ink-checkbox` | the Screener's Flow multi-select checkboxes in ink | `5a73fc042`, `e272810b7`, `dd1ff891c` | live |
| Backtest: angka bawaan Flow sama dengan yang dihitung (UD306, UD308) | `feature/ud306-ud308-backtest-flow-numbers` | the Backtest shows the Flow numbers its run computes (baseline 250, SD look-back 120) | `1840c73b4`, `ceafda339`, `48065a44a`, `478ca2cf8` | live |
| Probe KNOWN SLOP: hanya teks yang tergambar (R23) | `feature/r23-probe-drawn-text` | the KNOWN SLOP probe measures only text that is drawn | `dd1ff891c`, `f01098cc8` | live |
| Terminal: satu cincin fokus abu-abu (R25) | `feature/r25-terminal-focus-ring` | one grey keyboard focus ring in the Terminal | `fe9ce1da8`, `c98a2dbff` | live |
| Terminal: chip dan petunjuk panel samping utuh (R26) | `feature/r26-panel-chips-hints` | side panel chips and section hints whole at every panel width | `cc539eadb`, `cf211f0da` | live |
| Terminal: kotak Arti angka ini tertutup di ponsel (UD297) | `feature/ud297-arti-angka-phone` | the 'Arti angka ini' box starts closed on a phone | `4dbc580e9` | live |
| EDGE algo: A4, A6, A7 di SQL | `feature/edge-algo-a467-sql` | A4, A6, A7 in the unapplied migration 20261215_100 | `a29f72a5d`, `45d7db48c` | live |
| EDGE algo: A4, A6, A7 di publisher | `feature/edge-algo-a467-publisher` | the publisher's A4, A6, A7 fields | `a29f72a5d`, `45d7db48c` | live |
| EDGE algo: A4, A6, A7 di Terminal (lab) | `feature/edge-algo-a467-terminal` | A4, A6, A7 in the lab Terminal | `a29f72a5d`, `45d7db48c`, `20ea6de13` | live |
| Sector Analysis: kartu Rotation map seperti jendelanya (UD288 B) | `feature/ud288-rotation-map-card` | the Rotation map card shows its chosen sector as its window | `2beb79279` | live |
| Broker P&L: menu broker jendela saham gaya opsi 1 (UD287) | `feature/ud287-bpnl-stock-broker-menu` | the Broker P&L stock window's broker menu takes the shared broker row | `8b6831b24` | live |
| Tabel jendela Leaderboard dan Broker P&L: baris utuh (R24, R28) | `feature/r24-r28-whole-rows` | whole rows in the Leaderboard and Broker P&L windows' tables and the shared fit | `d38599d37`, `f8de3f747` | live |
| Backtest: jendela seluruh riwayat untuk kartu Flow (UD311) | `feature/ud311-backtest-whole-history-window` | the Backtest page's Flow cards use the whole history | `478ca2cf8` | live |
| Tahap rilis dataset di releases.json (UD215 A) | `feature/exec-sync-15des-ud215-dataset-stages` | Data sets get release stages (kind dataset), the live prices' stage as data | `b6c18cb5` | live |
| Candle BBCA per jam untuk pengunjung (SY1b) | `feature/exec-sync-15des-hourly-candle` | Today's daily candle once an hour, more than 10 minutes behind, for a visitor | `b6c18cb5`, `cfa88f4f` | live |
| Peringatan Telegram: harga tertunda 10 menit berhenti di jam bursa | `feature/exec-idx-redis-pilot-silence-watch` | A Telegram notice when the 10-minute feed falls silent in a session, and when it comes back | `60218abe` | live |
| Migrasi rilis candle per jam (ditahan) | `feature/exec-sync-15des-live-hourly-release-migration` | Migration 20261216_050: visitors and Free get live_hourly at its release | `f9f521dc` | live |
| Batas aliran harga per akun sebagai data paket (SY15 A) | `feature/exec-sync-15des-sy15-live-streams-limit` | Live-price streams per account as a right of the plan, terminal.live_streams | `79a387e5` | live |
| Skrip uji beban aliran harga | `feature/exec-idx-redis-pilot-load-test-script` | Load test of the live-price streams through the public domain | `e2b5d415` | live |
| Job uji beban dan akunnya (SY16 A) | `feature/exec-idx-redis-pilot-load-test-job` | The load test job: its own account, the run, the take-down | `0dcb1a24` | live |
| Terminal: label data tertunda 10 menit (SY14 A) | `feature/exec-sync-15des-sy14-delayed-badge` | The 10-minute data's badge says Delayed 10 min · updated HH:MM WIB | `33384b0b` | live |
| Pattern Scan: halaman baru (F3, tahap lab di beta) | `feature/chart-patterns-f3-pattern-scan-page` | The Pattern Scan page (mockup v8, locked): chart of the chosen pattern, Patterns × timeframe, filters, Patterns table, Screen and its settings | `5de4816e`, `edf1f8db`, `3f4f8b05`, `874943ae` | live |
| Terminal: kode I68 mengikuti aturan Terminal | `errors/M840` | I68's Terminal code broke three Terminal rules and its Terminal-only list named a lab item in the public Backtest registry | `421997f5`, `431426d6`, `5e1ced82`, `3cfb618f` | live |
| Terminal: "Arti angka ini" tertutup saat setelan dibuka | `feature/refine17-rf5` | "Arti angka ini" closed when the settings dialog opens | `304d02806` | live |
| Sector Analysis: 5D di Cumulative return | `feature/refine17-rf9` | 5D on the Cumulative return card and window | `eda4d2258` | live |
| Terminal: tombol X di panel indikator | `feature/refine17-rf10` | Remove (X) beside a pane's up and down arrows | `304d02806` | live |
| Terminal: kunci sorotan pill Broker inventory | `feature/refine17-rf11` | A pill click locks its broker's highlight in the panel and its window | `e09786970` | live |
| Corporate Actions: panel History bisa dilipat | `feature/refine17-rf18` | Corporate Actions History panel folds to a rail | `ba4ed167c` | live |
| KNOWN SLOP: probe lebar laptop (KS-34) | `feature/refine17-rf22` | Probe kinds for KS-34 and --widths laptop | `f0315eb41`, `252e40787` | live |
| Terminal: tulisan "Daily" dihapus | `feature/refine17-rf23` | No "Daily" badge under Broker activity nor in the Flow Timeline head | `304d02806` | live |
| Terminal: ikon pilih periode di legenda FL51/FL52 | `feature/refine17-fa1` | Legend pick icon on Loaders and Broker Inventory | `b19638724`, `caf23c729` | live |
| Terminal: klik broker di kotak Loaders | `feature/refine17-fa3` | Loaders row click highlights its line; the hint in both boxes | `b19638724`, `38a7e966a` | live |
| Terminal: kotak centang Net accum / Net dist | `feature/refine17-fa4` | Net accum and Net dist checkboxes and the grouped table | `b19638724` | live |
| Terminal: Split Dom / Foreign | `feature/refine17-fa5` | Split Dom / Foreign lines and B4 badges | `b19638724` | live |
| Terminal: jendela Broker inventory baru | `feature/refine17-fa6` | The Broker inventory window as the final mockup | `e09786970`, `f11aeb0f5`, `d71dacc8c` | live |
| Warna sektor di mode gelap | `feature/refine17-ud421` | Dark variants of three sector colours | `45f02386f` | live |
| Sector Analysis: Rotation map, titik terpilih berwarna sektor | `feature/refine17-ud422` | Rotation map window: chosen dots in sector colour | `b0f28b3a6` | live |
| Broker P&L: kartu biaya membingkai periode baru | `feature/refine17-ud423` | Close and avg cost card frames the new period after Alt+B | `7856a388d` | live |
| Terminal multi-chart: setelan chart 2-4 per tab | `feature/refine17-ud424` | Charts 2-4 settings per workspace tab | `0cee09f62` | live |
| Terminal: pilihan EDGE algo sebagai Both | `feature/refine17-ud428` | EDGE algo picks added as Both | `62eec6b15`, `14f6edf29` | live |
| Pattern Scan: halaman mockup v9 | `feature/pattern-scan-v9-page` | The Pattern Scan page as mockup v9: default view, pole start, menu, Candles, row scroll, heatmap filter, In play, sort line, candles from the published files | `28caba93`, `9bdd236d`, `c14aed0d`, `4d700c47b` | live |
| Chart pattern: status | `feature/cp83-end-split` | How a pattern ended: Reached, Failed, Expired and Not broken out, on I68 and the Pattern Scan page | `9f04d0ff` | live |
| Terminal I68: sumbu harga | `feature/cp84-axis-to-target` | I68 widens the price axis to the targets of the patterns in view, at most 1.3 times | `ba1639b7` | live |
| Alert posisi: ujung kanan | `feature/exec-terminal-alerts-ud348` | UD348 C: a long or short position's alert reads up to the box's right edge and the dialog says the date | `9f841541` | live |
| Alt+A pada garis terpilih | `feature/exec-terminal-alerts-ud349` | UD349 A: Alt+A opens the alert of the one chosen drawing, its key shown on the menu item | `9f841541` | live |
| Sector Analysis: kartu Rotation map berwarna sektor | `feature/refine17-ud433` | Rotation map card: chosen sectors in their sector colour | `5591bfb53` | live |
| Warna sektor Technology di mode gelap | `feature/refine17-ud434` | Technology dark variant | `25f4eadcc` | live |
| Tab workspace: duplikat menyalin setelan | `feature/refine17-ud439` | A duplicated tab starts from its source tab | `80085f6fc`, `d5b6a280a` | live |
| Terminal: tombol kepala jendela Broker inventory | `feature/refine17-ud442` | The window head as the mockup: Pop in and Close | `b6f008f42`, `1884cfbf0` | live |
| Terminal: jarak label sumbu harga | `feature/terminal-price-axis-density` | Price axes labelled 1.8 font heights apart on every Terminal chart | `d4fdefe7` | live |
| FL34 tampil dengan STD band | `feature/refine17-ud456` | FL34 is added with Display "STD band" | `eec504785` | live |
| Garis FL mati saat ditambahkan | `feature/refine17-ud457` | A line beside a Flow indicator's bars starts off, with its switch | `eec504785` | live |
| Sector Analysis: jendela Rotation dengan semua sektor sorotan kartu | `feature/refine17-ud449` | A Rotation map, direction or detail window opens with every sector its card highlights | `1fbb7083f`, `141f962eb` | live |
| Terminal: baris footer dan logo TradingView | `feature/terminal-footer-attribution-logo` | The Terminal's footer row removed; the chart library's attribution logo on the price chart | `90f2b41c` | live |
| Alert worker: garis Flow intraday dan cek malam | `feature/alert-flow-intraday` | An alert on the bars and the broker data read on the live bar against the T-1 Flow line, and again on the day's data | `d811d20f`, `bb5a91cb` | live |
| Terminal: dialog setelan mengambang | `feature/refine17-rf26` | The indicator, compared-asset and alert dialogs float: no grey layer, dragged by the title, the chart usable behind | `0291f3054`, `4e17716e2` | live |
| Terminal: rel kanan di Full screen dan panel diperbesar | `feature/refine17-rf27` | The right rail usable in Full screen and in the pane maximised by a double-click | `889307a35`, `cfe327aa4` | live |
| Terminal: candle mengisi 30% panel harga | `feature/refine17-rf28` | The price pane's auto-fit: the visible candles fill about 30 % of the pane | `e83734180` | live |
| Terminal: ruang chart (menu dan tab tersembunyi, pin, logo) | `feature/refine17-rf30` | On the Terminal the left menu and the tab strip are hidden, revealed at the edges, pinned per browser; the TradingView logo in the chart in place of the footer | `b70631bb9`, `941e22600`, `3bd9f1df7` | live |
| Menu kiri: pita terpilih di kanan | `feature/refine17-rf29` | The left menu's selected ribbon at the menu's right edge | `f91d1ff10` | live |
| Terminal: klik broker menyorot di Broker inventory | `feature/refine17-rf38` | A broker picked anywhere becomes the one locked broker of Broker inventory | `ff8485348` | live |
| Terminal: jendela Broker inventory mulai dari harga pertama | `feature/refine17-rf34` | The Broker inventory window opens at the first session with a daily close | `523b37735` | live |
| Terminal: tombol Statistics milik Terminal | `feature/refine17-ud491` | The Terminal's own Statistics opener inside EDGE | `9c477e38c` | live |
| Terminal: Flow Timeline terlipat di bawah 700 px dan pin | `feature/refine17-ud496` | The Flow Timeline folds by itself under 700 px, and a pin keeps it open | `8f3d58f15` | live |
| Menu kiri Terminal bisa dilebarkan | `feature/refine17-rf33` | The Terminal's left menu dragged wider from its edge (56 to 240 px, names beside the icons) | `78140ccb5`, `21a870fe2` | live |
| Menu dipin untuk pengunjung | `feature/refine17-ud489` | A visitor's menu starts pinned on the Terminal | `78140ccb5` | live |
| Satu bingkai dialog Universe | `feature/refine17-ud497` | One frame for both Universe dialogs (Leaderboard and Broker P&L) | `3ecb51683`, `be144671b` | live |
| Alert: mesin | `feature/alert-layouts-l6` | An alert made while its newest candle (or data date) already meets every condition fires once at once | `9d359818` | live |
| Alert: dialog | `feature/alert-layouts-l1` | An indicator alert follows its indicator's later settings (iid, src) | `4efefa6c` | live |
| Alert: halaman, panel, Screener/Backtest | `feature/alert-layouts-l4` | A click on an alert in the Terminal's Alerts panel shows its line | `4efefa6c` | live |
| Alert: halaman, panel, Screener/Backtest | `feature/alert-log-row-read` | A click on an unread firing in the Log marks it read | `413070e4` | live |
| Ikon Indicators baru | `feature/refine17-rf40` | The Terminal's Indicators icon a curve inside its axes | `168784ca7` | live |
| Logo baru dan favicon | `feature/refine17-rf41` | The user's new logo as every brand mark and the favicon | `168784ca7` | live |
| Terminal: room | `feature/refine17-rf43` | RF43: a Show tabs / Hide tabs button at the top of the Terminal's right rail | `0ea9b962f` | live |
| Terminal: price axis | `feature/refine17-rf46` | RF46: the Terminal's price axes keep TradingView's least gap between two labels (30 px) | `f1cd91f96` | live |
| Shell: favicon | `feature/refine17-rf47` | RF47: the favicon's stripes 20% larger, the top-left mark unchanged | `8881ff1c6` | live |
| Terminal: price pane fit | `feature/refine17-rf48` | RF48: the price pane's auto-fit makes the visible candles fill 70 % of the pane again (UD512 A) | `60c02d937` | live |
| Pattern Scan: fitur | `feature/cp95-profile-segment` | Pattern Scan: Strict \| Loose over the matrix in place of All \| Textbook; I68 without Textbook only (CP95) | `e5476cab`, `4d700c47b` | live |
| Pattern Scan: fitur | `feature/pattern-scan-layout-v3` | The Pattern Scan page: the list beside the chart, the heatmap under it, borders to drag | `c7424d26a`, `b1e878565`, `d1140c2a1`, `4d700c47b` | live |
| Pattern Scan: fitur | `feature/pattern-scan-kept-candles` | The candles kept since the scan, read for the rows in view before a click | `c573208ca`, `87f6d6378`, `87b43ec35` | live |
| Pattern Scan: fitur | `feature/pattern-scan-heatmap-lit` | Pattern Scan: the heatmap lights what the list shows | `84ed29994`, `60007a0d9` | live |
| Pattern Scan: fitur | `feature/pattern-scan-screen-without-page` | Pattern Scan: a screen is stored though its page is closed | `c3a184905`, `91f917e21` | live |
| Dokumen | `feature/23dec-d20-ks40` | KNOWN SLOP KS-40 (uneven column gaps, heads off their figures) with its checklist line and probe kinds | `533db772b` | live |
| Dialog alert dan worker | `feature/alert-flow-reference-line` | Alert of a Flow value against its own Reference line (Average, Percentile, Standard deviation) | `98241564` | live |
| Dialog alert dan worker | `feature/alert-either-by` | Above or Below By: the price a distance from a line on either side, one alert | `98241564` | live |
| Dialog alert dan worker | `feature/alert-from-indicator` | The alert box opened from an indicator: price against its line, that indicator only, its Deviation bands as lines, followed | `91652bb0`, `aedfff80`, `cbbecbf8` | live |
| Alert ke Telegram | `feature/alert-telegram` | Alerts to the account's own Telegram: link, send, test, disconnect | `5e979bdd` | live |
| Pintu aset (crypto) | `feature/asset-door-f0-f2` | Crypto prices in Postgres-Assets: catalog, 8 timeframes, switch between exchanges | `ee26ddf9`, `38386013`, `77e5d864`, `d9537db6`, `4c541db5`, `2a26b439`, `598b4239`, `f81f8d5e`, `f8672957`, `646fb581` | live |
| Pintu aset (crypto) | `feature/asset-door-f3-daily` | The daily crypto cron, its Telegram message and the Pindah / Biarkan buttons | `110df6fb` | live |
| Pintu aset (crypto) | `feature/asset-door-f4-live` | Live crypto prices in Redis-Assets, their alarms and daily check, and the page-cache cleaner of Postgres-Assets | `37905800`, `9309e939` | live |
| Pintu aset (crypto) | `feature/crypto-pages-t1-publisher` | asset-publisher: the display files of the asset door under assets/v1/, and one code rule for an asset | `9df5254d` | live |
| Pintu aset (crypto) | `feature/crypto-pages-t2-terminal` | A coin in the Terminal: the asset shelf in terminal-api and edge-bff, the page from the instrument's own data, the search's markets | `0b1c23db`, `8f4524ea`, `791ba9dd`, `4d2ff012`, `5eec398d`, `3703e392`, `0aeb046b`, `a704fe8a`, `f56e031a`, `dc52df03c`, `9fc5d5d27` | live |
| Pintu aset (crypto) | `feature/crypto-pages-ud706-publish-notice` | asset-publisher tells when its hourly run failed, is late, or runs again (telegram-monitor source Asset_Publish) | `05a2747b` | live |
| Pintu aset (crypto) | `feature/crypto-pages-t3` | EXEC-CRYPTO-PAGES T3: the live prices of a coin in the Terminal (beta, administrator) | `257a1467f` | live |
| Pintu aset (crypto) | `feature/asset-price-onboarding-doc` | ASSET_PRICE_ONBOARDING.md: the road of a new asset's prices from the outside source to the Terminal | `257a1467f` | live |
| Pintu aset (crypto) | `feature/tab-live-price` | The price in the EDGE tabs is the live price, digit by digit (way 8) | `0629a8e46` | live |
| Pintu aset (crypto) | `feature/asset-derivatives` | The coins' perpetual contracts per hour, their funding and the spot taker buy, from Binance's archive | `062145cca`, `5a6cd5c28` | live |
| Pintu aset (crypto) | `feature/asset-derivatives-live` | The live service of the coins' derivatives: two Binance connections, TradingView's open interest and ratio, the daily files the day after | `90587b42`, `bd71151e`, `43538f5f2` | live |
| Pintu aset (crypto) | `feature/asset-derivatives-5m` | The derivatives per 5 minutes: the history step, the live service with Redis, the Telegram warnings | `d705fa0b` | live |
| Pintu aset (crypto) | `feature/asset-derivatives-indicators` | The indicators of a coin's perpetual contract on the Terminal (DV01-DV09, lab) | `7bfca09a` | live |
| Pintu aset (crypto) | `feature/open-interest-flow` | Open Interest Flow (DV10, lab): longs and shorts opened and closed per candle | `4cfcdc347` | beta |
| Pintu aset (crypto) | `feature/futures-indicators-3` | Futures indicators DV11-DV17 (lab), plain sentences, one colour per side, the colour legend | `4cfcdc347` | beta |
| Pintu aset (crypto) | `feature/futures-spot-loaders` | Futures & Spot Loaders (DV12, lab) in place of Average Entry | `05c1f3a2e` | beta |
| Update broker Stockbit | `feature/stockbit-side-steps` | stockbit-updater: the event reload and the stock lists run beside the broker load and the Feature steps, joined before the Radar | `96c93a2b5` | live |
| Update broker Stockbit | `feature/round-functions-jit-off` | refresh_feature_02, _06 and _03 run with jit = off (migration 20261215_010) | `9ccdd69e9` | live |
| Update broker Stockbit | `feature/feature-02-06-batch-functions` | Feature 02 and 06 for many tickers in one statement (migration 20261215_020, UD588) | `fcb333865` | live |
| Update broker Stockbit | `feature/feature-batch-runner` | The round's FEATURE_BATCH_MODE OFF/SHADOW/ON and the pool of reused connections (UD588) | `86c924169` | live |
| Update broker Stockbit | `feature/index-stage` | INDEX steps: warm-up from stored rows, index_stage, INDEX_STAGE_MODE, archived removal (UD580-UD581) | `7c66ee4ed` | live |
| Terminal: pembukaan halaman (UD600, UD601) | `feature/UD601-opening-ahead` | The Terminal's opening travels with the shell (UD601 steps 2 to 4) | `f09f9f089`, `d6a50e529`, `c64cd592f` | live |
| Terminal: zoom dan kelancaran (D27-D30) | `feature/D28-badge-lock` | A click keeps a band candle's distance label (UD610 A) | `482be09ed` | live |
| Terminal: zoom dan kelancaran (D27-D30) | `feature/D29-line-click` | A click on a broker's line highlights it | `482be09ed` | live |
| Terminal: zoom dan kelancaran (D27-D30) | `feature/D30-date-pills` | The picked period's first and last day as pills (UD611 A) | `482be09ed` | live |
| Cek 24 Des: Market Overview dan Sector Analysis | `feature/UD615-own-days` | 5D, 1M and 3M returns say they count the stock's own trading days | `3978a9560` | live |
| Semua halaman: pembukaan halaman (UD647) | `feature/UD647-reads-with-the-click` | Every page's reads of an opening leave with the click | `693c8a822` | live |
| Terminal: daftar indikator dan Add broker (UD649, UD651) | `feature/UD651-add-broker` | Add broker from the legend row and the box of Broker Inventory and Loaders; a Top brokers click highlights a broker already on the chart | `ef860d8cc` | live |
| Terminal: Loaders empat tab, Broker Inventory, Radar Day N (UD658) | `feature/loaders-four-views` | Loaders' four views, the user's groups, the eyes, Hide overlay, the pick from Top brokers and Alt+B | `2056ade2e`, `ae447ac5b`, `a1a7348c6` | live |
| Terminal: Loaders empat tab, Broker Inventory, Radar Day N (UD658) | `feature/broker-inventory-own-brokers` | The user's own brokers always drawn in Broker Inventory | `2056ade2e` | live |
| Terminal: Loaders empat tab, Broker Inventory, Radar Day N (UD658) | `feature/radar-day-n` | The Radar explains Day N: its first day and the change since | `2056ade2e` | live |
| Radar: ikon filter dan baris "ditemukan oleh" (UD659) | `feature/radar-icons-found-row` | The filters' icons in place of S1 to S8, and which filters found a stock | `453ef7022` | live |
| Terminal: warna Loaders (UD660) | `feature/loaders-days-cards` | Loaders' days in green and red, and the cards of a day and a bar | `5fc2dd7c4` | live |
| Chart patterns: the types | `feature/chart-patterns-cp217-no-base` | The Base patterns are gone from the engine, Pattern Scan and the Terminal | `1003e30b8`, `91f917e21` | live |
| New Screener: the service (table and server) | `feature/screener-table` | The new Screener's service: calculation, table, server, DuckDB file | `995639a2b`, `880146908`, `838b0c805`, `a50900146`, `2b3083300`, `d71f4a906`, `515bf6ea3` | live |
| New Screener: the service (table and server) | `feature/screener-past` | A figure against the stock's own past: standard deviations, percentile, average, for 23 indicators; four groups of brokers as Who | `3ad54fc4d`, `8274d5920`, `914ca7355` | beta |
| New Screener: the service (table and server) | `feature/publisher-tradeflow-long` | terminal-publisher: the trade flow of 160 sessions in a file of its own | `8274d5920` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener2-radar-days` | The new Screener's Radar menu: the result day, near misses and days in a row, a setting per list | `db67aaa8c` | live |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener` | The AI Screener: a question in a person's words becomes a screen (a lab tab) | `2e9a291dd`, `6718619af` | live |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-one-stock` | The AI Screener: like another stock, the days of one stock, one stock through every filter, text as context | `b70768f24` | live |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-at` | The AI Screener: a name chosen with @ (stocks, sectors, industries, indexes, groups, Radar lists, presets, indicators, patterns, brokers); a slip in a code asked about | `bb89a80de`, `c9f2d4398`, `4ac37cd11` | live |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-efficient` | The AI Screener: questions with slips and without @; a question read once; a late answer asked for again; sectors and industries together | `0a58fde33` | live |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-history` | The AI Screener: each person's search history beside the chat; the days of the data behind a small "!" | `2529194a4` | live |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-explain` | The AI Screener says what a figure, a pattern, a Radar list or a broker means | `555eb8678` | live |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-broker-pnl` | The figures of the Broker P&L page as indicators of the Screener and the AI Screener | `1e1f80f7b`, `6a30578ef` | live |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-sector` | The figures of Sector Analysis as indicators of the Screener and the AI Screener | `6a30578ef` | live |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-leaderboard` | What the Leaderboard has beside the Screener, as indicators of the Screener and the AI Screener | `3077835ce`, `a81cb2412` | live |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener-joined-left-out` | Conditions joined in part and stocks left out, in the Screener and the AI Screener | `03b36a35b` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-long-answer` | A long answer of the AI Screener in a window; Reset and Save screen in the Screener's filter bar | `75cec0fdb`, `d421c1987`, `8a366121b` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener-say` | What a condition finds, in a plain sentence at the field in use | `8274d5920` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-past` | The AI Screener understands a comparison with a stock's own past and the groups of brokers | `914ca7355` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-pattern-card` | The AI Screener: a pattern's chart beside the pointer | `914ca7355` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-save` | The AI Screener: an answer saved as one of the person's own screens | `2c90c30b6`, `bc510056f` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener-top-n` | The Screener: the first N stocks by a figure, "Highest" and "Lowest" | `dd41b795d` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/engineless-pages` | A page is offered only while its engine has an address; the Backtest and the current Screener off, their two workers stopped | `95440a704`, `d2b5d7bca` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener-connector` | The Screener as a connector of Claude: seven read-only tools | `c90aad2ff` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener-connector-days` | The connector: figures by the day beside a screen, several searches in one call | `f5fe2b822` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener-distance` | A distance from an average, from one stock or from its own average | `c330fd29d` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener-between-days` | Net buying between any two days, and rupiah added up by sector | `3c45709ff` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener-clients` | Foreign and domestic clients of a broker or a type of broker, and several brokers as one | `47a8ea6ba` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener-groups` | Groups of stocks, and a stock's place among others, in the connector | `47a8ea6ba` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener-two-figures` | Figures together, days counted and in order, weeks and months, what moves a group, what is unusual, in the connector | `4f37d7857` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener-types-past-days` | Figures by type of broker on past days, by the types of today, and the words that say it | `3d0fec78f`, `7644f8fee` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-models-bar` | Two models more, a new default, and a bar that resizes the question box | `9d5b013c5` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-topics` | Topics: "trennya gimana" told with the figures it is read from, or picked by it | `2a5519f0e` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-one-side` | One side of one stock, tests of the past, past days, weekly and monthly candles, every question in the history | `891e1b634`, `79d656f64` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-panes-and-figures` | A chart with at most three panes of indicators, a table of at most twelve figures, and the average price of foreigners, types of brokers and each broker | `8d385ac7a` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/screener-columns` | Columns beside the stocks, on the Screener and the AI Screener | `b7b9ef957`, `db29f0ab3`, `77e3b233c`, `117611171` | beta |
| New Screener: the page (a lab tab) and its way to the figures | `feature/ai-screener-chart-beside` | The chart above every answer of one stock | `fb9ab9ca7`, `ffcaa1b35` | beta |
| Terminal: EDGE Volatile, Net Flow Streak, tanda EDGE (UD664, UD665) | `feature/UD665-blocks` | Net Flow Streak: Blocks, the fifth Plot choice | `1d4c6257f` | live |
| Terminal: EDGE Volatile, Net Flow Streak, tanda EDGE (UD664, UD665) | `feature/UD665-mark` | The EDGE mark beside the names of EDGE's own indicators in three lists | `1d4c6257f` | live |
| Terminal: EDGE Volatile, Net Flow Streak, tanda EDGE (UD664, UD665) | `feature/UD664-temperature` | EDGE Volatile: Market temperature for everyone, the original for the admin | `a040e0027`, `6aee62af7` | live |
| Screener, Backtest, Alerts: EDGE Volatile tanpa setelan dan rumus (UD666) | `feature/UD666-face` | EDGE Volatile by its public face outside the Terminal | `7ddd55e42`, `0c5ed1961` | live |
| Fitur: Leaderboard, Follow toolbar | `feature/leaderboard-follow-toolbar` | Leaderboard: "All investors \| Follow toolbar" on Top 3 buyers vs top 3 sellers and Institution vs retail | `5f567229e` | live |
| Fitur: Leaderboard, Follow toolbar | `feature/leaderboard-f5-switch-short-group` | Leaderboard: the switch on Concentrated net buying, and a broker group asked without its daily series | `9a7e6fdc0` | live |
| Data: Trade Flow harian | `feature/EXEC-STOCKBIT-FLOW-F4` | Trade Flow kept current by the Stockbit round | `3dd2b8a75` | live |
| Data: pencarian tanggal putaran Stockbit | `feature/UD547-margin` | The short date search of the Stockbit round, with its margin | `a319df9a9` | live |
| Fitur: New Screener di situs live | `feature/live-parity-new-screener` | The new Screener on the live site: five rights of the plan, the example of visitors and Free, the current Screener on the beta only | `308912035`, `0e4a4933d`, `a81552b39` | live |
| Fitur: halaman dan indikator untuk Paid di situs live | `feature/live-parity-paid-pages` | Paid opens every page of the live site; the Backtest and the current Screener on the beta only | `fc118eef4` | live |
| Fitur: halaman dan indikator untuk Paid di situs live | `feature/live-parity-indicators` | I61-I68 and FL53-FL62 released: Terminal, Alerts and the New Screener for Paid | `c0aa4ad32` | live |
| Situs live setara beta | `feature/live-parity-engine-lock` | The engines of both sites locked to branch `live` | `076d62e53` | live |
| Strategy Monitor: the engine, the paper trades and the page (a lab tab) | `feature/strategy-signals-bot` | The strategy signals' own Telegram bot | `20ecbd693` | beta |
| Strategy Monitor: the engine, the paper trades and the page (a lab tab) | `feature/strategy-timeframes` | Every step says its timeframe; an indicator by a name that is no other's | `8a3f55be` | beta |
| Strategy Monitor: the engine, the paper trades and the page (a lab tab) | `feature/strategy-trade-switch` | A switch per row, and one for every long or short setup, that keeps a signal from opening a trade | `d33144352` | beta |
| Strategy Monitor: the engine, the paper trades and the page (a lab tab) | `feature/UD1177` | What stands beside a strategy: its sentence, Stats, Thesis, and the Pine tab (empty) | `6462175cc`, `c968d2672` | beta |
| Strategy Monitor: the engine, the paper trades and the page (a lab tab) | `feature/UD1179` | The stop and the target of an open paper trade moved at their badges, and two statistics, Original and Adjusted | `938feeaf3`, `81f3529a5`, `0de5475d2` | beta |
| AI Trader: the indicator sheet of the coins (a private service) | `feature/asset-indicator-worker` | Every EDGE indicator of a coin per timeframe, beside its own last 30 days | `747dd2d27` | beta |
| AI Trader: the gateway (a service with a public address) | `feature/ai-gateway` | The one door of the AI traders: reads the sheets, keeps the journal | `2177d146b` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-engine` | The AI traders' paper engine and the AI Trader tab | `bfc4071a6`, `1ed2f9805` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-stage-4` | The AI's own alarms, ten slots, and what five auditors found | `4a9437fd5`, `b895cf4b0` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-five` | Five AI traders: what a call hands over to the next, files, the confirmation of an entry | `653d3f508`, `e78fe1b96` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-page-tree` | The AI Trader tab's lists as a tree, borders that are dragged, a window for an idea, copying, and why a trade was opened or closed in its Telegram message | `2454fcbae`, `d432bb084`, `3257723af` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-cases` | A test written down coin by coin on the whole published past, and every trade that ended as a case the AI traders learn from | `993b4feeb` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-rule-results` | A test keeps what each of its rules made over all of its data, a strategy follows one of them, and a close says whether the rules asked for it | `8c7659006` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-lessons` | A target at least 1.2 times as far as the stop, what the AI traders are reminded of, the flow of a call, and the positions at the price of the moment | `a34b30b2c` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-themes` | The theme of each AI trader, set on the page and read in its journal; the Leaderboard by theme; five AI traders that divide their research among sub-agents | `09c20066a` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-signals` | The entry rule of a strategy is judged by EDGE at every close; each time it comes true is a signal, taken or left with its reason, photographed and followed to its end; stop and target from the price it goes in at | `b4efa8b59` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-auto` | A strategy the AI launched is entered by EDGE at every signal, then the AI is called; a draft is only followed; the owner's limits are the only ones | `962e4ed7f` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-lines` | A stop and a target of an entry rule may stand at a line of an indicator; without room for 1.2 times the stop EDGE stays out | `b94806dd4`, `90bba2030` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-find` | The AI Trader page: heads that sort, long or short alone, a search over the decisions, the AI of a pressed position marked on the board | `02a264fd3` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-steps` | A rule of an AI trader of several steps, with a choice, a change in percent and one position at a time; what is told of the past and of a test | `ddce99364` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-one-session` | One session of an AI trader works at a time, and what comes meanwhile goes to it | `ddce99364` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-waiting` | An entry of an AI trader may wait for its price, beside the position it follows | `322447c9a` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-reach` | What an AI trader could not see or say: whatever was written before, another coin beside a condition, a quiet pair, the version in use | `3248c6e7e` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-why-page` | The strategies and ideas of the AI traders are searched and filtered, and a position opens with why it is there | `3248c6e7e` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-statistics` | A test says on how many of how many it passed and on which coins; strategies and ideas are filtered by their statistics | `7a0139575` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-older-past` | The past an AI trader tests on goes back as far as price and contract are both stored | `3528e7f19`, `ecd52dc65`, `76af765b2`, `de1c996a2` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-gate` | EDGE goes in by itself only on what came true at this close, within 5 minutes of it | `41294d37c` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-audit` | A rule is judged on its own candle, a stop is followed whatever else fails, and an AI is told what stands in the books | `41294d37c` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-replay` | EDGE counts what each strategy would have made on every candle, beside the count of its AI | `41294d37c` | beta |
| AI Trader: the paper engine and its page | `feature/ai-trader-talk` | The owner talks with an AI trader on the page, in one session of Claude | `41294d37c` | beta |
| Terminal: indikator futures koin | `feature/futures-rolling` | Rolling candles, rolling days, free limits and the colour legend of the futures indicators | `c2e57c60c`, `fc9bdaf2f` | beta |
| Terminal: indikator futures koin | `feature/trap-longs-against-shorts` | Long/Short Trap: the longs against the shorts | `c8da0b53e` | beta |
| Terminal: indikator futures koin | `feature/futures-reference-line` | The Reference line on every futures indicator it fits | `a7134598a` | beta |
| Terminal: indikator futures koin | `feature/oi-flow-buildups` | Open Interest Flow in the usual words: long and short buildup, long unwinding, short covering, by the way of the price or by who was aggressive | `5b9df6fc5` | beta |
| The AI chat in the Terminal's right panel (a lab module) | `feature/terminal-chat-stage-1` | The AI chat beside the Terminal's chart, stage 1 | `16cc8abb6`, `2ce51ec71` | beta |
| The AI chat in the Terminal's right panel (a lab module) | `feature/terminal-chat-alike` | "Find what is like this" beside the Terminal's chart | `27be03584`, `d756cb704`, `6c562646a`, `0419d00a1` | beta |
| The AI chat in the Terminal's right panel (a lab module) | `feature/terminal-chat-stage-2` | The AI chat beside the Terminal's chart, stage 2: big days, a broker's trail, a test of the past, settings by their number | `9897ff32e`, `be89c60be` | beta |
| The AI chat in the Terminal's right panel (a lab module) | `feature/terminal-chat-coins` | The AI chat over a coin's chart, stage 3a | `4dddb6745`, `fd5b428b4`, `26531b7f3`, `40ad1f9be`, `4b6115eb5`, `5f8b4c68d` | beta |
| The AI chat in the Terminal's right panel (a lab module) | `feature/terminal-chat-states` | The Terminal's chat marks a state of any indicator: extreme, normal, positive, rising, turned, back to normal, highest | `55adccd2e`, `41b7f6d46`, `cf5331453` | beta |
| The AI chat in the Terminal's right panel (a lab module) | `feature/terminal-chat-lists` | The Terminal's chat lists stocks with the settings of the charts, and the stocks like marked days | `be2f8fcf7`, `ceb9c782a`, `43dd9b8be` | beta |
| The AI chat in the Terminal's right panel (a lab module) | `feature/terminal-chat-net` | Lists of stocks by net buying with any setting of the chart, on any day | `48f3c3dfa`, `49091a1fb`, `1a8f9c0a0`, `79d973ff7`, `b97011f1f` | beta |
| The AI chat in the Terminal's right panel (a lab module) | `feature/terminal-chat-drawings` | The eye, the bar of drawings, the last chat of a ticker, and the traders' words on the AI Screener's own page | `b94ac9630`, `966d56a7b`, `d83111ea9` | beta |
| The AI chat in the Terminal's right panel (a lab module) | `feature/one-sentence` | One fixed sentence for whatever cannot be answered; a word EDGE has no figure of never lists stocks | `ffd78ffc8` | beta |
| Alerts on coins (the Terminal, the Alerts page, alert-worker) | `feature/coin-alerts` | Alerts on coins, 15 of the futures indicators among them | `c1ee5f8c2` | beta |
| Strategy Monitor: the Indicators tab | `feature/indicator-board` | A table of indicator values: a row per coin, a column per indicator and timeframe, a chart, the latest signals and a map of 24 hours | `e1e6a0e07`, `4da2fceca`, `3b3a69567`, `b4e96f9a7`, `7f8d32551`, `4b2655d89`, `d45346003`, `1b609c315` | beta |
| Charts | `feature/charts-by-finger` | A finger moves, zooms and reads every chart of the shared module on a phone | `4275e5612`, `2c8bbd7e1`, `60df3eabf` | beta |
| The AI Screener and the AI chat in the Terminal's right panel (lab) | `feature/UD1087` | The calculator of parts, stage 1 | `b425a1709`, `6d7485f67` | beta |
| The AI Screener and the AI chat in the Terminal's right panel (lab) | `feature/UD1089` | The brokers of each stock by name | `2a46e0be4`, `21bfc1f28` | beta |
| The AI Screener and the AI chat in the Terminal's right panel (lab) | `feature/UD1092` | The one table: any rows and columns, changed one thing at a time | `42c9fefb5`, `7d06cca88`, `df9160406`, `4a097f555`, `6c91cbd40` | beta |
| Terminal: indikator saham (lab) | `feature/UD1097` | Exhaustion for shares, and its marks as a badge or five boxes | `400eaf4ad` | beta |
| Terminal: indikator koin dan saham (lab) | `feature/UD1102` | Breakout Quality for coins and shares, and Absorption for shares | `37961e9fb` | beta |
| Terminal: indikator koin dan saham (lab) | `feature/UD1107` | Breakout Quality: the days (candles) without a breakout filled with thin bars | `780cb01d0` | beta |
| Terminal: indikator koin dan saham (lab) | `feature/UD1121` | Futures indicators: full beyond the reference line, pale within it, no orange | `6a8076373` | beta |
| Terminal: indikator koin dan saham (lab) | `feature/UD1146` | Bollinger Bands on Absorption: chart, alerts, the coins' board and the new Screener | `8e1331b64`, `691976974` | beta |
| Terminal: indikator koin dan saham (lab) | `feature/UD1157` | Trapped Buyers of a share: the chart, the alerts and the new Screener | `61e2fb83b` | beta |
| Terminal: indikator koin dan saham (lab) | `feature/UD1160` | EDGE Price Structure V3 for shares, coins and IHSG: the chart, its alerts and the new Screener | `167747398` | beta |
| Terminal: indikator koin dan saham (lab) | `feature/UD1165` | EDGE Price Structure V3: each broken level says Held or Failed, a ring where it was retested | `d14cd2e81` | beta |
| Terminal: indikator koin dan saham (lab) | `feature/UD1172` | Aggressive buying against selling in four views: Imbalance, Flow share, Value, Net | `c215c8efc` | beta |
| Terminal: indikator koin dan saham (lab) | `feature/UD1178` | Liquidation Levels for coins: Zones, Profile, Heatmap | `96ed50fec`, `90e0c858c` | beta |
| Alert: indikator koin dan saham (lab) | `feature/UD1104` | Alerts on a breakout (coins, shares) and on a share's Exhaustion and Absorption | `30e4ad206` | beta |
| Alert: indikator koin dan saham (lab) | `feature/UD641` | Alerts on the five Trade Flow indicators and on the band of Institutional vs Retail Net | `0950e8ac6` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/screener-UD1106` | Questions shaped like a query: CASE, HAVING, two groupings, brackets inside brackets | `f0116946d`, `b0f0cbaeb` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/screener-UD1140` | The buttons under a table answered by the program, without a model | `b11adc79d` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/screener-UD1141` | What each broker holds, and a row for each broker in each stock | `b3a180b21`, `7078c5d4f`, `b2c151152` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/screener-UD1152` | Days marked on the chart, remarks, brokers' inventory | `2bcf74aa2` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/screener-UD1154` | A row of several stocks opens on its stocks | `79bba6834` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/ai-screener-rows-open` | A row of the calculator opens to its days and its brokers, and a figure is told of one stock first (the user 2027-01-01: "4 kalau bisa langsung di keluarin aja dengan cara klik", "Pasang & bangun mockup") | `14777afb6` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/ai-screener-rewind-branch` | Rewind and Branch under every answer (the user: "opsi to rewind chat and create branch maybe?", "Pasang & bangun mockup" 2027-01-01) | `14777afb6` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/UD1163-link` | The link beside "Understood as": the other reading of a question, without a model | `baed43139` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/UD1164` | Alt+S marks a day on the chart, and the AI chat answers about the marks | `0fb527390` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/UD1173` | A column may be any indicator, one without a number too, told in words | `a62cc1683`, `4eb26b432` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/UD1174` | Every chip of "Understood as" has a menu and a cross, without the model | `49aaada39`, `b7f4eebbc`, `7a25eb007` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/UD1175` | What brokers paid with brokers, investor, top and days of one's own, and the Loaders line, in words | `59def8998`, `4759c7a6f`, `343d9874b`, `7a25eb007` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/UD1175-plus` | The "+" at the end of the chips, "Use as", and the menu of what brokers paid with two days and chosen brokers | `a81b9f6a4` | beta |
| The new Screener, the AI Screener and the connector (lab) | `feature/UD1175-card` | The card of what brokers paid on the Screener page, and a loaders answer opened and saved there | `a00bc31d8` | beta |
| EDGE on a phone | `feature/watchlist-phone-list` | The Watchlist on a phone is a compact list | `562982626` | beta |
| Fitur: halaman dan kotak untuk Guest dan Free (EXEC-VISITOR-LIVE) | `feature/EXEC-VISITOR-LIVE-box` | The box of a visitor and of the Free plan over the blurred page | `c3931bf65` | branch |
| Fitur: halaman dan kotak untuk Guest dan Free (EXEC-VISITOR-LIVE) | `feature/EXEC-VISITOR-LIVE-pages` | The eleven pages for a visitor and the Free plan, their closed names never sent | `53edfaad7`, `852d2688b`, `3e28c7a6a` | branch |
| Fitur: halaman dan kotak untuk Guest dan Free (EXEC-VISITOR-LIVE) | `feature/EXEC-VISITOR-LIVE-terminal` | BBCA in the Terminal without a broker named and from 1 September 2025 on | `a5e2f8c3c`, `51ca696e0` | branch |

## Menunggu uji ulang: 2060 item

"Berjalan di" adalah tempat commit perbaikan berjalan (`verification/records/deployed_commits.json`): live, beta,
branch (belum di-deploy), bukan kode (catatan saja), tanpa commit (tidak ada commit yang disebut).

| Area | Eksekusi | Item | live | beta | branch | bukan kode | tanpa commit |
|---|---|---|---|---|---|---|---|
| Alert: audit 30 Desember (koin dan saham) | EXEC-COIN-ALERTS | 55 | 0 | 55 | 0 | 0 | 0 |
| Mesin uji bersama (orc-test-runner) | EXEC-PG-EVICT | 2 | 0 | 2 | 0 | 0 | 0 |
| Strategy Monitor: the engine, the paper trades and the page (a lab tab) | EXEC-STRATEGY-ENGINE, EXEC-AI-TRADER | 97 | 0 | 96 | 1 | 0 | 0 |
| Akun dan keamanan: re-check ronde 1 (R1) | EXEC-MU-ACCOUNTS | 40 | 36 | 0 | 0 | 4 | 0 |
| Akun dan keamanan: re-check ronde 2 (R2) | EXEC-MU-ACCOUNTS | 38 | 35 | 0 | 0 | 3 | 0 |
| Dua situs dan relay Terminal (cek 3c) | EXEC-MU-ACCOUNTS | 20 | 16 | 0 | 0 | 4 | 0 |
| Situs live: cek sebelum dan sesudah dibuka | EXEC-MU-ACCOUNTS | 21 | 17 | 0 | 0 | 4 | 0 |
| Item lab dan saringan rilis (3f) | EXEC-MU-ACCOUNTS | 19 | 14 | 0 | 0 | 5 | 0 |
| Mode contoh untuk pengunjung dan paket gratis | EXEC-MU-ACCOUNTS | 11 | 11 | 0 | 0 | 0 | 0 |
| Halaman admin dan support (Fase 4) | EXEC-MU-ACCOUNTS | 3 | 3 | 0 | 0 | 0 | 0 |
| Test-out fix round 1 (2026-11-22) | EXEC-MU-ACCOUNTS | 19 | 14 | 0 | 0 | 4 | 1 |
| Perbaikan sesudah ledger langkah 8 (2026-11-22/23) | EXEC-MU-ACCOUNTS | 7 | 7 | 0 | 0 | 0 | 0 |
| Panduan lab, lab dibuka, jendela registrasi (test-out 2026-11-23) | EXEC-MU-ACCOUNTS | 17 | 13 | 0 | 0 | 4 | 0 |
| Tahap preview dan Flow lab (cek langkah 2-3) | EXEC-MU-ACCOUNTS | 20 | 20 | 0 | 0 | 0 | 0 |
| Publisher: berkas events terbit ulang bila isi aksi korporasi berubah (ERRORS M567) | EXEC-EVENTS-STAMP | 1 | 1 | 0 | 0 | 0 | 0 |
| Screener dan Backtest: re-check ronde 3 harga terdistorsi (ERRORS M568) | EXEC-PRICE-DISTORTION | 4 | 4 | 0 | 0 | 0 | 0 |
| Backtest, Screener dan Terminal: state fokus dan terpilih mengikuti Terminal, pilihan yang terpotong (ERRORS M570) | EXEC-VISUAL-STATES | 2 | 2 | 0 | 0 | 0 | 0 |
| Sector Analysis: nama file keluarga sector/ (ERRORS M572) | EXEC-SECTOR-ANALYSIS | 1 | 0 | 0 | 0 | 1 | 0 |
| Sector Analysis: cek 2 halaman (5 agen Sonnet medium, 27 Nov 2026) | EXEC-SECTOR-ANALYSIS | 1 | 1 | 0 | 0 | 0 | 0 |
| Radar: cek 3 papan (5 agen Sonnet medium, 28 Nov 2026) | EXEC-RADAR-VIEW | 6 | 6 | 0 | 0 | 0 | 0 |
| Radar: cek 3 halaman filter (5 agen Sonnet medium, 28 Nov 2026) | EXEC-RADAR-VIEW | 13 | 13 | 0 | 0 | 0 | 0 |
| Sector Analysis: cek 3 rentang Custom (5 agen Sonnet medium, 28 Nov 2026) | EXEC-SECTOR-ANALYSIS | 2 | 2 | 0 | 0 | 0 | 0 |
| Sector Analysis: cek 3 Breadth (5 agen Sonnet medium, 28 Nov 2026) | EXEC-SECTOR-ANALYSIS | 2 | 2 | 0 | 0 | 0 | 0 |
| EDGE lintas halaman: cek 3 (5 agen Sonnet medium, 28 Nov 2026) | EXEC-RADAR-VIEW | 7 | 7 | 0 | 0 | 0 | 0 |
| Radar dan Sector: screenshot user sesudah cek 3 (28 Nov 2026) | EXEC-RADAR-VIEW, EXEC-SECTOR-ANALYSIS | 6 | 6 | 0 | 0 | 0 | 0 |
| Operasi: skrip restart Postgres (ERRORS M584) | EXEC-CORP-ACTION, EXEC-NEW-LISTINGS | 2 | 2 | 0 | 0 | 0 | 0 |
| EDGE: halaman Corporate Actions dan CI (ERRORS M585) | EXEC-CORP-ACTION | 1 | 1 | 0 | 0 | 0 | 0 |
| Corporate Actions: tampilan (ca-check1 V) | EXEC-CORP-ACTION | 13 | 13 | 0 | 0 | 0 | 0 |
| Corporate Actions: interaksi (ca-check1 I) | EXEC-CORP-ACTION | 20 | 20 | 0 | 0 | 0 | 0 |
| Corporate Actions: integritas data (ca-check1 D) | EXEC-CORP-ACTION | 6 | 6 | 0 | 0 | 0 | 0 |
| Corporate Actions: backend dan alur (ca-check1 B) | EXEC-CORP-ACTION | 5 | 5 | 0 | 0 | 0 | 0 |
| Sector Analysis: zoom dan hover grafik (W4) | EXEC-SELECT-HOVER | 1 | 1 | 0 | 0 | 0 | 0 |
| Alat kerja: job runner Railway | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| Publisher: catatan kegagalan halaman | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| Publisher: Broker P&L basis | EXEC-BROKER-PNL | 2 | 2 | 0 | 0 | 0 | 0 |
| CI: pembaca railway.ts | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: aturan hari naik | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| CI: file hasil build shell | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: kecepatan klik | EXEC-BROKER-PNL | 3 | 3 | 0 | 0 | 0 | 0 |
| CI: catatan dan penunjuk dokumen | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| Dokumen onboarding indikator | EXEC-INDICATOR-ONBOARDING-DOCS | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: crosshair | EXEC-CROSSHAIR-FLING | 1 | 1 | 0 | 0 | 0 | 0 |
| Scripts: Railway CLI | EXEC-PG-MEMORY-SCRIPT, EXEC-RAILWAY-CLI-SCOPE | 2 | 2 | 0 | 0 | 0 | 0 |
| Screener and Backtest: flow output names | EXEC-ALPHA-GROUP | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: grafik mengikuti ganti tema (ERRORS M607) | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: satu gaya pil terpilih (ERRORS M608) | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: pemilih broker di jendela (ERRORS M609) | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal (M615) | EXEC-TERMINAL-INV-UI | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal (M614) | EXEC-TERMINAL-INV-UI | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal (M613) | EXEC-TERMINAL-INV-UI | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal (M612) | EXEC-TERMINAL-INV-UI | 1 | 1 | 0 | 0 | 0 | 0 |
| CI (M616) | EXEC-LEADERBOARD | 1 | 1 | 0 | 0 | 0 | 0 |
| Cek C1207 A | EXEC-LEADERBOARD | 5 | 5 | 0 | 0 | 0 | 0 |
| Cek C1207 B | EXEC-LEADERBOARD | 4 | 4 | 0 | 0 | 0 | 0 |
| Cek C1207 C | EXEC-LEADERBOARD | 5 | 5 | 0 | 0 | 0 | 0 |
| Cek C1207 D | EXEC-LEADERBOARD | 13 | 13 | 0 | 0 | 0 | 0 |
| Cek C1207 E | EXEC-LEADERBOARD | 8 | 8 | 0 | 0 | 0 | 0 |
| Cek C1207 F | EXEC-LEADERBOARD | 10 | 10 | 0 | 0 | 0 | 0 |
| Cek C1207 G | EXEC-LEADERBOARD | 4 | 4 | 0 | 0 | 0 | 0 |
| Cek C1207 H | EXEC-LEADERBOARD | 12 | 12 | 0 | 0 | 0 | 0 |
| Cek C1207 I | EXEC-LEADERBOARD | 4 | 4 | 0 | 0 | 0 | 0 |
| Cek C1207 J | EXEC-LEADERBOARD | 4 | 4 | 0 | 0 | 0 | 0 |
| Broker P&L worker | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: tabel sesi di jendela saham | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| Image worker: modul yang dimuat ikut tersalin | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| Leaderboard: lebar kolom tabel | EXEC-LEADERBOARD | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: tinggi kotak | EXEC-TERMINAL-INV-UI | 1 | 1 | 0 | 0 | 0 | 0 |
| Tes edge-bff yang tidak stabil (ERRORS M587) | EXEC-MU-ACCOUNTS | 1 | 1 | 0 | 0 | 0 | 0 |
| Screener: catatan di atas tabel hasil | EXEC-MULTI-TIMEFRAME | 1 | 1 | 0 | 0 | 0 | 0 |
| Backtest: pita out-of-sample di grafik Equity | EXEC-MULTI-TIMEFRAME | 1 | 1 | 0 | 0 | 0 | 0 |
| Screener dan Backtest: kata 'session' pada kondisi intraday | EXEC-MULTI-TIMEFRAME | 1 | 1 | 0 | 0 | 0 | 0 |
| Cek CHK1210 A1: panel kanan Institutional vs Retail | EXEC-INST-RETAIL | 6 | 6 | 0 | 0 | 0 | 0 |
| Cek CHK1210 A2: pita STD FL34 dan kolom angka Flow | EXEC-INST-RETAIL | 8 | 8 | 0 | 0 | 0 | 0 |
| Cek CHK1210 A3: FL57 Group Activity Bubbles (lab) | EXEC-INST-RETAIL | 10 | 10 | 0 | 0 | 0 | 0 |
| Cek CHK1210 A4: garis referensi 28 indikator Flow | EXEC-FLOW-REFLINE | 8 | 8 | 0 | 0 | 0 | 0 |
| Cek CHK1210 A5: regresi lintas sistem | EXEC-INST-RETAIL | 6 | 6 | 0 | 0 | 0 | 0 |
| Terminal: jendela Institutional vs Retail | EXEC-INST-RETAIL | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: panah hari besar | EXEC-UD188-PANELS | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: peta Foreign x Domestic dan inventory | EXEC-UD188-PANELS | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: Depth vs size | EXEC-UD188-PANELS | 1 | 1 | 0 | 0 | 0 | 0 |
| Modul zoom bersama: semua halaman | EXEC-UD188-PANELS | 1 | 1 | 0 | 0 | 0 | 0 |
| Fitur: tab workspace EDGE (EXEC-WORKSPACE-TABS) | EXEC-WORKSPACE-TABS | 4 | 4 | 0 | 0 | 0 | 0 |
| Fitur: harga live IDX (EXEC-IDX-REDIS-PILOT) | EXEC-IDX-REDIS-PILOT | 9 | 9 | 0 | 0 | 0 | 0 |
| Terminal: panel kanan (crosshair) | EXEC-UD188-PANELS | 2 | 2 | 0 | 0 | 0 | 0 |
| EDGE: waktu muat halaman (shell dan halaman berbingkai) | EXEC-MU-ACCOUNTS | 1 | 1 | 0 | 0 | 0 | 0 |
| CI: tes halaman dan penunjuk baris | EXEC-MU-ACCOUNTS | 1 | 1 | 0 | 0 | 0 | 0 |
| Muat halaman: file shell, petunjuk baca, logo, Corporate Actions, katalog | EXEC-MU-ACCOUNTS | 1 | 1 | 0 | 0 | 0 | 0 |
| Kotak pesan: teks yang diketik sebelum server menerima pertanyaan | EXEC-MU-ACCOUNTS | 1 | 1 | 0 | 0 | 0 | 0 |
| Tab workspace: tab yang sudah dibuka tidak dimuat ulang saat diklik di strip | EXEC-WORKSPACE-TABS | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L dan Leaderboard: worker tidur saat sepi, bangun saat halaman dibuka | EXEC-BROKER-PNL | 1 | 1 | 0 | 0 | 0 | 0 |
| Memori Postgres: cache dibuang tiap 30 menit tanpa restart | EXEC-PG-EVICT | 1 | 1 | 0 | 0 | 0 | 0 |
| Memori Postgres: restart tidak memotong job yang sedang berjalan | EXEC-PG-EVICT | 1 | 1 | 0 | 0 | 0 | 0 |
| Screener: bangun tidur tanpa terbitan campur | EXEC-WAKE-FIXES | 1 | 1 | 0 | 0 | 0 | 0 |
| Notifikasi Telegram saat telegram-monitor tidur | EXEC-WAKE-FIXES | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L dan Leaderboard: worker bangun lebih cepat | EXEC-WAKE-FIXES | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: panel kanan (smooth, CHART_INTERACTIONS C15) | EXEC-SMOOTH-ALL | 1 | 1 | 0 | 0 | 0 | 0 |
| CI dan halaman Backtest | EXEC-MULTI-TIMEFRAME | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal (EXEC-TERMINAL-MULTICHART fase 0) | EXEC-TERMINAL-MULTICHART | 4 | 4 | 0 | 0 | 0 | 0 |
| Terminal: panel Broker inventory kosong setelah sumbu Y ditarik (riwayat broker penuh); zoom lama menunjukkan sesi lain | EXEC-SMOOTH-SCATTER | 1 | 1 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K1: tabel jendela tetap memakai sesi zoom lama setelah subjek grafik berganti | EXEC-SECTOR-WINDOWS | 3 | 3 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K2: klik titik scatter di jendela mati setelah zoom | EXEC-SECTOR-WINDOWS | 1 | 1 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K3: kepala tabel kanan jendela terjepit | EXEC-SECTOR-WINDOWS | 4 | 4 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K4: tata letak jendela saat ukuran layar berubah | EXEC-SECTOR-WINDOWS | 10 | 10 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K5: fokus keyboard jatuh ke halaman | EXEC-SECTOR-WINDOWS | 6 | 6 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K6: label menimpa titik, kotak dan chip sumbu | EXEC-SECTOR-WINDOWS | 6 | 6 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K7: jendela tidak menyebut return sektor sebagai basket berbobot | EXEC-SECTOR-WINDOWS | 6 | 6 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K9: daftar jendela memotong baris terakhir | EXEC-SECTOR-WINDOWS | 2 | 2 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K10: subjudul jendela tidak dipotong di HP | EXEC-SECTOR-WINDOWS | 1 | 1 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K11: kepala kolom matriks terpotong | EXEC-SECTOR-WINDOWS | 3 | 3 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K12: jendela Breadth | EXEC-SECTOR-WINDOWS | 5 | 5 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K13: kartu digambar ulang seluruhnya; 957 baris Breadth | EXEC-SECTOR-WINDOWS | 5 | 5 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K14: tombol Reset menutup nama kuadran | EXEC-SECTOR-WINDOWS | 2 | 2 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K15: tinggi kartu berubah saat zoom, hover atau pilih | EXEC-SECTOR-WINDOWS | 4 | 4 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214 K16: temuan kecil jendela dan kartu | EXEC-SECTOR-WINDOWS | 26 | 26 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214: menunggu keputusan user (UD242: apa yang jendela warisi dari kartunya (urutan, pilihan berwarna, urutan matriks, pasangan, mode)) | EXEC-SECTOR-WINDOWS | 6 | 6 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214: menunggu keputusan user (UD243: urutan jendela tabel saja di HP) | EXEC-SECTOR-WINDOWS | 2 | 2 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214: menunggu keputusan user (UD244: cara membandingkan sektor dengan sentuhan) | EXEC-SECTOR-WINDOWS | 1 | 1 | 0 | 0 | 0 | 0 |
| Cek SECTOR-QA-20261214: menunggu keputusan user (UD245: satu berhenti Tab per tabel (roving tabindex)) | EXEC-SECTOR-WINDOWS | 1 | 1 | 0 | 0 | 0 | 0 |
| Sector Analysis: kolom Sector di lima jendela Breadth tidak bisa diurutkan | EXEC-SECTOR-WINDOWS | 1 | 1 | 0 | 0 | 0 | 0 |
| CI dan kerangka EDGE (dialog dan menu) | EXEC-MU-ACCOUNTS | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal multi-chart (EXEC-TERMINAL-MULTICHART, lab di beta) | EXEC-TERMINAL-MULTICHART | 4 | 4 | 0 | 0 | 0 | 0 |
| Scatter halus: zoom dan drag tidak lagi membangun ulang bagian yang tidak berubah (Sector Analysis, Leaderboard, Broker P&L) | EXEC-SMOOTH-SCATTER | 1 | 1 | 0 | 0 | 0 | 0 |
| Tabel dengan sort (T9, sembilan halaman) | EXEC-UI-CONSISTENCY | 2 | 2 | 0 | 0 | 0 | 0 |
| Market cap: riwayat jumlah saham yang salah sesudah split/bonus (ERRORS M724) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| CI: suite market-python-sandbox tidak dijalankan (ERRORS M726) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| Screener worker: file opsional rusak menahan refresh (ERRORS M719) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| Sector/Screener: alasan pilihan nonaktif hanya di tooltip (MC22 a) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| Screener: format angka market cap beda dengan halaman lain (MC22 c) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| Screener worker: file opsional yang gagal dibaca menahan refresh (ERRORS M719 bagian 2) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| Screener: field yang ditolak merebut fokus dari field berikutnya (ERRORS M720) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| Screener: pembulatan compact() pada nilai seri dan unit xfmt() (ERRORS M721) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| Publisher: stempel bergantung pada search_path sesi (ERRORS M717) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| Publisher: panggilan bertanda kutip dan BEGIN ATOMIC tidak terlihat (ERRORS M717) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| CI: job market-python-sandbox merah di runner non-root (ERRORS M726) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| Market cap: sisa SGER dan kuartal benar yang ikut ditandai (ERRORS M724) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| CI: penjaga menerima bentuk -mfoo, --collect-only, \|\| true, echo (ERRORS M726) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| Harga harian: satu nilai kutipan bukan mapping menggagalkan semua market cap hari itu (ERRORS M725) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| Harga harian: alasan dihitung dua kali untuk riwayat rusak (ERRORS M725) | EXEC-MCAP | 1 | 1 | 0 | 0 | 0 | 0 |
| CI: penunjuk baris SCREENER_ONBOARDING.md (ERRORS M729) | EXEC-MCAP | 1 | 0 | 0 | 0 | 1 | 0 |
| Fitur: indikator lab baru (EXEC-ALPHA-SMI-MTF) | EXEC-ALPHA-SMI-MTF | 21 | 17 | 0 | 0 | 4 | 0 |
| Terminal live candle (EXEC-FL-UPDATE F6) | EXEC-FL-UPDATE | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: maximised pane (EXEC-FL-UPDATE, found before its deploy) | EXEC-FL-UPDATE | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal multi-chart: Sync Crosshair (EXEC-FL-UPDATE, found before its deploy) | EXEC-FL-UPDATE | 1 | 1 | 0 | 0 | 0 | 0 |
| Railway: screener-worker watch paths (EXEC-FL-UPDATE, UD272) | EXEC-FL-UPDATE | 1 | 1 | 0 | 0 | 0 | 0 |
| Indikator FL: broker per jenis investor (EXEC-FL-UPDATE), putaran cek agents_20261215-flupdate-r1 | EXEC-FL-UPDATE | 47 | 47 | 0 | 0 | 0 | 0 |
| Terminal: penjaga status halaman (CI merah di main, EXEC-SYNC-15DES) | EXEC-SYNC-15DES | 3 | 3 | 0 | 0 | 0 | 0 |
| Tes halaman contoh: tes yang terlewat (skip) terbaca lulus (EXEC-SYNC-15DES) | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal multi-chart: kotak terkunci dari chart 2-4 (EXEC-SYNC-15DES) | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal multi-chart: chart baru meminta kotak upgrade tanpa diminta (EXEC-SYNC-15DES) | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| Tes: tiruan terminal-api memegang aturan lama (EXEC-SYNC-15DES) | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| CI: penunjuk baris panduan Screener (EXEC-SYNC-15DES) | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| CI: tes notifikasi registrasi bergantung jam (EXEC-SYNC-15DES) | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: tes keadaan halaman (page life) | EXEC-FL-UPDATE | 1 | 1 | 0 | 0 | 0 | 0 |
| Jendela Brokers bersama: cincin fokus di kolom cari | EXEC-TERMINAL-REFINE | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: kotak FL51/FL52 di atas jendela | EXEC-TERMINAL-REFINE | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: cincin fokus biru (Reset zoom, tanda Auto-pick) | EXEC-TERMINAL-REFINE | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: catatan FL19/FL20 tanpa posisi bersih | EXEC-TERMINAL-REFINE | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: label daftar tumbuh 4 + 3 | EXEC-TERMINAL-REFINE | 1 | 1 | 0 | 0 | 0 | 0 |
| Gerbang look-ahead: parameter dengan when | EXEC-FL-SD-REF | 1 | 1 | 0 | 0 | 0 | 0 |
| Login database terminal: skrip pembuat login (EXEC-SYNC-15DES SY8) | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| EDGE algo: login publisher dan peran refresher | EXEC-EDGE-ALGO-FLOW | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: keadaan terbuka dan fokus (UD313, UD314) | EXEC-TERMINAL-REFINE | 2 | 2 | 0 | 0 | 0 | 0 |
| Backtest: angka bawaan Flow sama dengan yang dihitung (UD306, UD308) | EXEC-FL-SD-REF | 1 | 1 | 0 | 0 | 0 | 0 |
| CI: penunjuk baris dan deklarasi Railway (EXEC-SYNC-15DES SY8) | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| Harga live: ticker yang diminta halaman (EXEC-SYNC-15DES) | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| Uji asap promosi: aturan yang diuji (EXEC-SYNC-15DES) | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| CI: pemindai build publik dan dataset lab (EXEC-SYNC-15DES) | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: keputusan data 10 menit dan per jam di halaman | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| EDGE algo: bangun penuh membaca data broker | EXEC-EDGE-ALGO-FLOW | 1 | 1 | 0 | 0 | 0 | 0 |
| EDGE algo: pengecekan angka, data mentah, tampilan | EXEC-EDGE-ALGO-FLOW | 15 | 15 | 0 | 0 | 0 | 0 |
| edge-bff: build lab halaman dan tahap data set | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| EDGE: gambar pertama halaman menunggu hak pengguna | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: catatan grafik bertumpuk (riwayat dan lencana per jam) | EXEC-SYNC-15DES | 1 | 1 | 0 | 0 | 0 | 0 |
| Halaman: tombol terpilih (segmented) di mode gelap | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Sector Analysis: warna sektor dan model klik jendela | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Tabel dan Terminal: garis batas kolom yang bisa digeser | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Sector Analysis: urutkan tabel pohon dan matriks pasangan | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Market Overview: pilihan Sector di Market map | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Leaderboard: tile 1D/5D/1M dan kepala tabel jendela | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Sector Analysis: pita abu-abu di kolom terpilih | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Leaderboard: catatan urutan di baris pencarian | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal multi-chart: sinkron Symbol dan Interval | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: zoom tetap setelah Alt+B | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: kepala Flow Timeline di lebar laptop | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Radar: kepala Candidates di lebar laptop | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: baris Top N dan board di panel kanan | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: kartu Close and avg cost di 1384-1480 px | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Screener: filter hasil terpotong | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: legenda di bawah catatan grafik (1H) | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Radar: jarak baris kartu pertama | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: jendela Broker inventory (cacat saat dibangun) | EXEC-FEATURE-ADD-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: satu aturan warna garis Domestik | EXEC-FEATURE-ADD-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: Loaders Show Sellers tanpa garis biaya | EXEC-FEATURE-ADD-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: catatan legenda FL52 | EXEC-FEATURE-ADD-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: legenda Loaders keluar jendela | EXEC-FEATURE-ADD-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: langkah look check yang tidak menggeser tampilan | EXEC-FEATURE-ADD-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: nama slot b10 pada values() | EXEC-FEATURE-ADD-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: teks badge jendela Broker inventory | EXEC-FEATURE-ADD-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: teks badge garis putih/gelap menurut kontras | EXEC-FEATURE-ADD-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Cek: skrip yang membaca jendela lama | EXEC-FEATURE-ADD-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Corporate Actions: baris terakhir tabel Events | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Tabel: scrollbar mendatar dihitung (table-fit) | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal dan Leaderboard: sama 1:1 dengan mockup yang disetujui | EXEC-FEATURE-ADD-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Dialog alert dan worker | EXEC-TERMINAL-ALERTS, EXEC-ALERT-TELEGRAM | 5 | 5 | 0 | 0 | 0 | 0 |
| Re-check alert: engine | EXEC-TERMINAL-ALERTS | 1 | 1 | 0 | 0 | 0 | 0 |
| Re-check alert: delivery | EXEC-TERMINAL-ALERTS | 2 | 2 | 0 | 0 | 0 | 0 |
| Re-check alert: dialog | EXEC-TERMINAL-ALERTS | 4 | 4 | 0 | 0 | 0 | 0 |
| Re-check alert: page | EXEC-TERMINAL-ALERTS | 4 | 4 | 0 | 0 | 0 | 0 |
| Terminal: dialog alert 1:1 dengan mockup | EXEC-TERMINAL-ALERTS | 1 | 1 | 0 | 0 | 0 | 0 |
| Tab lab: hak teaser | EXEC-CHART-PATTERNS | 1 | 1 | 0 | 0 | 0 | 0 |
| Chart pattern: perbaikan | EXEC-CHART-PATTERNS | 6 | 6 | 0 | 0 | 0 | 0 |
| Terminal: panel kanan Watchlist dan Alerts | EXEC-TERMINAL-ALERTS | 1 | 1 | 0 | 0 | 0 | 0 |
| Sector Analysis: kata "Clicked" di legenda Rank change pada layar sentuh | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Tab workspace: nomor tab unik di semua jendela | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Tab workspace: tab duplikat membawa setelan asalnya | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal multi-chart: susunan tab ditulis saat pertama dibuka | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Corporate Actions: kepala panel History satu baris | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: tabel Stocks baris utuh | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Tes edge-bff sesudah CP53 B, M841, CP56 | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Jendela Broker inventory dan kotak FA5: 1:1 dengan mockup | EXEC-FEATURE-ADD-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Leaderboard: angka ubin terpotong | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Tab kerja Terminal: setelan tab yang masih terbuka | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Tab kerja Terminal: salinan saat Duplicate | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Sector Analysis: tabel kartu berakhir di baris utuh | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Sector Analysis: kontrol kepala kartu di tepi judul | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: tombol pilihan filter tidak terpecah di ponsel | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: daftar cost dan inventory di dalam kartu | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Sector Analysis: satu warna kuadran Weakening | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Alert: mesin | EXEC-TERMINAL-ALERTS, EXEC-TRADE-FLOW-IND | 6 | 4 | 2 | 0 | 0 | 0 |
| Alert: kecepatan dan kesehatan worker | EXEC-TERMINAL-ALERTS | 6 | 6 | 0 | 0 | 0 | 0 |
| Alert: pengiriman | EXEC-TERMINAL-ALERTS | 7 | 7 | 0 | 0 | 0 | 0 |
| Alert: dialog | EXEC-TERMINAL-ALERTS | 3 | 3 | 0 | 0 | 0 | 0 |
| Alert: halaman, panel, Screener/Backtest | EXEC-TERMINAL-ALERTS, EXEC-ALERT-LAYOUTS | 7 | 7 | 0 | 0 | 0 | 0 |
| Alert: CI | EXEC-TERMINAL-ALERTS, EXEC-ALERT-LAYOUTS | 6 | 4 | 0 | 0 | 2 | 0 |
| Halaman: tombol terpilih di mode gelap (jendela kondisi Backtest) | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Corporate Actions: geser lebar kolom tidak patah-patah | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Radar: tanda tabel Candidates bisa digeser | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: panel kanan di Full screen dan panel diperbesar | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: menu di atas garis batas panel | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Radar: judul kolom salinan sejajar | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Menu kiri: pita terpilih di layar pendek | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Radar: kepala tabel tidak tembus | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Leaderboard: dialog Universe lega | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: dialog Universe nama utuh | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Universe: satu rancangan untuk dua halaman | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: memilih periode di chart tanpa tertutup jendela | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: ikon Search markets di tengah | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: nama seri alert garis pane | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: cek Reset Flow Timeline di ponsel | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Menu kiri bisa digulir di layar pendek | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Alt+T di Terminal untuk trend line | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Menu akun satu baris | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Tes browser yang mengklik menu Terminal | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: gambar per layout | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Sector: tampilan kuadran jendela sama dengan kartu | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Broker P&L: chart mulai dari harga pertama | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Label sumbu harga utuh dan jarak di bawah toolbar | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Tema gelap: kartu lebih jelas | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: view-change work | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: first paint | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: grid | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal I68: perbaikan | EXEC-CHART-PATTERNS | 7 | 7 | 0 | 0 | 0 | 0 |
| Screener and Backtest pages: perbaikan | EXEC-CHART-PATTERNS | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: indicator computations | EXEC-REFINE-17DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Alerts | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Teks terpotong | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Leaderboard, Pattern Scan | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Pattern Scan | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Leaderboard: tab Nego + Cash | EXEC-REFINE-23DEC | 6 | 6 | 0 | 0 | 0 | 0 |
| Teks terpotong di semua halaman (audit D14) | EXEC-REFINE-23DEC | 13 | 13 | 0 | 0 | 0 | 0 |
| Terminal: jendela Broker inventory dan panel kanan | EXEC-REFINE-23DEC | 7 | 7 | 0 | 0 | 0 | 0 |
| Terminal: kotak Loaders dan Broker Inventory | EXEC-REFINE-23DEC | 7 | 7 | 0 | 0 | 0 | 0 |
| Terminal: indikator EDGE, pita deviasi, warna candle | EXEC-REFINE-23DEC | 7 | 7 | 0 | 0 | 0 | 0 |
| Terminal dan Pattern Scan: gerak chart dan pilih gambar | EXEC-REFINE-23DEC | 9 | 9 | 0 | 0 | 0 | 0 |
| Terminal: alert membuka layout | EXEC-REFINE-23DEC | 7 | 7 | 0 | 0 | 0 | 0 |
| Cek tampilan Terminal | EXEC-ALERT-LAYOUTS | 1 | 0 | 0 | 0 | 1 | 0 |
| Dialog alert Terminal | EXEC-ALERT-TELEGRAM | 1 | 1 | 0 | 0 | 0 | 0 |
| Tab dan akun | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Tabel: jarak kolom | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: gambar dan sumbu harga | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Catatan data pribadi | EXEC-ALERT-TELEGRAM | 1 | 0 | 0 | 0 | 1 | 0 |
| Pintu aset (crypto) | EXEC-ASSET-DOOR, EXEC-CRYPTO-PAGES, EXEC-ASSET-DERIVATIVES | 34 | 31 | 0 | 0 | 3 | 0 |
| Update broker Stockbit | EXEC-STOCKBIT-UPDATER, EXEC-STOCKBIT-ACTIVITY, EXEC-STOCKBIT-DAILY-SPEED | 3 | 3 | 0 | 0 | 0 | 0 |
| Railway config | EXEC-WAKE-FIXES | 1 | 0 | 0 | 0 | 1 | 0 |
| Terminal: pembukaan halaman (UD600, UD601) | EXEC-REFINE-23DEC | 2 | 2 | 0 | 0 | 0 | 0 |
| Shell: alamat dan tab | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| CI dan dokumen | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: ganti ticker (UD604) | EXEC-REFINE-23DEC | 3 | 3 | 0 | 0 | 0 | 0 |
| Screener: pratinjau (UD605) | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Leaderboard: tab (UD607) | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Corporate Actions: tabel (UD607) | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: multi-chart (UD604) | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: zoom dan kelancaran (D27-D30) | EXEC-REFINE-23DEC | 2 | 2 | 0 | 0 | 0 | 0 |
| Semua halaman: pengaturan yang ikut akun | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Cek 24 Des: Kecepatan semua halaman | EXEC-REFINE-23DEC | 5 | 5 | 0 | 0 | 0 | 0 |
| Cek 24 Des: Terminal: chart, pencarian dan zoom | EXEC-REFINE-23DEC | 14 | 14 | 0 | 0 | 0 | 0 |
| Cek 24 Des: Terminal: angka, peristiwa dan statistik | EXEC-REFINE-23DEC | 6 | 6 | 0 | 0 | 0 | 0 |
| Cek 24 Des: Terminal: indikator | EXEC-REFINE-23DEC | 8 | 8 | 0 | 0 | 0 | 0 |
| Cek 24 Des: Leaderboard | EXEC-REFINE-23DEC | 11 | 11 | 0 | 0 | 0 | 0 |
| Cek 24 Des: Broker P&L | EXEC-REFINE-23DEC | 7 | 7 | 0 | 0 | 0 | 0 |
| Cek 24 Des: Market Overview dan Sector Analysis | EXEC-REFINE-23DEC | 8 | 8 | 0 | 0 | 0 | 0 |
| Cek 24 Des: Radar, Watchlist dan Pattern Scan | EXEC-REFINE-23DEC | 6 | 6 | 0 | 0 | 0 | 0 |
| Cek 24 Des: Backtest dan Screener | EXEC-REFINE-23DEC | 10 | 10 | 0 | 0 | 0 | 0 |
| Cek 24 Des: Alerts, tab dan alamat halaman | EXEC-REFINE-23DEC | 5 | 5 | 0 | 0 | 0 | 0 |
| Contoh tampilan Screener (mockup, belum di aplikasi) | EXEC-SCREENER | 1 | 1 | 0 | 0 | 0 | 0 |
| Screener worker: terbangun oleh deploy beta | EXEC-SCREENER | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: daftar indikator dan Add broker (UD649, UD651) | EXEC-REFINE-23DEC | 3 | 3 | 0 | 0 | 0 | 0 |
| Catatan dan CI | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Halaman: data berangkat saat klik (UD647) | EXEC-REFINE-23DEC | 4 | 4 | 0 | 0 | 0 | 0 |
| Cek 25 Des: Umum (Screener, Backtest, rumus, akses, regresi) | EXEC-TRADE-FLOW-IND | 27 | 27 | 0 | 0 | 0 | 0 |
| Cek 25 Des: Trade Flow | EXEC-TRADE-FLOW-IND | 24 | 24 | 0 | 0 | 0 | 0 |
| Cek 25 Des: Visual dan interaksi semua indikator Terminal | EXEC-TRADE-FLOW-IND | 65 | 65 | 0 | 0 | 0 | 0 |
| Chart patterns: continuation (the pause after a pole) | EXEC-CHART-PATTERNS | 2 | 2 | 0 | 0 | 0 | 0 |
| Chart patterns: the engine | EXEC-CHART-PATTERNS | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal | EXEC-CRYPTO-PAGES, EXEC-RP-LOOK-2 | 3 | 2 | 0 | 0 | 1 | 0 |
| terminal-api dan publisher | EXEC-CRYPTO-PAGES | 1 | 1 | 0 | 0 | 0 | 0 |
| Dokumen dan CI | EXEC-CRYPTO-PAGES, EXEC-SCREENER-SIMPLE | 3 | 2 | 1 | 0 | 0 | 0 |
| Terminal: Loaders empat tab, Broker Inventory, Radar Day N (UD658) | EXEC-REFINE-23DEC | 4 | 4 | 0 | 0 | 0 | 0 |
| Radar: ikon filter dan baris "ditemukan oleh" (UD659) | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: warna Loaders (UD660) | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| CI: uji backend di main (M1197) | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Alert | EXEC-TERMINAL-ALERTS | 1 | 1 | 0 | 0 | 0 | 0 |
| Pattern Scan: perbaikan | EXEC-CHART-PATTERNS | 21 | 21 | 0 | 0 | 0 | 0 |
| New Screener: the page on made-up data | EXEC-SCREENER-SIMPLE | 3 | 3 | 0 | 0 | 0 | 0 |
| New Screener: the page (a lab tab) and its way to the figures | EXEC-SCREENER-SIMPLE, EXEC-LIVE-PARITY | 208 | 21 | 187 | 0 | 0 | 0 |
| Cek 26 Des: Terminal: angka | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Cek 26 Des: Terminal: Loaders, tombol, ponsel | EXEC-REFINE-23DEC | 3 | 3 | 0 | 0 | 0 | 0 |
| Cek 26 Des: Terminal: indikator | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Cek 26 Des: Koin di Terminal | EXEC-REFINE-23DEC | 2 | 2 | 0 | 0 | 0 | 0 |
| Cek 26 Des: Leaderboard, Broker P&L, Corporate Actions | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Cek 26 Des: Overview, Sector, Watchlist | EXEC-REFINE-23DEC | 2 | 2 | 0 | 0 | 0 | 0 |
| Cek 26 Des: Radar dan Pattern Scan | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Cek 26 Des: Screener lama dan baru | EXEC-REFINE-23DEC | 5 | 5 | 0 | 0 | 0 | 0 |
| Cek 26 Des: Kerangka, tab, akun, alert | EXEC-REFINE-23DEC | 3 | 3 | 0 | 0 | 0 | 0 |
| Chart patterns: the shapes | EXEC-CHART-PATTERNS | 4 | 4 | 0 | 0 | 0 | 0 |
| Chart patterns: continuation and sideways | EXEC-CHART-PATTERNS | 6 | 6 | 0 | 0 | 0 | 0 |
| Terminal: jendela peta Foreign x Domestic | EXEC-LOOK-CHECK-25DES | 1 | 1 | 0 | 0 | 0 | 0 |
| Terminal: EDGE Volatile, Net Flow Streak, tanda EDGE (UD664, UD665) | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| EDGE: pemasangan halaman (Docker) | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Backtest: jendela Add a condition | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Pattern Scan: penanda mesin pola | EXEC-REFINE-23DEC | 1 | 1 | 0 | 0 | 0 | 0 |
| Leaderboard: rentang di grafik peringkat | EXEC-LEADERBOARD | 1 | 1 | 0 | 0 | 0 | 0 |
| Data: saham baru (IPO) dan data brokernya | EXEC-NEW-LISTINGS | 1 | 1 | 0 | 0 | 0 | 0 |
| Data: alat riwayat harga | EXEC-NEW-LISTINGS | 1 | 1 | 0 | 0 | 0 | 0 |
| Data: pencarian tanggal putaran Stockbit | EXEC-STOCKBIT-DAILY-SPEED | 1 | 1 | 0 | 0 | 0 | 0 |
| Data dan tanggal: audit 27 Desember | EXEC-NEW-LISTINGS | 14 | 14 | 0 | 0 | 0 | 0 |
| Kecepatan muat untuk pengunjung dan Free | EXEC-LIVE-PARITY | 1 | 1 | 0 | 0 | 0 | 0 |
| Situs live setara beta | EXEC-LIVE-PARITY | 8 | 7 | 0 | 0 | 1 | 0 |
| Screener baru: tabel | EXEC-NEW-LISTINGS | 1 | 1 | 0 | 0 | 0 | 0 |
| Data: harga harian | EXEC-NEW-LISTINGS | 2 | 1 | 1 | 0 | 0 | 0 |
| Backtest: tripwire rilis indikator (ERRORS M553) | EXEC-LIVE-PARITY | 1 | 1 | 0 | 0 | 0 | 0 |
| The Alerts: the watcher of the alert worker's health (the beta's edge-bff) | EXEC-ALERT-LINE-GAP | 1 | 0 | 1 | 0 | 0 | 0 |
| Data crypto: audit 27 Desember | EXEC-ASSET-DERIVATIVES | 41 | 0 | 41 | 0 | 0 | 0 |
| AI Trader: the indicator sheet of the coins (a private service) | EXEC-AI-TRADER | 1 | 0 | 1 | 0 | 0 | 0 |
| Terminal: indikator futures koin | EXEC-ASSET-DERIVATIVES, EXEC-EXHAUSTION, EXEC-BREAKOUT-ABSORB | 23 | 0 | 23 | 0 | 0 | 0 |
| Database | EXEC-PG-EVICT | 1 | 0 | 1 | 0 | 0 | 0 |
| Shell: menu kiri | EXEC-NAV-LEFT | 1 | 0 | 1 | 0 | 0 | 0 |
| Futures & Spot Inventory: audit 29 Desember | EXEC-ASSET-DERIVATIVES | 38 | 0 | 38 | 0 | 0 | 0 |
| The AI chat in the Terminal's right panel (a lab module) | EXEC-SCREENER-SIMPLE | 18 | 0 | 18 | 0 | 0 | 0 |
| The Screener page | EXEC-SCREENER-SIMPLE | 1 | 0 | 1 | 0 | 0 | 0 |
| Terminal: harga live di bawah kursor | EXEC-ASSET-LIVE | 1 | 0 | 1 | 0 | 0 | 0 |
| Tes otomatis | EXEC-SCREENER-SIMPLE | 1 | 0 | 1 | 0 | 0 | 0 |
| edge-bff: the memory of the server | EXEC-LIVE-PARITY | 1 | 0 | 1 | 0 | 0 | 0 |
| Futures indicators: audit 30 Desember | EXEC-ASSET-DERIVATIVES | 31 | 0 | 31 | 0 | 0 | 0 |
| The AI Screener and the AI chat in the Terminal's right panel (lab) | EXEC-SCREENER-SIMPLE | 85 | 0 | 85 | 0 | 0 | 0 |
| Strategy Monitor: the Indicators tab | EXEC-INDICATOR-BOARD | 13 | 0 | 13 | 0 | 0 | 0 |
| Terminal: indikator koin dan saham (lab) | EXEC-BREAKOUT-ALERTS, EXEC-BREAKOUT-ABSORB | 30 | 0 | 30 | 0 | 0 | 0 |
| Alert: indikator koin dan saham (lab) | EXEC-BREAKOUT-ALERTS | 7 | 0 | 7 | 0 | 0 | 0 |
| The new Screener, the AI Screener and the connector (lab) | EXEC-SCREENER-SIMPLE | 96 | 0 | 94 | 0 | 2 | 0 |
| EDGE on a phone | EXEC-MOBILE-LOOK | 10 | 0 | 10 | 0 | 0 | 0 |
| Terminal: alert garis di panel indikator | EXEC-TRADE-FLOW-IND | 3 | 0 | 3 | 0 | 0 | 0 |

2 item sudah dua ronde diuji ulang. Aturan 8 membolehkan paling banyak dua ronde, lalu sisanya masuk
register keputusan; uji berikutnya hanya dengan keputusan user:

- `agents_20261127-sector-r2-mobex/MX2-8`
- `errors/M1020`

### Alert: audit 30 Desember (koin dan saham) (55)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261230-coin-alerts-audit/A5-1-F1` | A new, edited or resumed alert fires on an old candle when the live candles are away | `01ed39a0c` | beta | M1762 | 0 |
| `agents_20261230-coin-alerts-audit/A5-1-F2` | A price touch that comes back before the next reading, or a re-cross inside one candle, is never alerted | `c3bcbef49` | beta | M1781 | 0 |
| `agents_20261230-coin-alerts-audit/A5-1-F3` | An edited or re-armed alert is deaf for the rest of its candle: its hit is dropped as a repeat | `01ed39a0c` | beta | M1763 | 0 |
| `agents_20261230-coin-alerts-audit/A5-1-F4` | A candle closed by the clock during a feed outage is judged with a partial price, and never again | `01ed39a0c` | beta | M1783 | 0 |
| `agents_20261230-coin-alerts-audit/A5-1-F5` | A frozen forming candle is read as the price now for hours | `01ed39a0c` | beta | M1762 | 0 |
| `agents_20261230-coin-alerts-audit/A5-1-F6` | A coin's trend line, ray or channel with a point in the future is read at the wrong price (weekends skipped) | `01ed39a0c` | beta | M1768 | 0 |
| `agents_20261230-coin-alerts-audit/A5-1-F7` | A drawing anchored before the history the engine loads is silent for ever, with no error | `01ed39a0c` | beta | M1768 | 0 |
| `agents_20261230-coin-alerts-audit/A5-1-F8` | 'Once per minute' on a futures figure fires once per candle | `01ed39a0c` | beta | M1777 | 0 |
| `agents_20261230-coin-alerts-audit/A5-1-F10` | A CVD 'Cumulative' alert level depends on how much history the engine happens to load | `01ed39a0c` | beta | M1769 | 0 |
| `agents_20261230-coin-alerts-audit/A5-1-F11` | A hit on the forming candle is lost if the engine restarts before edge-bff fetches it | `c3bcbef49` | beta | M1781 | 0 |
| `agents_20261230-coin-alerts-audit/A5-1-F12` | Liquidations, funding and spot figures are not waited for before a candle is judged | `01ed39a0c` | beta | M1765 | 0 |
| `agents_20261230-coin-alerts-audit/A5-1-F13` | A candle in the middle of the list still marked running is skipped silently | `01ed39a0c` | beta | M1765 | 0 |
| `agents_20261230-coin-alerts-audit/A5-2-F1` | Weekly and monthly futures alerts add the running week/month to the last closed candle | `01ed39a0c` | beta | M1766 | 0 |
| `agents_20261230-coin-alerts-audit/A5-2-F2` | Changing a unit/reading on the chart rewrites the alert but keeps its threshold, on every coin | `01ed39a0c` | beta | M1782 | 0 |
| `agents_20261230-coin-alerts-audit/A5-2-F3` | Cumulative CVD (and OBV, PVT, ADL, NVI, PVI) is counted from wherever the published window starts, and jumps when it moves (next: 1 January 2027) | `01ed39a0c` | beta | M1769 | 0 |
| `agents_20261230-coin-alerts-audit/A5-2-F4` | Alerts whose line or baseline never exists on that coin/timeframe are accepted and stay silent for ever | `01ed39a0c` | beta | M1769 | 0 |
| `agents_20261230-coin-alerts-audit/A5-2-F5` | 15m and longer alerts are judged on the previous 5 minutes' open interest when the last reading is over 120 s late, and never again | `01ed39a0c` | beta | M1765 | 0 |
| `agents_20261230-coin-alerts-audit/A5-2-F6` | 'Once per minute' and 'also while the bar is open' do not hold for alerts with a futures figure | `01ed39a0c` | beta | M1777 | 0 |
| `agents_20261230-coin-alerts-audit/A5-2-F7` | 'Moving Up (%)' is offered on sizes that are often zero and never fires from zero | `01ed39a0c` | beta | M1769 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F1` | After an alert is edited or turned on again, a hit on a candle that already fired is dropped silently | `01ed39a0c` | beta | M1763 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F2` | Alerts that fire together: only one browser notification; the others are never announced and "once" alerts are spent | `01ed39a0c` | beta | M1774 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F3` | Telegram shows coin prices wrong: "Close 0" for PEPE/SHIB/BONK, two decimals under $1 | `01ed39a0c` | beta | M1772 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F4` | Browser channel is recorded "sent" when the browser can show nothing; a "once" alert is then spent | `01ed39a0c` | beta | M1774 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F5` | A firing read under the OLD condition is applied to the edited (or paused then resumed) alert, under its new name and message, and spends it | `01ed39a0c` | beta | M1763 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F6` | Nothing tells the person when alerts cannot work: the list stays "Active" | `01ed39a0c` | beta | M1767 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F7` | A "once" alert is spent when the email or Telegram is only queued, then fails | `01ed39a0c` | beta | M1774 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F8` | Messages, emails and alert names round small coin prices wrong | `01ed39a0c` | beta | M1772 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F9` | Telegram drops each alert's own message when two or more fire together | `01ed39a0c` | beta | M1773 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F10` | A coin's toast and browser notification say "~10 min delayed" | `01ed39a0c` | beta | M1773 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F11` | The email and Telegram link opens the coin on whatever timeframe and layout were last used | `01ed39a0c` | beta | M1773 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F12` | The sound plays only in the tab holding the lock, which may be one never clicked (so muted by the browser) | `01ed39a0c` | beta | M1774 | 0 |
| `agents_20261230-coin-alerts-audit/A5-3-F14` | Several late firings of one alert with a fixed message: log says emailed for each, one email is queued, each counts toward the day's limit | `01ed39a0c` | beta | M1774 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F1` | A trend line with a point older than the alert timeframe's history never fires, and the window accepts it | `01ed39a0c` | beta | M1768 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F2` | In a grid of charts the toolbar Alert button makes the alert on chart 1, not on the selected chart | `01ed39a0c` | beta | M1778 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F3` | A line with a point drawn into the future is read at a different price than the chart draws it (the engine skips weekends) | `01ed39a0c` | beta | M1768 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F4` | Open chart of a fired coin alert does nothing (toast and browser notification); from the Alerts page it loses the layout | `01ed39a0c` | beta | M1773 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F5` | A price typed with a comma, or with a dot as thousands mark, is silently changed to another number | `01ed39a0c` | beta | M1776 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F6` | Prices of cheap coins are rounded in the alert's name, message, notices and the Alerts page, and the exact level can be seen nowhere | `01ed39a0c` | beta | M1772 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F7` | Toast and browser notification call a coin's price "~10 min delayed" | `01ed39a0c` | beta | M1773 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F8` | The Alerts page does not say which futures figure an alert reads, and writes a signal as "Crossing Up 0.5" | `01ed39a0c` | beta | M1775 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F10` | The {{time}} placeholder says "Bar time (WIB)" but sends the raw bar key, which is UTC for a coin | `01ed39a0c` | beta | M1772 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F11` | With a futures figure in the alert, "Once per minute" and "Once per bar" act only at the candle close, against their own hints | `01ed39a0c` | beta | M1777 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F12` | The window does not say how a price level is judged: the last price seen about every 15 s, never the high or low; a stock is about 10 minutes late | `c3bcbef49` | beta | M1781 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F13` | A price of 0 or a negative price is accepted and can never fire | `01ed39a0c` | beta | M1777 | 0 |
| `agents_20261230-coin-alerts-audit/A5-4-F14` | The same alert can be made twice with no word, giving two notices for one event | `01ed39a0c` | beta | M1777 | 0 |
| `agents_20261230-coin-alerts-audit/A5-5-F1` | One alert on a coin with no published files silences the other coins' alerts | `01ed39a0c` | beta | M1764 | 0 |
| `agents_20261230-coin-alerts-audit/A5-5-F2` | The engine runs out of memory at about 250-300 distinct coin+timeframe pairs | `01ed39a0c` | beta | M1764 | 0 |
| `agents_20261230-coin-alerts-audit/A5-5-F3` | A price that touches the level with a wick, or between two 15 s readings, never rings | `c3bcbef49` | beta | M1781 | 0 |
| `agents_20261230-coin-alerts-audit/A5-5-F4` | The engine never checks how old the price is: stale candles ring as if now | `01ed39a0c` | beta | M1762 | 0 |
| `agents_20261230-coin-alerts-audit/A5-5-F5` | When alerts cannot work, the watcher is silent and the person is never told | `01ed39a0c` | beta | M1767 | 0 |
| `agents_20261230-coin-alerts-audit/A5-5-F6` | One coin's feed going quiet, or the price worker dying, is told to nobody | `01ed39a0c` | beta | M1767 | 0 |
| `agents_20261230-coin-alerts-audit/A5-5-F7` | An alert that can never ring is accepted and stays Active for ever | `01ed39a0c` | beta | M1769 | 0 |
| `agents_20261230-coin-alerts-audit/A5-5-F8` | Defaults reach only an open EDGE tab; the dialog does not say that a closed or sleeping computer gets nothing | `01ed39a0c` | beta | M1777 | 0 |
| `agents_20261230-coin-alerts-audit/A5-5-F10` | Nothing notices when the pinned engine and the moving page part | `01ed39a0c` | beta | M1779 | 0 |
| `errors/M1780` | Every alert on a futures indicator made in the window was refused by the server | `01ed39a0c` | beta | M1780 | 0 |

### Mesin uji bersama (orc-test-runner) (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1873` | A job on the shared runner starts without its extra variables | `6450317c8` | beta | M1873 | 0 |
| `errors/M1870` | A job that prints thousands of lines at once leaves the shared test runner busy for every session | `c9f2d1f74` | beta | M1870 | 0 |

### Strategy Monitor: the engine, the paper trades and the page (a lab tab) (97)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261231-strategy/A1-1` | AI strategies: the Paper entry is known and told about 5 minutes after the entry candle opened (signal close + 10 min, not + 5 min), after a first message without a price | `24e9f0e0f` | beta | M1928 | 0 |
| `agents_20261231-strategy/A1-2` | A signal skipped as 'late' or 'stop too far at the signal close' is stored but not told in Telegram (documented, but the order's spec says every reason is told) | `ec880cb15` | beta | M1898 | 0 |
| `agents_20261231-strategy/A1-3` | Setups judge a condition on another coin (or a longer timeframe) with its previous candle if the new one is not computed yet; the AI Trader's live check waits, this one does not | `e5b193fdf` | beta | M1909 | 0 |
| `agents_20261231-strategy/A2-1` | AI strategies: the Paper entry (price, stop, target) is recorded and told about 5 minutes after the entry price existed | `24e9f0e0f` | beta | M1928 | 0 |
| `agents_20261231-strategy/A2-2` | AI strategies: a signal that Paper takes is not told at all until 6 minutes after the close, and then says 'Paper enters at the next candle' after that candle opened | `24e9f0e0f` | beta | M1928 | 0 |
| `agents_20261231-strategy/A3-1` | AI strategies: the Paper entry is written and told about 5 minutes after its price was known, and each bought signal gives two messages | `24e9f0e0f` | beta | M1928 | 0 |
| `agents_20261231-strategy/A4-2` | AI strategies: the entry is told 5 minutes after it happened (10 minutes after the close), after a first message at +6 minutes | `24e9f0e0f` | beta | M1928 | 0 |
| `agents_20261231-strategy/A5-1` | A strategy of an AI trader is told late: first message 6 minutes after the candle closed, the message with the entry about 10 minutes after it (5 minutes after Paper's entry price was set) | `24e9f0e0f` | beta | M1928 | 0 |
| `agents_20261231-strategy/A5-2` | After a strategy is taken off Setups (or replaced by a new version), its trades show PEPE's entry, exit, stop and target as 0.00 (GRAM 0.02) and the strategy as the internal id (ai_354, ai_288; an open trade reads ai_366) | `24e9f0e0f` | beta | M1892 | 0 |
| `agents_20261231-strategy/A5-3` | The first message of an AI signal is wrong to act on: it says 'Paper enters at the next candle' when that candle already runs, gives a stop that changes 4 minutes later, no target, size or time limit, and calls a short only 'Sell signal' | `24e9f0e0f` | beta | M1893 | 0 |
| `agents_20261231-strategy/A5-4` | Setups tab: the conditions of the chosen row are written over each other in short or narrow laptop windows (unreadable at 1011x800) | `24e9f0e0f` | beta | M1895 | 0 |
| `agents_20261231-strategy/A5-5` | Merah and an AI strategy on one HYPE candle, both entries read in one exchange: the one message gives Merah's entry price for both | `24e9f0e0f` | beta | M1893 | 0 |
| `agents_20261231-strategy/A5-6` | Messages say no time of the entry, and the closing message no time of the exit | `24e9f0e0f` | beta | M1893 | 0 |
| `agents_20261231-strategy/A5-7` | Orders list: a stop or target passed by a gap reads 'Filled' at the stop's or target's price while the trade's exit is another | `24e9f0e0f` | beta | M1894 | 0 |
| `agents_20261231-strategy/A5-8` | Trades tab at 1011-1095 px: the fifth figure box runs under the chart ('started at $1,00'); made by the not yet deployed f02f1b869 | `24e9f0e0f` | beta | M1895 | 0 |
| `agents_20261231-strategy/A5-9` | Chart of a short in a low window (1011x720): the Take profit chip stands between Stop loss and Entry | `24e9f0e0f` | beta | M1895 | 0 |
| `agents_20261231-strategy/A2-3` | When the contract feed stops, AI rows keep the old reading as current, nothing is marked or told, and a signal of that time is dropped as 'late' without a message | `ec880cb15` | beta | M1897 | 0 |
| `agents_20261231-strategy/A2-4` | Open interest later than 120 s: the 1h/4h close is judged on a partial figure that differs from the final one; the feed's own fill (130 s) always comes after that | `ec880cb15` | beta | M1896 | 0 |
| `agents_20261231-strategy/A3-2` | An AI strategy's own settings (Signals only, row off, risk, leverage) are erased by one row switch while the AI engine has not answered since edge-bff started | `967646197` | beta | M1900 | 0 |
| `agents_20261231-strategy/A4-1` | strategy-worker dead + an edge-bff restart: Telegram says 'Strategy engine runs again' (or never says it stopped) and Merah is gone without a word | `967646197` | beta | M1899 | 0 |
| `agents_20261231-strategy/A4-3` | One switch or Save while an engine has not answered since edge-bff started erases the other engine's settings: switched-off and signals-only rows buy again, at default risk | `967646197` | beta | M1900 | 0 |
| `agents_20261231-strategy/A4-4` | An entry decided after the engine was away is told hours late with no time in it, and may be closed in the same moment | `967646197` | beta | M1901 | 0 |
| `agents_20261231-strategy/A4-5` | A signal, entry or close message is dropped for good when Telegram fails for about 2.6 minutes | `967646197` | beta | M1902 | 0 |
| `agents_20261231-strategy/A4-6` | A strategy taken off (or moved to a new version by REMOVE+ADD) with a trade open: the page calls the trade 'ai_354', Telegram 'Tembus 20 hari'; the new version can hold a second trade of the same coin beside it | `967646197` | beta | M1903 | 0 |
| `agents_20261231-strategy/A4-7` | With 60 rows an answer of the asset-indicator-worker can take longer than edge-bff waits (10 s) | `967646197` | beta | M1904 | 0 |
| `agents_20261231-strategy/A3-3` | The past figures of 'Pantulan funding' (ai_163) count overlapping trades that Paper would never open | `4c5c911cf` | beta | M1906 | 0 |
| `agents_20261231-strategy/A3-4` | An AI trade whose entry candle is no longer among the 5-minute candles is never followed again | `4c5c911cf` | beta | M1907 | 0 |
| `agents_20261231-strategy/A3-5` | STRATEGY_FORMULAS.md says the past is counted entering 5 minutes after the close; for 95% of the counted trades it enters at the close | `4c5c911cf` | beta | M1906 | 0 |
| `errors/M1898` | Two reasons for a signal without a trade were kept and not told | `ec880cb15` | beta | M1898 | 0 |
| `errors/M1905` | EDGE's login was refused two relations it may read | `2eb0ba5a3` | beta | M1905 | 0 |
| `errors/M1908` | A pause or a switch between a signal and its entry did not stop the purchase | `4c5c911cf` | beta | M1908 | 0 |
| `errors/M1927` | On a phone the rows of Trading settings lay over each other, and prices of a coin under a cent over their neighbours | `f02f1b869` | beta | M1927 | 0 |
| `errors/M1534` | Three tests of main red after the Strategy Monitor came | `db4d444b6` | beta | M1534 | 0 |
| `errors/M1539` | A strategy message with nobody to receive it was dropped in silence | `20ecbd693` | beta | M1539 | 0 |
| `errors/M1570` | The chart moved as the pointer went over its candles, on the Strategy Monitor and on Pattern Scan | `8a3f55be`, `969fe163`, `f06a8a41` | beta | M1570 | 0 |
| `errors/M1569` | "Stochastic" can be read as Stochastic RSI | `8a3f55be` | beta | M1569 | 0 |
| `errors/M1574` | A message said that paper buys, and nothing told that it did not | `95573e28` | beta | M1574 | 0 |
| `errors/M1575` | "Buy signal" for the signals of every setup | `95573e28` | beta | M1575 | 0 |
| `errors/M1586` | Two "Trade" switches turned one after the other: the second stood on again for a moment | `a3e2abea6` | beta | M1586 | 0 |
| `errors/M1587` | The AI Trader's page kept three view choices in the browser that the storage registry did not know | `24e9a1e2f` | beta | M1587 | 0 |
| `handed_20261231-strategy/M1910` | Paper held a long and a short of one AI trader on one coin, which its rule forbids | `eda24bbbe` | beta | M1910 | 0 |
| `handed_20261231-strategy/M1911` | A signal the candles took back before its entry was bought all the same | `eda24bbbe` | beta | M1911 | 0 |
| `handed_20261231-strategy/M1912` | The reason a signal was declined waited for another strategy's price | `eda24bbbe` | beta | M1912 | 0 |
| `handed_20261231-strategy/M1913` | A coin nobody trades was gone in at hours after its signal | `eda24bbbe` | beta | M1913 | 0 |
| `handed_20261231-strategy/M1914` | One trade, signal or rule with broken figures stopped every strategy of both engines | `eda24bbbe`, `be44dfa36` | beta | M1914 | 0 |
| `handed_20261231-strategy/M1915` | Five small ones where an engine or the database comes back | `eda24bbbe` | beta | M1915 | 0 |
| `handed_20261231-strategy/M1916` | Two strategies of one name on one candle got one message | `eda24bbbe` | beta | M1916 | 0 |
| `handed_20261231-strategy/M1917` | A coin two engines read was shown as the one that had stopped | `eda24bbbe` | beta | M1917 | 0 |
| `handed_20261231-strategy/M1918` | A touched stop was told when its candle closed, and a coin's price stood still in between | `eda24bbbe` | beta | M1918 | 0 |
| `handed_20261231-strategy/M1919` | Two measures of R side by side in "Against the backtest" | `eda24bbbe`, `eaf41ea81`, `be44dfa36` | beta | M1919 | 0 |
| `handed_20261231-strategy/M1920` | Paper's risk was 2% for every AI strategy, whatever its AI had chosen | `eda24bbbe`, `3badf8b66` | beta | M1920 | 0 |
| `handed_20261231-strategy/M1921` | Nobody was told that EDGE itself had been away | `eda24bbbe` | beta | M1921 | 0 |
| `handed_20261231-strategy/M1922` | A press on a switch was lost when a new state came while it was held | `3badf8b66` | beta | M1922 | 0 |
| `handed_20261231-strategy/M1923` | Sixty-four rows took up to 150 ms to sort, filter or search | `3badf8b66` | beta | M1923 | 0 |
| `handed_20261231-strategy/M1924` | Twenty coins do not fit the memory of the asset-indicator-worker | `405b84aa0` | beta | M1924 | 0 |
| `handed_20261231-strategy/M1925` | Two strategies added at the same moment could pass the most rows | `eaf41ea81` | beta | M1925 | 0 |
| `handed_20261231-strategy/M1926` | The page said another moment, another side or another figure than what happens | `3badf8b66`, `eaf41ea81` | beta | M1926 | 0 |
| `review_20261231-strategy/M1940` | A drag on the chart was cut when a new state came | `76af13c48` | beta | M1940 | 0 |
| `review_20261231-strategy/M1930` | No chart of HYPE could be drawn while Merah's engine was silent | `76af13c48` | beta | M1930 | 0 |
| `review_20261231-strategy/M1931` | An engine that answered without a candle was never told as stopped | `76af13c48` | beta | M1931 | 0 |
| `review_20261231-strategy/M1932` | Merah's signals were marked as taken back while its engine started | `76af13c48` | beta | M1932 | 0 |
| `review_20261231-strategy/M1933` | A feed that stood still was told as "nobody traded the coin" | `76af13c48` | beta | M1933 | 0 |
| `review_20261231-strategy/M1934` | That futures figures stopped could be lost with a failed write | `76af13c48` | beta | M1934 | 0 |
| `review_20261231-strategy/M1935` | The futures warning did not ask which figures a rule reads | `76af13c48` | beta | M1935 | 0 |
| `review_20261231-strategy/M1936` | "Futures figures are back" was told when there were none left | `76af13c48` | beta | M1936 | 0 |
| `review_20261231-strategy/M1937` | A row its engine could not read stood with old figures for ever | `76af13c48` | beta | M1937 | 0 |
| `review_20261231-strategy/M1938` | An open trade nobody could follow was told once and never again | `76af13c48` | beta | M1938 | 0 |
| `review_20261231-strategy/M1939` | Trading settings showed too low a risk for a coin | `76af13c48` | beta | M1939 | 0 |
| `code-review-2027-01-01-rp/2` | A met setup shows the wrong alternative's figure | `bac731214` | beta | M2023 | 1 |
| `code-review-2027-01-01-rp/3` | A signal stores its mark from the wrong alternative | `bac731214` | beta | M2023 | 1 |
| `code-review-2027-01-01-rp/4` | A missing figure can let a late signal through | `bac731214` | beta | M2032 | 1 |
| `agents_20270101-rp/P1` | Medium (highest). "All active · Signal already given" when no signal was given (rp_6, rp_9, rp_10) | `3eabf9928` | beta | M2051 | 0 |
| `agents_20270101-rp/P2` | Medium. Marks of "in the last N" steps stand on a candle that did not meet the condition, and are stored for good (rp_2, rp_8, rp_10) | `3eabf9928` | beta | M2052 | 0 |
| `agents_20270101-rp/P3` | Medium. A trade's chart opened later draws the other side's liquidations under the stored mark (rp_5, rp_6, rp_8) | `3eabf9928` | beta | M2053 | 0 |
| `agents_20270101-rp/P4` | Medium. "Needs" of a crossing reads as met when it is not (rp_3, rp_5, rp_8) | `3eabf9928` | beta | M2054 | 0 |
| `agents_20270101-rp/P5` | Medium. "Needs over 0%" or "under 0%" for the SMA band once it was met candles ago (rp_2, rp_8, rp_10) | `3eabf9928` | beta | M2054 | 0 |
| `agents_20270101-rp/P6` | Medium. The Waiting column says "3 on one candle" for events that may be candles apart (rp_2, rp_8, rp_10) | `3eabf9928` | beta | M2054 | 0 |
| `agents_20270101-rp/P7` | Medium. rp_1 "time left" and "N candles ago" are wrong (`left` of an "in the last 13" condition) | `3eabf9928` | beta | M2054 | 0 |
| `agents_20270101-rp/P9` | Low. "Now top 5% · Needs top 5%" or "Now lowest 49% · Needs lowest 50%" while not met | `3eabf9928` | beta | M2054 | 0 |
| `agents_20270101-rp/P8` | Medium. rp_1 and rp_4 marked triggers are drawn as "Active at the signal" | `3eabf9928` | beta | M2055 | 0 |
| `agents_20270101-rp/T1` | A signal is bought although the strategy's position was still open at the signal's close. Proven | `3eabf9928` | beta | M2056 | 0 |
| `agents_20270101-rp/T2` | The daily loss limit is not checked again at the entry. Proven | `3eabf9928` | beta | M2056 | 0 |
| `agents_20270101-rp/T3` | A 5m candle missing inside the published files is not filled from the live candles, so a stop in it is missed and a later target is told. Proven on made-up bars | `3eabf9928` | beta | M2057 | 0 |
| `agents_20270101-rp/T4` | A repeated key in a strategy file is taken without a word (class KS-22, like M2027). Proven | `3eabf9928` | beta | M2058 | 0 |
| `agents_20270101-rp/T5` | An own-research file with `one_at_a_time: "coin"` is accepted. Proven | `3eabf9928` | beta | M2058 | 0 |
| `agents_20270101-rp/T6` | A typo in a condition field gets a refusal that points the wrong way. Proven | `3eabf9928` | beta | M2058 | 0 |
| `agents_20270101-rp/T7` | The documents say 1h or 4h candles, but RP J runs on 15m | `3eabf9928` | beta | M2058 | 0 |
| `agents_20270101-rp/S1` | High (wrong signal; needs BTC data late or stopped), proven: rp_3 is judged on an old BTC 4h candle | `3eabf9928` | beta | M2060 | 0 |
| `agents_20270101-rp/S2` | High by the definition (a signal the full data does not give), rare, proven: a signal one candle late when the liquidation figure of the first candle is missing | `3eabf9928` | beta | M2061 | 0 |
| `agents_20270101-rp/S3` | Medium, proven: a missing liquidation loses the signal for now, nothing says so, and the row shows the hour before as current | `3eabf9928` | beta | M2062 | 0 |
| `agents_20270101-rp/S4` | Low, proven: the spec's 150 s wait for liquidations does not exist | `3eabf9928` | beta | M2062 | 0 |
| `errors/M2059` | The last condition of a long list was cut where the list scrolls | `3eabf9928` | beta | M2059 | 0 |
| `errors/M2080` | A past asked for while the worker had just started was counted on 300 days and passed for all of it | `c968d2672` | beta | M2080 | 0 |
| `errors/M2081` | On a phone two words of a strategy's card ran together | `6462175cc` | beta | M2081 | 0 |
| `errors/M2091` | A trade put back where its rule has it was still called "adjusted" | `822fe8f6c` | beta | M2091 | 0 |
| `errors/M2096` | On a phone the views of Stats stood on two lines at 360 px and 6 px lower than they should | `f8dc85022` | beta | M2096 | 0 |
| `errors/M2097` | A test of the moved stop failed on GitHub by what a test of another file had left in the database | `ddefcbd86` | branch | M2097 | 0 |

### Akun dan keamanan: re-check ronde 1 (R1) (40)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `recheck-r1/R1-1` | Terminal gateway passed terminal-api's own 401/429 straight to the page | `e6dfab52`, `f7a9f49a` | live | M483, M504 | 0 |
| `recheck-r1/R1-3` | EDGE_OWNER could be set to an owner key Orc reserves for the test key | `419ee368` | live | M498 | 0 |
| `recheck-r1/R1-4` | The EDGE gateway's terminal-api account (subscriber 2) expired 2027-10-25 untracked | `e6dfab52` | live | M498 | 0 |
| `recheck-r1/R1-5` | PageFiles' shared caches: a page file counted and audited only for the first owner who reads it | `5d2b8ba4`, `f1242690` | live | - | 0 |
| `recheck-r1/R1-6` | CONTRACT 7's X-Saniti-Capabilities header neither built nor recorded as deferred | `905bad65` | bukan kode | M503 | 0 |
| `recheck-r1/R1-7` | F3: an MFA-passed re-enrolment dropped confirmed_at, so a password-only session could enrol its own authenticator | `419ee368`, `05eaf038` | live | M496 | 0 |
| `recheck-r1/R1-8` | F2: password/reset answered 429 after 20 wrong codes only for an address with an account (enumeration) | `419ee368`, `f7a9f49a`, `c69ca06a`, `33a95315` | live | M507, M517 | 0 |
| `recheck-r1/R1-10` | F1: throttle keys '<prefix>:<value>' shared a scope with caller-typed keys | `419ee368`, `5d563cfa` | live | M494 | 0 |
| `recheck-r1/R1-11` | F4: registering again in the same browser within the hour replaced the registration cookie | `419ee368`, `5d563cfa` | live | M497 | 0 |
| `recheck-r1/R1-12` | F5: USERNAME_TAKEN used none of the code's 5 tries | `419ee368` | live | M494 | 0 |
| `recheck-r1/R1-14` | F7: the sign-in body capped login at 200 characters while registration accepted 254 | `419ee368` | live | M497 | 0 |
| `recheck-r1/R1-15` | F9: the route-walk test accepted a hook route whether or not its handler verifies the signature | `905bad65` | live | M502 | 0 |
| `recheck-r1/R1-17` | The Screener's cached paint showed the last result after the plan lost the Screener | `081c378f`, `5d563cfa` | live | M490, M508 | 0 |
| `recheck-r1/R1-18` | /api/v1/preferences served and stored the tabs' saved items without the tab capability | `081c378f`, `5d563cfa` | live | M489 | 0 |
| `recheck-r1/R1-19` | A drawings refusal (403) was read as 'account unreachable' and the drawing kept in the browser | `5d563cfa`, `135f8051` | live | M532 | 0 |
| `recheck-r1/R1-20` | Browser-class keys named after the added series' tickers survived sign-out and a change of user | `5d563cfa` | live | M490 | 0 |
| `recheck-r1/R1-21` | The two-user acceptance test left out several owned kinds and every cross-owner write by id | `905bad65`, `c3c972e5`, `30fb925c` | live | M534 | 0 |
| `recheck-r1/R1-22` | Values Phase 2 accepts broke the 3c x-terminal-capabilities header | `e6dfab52` | live | M486 | 0 |
| `recheck-r1/R1-23` | Principal.refusal never answered PLAN_EXPIRED for a list or limit restriction | `b16d5728`, `f7a9f49a`, `39e301f2`, `c5674188`, `6b3edc6c`, `8eb45e24` | live | M485 | 0 |
| `recheck-r1/R1-24` | read_grants handed the same RESTRICTIVE list object to every principal with a malformed list | `b16d5728` | live | M486 | 0 |
| `recheck-r1/R1-25` | seed_subscription treated a plan holding '*' = false as the plan that holds every capability | `b16d5728` | live | M486 | 0 |
| `recheck-r1/R1-26` | Two edge-bff 429 answers lacked Retry-After | `e6dfab52` | live | M483 | 0 |
| `recheck-r1/R1-27` | M481 'C3 gaps': the 3a route walks were scoped by module and path | `905bad65` | live | M481, M502 | 0 |
| `recheck-r1/R1-28` | M481 'C3 gaps': the SSE monitor.view re-check had no test | `905bad65` | live | M481, M502 | 0 |
| `recheck-r1/R1-29` | The session's access.limits reported the plan's raw value, not min(plan, HARD) | `b16d5728` | live | M485 | 0 |
| `recheck-r1/R1-30` | D5 second path: preferences served and stored tab content without the tab's capability | `081c378f` | live | M489 | 0 |
| `recheck-r1/R1-31` | 3c design gaps: Terminal limits bind only Terminal paths; PageFiles' owner-free caches conflict | `e6dfab52` | live | M488 | 0 |
| `recheck-r1/R1-32` | No route read screener.preset, so the catalog listed presets the plan does not hold | `5d563cfa`, `33c84c1f` | live | M522 | 0 |
| `recheck-r1/R1-34` | Workers' CAPABILITY_REQUIRED message carried the internal capability key | `5d563cfa` | live | M484 | 0 |
| `recheck-r1/R1-35` | O3b-2 variant: values shown in every result row and /universe stayed gated by id | `05eaf038` | live | M488 | 0 |
| `recheck-r1/R1-36` | Terminal data limits bind only /api/terminal/v1: the workers read everything | `5d563cfa` | live | M488 | 0 |
| `recheck-r1/R1-38` | The Screener boot cache painted an earlier plan's result and catalog after a narrowing | `081c378f` | live | M490 | 0 |
| `recheck-r1/R1-39` | CI never ran the shared session module's tests or the account-page browser tests | `51451d52`, `33c84c1f` | bukan kode | M508, M509, M510, M523 | 0 |
| `recheck-r1/R1-40` | market-ai-orc's conversation-ownership tests were skipped in CI | `51451d52` | bukan kode | M502 | 0 |
| `recheck-r1/R1-41` | Column-level privileges passed every grant guard | `905bad65` | live | M501 | 0 |
| `recheck-r1/R1-42` | admin_audit rewritten by user deletion (FKs ON DELETE SET NULL) | `905bad65` | live | M501 | 0 |
| `recheck-r1/R1-43` | Plan catalog changes left no trace | `905bad65` | live | M501 | 0 |
| `recheck-r1/R1-44` | static/edge-session.js compared with its build by no CI job | `905bad65` | bukan kode | M502 | 0 |
| `recheck-r1/R1-45` | Records contradicted themselves or the decisions (OPEN/not deployed under 'deployed' headings) | `2debe007`, `613c3925`, `c9aef344` | live | M480, M503 | 0 |
| `recheck-r1/R1-46` | Three database backstops no test locked | `905bad65` | live | M502 | 0 |

### Akun dan keamanan: re-check ronde 2 (R2) (38)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `recheck-r2/R2-1` | A switch-on session not past MFA, idle or of a disabled user #1 becomes a full '*' session on the switch-off site | `ccdfb177` | live | M491 | 0 |
| `recheck-r2/R2-2` | Every switch-off start copies EDGE_PASSWORD_VERIFIER over user #1's password | `5d563cfa` | live | M491 | 0 |
| `recheck-r2/R2-3` | Start-up readiness read once: a start during a database outage serves without loops | `ccdfb177`, `f7a9f49a` | live | M492, M505 | 0 |
| `recheck-r2/R2-4` | 3c's entitlement header has no acknowledgement | `e6dfab52`, `f7a9f49a` | live | M486, M504 | 0 |
| `recheck-r2/R2-5` | One unknown dataset id fails every Terminal call of the account with 400 | `e6dfab52` | live | M486 | 0 |
| `recheck-r2/R2-6` | Rollback points listed per service with no order or compatibility floor | `905bad65`, `e2f03de4` | bukan kode | M508 | 0 |
| `recheck-r2/R2-7` | Beta/live on one database: each edge-bff's background loops claim the other site's rows | `5d563cfa`, `e409e753`, `b35607fc`, `f1242690` | live | M505 | 0 |
| `recheck-r2/R2-8` | Beta/live: three per-service secrets key shared rows | `ccdfb177` | live | M491 | 0 |
| `recheck-r2/R2-9` | A password change or sign-in proved before a password reset is still applied after it | `419ee368` | live | M496 | 0 |
| `recheck-r2/R2-10` | A 'password changed' or 'account exists' email holds back the reset code | `419ee368` | live | M494 | 0 |
| `recheck-r2/R2-11` | An MFA code confirms the enrolment another session wrote after the check | `419ee368` | live | M496 | 0 |
| `recheck-r2/R2-12` | MFA tries sent together all pass the consecutive-failure check | `419ee368` | live | M496 | 0 |
| `recheck-r2/R2-13` | Two edge-bff services with different EDGE_MULTIUSER values fight over the shared rows | `5d563cfa` | live | M491 | 0 |
| `recheck-r2/R2-14` | The Monitor shows a refusal's code instead of its words; non-admin sign-in lands on the Monitor | `5d563cfa` | live | M484 | 0 |
| `recheck-r2/R2-15` | Every CAPABILITY_REQUIRED and LIMIT_REACHED carries one fixed sentence per code | `5d563cfa` | live | M484 | 0 |
| `recheck-r2/R2-16` | The shell's own session never follows a change of plan | `5d563cfa` | live | M490 | 0 |
| `recheck-r2/R2-17` | A session that ends under a tab's frame leaves the shell signed in | `5d563cfa` | live | M490 | 0 |
| `recheck-r2/R2-18` | Registration stores names with markup, bidi overrides, control characters and formula prefixes | `5d563cfa` | live | M497 | 0 |
| `recheck-r2/R2-19` | The shell's CSP keeps script-src 'unsafe-inline' and has no form-action | `5d563cfa` | live | M499 | 0 |
| `recheck-r2/R2-20` | No page offers the Phase 1 password change or sign-out everywhere | `081c378f`, `61d9333b` | live | M513 | 0 |
| `recheck-r2/R2-21` | No Strict-Transport-Security on any EDGE answer | `5d563cfa` | live | M499 | 0 |
| `recheck-r2/R2-22` | On the live custom domain sibling hosts are same-site: cookies lack the __Host- prefix | `5d563cfa` | live | M499 | 0 |
| `recheck-r2/R2-23` | Two edge-bff services share every claim loop | `5d563cfa` | live | M491 | 0 |
| `recheck-r2/R2-24` | The hourly purge deletes a never-verified registration but its email_outbox rows stay | `5d563cfa`, `05eaf038` | live | M493 | 0 |
| `recheck-r2/R2-25` | An unexpected exception's text (PostgreSQL DETAIL with email) reaches the logs | `419ee368`, `852d1497` | live | - | 0 |
| `recheck-r2/R2-26` | Per-service settings key shared rows; the email log-mode guard trusts EDGE_ENVIRONMENT=dev | `5d563cfa` | live | M491 | 0 |
| `recheck-r2/R2-29` | Password verifiers use scrypt N=2^14, r=8, p=1, below OWASP's minimum | `419ee368` | live | M495 | 0 |
| `recheck-r2/R2-30` | The Monitor shows plan refusals as internal codes | `5d563cfa` | live | M484 | 0 |
| `recheck-r2/R2-31` | The shell never re-reads its session when X-Edge-Entitlements changes | `5d563cfa` | live | M490 | 0 |
| `recheck-r2/R2-32` | Under Phase 3c the free plan's Terminal draws nothing, not even BBCA | `5d563cfa` | live | M487 | 0 |
| `recheck-r2/R2-33` | A failing hourly cleanup stops every queued AI run | `5d563cfa` | live | M492 | 0 |
| `recheck-r2/R2-34` | No index on the foreign keys to edge_bff.users | `5d563cfa` | live | M493 | 0 |
| `recheck-r2/R2-35` | The email outbox is never purged and its hot reads scan every email | `5d563cfa` | live | M493 | 0 |
| `recheck-r2/R2-36` | A database error at start leaves the AI worker, sender and purges unstarted while /ready says 200 | `ccdfb177`, `2b497f91` | live | - | 0 |
| `recheck-r2/R2-38` | Two edge-bff services act on shared rows with their own switch, configuration and code | `5d563cfa`, `f7a9f49a` | live | M505 | 0 |
| `recheck-r2/R2-39` | Plan saved-item caps answer 422 while the queue cap answers 429 | `5d563cfa` | live | M485 | 0 |
| `recheck-r2/R2-40` | Contract requirements whose code no test holds | `905bad65` | bukan kode | M502 | 0 |
| `recheck-r2/R2-41` | CONTRACT.md still states clauses the code no longer follows or never built | `905bad65`, `e2f03de4` | bukan kode | M503, M508 | 0 |

### Dua situs dan relay Terminal (cek 3c) (20)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check-3c/wf_02484734-f40/C3-1` | terminal-api refusals before caller identification lose their upstream code (logged as older than 3c) | `1f7ab55c` | live | M504 | 0 |
| `check-3c/wf_02484734-f40/C3-2` | A refused cut download (429/403/401) shows 'A data file could not be downloaded (429)' | `f7a9f49a` | live | M504 | 0 |
| `check-3c/wf_02484734-f40/C3-3` | Live user #1 is sent to terminal-api as a capped owner with the default quota, below the paid plan | `f7a9f49a` | live | M505 | 0 |
| `check-3c/wf_02484734-f40/C3-4` | A capped plan gets a history lock instead of 'no files' for a dataset the ticker lacks | `3eccbbd6` | live | M504 | 0 |
| `check-3c/wf_02484734-f40/C3-7` | A test account whose mark is removed keeps using live in pre-launch; the rule is checked at sign-in only | `f7a9f49a` | live | M506 | 0 |
| `check-3c/wf_02484734-f40/C3-8` | An indicator the plan no longer holds stays drawn when it is restored from storage | `f7a9f49a` | live | M506 | 0 |
| `check-3c/wf_02484734-f40/C3-9` | Refusal words assume an account: a visitor at its quota is told to upgrade, and other refusals say 'still signed in' | `f7a9f49a`, `61d9333b` | live | - | 0 |
| `check-3c/wf_02484734-f40/C3-10` | CONTRACT 4 still marks the pre-launch sign-in rule 'to build' and omits SIGN_IN_CLOSED | `e2f03de4` | bukan kode | M508 | 0 |
| `check-3c/wf_02484734-f40/C3-11` | The two sites' backtest loops share the one-job worker: one site's hand-over replaces the other's job (WORKER_LOST), and a BUSY wait spends the job's deadline | `e409e753` | live | M513 | 0 |
| `check-3c/wf_02484734-f40/C3-12` | User #1 on live gets terminal-api's default quota, shared with its beta usage (duplicate of C3-3) | `f7a9f49a` | live | M505 | 0 |
| `check-3c/wf_02484734-f40/C3-13` | The live mask misses Screener presets: holds_every reads '*' without p.live, so a lab preset is listed on live | `f7a9f49a` | live | M522 | 0 |
| `check-3c/wf_02484734-f40/C3-14` | A failed catalog-names read at start-up leaves Auth.flags empty, so live user #1 sees no tab | `f7a9f49a` | live | M505 | 0 |
| `check-3c/wf_02484734-f40/C3-18` | F3: the operator unlock does not lift a password lock on an account without an MFA enrolment | `f7a9f49a` | live | M507 | 0 |
| `check-3c/wf_02484734-f40/C3-19` | F4: a sign-in at a registration's 3-mails-a-day cap moves the registration to a cookie no browser holds | `f7a9f49a` | live | M507 | 0 |
| `check-3c/wf_02484734-f40/C3-20` | F5: a wrong current password in the password change is not counted toward the 100-failure cap | `f7a9f49a` | live | M507 | 0 |
| `check-3c/wf_02484734-f40/C3-21` | F6: the password change's limit answers with the sign-in's sentence | `f7a9f49a` | live | M507 | 0 |
| `check-3c/wf_02484734-f40/C3-23` | The only test of R1-17 ('a refused plan drops the cached result') runs in no CI workflow | `e2f03de4` | bukan kode | M508 | 0 |
| `check-3c/wf_02484734-f40/C3-24` | The rollback block of 20261119_050 does not run as written | `e2f03de4`, `7ca79186`, `1c3bbe4a` | bukan kode | M508 | 0 |
| `check-3c/wf_02484734-f40/C3-26` | The live admin's Terminal is held to default quotas on the beta admin's owner row (duplicate of C3-3) | `f7a9f49a` | live | M505 | 0 |
| `check-3c/wf_02484734-f40/C3-27` | No Phase 3c deploy-steps record (order, sha256 values, changelog entries, params) | `0ec5e5ab` | bukan kode | M508 | 0 |

### Situs live: cek sebelum dan sesudah dibuka (21)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `live-site/wf_b98c2b6c-166/accounts:A1` | User #1 signs in on live only under the reserved-name substitute login, has no email and no reset way back | `0909a70c`, `2b497f91` | live | M513 | 0 |
| `live-site/wf_b98c2b6c-166/site:S2` | Sign out everywhere and the password change on live do not end user #1's beta '*' sessions | `61d9333b` | live | - | 0 |
| `live-site/wf_b98c2b6c-166/site:S3` | The admin's live login is not the beta's login, and user #1 has no email (duplicate of accounts:A1) | `0909a70c`, `2b497f91` | live | M513 | 0 |
| `live-site/wf_b98c2b6c-166/switchon:S2` | No rollback was written for the first live deployment; removing edge-bff-live strands its backtest jobs | `d810d88b` | bukan kode | - | 0 |
| `live-site/wf_b98c2b6c-166/switchon:S3` | edge-bff-live references are chains, and the M308 tool finds only direct consumers | `d810d88b` | live | M308, M515 | 0 |
| `live-site/wf_b98c2b6c-166/switchon:S5` | User #1's live login and missing email are not in Option A (duplicate of accounts:A1) | `0909a70c`, `2b497f91` | live | - | 0 |
| `live-site/wf_0799ce99-16e/accounts:ACC-1` | Replacing a phone: after the fresh code the /mfa page goes to the workspace and never shows the new set-up | `dcb87955` | live | M515 | 0 |
| `live-site/wf_0799ce99-16e/accounts:ACC-2` | With the recovery codes locked, the MFA page hides the authenticator path, which still works | `dcb87955`, `0293f97c`, `937853a2` | live | M519 | 0 |
| `live-site/wf_0799ce99-16e/accounts:ACC-3` | Phone and recovery codes both lost: the live admin has no way back | `dcb87955` | bukan kode | M515 | 0 |
| `live-site/wf_0799ce99-16e/accounts:ACC-5` | Pre-launch: a non-test account's right password counts as a failure, and the 11th try shows the rate limit | `d810d88b` | live | - | 0 |
| `live-site/wf_0799ce99-16e/accounts:ACC-6` | The live web process holds the admin's plaintext first password and address | `6db6cf2e` | live | - | 0 |
| `live-site/wf_0799ce99-16e/visitor:F1` | A visitor's Terminal shows locked datasets as empty data (Rp 0, no broker data, 0 events, no 1H, no 730-day note) | `741c0b6f`, `a5eb7a27` | live | M515, M518 | 0 |
| `live-site/wf_0799ce99-16e/visitor:F4` | The Privacy and Terms links on every public page lead nowhere | `6db6cf2e` | live | - | 0 |
| `live-site/wf_0799ce99-16e/visitor:F5` | The Terminal shows developer notes to every visitor | `6db6cf2e` | live | M515 | 0 |
| `live-site/wf_0799ce99-16e/shared:SH1` | The site that holds the shared backtest-worker slot takes it again before the other can; one site's queue holds back the other's jobs | `b35607fc`, `f1242690` | live | - | 0 |
| `live-site/wf_0799ce99-16e/shared:SH2` | Two live variables read backtest-worker through edge-bff, and the consumer script misses the second step | `d810d88b` | live | - | 0 |
| `live-site/wf_0799ce99-16e/ops:F3` | Railway labels every edge-bff log line 'error' | `d810d88b` | live | - | 0 |
| `live-site/wf_0799ce99-16e/ops:F5` | EXEC option A's rollback as written: no service named, not durable, a domain removal, the job not prepared | `d810d88b` | bukan kode | - | 0 |
| `live-site/wf_0799ce99-16e/ops:F7` | Two live references are still chains (duplicate of shared:SH2) | `d810d88b` | live | - | 0 |
| `live-site/wf_0799ce99-16e/ops:F9` | Some records lag the running site (M512, M500, M513 A1, PROJECT_CONTEXT) | `d810d88b` | bukan kode | M500, M512, M513 | 0 |
| `live-site/wf_0799ce99-16e/ops:F10` | The admin's first password is in the live site's process environment (duplicate of ACC-6) | `6db6cf2e` | live | - | 0 |

### Item lab dan saringan rilis (3f) (19)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `3f/SERVE-2` | Lab build files readable from the browser cache after sign-out | `55ce548c`, `c5674188` | live | M523 | 0 |
| `3f/SERVE-3` | A lab tab's id/name/route/wrapper reach visitors via public shell and auth/config | `f9853cd5`, `f1242690`, `e28ecdfc` | live | - | 0 |
| `3f/SERVE-7` | 'The second factor passed' never applies on the deployed beta (records) | `33c84c1f` | bukan kode | M523 | 0 |
| `3f/L2` | Screener worker refusals list and describe every registry item before the plan gate | `37297b74`, `f1242690` | live | M523 | 0 |
| `3f/L5` | Until 3f reaches live, a lab item on main reaches live principals via shared workers | `ec1bd29c`, `4b35b5ed`, `27e33943`, `af1dc9f4` | live | - | 0 |
| `3f/L8` | Code-defined items are outside the release filter | `48c8d522`, `f1242690` | live | - | 0 |
| `3f/L10` | A lab tab's assets cached public; lab tab names reach visitors | `33c84c1f`, `f9853cd5`, `e28ecdfc` | live | - | 0 |
| `3f/CAT-1` | A catalog entry's release kind is the first kind listing its id; nothing refuses a repeat | `33c84c1f` | live | - | 0 |
| `3f/CAT-3` | Worker INVALID_CONDITION 'allowed' lists every id of a kind | `37297b74`, `f1242690` | live | - | 0 |
| `3f/CAT-5` | Lab item names stay in Screener catalog text outside the lists | `55ce548c`, `f1242690` | live | M523 | 0 |
| `3f/B4` | Screener page unfiltered; four REGISTRIES entries dead; lists branch fails open | `33c84c1f`, `9723caf7`, `c9aef344` | bukan kode | M523 | 0 |
| `3f/B7` | Backtest legacy Flow cards (fnet, broker, top5) are release items the filter cannot cover | `48c8d522`, `f1242690` | live | - | 0 |
| `3f/TR-13` | Lab-tab gating covers only the six <tab>-app pages; a shell-page lab tab ships in the public shell | `f9853cd5`, `f1242690`, `e28ecdfc` | live | - | 0 |
| `3f/W2` | restrict's raw walk overflows the stack on deep nesting | `9723caf7`, `f1242690` | live | M524 | 0 |
| `3f/W3` | Records: engine-version attribution and the after-normalize wording stale | `9723caf7`, `f1242690` | bukan kode | - | 0 |
| `3f/BUN2-7` | B4 recorded FIXED while two of three parts unchanged | `9723caf7`, `c9aef344` | bukan kode | M523 | 0 |
| `3f/CS-5` | A lab transform metric hidden but its presets stay and the worker never gates it | `9723caf7` | live | - | 0 |
| `3f/TRC2-8` | Guards' messages and AGENTS tell agents to add items/tabs as lab | `9723caf7`, `f1242690` | bukan kode | - | 0 |
| `3f/CRIT-3` | Items written in code are more than LIVE_PROMOTION names | `48c8d522`, `f1242690` | live | - | 0 |

### Mode contoh untuk pengunjung dan paket gratis (11)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `example-mode/wf_33a88511-3e1/guest-exposure-2` | Watchlist '30 October' LQ45 list inferred from membership first recorded 9-10 November | `fe0097e7`, `a30815c1`, `1c972f22` | live | M527 | 0 |
| `example-mode/wf_33a88511-3e1/capture-publisher-1` | Watchlist example takes LQ45 members recorded 10 Nov as the members of 30 Oct | `fe0097e7`, `a30815c1` | live | - | 0 |
| `example-mode/wf_33a88511-3e1/pages-shell-screener-stored-layout` | Screener example reads the visitor's stored panes/column order/pop sizes/extra columns at import | `fe0097e7`, `59b54a06`, `c9aef344` | live | M527 | 0 |
| `example-mode/wf_33a88511-3e1/pages-shell-overview-banner-stale` | Shell caches each example index for the page's life; Overview banner keeps an old date | `fe0097e7` | live | M527 | 0 |
| `example-mode/wf_33a88511-3e1/tests-ci-1` | Browser tests do not check that the view-only layer stops the page's own handlers | `fe0097e7` | live | M527 | 0 |
| `example-mode/wf_33a88511-3e1/tests-ci-3` | New Backtest example browser test (slow variant) failed once in CI, green only through the M510 rerun | `fe0097e7`, `59b54a06` | live | M510 | 0 |
| `example-mode/wf_33a88511-3e1/tests-ci-6` | The admin case claimed for the example routes is not tested | `fe0097e7` | live | M527 | 0 |
| `example-mode/wf_33a88511-3e1/records-promotion-1` | Watchlist example's 'LQ45 members on 30 October' are those first recorded 10 Nov; rule never checked | `fe0097e7`, `a30815c1` | live | - | 0 |
| `example-mode/wf_33a88511-3e1/records-promotion-2` | Example-mode smoke skips the Overview and the Watchlist; no automated smoke probes the example routes | `fe0097e7`, `59b54a06`, `a30815c1`, `4b35b5ed` | live | - | 0 |
| `example-mode/wf_ce647f0d-9a8/guest-exposure-2` | Radar example stores its whole board (near misses, every level and gate, 35 Feature 07 measures) | `59b54a06`, `c9aef344` | live | M527 | 0 |
| `example-mode/wf_ce647f0d-9a8/view-layer-shell-storage-order-test-misses-reexport` | test_example_storage does not see an export...from placed before the storage import | `59b54a06`, `c9aef344` | live | M527 | 0 |

### Halaman admin dan support (Fase 4) (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `phase4/wf_9a01b336-48e/page-tests-records-2` | A sign-in that passes the authenticator step loses the page it was shown at | `180d8952`, `6b3edc6c` | live | M541, M546 | 0 |
| `phase4/wf_9a01b336-48e/deploy-3` | TELEGRAM_NOTIFY_URL validation accepts the empty-port value this project was hit by | `180d8952`, `c5674188`, `8eb45e24` | live | M536 | 0 |
| `phase4/wf_9a01b336-48e/page-tests-records-6` | CONTRACT 10's account list names usage counters the built list does not return | `180d8952`, `c5674188`, `8eb45e24` | live | M536 | 0 |

### Test-out fix round 1 (2026-11-22) (19)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `wf_c72ae04c-a73/round:R1-23` | An ended plan is told CAPABILITY_REQUIRED instead of PLAN_EXPIRED on Terminal limit refusals (the quota-0 path in capabilities_header) | `39e301f2`, `c5674188`, `8eb45e24` | live | M485 | 0 |
| `wf_c72ae04c-a73/phase4:page-tests-records-2` | Its locking admin-page test is flaky: the frame's /backtest-app/ answers 404 (now M546, same root cause as M541) | `c5674188`, `6b3edc6c`, `8eb45e24` | live | M541, M546 | 0 |
| `wf_c72ae04c-a73/phase4:deploy-3` | TELEGRAM_NOTIFY_URL validation accepted no port, port 0, port above 65535 and host '-' | `c5674188`, `8eb45e24` | live | M536 | 0 |
| `wf_c72ae04c-a73/phase4:page-tests-records-6` | The admin Accounts list received the usage counters but did not draw them | `c5674188` | live | - | 0 |
| `wf_c72ae04c-a73/round:SH1` | The shared Backtest slot taken back by the site that just gave it (no test that the loop passes a nonzero window) | `b35607fc`, `f1242690` | live | - | 0 |
| `wf_c72ae04c-a73/round:R1-5` | Page files counted for the first reader only (A1: each distinct file once per reader per hour); the If-None-Match 304 path had no test | `5d2b8ba4`, `f1242690` | live | - | 0 |
| `wf_c72ae04c-a73/round:L2-CAT-3` | Worker refusals name items outside allow (an unreadable or missing id leaks the registry lists) | `37297b74`, `f1242690` | live | - | 0 |
| `wf_c72ae04c-a73/round:CRIT-3` | Items the built-ins compute by key (I10, I29) could be set to lab | `48c8d522`, `f1242690` | live | - | 0 |
| `wf_c72ae04c-a73/3f:W2` | A deep request overflows the stack: 500 instead of 422 (Backtest refKinds, Screener core validate) | `f1242690` | live | - | 0 |
| `wf_c72ae04c-a73/3f:W3` | Records: CONTRACT 1248-1261's engine-version attribution and run.ts:201's wording were stale after M521 and TR-2 | `f1242690` | bukan kode | M521 | 0 |
| `wf_c72ae04c-a73/round:SERVE-3` | A lab tab named in the public shell files; PUBLIC_SHELL not derived (edge-boot.js omitted) | `f9853cd5`, `f1242690`, `e28ecdfc` | live | - | 0 |
| `wf_c72ae04c-a73/round:CRIT-1` | The Terminal restore drops a saved indicator its build lacks: no browser round-trip test, and a throw during restore loses drawn entries | `7ba76c39`, `c5674188` | live | - | 0 |
| `wf_c72ae04c-a73/round:SERVE-2/SERVE-4/CAT-5` | Lab files left in the browser cache after sign-out-all; CAT-5 did not scan screener-registry.json; L11 probe file | `55ce548c`, `c5674188`, `f1242690` | live | - | 0 |
| `wf_c72ae04c-a73/round:RULE-9` | Record statuses edited by hand and left stale after deploys | `d33aeb35`, `c9aef344` | bukan kode | M289, M311, M417, M506, M520, M541 | 0 |
| `wf_c72ae04c-a73/3f:BUN2-7` | B4 recorded FIXED while its dead-spec part was unwritten | `c9aef344` | bukan kode | M523 | 0 |
| `wf_c72ae04c-a73/3f:TRC2-8` | The guards' messages still said a new item or tab starts as lab | `f1242690` | bukan kode | - | 0 |
| `wf_c72ae04c-a73/example-mode:wf_ce647f0d-9a8/guest-exposure-2` | The Radar example stores the whole board: a future publisher field reaches visitors (fail-open trim) | `c9aef344` | live | - | 0 |
| `wf_c72ae04c-a73/example-mode:wf_ce647f0d-9a8/view-layer-shell-storage-order-test-misses-reexport` | The storage-order test missed a comment-prefixed import placed before the storage module | `c9aef344` | live | - | 0 |
| `wf_c72ae04c-a73/deploy-compat` | The live site's older edge-bff (4b35b5ed) against the HEAD workers once they deploy from main | - | tanpa commit | - | 0 |

### Perbaikan sesudah ledger langkah 8 (2026-11-22/23) (7)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `after-ledger/M539` | CI "too many clients": the store fixture leaked a pool per test | `4f1e6d3e` | live | M539 | 0 |
| `after-ledger/M546` | The admin-page browser test counted /backtest-app/ 404 (built_pages fixture) | `6b3edc6c` | live | M541, M546 | 0 |
| `after-ledger/M547` | The AI page's Sources fold closed again when the panel was drawn anew | `4f1e6d3e` | live | M547 | 0 |
| `after-ledger/M548` | The lab item guard lifted; the look-ahead gate passed a lab indicator without computing it | `6ab63c15` | live | M548 | 0 |
| `after-ledger/step7` | The payment shell (adapters, order state machine, hook routes off unless EDGE_PAYMENTS_PROVIDER, migration 20261123_001) | `d6f5b18a` | live | - | 0 |
| `after-ledger/M550` | The preview release stage (admin only on the live site) | `1894adfc` | live | M550 | 0 |
| `after-ledger/M551` | The lab Flow indicator's registration point and its dry-run fixes D1-D6 | `521c5048`, `f1436829`, `b24361fd` | live | M551 | 0 |

### Panduan lab, lab dibuka, jendela registrasi (test-out 2026-11-23) (17)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `wf_4181198a-09f/GC-1` | the guide said the beta and the screener-worker wait for CI (off since 2026-11-23) | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/LLA-F1` | the look-ahead gate passed a lab indicator whose formula throws on every call (`safely`) | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/LLA-F2` | a lab candle pattern was opened without a dry run and would turn the gate red: candle patterns are held (`LAB_KIND_HELD`), with a carried part. | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/LLA-F3` | the released-text guard read only `name`; it reads `label` and `short` too (`tests/test_releases.py` `NAME_FIELDS`, a self-test per field | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/LLA-F4` | the Backtest worker checked a stop line against the full registry before the plan's allow, so a lab id answered INVALID_LINE and an unknown one UNKNOWN_INDICATOR; the allow is checked first (`src/vali | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/LLA-F5` | `http_smoke.py` reads `LAB_PROBE` from `shared/release-filter.mjs`; the filter's comment names the .svg. | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/LLA-F6` | the CRIT-1 browser test's docstring. | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/GC-2` | stale "no lab item" texts (LIVE_PROMOTION section 3, FUTURE_PLAN, a test docstring). | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/GC-3` | the Backtest tripwire was red against `main`: its worker baseline recorded under EXEC-MU-ACCOUNTS with the user's words (`scripts/screener/backtest_worker_baseline.json`; the tripwire OK) | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/GC-4` | the guide cites symbols, not line numbers | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/GC-5` | the guide cites symbols, not line numbers | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/GC-6` | the guide cites symbols, not line numbers | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/F6` | the window's other paths are tests (`apps/edge-bff/tests/test_step9_window_paths.py`, P1-P9; P1 and P7 hold today's residuals for UD7 and UD22). | `083dbc23` | live | M549 | 0 |
| `wf_4181198a-09f/F1` | the step-9 plan did not name UD7's exposure while the window is open, nor the watch on the live logs | `083dbc23` | bukan kode | M549 | 0 |
| `wf_4181198a-09f/F2` | the step-9 plan did not name the close's confirmation and its exact value | `083dbc23` | bukan kode | M549 | 0 |
| `wf_4181198a-09f/F4` | the step-9 plan held the residuals as facts, not as open questions to the user | `083dbc23` | bukan kode | M549 | 0 |
| `wf_4181198a-09f/F7` | the step-9 plan's line citations | `083dbc23` | bukan kode | M549 | 0 |

### Tahap preview dan Flow lab (cek langkah 2-3) (20)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `wf_6a8c44c8-978/P1` | No test covers the one line that keeps a preview indicator out of the live Terminal menu (indMenu.ts:120) | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/P2` | Count and contiguity pins fail as soon as a Flow indicator goes preview or released, and the guide does not name them | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/P3` | Two comments say the lab build marks lab entries with `release`; only preview entries are marked | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/P4` | The coverage guard does not see an item named by value (`{"indicator": "I55"}`); latent, because screener-overlay.json is not in a public bundle | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/PV-1` | No indicator or Flow indicator can be put at preview: the shipped-code guard counts preview as lab, and Part C puts the formula exactly where that guard looks | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/PV-2` | A family value {"all": true} makes a paid account hold every preview item on the live site; the database and the reader accept it, and the only guard reads the migrations' seeded plans | `bb638e12` | live | M552 | 0 |
| `wf_6a8c44c8-978/PV-3` | The stored examples' preset line (examples.py:333) has no test: reading it as lab-only passes every suite, and a preview preset then withholds the whole Screener example | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/PV-4` | The 'never preview either' rules have self-tests that plant lab only | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/PV-5` | Stored examples match bare ids across kinds: a preset at preview (or lab) withholds examples that name the released metric of the same id | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/PV-6` | INDICATOR_BETA_TO_LIVE.md Notes contradicts itself on Flow indicators and overstates preview | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/F1` | Guide step 1 tells the agent to edit a generated file (FLOW_INDICATORS_SPEC.xlsx) instead of its source, build_spec_workbook.py | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/F2` | Nothing checks a lab Flow formula's values, and the new 'has a formula' gate passes an all-null formula | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/F3` | The Flow look-ahead gate never varies numeric parameters, so a leak that appears only at a non-default window passes | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/F4` | Step 8 (release) names one test, but a released Flow indicator breaks three page tests; the guide never says which FL id to take | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/F5` | Part C (preview) cannot pass two edge-bff tests: they treat every stage other than released as lab | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/F6` | flowKit hands lab code the memoized cohort arrays; a lab formula that changes one changes a released output that another principal is served | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/F7` | A lab Flow indicator turns the Backtest tripwire red, and neither the Flow section nor Part A has the step that records it | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/F8` | Stale records still say a Flow indicator cannot be lab | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/F9` | Guide step 1 and Part A step 9 are ambiguous or wrong for Flow: family naming, generator vocabulary, expected version changes | `61fb22c4` | live | M552 | 0 |
| `wf_6a8c44c8-978/F10` | A lab item named in shipped code is refused by the guard's self-test, whose message does not name the fix | `61fb22c4` | live | M552 | 0 |

### Publisher: berkas events terbit ulang bila isi aksi korporasi berubah (ERRORS M567) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M567` | An events file was not republished when a corporate action's content changed without a new row, date or load time | `930931cd` | live | M567 | 0 |

### Screener dan Backtest: re-check ronde 3 harga terdistorsi (ERRORS M568) (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261126-r3-history/H3-1` | KAMA (I05) at its other price sources: windows shorter than a 10:1 or 20:1 reverse split needs | `6a7c5f5d` | live | M568 | 0 |
| `agents_20261126-r3-history/H3-2` | RSI and +DI/ADX windows 0-3 bars short at a 1:100 split on some break positions | `6a7c5f5d` | live | M568 | 0 |
| `agents_20261126-r3-screener/S3-1` | The RS rank metric still worded its population as stocks with no unadjusted price break | `6a7c5f5d` | live | M568 | 0 |
| `agents_20261126-r3-pages/G3-1` | WGSH's row badge read 'Price anomaly, Price anomaly' | `6a7c5f5d` | live | M568 | 0 |

### Backtest, Screener dan Terminal: state fokus dan terpilih mengikuti Terminal, pilihan yang terpotong (ERRORS M570) (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M570` | The Backtest and the Screener drew a field being filled with their own line, not the Terminal's selected state; four kinds of select cut their choice | `450f4b46` | live | M570 | 0 |
| `errors/M571` | The Admin page's copy of the design system kept the old decision 8; Backend tests red on 450f4b46 | `ff9921ff` | live | M571 | 0 |

### Sector Analysis: nama file keluarga sector/ (ERRORS M572) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M572` | The contract named the per-sector files with the index ticker in capitals, which terminal-api never serves | `e7d510b6` | bukan kode | M572 | 0 |

### Sector Analysis: cek 2 halaman (5 agen Sonnet medium, 27 Nov 2026) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261127-sector-r2-mobex/MX2-8` | Visible subtitles still say 'click' on a touch screen | `90bf33f0`, `c43f3512`, `6a500c58` | live | M576, M578, M580 | 2 |

### Radar: cek 3 papan (5 agen Sonnet medium, 28 Nov 2026) (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261128-radar-board/RB-1` | At 1152 screen width the filter bar overflows: the search field is cut off at the right | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-board/RB-2` | Keyboard Tab leaves a card partly outside its row, under the fade, without scrolling it fully into view | `6a500c58`, `c934e3f0` | live | M580 | 0 |
| `agents_20261128-radar-board/RB-3` | Empty-box advice is wrong when the search (or Show) causes the empty board | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-board/RB-4` | Filter bar controls stay small under touch (22 px segments, 32 px buttons/search) | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-board/RB-5` | Card sparkline sits inconsistently: beside the tags when two tags, wrapped below when three | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-board/RB-6` | Head button aria-label says '1 stocks' | `6a500c58` | live | M580 | 0 |

### Radar: cek 3 halaman filter (5 agen Sonnet medium, 28 Nov 2026) (13)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261128-radar-detail/RD-1` | On phones the Candidates head is wider than its card: the page scrolls sideways and the Table \| Cards switch is off screen | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-detail/RD-2` | Between 721 and 769 CSS px (1152 screen at 150 % zoom, 1440 at about 180 %) the detail page scrolls sideways and the Follow button is cut | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-detail/RD-3` | Partly met (and a stale Met carried over from another filter) leaves nothing selected: 'No stock selected' and the stock the user clicked is hidden | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-detail/RD-4` | Keyboard focus is lost after activating a column head, a Met button, the Table\|Cards switch, Clear sort or a card | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-detail/RD-5` | S8 Met labels are wrong: 'Fully met' includes stocks that meet 2 of 3 conditions, 'Partly met' includes stocks that meet 1 of 3 | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-detail/RD-6` | S8 cards do not show Strong / Watch (the Level), which the table and the board show | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-detail/RD-7` | Near-miss cards fall under 4.5:1 contrast (opacity .78) | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-detail/RD-8` | New touch targets under 44 px: 'Clear sort' 18 px, column heads 36 px | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-detail/RD-9` | The page jumps about 137 px each time a card/row is selected or the list is sorted or filtered | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-detail/RD-10` | When the Terminal logo list arrives the whole page is re-rendered and scrolled to the top (code evidence; not reproducible on the fixture, which has no logos) | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-detail/RD-11` | '1 stocks meet all 4' (S6D, Change in = Both) | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-detail/RD-12` | In Cards the frozen head has no bottom edge | `6a500c58` | live | M580 | 0 |
| `agents_20261128-radar-detail/RD-13` | Rp values of 1,000 B and more print as '1,155.5B' (no T unit) | `6a500c58` | live | M580 | 0 |

### Sector Analysis: cek 3 rentang Custom (5 agen Sonnet medium, 28 Nov 2026) (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261128-sector-custom/SC-1` | After a failed stock-file load the Advancers card says 'Try again in a minute' but never tries again: only a page reload recovers | `6a500c58` | live | M580 | 0 |
| `agents_20261128-sector-custom/SC-2` | The count '102' in the IHSG (all) bar is clipped at its segment edges at 360 px | `6a500c58` | live | M580 | 0 |

### Sector Analysis: cek 3 Breadth (5 agen Sonnet medium, 28 Nov 2026) (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261128-sector-breadth/SB-1` | The Up <range> header is cut mid-number when the range label carries two years | `6a500c58` | live | M580 | 0 |
| `agents_20261128-sector-breadth/SB-3` | Tooltip grammar: '1 of the 121 stocks have no return' | `6a500c58` | live | M580 | 0 |

### EDGE lintas halaman: cek 3 (5 agen Sonnet medium, 28 Nov 2026) (7)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261128-edge-wide/EW3-1` | Backtest page still shows three mouse words on a touch screen (static markup in index.html) | `6a500c58` | live | M580 | 0 |
| `agents_20261128-edge-wide/EW3-2` | Radar column-head sort tip says 'Click' on a touch screen; the Radar is not covered by the touch-words test | `6a500c58` | live | M580 | 0 |
| `agents_20261128-edge-wide/EW3-3` | Overview page: 'Point at a sector to highlight its line' on a touch screen | `6a500c58` | live | M580 | 0 |
| `agents_20261128-edge-wide/EW3-4` | tests/test_touch_words.py has holes: a new bare mouse word can pass it | `6a500c58` | live | M580 | 0 |
| `agents_20261128-edge-wide/EW3-5` | Logo list arriving late re-renders the Radar and drops focus and scroll position | `6a500c58` | live | M580 | 0 |
| `agents_20261128-edge-wide/EW3-6` | Storage registry test reads shared/*.ts only at the top level | `6a500c58` | live | M580 | 0 |
| `agents_20261128-edge-wide/EW3-7` | New oracle skip is broader than its stated purpose | `6a500c58` | live | M580 | 0 |

### Radar dan Sector: screenshot user sesudah cek 3 (28 Nov 2026) (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M581-1` | The Radar Candidates table's column heads had no top rule; stuck at the top they ran into the A-D legend | `db47c2c1` | live | M581 | 0 |
| `errors/M581-2` | Every Radar board row showed a horizontal scrollbar; the user asked for it only after the pointer rests 2-3 s | `db47c2c1`, `46833726` | live | M581 | 0 |
| `errors/M581-3` | A Radar board filter head (S1) and its stock cards were not one height | `db47c2c1` | live | M581 | 0 |
| `errors/M581-4` | On a first visit of a Radar filter the "Stocks found per day" chart stood short of its box until a bar was clicked | `5ef61ecc` | live | M581 | 0 |
| `errors/M581-5` | The Sector drill-down's open/close arrow took 42-43 px of tap area on its first row (44 required) | `6cad8b00` | live | M581 | 0 |
| `errors/M582` | Rows showed through a band between the stuck Candidates head and its copied column heads | `10db43c4` | live | M582 | 0 |

### Operasi: skrip restart Postgres (ERRORS M584) (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M584` | The Postgres restart check refused on every run once a service of another environment existed | `f0390901` | live | M584 | 0 |
| `errors/M1501` | Jobs on the shared runner cut or started without their database address | `a4d9bb6ff`, `629e7a242` | live | M1501 | 0 |

### EDGE: halaman Corporate Actions dan CI (ERRORS M585) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M585` | Branch CI red after EXEC-CORP-ACTION F2-F5; a page id with an underscore was invisible to the shell's frameTab and the 3f scan | `345396ef`, `7367ff28`, `5227715b` | live | M585 | 0 |

### Corporate Actions: tampilan (ca-check1 V) (13)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `ca-check1/V-1` | [major] [verified] At ordinary laptop widths the table shows only Stock, Event, Key date, Value; Remarks and Status are cut off, with no cue that the table scro | `d9816002` | live | M586 | 0 |
| `ca-check1/V-2` | [major] [verified] Phone: the type panel is a 184 px inner scroll box with no cue; 3 of 10 types (the whole Disclosure group) are hidden at 390/430, 6 of 10 at | `d9816002` | live | M586 | 0 |
| `ca-check1/V-3` | [minor] [verified] Value cell is cut with no tooltip for long rights ratios and tender figures: the new-share count is lost | `d9816002` | live | M586 | 0 |
| `ca-check1/V-4` | [minor] [verified] Right-aligned and centred column heads are not over their values (14 px / 7 px off) | `d9816002` | live | M586 | 0 |
| `ca-check1/V-5` | [minor] [verified] The "Recording" head is ellipsized ("Recordi…") in both themes | `d9816002` | live | M586 | 0 |
| `ca-check1/V-6` | [minor] [verified] History timeline cuts the meeting time: every "Shareholder meeting · 14:00 WIB" shows "· 14:0…" | `d9816002` | live | M586 | 0 |
| `ca-check1/V-7` | [minor] [verified] Type panel truncates its own label at the default width: "Shareholder mee…" (and "Shareholder m…" once the count has a thousands comma) | `d9816002` | live | M586 | 0 |
| `ca-check1/V-8` | [major? suspected: needs the user's decision text UD for "stocks only"] [verified] Funds/ETFs are on the page although the decision is "stocks only (funds/ETFs | `c97bb984` | live | M586 | 0 |
| `ca-check1/V-9` | [nit] [verified] No scroll cue for the hidden date columns, no shadow on the sticky Stock column when scrolled | `d9816002` | live | M586 | 0 |
| `ca-check1/V-10` | [nit] [verified] Sticky Stock column leaks 1-2 px glyph slivers of scrolled-under cells at its right edge | `d9816002` | live | M586 | 0 |
| `ca-check1/V-11` | [nit] [verified] Tablet (768-~1000 px): a lone "\|" separator ends the Status line | `d9816002` | live | M586 | 0 |
| `ca-check1/V-12` | [minor] [suspected] Phone: selecting a card gives no visible result and the History/Open in Terminal sit below up to 50 cards | `d9816002` | live | M586 | 0 |
| `ca-check1/V-13` | [nit] [verified] Empty search result suggests "Try a wider period" while the Period is paused | `d9816002` | live | M586 | 0 |

### Corporate Actions: interaksi (ca-check1 I) (20)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `ca-check1/I-1` | [minor] [verified] A full-ticker search also returns every company whose NAME contains it, and the history follows the newest row, not the ticker typed | `d9816002` | live | M586 | 0 |
| `ca-check1/I-2` | [minor] [verified] The Period column sorts by a start date it does not show (shareholder meetings and public exposes) | `d9816002` | live | M586 | 0 |
| `ca-check1/I-3` | [minor] [verified] Placeholder dates from the source are shown and sorted as real dates ("1 Jan") | `c97bb984` | live | M586 | 0 |
| `ca-check1/I-4` | [minor] [verified] The History header's "Close <date>" is missing for 230 of the 858 listed stocks | `c97bb984`, `d9816002` | live | M586 | 0 |
| `ca-check1/I-5` | [minor] [verified] The Remarks tooltip says "(the cum date)" when the price used is from an earlier day | `d9816002` | live | M586 | 0 |
| `ca-check1/I-6` | [minor] [verified] One shared debounce timer for the two search boxes: text typed in one box can be ignored | `d9816002` | live | M586 | 0 |
| `ca-check1/I-7` | [minor] [verified] The footer shows an internal table name | `d9816002` | live | M586 | 0 |
| `ca-check1/I-8` | [minor] [verified] Keyboard: after "Show more" is activated with Enter the focus falls to the page body | `d9816002` | live | M586 | 0 |
| `ca-check1/I-9` | [minor] [verified] Phone (390): selecting a row gives no visible effect; the History panel and "Open in Terminal" sit about 11,000 px below | `d9816002` | live | M586 | 0 |
| `ca-check1/I-10` | [minor] [verified] Custom period "Apply" with both dates empty is accepted | `d9816002` | live | M586 | 0 |
| `ca-check1/I-11` | [minor] [verified] A valid file with zero rows says "No corporate action type is selected" | `d9816002` | live | M586 | 0 |
| `ca-check1/I-12` | [minor] [verified] The width of the type panel stays at 140 px after the page has been opened on a phone width | `d9816002` | live | M586 | 0 |
| `ca-check1/I-13` | [nit] [verified] "Show all types" (scope note) permanently changes the type selection | `d9816002` | live | M586 | 0 |
| `ca-check1/I-14` | [nit] [verified] The empty-state hint "Try a wider period…" is shown while the Period is paused by a search | `d9816002` | live | M586 | 0 |
| `ca-check1/I-16` | [nit] [verified] Keyword help does not mention it also matches the date-role words | `d9816002` | live | M586 | 0 |
| `ca-check1/I-18` | [nit] [verified] "Shareholder meeting" is truncated in the type panel at the default 208 px ("Shareholder mee…", at 1440 and 1180); the History title of a warra | `d9816002` | live | M586 | 0 |
| `ca-check1/I-19` | [nit] [verified] Statuses recompute at midnight only on a focus or visibility event | `d9816002` | live | M586 | 0 |
| `ca-check1/I-20` | [nit] [verified] A dividend of "Rp 0 per share" is shown as a value | `d9816002` | live | M586 | 0 |
| `ca-check1/I-21` | [nit] [verified] Accessibility: Period buttons are `role=radio` but each is a tab stop and the arrow keys do nothing; `aria-selected` is set on plain table rows | `d9816002` | live | M586 | 0 |
| `ca-check1/I-22` | [nit] [verified] `ml.symbol`'s registry line (`shared/edge-session.ts:73`, `where:`) does not list Corporate Actions among the pages that write it (the page wri | `d9816002` | live | M586 | 0 |

### Corporate Actions: integritas data (ca-check1 D) (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `ca-check1/D-1` | [minor] [verified] Past events of a ticker whose price history stopped say "the reference day has not come yet" | `c97bb984`, `d9816002` | live | M586 | 0 |
| `ca-check1/D-2` | [minor] [verified] Tooltip names "the cum date" / "the offer period's end" although the close used is another day (UD101 wording) | `d9816002` | live | M586 | 0 |
| `ca-check1/D-3` | [nit] [verified] Double rounding: the file rounds to 4 decimals, the page rounds again, 28 of 6,706 shown figures are off by 0.01 | `c97bb984`, `d9816002` | live | M586 | 0 |
| `ca-check1/D-4` | [minor] [verified: leak; suspected: identity] ETFs and a warrant series pass the "stocks only" filter and are labelled "possibly newly listed, suspended or deli | `c97bb984` | live | M586 | 0 |
| `ca-check1/D-7` | [nit] [verified on a fixture, latent] Reason text for a tender with no end date, and for a dividend without cum date | `c97bb984`, `d9816002` | live | M586 | 0 |
| `ca-check1/D-8` | [nit] [verified] `changed_terms` does not see a change of ticker, instrument code or date role | `c97bb984` | live | M586 | 0 |

### Corporate Actions: backend dan alur (ca-check1 B) (5)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `ca-check1/B-1` | [minor] [verified] The page's "Events to <date>" pill dates the last round that ADDED events, not the last Stockbit load | `c97bb984`, `d9816002` | live | M586 | 0 |
| `ca-check1/B-2` | [minor] [verified from repo] UD102's premise is out of date: a stockbit-updater upload no longer starts a round | `c97bb984` | live | M586 | 0 |
| `ca-check1/B-4` | [nit] [suspected] The build reads its six statements in autocommit, not one snapshot | `c97bb984` | live | M586 | 0 |
| `ca-check1/B-6` | [nit] [verified] Failed round after the events commit, and the ad hoc job, do not start the publisher | `c97bb984` | live | M586 | 0 |
| `ca-check1/B-7` | [nit] [verified] Two codes outside the universe that are not stocks show as "outside EDGE's list" | `c97bb984` | live | M586 | 0 |

### Sector Analysis: zoom dan hover grafik (W4) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M588` | A zoom that moves a hovered scatter dot away leaves every dot faded and its hint shown | `dd9be840` | live | M588 | 0 |

### Alat kerja: job runner Railway (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M589` | Every runner job stopped at DEPLOYMENT_LIST_FAILED in a session holding both Railway credentials | `73afa2cc` | live | M589 | 0 |

### Publisher: catatan kegagalan halaman (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M590` | A page family's build failure logged only the exception class, so our own SQL's refusal hid its cause | `b3d325b5` | live | M590 | 0 |

### Publisher: Broker P&L basis (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M591` | The Broker P&L refresh refused the publisher's basis decisions: one was a warrant's | `fb999d39` | live | M591 | 0 |
| `errors/M592` | The Broker P&L meta file rounded the basis factor to 10 decimals | `1d722720` | live | M592 | 0 |

### CI: pembaca railway.ts (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M595` | CI terminal-api red on the branch: a commented service block in railway.ts was read as a service | `b87b19f4` | live | M595 | 0 |

### Broker P&L: aturan hari naik (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M593` | The Broker P&L up-share of a group can flip on a session where every trade was at one price (float sum of an exact zero) | `179d2c2d` | live | M593 | 0 |

### CI: file hasil build shell (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M596` | CI edge-bff red on the branch: the shell copy was built with an esbuild found outside the Terminal's node_modules | `368ab7d2` | live | M596 | 0 |

### Broker P&L: kecepatan klik (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M597` | Broker P&L page: every click redrew the whole page (slow row pick, rail collapse, group open, Top N) | `bfd0b0c9` | live | M597 | 0 |
| `errors/M599` | Broker P&L: a sort or a filter rebuilt the whole 849-row table | `751f6984` | live | M599 | 0 |
| `errors/M601` | Broker P&L: a stock opened for the first time took about 4 s, its files read one after another | `c81edd5d` | live | M601 | 0 |

### CI: catatan dan penunjuk dokumen (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M598` | CI records and screener-worker red on the branch: a ledger row named an agent's pre-cherry-pick hash, and two onboarding pointers moved | `569143fd` | live | M598 | 0 |

### Dokumen onboarding indikator (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M602` | Onboarding documents still said 53 indicators, the next id I54 and the Screener "BRANCH, not deployed" | `8a262d81` | live | M602 | 0 |

### Terminal: crosshair (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M604` | After a throw the chart glides on and its crosshair rides along with the candles, off the pointer | `21b0ae6e` | live | M604 | 0 |

### Scripts: Railway CLI (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M605` | scripts/set_postgres_memory.py refused every change: its pattern missed the cpu: 1 on the Postgres line | `d218a235` | live | M605 | 0 |
| `errors/M603` | The repository's Railway CLI calls stopped at "No linked project" in a session whose railway link is refused | `6fa1fae4` | live | M603 | 0 |

### Screener and Backtest: flow output names (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M606` | Screener and Backtest named a flow indicator's outputs by their keys ("Fa greater than", "Vol z") instead of the Terminal's names | `1f2b4241` | live | M606 | 0 |

### Broker P&L: grafik mengikuti ganti tema (ERRORS M607) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M607` | After light, dark, light the cost card's chart kept the dark colours | `eb36d620` | live | M607 | 0 |

### Broker P&L: satu gaya pil terpilih (ERRORS M608) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M608` | A pressed pill was black on the filter bar and white in the windows | `eb36d620` | live | M608 | 0 |

### Broker P&L: pemilih broker di jendela (ERRORS M609) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M609` | The Broker picker opened in a window ran past the window's edge and moved the window | `a4f961df` | live | M609 | 0 |

### Terminal (M615) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M615` | Terminal: FL23's first and sixth broker lines drew in the same colour | `888d53ca` | live | M615 | 0 |

### Terminal (M614) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M614` | Terminal: FL52 never drew more than 5 broker lines | `888d53ca` | live | M614 | 0 |

### Terminal (M613) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M613` | Terminal: the broker labels at the end of the Broker Inventory lines drew their text 3px off centre | `a7e28e48` | live | M613 | 0 |

### Terminal (M612) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M612` | Terminal: the broker picker in an indicator's settings dialog was cut off, two rows visible | `a7e28e48` | live | M612 | 0 |

### CI (M616) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M616` | CI red at 3d7b8226: SCREENER_ONBOARDING.md's line pointers moved by the Leaderboard code | `9dc2f9f0` | live | M616 | 0 |

### Cek C1207 A (5)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/C1207/C1207-A02` | Doc says 51 stocks have a 5-session net of exactly 0 on 9 Nov; the file has 52 (47 with a percentile) | `41ad0ff7`, `8db6300b` | live | - | 0 |
| `check/C1207/C1207-A03` | CONTRACT says list members are 'among stocks.t', but lists hold 18 universe stocks that are not in stocks.t (ADHI, PTPP in IDXBUMN20, and others) | `41ad0ff7`, `8db6300b` | live | - | 0 |
| `check/C1207/C1207-A04` | 178 Nego rows of 17 stocks that are not in leaderboard-day count in the market totals but the page's per-stock Nego panels drop them silently | `41ad0ff7`, `8db6300b` | live | - | 0 |
| `check/C1207/C1207-A05` | sumRange returns 0 when a window has no value at all, so a stock with no trade in the 10 sessions shows net 0 instead of no figure | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-A06` | With a broker filter (Chosen or class) the b1 share divides the filtered non-regular value by (filtered + the whole market's Regular turnover) | `450a4f78`, `01a6943a` | live | - | 0 |

### Cek C1207 B (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/C1207/C1207-B01` | PBSA Nego rows before 2026-09-01 are on the raw (unsplit) lot basis, so price is 2x and premium about +107% median (decision says 'same') | `9127bb03` | live | M617 | 0 |
| `check/C1207/C1207-B02` | close is rounded to 2 decimals but prem_pct uses the unrounded close, so price/close does not reproduce prem_pct for adjusted stocks | `41ad0ff7`, `8db6300b` | live | - | 0 |
| `check/C1207/C1207-B03` | Doc says about 81,000 non-regular rows a year; the index range holds 102,460 (95,925 stock rows) | `41ad0ff7`, `8db6300b` | live | - | 0 |
| `check/C1207/C1207-B04` | Non-regular numerator covers current common stocks only; the Regular denominator (overview IHSG) covers the whole market | `41ad0ff7`, `8db6300b` | live | - | 0 |

### Cek C1207 C (5)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/C1207/C1207-C01` | 20 different group asks at once miss the budget (all answered, <= 2 s): 2.3-5 s, and one run refused 9 of 20 with 429 | `41ad0ff7`, `8db6300b` | live | M620 | 0 |
| `check/C1207/C1207-C02` | A worker refusal reaches the page without its reason: the oldest-date, newest-date and unknown-broker messages are dropped | `41ad0ff7`, `8db6300b` | live | - | 0 |
| `check/C1207/C1207-C03` | The 12 oldest Nego dates are outside the worker window: b3 shows a generic error, b2 silently loses its regular-value share | `08bcf1ef` | live | - | 0 |
| `check/C1207/C1207-C04` | A group answer's "market" block sums only the 844 stocks of leaderboard-day, so old dates differ from the whole market by up to 0.35% of turnover | `41ad0ff7`, `8db6300b` | live | - | 0 |
| `check/C1207/C1207-C05` | Documented worker memory (114 MB for 300 days, 0.38 MB a day) is 19% below the measured 135 MB; overview-file errors on the leaderboard route name the wrong route and a name that is refused | `41ad0ff7`, `8db6300b` | live | - | 0 |

### Cek C1207 D (13)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/C1207/C1207-D01` | Figures in the expand-window tables are cut with an ellipsis (a +15.8% return reads "+15....") | `892189a0`, `7d00c5b5`, `57faca31`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-D02` | At 1440 the window tables are wider than their pane, so columns sit off-screen with no visible cue (f4 loses z 5D and Pctl 5D, f1/f3 lose Tag) | `892189a0`, `7d00c5b5`, `57faca31`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-D03` | A new broker group (Chosen set, or Domestic/Foreign x a class) takes 1.0-1.6 s to answer, over the 1 s budget; payload 1.1-2.8 MB | `41ad0ff7`, `8db6300b` | live | M620 | 0 |
| `check/C1207/C1207-D04` | Tab past the last drawn row of a long (windowed) table leaves the dialog and lands on the page behind it | `892189a0`, `7d00c5b5`, `57faca31`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-D05` | The filter bar loses keyboard focus after each activation (Investor, Brokers, Class, Liquidity); the card controls keep it | `892189a0`, `7d00c5b5`, `57faca31`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-D06` | In dark theme the muted scatter dots stay light grey (#dcdcdc) and dominate the chart | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-D07` | Tile labels overflow small tiles and are cut off | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-D08` | x-axis tick labels '-1B', '0', '+1B' overlap at 1280 and 390 wide | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-D09` | f6 calls its 20-session window '20D' in the card but '1M' in its own table column; f1, f2, f5 call the same window '1M' | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-D10` | A very small buy ÷ sell ratio shows as '0.000×' (reads as zero) | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-D11` | The window's 'Search ticker or name' only searches the 20+20 listed stocks, not the universe the chart above shows | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-D12` | Flow card subtitles never state the date; only the header pill says the figures are as of 9 Nov | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-D13` | f3 subtitle repeats the title ('Top 3 buyers vs top 3 sellers · 5D' under 'Top 3 buyers vs top 3 sellers') | `450a4f78`, `01a6943a` | live | - | 0 |

### Cek C1207 E (8)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/C1207/C1207-E01` | Window chart uses the PAGE group's dates while the table and series use the WINDOW's group: wrong dates, misaligned price line, bars/lines run outside the plot | `450a4f78`, `01a6943a` | live | M618 | 0 |
| `check/C1207/C1207-E02` | Hover tooltip and crosshair never appear on the per-session charts | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-E03` | Tabbing through the rows of a window table drops the focus to the page body (virtual rows are replaced under the focus) | `892189a0`, `7d00c5b5`, `57faca31`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-E04` | Column headers are cut off: "Net ÷ valu…" in the sp-net card, "Buy days …" in the sp-cons window at 1280 | `892189a0`, `7d00c5b5`, `57faca31`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-E05` | The footer says 'The window's filters are its own; the page does not change.' twice | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-E06` | 'last 20 sessions' label of the band is drawn over the tallest bar | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-E07` | Search placeholder is cut ("Search ticker or nam") in the window at 390 px | `892189a0`, `7d00c5b5`, `57faca31`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-E08` | The 'Most buy days' / 'Most accumulation' toggle marks no column header; and a window opened on a class group shows Brokers 'All' selected with no way to leave the class | `450a4f78`, `01a6943a` | live | - | 0 |

### Cek C1207 F (10)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/C1207/C1207-F01` | Expand window tables draw only the first ~31 rows; scrolling shows an empty panel, and sorting is 5-40x slower than the 100 ms budget | `892189a0`, `7d00c5b5`, `57faca31`, `01a6943a` | live | M619 | 0 |
| `check/C1207/C1207-F02` | A Custom range starting in the 12 oldest sessions (28 Jul to 12 Aug 2025): b2 silently loses its 'share of value', b3 shows a refusal that cannot be fixed by 'Try again' | `08bcf1ef` | live | - | 0 |
| `check/C1207/C1207-F03` | b6 Custom starting before 12 Sep 2025: 'Regular foreign net' and 'Direction' are a dash for every stock, with no message | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-F04` | b3 with a Custom range starting before 14 Aug 2026 can never show figures: it downloads the full 1.66 MB file and then says 'No stock in this window.' | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-F05` | Tabbing through the rows of a windowed table drops the focus to the page body (it leaves the dialog's focus trap) | `892189a0`, `7d00c5b5`, `57faca31`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-F06` | Opening the b4 or b5 expand window downloads overview-stocks (1.07 MB gzip), which the loading rule does not list | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-F07` | b5 'Avg price' against 'Close' does not reproduce the 'Premium / discount' beside it | `450a4f78`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-F08` | CONTRACT.md says the weighted premium is taken over the rows that have one; the page and LEADERBOARD_FORMULAS.md show a dash when any row lacks one | `41ad0ff7`, `8db6300b` | live | - | 0 |
| `check/C1207/C1207-F09` | b5 card column headers are cut at 1280 px and below ('Value ÷ da...', 'Premium / discount' clipped) | `892189a0`, `7d00c5b5`, `57faca31`, `01a6943a` | live | - | 0 |
| `check/C1207/C1207-F10` | The highest dot of the b3 scatter (DGIK 163x, 90.1%) has no label while lower ones do | `450a4f78`, `01a6943a` | live | - | 0 |

### Cek C1207 G (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/C1207/C1207-G01` | At the default filters Accumulation is meaningless: Net buy and Bought on weakness list 0 stocks, Steady buying lists 219 of 849 on rounding noise | `08bcf1ef` | live | - | 0 |
| `check/C1207/C1207-G02` | The stock window counts the stock's price days as the period's sessions: session count and Up share differ from the table for stocks with a day without a close | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |
| `check/C1207/C1207-G03` | Broker-sides with 0 lots held (float dust) are counted as Underwater or In profit; Nearest cost can come from them | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |
| `check/C1207/C1207-G04` | Six stocks whose broker basis is open are computed on a mixed basis and the page does not say which | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |

### Cek C1207 H (12)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/C1207/C1207-H01` | Stock window at 390 px: the empty-state text of the "Group net lots per session" panel is drawn over the panel title and the date axis | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |
| `check/C1207/C1207-H02` | The selected stock is lost on every period change and on a filter that returns no rows; the table falls back to its first row | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |
| `check/C1207/C1207-H03` | Custom period takes 2.3 to 5.5 s and, while it computes, shows "0 stocks" in the card head and a rail count of 0 | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |
| `check/C1207/C1207-H04` | A period change takes 255-498 ms to the new figures (budget 250 ms); the table, scatter and cards are emptied while it waits | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |
| `check/C1207/C1207-H05` | Local filters (Show, Investor, Accumulation, Behaviour) block the main thread for 100-320 ms; one run was 261 ms against the 250 ms budget | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |
| `check/C1207/C1207-H06` | View choices made in a window leak to the page: the depth window's Top N and the inventory window's hidden or selected layer change the page card | `08bcf1ef` | live | - | 0 |
| `check/C1207/C1207-H07` | After choosing a stock or a filter in a window the focus falls to <body> (the window redraws without restoring the focus) | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |
| `check/C1207/C1207-H08` | The top price label of the cost chart is half cut off ("10,000" in the card, "10,400" in the cost and stock windows) | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |
| `check/C1207/C1207-H09` | Matrix cell tooltip says "Lots held -1.3K" for the day's change in lots held | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |
| `check/C1207/C1207-H10` | "Net buy >= 6%" and "Bought on weakness" always give 0 stocks with the default Broker (All brokers) and the empty state does not say why | `08bcf1ef` | live | - | 0 |
| `check/C1207/C1207-H11` | The "How to read" footer is fixed at the bottom of every window and takes 110-140 px of a 792 px phone screen | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |
| `check/C1207/C1207-H12` | Per-ticker logo requests: 52 at load and 65 more after one scroll of the table, although a logos bundle is also read | `db003e13`, `630bfc7e`, `7642d39d` | live | - | 0 |

### Cek C1207 I (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/C1207/C1207-I01` | InvPick feeds Corr. a net value that differs from Broker P&L walk gnet by 1 ulp in ~40% of sessions, so "same to the bit" holds only for corrDaily on identical arrays | `21a4c833`, `1c40720e`, `7be774b4` | live | - | 0 |
| `check/C1207/C1207-I02` | The re-pick runs while a pointer is still held after 1 s without movement, contrary to the "never while a pointer is held" wording | `21a4c833`, `1c40720e`, `7be774b4` | live | - | 0 |
| `check/C1207/C1207-I03` | FL23 auto brokers can be kept only from the legend on a bar that has broker data; at the default last bar the legend says "No broker data yet" and shows no auto marks | `21a4c833`, `1c40720e`, `7be774b4` | live | - | 0 |
| `check/C1207/C1207-I04` | After a pan with chart glide the panel, FL52 and FL23 lists can still be the old ones after 1.6 s | `21a4c833`, `1c40720e`, `7be774b4` | live | - | 0 |

### Cek C1207 J (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/C1207/C1207-J01` | At 390 px the Loaders box opens exactly under the Broker Inventory box, so its controls cannot be reached | `21a4c833`, `1c40720e`, `7be774b4` | live | - | 0 |
| `check/C1207/C1207-J02` | With the right panel open the toolbar overflows on intraday charts (Session lines pill, Search, full screen pushed under the panel) and on D the search box is squeezed to 57 px | `21a4c833`, `1c40720e`, `7be774b4` | live | - | 0 |
| `check/C1207/C1207-J03` | The open underline makes the Indicators button about 1 px wider and moves its neighbours | `21a4c833`, `1c40720e`, `7be774b4` | live | - | 0 |
| `check/C1207/C1207-J04` | On a shorter window the Loaders box does not fit its content: its last rows are cut and scroll | `21a4c833`, `1c40720e`, `7be774b4` | live | - | 0 |

### Broker P&L worker (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M621` | broker-pnl-worker held about 140 MB of answer caches that never expired (0.49 GB idle) | `08bcf1ef` | live | M621 | 0 |

### Broker P&L: tabel sesi di jendela saham (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M623` | A large sale of lots bought before the period start showed nothing in "Brokers x last 10 sessions" | `9e17ccc2` | live | M623 | 0 |

### Image worker: modul yang dimuat ikut tersalin (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M624` | The broker-pnl-worker image was not covered by the image import check (M405) | `95d06b87` | live | M624 | 0 |

### Leaderboard: lebar kolom tabel (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M625` | Leaderboard look step L1: a figure "−<0.1%" cut in the tables of windows f1 and f2 | `21c48c50` | live | M625 | 0 |

### Terminal: tinggi kotak (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M628` | Terminal Loaders box opened with its last row cut while the price pane was short | `9d09ce5c` | live | M628 | 0 |

### Tes edge-bff yang tidak stabil (ERRORS M587) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M587` | The admin step-up test accepted a reused code when a 30-second TOTP step passed between the use and the reuse | `1df06cbb` | live | M587 | 0 |

### Screener: catatan di atas tabel hasil (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M629` | A note above the Screener's rows was drawn under the table on a wide screen | `2eda9171` | live | M629 | 0 |

### Backtest: pita out-of-sample di grafik Equity (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M630` | The out-of-sample band of the equity chart is drawn as stripes on a run of fewer bars than the chart is wide | `c7817920` | live | M630 | 0 |

### Screener dan Backtest: kata 'session' pada kondisi intraday (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M632` | A condition on an intraday timeframe still counted its window and an event's age in sessions on the Screener and Backtest pages | `5013b52c` | live | M632 | 0 |

### Cek CHK1210 A1: panel kanan Institutional vs Retail (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/CHK1210/CHK1210-A1-1` | window "Chart" period with the view after the last broker date: span() returns a > b (instRetail.ts:131), sub-title start after end, cards stale, axes "∞" (Math | `f4aba6e7` | live | M634 | 0 |
| `check/CHK1210/CHK1210-A1-2` | window at min width 640: svg W = max(420, body-360) no viewBox, squeezed by max-width:100%, cards cut, table overlaps (terminal.css .ir-win ~1922, instRetail.ts | `f4aba6e7` | live | M634 | 0 |
| `check/CHK1210/CHK1210-A1-3` | W/M charts: labels say days/sessions (Rolling days, 1D/5D cards, periods, legend FL34 20D, band "120 sessions") but windows are candles; M dates use the candle' | `f4aba6e7` | live | M634 | 0 |
| `check/CHK1210/CHK1210-A1-4` | headline = last non-null (09 Nov) while the axis right label = last visible candle (23 Nov); the section never says the headline date; left date before the firs | `f4aba6e7` | live | M634 | 0 |
| `check/CHK1210/CHK1210-A1-5` | keyboard focus lost after pressing a seg button (innerHTML redraw), window too; window broker rows tr[data-b] not focusable. | `f4aba6e7` | live | M634 | 0 |
| `check/CHK1210/CHK1210-A1-6` | 1-2 bars: duplicate date labels in window chart (:163); exactly 0 or "0.0%" worded/coloured by sign. | `f4aba6e7` | live | M634 | 0 |

### Cek CHK1210 A2: pita STD FL34 dan kolom angka Flow (8)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/CHK1210/CHK1210-A2-1` | faded inside-band bars ignore the user's own colours (BAND_PALETTE fixed for indices 2,3; palColor takes user colours only for 0,1) | `f4aba6e7` | live | M635 | 0 |
| `check/CHK1210/CHK1210-A2-2` | Enter in a Flow dialog number field no longer applies/closes the dialog (handler matches type 'number'; Flow fields are now text) | `f4aba6e7` | live | M635 | 0 |
| `check/CHK1210/CHK1210-A2-3` | decimal comma / dotted thousands read silently as 10x-1000x: "1,5" -> 15, "100.000" -> 100; Number() leniency ("0x1F" 31, "1,,2" 12) | `f4aba6e7` | live | M635 | 0 |
| `check/CHK1210/CHK1210-A2-4` | text that is not a number ("1 000 000", "abc") replaced by the default with a misleading range note; empty -> default with no note; 0.1234567 shown as 0.123457 | `f4aba6e7` | live | M635 | 0 |
| `check/CHK1210/CHK1210-A2-5` | Style tab lists "+1 SD", "−1 SD", "Reference" in modes where they are hidden (ticking draws nothing) and a "Band" row (internal state, kind histogram) that draw | `f4aba6e7` | live | M635 | 0 |
| `check/CHK1210/CHK1210-A2-6` | A2-6 low-medium a11y: focus lost after toggling the Default switch with the keyboard (paint() clears the body) | `f4aba6e7` | live | M635 | 0 |
| `check/CHK1210/CHK1210-A2-7` | constant series reads as "outside the band" (float mean vs sd 0) | `f4aba6e7` | live | M635 | 0 |
| `check/CHK1210/CHK1210-A2-8` | legend Level text in the faded colour (low contrast); STD + Plot Line: no Level colour picker; with STD on, the reference-line contrast does nothing (band palet | `f4aba6e7` | live | M635 | 0 |

### Cek CHK1210 A3: FL57 Group Activity Bubbles (lab) (10)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/CHK1210/CHK1210-A3-1` | Return mode legend shows FL57 net lots as % return (indicators.ts ~1328, overlay non-marker branch; bubble not excluded) | `f4aba6e7` | live | M636 | 0 |
| `check/CHK1210/CHK1210-A3-2` | legend value of a net-sell day coloured green (indicators.ts ~1320 colour chain lacks bubble branch). | `f4aba6e7` | live | M636 | 0 |
| `check/CHK1210/CHK1210-A3-3` | Relative percentile index float off-by-one: Math.floor((1 - topPct/100) * h.length) (lab/index.ts ~235); 147 X/N integer pairs differ; X=30/N=90 BBRI: 105 vs 98 | `f4aba6e7` | live | M636 | 0 |
| `check/CHK1210/CHK1210-A3-4` | default Relative N=120 draws nothing on W/M (99 weekly, 23 monthly candles); label "Past sessions" counts candles; no hint. | `f4aba6e7` | live | M636 | 0 |
| `check/CHK1210/CHK1210-A3-4-hint` | default Relative N=120 draws nothing on W/M (99 weekly, 23 monthly candles); label "Past sessions" counts candles; no hint. | `c0aa4ad32` | live | M636 | 0 |
| `check/CHK1210/CHK1210-A3-5` | intraday charts repeat the daily bubble on every candle of the session (1H 1,663 circles). | `f4aba6e7` | live | M636 | 0 |
| `check/CHK1210/CHK1210-A3-6` | Style tab offers a width the bubble ignores; only one colour (sell colour color2 not editable). | `f4aba6e7` | live | M636 | 0 |
| `check/CHK1210/CHK1210-A3-7` | one candle without broker rows blanks Relative for the next N sessions (run reset); reproduced with a synthetic one-day gap only. | `f4aba6e7` | live | M636 | 0 |
| `check/CHK1210/CHK1210-A3-8` | Screener default Relative N=120 needs depth 121 > broker window 60 -> LIMIT_EXCEEDED broker_depth. | `d7f410371` | live | M636 | 0 |
| `check/CHK1210/CHK1210-A3-9` | "Show when" select wider, truncated on phone. | `f4aba6e7` | live | M636 | 0 |

### Cek CHK1210 A4: garis referensi 28 indikator Flow (8)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/CHK1210/CHK1210-A4-1` | FL34 with Display = STD band: "Contrast colour above the line" is on but does nothing.** - Code: `flowIndicators.ts:505`, `if (contrast && !x.paletteFrom)` | `f4aba6e7` | live | M637 | 0 |
| `check/CHK1210/CHK1210-A4-2` | the reference line's legend and Style-tab label go stale after a live edit.** - Code: `flowIndicators.ts:509` builds the label (`word`) | `f4aba6e7` | live | M637 | 0 |
| `check/CHK1210/CHK1210-A4-3` | the Style-tab swatches of Bar Y are mislabelled when the contrast is off.** - Code: `indicators.ts:1689` falls back to "Positive/Negative" unless `paletteLabels | `f4aba6e7` | live | M637 | 0 |
| `check/CHK1210/CHK1210-A4-5` | a saved FL14 layout with `avg:true` loads without error but loses its 10-day average line.** - Result of `t11.mjs`: no errors, params get `ref=off, ref_avg=10` | `f4aba6e7` | live | M637 | 0 |
| `check/CHK1210/CHK1210-A4-7` | the reference line can have the same colour as the indicator's own Change line.** - Code: `indicators.ts:162` only avoids the colours of its own series | `f4aba6e7` | live | M637 | 0 |
| `check/CHK1210/CHK1210-A4-8` | `percentileOfLast` (`refLine.ts:23`) sorts a fresh slice for every candle.** - I measured 196 ms for 6000 candles with n=250, and 2.46 s for 60000 candles | `f4aba6e7` | live | M637 | 0 |
| `check/CHK1210/CHK1210-A4-9` | only the maths is tested** (`ref_line.test.ts`, 3 tests) | `f4aba6e7` | live | M637 | 0 |
| `check/CHK1210/CHK1210-A4-10` | `verification/terminal_api/flow_indicators/FORMULAS.md:127` still lists FL14 outputs "asym, avg" and the `avg` option.** `INDICATORS_HANDOFF.md:397` and `:410` | `f4aba6e7` | live | M637 | 0 |

### Cek CHK1210 A5: regresi lintas sistem (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/CHK1210/CHK1210-A5-1` | the Backtest tripwire fails on the follow-up commit.** - Repro: in a clone at f4aba6e with `refs/remotes/origin/main` set to ddce4204, run `node --experimental- | `b93727a9` | live | M638 | 0 |
| `check/CHK1210/CHK1210-A5-2` | a saved FL14 with the old `avg:true` switch loses its 10-day line with no migration.** - Repro: layout `[{def:'FL14',params:{avg:true}}]` in the HEAD build with | `f4aba6e7` | live | M638 | 0 |
| `check/CHK1210/CHK1210-A5-3` | stale references to FL14 `avg`.** - `apps/edge-bff/terminal/src/app/flowIndicators.ts:99`, `indicators.ts:424` and `indicators.ts:782` still cite "FL14 avg" as | `9b4018f6` | live | M638 | 0 |
| `check/CHK1210/CHK1210-A5-4` | `backtest_release_record.json` is thin on UD172.** - It names FL57 and FL34 under EXEC-FLOW-REFLINE and the user's UD173 words only; the UD172 decisions that cr | `b93727a9` | live | M638 | 0 |
| `check/CHK1210/CHK1210-A5-5` | no look-check or performance guard for the new surfaces.** - AGENTS "EDGE page performance" and PAGE_PERFORMANCE §3 ask for timing and node-identity guards | `9b4018f6` | live | M638 | 0 |
| `check/CHK1210/CHK1210-A5-6` | the Style tab lists a "Reference" row when Reference line is Off.** - On FL07 and FL14 with `ref` off, the Style tab shows "Reference 1px 2px 3px 4px", although | `f4aba6e7` | live | M638 | 0 |

### Terminal: jendela Institutional vs Retail (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M640` | Institutional vs Retail window: resized smaller, its tables are drawn outside the window | `559ab366` | live | M640 | 0 |

### Broker P&L: panah hari besar (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M641` | Big-day arrows never showed for a broker clicked, nor for a group that nets out | `c895321e` | live | M641 | 0 |

### Terminal: peta Foreign x Domestic dan inventory (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M642` | UD188 build defects: map window lost Reset zoom on repaint and kept its first size on resize; refresh icon over a quadrant name; "now" on the points; inventory icon at first; unequal gaps | `7770386c`, `21f8a09f` | live | M642 | 0 |

### Broker P&L: Depth vs size (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M643` | The small Depth vs size card labelled its faint dots (asked for the window only) | `c895321e` | live | M643 | 0 |

### Modul zoom bersama: semua halaman (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M644` | The first view apart from the stretch limits was on the Terminal's panels only; other pages' axes could not widen from the first view; wider axes snapped back or kept fixed labels; an axis click could pick a dot | `21f8a09f` | live | M644 | 0 |

### Fitur: tab workspace EDGE (EXEC-WORKSPACE-TABS) (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M645` | With the tabs, a page opened by a plan raise stayed empty; a press again on a locked tab read nothing | `a7088265` | live | M645 | 0 |
| `errors/M646` | The issuer logo list downloaded again although its content did not change | `a7088265` | live | M646 | 0 |
| `errors/M647` | With the tabs: a Terminal tab without a ticker kept the Backtest page, a sign-in lost the address query, a new tab read tickers unasked | `a7088265` | live | M647 | 0 |
| `errors/M648` | After a browser reload, a Terminal tab other than the active one stays blank for 0.7-2.6 s when it is opened | `690e6ba4` | live | M648 | 0 |

### Fitur: harga live IDX (EXEC-IDX-REDIS-PILOT) (9)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M664` | IDX Redis worker: memory grew about 1 MB per reconnect | `565395dd` | live | M664 | 0 |
| `errors/M665` | IDX Redis pilot: closed state lost after a reconnect, changes without order, a silent pub/sub loss | `565395dd`, `00024232` | live | M665 | 0 |
| `errors/M666` | IDX Redis pilot: a 429 without Retry-After, and a guide pointer moved by the new route (CI red on 8a870fdf) | `02d3f87d` | live | M666 | 0 |
| `errors/M668` | A split, bonus or rights adjustment TradingView makes late leaves two scales in the stored history without a warning (PSSI, BMAS) | `1a5f98b7` | live | M668 | 0 |
| `errors/M667` | The Terminal's live candles join a stored history that is behind, so the missing sessions vanish from the chart (PPGL) | `9e4edac4`, `e603a06c` | live | M667 | 0 |
| `errors/M670` | A new bar that TradingView sends as a one-bar snapshot gets no link, so solution B would refuse almost every new intraday bar | `9bfddace` | live | M670 | 0 |
| `errors/M672` | The Terminal's live candle check failed on every run three days after its data, whatever the code | `9c6c3b2f` | live | M672 | 0 |
| `errors/M674` | CI red on main 31e12954: SCREENER_ONBOARDING.md's line pointers after the merge | `6d96dcad` | live | M674 | 0 |
| `errors/M675` | Terminal: the live badge covered the chart legend | `e2d1d861` | live | M675 | 0 |

### Terminal: panel kanan (crosshair) (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M649` | Institutional vs Retail panel: a hover on the main chart drew nothing on it; the right panels followed only a hover on the main chart itself | `0035ad58` | live | M649 | 0 |
| `errors/M650` | Broker inventory: after the whole broker history arrived, a hover put the main chart crosshair on another day | `0035ad58` | live | M650 | 0 |

### EDGE: waktu muat halaman (shell dan halaman berbingkai) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M651` | Broker P&L, the Leaderboard and Sector Analysis take 1-2.7 s to show their figures | `f7d8777b` | live | M651 | 0 |

### CI: tes halaman dan penunjuk baris (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M652` | CI red on main ae33353c: a page test did not typecheck in CI, a SCREENER_ONBOARDING.md line pointer moved | `6ad19510` | live | M652 | 0 |

### Muat halaman: file shell, petunjuk baca, logo, Corporate Actions, katalog (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M653` | Load audit of the EDGE pages: the shell downloaded whole on every load, serial first reads, logos read from the bucket per request, Corporate Actions read as one 4.9 MB file, the Backtest catalogs downloaded on every open | `077747c4`, `ac0e1baa`, `2be40f19` | live | M653 | 0 |

### Kotak pesan: teks yang diketik sebelum server menerima pertanyaan (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M654` | The message box erased, or sent along, what the user typed between pressing Send and the server's acceptance | `31c6e4c1`, `01861faa` | live | M654 | 0 |

### Tab workspace: tab yang sudah dibuka tidak dimuat ulang saat diklik di strip (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M655` | A workspace tab opened earlier loaded its page again when clicked in the strip, once more than four tabs were open | `933c7edd` | live | M655 | 0 |

### Broker P&L dan Leaderboard: worker tidur saat sepi, bangun saat halaman dibuka (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M656` | The broker-pnl-worker holds about 0.5 GB of memory around the clock while it answers almost no requests | `f49dae76` | live | M656 | 0 |

### Memori Postgres: cache dibuang tiap 30 menit tanpa restart (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M660` | Postgres memory sits at its 2 GB limit for hours after the daily price chain, and the scheduled restart misses it | `f53aa135` | live | M660 | 0 |

### Memori Postgres: restart tidak memotong job yang sedang berjalan (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M443` | The Postgres restart can fall between two statements of a long job | `f53aa135` | live | M443 | 0 |

### Screener: bangun tidur tanpa terbitan campur (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M661` | The Screener refused its first refresh after waking: the price file disagreed with the per-ticker manifests | `1a5d9270` | live | M661 | 0 |

### Notifikasi Telegram saat telegram-monitor tidur (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M662` | The publisher's Telegram notices fail while telegram-monitor sleeps; one notice was lost | `90f2ca93` | live | M662 | 0 |

### Broker P&L dan Leaderboard: worker bangun lebih cepat (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M656-UD207` | A filter asked right after a quiet spell waits longer than the pages' retries (8 x 5 s) while the woken worker loads 34-47 s | `c62ae761`, `414de0cf` | live | M656 | 0 |

### Terminal: panel kanan (smooth, CHART_INTERACTIONS C15) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M673` | Terminal Broker inventory: a double-click on its Y axis did not give the scale back after a drag | `5386da09` | live | M673 | 0 |

### CI dan halaman Backtest (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M701` | CI edge-bff red on main f31f9da9: the Backtest page imported the table module before the storage module | `f7810405` | live | M701 | 0 |

### Terminal (EXEC-TERMINAL-MULTICHART fase 0) (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M681` | Terminal: the countdown stands apart from the price label when the chart is scrolled back | `81691b9c` | live | M681 | 0 |
| `errors/M682` | Terminal: the price axis writes two decimals for 230 stocks whose stored history holds adjusted prices | `81691b9c` | live | M682 | 0 |
| `errors/M679` | Terminal: full screen ends at every timeframe switch and at a reload | `81691b9c` | live | M679 | 0 |
| `errors/M680` | look_check11: the newest-candle checks failed whenever the export held broker data through the newest price day | `81691b9c` | live | M680 | 0 |

### Terminal: panel Broker inventory kosong setelah sumbu Y ditarik (riwayat broker penuh); zoom lama menunjukkan sesi lain (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `M683` | Broker inventory blank after a Y-axis drag once the whole broker history loaded; a kept zoom shifted sessions | `52b2cd1b` | live | M683 | 0 |

### Cek SECTOR-QA-20261214 K1: tabel jendela tetap memakai sesi zoom lama setelah subjek grafik berganti (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-01` | pmR · 1440 light · fixture · medium · verified · skeptic: none | `d2802020` | live | M685 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-02` | window Relative return · 1440 · fixture · medium · verified | `d2802020` | live | M685 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-03` | window Sector · stocks · 1440 · fixture · medium · verified | `d2802020` | live | M685 | 0 |

### Cek SECTOR-QA-20261214 K2: klik titik scatter di jendela mati setelah zoom (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-C-01` | Rotation map and Stock quadrant windows (shared xv.ts scatterChart) · 1440 light · fixture · medium · verified | `d2802020` | live | M686 | 0 |

### Cek SECTOR-QA-20261214 K3: kepala tabel kanan jendela terjepit (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-A-01` | Overview · Cumulative return window · 1440 (also 1152-ish by layout) · light+dark · fixture | `d2802020` | live | M687 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-03` | pmR · 1440 and 1152 light · fixture · medium · verified | `d2802020` | live | M687 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-G-02` | right table heading · rcCard, rotA, pmR, brH, pmM, rotB, pmT · 1152 (rotA, brH, pmT with 5 sectors at 1440) · fixture · medium · verified | `d2802020` | live | M687 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-E-06` | Breadth heatmap table window right stock table · 1440 light/dark · fixture · small · verified | `d2802020` | live | M687 | 0 |

### Cek SECTOR-QA-20261214 K4: tata letak jendela saat ukuran layar berubah (10)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-I-01` | all two-pane windows · 700 to ~1300 px · light/dark · fixture · medium · verified | `d2802020` | live | M688 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-I-02` | all windows · viewport change while open · fixture · small · verified (headless setViewportSize; suspected for a real rotation) | `d2802020` | live | M688 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-G-03` | splitters and window resize · rcCard, rsD, pmM · 1384 shrunk to 900/720 or a corner drag · fixture · medium · verified | `d2802020` | live | M688 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-G-04` | narrow mode · rcCard · 1384 → 600 → 1384 · fixture · medium · verified | `d2802020` | live | M688 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-G-05` | window frame · rcCard, hxCard · 1384×900 · fixture · small · verified | `d2802020` | live | M688 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-G-06` | h-splitter · rcCard · fixture · small · verified | `d2802020` | live | M688 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-G-07` | h-splitter · rcCard · fixture · small · verified | `d2802020` | live | M688 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-C-11` | both windows live resize · fixture · small · suspected | `d2802020` | live | M688 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-05` | window Relative return · 1384, 1152 · fixture · medium · verified | `d2802020` | live | M688 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-12` | pmM right table · 1440 · fixture · small · verified | `d2802020` | live | M688 | 0 |

### Cek SECTOR-QA-20261214 K5: fokus keyboard jatuh ke halaman (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-J-04` | Momentum, Rotation map, Stock momentum quadrant cards (also every data-tip target: rows, tiles, bars) · fixture · medium · verified | `d2802020` | live | M689 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-J-05` | scatter dots (mmCard g.ovx-dot, rotA g.pt, rotC g.dt), market map tile (mkCard .mk-t), rows in windows rsA, pmM, brD · fixture · medium · verified | `d2802020`, `c54f8542` | live | M689 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-J-06` | windowed tables in pmM, pmR, pmS · fixture · medium · verified | `d2802020`, `dd9652df` | live | M689 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-08` | all five windows (rail, Rank change slope rows) · fixture · small · verified (focus loss) | `d2802020` | live | M689 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-G-01` | shared/expand-window.ts · all windows · 1384 light · fixture · medium · verified | `d2802020` | live | M689 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-08` | pmM · keyboard · fixture · small · suspected (confirm by Tab from the rail) | `d2802020` | live | M689 | 0 |

### Cek SECTOR-QA-20261214 K6: label menimpa titik, kotak dan chip sumbu (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-C-02` | Stock momentum quadrant card · 1440/390/360 · light/dark · fixture and production size · medium · verified | `d2802020` | live | M690 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-C-03` | both windows labels · 1440, 390/360 · fixture · small · verified | `d2802020` | live | M690 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-C-04` | Stock quadrant window quadrant names · 390/360 · fixture · small · verified | `d2802020` | live | M690 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-A-03` | Overview · Market map window · 1440 and 390 · light+dark · fixture | `d2802020` | live | M690 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-A-11` | Overview · Momentum window · 1440 · light · fixture | `d2802020` | live | M690 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-11` | pmT scatter (canvas) · 1440 light · fixture · small · verified | `d2802020` | live | M690 | 0 |

### Cek SECTOR-QA-20261214 K7: jendela tidak menyebut return sektor sebagai basket berbobot (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-04` | pmM, pmR, pmS · 1440 · fixture · small · verified (text missing; the gap size may be a fixture artefact) | `d2802020` | live | M691 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-06` | window Relative return (and Sector · stocks) · fixture · medium · verified (missing note; gap size a fixture artefact) | `d2802020` | live | M691 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-H-01` | data · Market map window (mkCard .fwx) left table · 1384 · light · fixture | `d2802020` | live | M691 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-H-02` | data · Relative return window (rsA), Market map window (mkCard), Pair matrix / Pair ratio / Stretched pairs windows · 1384 · light · fixture | `d2802020` | live | M691 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-H-03` | data · Windows with Contribution / Share: rsA, mkCard, pmM, pmR, pmS · 1384 · light · fixture | `d2802020` | live | M691 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-H-04` | data · Market map window table; also rsA/rcCard/pm windows' Weight header · 1384 · light · fixture | `d2802020` | live | M691 | 0 |

### Cek SECTOR-QA-20261214 K9: daftar jendela memotong baris terakhir (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-A-06` | Overview · all four windows' right (stock) table · 1440 · light · fixture | `c54f8542`, `dd9652df` | live | M692 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-05` | all four pm windows · 1440 and 1152 · fixture · small · verified | `c54f8542`, `dd9652df` | live | M692 | 0 |

### Cek SECTOR-QA-20261214 K10: subjudul jendela tidak dipotong di HP (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-I-03` | window header subtitle .xw-s · 360/390 narrow · light/dark · fixture · small · verified | `d2802020` | live | M693 | 0 |

### Cek SECTOR-QA-20261214 K11: kepala kolom matriks terpotong (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-06` | pmM · 1440 · fixture · small · verified | `d2802020` | live | M694 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-I-04` | Sector pair matrix window headers · 360–1920 · fixture · small · verified (= D-06) | `d2802020` | live | M694 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-G-09` | pmM headers · fixture · small · verified (= D-06, I-04) | `d2802020` | live | M694 | 0 |

### Cek SECTOR-QA-20261214 K12: jendela Breadth (5)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-E-02` | Breadth vs price and Stock detail windows, stock table Days · 1440 · fixture · small · verified (fixture) | `d2802020` | live | M695 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-E-03` | Breadth vs price preset period · 1440 · fixture · small · verified | `d2802020` | live | M695 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-E-04` | Breadth vs price right axis · 1440 · fixture · small · verified | `d2802020` | live | M695 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-E-05` | Advancers and decliners window · 1440 dark · fixture · small · verified | `d2802020` | live | M695 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-E-07` | Breadth vs price left sector table · 1440 · fixture · small · verified | `d2802020` | live | M695 | 0 |

### Cek SECTOR-QA-20261214 K13: kartu digambar ulang seluruhnya; 957 baris Breadth (5)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-J-01` | Breadth vs price card (brH) · 1384 light · fixture · medium · verified (3 runs; sandbox CPU relative) | `d2802020`, `c54f8542` | live | M696 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-J-02` | Breadth heatmap table card (brT), Advancers/decliners card (brN) · fixture · small (medium if view changes) · verified | `d2802020`, `c54f8542` | live | M696 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-J-03` | node identity · every card with a pick; worst mmCard, rotA, rotC, tables of rsD, rotB, pmT, pmS, brT; windows pmM, pmR, pmS · fixture · medium (canvas scatters, | `d2802020`, `dd9652df` | live | M696 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-C-10` | both windows legend hover · fixture · small · suspected | `d2802020` | live | M696 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-10` | window Weekly excess · ?perIndustry=35 (105-stock sector) · fixture · small · suspected | `dd9652df` | live | M696 | 0 |

### Cek SECTOR-QA-20261214 K14: tombol Reset menutup nama kuadran (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-C-05` | both windows Reset zoom · 1440 light/dark · fixture · small · verified | `d2802020` | live | M697 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-F-03` | Rotation / Pair matrix / Overview · expand windows of Momentum, Rotation map, Stock momentum quadrant, Pair matrix Beta (xv.ts scatterChart); card Stock momentu | `d2802020` | live | M697 | 0 |

### Cek SECTOR-QA-20261214 K15: tinggi kartu berubah saat zoom, hover atau pilih (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-F-01` | Breadth · Breadth vs price card · 1440 · light/dark · fixture | `d2802020`, `dd9652df` | live | M698 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-F-02` | Overview · Momentum card (scat.ts scatter) · 1440 · light/dark · fixture default size (not at ?perIndustry=35) | `d2802020`, `dd9652df` | live | M698 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-F-04` | Overview · Cumulative return card (charts.ts) · 1440 · light · fixture | `d2802020` | live | M698 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-C-07` | Stock quadrant card selecting a stock · 1440, 390 · fixture · small · verified | `d2802020` | live | M698 | 0 |

### Cek SECTOR-QA-20261214 K16: temuan kecil jendela dan kartu (26)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-01` | windows Relative return, Sector · stocks (shared lineChart; Cumulative return alike) · 1440 light · fixture · medium · verified | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-04` | window Weekly excess return · 1384, 1152 · light/dark · fixture · medium · verified | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-07` | windows Relative return, Sector · stocks · fixture · small · suspected | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-C-06` | Stock quadrant window Esc with a selected stock · 1440 · fixture · small · verified | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-09` | windows Sector · stocks, Relative return legends · fixture · small · suspected | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-11` | windows Sector drill-down, Sector · stocks, Rank change, Weekly excess · fixture · small · verified | `c54f8542` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-13` | window Relative return · 1440 · fixture · small · suspected | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-C-08` | Stock quadrant card axis numbers and chips · 1440 · fixture · small · verified | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-G-10` | multi-sort note and headers · pmS, rsA · fixture · small · verified | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-H-05` | data · windows hxCard, brT, brD, rsA (Financials 10D), rsB · 1384 · light · fixture | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-H-06` | data · Beta and correlation window (pmT), stock table · 1384 · light · fixture | `c54f8542` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-H-07` | data · Pair matrix window stock table ("Corr to other side"), Beta window stock table (beta, corr) · 1384 · light · fixture | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-H-08` | data · windows with "Value 20D avg" column and mk "Tile size: Value traded" · 1384 · light · fixture (simulated basis) | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-H-09` | data · Market map window rail and table · 1384 · light · fixture | `c54f8542` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-A-05` | Overview · Market map window · 1440 · light · fixture | `c54f8542` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-A-02` | Overview · Momentum window · 1440 and 390 · light+dark · fixture | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-A-04` | Overview · Market map window · 1440 · light+dark · fixture | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-A-08` | Overview · Cumulative return window chart · 1440 and 390 · light+dark · fixture | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-C-09` | Stock quadrant window labels of the largest stocks · 1440 · production size · small · verified | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-02` | pmT · 1440 · fixture · small · verified | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-09` | pmT · 1440 · fixture · small · verified | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-E-09` | all five Breadth windows keyboard · 1440 · fixture · small · verified | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-F-05` | Window date charts (Cumulative return, Relative strength stocks) and Rotation map window · 390 touch · light · fixture | `c54f8542` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-F-06` | Scatters (all seven) · 1440 · fixture | `c54f8542` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-I-05` | windows with a stock table (Momentum, Market map, Sector drill-down stocks, Advancers/decliners) · last column "Rp …M/day" · 360–1440 · fixture · small · verifi | `d2802020` | live | M699 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-J-07` | rcCard, mmCard, rsL, brH cards and windows, windows rsA, pmT · fixture · small · suspected (separate canvas hover layers, by design) | `d2802020` | live | M699 | 0 |

### Cek SECTOR-QA-20261214: menunggu keputusan user (UD242: apa yang jendela warisi dari kartunya (urutan, pilihan berwarna, urutan matriks, pasangan, mode)) (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-A-07` | Overview · Sector x horizon window vs its card · 1440 · light · fixture | `8d6da210` | live | M684 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-A-09` | Overview · Cumulative return window vs card · 1440 · light · fixture | `8d6da210` | live | M684 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-07` | pmM · 1440 · fixture · small · verified | `8d6da210` | live | M684 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-10` | pmS · fixture · small · verified | `8d6da210` | live | M684 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-E-01` | Breadth vs price (all five windows start the same way) · 1440 light · fixture · medium · verified | `8d6da210` | live | M684 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-E-11` | Breadth heatmap table and Advancers windows · card state not carried · 1440 · fixture · small · verified | `8d6da210` | live | M684 | 0 |

### Cek SECTOR-QA-20261214: menunggu keputusan user (UD243: urutan jendela tabel saja di HP) (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-E-10` | table-only Breadth windows · 390 light/dark · fixture · small · verified | `8d6da210` | live | M684 | 0 |
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-B-12` | windows Rank change, Weekly excess, Sector drill-down · 390 · fixture · small · suspected | `8d6da210` | live | M684 | 0 |

### Cek SECTOR-QA-20261214: menunggu keputusan user (UD244: cara membandingkan sektor dengan sentuhan) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-D-14` | pmT · 390 · fixture · small · suspected (confirm with touch emulation) | `8d6da210` | live | M684 | 0 |

### Cek SECTOR-QA-20261214: menunggu keputusan user (UD245: satu berhenti Tab per tabel (roving tabindex)) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/SECTOR-QA-20261214/SECTOR-QA-20261214-G-11` | Tab order · every table window · fixture · small · suspected | `8d6da210`, `27600ed6` | live | M684 | 0 |

### Sector Analysis: kolom Sector di lima jendela Breadth tidak bisa diurutkan (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `M700` | The Sector column of the Breadth windows did not sort (rows lacked the shown name) | `8d6da210` | live | M700 | 0 |

### CI dan kerangka EDGE (dialog dan menu) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M611` | The shell lock box did not close on Escape typed while the focus was still in the Terminal frame (flaky visitor test) | `88a76591` | live | M611 | 0 |

### Terminal multi-chart (EXEC-TERMINAL-MULTICHART, lab di beta) (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M702` | Multi-chart Terminal: no Session lines switch for chart 2-4 | `7f41db98` | live | M702 | 0 |
| `errors/M703` | Multi-chart Terminal: charts 2-4 drawn well after chart 1 | `7f41db98` | live | M703 | 0 |
| `errors/M705` | Multi-chart Terminal: four Session lines switches, two on the toolbar; the 4H switch seemed broken | `f042f750` | live | M705 | 0 |
| `errors/M706` | Multi-chart Terminal: the Main badge's white letters glowed | `f042f750` | live | M706 | 0 |

### Scatter halus: zoom dan drag tidak lagi membangun ulang bagian yang tidak berubah (Sector Analysis, Leaderboard, Broker P&L) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `M704` | Scatter glides rebuilt unchanged parts every frame (stutter on a slower machine) | `6d084d4f`, `42363508` | live | M704 | 0 |

### Tabel dengan sort (T9, sembilan halaman) (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M707` | Tables: a second sort column did not move the table | `f042f750` | live | M707 | 0 |
| `errors/M715` | CI red on main 42c6034c: a Screener document pointer and the Leaderboard formulas document did not follow the sort change | `f0b3eb0a` | live | M715 | 0 |

### Market cap: riwayat jumlah saham yang salah sesudah split/bonus (ERRORS M724) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap/A-01` | A single wrong share-count period of 15-50 % (or exactly 50 %) is not rejected, so market cap halves for a quarter after a 2:1 split (ALDO, ASDM, SONA) or a bonus (SGER) | `69c5df5b`, `1681dc33`, `e0ef1023` | live | M724 | 1 |

### CI: suite market-python-sandbox tidak dijalankan (ERRORS M726) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap/A-04` | The Python-folder guard counts market-python-sandbox as run although CI runs only 2 of its 60 test files (the generated_file-marked ones) | `69c5df5b`, `32e2b775`, `1681dc33` | live | M726 | 1 |

### Screener worker: file opsional rusak menahan refresh (ERRORS M719) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap/D-02` | An indexed but invalid optional mcap file fails the whole refresh: the Screener keeps the older snapshot (no new prices) until the publisher is fixed | `69c5df5b`, `2edc3278` | live | M719 | 1 |

### Sector/Screener: alasan pilihan nonaktif hanya di tooltip (MC22 a) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap/E-03` | The reason a disabled 'Value traded' choice gives is only in a title tooltip: not reachable by keyboard or on a phone | `737d3fb9`, `cafb42f7` | live | - | 0 |

### Screener: format angka market cap beda dengan halaman lain (MC22 c) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap/E-05` | The Screener writes a market cap as '4.60T', '63.6T', '317T', '5,131T' (three significant digits), the Sector and Overview as 'Rp 4.60T', 'Rp 317.00T' (shared rp(), two decimals at T) | `737d3fb9` | live | - | 0 |

### Screener worker: file opsional yang gagal dibaca menahan refresh (ERRORS M719 bagian 2) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap-r1/R1-N1` | Optional mcap file: file-level failures (over max_file_bytes, undecodable, sha mismatch, download error) still abandon the whole refresh | `2edc3278` | live | M719 | 0 |

### Screener: field yang ditolak merebut fokus dari field berikutnya (ERRORS M720) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap-r1/R2-N1` | A refused Min takes the focus back, so the Max typed next lands in the Min field | `737d3fb9` | live | M720 | 0 |

### Screener: pembulatan compact() pada nilai seri dan unit xfmt() (ERRORS M721) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap-r1/R2-N2` | compact() shows too many decimals at an exact tie (9.995 of a unit); xfmt() still picks the unit before rounding | `737d3fb9` | live | M721 | 0 |

### Publisher: stempel bergantung pada search_path sesi (ERRORS M717) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap-r1/R3-N1` | Stamp value depends on the session's search_path (regprocedure text) | `7949ba2b` | live | M717 | 0 |

### Publisher: panggilan bertanda kutip dan BEGIN ATOMIC tidak terlihat (ERRORS M717) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap-r1/R3-N2` | Closure misses quoted-identifier calls, dynamic SQL and BEGIN ATOMIC bodies | `7949ba2b`, `2edc3278` | live | M717 | 0 |

### CI: job market-python-sandbox merah di runner non-root (ERRORS M726) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap-r1/R5-N1` | The new CI job market-python-sandbox fails on its first run: 82 errors, PermissionError on /srv/sandbox-tests | `1681dc33` | live | M726 | 0 |

### Market cap: sisa SGER dan kuartal benar yang ikut ditandai (ERRORS M724) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap-r1/R5-N2` | History spike rule leaves SGER's 2022-12-31 and 2023-03-31 quarters (7.4 bn, half the true count) in force and empties the right 2022-09-30 quarter | `1681dc33`, `e0ef1023` | live | M724 | 0 |

### CI: penjaga menerima bentuk -mfoo, --collect-only, || true, echo (ERRORS M726) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap-r1/R5-N3` | The coverage guard still passes some commands that do not run the suite | `1681dc33` | live | M726 | 0 |

### Harga harian: satu nilai kutipan bukan mapping menggagalkan semua market cap hari itu (ERRORS M725) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap-r1/R5-N4` | One non-mapping quote value for one symbol discards the whole day's market step | `1681dc33` | live | M725 | 0 |

### Harga harian: alasan dihitung dua kali untuk riwayat rusak (ERRORS M725) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-mcap-r1/R5-N5` | attach_market_values reasons double count stocks with bad history | `1681dc33` | live | M725 | 0 |

### CI: penunjuk baris SCREENER_ONBOARDING.md (ERRORS M729) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M729` | CI red on main b65aada9: two SCREENER_ONBOARDING.md line pointers did not follow the Screener page edits | `45b1a76f` | bukan kode | M729 | 0 |

### Fitur: indikator lab baru (EXEC-ALPHA-SMI-MTF) (21)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-alpha/A1-01` | Terminal: guides vanished when the first line was hidden or empty | `3c8584b3`, `ad1b5dcf` | live | M732 | 1 |
| `agents_20261215-alpha/A5-02` | Records: the CI time of the registry check | `3c8584b3`, `ad1b5dcf` | live | M714 | 1 |
| `agents_20261215-alpha/A5-04` | SCREENER_ONBOARDING pointers without a symbol | `515f6099`, `ad1b5dcf` | live | M737, M711 | 1 |
| `agents_20261215-alpha/A3-05` | screener-worker: no test of I67's frames | `3c8584b3`, `ad1b5dcf` | live | M749, M730 | 1 |
| `agents_20261215-alpha/A5-04-open` | SCREENER_ONBOARDING lines 410-411 and pointers without symbols | `96f79181`, `ad1b5dcf` | live | M737 | 1 |
| `errors/M738` | Alpha KAMA (I58): the denominator math.sum is a call site of its own in Pine | `96f79181`, `591d975c`, `ad1b5dcf` | live | M738 | 1 |
| `agents_20261215-beta/B1-01` | Built-in ta.crossover is exact on TradingView | `ad1b5dcf` | live | M746 | 0 |
| `agents_20261215-beta/B2-01` | Alpha Volatile decile starts 10 bars late | `ad1b5dcf` | live | M745 | 0 |
| `agents_20261215-beta/B2-02` | Alpha KAMA ta.sma restarts at a hole | `ad1b5dcf` | live | M744 | 0 |
| `agents_20261215-beta/B2-03` | M741 says to the bit; parity floor | - | bukan kode | M741 | 0 |
| `agents_20261215-beta/B3-03` | tflimit.ts header says metric filters are not counted | `ad1b5dcf` | live | M730 | 0 |
| `agents_20261215-beta/B4-01` | Guides vanish with the only line hidden | `ad1b5dcf` | live | M747 | 0 |
| `agents_20261215-beta/B4-02` | Market calendar asked once per page | `ad1b5dcf` | live | M747 | 0 |
| `agents_20261215-beta/B5-01` | Pointers citing prose or a comment | `ad1b5dcf` | live | M748 | 0 |
| `agents_20261215-beta/B5-02` | Prose "line N" references stale | `ad1b5dcf` | live | M748 | 0 |
| `agents_20261215-beta/B5-03` | A symbol-less pointer passes the test | `ad1b5dcf` | live | M748 | 0 |
| `agents_20261215-beta/B5-04` | CI durations missing from the records | - | bukan kode | M714 | 0 |
| `agents_20261215-beta/B5-06` | M714 open part not updated | - | bukan kode | M714 | 0 |
| `agents_20261215-beta/B5-07` | Generator comment still the shift-only rule | `ad1b5dcf` | live | M709 | 0 |
| `agents_20261215-beta/B5-08` | Register and ledger wording | - | bukan kode | - | 0 |
| `errors/M750` | CI red on the session branch f44609ab: the tflimit.ts pointer | `4d919a51` | live | M750 | 0 |

### Terminal live candle (EXEC-FL-UPDATE F6) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M751` | The live price label and its countdown split into two boxes when the countdown has hours | `3115ae10` | live | M751 | 0 |

### Terminal: maximised pane (EXEC-FL-UPDATE, found before its deploy) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M754` | A pane maximised by a double click ended at every timeframe switch | `d5ecdf5d` | live | M754 | 0 |

### Terminal multi-chart: Sync Crosshair (EXEC-FL-UPDATE, found before its deploy) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M755` | Sync Crosshair put the other charts' horizontal line at the bar's close | `d5ecdf5d` | live | M755 | 0 |

### Railway: screener-worker watch paths (EXEC-FL-UPDATE, UD272) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M756` | screener-worker did not watch two files its image copies | `d60e3ef8` | live | M756 | 0 |

### Indikator FL: broker per jenis investor (EXEC-FL-UPDATE), putaran cek agents_20261215-flupdate-r1 (47)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261215-flupdate-r1/A10-01` | Flow Timeline By type pop does not flip or clamp: with box A open it runs far below the viewport, Clear and Done unreachable; the Broker pop beside it flips upw | `e5ddf77f`, `5f95a6bb` | live | M760 | 0 |
| `agents_20261215-flupdate-r1/A10-02` | Box A search field is squashed to 17 px (designed 30) and shows a double focus ring and black text, unlike the Terminal's fields | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A10-03` | Screener typed picker: search box shrunk to 21.5 px (designed 32) inside the 300 px pop | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A10-04` | Box A's F / D / Both segment does not match the dialog's own Top N \| Selected segment (the model in the same dialog) | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A10-05` | Same investor type is called 'Both' in the pickers and 'F+D' in the legend, summary, button and tooltip | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A10-06` | By type uses an ink-filled 'on' look and 'N chosen', while its neighbours show a modified filter as blue value text with the actual values | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A10-07` | The 'Set by "By type"' tooltip on the greyed Broker and Investor filters can never show | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A10-08` | Smaller box A parts differ from the Terminal's own controls (row height, x button, add button, popover, placeholder) | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A10-09` | Screener F / D / Both segment and the group note are hand-rolled instead of the design system's .seg and tokens | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A10-10` | Screener typed rows truncate broker names heavily and show the broker's domicile tag next to F/D/Both | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A2-01` | The Backtest refuses every typed Selected list (AK:F, @inst:F) with UNKNOWN_BROKER, and every bad-list refusal also says UNKNOWN_BROKER without rule or example | `e5ddf77f`, `5f95a6bb` | live | M757 | 0 |
| `agents_20261215-flupdate-r1/A2-02` | The Screener accepts a broker code that does not exist (ZZZZ:F, QQ) and shows 0 and a pass instead of refusing; the Backtest refuses the same code, so the two p | `e5ddf77f`, `5f95a6bb` | live | M757 | 0 |
| `agents_20261215-flupdate-r1/A2-03` | When a typed list is given as a string instead of a list, the refusal in the Screener and the Backtest describes the legacy form (right ["YP","AK"]) and its wro | `e5ddf77f`, `5f95a6bb` | live | M757 | 0 |
| `agents_20261215-flupdate-r1/A3-01` | FL23 / FL52 box A: after the first pick that turns the Auto token into a saved list, every later change in the open dialog is lost (chart keeps the old list, pi | `e5ddf77f`, `5f95a6bb` | live | M763 | 0 |
| `agents_20261215-flupdate-r1/A3-02` | FL23 / FL52 name each line with the raw entry text ('AK:F', 'CC:FD', '@inst:F', '@retail:D') in the legend row and the axis chips, while the pane's list button | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A3-03` | FL57 with Group = Chosen brokers: the legend says 'Foreign' or 'Domestic' (the Investor type row) although a typed list ignores it, and it does not name the lis | `e5ddf77f`, `5f95a6bb`, `37cbb3620` | live | M764 | 0 |
| `agents_20261215-flupdate-r1/A3-04` | FL23 / FL52: a saved group still draws beside the rule's auto-added brokers, and the picker lists the group plus those brokers with no F / D / Both pressed | `e5ddf77f`, `5f95a6bb` | live | M765 | 0 |
| `agents_20261215-flupdate-r1/A4-01` | By type pop is covered by an added asset's Flow Timeline header: Clear and Done unreachable | `e5ddf77f`, `5f95a6bb` | live | M760 | 0 |
| `agents_20261215-flupdate-r1/A4-02` | By type pop does not fit the screen height: Done/Clear fall below the viewport, the Add list runs 300-370px off screen | `e5ddf77f`, `5f95a6bb` | live | M760 | 0 |
| `agents_20261215-flupdate-r1/A4-03` | On a 390px phone the By type pop is not kept inside the screen: its left edge goes to x=-30 / -9 | `e5ddf77f`, `5f95a6bb` | live | M760 | 0 |
| `agents_20261215-flupdate-r1/A4-04` | On a 390px phone the By type button and Reset are off screen and cannot be reached | `e5ddf77f`, `5f95a6bb` | live | M761 | 0 |
| `agents_20261215-flupdate-r1/A5-01` | Box A '+ Add broker' popover is inline and mostly hidden below the dialog body's fold: nested scrolling, list shows 56-92 px | `e5ddf77f`, `5f95a6bb` | live | M760 | 0 |
| `agents_20261215-flupdate-r1/A5-02` | Flow Timeline 'By type' pop runs off the bottom of the window (366 px) and scrolls the page; no max-height | `e5ddf77f`, `5f95a6bb` | live | M760 | 0 |
| `agents_20261215-flupdate-r1/A5-03` | Group row description 'broker group (list not shown)' is cut to '(li...' in box A and in the Screener picker | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A5-04` | Screener broker list: a ticked row grows 29.5 -> 36 px (list jumps) and its name is cut to ~53 px ('Sukad...') | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A5-05` | M751 not stable: the repo's own countdown_box_check fails intermittently (a row starts 7.5 px later, 15M or 1H) | `e5ddf77f`, `5f95a6bb`, `77111821` | live | M762 | 0 |
| `agents_20261215-flupdate-r1/A6-01` | Typing a full broker code and pressing Enter adds a different broker for 29 of 108 codes (search matches names, first alphabetical match wins) | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A6-02` | Flow Timeline 'By type' pop opens downward from the bottom filter bar and is cut off by the screen: the add list, Clear and Done are not reachable | `e5ddf77f`, `5f95a6bb` | live | M760 | 0 |
| `agents_20261215-flupdate-r1/A6-03` | F / D / Both segment and x are 22-24 px high on a touch device (rule 14 asks for 44 px hit area), in the Terminal dialog, the By type pop and the Screener picke | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A6-04` | Screener broker picker: 'Select all' resets the F/D type of brokers already chosen back to Both | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A6-05` | Screener broker picker: after ticking a broker or group with the keyboard (Space) focus drops to the page body, so a keyboard user must Tab from the top of the | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A6-06` | On a phone viewport the By type pop is clipped at the left edge (-30 px) and its button label wraps ('By' / 'type', '1 ch...') | `e5ddf77f`, `5f95a6bb` | live | M761 | 0 |
| `agents_20261215-flupdate-r1/A7-01` | Sync Crosshair: when the pointer leaves chart 1 the other charts keep their crosshair (vertical line, time label and, since M755, a horizontal line with a value | `e5ddf77f`, `5f95a6bb` | live | M759 | 0 |
| `agents_20261215-flupdate-r1/A7-02` | Choosing the Arrow cursor while a chart's horizontal line is put away brings the horizontal line and its price label back | `e5ddf77f`, `5f95a6bb` | live | M759 | 0 |
| `agents_20261215-flupdate-r1/A7-03` | Removing the maximised last indicator leaves the chart in a stuck half state: chart-max class stays on (Flow Timeline hidden, legends hidden), no pane is maximi | `e5ddf77f`, `5f95a6bb` | live | M758 | 0 |
| `agents_20261215-flupdate-r1/A7-04` | Removing a maximised indicator in the middle maximises the next indicator's pane (and keeps it after a reload) | `e5ddf77f`, `5f95a6bb` | live | M758 | 0 |
| `agents_20261215-flupdate-r1/A8-01` | A grey text fragment (like '5,') is drawn on the lower-left of the box, in the countdown row, when the price label is wide (IHSG '5,293.80'); BBRI does not show | `e5ddf77f`, `5f95a6bb`, `77111821` | live | M762 | 0 |
| `agents_20261215-flupdate-r1/A8-02` | The countdown never shows 00:00: it ends at 00:01 and the countdown row vanishes at the candle's end (C18 text says it reaches zero) | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A9-01` | Flow Timeline By type pop runs off the bottom of the viewport; Clear/Done unreachable; the whole app shell is scrolled up | `e5ddf77f`, `5f95a6bb` | live | M760 | 0 |
| `agents_20261215-flupdate-r1/A9-02` | On phones (390, 360) the By type button is off-screen and unreachable (and Investor is cut) | `e5ddf77f`, `5f95a6bb` | live | M761 | 0 |
| `agents_20261215-flupdate-r1/A9-03` | Settings dialog of FL52 (10 lines) and FL23 (7 lines) is taller than a 360x740 phone: Ok/Cancel off-screen; on 390x844 FL52 touches/passes the bottom | `e5ddf77f`, `5f95a6bb` | live | M761 | 0 |
| `agents_20261215-flupdate-r1/A9-04` | '+ Add broker' list in the settings dialog opens below the fold of the dialog body: the list is not visible (only the search field, half cut) | `e5ddf77f`, `5f95a6bb` | live | M760 | 0 |
| `agents_20261215-flupdate-r1/A9-05` | The group explanation 'broker group (list not shown)' is cut off at every width (to 'b...' when the F/D/Both control shows in the Screener picker) | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A9-06` | Screener (360 wide): with a group chosen the broker button 'Institutional-heavy F+D' sticks out of the popover and of the screen | `e5ddf77f`, `5f95a6bb` | live | M768 | 0 |
| `agents_20261215-flupdate-r1/A9-07` | Backtest: the Brokers field for a typed list is a 96px text box at every width, so a typed list cannot be read; the bad list gives no visible message in the win | `e5ddf77f`, `5f95a6bb` | live | M766 | 0 |
| `agents_20261215-flupdate-r1/A9-08` | Multi-chart grid (lab), two charts side by side at 1152 and 1024: the right cell's legend row is cut hard by the cell (no ellipsis) and the OHLC change is hidde | `e5ddf77f`, `5f95a6bb` | live | M767 | 0 |
| `agents_20261215-flupdate-r1/A9-09` | Multi-chart cell: the pane fold chevron covers the last digits of the top axis label ('150.0' shows as '150', '40.0%' as '40.0') | `e5ddf77f`, `5f95a6bb` | live | M767 | 0 |

### Terminal: penjaga status halaman (CI merah di main, EXEC-SYNC-15DES) (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M769` | CI red on main 3fae4d05: the Terminal's page-state guard did not know --mc-w | `24080380` | live | M769 | 0 |
| `errors/M770` | CI red on the session branch: SCREENER_ONBOARDING.md line pointers moved by edits of two main.py files | `08d58a68` | live | M770 | 0 |
| `errors/M772` | CI red on the session branch for the registration notice, and a plan snapshot that depended on test order | `1afda0bf`, `d3838bac` | live | M772 | 0 |

### Tes halaman contoh: tes yang terlewat (skip) terbaca lulus (EXEC-SYNC-15DES) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M774` | Two example-page browser tests red in CI on every push since step 3, unseen because the file was skipped on the author's machine | `fccd4909`, `d6de3ca5` | live | M774 | 0 |

### Terminal multi-chart: kotak terkunci dari chart 2-4 (EXEC-SYNC-15DES) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M775` | A locked item asked for inside chart 2, 3 or 4 never reached EDGE's box | `8020c8fd` | live | M775 | 0 |

### Terminal multi-chart: chart baru meminta kotak upgrade tanpa diminta (EXEC-SYNC-15DES) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M776` | A new chart of the grid asked for the upgrade box by itself when the plan holds no intraday data | `8020c8fd` | live | M776 | 0 |

### Tes: tiruan terminal-api memegang aturan lama (EXEC-SYNC-15DES) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M777` | The test stand-in of terminal-api kept its old intraday rule, so no test saw what a capped plan really gets | `8020c8fd` | live | M777 | 0 |

### CI: penunjuk baris panduan Screener (EXEC-SYNC-15DES) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M778` | CI red on the session branch cd4019f8: the guide pointer to the Terminal's IND_REG after main.ts gained an import line | `3ca35e2a` | live | M778 | 0 |

### CI: tes notifikasi registrasi bergantung jam (EXEC-SYNC-15DES) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M780` | CI red on main 6418e32b: a registration-notice test failed because of the hour it ran at | `7f96b404` | live | M780 | 0 |

### Terminal: tes keadaan halaman (page life) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M781` | the page-life test did not decide --mc-w, the grid's new <html> state | `83496c21` | live | M781 | 0 |

### Jendela Brokers bersama: cincin fokus di kolom cari (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M782` | the shared Brokers window's search field showed the grey keyboard focus ring | `8603bd064` | live | M782 | 0 |

### Terminal: kotak FL51/FL52 di atas jendela (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M787` | the FL51/FL52 indicator boxes drawn over the floating windows | `a7dcbaa8e` | live | M787 | 0 |

### Terminal: cincin fokus biru (Reset zoom, tanda Auto-pick) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M790` | blue keyboard focus rings on the chart's Reset zoom and the Auto-pick marks | `a7dcbaa8e` | live | M790 | 0 |

### Terminal: catatan FL19/FL20 tanpa posisi bersih (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M791` | FL19 and FL20: the legend's no-net-position note never showed | `37cbb3620` | live | M791 | 0 |

### Terminal: label daftar tumbuh 4 + 3 (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M793` | a growing list's token read 4 movers + 3 net sellers, the code picks 3 + 2 | `37cbb3620` | live | M793 | 0 |

### Gerbang look-ahead: parameter dengan when (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M795` | the look-ahead gate varied a 'when' number with its choice off | `68ce81f8a` | live | M795 | 0 |

### Login database terminal: skrip pembuat login (EXEC-SYNC-15DES SY8) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M797` | The terminal logins' script compared a login's reach with a list the groups had outgrown | `6a43a888` | live | M797 | 0 |

### EDGE algo: login publisher dan peran refresher (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M806` | the logins' script would refuse the publisher's login after the EDGE algo migration | `4d785e316` | live | M806 | 0 |

### Terminal: keadaan terbuka dan fokus (UD313, UD314) (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M807` | the open Filters button's blue border on a phone | `62f63198a` | live | M807 | 0 |
| `errors/M808` | the selected swatch's keyboard focus not seen | `62f63198a` | live | M808 | 0 |

### Backtest: angka bawaan Flow sama dengan yang dihitung (UD306, UD308) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M809` | a Backtest Flow card showed 250 while its run computed 59 | `478ca2cf8` | live | M809 | 0 |

### CI: penunjuk baris dan deklarasi Railway (EXEC-SYNC-15DES SY8) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M811` | CI red on main 34d9e667: guide line pointers moved, and a commented service read as declared | `8b864662`, `f9e15272` | live | M811 | 0 |

### Harga live: ticker yang diminta halaman (EXEC-SYNC-15DES) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M814` | The live feed asked for IHSG and added assets the session does not hold | `cfa88f4f` | live | M814 | 0 |

### Uji asap promosi: aturan yang diuji (EXEC-SYNC-15DES) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M816` | Two smoke scripts of the promotion judged the live site by older rules | `d735b7b7` | live | M816 | 0 |

### CI: pemindai build publik dan dataset lab (EXEC-SYNC-15DES) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M818` | The public-build scan read the lab data set live as a leaked item | `b1d785cd` | live | M818 | 0 |

### Terminal: keputusan data 10 menit dan per jam di halaman (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M819` | The Terminal decided the live data by edge.can() on an item key, true for the admin alone | `c7b2fbf5` | live | M819 | 0 |

### EDGE algo: bangun penuh membaca data broker (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M822` | EDGE algo's full build waits on disk reads: Feature 05 stored by date, read per stock | `55893203e`, `047f9c4ee` | live | M822 | 0 |

### EDGE algo: pengecekan angka, data mentah, tampilan (15)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261217-edgealgo-r1/A-01` | ATIC 2018-06-25 stores ret +224.18 (a right issue factor 299.4, terms 1000:298666 at 1) | `a2260806f` | live | M826 | 0 |
| `agents_20261217-edgealgo-r1/A-02` | WGSH 2026-03-31/04-01 −48 % then +97 % without a note (a wrong close) | `a2260806f` | live | M826 | 0 |
| `agents_20261217-edgealgo-r1/A-05` | the migration header and catalog statuses outlived the build (not applied yet, sizes, index rows) | `a2260806f` | live | M827 | 0 |
| `agents_20261217-edgealgo-r1/B-03` | header size estimates stale (1.9 M day rows, 110 k picks, 1.5-3 M members) | `a2260806f` | live | M827 | 0 |
| `agents_20261217-edgealgo-r1/B-04` | the hysteresis test reads ok[-2], not the pick just before, and could pass with no member kept | `a2260806f` | live | M827 | 0 |
| `agents_20261217-edgealgo-r1/B-05` | Column_Catalog NULL rule of price_z10/price_z20 leaves out 100 returns of 120 and SD > 0 | `a2260806f` | live | M827 | 0 |
| `agents_20261217-edgealgo-r1/C-01` | the Flow legend covers the EDGE lines (up to 90 % of Absorbers at 1152x800) | `a2260806f` | live | M825 | 0 |
| `agents_20261217-edgealgo-r1/C-02` | with the EDGE pop open, opening Board/Broker/Investor leaves both open | `a2260806f` | live | M825 | 0 |
| `agents_20261217-edgealgo-r1/C-03` | the legend keeps its value when only the last candle in view moves | `a2260806f` | live | M825 | 0 |
| `agents_20261217-edgealgo-r1/C-04` | the Members window "Follows chart" does not follow the chart | `a2260806f` | live | M825 | 0 |
| `agents_20261217-edgealgo-r1/C-05` | the Members subtitle is cut with "…" at 540-660 px | `a2260806f` | live | M825 | 0 |
| `agents_20261217-edgealgo-r1/C-06` | on a phone a legend name wraps away from its value | `a2260806f` | live | M825 | 0 |
| `agents_20261217-edgealgo-r1/C-07` | 180 px blank under a short Members tab | `a2260806f` | live | M825 | 0 |
| `agents_20261217-edgealgo-r1/C-08` | switch on with no choice: the Default line turns grey, nothing drawn | `a2260806f` | live | M825 | 0 |
| `agents_20261217-edgealgo-r1/C-09` | a gated pick named "chosen … sessions"; the reason's count read as today's | `a2260806f` | live | M825 | 0 |

### edge-bff: build lab halaman dan tahap data set (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M820` | A data set at preview shut every lab build on the beta to all but '*' | `b5383f93` | live | M820 | 0 |

### EDGE: gambar pertama halaman menunggu hak pengguna (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M821` | The Terminal drew MAPI and every panel before it knew the rights, then switched to BBCA with broker data locked | `30e36616` | live | M821 | 0 |

### Terminal: catatan grafik bertumpuk (riwayat dan lencana per jam) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M829` | The history note and the hourly badge drawn over each other at the chart's top right | `c975ff05` | live | M829 | 0 |

### Halaman: tombol terpilih (segmented) di mode gelap (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M858` | Dark theme: the selected segment could not be seen | `5b8740ede` | live | M858 | 0 |

### Sector Analysis: warna sektor dan model klik jendela (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M859` | Sector colours followed position, not the sector; picked stocks took sector colours | `eda4d2258`, `9356e93d3`, `66a77311d` | live | M859 | 0 |

### Tabel dan Terminal: garis batas kolom yang bisa digeser (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M873` | Column border drawn 3 px with a glow | `61f4a63f6`, `304d02806` | live | M873 | 0 |

### Sector Analysis: urutkan tabel pohon dan matriks pasangan (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M853` | Sector tables that could not be sorted | `eda4d2258` | live | M853 | 0 |

### Market Overview: pilihan Sector di Market map (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M854` | The Market map picker offered no sector | `9356e93d3` | live | M854 | 0 |

### Leaderboard: tile 1D/5D/1M dan kepala tabel jendela (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M855` | Leaderboard tiles and window table heads not the design system's | `2ff6d083c` | live | M855 | 0 |

### Sector Analysis: pita abu-abu di kolom terpilih (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M856` | A grey band on the chosen column read as a sort box | `eda4d2258` | live | M856 | 0 |

### Leaderboard: catatan urutan di baris pencarian (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M857` | A sort note on its own line beside an empty slot | `2ff6d083c` | live | M857 | 0 |

### Terminal multi-chart: sinkron Symbol dan Interval (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M860` | Sync Symbol and Interval left the charts apart | `7387b0cad` | live | M860 | 0 |

### Broker P&L: zoom tetap setelah Alt+B (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M861` | An Alt+B pick re-zoomed the charts | `e8a239061` | live | M861 | 0 |

### Terminal: kepala Flow Timeline di lebar laptop (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M862` | Flow Timeline head wrapped apart at laptop widths | `595b73b80`, `12f59430a` | live | M862 | 0 |

### Radar: kepala Candidates di lebar laptop (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M863` | Radar Candidates head wrapped apart at laptop widths | `dbcb6d69f` | live | M863 | 0 |

### Terminal: baris Top N dan board di panel kanan (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M864` | Top N and the board wrapped the board alone | `595b73b80` | live | M864 | 0 |

### Broker P&L: kartu Close and avg cost di 1384-1480 px (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M865` | The cost card hid its list at 1384-1480 px | `dbcb6d69f`, `f02f4e453` | live | M865 | 0 |

### Screener: filter hasil terpotong (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M866` | Screener results filter cut at 1184-1248 px | `dbcb6d69f` | live | M866 | 0 |

### Terminal: legenda di bawah catatan grafik (1H) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M867` | The legend drawn under the chart's notes on 1H | `595b73b80` | live | M867 | 0 |

### Radar: jarak baris kartu pertama (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M868` | Radar Cards touched the Candidates head under All and Fully met | `273d19fe5` | live | M868 | 0 |

### Terminal: jendela Broker inventory (cacat saat dibangun) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M871` | Broker inventory window: six build-time defects | `f11aeb0f5` | live | M871 | 0 |

### Terminal: satu aturan warna garis Domestik (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M872` | Two rules for one Domestic shade | `e6347d7a8` | live | M872 | 0 |

### Terminal: Loaders Show Sellers tanpa garis biaya (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M880` | Loaders with Show Sellers drew no cost lines | `b19638724` | live | M880 | 0 |

### Terminal: catatan legenda FL52 (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M881` | FL52's legend said "No value" where its lines had values | `b19638724`, `36f10d195` | live | M881 | 0 |

### Terminal: legenda Loaders keluar jendela (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M882` | The Loaders legend ran past the window | `36f10d195` | live | M882 | 0 |

### Terminal: langkah look check yang tidak menggeser tampilan (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M883` | look_check11 view-move steps passed without moving the view | `caf23c729`, `3b2348df7`, `2e70d6150` | live | M883 | 0 |

### Terminal: nama slot b10 pada values() (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M884` | values() named slot b10 "b10" | `b19638724` | live | M884 | 0 |

### Terminal: teks badge jendela Broker inventory (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M890` | Window end badges drew grey text | `23baf5cfe`, `04275ce42` | live | M890 | 0 |

### Terminal: teks badge garis putih/gelap menurut kontras (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M891` | Badge text by contrast (UD427 A) | `b981484c9`, `23baf5cfe` | live | M891 | 0 |

### Cek: skrip yang membaca jendela lama (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M892` | Checks read the removed window classes | `f6f540d06` | live | M892 | 0 |

### Corporate Actions: baris terakhir tabel Events (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M895` | Events table last row cut | `3da2bab65`, `773e3b355` | live | M895, M896 | 0 |

### Tabel: scrollbar mendatar dihitung (table-fit) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M897` | listMetrics counts a sideways scrollbar | `773e3b355` | live | M897 | 0 |

### Terminal dan Leaderboard: sama 1:1 dengan mockup yang disetujui (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M899` | The Broker inventory window and the Leaderboard tiles departed from the agreed mockups | `32a6a215f`, `d1e9fcb33` | live | M899 | 0 |

### Dialog alert dan worker (5)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/agents_20261217-alerts/A-01` | VWAP with its registry default anchor Session, as the chart opens it, is offered by the alert dialog and refused by the worker | `9d359818` | live | M908 | 0 |
| `errors/M1026` | Alerts on 35 Flow indicators, ADR and RVOL refused at Save with the chart's default settings | `98241564` | live | M1026 | 0 |
| `errors/M1034` | The alert box cut an indicator's name, its lists scrolled sideways, a word stood twice | `91652bb0`, `aedfff80`, `cbbecbf8` | live | M1034 | 0 |
| `errors/M1035` | An alert opened from an indicator forgot the indicator | `91652bb0`, `aedfff80`, `cbbecbf8` | live | M1035 | 0 |
| `errors/M1036` | Comparisons that mean nothing or are refused at Save; an edited alert said "once a day" | `91652bb0`, `aedfff80`, `cbbecbf8` | live | M1036 | 0 |

### Re-check alert: engine (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/agents_20261218-alerts-r1/E2-07` | The code comment says a position's level ends where it is drawn to; the geometry has no end and the alert keeps reading after the drawn end (T-09 part 2) | `9f841541` | live | M914 | 0 |

### Re-check alert: delivery (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/agents_20261218-alerts-r1/D2-03` | The last bar of every session fires after the Market hours schedule ends, so such an alert is always muted | `a2f87a81`, `f7c6457d` | live | M915 | 1 |
| `check/agents_20261218-alerts-r1/D2-04` | A once alert is spent on a toast or browser notice that nobody saw (no tab open, permission not granted) | `a2f87a81`, `19611c32` | live | M915 | 1 |

### Re-check alert: dialog (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/agents_20261218-alerts-r1/I2-06` | Keyboard focus is lost after every list choice, channel toggle or screen change in the dialog | `6cca8638`, `afcf6a90` | live | M916 | 1 |
| `check/agents_20261218-alerts-r1/I2-09` | The dialog's layout departs from ALERTS_MOCKUP boxes 2-5 in structure and in every shared control | `6cca8638` | live | M916 | 0 |
| `check/agents_20261218-alerts-r1/I2-12` | Alpha signal, state and category choices are plain selects with '— Signals —' rows, not the mockup's list (box 4) | `6cca8638` | live | M916 | 0 |
| `check/agents_20261218-alerts-r1/I2-13` | Smaller differences from the mockup in the dialog body, the toast, the legend menu, the alarm mark and the email | `6cca8638` | live | M916 | 0 |

### Re-check alert: page (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/agents_20261218-alerts-r1/P2-04` | The 60 s refresh and every reload drop the older Log pages the reader opened | `6cca8638`, `f7c6457d` | live | M917 | 1 |
| `check/agents_20261218-alerts-r1/P2-08` | Export CSV ignores the Log search and stops at 10,000 rows without saying | `6cca8638` | live | M917 | 0 |
| `check/agents_20261218-alerts-r1/P2-09` | Duplicate of an alert with a name over 113 characters fails with a field sentence and no way forward | `6cca8638` | live | M917 | 0 |
| `check/agents_20261218-alerts-r1/P2-11` | Remaining departures from ALERTS_PAGE_MOCKUP.html | `6cca8638` | live | M917 | 0 |

### Terminal: dialog alert 1:1 dengan mockup (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M911` | The Terminal's alert dialog was not the agreed mockup (its structure) | `6cca8638` | live | M911 | 0 |

### Tab lab: hak teaser (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M852-3` | Pattern Scan, a lab tab, had no teaser flag that the tab-state test asks of every tab | `a1889131` | live | M852 | 0 |

### Chart pattern: perbaikan (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M928` | Pattern Scan: a heatmap count or a filter at the foot threw the page up | `bb3e296f` | live | M928 | 0 |
| `errors/M929` | Pattern Scan: the chart's zoom and pan not smooth (a new svg and label measurements every glide frame) | `bb3e296f` | live | M929 | 0 |
| `errors/M942` | Pattern Scan: table heads wrapped onto two lines, and a sorted head cut | `a572b048` | live | M942 | 0 |
| `errors/M943` | Pattern Scan: control rows broken apart, a title's button alone on its own line and a group split | `a572b048`, `50ef1580` | live | M943 | 0 |
| `errors/M960` | I68: a pattern's name cut at the plot's edge | `4b3c764a` | live | M960 | 0 |
| `errors/M958` | I68 drew the base of a Drop-Base-Rally or a Rally-Base-Drop as a strip of a few rupiah | `fe7cd63b` | live | M958 | 1 |

### Terminal: panel kanan Watchlist dan Alerts (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M918` | The right Alerts panel compared with a replaced mockup box, and not the agreed right panels | `9f841541` | live | M918 | 0 |

### Sector Analysis: kata "Clicked" di legenda Rank change pada layar sentuh (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M874` | The Sector Rank change legend wrote a mouse word outside tap() | `85d1c5c49`, `2590b713e`, `ca348eb10`, `6f114db6b`, `2439340de`, `21e52fe31`, `9e5914c6b` | live | M874 | 0 |

### Tab workspace: nomor tab unik di semua jendela (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M875` | Workspace tab ids repeated across windows and after a reload | `80085f6fc` | live | M875 | 0 |

### Tab workspace: tab duplikat membawa setelan asalnya (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M876` | A duplicated tab opened on the shared settings | `80085f6fc`, `d5b6a280a` | live | M876 | 0 |

### Terminal multi-chart: susunan tab ditulis saat pertama dibuka (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M877` | A tab with no own ml.grid entry followed the tab written last | `80085f6fc` | live | M877 | 0 |

### Corporate Actions: kepala panel History satu baris (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M885` | History head broke onto two lines | `a1c6c13a5` | live | M885 | 0 |

### Broker P&L: tabel Stocks baris utuh (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M898` | Stocks table cut its last row | `0cdf943c0` | live | M898 | 0 |

### Tes edge-bff sesudah CP53 B, M841, CP56 (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M894` | Five edge-bff tests kept the shape before another execution's change | `6f114db6b`, `2439340de`, `21e52fe31`, `9e5914c6b` | live | M894 | 0 |

### Jendela Broker inventory dan kotak FA5: 1:1 dengan mockup (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M923` | The Broker inventory window and box still departed from the agreed FA5/FA6 mockups after M899 | `6a6c046fa` | live | M923 | 0 |

### Leaderboard: angka ubin terpotong (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M924` | The Leaderboard p1 card's 1D figure was cut to "−Rp 385…" at 1440 px | `6a6c046fa` | live | M924 | 0 |

### Tab kerja Terminal: setelan tab yang masih terbuka (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M930` | More than 8 Terminal tabs open across windows: the oldest open tabs lost their settings | `7439f9b23`, `2af5c3f9e`, `835ff3a1e` | live | M930 | 0 |

### Tab kerja Terminal: salinan saat Duplicate (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M931` | Copies not opened at once took their sources' later settings | `7439f9b23`, `2af5c3f9e`, `835ff3a1e` | live | M931 | 0 |

### Sector Analysis: tabel kartu berakhir di baris utuh (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M935` | Sector Analysis: card tables ended inside a row | `172ce5cdb` | live | M935 | 0 |

### Sector Analysis: kontrol kepala kartu di tepi judul (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M936` | Sector Analysis: a card head's controls alone at the right of a second line | `377e6e0c4` | live | M936 | 0 |

### Broker P&L: tombol pilihan filter tidak terpecah di ponsel (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M937` | Broker P&L: the filter bar's segmented controls broke inside on a phone | `4d40ed11e`, `87c814033` | live | M937 | 0 |

### Broker P&L: daftar cost dan inventory di dalam kartu (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M938` | Broker P&L: the cost and inventory lists past their card; the inventory legend's column pushed its list out | `62bc2bb1a`, `87c814033` | live | M938 | 0 |

### Sector Analysis: satu warna kuadran Weakening (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M939` | Sector Analysis: the Weakening quadrant's hue differed between the Rotation card and its window | `696d43ac4`, `20481c48d` | live | M939 | 0 |

### Alert: mesin (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/agents_20261218-alerts-r2/E-01` | A weekly or monthly bar-close/once/bar alert is lost when the period's last weekday is a holiday (the kept reading never learns the period ended) | `857c6a4c` | live | M951 | 0 |
| `check/agents_20261218-alerts-r2/E-02` | Firings beyond 5,000 waiting for an exchange are dropped silently, and only 500 are handed per exchange (10 s) | `b24197cd` | live | M952 | 0 |
| `check/agents_20261218-alerts-r2/E-04` | A state saved by edge-bff can overwrite the reset state of an alert whose conditions were just edited | `25972daf` | live | M951 | 0 |
| `errors/M996` | An alert's worker state not saved after it was edited soon after its first reading | `9d359818` | live | M996 | 0 |
| `errors/M2069` | An alert of the price against an Anchored line was saved and never rang | `0950e8ac6` | beta | M2069 | 0 |
| `errors/M2070` | The alert engine held the broker data of every stock with a Flow alert all day | `0950e8ac6` | beta | M2070 | 0 |

### Alert: kecepatan dan kesehatan worker (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/agents_20261218-alerts-r2/L-01` | A Redis (or terminal-api) that hangs instead of refusing stretches one cycle to minutes or hours: no alert is read meanwhile, even those that need no live price | `b24197cd` | live | M952 | 0 |
| `check/agents_20261218-alerts-r2/L-02` | A cycle that never finishes, or a worker that stopped reading, is invisible: /health stays ok, slow_cycles stays 0, Telegram says nothing, Railway never restarts it | `b24197cd` | live | M952 | 0 |
| `check/agents_20261218-alerts-r2/L-03` | An alert worker that cannot be read (down, crash loop, wrong URL) is only logged by the health watch, never sent to Telegram | `b24197cd` | live | M952 | 0 |
| `check/agents_20261218-alerts-r2/L-04` | No freshness check of the live bars: if idx-redis-worker stops writing while Redis still answers, /health says the live source is fine and alerts silently read frozen bars | `b24197cd` | live | M952 | 0 |
| `check/agents_20261218-alerts-r2/L-05` | A failing terminal-api is silent and asked again at every 15 s cycle per ticker; the stale published bars are served with no log and no health flag | `b24197cd` | live | M952 | 0 |
| `check/agents_20261218-alerts-r2/L-06` | Waiting firings beyond PENDING_MAX (5000) per site are dropped silently, oldest first | `b24197cd` | live | M952 | 0 |

### Alert: pengiriman (7)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/agents_20261218-alerts-r2/D-01` | A firing the server calls 'sent' but older than 10 minutes never toasts, sounds or notifies in the shell | `f7c6457d` | live | M953 | 0 |
| `check/agents_20261218-alerts-r2/D-02` | A Custom schedule ending at HH:MM mutes the closing bar read seconds after HH:MM (same mechanism as D2-03) | `f7c6457d` | live | M953 | 0 |
| `check/agents_20261218-alerts-r2/D-03` | A Flow alert (and a price-vs-Flow alert's evening check) under the Market hours schedule can never notify | `5eff4f01`, `804d1f15` | live | M953 | 0 |
| `check/agents_20261218-alerts-r2/D-04` | After an edge-bff restart or during a deploy overlap, firings are 'no_page' although the person's tab is open | `19611c32` | live | M953 | 0 |
| `check/agents_20261218-alerts-r2/D-05` | No audio unlock: a tab never clicked after load may play no alert sound | `19611c32` | live | M953 | 0 |
| `check/agents_20261218-alerts-r2/D-06` | Email 'sent' means queued: a once alert with email as its only reaching channel is spent although the email may fail later | `f7c6457d` | live | M953 | 0 |
| `check/agents_20261218-alerts-r2/D-07` | A browser-only alert (toast off) on a focused tab shows nothing but counts as sent and spends a once alert | `ce6e3bef` | live | M953 | 0 |

### Alert: dialog (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/agents_20261218-alerts-r2/I-01` | Focus restore after repaint targets the first condition's control when several conditions exist | `afcf6a90` | live | M955 | 0 |
| `check/agents_20261218-alerts-r2/I-02` | Auto name of a gap alert carries an extra ' · <output>' suffix, not the agreed 'Low Below By 3% SMA (20, close)' | `afcf6a90` | live | M955 | 0 |
| `errors/M995` | A drawing with an alert offers Add alert again on right-click and Alt+A | `9d359818` | live | M995 | 0 |

### Alert: halaman, panel, Screener/Backtest (7)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `check/agents_20261218-alerts-r2/P-01` | Above By / Below By against a Flow line reads yesterday's distance, not today's price against the last published line, on a bar where the line is empty | `dcfb1e71` | live | M951 | 0 |
| `check/agents_20261218-alerts-r2/P-02` | Alerts page refresh keeps Log rows that left the chosen period, and an empty fresh page keeps every old row (Today after midnight WIB) | `f7c6457d` | live | M954 | 0 |
| `check/agents_20261218-alerts-r2/P-03` | A firing is not pushed to the open Alerts page or the Terminal rail: the toast is at once, the Log, the red dot in the rail and the alert's status wait up to 60 s | `f7c6457d` | live | M954 | 0 |
| `check/agents_20261218-alerts-r2/P-04` | The Terminal rail's Log shows at most the newest 200 firings of 30 days with no sign that more exist | `f7c6457d` | live | M954 | 0 |
| `errors/M1002` | The Terminal's Alerts panel stale after the page's own alert changes | `4efefa6c` | live | M1002 | 0 |
| `errors/M1003` | A drawing's alarm mark left at the old height after the price scale settled | `4efefa6c` | live | M1003 | 0 |
| `errors/M1004` | The Alerts page's Mark all read read as plain text | `413070e4` | live | M1004 | 0 |

### Alert: CI (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M956` | CI red on main 0ca09496: the capability count and a comment read as an import | `7c035c7d` | live | M956 | 0 |
| `errors/M957` | CI red on main f0b38993: the Terminal panel foot formatted with toLocaleString | `51dc1a3a` | live | M957 | 0 |
| `errors/M994` | CI red once on main 265964f6: the Backtest timeout test's next job under the same 1-second limit | `b9e097b9` | live | M994 | 0 |
| `errors/M997` | CI red on main 3920f48d: SCREENER_ONBOARDING.md's line pointer into the Screener registry moved by L7 | `52628034` | bukan kode | M997 | 0 |
| `errors/M1000` | The alerts browser check's Alt+A step red since the M995 fix | `4efefa6c` | live | M1000 | 0 |
| `errors/M1005` | CI red on main since fd772493: SCREENER_ONBOARDING.md's pointers into main.py moved by RF41 | `9e69bc4a` | bukan kode | M1005 | 0 |

### Halaman: tombol terpilih di mode gelap (jendela kondisi Backtest) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M980` | A page rule outranked the system's dark selected-segment rule: the Backtest condition window's Entry / Exit invisible in dark | `f397a553e` | live | M980 | 0 |

### Corporate Actions: geser lebar kolom tidak patah-patah (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M972` | Corporate Actions: a column border drag lagged (the whole table laid out several times per pointer move) | `96ba835ba` | live | M972 | 0 |

### Radar: tanda tabel Candidates bisa digeser (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M981` | Radar Candidates table cut at the card's edge with no cue | `8261ecdee`, `2ecaf39f0` | live | M981 | 0 |

### Terminal: panel kanan di Full screen dan panel diperbesar (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M993` | The right panel lost or restored wrongly across Full screen and the maximised pane | `889307a35`, `cfe327aa4` | live | M993 | 0 |

### Terminal: menu di atas garis batas panel (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M963` | The chart's menus lay under the pane borders' resize handles | `78a8c2676` | live | M963 | 0 |

### Radar: judul kolom salinan sejajar (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M967` | The Radar's copied Candidates heads off their columns after a sideways scroll | `08a03a7a1` | live | M967 | 0 |

### Menu kiri: pita terpilih di layar pendek (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M968` | The left menu's selected ribbon a 2 px dash on a short window | `f91d1ff10` | live | M968 | 0 |

### Radar: kepala tabel tidak tembus (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M970` | The Radar's stuck Candidates head let rows show through (UD488 A's first build) | `2ecaf39f0` | live | M970 | 0 |

### Leaderboard: dialog Universe lega (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M973` | The Leaderboard's Universe dialog cut its names and last rows and grew past the window | `87f72171f` | live | M973 | 0 |

### Broker P&L: dialog Universe nama utuh (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M974` | The Broker P&L Universe picker cut long names and its phone lists; scrollbars on the dividers | `87f72171f` | live | M974 | 0 |

### Universe: satu rancangan untuk dua halaman (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M975` | The Universe picker drawn two ways on the Leaderboard and Broker P&L | `87f72171f` | live | M975 | 0 |

### Terminal: memilih periode di chart tanpa tertutup jendela (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M976` | Terminal: a pick of a period on the chart left a pop-out window and other floating surfaces over the chart | `4328dbc3c`, `ff8485348` | live | M976 | 0 |

### Terminal: ikon Search markets di tengah (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M964` | Terminal: Search markets' icon off its box's middle when the box shrinks to it | `078e776d9` | live | M964 | 0 |

### Terminal: nama seri alert garis pane (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M977` | Terminal alert dialog: a pane line's series named with its indicator's whole title (M845's check red since UD457) | `434b0e3a9` | live | M977, M965 | 0 |

### Terminal: cek Reset Flow Timeline di ponsel (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M978` | flupdate_check M761 (phone) no longer matched the page (Reset reachable in its scrolling panel) | `434b0e3a9` | live | M978, M965 | 0 |

### Menu kiri bisa digulir di layar pendek (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M969` | The left menu ran past the bottom of a short window | `78140ccb5` | live | M969 | 0 |

### Alt+T di Terminal untuk trend line (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M982` | Terminal in a tab: Alt+T opened a new tab instead of arming the trend line | `cef4e4e34` | live | M982 | 0 |

### Menu akun satu baris (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M983` | The account menu's items without an icon broke into one word a line | `78140ccb5` | live | M983 | 0 |

### Tes browser yang mengklik menu Terminal (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M984` | Three browser tests broken by the Terminal's hidden menu (RF30) | `28e1749b5` | live | M984 | 0 |

### Terminal: gambar per layout (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M990` | A new Terminal layout showed the drawings of the layout before it | `a8c1591de`, `086552c81`, `363adf84f`, `636216785`, `346f1ef86`, `b6ed1ca7d`, `89f756d93` | live | M990 | 0 |

### Sector: tampilan kuadran jendela sama dengan kartu (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M987` | Sector: the Rotation map window and the windows' quadrant words drawn from their own values, below 4.5:1 | `b3b10013e`, `f22dddd24` | live | M987 | 0 |

### Broker P&L: chart mulai dari harga pertama (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M989` | Broker P&L: the inventory and Close and avg cost charts opened on a stretch with no close | `d47f69132`, `b52a6db97` | live | M989 | 0 |

### Label sumbu harga utuh dan jarak di bawah toolbar (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M998` | Terminal: the top price label cut by or touching the toolbar's border | `168784ca7` | live | M998 | 0 |

### Tema gelap: kartu lebih jelas (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M999` | The dark theme's cards barely stood out from their page, on every page | `4ef766a30` | live | M999 | 0 |

### Terminal: view-change work (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1006` | The 15M chart not smooth in a two-chart layout: work redone on every frame of a pan or zoom, and in parts no one sees | `e417135df`, `72af22ee4` | live | M1006 | 0 |

### Terminal: first paint (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1007` | The Terminal opened with the shipped page's defaults, then changed to the person's settings once the chart was drawn | `e417135df`, `72af22ee4` | live | M1007 | 0 |

### Terminal: grid (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1008` | Chart 1 of a grid ended 8 px inside the chart below it (RF39's gap), the chart frames had no gap | `e417135df`, `72af22ee4` | live | M1008 | 0 |

### Terminal I68: perbaikan (7)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1010` | The I68 browser check red on main since RF28 (its axis checks kept the old 70 % price fit) | `735ad27f` | live | M1010 | 0 |
| `agents_20261226-cp-consistency-r1/E3-1` | I68 help texts still name the removed Base pattern and say 36 types (engine has 32) | `91f917e21` | live | M1438 | 0 |
| `agents_20261226-cp-consistency-r1/E3-2` | Both I68 browser checks fail on HEAD | `91f917e21` | live | M1438 | 0 |
| `agents_20261226-cp-consistency-r1/E3-3` | A not-yet-broken pattern's target reads "Target" in the Terminal and "Target if broken" on Pattern Scan | `60007a0d9` | live | - | 0 |
| `agents_20261226-cp-consistency-r1/E3-4` | The Lower TF mark is on Pattern Scan but nowhere in the Terminal | `60007a0d9` | live | - | 0 |
| `agents_20261226-cp-consistency-r1/E3-5` | Stored scan candles are not covered by the engine identity | `91f917e21` | live | M1440 | 0 |
| `agents_20261226-cp-consistency-r1/E3-6` | CONTRACT.md example event names a type that does not exist ("bull_flag") | `91f917e21` | live | M1440 | 0 |

### Screener and Backtest pages: perbaikan (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1011` | CI red on main: the Screener's bundle test wrote the icons' version as eight digits (RF47 made it 20261219b) | `1c957fe4` | live | M1011 | 0 |

### Terminal: indicator computations (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1012` | The Terminal froze 0.4-0.9 s on 1H, 15M and 5M at a timeframe switch and at every live price change: Chart Patterns scanned the whole history on the main thread | `caabeecca` | live | M1012 | 0 |

### Alerts (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1015` | A click on an alert opened the Terminal on its ticker, not on the layout that holds its drawing | `e9e286d37` | live | M1015 | 1 |

### Teks terpotong (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1016` | Texts and figures cut on seven pages | `6d2fde030`, `533db772b`, `f74f952d2`, `aabde7569` | live | M1016 | 1 |

### Leaderboard, Pattern Scan (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1017` | Nego + Cash tables with uneven column gaps, heads beside their figures, a header button under the tab bar's band | `9354ca89b`, `533db772b` | live | M1017 | 1 |

### Pattern Scan (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1020` | A row's first click opened the chart too close, and its chart jumped where the others glide | `bf23293a8` | live | M1020 | 2 |

### Leaderboard: tab Nego + Cash (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261223-refine-r1/A1-F1` | The Foreign card cuts off Direction (and at 390 Total too) at 1280, 1366, 390 and 360 | `b976dbfb7` | live | M1024 | 0 |
| `agents_20261223-refine-r1/A1-F2` | Uneven gaps in the Foreign card at normal desktop widths | `b976dbfb7` | live | M1024 | 0 |
| `agents_20261223-refine-r1/A1-F4` | D15's sentence cannot be read on a phone in b2 and p4 | `b976dbfb7` | live | M1024 | 0 |
| `agents_20261223-refine-r1/A1-F5` | "Net flow by sector" (p3) bars have no explanation | `b976dbfb7` | live | M1024 | 0 |
| `agents_20261223-refine-r1/A1-F6` | First click on "Foreign net (Off-board)" reorders but the mark does not change | `b976dbfb7` | live | M1024 | 0 |
| `agents_20261223-refine-r1/A1-F8` | Rank 11-20 bars use their own scale | `b976dbfb7` | live | M1024 | 0 |

### Teks terpotong di semua halaman (audit D14) (13)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261223-refine-r1/A2-F1` | Pattern Scan: hover shows one bar while the drawn candle joins several | `1fcdcceab` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A2-F2` | Corporate Actions: Value and Remarks figures are still cut with "…" | `aabde7569` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A2-F3` | Pattern Scan: the Sector select cuts its chosen text (D14's own class) | `aabde7569` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A2-F4` | Pattern Scan: heatmap counts are cut on phones | `aabde7569`, `68c786ecf` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A2-F5` | Backtest "Add a condition": the Add/Added buttons are cut at 1152 | `aabde7569` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A2-F6` | Screener "Add a condition": the Divergence row overlaps itself | `aabde7569` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A2-F7` | Corporate Actions History: figures and date ranges now split across lines | `aabde7569` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A2-F8` | Screener condition card name still cut | `aabde7569` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A2-F10` | Radar on phones: sparklines draw over the text | `aabde7569` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A2-F11` | Backtest: chosen texts are cut | `aabde7569` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A2-F12` | Pattern Scan: the Pattern filter's popover runs below the window | `aabde7569` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A2-F13` | Pattern Scan Detection settings at 390: the close × drops onto its own line under the title. Same on the beta (a2_dlg_beta_390.png) | `aabde7569` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A2-F14` | Terminal alert dialog (D14's dialog) at 390: the source and condition rows are squeezed to 18px and 22px high against 36px for the others; the text is not clipped. Same on the beta (a2_tm_oc_390.png, check/a2/tm3.py) | `ab5665f37` | live | M1025 | 0 |

### Terminal: jendela Broker inventory dan panel kanan (7)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261223-refine-r1/A3-F1` | D3: Ctrl+click does not put the broker in the Broker inventory window when the window already has its own list | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A3-F2` | The two tables stack one above the other below about 1200 px wide, although the window is full screen | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A3-F3` | Moving the full-screen window by its title keeps it full size, so its buttons leave the screen | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A3-F4` | The verification README says Line has no filled area; the build draws one | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A3-F5` | Broker summary window cuts a row above its Total line | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A3-F6` | Ctrl+drag box zoom in the window shows a different value range than the one boxed, and cuts candles | `1fcdcceab`, `ab5665f37` | live | M1021 | 0 |
| `agents_20261223-refine-r1/A3-F7` | Right panel Broker inventory keeps the default value axis when zoomed out or dragged to the past | `1fcdcceab`, `ab5665f37` | live | M1021 | 0 |

### Terminal: kotak Loaders dan Broker Inventory (7)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261223-refine-r1/A4-F1` | A pick made on Daily gives wrong Broker Inventory figures on W and M ("Lines until: End of pick") | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A4-F2` | The picked period's day labels stay on the time axis when the period is scrolled out of view, under other dates | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A4-F3` | Loaders box at its narrowest cuts the "Buy days" column (new) | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A4-F4` | On a short pick the start day's label is covered by the end day's | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A4-F5` | Alt+B does not set the period of the overlay box or its lines | `d7df6bfde` | live | M1028 | 0 |
| `agents_20261223-refine-r1/A4-F6` | Loaders has F1's fault on W and M | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A4-F7` | A Loaders pick wholly after the broker data shows a reversed period | `ab5665f37` | live | M1023 | 0 |

### Terminal: indikator EDGE, pita deviasi, warna candle (7)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261223-refine-r1/A5-F1` | Alerts on Flow price lines are now refused (FL17 Buy VWAP Rolling and the other five band lines) | `6103358f8` | live | M1022 | 0 |
| `agents_20261223-refine-r1/A5-F2` | The indicator legend row's buttons go off screen on hover. This comes from the D14 CSS, not D25, and may also be another checker's area | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A5-F3` | A band line already on a chart shows no fill when Deviation bands are turned on | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A5-F5` | At 360 the Band candles switch pushes the last value of the Bollinger row off screen | `ab5665f37` | live | M1023 | 0 |
| `agents_20261223-refine-r1/A5-F6` | Two of the renamed indicators still show without EDGE | `b91622279` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A5-F8` | Many other Flow alerts are refused on the beta for the same reason as F1: the Terminal sends display params | `6103358f8` | live | M1022 | 0 |
| `agents_20261223-refine-r1/A5-F9` | At 390 and 360 the Bollinger legend row's name has width 0; only its values show. The beta does the same | `ab5665f37` | live | M1023 | 0 |

### Terminal dan Pattern Scan: gerak chart dan pilih gambar (9)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261223-refine-r1/A6-F1` | A press on empty space releases only that surface's selection | `1fcdcceab` | live | M1021 | 0 |
| `agents_20261223-refine-r1/A6-F2` | The trash button removes only part of a box selection | `1fcdcceab` | live | M1021 | 0 |
| `agents_20261223-refine-r1/A6-F3` | One Delete needs three Ctrl+Z | `1fcdcceab` | live | M1021 | 0 |
| `agents_20261223-refine-r1/A6-F4` | Dragging one selected drawing moves only its own surface's drawings | `1fcdcceab` | live | M1021 | 0 |
| `agents_20261223-refine-r1/A6-F6` | The Pattern Scan table got 2-3 times slower on open, filter, search and resize | `1fcdcceab` | live | M1021 | 0 |
| `agents_20261223-refine-r1/A6-F7` | Wheel, pinch and Shift+wheel on the Flow Timeline barely move it | `1fcdcceab` | live | M1021 | 0 |
| `agents_20261223-refine-r1/A6-F8` | Wheeling out past the widest zoom keeps sliding the view | `1fcdcceab` | live | M1021 | 0 |
| `agents_20261223-refine-r1/A6-F9` | Alt+R within about 0.8 s of a box zoom resets the dates but not the price axis | `1fcdcceab` | live | M1021 | 0 |
| `agents_20261223-refine-r1/A6-F10` | Broker P&L "Depth vs size" card fills only half its width | `1fcdcceab` | live | M1021 | 0 |

### Terminal: alert membuka layout (7)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261223-refine-r1/A7-F1` | Opening an alert saves over a multi-chart layout: chart 1 is replaced by the alert's ticker | `abf44c2b9` | live | M1022 | 0 |
| `agents_20261223-refine-r1/A7-F2` | Multi-chart with chart 2 selected: the alert's timeframe goes to chart 2, a different ticker | `abf44c2b9`, `ac5816d86` | live | M1022 | 0 |
| `agents_20261223-refine-r1/A7-F3` | Alert whose layout was deleted, while the open layout has unsaved changes (Autosave off) | `abf44c2b9` | live | M1022 | 0 |
| `agents_20261223-refine-r1/A7-F4` | Alert dialog: indicator and line names are still cut with "…" and have no tooltip (title is empty) | `abf44c2b9` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A7-F5` | Phone 390x844: the alert dialog's source and operator boxes are 18 and 22 px tall instead of 36 | `ab5665f37` | live | M1025 | 0 |
| `agents_20261223-refine-r1/A7-F6` | Not caused by alerts: opening a second Terminal tab while a 2-chart layout is open saves chart 2's timeframe as 1h over the layout (it was D), with no change by the user | `abf44c2b9` | live | M1022 | 0 |
| `errors/M1030` | An alert on a Flow line starting at the first candle in view: the date it keeps, and the dialog's words | `54167fcfb` | live | M1030 | 0 |

### Cek tampilan Terminal (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1001` | look_check11 stopped at the Indicators window for 30 s and said nothing of its missing data | `712b4db0` | bukan kode | M1001 | 0 |

### Dialog alert Terminal (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1027` | The alert dialog's red refusal stayed after the field was corrected | `98241564` | live | M1027 | 0 |

### Tab dan akun (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1029` | After a sign-in the Terminal opens without its saved layout; another device's chart could be saved into one | `74b9daad7` | live | M1029 | 0 |

### Tabel: jarak kolom (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1031` | Uneven gaps between columns in four older tables; Corporate Actions' Status cut | `9f99459c8` | live | M1031 | 0 |

### Terminal: gambar dan sumbu harga (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1032` | A drawing on the Terminal's Line chart at a wrong price, shown and stored | `10f481e14` | live | M1032 | 0 |

### Catatan data pribadi (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1037` | The personal-data records did not name the Telegram alerts | `ad865f94` | bukan kode | M1037 | 0 |

### Pintu aset (crypto) (34)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1038` | A ticker used before by another coin put that coin's prices in the series | `ee26ddf9` | live | M1038 | 0 |
| `errors/M1039` | The daily candle of HTX does not open at 00:00 UTC | `ee26ddf9` | live | M1039 | 0 |
| `errors/M1040` | TradingView lists leveraged tokens and an index as spot pairs | `ee26ddf9` | live | M1040 | 0 |
| `errors/M1041` | Renamed coins were reported as absent from TradingView | `77e5d864` | live | M1041 | 0 |
| `errors/M1042` | A run of the crypto cron with a cutoff inside a day called seven exchanges down | `e88c30a5` | live | M1042 | 0 |
| `errors/M1043` | The crypto loader's tests ran in no CI workflow | `3e2c5c75` | live | M1043 | 0 |
| `errors/M1132` | 57 crypto coins are read from an exchange that hardly trades them | `598b4239`, `f81f8d5e` | live | M1132 | 0 |
| `errors/M1133` | The live crypto worker never asks again for a coin TradingView did not answer | `f8672957` | live | M1133 | 0 |
| `errors/M1130` | Indicators read a very small price as zero: Bollinger bands of a coin at 0.000004 collapse to a flat line | `e50faf15`, `b5106422` | live | M1130 | 0 |
| `errors/M1131` | The first whole publication of the coins published 3 logos of 486 after a trial of 3 | `31b7677a` | live | M1131 | 0 |
| `errors/M979` | Terminal: the Statistics panel's range text cut at its default width | `3703e392`, `f56e031a` | live | M979 | 0 |
| `errors/M1156` | asset-publisher was never scheduled: its railway.json is not read by Railway for a new service | `a704fe8a` | bukan kode | M1156 | 0 |
| `errors/M1151` | The Terminal's search drew its whole list on every keystroke: 157-243 ms at 962 rows | `3703e392` | live | M1151 | 0 |
| `errors/M1152` | A bond's page kept an empty 24 px events rail under its chart | `3703e392` | live | M1152 | 0 |
| `errors/M1153` | Terminal: a new Historical Volatility on D after W annualized with the weekly chart's 52 | `c0aff414a`, `dc52df03c` | live | M1153 | 0 |
| `errors/M1154` | The search's market pills ran under the grouping toggle at 360 and 390 px | `a704fe8a` | live | M1154 | 0 |
| `errors/M1155` | asset-publisher's hourly run ended on one canceled bucket read (RequestCanceled): M263 a second time | `16ced9fe` | live | M1155 | 0 |
| `errors/M1159` | A migration's new foreign key broke asset-redis-worker's test | `29212de35` | bukan kode | M1159 | 0 |
| `errors/M1161` | a coin added to a stock's chart ended the stock's live prices | `257a1467f` | live | M1161 | 0 |
| `errors/M1162` | a coin added to a stock's intraday chart stood seven hours off; at 4H a flat line | `257a1467f` | live | M1162 | 0 |
| `errors/M1163` | the live prices' look check was red for three lines the page had outgrown | `257a1467f` | live | M1163 | 0 |
| `errors/M1165` | a coin priced at 1 and more was written with two decimals | `7a2dc08b3` | live | M1165 | 0 |
| `errors/M1166` | a pair written with its exchange, a coin named by its symbol | `7a2dc08b3` | live | M1166 | 0 |
| `errors/M1167` | a coin's tab in EDGE without its logo | `7a2dc08b3` | live | M1167 | 0 |
| `errors/M1170` | every opening of a Terminal tab waited for one more file from another region | `15c1da92e` | live | M1170 | 0 |
| `errors/M1171` | tabs not shown kept drawing their live prices | `15c1da92e` | live | M1171 | 0 |
| `errors/M1172` | an opening waited now and then for the database's disk | `5460dc6bf` | live | M1172 | 0 |
| `errors/M1173` | a ticker is slow the first time and as slow when it comes back | `a64c25874` | live | M1173 | 0 |
| `errors/M1174` | every change of ticker kept the ended page in memory again | `a64c25874` | live | M1174 | 0 |
| `errors/M1177` | the cleaner of the Postgres memory stopped by another database's hourly cron | `e5f28928a` | live | M1177 | 0 |
| `errors/M1176` | the search of a new tab knew no coin: a copy of the Terminal's | `b21ab356f` | live | M1176 | 0 |
| `errors/M1175` | a coin's tab loses its price and its change from 10 % on | `0629a8e46` | live | M1175 | 0 |
| `errors/M1480` | The live derivatives service could not read a pair named in Chinese letters, and would have stopped for every coin on the first of a month | `43538f5f2` | live | M1480 | 0 |
| `errors/M1497` | A coin's funding rate and liquidations reached back a month only, on every timeframe | `df82476a3` | bukan kode | M1497 | 0 |

### Update broker Stockbit (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M753` | The Stockbit round plans only the last 30 calendar days of price dates and silently skips the oldest days of a longer gap | `edecb9e4` | live | M753 | 0 |
| `errors/M1066` | The Stockbit round stopped on its first date: Stockbit limits the per-symbol broker summary and answers the rest "200" with no data | `04613df97` | live | M1066 | 0 |
| `errors/M1061` | Entity INDEX CHECK_COLLAPSED compares every entity's rows (two full-history fallbacks in one run fail) | `c289102d2` | live | M1061 | 0 |

### Railway config (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M752` | railway.ts left broker-pnl-worker and its cache volume out of its resources list; a config apply would have deleted them | `f37f87a8c`, `fa79c3783` | bukan kode | M752 | 0 |

### Terminal: pembukaan halaman (UD600, UD601) (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1080` | The Terminal opened on parts of a view the person had closed, then changed to the kept view | `d34c5a0bc`, `d6a50e529`, `c64cd592f`, `9530e2d82` | live | M1080 | 0 |
| `errors/M1081` | Opening the Terminal failed or waited 2 to 4 seconds while the database was busy | `708e127ad`, `f09f9f089` | live | M1081 | 0 |

### Shell: alamat dan tab (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1084` | EDGE opened at the site's own address showed an empty page until another menu item was pressed | `6d28a0ecf` | live | M1084 | 0 |

### CI dan dokumen (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1085` | Three CI runs red on main: a browser test read without the browser library, a document's line pointers, a test of the lab documents' first reads | `1e0989364`, `23360d703` | live | M1085 | 0 |

### Terminal: ganti ticker (UD604) (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1086` | Another ticker in the Terminal shows its candles later than before the deploy of 2026-12-24 | `29c58b299` | live | M1086 | 0 |
| `errors/M1091` | The Terminal's memory grew at every timeframe switch and was never given back | `b92721740` | live | M1091 | 0 |
| `errors/M1093` | EDGE's own controls over the Terminal stopped after a ticker or timeframe switch | `4f9e87bf4` | live | M1093 | 0 |

### Screener: pratinjau (UD605) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1087` | The Screener's chart is empty for a quarter of a second at every row picked | `553fa730e` | live | M1087 | 0 |

### Leaderboard: tab (UD607) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1088` | The Leaderboard's tabs wait 0.4 s for their file at the first press | `a707475fb` | live | M1088 | 0 |

### Corporate Actions: tabel (UD607) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1089` | Corporate Actions: a longer period takes 0.35-0.60 s, over the 0.25 s budget | `2f9ee837c` | live | M1089 | 0 |

### Terminal: multi-chart (UD604) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1090` | In the multi-chart Terminal, after a timeframe switch of chart 1 the grid no longer noticed a window opened in chart 2 | `29c58b299` | live | M1090 | 0 |

### Terminal: zoom dan kelancaran (D27-D30) (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1094` | The Terminal forgets the zoom | `482be09ed` | live | M1094 | 0 |
| `errors/M1095` | A drag of the chart does a third of its work for two unchanged legends | `482be09ed` | live | M1095 | 0 |

### Semua halaman: pengaturan yang ikut akun (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1096` | A setting changed in the last second before a tab closes is lost | `482be09ed` | live | M1096 | 0 |

### Cek 24 Des: Kecepatan semua halaman (5)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261224-all-r1/A1-F1` | Terminal: with drawings on the chart, every pointer move copies the whole candle series many times | `19deaaa68` | live | M1109 | 0 |
| `agents_20261224-all-r1/A1-F2` | Entering or leaving a Terminal tab re-lays out every kept page, hidden ones too | `19deaaa68` | live | M1109 | 0 |
| `agents_20261224-all-r1/A1-F3` | Corporate Actions: sort and first drawing hold the page | `19deaaa68` | live | M1109 | 0 |
| `agents_20261224-all-r1/A1-F5` | Alerts: the "Broker data to <date>" pill never shows; a 404 on every opening | `19deaaa68` | live | M1106 | 0 |
| `agents_20261224-all-r1/A1-F6` | Pattern Scan: scrolling the list drops frames | `19deaaa68` | live | M1109 | 0 |

### Cek 24 Des: Terminal: chart, pencarian dan zoom (14)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261224-all-r1/A2-F1` | Ticker search: a full ticker plus Enter opens another stock | `19deaaa68` | live | M1108 | 0 |
| `agents_20261224-all-r1/A2-F2` | Phone: price legend covers the whole chart and cannot be folded | `19deaaa68` | live | M1103 | 0 |
| `agents_20261224-all-r1/A2-F3` | Return mode: hand-set price axis is saved but not restored | `19deaaa68` | live | M1108 | 0 |
| `agents_20261224-all-r1/A2-F4` | Broker Inventory legend shows a reversed period | `19deaaa68` | live | M1102 | 0 |
| `agents_20261224-all-r1/A2-F5` | Vertical lines outside the view leave their date pills on the date axis | `19deaaa68` | live | M1108 | 0 |
| `agents_20261224-all-r1/A2-F6` | Chart pattern "Target" pill cut by the price axis | `19deaaa68` | live | M1108 | 0 |
| `agents_20261224-all-r1/A2-F7` | Two-chart grid: an indicator pane loses its name, values run into the axis | `19deaaa68` | live | M1103 | 0 |
| `agents_20261224-all-r1/A2-F8` | Kept view is a candle count, so it reopens differently after a panel is opened | `19deaaa68` | live | M1108 | 0 |
| `agents_20261224-all-r1/A2-F9` | Phone: "Delayed 10 min · updated HH:MM WIB" drawn over the date axis labels | `19deaaa68` | live | M1108 | 0 |
| `agents_20261224-all-r1/A2-F10` | Search shows "Undefined" as the sector of indices (IHSG, IDXSMCCOM). s31_ihsg.png | `19deaaa68` | live | M1108 | 0 |
| `errors/M1115` | A Terminal that leaves after a sign-out could write the last account's zoom back | `743875565` | live | M1115 | 0 |
| `errors/M1119` | An alert's chart lost its layout or its timeframe | `2c2f31bba` | live | M1119 | 0 |
| `errors/M1120` | A setting whose write got no answer was never sent again | `2c2f31bba` | live | M1120 | 0 |
| `errors/M1121` | The edge-bff tests ended by the time limit of their CI job | `2c2f31bba` | live | M1121 | 0 |

### Cek 24 Des: Terminal: angka, peristiwa dan statistik (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261224-all-r1/A3-F2` | A future dividend is drawn on the last candle | `19deaaa68` | live | M1098 | 0 |
| `agents_20261224-all-r1/A3-F3` | Statistics, Seasonality "Monthly" on a weekly chart is not calendar-month return | `19deaaa68` | live | M1098 | 0 |
| `agents_20261224-all-r1/A3-F4` | known D22 / M668: PRDA split 1:5 (ex 18 Dec 2026) is not applied to price history. The chart shows 3,060 (17 Dec) then 710/590 (18 Dec), about -81%, with no warning; brok | `b7448e94d` | live | M668 | 0 |
| `agents_20261224-all-r1/A3-F5` | Seasonality shows "+0.0%" for months with no data | `19deaaa68` | live | M1098 | 0 |
| `agents_20261224-all-r1/A3-F6` | "Delayed 10 min · updated HH:MM WIB" shows the page's load time, not the data's time | `19deaaa68` | live | M1098 | 0 |
| `agents_20261224-all-r1/A3-F7` | On a weekly chart the Statistics tooltips still say "20-session annualized" and "20-day average" (also "sessions" for median, mean, count), while the headings say week. E | `19deaaa68` | live | M1098 | 0 |

### Cek 24 Des: Terminal: indikator (8)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261224-all-r1/A4-F1` | "Net buy (cumulative)" flattens every Broker Inventory FL52 line | `19deaaa68` | live | M1102 | 0 |
| `agents_20261224-all-r1/A4-F2` | FL52 box "5D" on intraday charts is one session | `19deaaa68` | live | M1102 | 0 |
| `agents_20261224-all-r1/A4-F3` | Loaders FL51 on IHSG compares an all-stock share price with index points | `19deaaa68` | live | M1102 | 0 |
| `agents_20261224-all-r1/A4-F4` | Phone 390: pane legends lose the indicator name | `19deaaa68` | live | M1103 | 0 |
| `agents_20261224-all-r1/A4-F5` | Phone 390: the saved 9-indicator layout buries the chart under legends | `19deaaa68` | live | M1103 | 0 |
| `agents_20261224-all-r1/A4-F6` | "Net buy (cumulative)" changes with the timeframe and does not say from when | `19deaaa68` | live | M1102 | 0 |
| `agents_20261224-all-r1/A4-F7` | A start date before the chart's first candle is shown but not used | `19deaaa68` | live | M1102 | 0 |
| `agents_20261224-all-r1/A4-F9` | Start after the last day gives a reversed range: "from 28 Dec 2026, to 23 Dec 2026" | `19deaaa68` | live | M1102 | 0 |

### Cek 24 Des: Leaderboard (11)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261224-all-r1/A5-F1` | Default two-column orders are rank sums, not the order the words promise | `19deaaa68` | live | M1097 | 0 |
| `agents_20261224-all-r1/A5-F2` | A buy/sell ratio of 0 breaks the "Sell > buy" bars | `19deaaa68` | live | M1097 | 0 |
| `agents_20261224-all-r1/A5-F3` | One stock that did not trade blanks a sector's "÷ value" | `19deaaa68` | live | M1097 | 0 |
| `agents_20261224-all-r1/A5-F4` | "Net buy days" date labels overprint at 390px | `19deaaa68` | live | M1097 | 0 |
| `agents_20261224-all-r1/A5-F5` | Two sectors read the same at 390px | `19deaaa68` | live | M1097 | 0 |
| `agents_20261224-all-r1/A5-F6` | "Consistency vs strength": the BNGA dot label prints over "Steady selling" (1440 and 390). p5card.png | `19deaaa68` | live | M1097 | 0 |
| `agents_20261224-all-r1/A5-F7` | Nego value axes carry "+" on unsigned values ("+60T" per session, "+150B" in stock detail), as if a net flow. n_b1.png, n_b5.png. Format: leaderboard/src/fmt.ts:20 rpAxis | `19deaaa68` | live | M1097 | 0 |
| `agents_20261224-all-r1/A5-F8` | Nego + Cash: a broker filter counts other brokers' trades as the chosen brokers' | `19deaaa68` | live | M1097 | 0 |
| `agents_20261224-all-r1/A5-F9` | Universe "IHSG" drops large stocks | `b7448e94d` | live | M1113 | 0 |
| `agents_20261224-all-r1/A5-F10` | Sector rotation on Custom names the wrong dates for the earlier window | `19deaaa68` | live | M1097 | 0 |
| `agents_20261224-all-r1/A5-F11` | Ranked windows head the measure "Value" | `19deaaa68` | live | M1097 | 0 |

### Cek 24 Des: Broker P&L (7)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261224-all-r1/A6-F1` | PRDA's unadjusted split shows as a real loss | `b7448e94d` | live | M668 | 0 |
| `agents_20261224-all-r1/A6-F2` | Scatter draws small figures at Rp 100M | `19deaaa68` | live | M1100 | 0 |
| `agents_20261224-all-r1/A6-F3` | Scatter x axis is Depth but is named like the table's "Close vs cost" | `19deaaa68` | live | M1100 | 0 |
| `agents_20261224-all-r1/A6-F4` | Stock window table cuts its last column | `19deaaa68` | live | M1100 | 0 |
| `agents_20261224-all-r1/A6-F5` | "brokers" counts broker-sides | `19deaaa68` | live | M1100 | 0 |
| `agents_20261224-all-r1/A6-F6` | "Who holds the inventory" leaves out brokers that sold out before the period end | `19deaaa68` | live | M1100 | 0 |
| `agents_20261224-all-r1/A6-F7` | A Custom period shows no year | `19deaaa68` | live | M1100 | 0 |

### Cek 24 Des: Market Overview dan Sector Analysis (8)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261224-all-r1/A7-F1` | Overview "1M" and "5D" returns of suspended stocks cover months, and head Top Movers | `3978a9560` | live | M1110 | 0 |
| `agents_20261224-all-r1/A7-F2` | known D22: PRDA's 1:5 split (ex 18 Dec) is not adjusted | `b7448e94d` | live | M668 | 0 |
| `agents_20261224-all-r1/A7-F3` | Rank change window gives a rank and a change to stocks with no return | `19deaaa68` | live | M1099 | 0 |
| `agents_20261224-all-r1/A7-F4` | PRDA market cap on 18 Dec is 25 times too small | `b7448e94d` | live | M1111 | 0 |
| `agents_20261224-all-r1/A7-F5` | "Foreign net" card says "Net buy · Regular" over -Rp 153.4B (a net sale) | `19deaaa68` | live | M1099 | 0 |
| `agents_20261224-all-r1/A7-F6` | Rotation map footer starts a line with a stray separator: "· names not shown: point at a dot" | `19deaaa68` | live | M1099 | 0 |
| `errors/M1117` | A history pulled again after a split did not reach the sector figures | `b7448e94d` | live | M1117 | 0 |
| `errors/M1118` | The Overview and Sector Analysis kept the old prices of five stocks after their splits were pulled again | `5d9f85a75` | live | M1118 | 0 |

### Cek 24 Des: Radar, Watchlist dan Pattern Scan (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261224-all-r1/A8-F1` | A failed multi-add says "No new stock added" | `19deaaa68` | live | M1104 | 0 |
| `agents_20261224-all-r1/A8-F2` | Funds/ETFs set the Radar's Broad and Liquid cuts | `b7448e94d` | live | M1112 | 0 |
| `agents_20261224-all-r1/A8-F5` | Radar universe does not narrow "Stocks found per day" or card sparklines | `19deaaa68` | live | M1105 | 0 |
| `agents_20261224-all-r1/A8-F7` | With a past result date, later bars cannot be selected | `19deaaa68` | live | M1105 | 0 |
| `agents_20261224-all-r1/A8-F8` | "Alt+A" is invisible on Add ticker in dark theme | `19deaaa68` | live | M1104 | 0 |
| `agents_20261224-all-r1/A8-F9` | "stayed · avg 0.0 days" when nothing stayed (LQ45, S1). radar/src/app.ts:524 | `19deaaa68` | live | M1105 | 0 |

### Cek 24 Des: Backtest dan Screener (10)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261224-all-r1/A9-F1` | Daily-returns histogram silently drops flat days | `19deaaa68` | live | M1107 | 0 |
| `agents_20261224-all-r1/A9-F2` | Deflated Sharpe shows the lenient figure | `19deaaa68` | live | M1107 | 0 |
| `agents_20261224-all-r1/A9-F3` | No out-of-sample trades shown as zero results | `19deaaa68` | live | M1107 | 0 |
| `agents_20261224-all-r1/A9-F4` | Two-indicator conditions omit the second length | `19deaaa68` | live | M1107 | 0 |
| `agents_20261224-all-r1/A9-F5` | Dark theme: strategy line nearly invisible | `19deaaa68` | live | M1107 | 0 |
| `agents_20261224-all-r1/A9-F6` | Shipped Minervini preset shows internal "state" | `19deaaa68` | live | M1107 | 0 |
| `agents_20261224-all-r1/A9-F7` | Flow cards name unused or omit used settings | `19deaaa68` | live | M1107 | 0 |
| `agents_20261224-all-r1/A9-F8` | Removed column stays as a ghost sort key | `19deaaa68` | live | M1107 | 0 |
| `agents_20261224-all-r1/A9-F9` | Screener footer clipped | `19deaaa68` | live | M1107 | 0 |
| `agents_20261224-all-r1/A9-F10` | "Return per trade" y axis reads 0,1,1,2,2 (results/svg.ts:44). Run note says "1 variants" | `19deaaa68` | live | M1107 | 0 |

### Cek 24 Des: Alerts, tab dan alamat halaman (5)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261224-all-r1/A10-F1` | An indicator added in one Terminal tab is erased by the next change in another Terminal tab | `19deaaa68` | live | M1101 | 0 |
| `agents_20261224-all-r1/A10-F2` | The Alerts page never shows "Broker data to <date>"; its request is refused with 404 | `19deaaa68` | live | M1106 | 0 |
| `agents_20261224-all-r1/A10-F3` | Alert message and email print figures of 10 billion or more in scientific notation | `19deaaa68` | live | M1106 | 0 |
| `agents_20261224-all-r1/A10-F4` | A direct address with an unknown or lowercase ticker opens a different stock without saying so | `19deaaa68` | live | M1106 | 0 |
| `agents_20261224-all-r1/A10-F5` | An unknown address (/nothing_here, /terminal/extra) shows the raw JSON {"error":{"code":"NOT_FOUND",...}} instead of a page with a way back. addr.py | `19deaaa68` | live | M1106 | 0 |

### Contoh tampilan Screener (mockup, belum di aplikasi) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1067` | Screener mockup: two windows redrawn by hand were not the page's own, and the results table's gaps were uneven | `ba6e395f7` | live | M1067 | 0 |

### Screener worker: terbangun oleh deploy beta (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1122` | A deploy of the beta wakes the screener-worker without anyone using the Screener | `79978a4ab` | live | M1122 | 0 |

### Terminal: daftar indikator dan Add broker (UD649, UD651) (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1143` | The Terminal's indicator legend took the chart: 30 px a row on a white band, a hidden indicator keeping its figures | `ef860d8cc`, `289e93928` | live | M1143 | 0 |
| `errors/M1149` | A pale box over the bars of an indicator's own pane | `289e93928` | live | M1149 | 0 |
| `errors/M1150` | Every indicator opened flat in the lower half of its own pane, and pointing at its title moved its bars | `643cdbc99` | live | M1150 | 0 |

### Catatan dan CI (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1144` | The Screener guide's pointer into edge-bff/app/main.py went stale with the edit of 693c8a822 | `d256837fc` | live | M1144 | 0 |

### Halaman: data berangkat saat klik (UD647) (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1145` | A read the shell sent with the click and the page did not ask stayed answered and unread for 20 s | `068e9c543` | live | M1145 | 0 |
| `errors/M1146` | The ring over a starting page stayed over a page that had drawn (Corporate Actions, up to 0.5 s) | `068e9c543`, `745bebb6a` | live | M1146 | 0 |
| `errors/M1147` | A made-up host in every page's bundle: the CI job edge-bff-pages red on ab3dc8c88 | `0cfe23f2c` | live | M1147 | 0 |
| `errors/M1148` | A Screener test timed the caller's leaving by the clock: the CI job edge-bff (2/2) red on 67cbeefb0 | `e904d242c` | live | M1148 | 0 |

### Cek 25 Des: Umum (Screener, Backtest, rumus, akses, regresi) (27)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261225-tf-r1/A3-F1` | A weekly or monthly candle that contains a split gives a false Price Gap, and that false candle stays in the 20-candle value for 20 weeks or months. P… | `c0aff414a`, `35ef76c39` | live | M1401 | 0 |
| `agents_20261225-tf-r1/A1-F1` | When the broker data has a session the trade flow table does not have yet, all five Trade Flow indicators give no value for every stock: 0 matches, wh… | `35ef76c39` | live | M1403 | 0 |
| `agents_20261225-tf-r1/A2-F1` | A run or preview with an FL58-FL62 condition is accepted for sessions the trade flow does not cover. On those days the condition is silently off: no r… | `35ef76c39` | live | M1403 | 0 |
| `agents_20261225-tf-r1/A2-F3` | On a session with trade flow but no broker row for the stock, FL58-FL62 have no value in the Backtest. The run also downloads the broker files it does… | `35ef76c39` | live | M1403 | 0 |
| `agents_20261225-tf-r1/A1-F2` | Unexplained Move at the Screener's own default (5 / 55) differs from the Terminal at 5 / 55 on every stock compared (11 of 11). Over 769 stocks with 6… | `35ef76c39`, `a081b6aa8` | live | M1404 | 0 |
| `agents_20261225-tf-r1/A1-F3` | (a) A Slow condition over more than 60 sessions is accepted and gives nothing: slow_window 61 or 250, or a percentile of Slow over 41 or 55 sessions,… | `35ef76c39`, `a081b6aa8` | live | M1404 | 0 |
| `agents_20261225-tf-r1/A1-F4` | All seven Reference line conditions of Unexplained Move are "not offered" and stay so when Baseline sessions is lowered to 30, although the worker run… | `35ef76c39`, `a081b6aa8` | live | M1404 | 0 |
| `agents_20261225-tf-r1/A1-F5` | Trade Flow conditions are described as broker data: the preview says "Broker data of 2026-12-23", the limit message "60 sessions of broker data", the… | `0a8098665` | live | M1404 | 0 |
| `agents_20261225-tf-r1/A1-F6` | At 360 px the page scrolls sideways after a run: scrollWidth 388 against 360; the "Show preview" button ends at 388 px. Same with RSI and Top Brokers,… | `0a8098665` | live | M1404 | 0 |
| `agents_20261225-tf-r1/A5-F1` | When the trade_flow request is refused (429) or the network drops it once, the legend says "No trade flow data for this ticker", which is untrue (BBRI… | `c0aff414a` | live | M1406 | 0 |
| `agents_20261225-tf-r1/A5-F2` | With a Trade Flow indicator on the chart every timeframe change asks /bundle for trade_flow again for the same ticker, although PAGE_LOAD_ARCHITECTURE… | `0a8098665` | live | M1406 | 0 |
| `agents_20261225-tf-r1/A3-F4` | Unexplained Move on the monthly chart at its defaults never has a value (it needs 65 months, the data holds 40), and the legend says "No value: nothin… | `c0aff414a`, `854b2477d` | live | M1407 | 0 |
| `agents_20261225-tf-r1/A3-F3` | When the value equals its average exactly, the candle can still be marked above (or below) the average. GOTO, FL60 default with Average 20: value 0 an… | `c0aff414a` | live | M1413 | 0 |
| `agents_20261225-tf-r1/A3-F2` | After ONE session without a trade count, FL62 has no value on every later candle, for good, not only on the windows that read that session. Latent tod… | `c0aff414a` | live | M1414 | 0 |
| `agents_20261225-tf-r1/A4-F1` | The alert-worker code on main accepts an alert on FL58-FL62 sent directly, although every output of the five has the alert kind 'none'. Such an alert… | `35ef76c39` | live | M1415 | 0 |
| `agents_20261225-tf-r1/A4-F2` | The alerts API does not check whether the account holds the indicator: a Paid account on the live path creates an alert on a lab indicator (FL58, FL55… | `35ef76c39` | live | M1415 | 0 |
| `agents_20261225-tf-r1/A4-F8` | Two tests of tests/test_terminal_access.py failed twice on this loaded machine and all 20 pass with the start-up warm-up held back: they are timing de… | `0a8098665` | live | M1415 | 0 |
| `agents_20261225-tf-r1/A2-F2` | A run whose only Flow condition is a trade flow indicator is given the broker-lot warnings FLOW_BASIS_CHANGE and FLOW_LOTS_RESTATED, and its trades th… | `0a8098665` | live | M1418 | 0 |
| `agents_20261225-tf-r1/A2-F4` | The five are in the gate with every parameter, but four parts are thinner than AGENTS.md states: (1) flow-grammar.test.ts varies the Reference line nu… | `0a8098665`, `88cf47529` | live | M1418 | 0 |
| `agents_20261225-tf-r1/A2-F6` | scripts/screener/check_backtest_untouched.test.mjs fails 1 of 11: test 4, "a release stays within its ids". No workflow runs this file, so the red is… | `0a8098665` | live | M1418 | 0 |
| `agents_20261225-tf-r1/A3-F6` | The document is behind the registry in four places: (a) the reference line is on "28 today", the registry has it on 33; (b) FL53-FL57 have no row in i… | `0a8098665` | live | M1419 | 0 |
| `agents_20261225-tf-r1/A3-F7` | Three conventions are not written: (a) FL61 counts a candle without trade flow inside its windows as x = 0 with its real price change, while the share… | `0a8098665` | live | M1419 | 0 |
| `agents_20261225-tf-r1/A5-F3` | The execution still says nothing is deployed, after everything was: (a) heading "go menyiapkan di branch ... migrasi, load data dan setiap deploy menu… | `0a8098665` | live | M1419 | 0 |
| `agents_20261225-tf-r1/A5-F4` | Three more sentences are out of date: BACKTEST_END_TO_END.md:92 "nothing is published before migration 20261224_100 is applied" (it is applied and pub… | `0a8098665` | live | M1419 | 0 |
| `agents_20261225-tf-r1/A5-F7` | Two headings carry the id M412 (lines 5997 and 6025), the same subject; older than this release. | `0a8098665` | live | M1419 | 0 |
| `errors/M1420` | A Screener refusal that is not drawn, a settings note under its field's border | `0a8098665` | live | M1420 | 0 |
| `errors/M1421` | CI red: a shared test fixture changed without its other readers | `761ada2c3` | live | M1421 | 0 |

### Cek 25 Des: Trade Flow (24)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261225-tf-r1/C1-F2` | A weekly or monthly candle that holds a share split mixes two share bases: PRDA (1:5 on 2026-12-18) week 51 gives a candle gap of -8.22% where one bas… | `c0aff414a`, `35ef76c39` | live | M1401 | 0 |
| `agents_20261225-tf-r1/C2-F1` | Weekly/monthly Price Gap is wrong once a split falls inside a candle, and stays wrong while that candle is in the window (20 weeks or months by defaul… | `c0aff414a`, `35ef76c39` | live | M1401 | 0 |
| `agents_20261225-tf-r1/C5-F2` | When prices move past 2026-12-23 and the table does not (UD640 is known), the Screener and the Backtest do not say so. By the code, all five have no v… | `35ef76c39` | live | M1403 | 0 |
| `agents_20261225-tf-r1/C3-F1` | At exactly the same settings the Screener's FL61 value differs from the Terminal's and the Backtest's formula on 644 of the 769 stocks that have a val… | `35ef76c39`, `a081b6aa8` | live | M1404 | 0 |
| `agents_20261225-tf-r1/C3-F3` | The formula document does not say that the Screener computes FL61 with a baseline of 55 instead of 60. Only EXEC.md says it is lowered, without the nu… | `35ef76c39`, `a081b6aa8` | live | M1404 | 0 |
| `agents_20261225-tf-r1/C1-F1` | A chart saved before 3acfbb976 keeps the old look after the colour fix: Price Gap stays purple #7928ca with an ink #171717 reference; Ticket Size Rati… | `c0aff414a` | live | M1405 | 0 |
| `agents_20261225-tf-r1/C1-F8` | The slow line of Net Ratio is ink #171717 (the agreed look) only when FL58 is the first indicator on the chart; added after others it takes another co… | `c0aff414a` | live | M1405 | 0 |
| `agents_20261225-tf-r1/C1-F5` | The two colour buttons of Unexplained Move are named wrongly and the third colour is missing: "Positive" changes the grey bars inside the band, "Negat… | `c0aff414a` | live | M1405 | 0 |
| `agents_20261225-tf-r1/C1-F7` | After a colour is changed in the Style tab the bars and the value tag take it, the legend figure keeps the old colour (FL61 legend #b0b8b4 beside blac… | `c0aff414a` | live | M1405 | 0 |
| `agents_20261225-tf-r1/C1-F4` | When the trade flow files cannot be downloaded (network cut, 403 of an expired link) all five say "No trade flow data for this ticker", a false statem… | `c0aff414a` | live | M1406 | 0 |
| `agents_20261225-tf-r1/C1-F3` | On Monthly, Unexplained Move at its default settings never has a value for any stock (it needs 65 months; the data starts 2023-09, 40 months) and its… | `c0aff414a`, `854b2477d` | live | M1407 | 0 |
| `agents_20261225-tf-r1/C2-F2` | When the chart has fewer candles than the indicator needs (65 by default), every candle says "No value: nothing to measure here" instead of "Needs 65… | `c0aff414a`, `854b2477d` | live | M1407 | 0 |
| `agents_20261225-tf-r1/C1-F9` | The Indicators menu offers all five on IHSG, and pressing Add does nothing: no row, no pane, nothing saved, no message. The ledger item says an index… | `c0aff414a`, `854b2477d` | live | M1407 | 0 |
| `agents_20261225-tf-r1/C1-F10` | All five legends read "Trade Flow · ..." (97 of 166-275 px at 390, 80 px at 360), so the panes cannot be told apart, and the figure is cut: at 390 FL5… | `c0aff414a`, `f2fdc11f4` | live | M1410 | 0 |
| `agents_20261225-tf-r1/C1-F16` | The Ok button ends at 359.4 px while the dialog ends at 348 px: 11.4 px stick out of its box (all indicators with the Save as preset button). In the S… | `c0aff414a`, `f2fdc11f4` | live | M1410 | 0 |
| `agents_20261225-tf-r1/C1-F15` | On W and M the figures count weeks and months, but the labels still say "Up days" / "Down days", "Slow line over (sessions)", "Sum over (sessions)", "… | `0a8098665` | live | M1413 | 0 |
| `agents_20261225-tf-r1/C2-F5` | "20D" counts candles, and a stock has no candle on a day without a trade, so the window can span months. MPRO: median 30 calendar days, at most 104, 6… | `0a8098665`, `88cf47529` | live | M1413 | 0 |
| `agents_20261225-tf-r1/C1-F17` | One session without a count (bf or sf null) empties FL62 for every later candle, not only for the windows that read it, against FORMULAS.md. Latent: t… | `c0aff414a` | live | M1414 | 0 |
| `agents_20261225-tf-r1/C4-F1` | When the trade flow step fails after it has already rebuilt some ticker-years, the run deletes the old files of those ticker-years although the manife… | `35ef76c39`, `a081b6aa8` | live | M1416 | 0 |
| `agents_20261225-tf-r1/C4-F2` | state.json gives the table's newest date as trade_flow_through even when the trade flow step failed and published nothing. On a first fill that fails,… | `35ef76c39`, `a081b6aa8` | live | M1416 | 0 |
| `agents_20261225-tf-r1/C4-F3` | The stamp that decides whether a year is rebuilt holds rows, last date, newest ingestion_time and the value sum. A change of lots or trade counts that… | `0a8098665` | live | M1416 | 0 |
| `agents_20261225-tf-r1/C4-F4` | verify mode cannot prove that the trade flow files equal the table: it compares rows, first and last date, buy plus sell value and the sum of the coun… | `0a8098665` | live | M1416 | 0 |
| `agents_20261225-tf-r1/C4-F5` | A run in mode packs (or another mode that rewrites manifests without the trade flow step) after the table gains a date writes the new date as the mani… | `35ef76c39`, `a081b6aa8` | live | M1416 | 0 |
| `agents_20261225-tf-r1/C5-F5` | DATABASE_SCHEMA.md does not contain IDX_Stock_Flow_Daily, and Database_Table_Status has no row for it. DATABASE_CHANGELOG.md says the schema file "fol… | `e50ac6ffb` | live | M1417 | 0 |

### Cek 25 Des: Visual dan interaksi semua indikator Terminal (65)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261225-tf-r1/B3-F6` | PRDA (1:5, ex-date 2026-12-18): prices are on the new scale, broker lots before 2026-12-16 on the old one, and the indicators mix them without a word.… | `c0aff414a` | live | M1402 | 0 |
| `agents_20261225-tf-r1/B4-F8` | After a split the pulled-again price history is on the new scale while the older broker lots stay on the old one: PRDA (1:5, ex 2026-12-18) reads "Buy… | `c0aff414a` | live | M1402 | 0 |
| `agents_20261225-tf-r1/B5-F12` | On PRDA the broker costs are on the prices before the split and the chart on the prices after it: Sell VWAP Rolling 1,258 and Anchored 3,086 against a… | `c0aff414a` | live | M1402 | 0 |
| `agents_20261225-tf-r1/B4-F2` | The legend value is amber for a negative value while its bars and its axis badge are purple. | `c0aff414a` | live | M1405 | 0 |
| `agents_20261225-tf-r1/B5-F3` | The value in the legend has another colour than the bar and the axis tag it reads: Top Brokers - Imbalance "-0.15" is orange while the last bar and it… | `c0aff414a` | live | M1405 | 0 |
| `agents_20261225-tf-r1/B2-F13` | The four bar colours of MFI (BW) are explained neither in the legend nor in the settings description. | `0a8098665` | live | M1405 | 0 |
| `agents_20261225-tf-r1/B5-F10` | A failed load is told as something else. Trade flow file fails: FL58-FL62 say "No trade flow data for this ticker" (the data exists; nothing says to r… | `c0aff414a` | live | M1406 | 0 |
| `agents_20261225-tf-r1/B2-F16` | When the 1h/4h bars fail to load (connection lost or a 500) the row says "No 1h bars for BBRI - No 4h bars for BBRI", the same words as a stock withou… | `0a8098665` | live | M1406 | 0 |
| `agents_20261225-tf-r1/B1-F8` | Too little history: empty legend and no line, no reason given. I58 on the same chart does say "Needs more months of history to settle (39 so far)". | `0a8098665` | live | M1407 | 0 |
| `agents_20261225-tf-r1/B2-F9` | On monthly bars of BBRI (48 candles) Klinger, EDGE Stochastic and EDGE ATR Score draw nothing and the row shows the title alone; the same for any leng… | `0a8098665` | live | M1407 | 0 |
| `agents_20261225-tf-r1/B4-F12` | With a baseline longer than the price history the legend shows nothing after the title: no figure and no reason. | `c0aff414a`, `854b2477d` | live | M1407 | 0 |
| `agents_20261225-tf-r1/B5-F4` | Unticking "Show <output>" makes the legend give a false reason: "No value: nothing to measure here" (or "No value: fewer than 3 net buyers or sellers… | `0a8098665` | live | M1407 | 0 |
| `agents_20261225-tf-r1/B5-F5` | With Group = Chosen brokers and no broker yet the legend says "No value: nothing to measure here"; the other indicators say "Choose at least one broke… | `0a8098665` | live | M1407 | 0 |
| `agents_20261225-tf-r1/B3-F7` | With Brokers = Selected (AK, ZP) the title says "AK, ZP" but the note says "Top 3 hold no net position since 05 Dec 2025": it names a group the user d… | `0a8098665` | live | M1407 | 0 |
| `agents_20261225-tf-r1/B4-F10` | GOTO monthly shows no line and says "All brokers over both investor types: always 70.0% (every buy has a seller): choose Foreign or Domestic", althoug… | `c0aff414a`, `854b2477d` | live | M1407 | 0 |
| `agents_20261225-tf-r1/B2-F19` | On IHSG the 16 volume based panels (I37-I41, I44-I53, I62) are left out of the chart and nothing on the chart says so; they come back unchanged on the… | `0a8098665` | live | M1407 | 0 |
| `agents_20261225-tf-r1/B2-F1` | The same HV on the same chart reads another figure depending on where it was added. BBRI: added on D then 1H reads 7.31 (added on 1H: 19.35); 15M 3.75… | `c0aff414a` | live | M1408 | 0 |
| `agents_20261225-tf-r1/B4-F9` | Reset in the Broker Inventory settings empties the indicator: all lines disappear and the row says "No value: nothing to measure here". | `c0aff414a` | live | M1409 | 0 |
| `agents_20261225-tf-r1/B5-F1` | Reset (then Ok) in the settings dialog of Broker Inventory empties the indicator: every broker line disappears, the box says "No broker on this list:… | `c0aff414a` | live | M1409 | 0 |
| `agents_20261225-tf-r1/B2-F2` | The value in the pane legend is cut to "…" for almost every panel indicator, single short numbers included: at 390 px 25 of 45 lose part of the value… | `c0aff414a`, `f2fdc11f4` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B2-F3` | Eight outputs in one line: title cut by 140 px at rest, on hover title cut by 259 px and values by 11 px. The other 44 fit. | `0a8098665` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B3-F1` | RECHECK ON ab3dc8c88. At 390 and 360 px the 17 pane indicators (FL01-FL08, FL10-FL16, FL20, FL21) show their name in 40-81 px of 288-461: FL01, FL02,… | `c0aff414a`, `f2fdc11f4` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B3-F2` | RECHECK ON ab3dc8c88. In the Filters panel of the 17 pane indicators the row of actions is 410 px wide in a panel of 374 px (390) or 344 px (360): "Re… | `c0aff414a`, `f2fdc11f4` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B4-F4` | On a phone the figure itself is cut with an ellipsis, so the value cannot be read without a tap, and the name shrinks to 40 px. | `c0aff414a`, `f2fdc11f4` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B5-F7` | At 390 px the names and values of the pane indicators are cut so far that they no longer tell what is drawn: name boxes of 40-98 px for texts of 142-5… | `c0aff414a`, `f2fdc11f4` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B5-F8` | At 390 and 360 px the colour key stacks in four lines in the middle of the pane, is cut on its right ("Both accur", "Foreign ab", "Domestic a") and co… | `c0aff414a`, `f2fdc11f4` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B1-F10` | A figure breaks onto the line after its name ("Candle A / High 2,960", "(Bearish / Entry) 0.0"). | `0a8098665` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B1-F2` | The Ok button is pushed out of the dialog: the footer needs 329 px in a 300 px box, so Ok hangs over the dialog's right edge and the screen edge margi… | `c0aff414a`, `f2fdc11f4` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B2-F15` | The Ok button ends at 359.4 px while the dialog ends at 348 px: it sticks out 11 px over the dark backdrop, against the screen edge. The footer needs… | `c0aff414a`, `f2fdc11f4` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B3-F3` | At 360 px the Ok button stands about 10 px outside the dialog (12-348), on both tabs; "Arti angka ini" breaks over two lines and its summary is cut by… | `c0aff414a`, `f2fdc11f4` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B5-F11` | On a 360 px screen the foot of the indicator settings dialog is 29 px wider than its room: the Ok button ends 11 px outside the dialog card, over the… | `c0aff414a`, `f2fdc11f4` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B3-F4` | The row "Block Money Candidate" (switch, colour, width) is 3 px wider than the dialog body can hold: the arrow edge of the width list is cut. Seen in… | `0a8098665` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B4-F15` | When the browser window is made narrow with the window open, its right edge and Close button run past the screen. | `0a8098665` | live | M1410 | 0 |
| `agents_20261225-tf-r1/B4-F3` | The pane row wraps to two lines and its filter chips cover the plotted line or bars near the pane top. | `c0aff414a` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B4-F5` | The last-value badges of the lowest brokers are pushed below the pane and cut or lost, and broker code tags overlap. | `c0aff414a` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B4-F6` | The left axis shows two badges in the series colour, "0.0%" and the last value "-3.3%"; the zero line reads as a second last value. | `0a8098665` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B4-F7` | The last-value badge half covers an axis tick label. | `0a8098665` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B4-F11` | With a reference line on, or the default band of FL34, the axis badges overlap and the indicator's own last value is covered. | `c0aff414a` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B5-F9` | The first label of the pane's right axis loses its end under the fold chevron: Rotation (FL50) reads "+75.00" without its % at 1440; at 390 "+80.0" (F… | `0a8098665` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B5-F14` | With all seven lines on at 390 px the algo legend takes 240 of the Flow chart's 334 px (one entry per line), so the bars and the lines are left with l… | `0a8098665` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B1-F6` | The last value is labelled twice, on the left PRICE axis among prices and again in the blank right margin, with a precision other than the legend's (1… | `0a8098665` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B2-F17` | On BBRI daily the axis under every pane reads "Feb Mar 2 May 4 Jul": April and June 2026 appear as "2" and "4" with no month name. Chart-wide, not of… | `0a8098665` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B4-F16` | Broker and Rank by on the pane row use the browser's own black arrow beside chips with a grey chevron. | `0a8098665` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B5-F13` | With two boxes open, dragging one also moves the other, which the user did not touch, and it lands partly under the dragged one. | `0a8098665` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B5-F15` | The legend shows Valley divergence as a square, the same shape as Correlation break and Below cost; in the EDGE algo menu it is a dot. | `0a8098665` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B2-F11` | After the price/first-pane border is dragged up by 80 px (row 365 -> 285), Move down followed by Ctrl+Z restores the order but not the height (back to… | `0a8098665` | live | M1411 | 0 |
| `agents_20261225-tf-r1/B1-F1` | The Opacity choice (100/75/50/25%) does nothing to the drawn patterns. | `c0aff414a` | live | M1412 | 0 |
| `agents_20261225-tf-r1/B1-F3` | The thickness choice (1-4 px) is offered for mark outputs but changes nothing on the chart. | `0a8098665` | live | M1412 | 0 |
| `agents_20261225-tf-r1/B1-F4` | Clearing a number field and leaving it silently puts the registry default, not the value it had (SMA 50, cleared, becomes 20, no note). The Flow indic… | `0a8098665` | live | M1412 | 0 |
| `agents_20261225-tf-r1/B1-F5` | A decimal in range is rounded but explained with the wrong reason: 20.5 gives "Set to 21: the allowed range is 1-5000". | `0a8098665` | live | M1412 | 0 |
| `agents_20261225-tf-r1/B3-F5` | A decimal typed in a whole-number field is rounded with a reason that is not the reason: 2.5 in Top N says "Set to 3: the allowed range is 1-20", thou… | `0a8098665` | live | M1412 | 0 |
| `agents_20261225-tf-r1/B4-F13` | A decimal typed in a whole-number field is rounded with a false reason: "Set to 3: the allowed range is 2-250" after typing 2.5. | `0a8098665` | live | M1412 | 0 |
| `agents_20261225-tf-r1/B5-F6` | The note under a refused value is not a sentence: "Set to 100,000,000: the allowed range is above 0 or more". It should say only "above 0". | `0a8098665` | live | M1412 | 0 |
| `agents_20261225-tf-r1/B2-F18` | EDGE ATR Score takes an upper bound below its lower bound (upper 0 with lower 30, lower 100 with upper 70) and EDGE SMI MTF an overbought level below… | `0a8098665` | live | M1412 | 0 |
| `agents_20261225-tf-r1/B1-F13` | (a) SMA/EMA Smoothing Type, Length and BB StdDev act only after the smoothing lines are ticked in Style; nothing says so. (b) Multipliers have no uppe… | `0a8098665` | live | M1412 | 0 |
| `agents_20261225-tf-r1/B2-F14` | Still open since ERRORS M328 (2026-11-01) and M256: "Reference Method" (rolling_sma, same_time_of_day) and "Include Current Bar" can be changed but no… | `c0aff414a` | live | M1412 | 0 |
| `agents_20261225-tf-r1/B1-F9` | Marks read "0.0" / "1.0" ("Inside bar 0.0 Break up 0.0"), and I61 shows a bare "0.0" with no name. | `0a8098665` | live | M1413 | 0 |
| `agents_20261225-tf-r1/B2-F5` | The two signals read "BULL 0.0 BEAR 0.0" (1.0 on a signal bar) instead of Yes/No as the code comment promises and as a state should read. | `0a8098665` | live | M1413 | 0 |
| `agents_20261225-tf-r1/B2-F4` | The figure reads "28.93" and its axis "40.00" though it is a percent; every other percent indicator (ROC, BBW, NATR, PPO, PVO, VROC, TRIX) shows "%". | `0a8098665` | live | M1413 | 0 |
| `agents_20261225-tf-r1/B2-F8` | The legend and the last-value label read "0.00" although the bars differ (axis up to 0.000008). On D/W/M the figure is written as 2.78e-7. | `0a8098665` | live | M1413 | 0 |
| `agents_20261225-tf-r1/B2-F12` | "Di Length", "Adx Smoothing" and "Rsi Length" are written with the initials in small letters (indRegistry.json:635, 645), and titles carry raw values:… | `0a8098665` | live | M1413 | 0 |
| `agents_20261225-tf-r1/B4-F1` | The broker button on the pane row reads "None" while five automatically chosen brokers are drawn and named beside it (YU LG XL ZP AK). | `c0aff414a` | live | M1413 | 0 |
| `agents_20261225-tf-r1/B4-F14` | FL37 is titled "Net Flow Percentile" while it shows a z-score, and with a reference line its percentile rank is labelled "Rupiah 55.6". | `0a8098665` | live | M1413 | 0 |
| `agents_20261225-tf-r1/B5-F2` | Flow Ratio's title says only "Top 3" whatever "rank Top-N by" is: ranked by net buyers, net sellers, gross buyers or gross sellers the title is letter… | `c0aff414a` | live | M1413 | 0 |
| `agents_20261225-tf-r1/B1-F14` | The repository look check fails 8 lines (colour box, 4 screens x 2) although the box is right: it opens the second-to-last colour button, which on the… | `0a8098665` | live | M1419 | 0 |

### Chart patterns: continuation (the pause after a pole) (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `rc1/B1-4` | A continuation was confirmed that no bar had shown | `0ac7686b`, `4d700c47b` | live | M1327 | 1 |
| `rc1/A1-3` | At the hand-over a breakout can be lost, a top can give two signals, one move several open boxes | `e9469772` | live | M1329 | 1 |

### Chart patterns: the engine (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1339` | The refined engine takes about twice the time a stock | `76b324f8e` | live | M1339 | 1 |

### Terminal (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1157` | The Terminal's look check failed on a page that draws right (three lines) | `5aee3e20d` | bukan kode | M1157 | 0 |
| `errors/M1500` | Net Flow Streak as Strip, Cells or Blocks on an intraday chart | `cb61bcaf3` | live | M1500 | 0 |
| `errors/M1503` | Net Flow Streak as Cells: the tallest columns behind the title row's boxes | `2441d29e4` | live | M1503 | 0 |

### terminal-api dan publisher (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1160` | terminal-api answered 503 on one canceled bucket read; the stock publisher asked again only for listed codes | `33362c47d` | live | M1160 | 0 |

### Dokumen dan CI (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1164` | the Screener guide's line pointers stale for the fourth time: a CI job red on main | `257a1467f` | live | M1164 | 0 |
| `errors/M1169` | the archive step's test red when the step took under half a second | `7a2dc08b3` | live | M1169 | 0 |
| `agent_20261231-ci/M1830` | Two red checks of main: a commit made on live alone, a key left in a list | `4651a09be`, `35ed95c72` | beta | M1830 | 0 |

### Terminal: Loaders empat tab, Broker Inventory, Radar Day N (UD658) (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1190` | The volume bars rose to four fifths of the price chart once the volume was hidden and shown again | `ae447ac5b` | live | M1190 | 0 |
| `errors/M1191` | A floating box taller than its room stood half a row above the box beside it | `b6693eef0` | live | M1191 | 0 |
| `errors/M1192` | Loaders' new views in the states they inherit: other timeframes, a neighbour's highlight, a split line, the keyboard | `a1a7348c6` | live | M1192 | 0 |
| `errors/M1193` | After a change of ticker or timeframe, Add broker, the group menu and the hidden patterns' list opened nothing | `b1c9f5318` | live | M1193 | 0 |

### Radar: ikon filter dan baris "ditemukan oleh" (UD659) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1195` | The Day N card did not come back on the same tag after a scroll | `453ef7022` | live | M1195 | 0 |

### Terminal: warna Loaders (UD660) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1196` | The brokers' colours in Loaders cannot be told apart | `5fc2dd7c4` | live | M1196 | 0 |

### CI: uji backend di main (M1197) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1197` | main's backend tests cancelled by each next push, red unseen; two tests that listed the lab tabs | `b7761b164` | live | M1197 | 0 |

### Alert (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1168` | an alert's chart opened without the alert's layout | `0629a8e46` | live | M1168 | 0 |

### Pattern Scan: perbaikan (21)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1424` | The new Pattern Scan page against the architecture of a page's load | `c8eef0700`, `87b43ec35` | live | M1424 | 1 |
| `errors/M1426` | Pattern Scan: a level's label on the candles | `b7ec63fc9`, `4d700c47b` | live | M1426 | 1 |
| `errors/M1428` | A running screen looks as if it stood still | `6a318894b`, `4d700c47b` | live | M1428 | 1 |
| `agents_20261226-cp-consistency-r1/E4-1` | Heatmap: a closed family row lights and counts patterns the list does not show | `60007a0d9` | live | - | 0 |
| `agents_20261226-cp-consistency-r1/E4-2` | Strict\|Loose pressed while a screen runs (or whose stored read fails) is highlighted, but the list and heatmap stay the other profile | `4d700c47b` | live | M1434 | 0 |
| `agents_20261226-cp-consistency-r1/E4-3` | Sorting a column clips the line under the table | `4d700c47b` | live | M1439 | 0 |
| `agents_20261226-cp-consistency-r1/E4-4` | Chart badges lie on candles at 1096 and 390 px although a free place exists (M1426 only partly fixed) | `4d700c47b` | live | M1439 | 0 |
| `agents_20261226-cp-consistency-r1/E4-5` | Note says "15m data is not available ... screened 15m, 1h, 4h and 1D" during the next screen | `4d700c47b` | live | M1439 | 0 |
| `agents_20261226-cp-consistency-r1/E4-6` | Empty list message names a "quality" filter that no longer exists | `4d700c47b` | live | M1439 | 0 |
| `agents_20261226-cp-consistency-r1/E4-7` | "Reset" wraps alone to a second filter line at 1384x844 | `4d700c47b` | live | M1439 | 0 |
| `agents_20261226-cp-consistency-r1/E4-8` | Heatmap counts and the All-timeframes bar cannot be reached by keyboard | `4d700c47b` | live | M1439 | 0 |
| `agents_20261226-cp-consistency-r1/E5-1` | A screen left by its page: one failing timeframe makes the server give up on all the others | `91f917e21` | live | M1433 | 0 |
| `agents_20261226-cp-consistency-r1/E5-2` | A Screen whose first POST fails for one timeframe follows up none of the others | `91f917e21` | live | M1433 | 0 |
| `agents_20261226-cp-consistency-r1/E5-3` | A Screen accepts and stores a result of an older publication than terminal-api names | `91f917e21` | live | M1435 | 0 |
| `agents_20261226-cp-consistency-r1/E5-4` | The other site can keep old candles when the newest result has a smaller id than the one it holds | `91f917e21` | live | M1435 | 0 |
| `agents_20261226-cp-consistency-r1/E5-5` | A scheduled slot is lost when terminal-api cannot be read at that minute | `91f917e21` | live | M1435 | 0 |
| `agents_20261226-cp-consistency-r1/E5-6` | Strict/Loose pressed while a screen runs: the page ends showing the other profile's rows under the chosen toggle | `4d700c47b` | live | M1434 | 0 |
| `agents_20261226-cp-consistency-r1/E5-7` | The 'not available' note contradicts itself when the only chosen timeframe is not served | `4d700c47b` | live | M1439 | 0 |
| `agents_20261226-cp-consistency-r1/E5-8` | CONTRACT section 3 and 4 behind the code | `91f917e21` | live | M1440 | 0 |
| `agents_20261226-cp-consistency-r1/E5-9` | ACCESS_MATRIX still says the Pattern Scan capability migration is not applied and the tab work is on the session branch | `91f917e21` | live | M1440 | 0 |
| `agents_20261226-cp-consistency-r1/E5-10` | pattern-worker's memory and existence are stated two ways | `91f917e21` | live | M1440 | 0 |

### New Screener: the page on made-up data (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1243` | The new Screener's HTML was slow to open: it carried the older Screener's whole engine | `7ad6016c1` | live | M1243 | 0 |
| `errors/M1245` | At 125% zoom a line of the rows showed over a head that stays | `d5de1b11e`, `34741caea` | live | M1245 | 1 |
| `errors/M1249` | The audit of the new Screener's page: Tab order, marked fields, phone rows, roles and names, contrast, breaks | `759ea3508`, `34741caea` | live | M1249 | 1 |

### New Screener: the page (a lab tab) and its way to the figures (208)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1255` | A blank band in the new Screener's filter bar on laptops of about 1376 to 1430 px | `0d6f4a9f5`, `34741caea` | live | M1255 | 1 |
| `errors/M1257` | The new Screener's daily calculation could stop for good, or go stale, and nobody would be told | `34741caea` | live | M1257 | 0 |
| `errors/M1258` | Figures of the new Screener that were not what was asked for | `34741caea`, `e980938a9` | live | M1258 | 0 |
| `errors/M1259` | The new Screener's page said one thing and stood in another | `34741caea`, `e980938a9` | live | M1259 | 0 |
| `errors/M1260` | Words of the new Screener that did not say what is calculated | `34741caea` | live | M1260 | 0 |
| `errors/M1261` | A screen saved in one place could take away those saved in another | `34741caea` | live | M1261 | 0 |
| `errors/M1262` | The new Screener on tablets, small laptops, by touch and by keyboard | `34741caea`, `e980938a9` | live | M1262 | 0 |
| `errors/M1263` | The Radar menu's switch stood in two lines, one choice over the other | `e980938a9` | live | M1263 | 0 |
| `errors/M1264` | The new Screener's mockup, which every look check reads, no longer opened | `d2fa47ecf` | live | M1264 | 0 |
| `errors/M1265` | The filter whose page is open wore a black line in the Radar's stock panel | `db67aaa8c` | live | M1265 | 0 |
| `errors/M1467` | The AI Screener did not say it had screened again, and asked which condition was taken off | `d3ce45eaa` | live | M1467 | 0 |
| `errors/M1468` | "In the Radar" was read as in every one of its lists | `d3ce45eaa` | live | M1468 | 0 |
| `errors/M1469` | Three checks every page is held to had not been run for the AI Screener | `77a00b48c` | live | M1469 | 0 |
| `errors/M1498` | The AI Screener: "semua radar" after a screen dropped its conditions | `a826f5e41`, `1a3e25811` | live | M1498 | 0 |
| `errors/M1484` | The AI Screener: an example showed initials where the logo belongs | `1a3e25811` | live | M1484 | 0 |
| `errors/M1485` | The AI Screener: heads of a table in one to three lines, a logo lower than its code | `1a3e25811` | live | M1485 | 0 |
| `errors/M1486` | The price of a stock whose broker or trade data ends early was written over by the day that data ends | `16d89b0bc` | live | M1486 | 0 |
| `errors/M1504` | The AI Screener: a whole question after a screen took up to 60 s and sometimes kept an earlier condition | `ec3582ac6` | live | M1504 | 0 |
| `errors/M1505` | The AI Screener: a field's letters larger than the text around it on a phone | `d197dfee5` | live | M1505 | 0 |
| `errors/M1506` | The AI Screener: columns that did not say what they hold | `1e1f80f7b`, `6a30578ef` | live | M1506 | 0 |
| `errors/M1507` | The AI Screener: questions read wrong without a word | `a81cb2412` | live | M1507 | 0 |
| `errors/M1512` | The new Screener: two brokers' columns under one head | `03b36a35b` | beta | M1512 | 0 |
| `errors/M1513` | The AI Screener: a stock with unadjusted prices without a mark | `03b36a35b` | beta | M1513 | 0 |
| `errors/M1517` | The Screener's page did not send the comparison with a stock's own past | `8274d5920` | beta | M1517 | 0 |
| `errors/M1540` | The chart of a pattern did not show: rows without lines were taken for whole | `b5932964f` | beta | M1540 | 0 |
| `errors/M1518` | Institutions minus retail against its own past was empty for every stock | `914ca7355` | beta | M1518 | 0 |
| `errors/M1514` | The AI Screener: an event said to lie in the past looked for 5 candles back, a name of the form in its note | `6e7e8935b` | beta | M1514 | 0 |
| `errors/M1515` | The AI Screener: an indicator chosen after an @ taken for the stock EDGE | `6e7e8935b` | beta | M1515 | 0 |
| `errors/M1516` | The Screener's engine does not watch a file its image copies | `da28cab7b` | beta | M1516 | 0 |
| `errors/M1510` | The AI Screener: a part of the question left out without a word, and no answer to what was used | `75cec0fdb` | beta | M1510 | 0 |
| `errors/M1511` | The Screener's filter bar on two lines on a laptop | `d421c1987`, `8a366121b` | beta | M1511 | 0 |
| `errors/M1544` | The Screener: a phone's fields written larger than the words beside them | `dd41b795d` | beta | M1544 | 0 |
| `errors/M1546` | The Screener: a saved screen from a newer page could not be opened, without a word | `3910c4dbc` | beta | M1546 | 0 |
| `errors/M1550` | A line twice as thick as the others under a table | `65d5a75b1`, `8ac87469f` | beta | M1550 | 0 |
| `errors/M1549` | CI red for a slow minute: a test of calculations cut off at 5 s | `65d5a75b1` | beta | M1549 | 0 |
| `errors/M1553` | The connector asked a ratio at the wrong scale | `89ab833f9` | beta | M1553 | 0 |
| `errors/M1554` | The window of all stocks: the end is not reached in one go | `7c9a66113` | beta | M1554 | 0 |
| `errors/M1559` | A setting named twice in one figure is read as the last one, without a word | `47a8ea6ba` | beta | M1559 | 0 |
| `errors/M1567` | "In the last so many days" of net buying by type of broker is answered by the newest day alone, without a word | `4f37d7857` | beta | M1567 | 0 |
| `errors/M1572` | A line of two pixels above "Show all" in the AI Screener's answers | `36d3d8a75` | beta | M1572 | 0 |
| `errors/M1571` | "Above a line in the last N days" counts a day on which the two were equal | `1bdca826c` | beta | M1571 | 0 |
| `errors/M1555` | A part of a question is dropped without a word: a time, a broker, a distance | `f5fe2b822` | beta | M1555 | 0 |
| `errors/M1556` | A timeframe named once is taken for one condition only | `f5fe2b822` | beta | M1556 | 0 |
| `agents_20261228-screener-r1/tables-1` | Days asked over three months are counted as months | `04c8eb05c` | beta | M1576 | 0 |
| `agents_20261228-screener-r1/tables-2` | Asked when a stock falls, the sentence names the month it rises most | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/tables-3` | A stock named for one month is told as "0 stocks", with a note that is false for it | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/tables-4` | By size, the first and last row are called the most and the least | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/tables-5` | A stock that was bought is named as what a sector was sold for | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/tables-6` | What is unusual names stocks that have not traded for days | `04c8eb05c` | beta | M1581 | 0 |
| `agents_20261228-screener-r1/tables-7` | Months that did not rise are counted as falls | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/tables-8` | Big against small stocks: the least sold is "market cap not known" | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/tables-9` | A plain average of three stocks is not said to be one | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/tables-10` | "All groups" is every stock, most of them in no group | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/tables-11` | A figure without data gives a table of empty rows | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/tables-12` | "The most stocks" is answered by the largest part of an industry alone | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/tables-13` | Weeks are counted under "Days", and one stock is "the most often" | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/tables-14` | By investor, the note on today's broker types is missing | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/tables-15` | A table by days has no total | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/tables-16` | Stocks a condition picked stand in the order of their value traded | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/conditions-1` | Net buying "against the value traded" is ranked in rupiah under a note that says it was divided | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/conditions-2` | A figure added to a screen of last week is of the last five days, without a word | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/conditions-3` | The volume of two weeks is answered by one day against another | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/conditions-4` | "Borong dulu, baru breakout" takes any net buying of one day | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/conditions-5` | Stocks that fell are listed as rising faster than their sector, whose average is not told | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/conditions-6` | Up on four of the last five days cannot be asked | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/conditions-7` | A stock split leads the list of the worst falls | `04c8eb05c` | beta | M1581 | 0 |
| `agents_20261228-screener-r1/conditions-8` | "Bought more than last month" lists stocks foreigners only sold less of | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/conditions-9` | An indicator without data gives "none matches" | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/conditions-10` | "Those that fall" after a ranking of a month is read of today alone | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/conditions-11` | The choices of a question asked back drop the rest of what was asked | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/conditions-12` | The connector writes the newest figure under a head that counts days | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/conditions-13` | The rules teach net buying divided by one day's value | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/conditions-14` | What one broker bought is headed "Position" | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/dialogue-1` | "The first one above" gives a broken sentence with an empty stock | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/dialogue-2` | "Last week" is answered with the last five days | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/dialogue-3` | "From the last answer" of stocks that were not in it | `04c8eb05c` | beta | M1578 | 0 |
| `agents_20261228-screener-r1/dialogue-4` | "This week" is read as five days | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/dialogue-5` | A false premise about a stock is left standing | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/dialogue-6` | "Then it surely rises?" is not answered | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/dialogue-8` | "Cheap" is answered as missing data, not asked back | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/dialogue-10` | A stock that stopped trading in April stands among this week's crossings | `04c8eb05c` | beta | M1581 | 0 |
| `agents_20261228-screener-r1/dialogue-11` | Advice is called missing data | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/figures-1` | One broker's single day in every stock by taking one stretch from another | `04c8eb05c` | beta | M1583 | 0 |
| `agents_20261228-screener-r1/figures-2` | The same by a past day and a window of one day | `04c8eb05c` | beta | M1583 | 0 |
| `agents_20261228-screener-r1/figures-3` | Rankings and averages of the day hold stocks that have not traded | `04c8eb05c` | beta | M1581 | 0 |
| `agents_20261228-screener-r1/figures-4` | A stock split is told as a fall, without a word | `04c8eb05c` | beta | M1581 | 0 |
| `agents_20261228-screener-r1/figures-5` | A line held some days ago is told with today's distance | `04c8eb05c` | beta | M1584 | 0 |
| `agents_20261228-screener-r1/figures-6` | Equal is still counted as above in a table made before the fix | `04c8eb05c` | beta | M1571 | 0 |
| `agents_20261228-screener-r1/figures-7` | "Five days" of a suspended stock are its last five, months ago | `04c8eb05c` | beta | M1581 | 0 |
| `agents_20261228-screener-r1/figures-8` | The last place of a ranking is shared by stocks that are not shown | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/figures-9` | Five days of buying divided by one day's value | `04c8eb05c` | beta | M1582 | 0 |
| `agents_20261228-screener-r1/figures-10` | Types of brokers are read as kinds of investors | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/figures-11` | A share of what was bought is headed "part of all above 0" | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/figures-12` | Empty cells without a reason | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/figures-13` | A market cap that is not known is told as Rp 0 T | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/figures-14` | "Price that day" holds a change | `04c8eb05c` | beta | M1577 | 0 |
| `agents_20261228-screener-r1/past-1` | "Any day" beside a test of net buying is of other years | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-2` | Too few days are answered with "0 of 862 match" | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-3` | Stocks listed later are counted on a past day | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-4` | A stock suspended for years leads the oversold of a past day | `04c8eb05c` | beta | M1581 | 0 |
| `agents_20261228-screener-r1/past-5` | The months are of stocks that are liquid today | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-6` | A year without broker data gives "0 signals" | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-7` | The first day of the broker data is written by hand, and wrong | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-8` | A past day uses today's lists and types without saying so | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-9` | A week or month that has just begun is not marked | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-10` | A test of the one-day change is refused without the way that works | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-11` | A day that is still to come is answered with the newest | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-12` | Unchanged trades are counted in the average loss | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-13` | A past price is adjusted for later splits and not said to be | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-14` | Stock-years are told as years | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-r1/past-15` | "Fell in the most years" counts years without a change | `04c8eb05c` | beta | M1579 | 0 |
| `agents_20261228-screener-mem/M1580` | The Screener's round keeps 1.6 GB after it fails, and 150 MB of documents while it calculates | `04c8eb05c` | beta | M1580 | 0 |
| `errors/M1591` | A version put back answers a kept conversation of the newer one as something else | `b194f3944` | beta | M1591 | 0 |
| `errors/M1594` | A question about one stock is answered with "Sebut kode sahamnya" though it names it | `170a903cd`, `79d656f64` | beta | M1594 | 0 |
| `errors/M1588` | "Kapan BBCA turun lebih dari 2%?" is refused, though the change of each day is there | `891e1b634`, `79d656f64` | beta | M1588 | 0 |
| `errors/M1595` | A question the AI Screener could not answer is gone: not in the history, and unknown to the next question | `891e1b634` | beta | M1595 | 0 |
| `errors/M1596` | The card of a topic puts a figure at one edge and its name at the other | `891e1b634` | beta | M1596 | 0 |
| `errors/M1597` | The connector refuses a field by a name the caller did not write | `6ec3ca685` | beta | M1597 | 0 |
| `errors/M1598` | A timeframe that is named is left out in silence, and no card says which one it was read on | `ac458f012` | beta | M1598 | 0 |
| `errors/M1599` | A question about BUAT is answered with BUKA | `ac458f012` | beta | M1599 | 0 |
| `errors/M1600` | "Near its support" takes every stock that has long fallen through it | `ac458f012` | beta | M1600 | 0 |
| `errors/M1601` | A table by the day adds up fewer days than its note says | `ac458f012` | beta | M1601 | 0 |
| `errors/M1602` | The break-even share of a target and a stop is held against the wrong share | `ac458f012` | beta | M1602 | 0 |
| `errors/M1603` | A test of the past in the stocks of LQ45 does not say that the list is today's | `ac458f012` | beta | M1603 | 0 |
| `errors/M1604` | What a card does not have is asked of it, and the same card comes back without a word | `ac458f012` | beta | M1604 | 0 |
| `errors/M1605` | An everyday word of the market ("akumulasi") is answered with "not there" | `ac458f012` | beta | M1605 | 0 |
| `errors/M1606` | A part of the bar of a target and a stop cut in its middle, and another share than the sentence says | `0d792f192` | beta | M1606 | 0 |
| `errors/M1607` | Patterns are told by the hour of their scan, not by the day of the prices they read | `ec9849bd1` | beta | M1607 | 0 |
| `errors/M1608` | Aggressive buying and selling has a day of its own, and no answer says it | `ec9849bd1` | beta | M1608 | 0 |
| `errors/M1609` | What worked and what did not: a trait a signal has no figure for counts as 0 | `ec9849bd1` | beta | M1609 | 0 |
| `errors/M1610` | Days on which a condition could not yet be known count as days without it | `ec9849bd1` | beta | M1610 | 0 |
| `errors/M1611` | A test between two days is told as "since" the first, and the length told is one nothing was held for | `ec9849bd1`, `5f9a1fb52` | beta | M1611 | 0 |
| `errors/M1612` | A field written in another kind than it takes is dropped in silence, and another question is answered | `ec9849bd1` | beta | M1612 | 0 |
| `errors/M1613` | What nobody foresaw reaches the caller as "Internal server error"; no call has an end; the tools have no fields while the engine is away | `ec9849bd1`, `9a1a6a1a2` | beta | M1613 | 0 |
| `errors/M1614` | A reopened conversation leaves things out without a word: conditions past the tenth, keys of a request, questions before the sixth | `ec9849bd1`, `5f9a1fb52` | beta | M1614 | 0 |
| `errors/M1615` | A conversation that was deleted comes back when an answer to it was still on its way | `ec9849bd1`, `5f9a1fb52` | beta | M1615 | 0 |
| `errors/M1616` | The proof that a public bundle holds no lab item fails on the file of the cards | `ec9849bd1`, `5f9a1fb52` | beta | M1616 | 0 |
| `errors/M1617` | After a table is sorted by a head, "yang paling atas" is the first row of before | `ec9849bd1` | beta | M1617 | 0 |
| `errors/M1618` | With every condition taken off, the next question brings them back | `ec9849bd1` | beta | M1618 | 0 |
| `errors/M1619` | Conditions taken off and not yet screened: the next question speaks of stocks that were never shown | `ec9849bd1` | beta | M1619 | 0 |
| `errors/M1620` | Of conditions "one after the other" the first cannot be taken off | `ec9849bd1` | beta | M1620 | 0 |
| `errors/M1621` | After "RSI itu apa?" the next question has lost the screen above | `ec9849bd1` | beta | M1621 | 0 |
| `errors/M1622` | The first sector of a table is not known to the next question | `ec9849bd1` | beta | M1622 | 0 |
| `errors/M1623` | A stock that has not traded for months or years is read as today's | `ec9849bd1`, `df2c218b9` | beta | M1623 | 0 |
| `errors/M1624` | "Rp 0, None" where foreigners did trade | `ec9849bd1` | beta | M1624 | 0 |
| `errors/M1625` | A stock back from a suspension: its age is counted from its return, and its weekly, monthly and past figures over the gap | `e1ec5cc19`, `30bf3206d` | beta | M1625 | 0 |
| `errors/M1626` | A split the prices do not carry is not told: PRDA reads as a fall of 84% | `ec9849bd1`, `e1ec5cc19` | beta | M1626 | 0 |
| `errors/M1627` | The average others are held against counts stocks that have stopped or whose price is torn | `e1ec5cc19` | beta | M1627 | 0 |
| `errors/M1628` | "52 weeks", "1 year" and "1 month" on other candles count that many candles | `e1ec5cc19`, `30bf3206d` | beta | M1628 | 0 |
| `errors/M1629` | "+374.9% in 21 days" of a stock that did not trade for months | `e1ec5cc19` | beta | M1629 | 0 |
| `errors/M1630` | Stocks too young for a figure leave a screen without a word | `e1ec5cc19`, `5f9a1fb52` | beta | M1630 | 0 |
| `errors/M1631` | Tests of the past wait in one line without an end, and a weekly or past-day question waits behind them | `30bf3206d` | beta | M1631 | 0 |
| `errors/M1632` | The dollars set for a day do not hold | `30bf3206d` | beta | M1632 | 0 |
| `errors/M1633` | A question asked between a table and its broker sums leaves the dictionary a day short | `30bf3206d` | beta | M1633 | 0 |
| `errors/M1634` | A past-day question answers 500 when the broker sums are replaced under it | `30bf3206d` | beta | M1634 | 0 |
| `errors/M1635` | `/health` says ok while the broker sums or the daily prices are not there or not brought up to date | `30bf3206d` | beta | M1635 | 0 |
| `errors/M1636` | "Minggu lalu" is counted from the newest prices, not from the day the person asks | `30bf3206d` | beta | M1636 | 0 |
| `errors/M1637` | "Minggu ini" is answered with last week's broker data and nothing says so | `30bf3206d` | beta | M1637 | 0 |
| `errors/M1638` | Figures as computers write them: -9.32e-14, None, "True on 0 of the 0 trading days" | `ec9849bd1`, `9a1a6a1a2` | beta | M1638 | 0 |
| `errors/M1639` | Foreign and broker figures do not say that they are of the regular market | `9a1a6a1a2` | beta | M1639 | 0 |
| `errors/M1640` | A pointed question about one stock gets the general card | `9a1a6a1a2` | beta | M1640 | 0 |
| `errors/M1641` | A stock with no trade at all is "the lowest" or "bought most" with 0 | `5f9a1fb52`, `df2c218b9` | beta | M1641 | 0 |
| `errors/M1642` | A price chart 38 pixels high beside two levels | `5f9a1fb52` | beta | M1642 | 0 |
| `errors/M1643` | "MA200 BBCA di berapa?" is told its support and resistance | `5f9a1fb52`, `e1ec5cc19` | beta | M1643 | 0 |
| `errors/M1644` | Cards cut at their right edge at common widths: "-0.5%" reads "-0" | `5f9a1fb52`, `aab026f8b` | beta | M1644 | 0 |
| `errors/M1645` | In a small panel the day of the broker figures is hidden: those of 23 December stand under "That day" of the 28th | `5f9a1fb52` | beta | M1645 | 0 |
| `errors/M1646` | "Today" is said of broker figures of an earlier day and of a past day | `aab026f8b`, `5f9a1fb52` | beta | M1646 | 0 |
| `errors/M1647` | Refusals name fields the caller does not have: "Send sh 0" | `aab026f8b` | beta | M1647 | 0 |
| `errors/M1648` | 21 days beside one another at 800 pixels: "+323+283+251" | `aab026f8b`, `df2c218b9` | beta | M1648 | 0 |
| `errors/M1649` | Wrong kinds answer 500, weekly counts answer 500, and one long word holds the service for 2.7 seconds | `30bf3206d` | beta | M1649 | 0 |
| `errors/M1650` | A round killed for memory says "code null" and leaves its files in billed memory | `30bf3206d` | beta | M1650 | 0 |
| `errors/M1651` | Small words of the answers: the average alone, days without a year, English commas, "the first 1 stocks", two bases of a distance | `9a1a6a1a2`, `5f9a1fb52` | beta | M1651 | 0 |
| `errors/M1652` | Small readings of the chart: no year on a chart of years, "foreign -0.0B", names on one another, nothing on a tap, half rupiah on the axis, the support's candle not in the picture | `5f9a1fb52` | beta | M1652 | 0 |
| `errors/M1653` | When the file of the cards does not come, what stands under the card is lost too, and earlier answers stay broken | `5f9a1fb52` | beta | M1653 | 0 |
| `errors/M1654` | "Ask again" after a failure asks without the chosen context | `ec9849bd1`, `aab026f8b` | beta | M1654 | 0 |
| `errors/M1655` | Suggestions that drop the stock or change the language, and a focus lost with the button pressed | `ec9849bd1` | beta | M1655 | 0 |
| `errors/M1656` | Names people use are refused: "RSI" in explain, IHSG beside stocks, the average "of IHSG", a stock of a company's name | `e1ec5cc19`, `9a1a6a1a2` | beta | M1656 | 0 |
| `errors/M1657` | "Saham gocap" finds nothing while about a hundred stocks trade under Rp 50 | `9a1a6a1a2` | beta | M1657 | 0 |
| `errors/M1658` | One broker's single day in a hundred stocks, and a table of a stock's brokers, can be pulled through the connector | `40bdd83e3` | beta | M1658 | 0 |
| `errors/M1659` | The live site's engine is watched by nobody since the beta has its own, and prices that stop coming raise no alarm | `52d1779e9` | beta | M1659 | 0 |
| `errors/M1661` | The publisher reads all 3,484 intraday series again on every run after the day's load: about 6 of its 8 minutes, nothing written | `ce4f3c261` | beta | M1661 | 0 |
| `errors/M1662` | A line that decides no figure makes the whole table be calculated again: 15 minutes, 3.2 GB of 4 | `0d6d39cf8` | beta | M1662 | 0 |
| `errors/M1666` | Support and resistance on 1-hour, 4-hour and 15-minute candles came without a chart, and one or a few figures of a stock stood in a bare table | `8d385ac7a` | beta | M1666 | 0 |
| `errors/M1667` | The test of the services' watch patterns red on main: a file the new Screener's engine is built from was not in its list | `8d385ac7a` | beta | M1667 | 0 |
| `errors/M1668` | The brokers of a stock stood without the stock's logo, in rows of two lines and with one thicker line, unlike the agreed mockup | `9f9927cb9` | beta | M1668 | 0 |
| `errors/M1670` | Who bought was read narrower than asked: "tiap broker" refused twice, "asing lewat broker apa" told of every client, a broker or a condition beside it dropped; OBV and the like could not be drawn | `32f779cd0` | beta | M1670 | 0 |
| `errors/M1671` | The connector's rule on a named broker could be got round: two stretches a day apart, a second stock beside twelve brokers, a table of groups naming 104 stocks | `32f779cd0` | beta | M1671 | 0 |
| `errors/M1672` | Two periods under one label: "10 days" by clients, of several brokers, by investor or on a past day were the market's, all others the stock's own | `32f779cd0` | beta | M1672 | 0 |
| `errors/M1673` | From January a longer question about a stock would be answered from the few days a shorter one had read | `32f779cd0` | beta | M1673 | 0 |
| `errors/M1674` | After a chart or a table "itu timeframe berapa?" was answered with the screen before it, and what cannot be answered ended there | `32f779cd0` | beta | M1674 | 0 |
| `errors/M1675` | What fails or goes missing behind the Screener was not told, or with another failure's reason; and the publisher read every series' whole history again each load day | `32f779cd0` | beta | M1675 | 0 |
| `errors/M1676` | A test of the past counted days on which nobody could buy, and "any day" from before a signal could exist | `32f779cd0` | beta | M1676 | 0 |
| `errors/M1677` | The month a stock rose most often was one of two equals, and only one was named | `32f779cd0` | beta | M1677 | 0 |
| `errors/M1678` | A note named days the figures are not of, and broker data of one day was joined with prices of another without a word | `32f779cd0` | beta | M1678 | 0 |
| `errors/M1679` | Supertrend "2,807% below": a line under nothing taken for a price | `32f779cd0` | beta | M1679 | 0 |
| `errors/M1680` | The new chart and table left out what every other card says: that a stock stopped, that its price is torn, that a week goes on, why a place is empty, which line a figure is of | `32f779cd0` | beta | M1680 | 0 |
| `errors/M1681` | The page: names over figures, "0" for what is not nothing, heads cut with their timeframe, two lines of a pane without a name, and five smaller ones | `32f779cd0`, `ec67926d3` | beta | M1681 | 0 |
| `errors/M1682` | edge-bff-pages red once on main: one test read a file another test had planted in terminal/src and taken away | `1777b7c68` | beta | M1682 | 0 |
| `errors/M1683` | A ranking stood in a column without its broker beside conditions on others: "Net buying (CC)" and "Net buying" | `1251aaaeb` | beta | M1683 | 0 |
| `errors/M1684` | A stock back after a pause had a broker signal "today" that was 18 days old, and figures of broker data beside a screen did not say their last day | `1251aaaeb` | beta | M1684 | 0 |
| `errors/M1685` | "Foreign flow per sektor minggu ini" on a Monday was "cannot", and "minggu ini" of institutions one day; four smaller ones of the last 30 questions | `1251aaaeb` | beta | M1685 | 0 |
| `errors/M1686` | The last day of the broker data was told twice in one answer | `e974bf446` | beta | M1686 | 0 |
| `errors/M1687` | The AI Screener could not add a column | `b7b9ef957`, `77e3b233c` | beta | M1687 | 0 |
| `errors/M1688` | "Keluarin chartnya bisa?" after a list was "cannot" | `fb9ab9ca7`, `ffcaa1b35` | beta | M1688 | 0 |
| `errors/M1689` | Long heads took the logos from a list on a phone | `fb9ab9ca7` | beta | M1689 | 0 |
| `errors/M1690` | A line asked for as a figure was refused and paid for twice | `ffcaa1b35` | beta | M1690 | 0 |
| `errors/M1691` | A page was built from a file its image did not have | `74a6eb7a9` | beta | M1691 | 0 |
| `errors/M1716` | The Screener's engine kept a refusal of the older terminal-api for good | `2c441ecbb` | beta | M1716 | 0 |

### Cek 26 Des: Terminal: angka (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261226-all-r1/B3-F1` | B3-F1 [minor] [none] Flow Timeline "Period net total" and "Avg daily net" change when the Investor filter is changed and set back, with no view change | `962f487d5` | live | M1198 | 0 |

### Cek 26 Des: Terminal: Loaders, tombol, ponsel (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261226-all-r1/B2-F1` | B2-F1 [minor] [none] Alt+T/H/J/V/R fire while typing in the alert dialog's message editor. - Page: terminal, 1440, BBRI 1D. - Steps: open Alert, click | `962f487d5` | live | M1199 | 0 |
| `agents_20261226-all-r1/B2-F2` | B2-F2 [minor] [none] Loaders' Add broker list offers a broker that is already in the Top N, and ticking it adds a hidden entry. - Steps: BBRI 1D, Load | `962f487d5` | live | M1199 | 0 |
| `agents_20261226-all-r1/B2-F3` | B2-F3 [nit] [none] Add broker search for "BK" also lists GR, LG, LS, MU and RS, because their names contain "Tbk". Enter still ticks BK, the first mat | `962f487d5` | live | M1199 | 0 |

### Cek 26 Des: Terminal: indikator (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261226-all-r1/B4-F1` | B4-F1 [nit] [none] Loaders with Board = None says "No broker data in this period". Page: terminal, BBRI, 1440, D. Steps: add Loaders (FL51), open the | `962f487d5` | live | M1199 | 0 |

### Cek 26 Des: Koin di Terminal (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261226-all-r1/B5-F1` | B5-F1 [minor] [KS none] A coin's Statistics panel says "sessions" on D Page: Terminal, CRYPTO:BTC / PEPE / MEITX, D, 1440 and 1152. Steps: open ?s=CRY | `962f487d5` | live | M1199 | 0 |
| `agents_20261226-all-r1/B5-F2` | B5-F2 [minor] [KS none] Dead "Broker activity" button on a coin below about 1000 px Page: Terminal CRYPTO:PEPE and BTC at 390, 700 and 900 px (hidden | `962f487d5` | live | M1199 | 0 |

### Cek 26 Des: Leaderboard, Broker P&L, Corporate Actions (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261226-all-r1/B6-F1` | B6-F1 [minor] [none] Corporate Actions: an upcoming dividend of a stock suspended since April shows a yield on an 8-month-old close. - Page corp_actio | `962f487d5` | live | M1199 | 0 |

### Cek 26 Des: Overview, Sector, Watchlist (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261226-all-r1/B7-F1` | B7-F1 [minor] [KS-01] The empty Watchlist hint breaks into three lines, with a lone "." on the last. - Page: watchlist, 1440/1152/390, a list with no | `962f487d5` | live | M1199 | 0 |
| `agents_20261226-all-r1/B7-F2` | B7-F2 [nit] [KS-01] Four ticker labels are clipped in the 390px Market map (LQ45, Performance, 1D). - BRPT, ANTM, UNVR and AMRT: the label is wider th | `962f487d5` | live | M1199 | 0 |

### Cek 26 Des: Radar dan Pattern Scan (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261226-all-r1/B8-F1` | B8-F1 [minor] [none] A running 4-timeframe screen says "Reading prices…" for 80+ s while its percentage climbs. M1428's fix only partly holds. - Where | `962f487d5` | live | M1199 | 0 |

### Cek 26 Des: Screener lama dan baru (5)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261226-all-r1/B9-F2` | B9-F2 [minor] [KS-01] Look up a stock: the ticker is cut to "BB…" for four wide letters. - Right panel "Look up a stock", type BBR. The row BBRM (PT P | `962f487d5` | live | M1199 | 0 |
| `agents_20261226-all-r1/B9-F3` | B9-F3 [minor] [KS-21] Reset says "every stock" while the filter bar still shows 271 of 862. - Press Reset on any screen. Toast: "Screen reset: every s | `962f487d5` | live | M1199 | 0 |
| `agents_20261226-all-r1/B9-F4` | B9-F4 [minor] [KS-21/KS-24] "Almost match" with one condition counts every stock that fails it. - One condition, logic All: Closing price > Rp 300 giv | `962f487d5` | live | M1199 | 0 |
| `agents_20261226-all-r1/B9-F6` | B9-F6 [nit] Wording "Between −3% to 3%" and "Between Rp 100 to Rp 500". It should read "between A and B", or "from A to B" without "Between". Built in | `962f487d5` | live | M1199 | 0 |
| `agents_20261226-all-r1/B9-F7` | B9-F7 [nit] After Clear and adding RSI and Closing price, the Save dialog still offers "Near Bandar Average Price (mine)". The header still says "Pres | `962f487d5` | live | M1199 | 0 |

### Cek 26 Des: Kerangka, tab, akun, alert (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261226-all-r1/B10-F1` | B10-F1 [minor] [none] A lowercase ticker in the address is ignored by the shell, so the page shows another ticker than the address names. - Page /term | `962f487d5` | live | M1199 | 0 |
| `agents_20261226-all-r1/B10-F3` | B10-F3 [nit] [none] A firing detected before an alert's expiry can be thrown away without a log row. - Code: app/alerts.py:1161-1162 (AlertLoop.once r | `962f487d5` | live | M1199 | 0 |
| `agents_20261226-all-r1/B10-F4` | B10-F4 [nit] [none] Expiry "1 month" on the 29th-31st lands 2-3 days into the second month. - alertDialog.ts:119 uses setUTCMonth(+1). From 31 Jan 202 | `962f487d5` | live | M1199 | 0 |

### Chart patterns: the shapes (4)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261226-cp-consistency-r1/E1-1` | A tight flag's falling edge runs past the pullback's own low: 'breakout' on a falling bar, breakout level on the wrong side of the invalidation | `4d700c47b` | live | M1432 | 0 |
| `agents_20261226-cp-consistency-r1/E1-2` | Loose does not find triples Strict finds: headProminence 0.15 reads them as head and shoulders, then refuses them | `4d700c47b` | live | M1436 | 0 |
| `agents_20261226-cp-consistency-r1/E1-4` | A value exactly on a limit or line is decided by floating-point rounding, differently for the up and the down type | `4d700c47b`, `c7609e8b5` | live | M1437 | 0 |
| `agents_20261226-cp-consistency-r1/E1-5` | Stale wording about the wedge's profile limits and the engine | `4d700c47b` | live | M1440 | 0 |

### Chart patterns: continuation and sideways (6)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261226-cp-consistency-r1/E2-1` | Committed registries at HEAD 91f917e21 are stale against indRegistry.json; the screener module refuses to load | `4d700c47b` | live | M1440 | 0 |
| `agents_20261226-cp-consistency-r1/E2-2` | A continuation confirms and signals although no bar ever listed it (rest of rc1 B1-4) | `4d700c47b` | live | M1437 | 0 |
| `agents_20261226-cp-consistency-r1/E2-3` | At the breakout of one short reading, the ended twin of the same top reappears as a second pattern | `4d700c47b` | live | M1437 | 0 |
| `agents_20261226-cp-consistency-r1/E2-4` | CHART_PATTERNS.md: the box touches name the wrong setting and a stale value | `4d700c47b` | live | M1440 | 0 |
| `agents_20261226-cp-consistency-r1/E2-5` | CHART_PATTERNS.md: "left again within 5 bars" (spike rule) is Loose only | `4d700c47b` | live | M1440 | 0 |
| `agents_20261226-cp-consistency-r1/E2-6` | CHART_PATTERNS.md sideways row does not say which rules Loose and the lower timeframe do not ask | `4d700c47b` | live | M1440 | 0 |

### Terminal: jendela peta Foreign x Domestic (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1460` | Foreign x Domestic window: a click on a map point selected the neighbour of two points standing close | `2df8fb494` | live | M1460 | 0 |

### Terminal: EDGE Volatile, Net Flow Streak, tanda EDGE (UD664, UD665) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1461` | A pane of one row of cells stood 1.4 times as high as its rows | `1d4c6257f` | live | M1461 | 0 |

### EDGE: pemasangan halaman (Docker) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1462` | The new Screener's image stage lacked two files its page config read from the disk | `ef91f1f82`, `e36b0e98c` | live | M1462 | 0 |

### Backtest: jendela Add a condition (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1463` | The strategy's list at the right stayed empty without the stock's prices | `0c5ed1961` | live | M1463 | 0 |

### Pattern Scan: penanda mesin pola (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1464` | The pattern engine's identity file was old after a change of the formula file | `9ab2f04a4` | live | M1464 | 0 |

### Leaderboard: rentang di grafik peringkat (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1470` | Leaderboard rank chart: the picked range lost its mark at the release, and named other stocks or broke the window when the ranking changed | `5f567229e` | live | M1470 | 0 |

### Data: saham baru (IPO) dan data brokernya (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1465` | New listings never enter EDGE: the stock list has no process that adds them and the broker round drops their rows | `9c860b2cd` | live | M1465 | 0 |

### Data: alat riwayat harga (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1466` | The price tool refused an unchanged history for a fraction of a share | `0c5eaa4f1` | live | M1466 | 0 |

### Data: pencarian tanggal putaran Stockbit (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1471` | Feature 02 takes 17 minutes of every round because its delete reads the whole table | `d0045925f` | live | M1471 | 0 |

### Data dan tanggal: audit 27 Desember (14)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261227-data-r1/A2-1` | The Terminal's index broker files are from before the 27 December round | `c0748fd8c` | live | M1473 | 0 |
| `agents_20261227-data-r1/A3-1` | Loaders states a period end that its figures do not reach | `c0748fd8c` | live | M1474 | 0 |
| `agents_20261227-data-r1/A3-2` | Dates without a year, so May 2023 reads as May 2026 | `c0748fd8c` | live | M1474 | 0 |
| `agents_20261227-data-r1/A2-3` | Seasonality counts a suspension gap as one month | `c0748fd8c` | live | M1474 | 0 |
| `agents_20261227-data-r1/A2-4` | WSKT's event marker heads twelve events of 2023 to 2026 with the oldest date | `c0748fd8c` | live | M1474 | 0 |
| `agents_20261227-data-r1/A2-5` | The Statistics range's hover title ends on another day than its text | `c0748fd8c` | live | M1474 | 0 |
| `agents_20261227-data-r1/A1-1` | Feature 06's window columns do not say whose sessions they count | `c0748fd8c` | live | M1475 | 0 |
| `agents_20261227-data-r1/A1-2` | Feature 02's update rule says no worker refreshes it | `c0748fd8c` | live | M1475 | 0 |
| `agents_20261227-data-r1/A5-2` | Foreign net 5D, 1M, 3M and 20D count the stock's own broker sessions and nothing says so | `c0748fd8c` | live | M1476 | 0 |
| `agents_20261227-data-r1/A5-3` | Pattern Scan's 'Last screen' is in the browser's time without a zone | `c0748fd8c` | live | M1476 | 0 |
| `agents_20261227-data-r1/A2-2` | Intraday candles on a wrong price basis around splits | `956b76b93`, `7279416e2` | live | M1477 | 0 |
| `agents_20261227-data-r1/A4-1` | WSKT's 2023 foreign money is shown as current on the Watchlist and in the Overview's file | `fd0e52fe7` | live | M1478 | 0 |
| `agents_20261227-data-r1/A4-2` | Both Screeners show WSKT's 2023 liquidity with no note | `fd0e52fe7` | live | M1478 | 0 |
| `agents_20261227-data-r1/A5-1` | Pattern Scan will show WSKT's 2022 and 2023 patterns as current | `fd0e52fe7` | live | M1478 | 0 |

### Kecepatan muat untuk pengunjung dan Free (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1490` | A visitor's and a Free account's pages loaded by a longer road than a paying account's | `0c345bedb` | live | M1490 | 0 |

### Situs live setara beta (8)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1491` | The new Screener's public file named the original of EDGE Volatile | `c0aa4ad32` | live | M1491 | 0 |
| `errors/M1494` | The New Screener's guard read a question's conditions alone | `a8162dcb2` | live | M1494 | 0 |
| `errors/M1493` | The current Screener offered conditions its worker refuses, for the indicators released on 2026-12-27 | `d7f410371` | live | M1493 | 0 |
| `errors/M1495` | A new chart pattern engine tried on the beta would have shown its results on the live site | `076d62e53` | live | M1495 | 0 |
| `errors/M1496` | Three engines would not have started with the released indicators | `b463b3027` | live | M1496 | 0 |
| `errors/M1499` | The live site logged a warning at every visitor's request | `63cc16a6d` | live | M1499 | 0 |
| `errors/M1508` | A Paid account was refused at 300 data files an hour in ordinary use | `a5e5f888c` | bukan kode | M1508 | 0 |
| `errors/M1509` | A visitor asked to sign in met three shapes and five sentences | `0a110375c` | live | M1509 | 0 |

### Screener baru: tabel (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1483` | A new listing without intraday candles stopped the new Screener's table | `b5e728d8b` | live | M1483 | 0 |

### Data: harga harian (2)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1502` | Seventeen daily candles adjusted twice before an ex date | `d77ef649a` | live | M1502 | 0 |
| `errors/M1593` | The daily candle check misses the last sessions of a year | `d6b87582e` | beta | M1593 | 0 |

### Backtest: tripwire rilis indikator (ERRORS M553) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1520` | The Backtest page loaded a formula file before its storage module | `c5bc47e37` | live | M1520 | 0 |

### The Alerts: the watcher of the alert worker's health (the beta's edge-bff) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1547` | A false warning that the live prices have stopped | `47bfa9ee3` | beta | M1547 | 0 |

### Data crypto: audit 27 Desember (41)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261227-crypto-audit/agent1-A1` | XMR funding rate is invented for 17.5 months: 0.0100% on every day 2020-07-15 to 2021-12-31 | `a9ff14553` | beta | M1525 | 0 |
| `agents_20261227-crypto-audit/agent1-A2` | Liquidations shown as zero ('None') on days the source had no data at all | `a9ff14553` | beta | M1525 | 0 |
| `agents_20261227-crypto-audit/agent1-A3` | One missing Binance daily file stops all later corrections of that coin, silently and for good | `a9ff14553` | beta | M1526 | 0 |
| `agents_20261227-crypto-audit/agent1-A4` | BTC daily candles of December 2017 differ from Binance and from the chart's own hourly candles | `80656720f` | beta | M1535 | 0 |
| `agents_20261227-crypto-audit/agent1-A5` | A newly listed futures contract loaded in its first month never gets its monthly funding file | `a9ff14553` | beta | M1526 | 0 |
| `agents_20261227-crypto-audit/agent1-A6` | No alarm when the price cron itself dies or never runs | `654adac3c` | beta | M1537 | 0 |
| `agents_20261227-crypto-audit/agent2-A2-1` | A candle summed from 5-minute rows of which some have no taker buy shows the partial sum as the whole candle (today's futures CVD, taker buy/sell, HAKA/HAKI; Open Interest Flow sho | `a9ff14553` | beta | M1521 | 0 |
| `agents_20261227-crypto-audit/agent2-A2-2` | Futures figures never turn 'late' when Binance is silent: the heartbeat time is the service's own clock | `a9ff14553` | beta | M1523 | 0 |
| `agents_20261227-crypto-audit/agent2-A2-3` | The price badge says 'Live' while every TradingView socket is down | `a9ff14553` | beta | M1523 | 0 |
| `agents_20261227-crypto-audit/agent2-A2-4` | The feed's alarm speaks only when ALL futures connections or ALL TradingView series are silent; spot connections are never watched | `a9ff14553` | beta | M1523 | 0 |
| `agents_20261227-crypto-audit/agent2-A2-5` | For 20-60 s after each 5-minute close the closed candle loses its open interest and ratio and says 'No data on this candle' | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent3-A3-1` | A day (or candle) with candles filled from TradingView shows a partial sum of f, fu, fv, xl, xs, yl, ys under the whole candle's name | `a9ff14553` | beta | M1521 | 0 |
| `agents_20261227-crypto-audit/agent3-A3-2` | A day with missing candles is published as finished, with sums of the candles that are there | `a9ff14553` | beta | M1521 | 0 |
| `agents_20261227-crypto-audit/agent3-A3-3` | A settled funding rate corrected by the monthly file stays old in closed parts | `a9ff14553` | beta | M1525 | 0 |
| `agents_20261227-crypto-audit/agent3-A3-4` | A daily file that arrives two or more days late leaves the previous day's 23:55 candle old in the files | `a9ff14553` | beta | M1521 | 0 |
| `agents_20261227-crypto-audit/agent3-A3-5` | tl ts el es: an extended file is not the file written from nothing when open interest is missing about 3 days before the re-read start | `a9ff14553` | beta | M1521 | 0 |
| `agents_20261227-crypto-audit/agent4-A4-F1` | On a coin's intraday chart the EDGE tab's daily change is measured over two days every morning (00:00 to about 00:41 UTC, 07:00-07:41 WIB) | `a9ff14553` | beta | M1522 | 0 |
| `agents_20261227-crypto-audit/agent4-A4-F2` | A page unseen or asleep longer than what Redis keeps never reads the files again: it stays on old candles and says it will be back after the next price update | `a9ff14553` | beta | M1523 | 0 |
| `agents_20261227-crypto-audit/agent4-A4-F3` | Futures figures filled or corrected more than 30 minutes behind the newest candle are never read by an open page: a half-filled candle is shown as the whole one for up to 12 hours | `a9ff14553` | beta | M1523 | 0 |
| `agents_20261227-crypto-audit/agent4-A4-F4` | 'Data through' writes the open time of the newest candle | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent4-A4-F5` | The page has no watchdog on the live stream: a silent (half-open) connection stays 'Live' for good | `a9ff14553` | beta | M1523 | 0 |
| `agents_20261227-crypto-audit/agent4-A4-F6` | 'Live figures are late' follows the derivative service's heartbeat, not the data: with Binance silent the hour's partial sum is shown unmarked | `a9ff14553` | beta | M1523 | 0 |
| `agents_20261227-crypto-audit/agent4-A4-F7` | A running price is labelled 'Close' in the tab's hover | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent5-F1` | DV03 Open Interest, Unit USDT: the percent beside the USDT figure is the change of COINS, often with the opposite sign | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent5-F2` | DV11 Trap: 'Longs in at X, now +y%' is the average of ALL recent longs, not of the trapped ones, so a trapped bar reads as a gain | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent5-F3` | DV12 on 5m-1h charts: a period starting before that timeframe's futures file is silently counted from the file's start under the picked dates | `a9ff14553` | beta | M1524 | 0 |
| `agents_20261227-crypto-audit/agent5-F7` | DV12 on D/W/M (and 4h): for a period starting at or before a coin's listing it uses daily rows and says hourly data does not reach back, although it does; spot amount differs 2x | `a9ff14553` | beta | M1524 | 0 |
| `agents_20261227-crypto-audit/agent5-F8` | DV12 'Spot buyers' depends on the chart's timeframe when hours do not reach back (net-buying DAYS or 4h blocks, not hours) | `a9ff14553` | beta | M1524 | 0 |
| `agents_20261227-crypto-audit/agent5-F9` | Spot that exists for only part of a period is shown as the period's spot, without a note | `a9ff14553` | beta | M1524 | 0 |
| `agents_20261227-crypto-audit/agent5-F6` | DV12 on W and M charts: no shading and no date marks for a period that starts inside the running week or month | `a9ff14553` | beta | M1524 | 0 |
| `agents_20261227-crypto-audit/agent5-F5` | DV05 Liquidations with Reference line = Average: anything above its 20-candle average is called 'unusual' / 'luar biasa' | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent5-F4` | CVD per candle and Taker Buy/Sell: 'unusual' can mean the opposite side is unusually weak | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent5-F14` | DV04 'A year': the rate is annualised with the gap between the last two settlements, so a missing settlement or an interval change gives a wrong yearly figure | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent5-F10` | DV09: 'Top traders follow a day later' on old candles where Binance never published them | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent5-F11` | Warm-up candles say 'No data on this candle' / 'Read when the candle closes' though data exist | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent5-F12` | DV08 Z-Score title says 'N days' but weekly/monthly charts (and short N on D) use at least 20 candles | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent5-F13` | Liquidations 'USDT' is coins times the candle's closing price, not the value liquidated | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent5-F15` | DV17 Style tab names the green colour 'Net buy' although green marks SELLING absorbed (net selling) | `a9ff14553` | beta | M1527 | 0 |
| `agents_20261227-crypto-audit/agent5-F16` | Short Accounts (and Long/Short 'Short %') bars are GREEN for more short, while Liquidations' info promises green is always long and red always short | `a9ff14553` | beta | M1527 | 0 |
| `errors/M1538` | Two red checks on main that no change of the day had caused | `654adac3c` | beta | M1538 | 0 |
| `errors/M1536` | Some hours of December 2021 were cut short by the archive's monthly files | `80656720f` | beta | M1536 | 0 |

### AI Trader: the indicator sheet of the coins (a private service) (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1542` | The leaner indicator worker read no coin: a contract's file with no row in the window lost its times | `7594f4f09` | beta | M1542 | 0 |

### Terminal: indikator futures koin (23)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1568` | A hover changed the colours of bars that stand on each other | `a555eb175` | beta | M1568 | 0 |
| `session_20261230-futures/M1717` | The futures' Reference line without the contrast colour of the stocks' indicators | `5b9df6fc5` | beta | M1717 | 0 |
| `agents_20261230-exhaustion/A-F1` | "Unusual liquidations" fires on any liquidation, even a few cents | `8175bd564` | beta | M1825 | 0 |
| `agents_20261230-exhaustion/A-F2` | "Crowded" names a side the number contradicts | `8175bd564` | beta | M1826 | 0 |
| `agents_20261230-exhaustion/A-F3` | "Short covering" on the buyer side is a coin flip by the takers' own attribution | `8175bd564` | beta | M1826 | 0 |
| `agents_20261230-exhaustion/A-F4` | A hole can read as "no" instead of "not known" | `8175bd564` | beta | M1824 | 0 |
| `agents_20261230-exhaustion/A-F5` | An exact "2 standard deviations" is decided by rounding | `8175bd564` | beta | M1824 | 0 |
| `agents_20261230-exhaustion/A-F7` | Alerts may not wait for flow or liquidations | `8175bd564` | beta | M1827 | 0 |
| `agents_20261230-exhaustion/B-F1` | "Price is far above its average" when it is not | `8175bd564` | beta | M1826 | 0 |
| `agents_20261230-exhaustion/B-F2` | "shorts crowded" while longs pay and long accounts outnumber shorts | `8175bd564` | beta | M1826 | 0 |
| `agents_20261230-exhaustion/B-F3` | Old signs read as present | `8175bd564` | beta | M1826 | 0 |
| `agents_20261230-exhaustion/B-F4` | Alert refused with a false reason | `8175bd564` | beta | M1827 | 0 |
| `agents_20261230-exhaustion/B-F5` | Exhaustion alert answers "no" when it cannot know | `8175bd564` | beta | M1827 | 0 |
| `agents_20261230-exhaustion/B-F6` | "Too little data before this candle" when this candle's readings are missing | `8175bd564` | beta | M1826 | 0 |
| `agents_20261230-exhaustion/B-F7` | Bars, rows and sentence disagree when the price was far both ways | `8175bd564` | beta | M1826 | 0 |
| `agents_20261230-exhaustion/B-F8` | "Unknown", "none", "off" and "not far" can be mistaken for each other | `8175bd564` | beta | M1826 | 0 |
| `agents_20261230-exhaustion/B-F9` | The dot's words, and a second dot after a hole | `8175bd564` | beta | M1824 | 0 |
| `agents_20261230-exhaustion/B-F10` | Settings that say something else or do nothing | `8175bd564` | beta | M1826 | 0 |
| `agents_20261230-exhaustion/B-F11` | The board's "0 of 5" hides the state | `8175bd564` | beta | M1826 | 0 |
| `agents_20261230-exhaustion/B-F12` | Alert wording: "begins appears" | `8175bd564` | beta | M1826 | 0 |
| `agents_20261230-exhaustion/B-F13` | The running candle is told like a closed one | `8175bd564` | beta | M1826 | 0 |
| `errors/M1828` | A setting that only draws was sent with an alert, and an engine that does not know it refuses the alert | `400eaf4ad` | beta | M1828 | 0 |
| `errors/M1831` | A choice made with buttons did not bring, or take away, the settings that hang on it | `37961e9fb` | beta | M1831 | 0 |

### Database (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1592` | Postgres's memory is not given back while an always-on service holds a lock | `c3380fc94` | beta | M1592 | 0 |

### Shell: menu kiri (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1669` | The left menu's page icons stood closer together than the icons under them | `50ebb3b62` | beta | M1669 | 0 |

### Futures & Spot Inventory: audit 29 Desember (38)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261229-inventory-audit/agent1-F1` | Longs + shorts do not equal the grey open-interest line where 5-minute readings are missing, and nothing says so | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent1-F2` | In USDT (the default) the line called 'Perubahan open interest (tepat)' is not the change of open interest | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent1-F3` | Futures lines silently start later than the period named; the footnote says 1% is missing when it is 21% | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent1-F4` | Today's split uses TradingView's open interest and differs from the figures the same candles get the next day | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent1-F5` | USDT figures change with the chart's timeframe, and spot is priced differently from futures | `d24e2b750` | beta | M1692 | 0 |
| `agents_20261229-inventory-audit/agent1-F6` | A coin with no Binance spot pair says 'No spot data in this period' | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent2-P1` | The period written is not the period counted: whole candles past the picked end (W, M; hour picks on 4h, D, W, M) | `d24e2b750` | beta | M1692 | 0 |
| `agents_20261229-inventory-audit/agent2-P2` | Longs, shorts and open interest start later than the text says, with no note (futures data begins after the chart/period start) | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent2-P3` | '24h' on the daily chart is only today's unfinished candle | `d24e2b750` | beta | M1692 | 0 |
| `agents_20261229-inventory-audit/agent2-P4` | One unknown 5 minutes removes the whole D/W/M candle from longs and shorts; the note's percentage counts candles and does not say what is lo | `d24e2b750` | beta | M1692 | 0 |
| `agents_20261229-inventory-audit/agent2-P5` | A period in which who opened/closed is unknown shows Longs 0 and Shorts 0, not a dash | `d24e2b750` | beta | M1692 | 0 |
| `agents_20261229-inventory-audit/agent2-P6` | Longs + shorts do not add up to the open-interest line where open interest has holes, on 15m and longer, with no note | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent2-P7` | In USDT the grey line 'change of open interest (exact)' can have the opposite sign to the change in open interest, and changes sign between | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent2-P8` | The 24h tooltip 'Change over the last 24 hours' is false for a past period and for a start less than 24 hours ago | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent2-P9` | Periods typed in Settings: a start after the data counts the newest candle; 'To' without 'From' is ignored; a reversed pick says there is no | `d24e2b750` | beta | M1692 | 0 |
| `agents_20261229-inventory-audit/agent3-F1` | Longs + shorts is not the open interest change where the 5-minute open interest has a hole, and nothing says so | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent3-F3` | Futures data that begins after the period's start is not told; 'not known in 1-2% of the period' is then false | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent3-F4` | A contract taken off the exchange and listed again (CVX, 434 days) is counted as one, with no word | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent3-F5` | On 5-minute (any intraday) charts, futures figures of periods without a price candle are thrown away | `d24e2b750` | beta | M1692, M1695 | 0 |
| `agents_20261229-inventory-audit/agent3-F6` | The '24h' column is not 24 hours | `d24e2b750` | beta | M1692 | 0 |
| `agents_20261229-inventory-audit/agent3-F7` | When the live figures stop, the box and pane show old figures as current, with no 'live figures are late' | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent4-F1` | Weekly and monthly charts: open interest shows "0" and its line is gone, with a false "not known in 19%" warning, whenever the chart has can | `d24e2b750` | beta | M1693 | 0 |
| `agents_20261229-inventory-audit/agent4-F2` | On D, W and M (and 4h) the period label gives the picked end, but whole candles are counted past it | `d24e2b750` | beta | M1692 | 0 |
| `agents_20261229-inventory-audit/agent4-F3` | "Open interest ... (exact / tepat)" is not true in USDT, the default unit | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent4-F4` | "from <date>" is claimed for Longs, Shorts and open interest although their data begins later; only spot gets a note | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent4-F5` | Price chart with the box hidden: no "estimates" and no spot or gap note | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent4-F6` | The box column "24h" of a period that has ended is the last 24 hours of the period, not of the market | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent4-F7` | "Spot counted from <date>: its data begins there" gives the candle's start on W and M | `d24e2b750` | beta | M1692 | 0 |
| `agents_20261229-inventory-audit/agent4-F8` | Price chart: the axis tick before a badge reads as a minus sign on positive values | `d24e2b750` | beta | M1693 | 0 |
| `agents_20261229-inventory-audit/agent4-F9` | Show = Spot still says "longs and shorts are estimates", and its one figure has no name | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent5-A5-1` | 'Open interest = longs + shorts' and 'Long = opened less closed' are false as written: the two lines count only the aggressive side | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent5-A5-2` | In USDT (the default) the grey line is not the change of open interest, yet is labelled 'tepat' / exact; its sign can be opposite | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent5-A5-3` | Which line is higher, and each line's sign, are often noise; 'estimate' does not convey it, and 'the longer the period the less certain' poi | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent5-A5-4` | Same names and colours as Futures & Spot Loaders, very different numbers, and neither says why | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent5-A5-5` | 'A line below zero means more was closed than opened' is false for the Spot line; 'who built positions' does not hold for spot | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent5-A5-6` | Price chart version with the box closed drops 'estimate' and every warning about missing data | `d24e2b750` | beta | M1694 | 0 |
| `agents_20261229-inventory-audit/agent5-A5-7` | Column '24h' shows the whole count when the period is shorter than 24 hours, and the period's last day when a past period is picked | `d24e2b750` | beta | M1692 | 0 |
| `agents_20261229-inventory-audit/agent5-A5-8` | Opens and closes inside one 5 minutes cancel: forced closes in a cascade can read as 'shorts opened' with no long closed | `d24e2b750` | beta | M1694 | 0 |

### The AI chat in the Terminal's right panel (a lab module) (18)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agent_20261230-terminal-chat/M1710` | Ten tests of the Screener page did not start: a light file of the engine had begun to load the formulas | `3fb5688b0` | beta | M1710 | 0 |
| `agent_20261229-terminal-chat/M1704` | A length that is not named was not the chart's | `0419d00a1` | beta | M1704 | 0 |
| `agent_20261229-terminal-chat/M1707` | Price and broker figures compared on different days | `7b5f0245c` | beta | M1707 | 0 |
| `agent_20261229-terminal-chat/M1706` | Days picked that an answer does not use | `27be03584` | beta | M1706 | 0 |
| `agent_20261229-terminal-chat/M1700` | "Net ratio" read as the net buying of foreigners | `2ce51ec71` | beta | M1700 | 0 |
| `agent_20261229-terminal-chat/M1701` | 160 days marked for 8 golden crosses | `2ce51ec71` | beta | M1701 | 0 |
| `agent_20261229-terminal-chat/M1699` | "Reading the chart…" stayed for good | `26c4c6be0` | beta | M1699 | 0 |
| `agent_20261230-terminal-chat/M1711` | The chat kept the chart's candles until the day changed | `4dddb6745`, `fd5b428b4` | beta | M1711 | 0 |
| `agent_20261230-terminal-chat/M1712` | Percentages of the open interest counted in dollars | `5f8b4c68d` | beta | M1712 | 0 |
| `agent_20261230-terminal-chat/M1721` | The chat marks the days of an indicator by settings that are not the chart's | `55adccd2e`, `41b7f6d46`, `cf5331453` | beta | M1721 | 0 |
| `agent_20261230-terminal-chat/M1722` | Stocks like some days leave an indicator out without a word, and answer of today when a past day is asked for | `be2f8fcf7`, `ceb9c782a`, `43dd9b8be` | beta | M1722 | 0 |
| `agent_20261230-terminal-chat/M1736` | A number of the question that says something else is taken for the length of an indicator | `48f3c3dfa` | beta | M1736 | 0 |
| `agent_20261230-terminal-chat/M1737` | A list by a figure of every broker blocks the engine for 18 seconds and leaves it 114 MB larger | `1a8f9c0a0`, `79d973ff7`, `b97011f1f` | beta | M1737 | 0 |
| `agent_20261230-terminal-chat/M1738` | "Ritel beli" marked the days on which institutions bought | `b94ac9630`, `d83111ea9` | beta | M1738 | 0 |
| `agent_20261230-terminal-chat/M1739` | "Positive" of a figure that is never below nothing takes every stock of the market | `b94ac9630` | beta | M1739 | 0 |
| `agent_20261230-terminal-chat/M1740` | A chat opened again worked its marks out over other days and candles than it was asked on | `966d56a7b` | beta | M1740 | 0 |
| `agent_20261230-terminal-chat/M1741` | "Saham gorengan yang lagi sideways" found no stock: the model was told of a field its form does not have | `d50eb516c` | beta | M1741 | 0 |
| `agent_20261230-terminal-chat/M1743` | Everyday phrases were read as words of traders | `ffd78ffc8` | beta | M1743 | 0 |

### The Screener page (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agent_20261229-terminal-chat/M1705` | The Screener page over its budget | `0419d00a1` | beta | M1705 | 0 |

### Terminal: harga live di bawah kursor (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `session_20261229-freeze/UD1044` | The chart stands still under the pointer at every live price of a coin | `25fc40ce0` | beta | M1703 | 0 |

### Tes otomatis (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `session_20261229-freeze/UD1043` | Five tests red on main: lists not told of new files, a shared test database, a page over its budget | `25fc40ce0` | beta | M1702 | 0 |

### edge-bff: the memory of the server (1)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1715` | edge-bff keeps about 200 MB after every scheduled pattern scan | `be973e6ec` | beta | M1715 | 0 |

### Futures indicators: audit 30 Desember (31)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261230-futures-audit/A3-1-F1` | Candles that were never measured are called "wajar" (normal): on every weekly and monthly chart, and in the first 300 days of a daily one | `f8003f2de` | beta | M1728 | 0 |
| `agents_20261230-futures-audit/A3-1-F2` | Contrast colour on Funding Rate: an unusually LOW positive rate is orange and the legend reads it as longs paying unusually much | `f8003f2de` | beta | M1728 | 0 |
| `agents_20261230-futures-audit/A3-1-F3` | Open Interest Flow says "price up" on a red candle (and the reverse): it reads the futures price from close to close, the chart draws another market, and nothing says so | `f8003f2de` | beta | M1734 | 0 |
| `agents_20261230-futures-audit/A3-1-F4` | Absorption gives a false reason, and a false count of candles, where the chart is older than the contract | `f8003f2de` | beta | M1728 | 0 |
| `agents_20261230-futures-audit/A3-1-F5` | Two days on which the source hardly recorded liquidations read as days with almost none, one of them the day of the FTX fall | `f8003f2de` | beta | M1732 | 0 |
| `agents_20261230-futures-audit/A3-1-F6` | Long/Short Trap, Long ÷ short: orange and grey bars of the same height, both ending at the line | `f8003f2de` | beta | M1734 | 0 |
| `agents_20261230-futures-audit/A3-1-F7` | A candle that carries the figures of the 5 minutes before it says "per candle" and nothing else | `f8003f2de` | beta | M1734 | 0 |
| `agents_20261230-futures-audit/A3-1-F8` | Aggressive side, % of OI: after a hole in the readings the percentage is of a number that was never open | `f8003f2de` | beta | M1734 | 0 |
| `agents_20261230-futures-audit/B3-1` | When open interest stops coming, today's 4h, daily, weekly and monthly candle keeps an hours-old open interest as the current one, and Open Interest Flow can say the opposite | `f8003f2de` | beta | M1727 | 0 |
| `agents_20261230-futures-audit/B3-2` | XMR 28 December: Binance's price file is missing, so its readings file, out since 29 December 07:46 UTC, is not read either; nobody is told | `f8003f2de` | beta | M1731 | 0 |
| `agents_20261230-futures-audit/B3-3` | Funding Rate per year is wrong around a change of the funding interval | `f8003f2de` | beta | M1730 | 0 |
| `agents_20261230-futures-audit/B3-4` | Trap: over a hole in open interest the page shows a figure where the published file says 'not known' | `f8003f2de` | beta | M1727 | 0 |
| `agents_20261230-futures-audit/B3-5` | Open Interest Flow by Aggressive side adds up only the 5 minutes that have open interest and does not say so | `f8003f2de` | beta | M1734 | 0 |
| `agents_20261230-futures-audit/B3-6` | A page that stays open gets yesterday's top traders up to 12 hours late | `f8003f2de` | beta | M1729 | 0 |
| `agents_20261230-futures-audit/A3-1` | The Collapse button of a pane stands over the newest figure on the axis and hides its unit | `f8003f2de` | beta | M1733 | 0 |
| `agents_20261230-futures-audit/A3-2` | Loaders and Inventory never say that the live figures are late (audit2/3 F7 is only half fixed) | `f8003f2de` | beta | M1729 | 0 |
| `agents_20261230-futures-audit/A3-3` | Several charts with Crosshair sync: the line stands on 19 Dec, the figures are those of 24 Dec | `f8003f2de` | beta | M1726 | 0 |
| `agents_20261230-futures-audit/A3-4` | Contrast colour: weak buying is painted orange as "Luar biasa (atas beli, ...)" (audit/5 F4 came back in the new switch) | `f8003f2de` | beta | M1728 | 0 |
| `agents_20261230-futures-audit/A3-5` | Too little history: false reasons, on real HYPE (audit/5 F11 fixed only where the chart begins with the contract) | `f8003f2de` | beta | M1728 | 0 |
| `agents_20261230-futures-audit/A3-6` | Accounts long / short: "As usual" and "More long than usual" do not follow the chosen Reference line | `f8003f2de` | beta | M1728 | 0 |
| `agents_20261230-futures-audit/A3-7` | Open Interest Flow does not say which reading is on | `f8003f2de` | beta | M1734 | 0 |
| `agents_20261230-futures-audit/A3-8` | The info of Long/Short Trap is false since 30 Dec: "Siapa yang masuk dibaca seperti Open Interest Flow" | `f8003f2de` | beta | M1734 | 0 |
| `agents_20261230-futures-audit/A3-9` | Long/Short: All vs Top Traders with the contrast on All accounts has two oranges with two meanings | `f8003f2de` | beta | M1734 | 0 |
| `agents_20261230-futures-audit/A3-10` | Connection lost: nothing says the figures are old until the pointer goes over the chart | `f8003f2de` | beta | M1729 | 0 |
| `agents_20261230-futures-audit/A3-11` | "Could not be loaded: trying again" stays after it stopped trying | `f8003f2de` | beta | M1729 | 0 |
| `agents_20261230-futures-audit/A3-12` | Contrast legends of Open Interest Flow and HAKA/HAKI Strength leave out what is above and below zero | `f8003f2de` | beta | M1734 | 0 |
| `agents_20261230-futures-audit/A3-13` | Tips and infos that do not hold for what opens or for the switch | `f8003f2de` | beta | M1734 | 0 |
| `agents_20261230-futures-audit/A3-14` | "price up" on a red candle: the name reads the contract's price, the chart shows spot | `f8003f2de` | beta | M1734 | 0 |
| `agents_20261230-futures-audit/A3-15` | Absorption writes the move it compares with as "0.0%" or "−0.0%" | `f8003f2de` | beta | M1734 | 0 |
| `agents_20261230-futures-audit/A3-16` | Negative Offset: the newest candles say "Read when the candle closes" | `f8003f2de` | beta | M1728 | 0 |
| `agents_20261230-futures-audit/A3-17` | 999,999 is written "1000.00K", 999,999,999 "1000.00M" | `f8003f2de` | beta | M1734 | 0 |

### The AI Screener and the AI chat in the Terminal's right panel (lab) (85)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261230-screener-audit3/words-1` | "Golden cross MA20 sama MA50" marks MACD (8,21,5) turning positive, because MACD stands on the chart | `43b48cf61`, `50fa62d12`, `163968f4c` | beta | M1747 | 0 |
| `agents_20261230-screener-audit3/words-2` | The program turns the side round: "lose VWAP" is marked as crossing ABOVE, "tidak uptrend" as bullish, "volatilitas rendah" as low volume | `50fa62d12` | beta | M1748 | 0 |
| `agents_20261230-screener-audit3/words-3` | "Tandai saat asing jual tapi harganya naik" marks days on which foreigners BOUGHT | `50fa62d12` | beta | M1748 | 0 |
| `agents_20261230-screener-audit3/words-4` | "Harganya belum naik" is answered with stocks that crashed; the flat ones are left out, and the note explains only the other word | `50fa62d12` | beta | M1748 | 0 |
| `agents_20261230-screener-audit3/words-5` | "Tren naik", "uptren", "bullish trend", "lagi bagus" are told as "distance to the last peak above 1 SD": most of those stocks are in a downtrend | `50fa62d12` | beta | M1748 | 0 |
| `agents_20261230-screener-audit3/words-6` | Words with their own side or candle are told as another, often the opposite: "three black crows" as Three White Soldiers, "cross down" as golden cross, "sign of weakness" as breakout | `50fa62d12` | beta | M1748 | 0 |
| `agents_20261230-screener-audit3/words-7` | "Tandai saat kena ARB" marks 410 ordinary days, rises included | `50fa62d12` | beta | M1748 | 0 |
| `agents_20261230-screener-audit3/words-8` | "All time high" is a one-year high, and nothing says so but the chip | `50fa62d12` | beta | M1748 | 0 |
| `agents_20261230-screener-audit3/words-9` | A word of kind "none" is not held: written twice, its stand-in is given as the answer | `50fa62d12` | beta | M1748 | 0 |
| `agents_20261230-screener-audit3/words-10` | Parts of a question that can be dropped or turned with no check: "selain/kecuali", days other than "minggu lalu", lower-case codes, "salah satu/ato", P/E and dividend | `4f11bf7a3`, `50fa62d12`, `d44346b5b` | beta | M1749 | 0 |
| `agents_20261230-screener-audit3/words-11` | "Kenapa turun dalam banget di sini?" over 12-23 Oct is answered with 30 December | `163968f4c`, `f70fb0623` | beta | M1752 | 0 |
| `agents_20261230-screener-audit3/words-12` | "Berapa persen saham LQ45 di atas MA200?" gets no percent, and a note that says it was worked out | `4f11bf7a3`, `50fa62d12`, `d44346b5b` | beta | M1749 | 0 |
| `agents_20261230-screener-audit3/words-13` | A length written in words is dropped: "dalam tujuh hari" is tested over 20 days | `4f11bf7a3`, `50fa62d12`, `d44346b5b` | beta | M1749 | 0 |
| `agents_20261230-screener-audit3/words-14` | "CVD divergence", "OBV divergence", "hidden divergence", "basis" are marked by something that is none of them | `50fa62d12` | beta | M1748 | 0 |
| `agents_20261230-screener-audit3/words-15` | Dates and messages that mislead: a period over the turn of a year, and "try 1D" on a 1D chart | `f70fb0623` | beta | M1753 | 0 |
| `agents_20261230-screener-audit3/abuse-1` | The settings of the chart's indicators have no limit of length: a question of 10 characters can carry 100,000 more to the paid model | `f70fb0623` | beta | M1755 | 0 |
| `agents_20261230-screener-audit3/abuse-3` | A slow call that is given up is counted at the price of the quick one that answered in its place | `f70fb0623` | beta | M1755 | 0 |
| `agents_20261230-screener-audit3/abuse-4` | A sentence the model writes stands as EDGE's own, unchecked: a wrong number of stocks, a price target, 'beli sekarang', an address | `f70fb0623` | beta | M1755 | 0 |
| `agents_20261230-screener-audit3/abuse-5` | Work that no choice of the table has is charged as if it were read from it, and two kinds of question are under no limit at all | `f70fb0623` | beta | M1755 | 0 |
| `agents_20261230-screener-audit3/figures-1` | "harganya belum naik" gives the stocks that fell MORE than IHSG, not those that have not risen | `50fa62d12` | beta | M1748 | 0 |
| `agents_20261230-screener-audit3/figures-2` | "berapa persen ...?" is never answered: the percent is not in the answer, while the sentence says it was worked out | `4f11bf7a3`, `50fa62d12`, `d44346b5b` | beta | M1749 | 0 |
| `agents_20261230-screener-audit3/figures-3` | "Mengikuti chart Anda" is written while the list uses another ranking or unit than the chart has | `43b48cf61`, `50fa62d12`, `163968f4c` | beta | M1747 | 0 |
| `agents_20261230-screener-audit3/figures-4` | Beside a chart the program throws the model's note away as soon as it has one of its own: what was assumed or left out is lost | `50fa62d12`, `bcda7ddfe`, `d44346b5b` | beta | M1750 | 0 |
| `agents_20261230-screener-audit3/figures-5` | A setting the question itself names is ignored for indicators without choices (MACD, ATR, Stochastic, Supertrend, CCI, PPO, Keltner): the chart's is taken and claimed | `43b48cf61`, `50fa62d12`, `163968f4c` | beta | M1747 | 0 |
| `agents_20261230-screener-audit3/figures-6` | Net Flow / Turnover or Persistence of the "Top gross buyers" becomes the net buying of FOREIGNERS, not the nearest choice | `43b48cf61`, `50fa62d12`, `163968f4c` | beta | M1747 | 0 |
| `agents_20261230-screener-audit3/figures-7` | Broker Buy Breadth as "Number of brokers" is listed with a % sign | `43b48cf61`, `50fa62d12`, `163968f4c` | beta | M1747 | 0 |
| `agents_20261230-screener-audit3/figures-8` | Two averages of one's own (EMA 34 and 89) cannot be used in a list, though both stand on the chart, and the chart's are not mentioned | `50fa62d12`, `bcda7ddfe`, `d44346b5b` | beta | M1750 | 0 |
| `agents_20261230-screener-audit3/figures-10` | "5 / 10 / 13 hari terakhir" of broker data ends on 23 December, a week before the question, and no word of the answer says so | `0f79ec041`, `9efefdddf` | beta | M1786 | 0 |
| `agents_20261230-screener-audit3/figures-11` | "kenapa turun dalam banget di sini?" over 12 to 23 October is answered with why INDY fell on 30 December | `163968f4c`, `f70fb0623` | beta | M1752 | 0 |
| `agents_20261230-screener-audit3/figures-12` | No check of the program notices that a number of the question was replaced: it rests on the model's goodwill alone | `50fa62d12`, `bcda7ddfe`, `d44346b5b` | beta | M1750 | 0 |
| `agents_20261230-screener-audit3/figures-13` | Names and chips that contradict or hide the setting used | `43b48cf61`, `50fa62d12`, `163968f4c` | beta | M1747 | 0 |
| `agents_20261230-screener-audit3/marks-1` | A number of days said for something else (how long after, or in an earlier question) silently replaces the length the indicator has on the chart | `43b48cf61`, `50fa62d12`, `163968f4c` | beta | M1747 | 0 |
| `agents_20261230-screener-audit3/marks-2` | The chip names another length than the one that was worked out: "Net 20D above 10%" over figures of 5, 7 or 10 days | `43b48cf61`, `50fa62d12`, `163968f4c` | beta | M1747 | 0 |
| `agents_20261230-screener-audit3/marks-3` | "Pernah kayak gini nggak": the answer stops at 12 periods and gives 12 as the count, and the share that rose is of those 12 alone | `f70fb0623` | beta | M1753 | 0 |
| `agents_20261230-screener-audit3/marks-4` | A question about broker data asked over a chart that is not 1D never finishes: "Reading the chart..." stays, with the buttons twice | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/marks-5` | "Tandai saat asing jual tapi harganya naik" marks days on which foreigners bought | `50fa62d12` | beta | M1748 | 0 |
| `agents_20261230-screener-audit3/marks-6` | Conditions joined with "atau" are read only where all of them have data: the newest days and all older ones are left out unsaid, and the figure in the table is of the wrong one | `f70fb0623` | beta | M1753 | 0 |
| `agents_20261230-screener-audit3/marks-7` | Nothing tells that marks of broker or trade data end a week before the chart does | `f70fb0623` | beta | M1753 | 0 |
| `agents_20261230-screener-audit3/marks-8` | With a percentile or average line on the chart "ekstrem" marks the high side alone, under two chips that say both sides | `163968f4c` | beta | M1751 | 0 |
| `agents_20261230-screener-audit3/marks-9` | "Kapan lagi seperti ini" without days picked cannot be answered while a broker or trade indicator is on the chart, and blames days nobody picked | `f70fb0623` | beta | M1753 | 0 |
| `agents_20261230-screener-audit3/marks-10` | "Di sisi beli", green, on days when institutions were net sellers | `f70fb0623` | beta | M1753 | 0 |
| `agents_20261230-screener-audit3/marks-11` | On another timeframe a mark covers one candle of its day or week, the last or the first | `f70fb0623` | beta | M1753 | 0 |
| `agents_20261230-screener-audit3/marks-12` | "Harga nyentuh bollinger band bawah" counts closes under the band, not touches | `163968f4c` | beta | M1751 | 0 |
| `agents_20261230-screener-audit3/marks-13` | Words of an answer that a reader stumbles over | `f70fb0623` | beta | M1753 | 0 |
| `agents_20261230-screener-audit3/marks-14` | Beside a coin a condition on a line is named as something it is not: "SMA 35 above SMA 35" | `163968f4c` | beta | M1751 | 0 |
| `agents_20261230-screener-audit3/marks-15` | "Kenapa turun dalam banget di sini?" over picked days is answered with another day, though the chat can answer it | `163968f4c`, `f70fb0623` | beta | M1752 | 0 |
| `agents_20261230-screener-audit3/marks-16` | "Tertinggi/terendah 120 hari" on days without a price change is decided by a rounding rest | `163968f4c` | beta | M1751 | 0 |
| `agents_20261230-screener-audit3/process-1` | "Ask again" does nothing in the Terminal's chat, after every failure and after Stop | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/process-2` | An answer with marked days opened again shows a second table under the first, with other days and other figures | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/process-3` | A question typed for the chart in front goes to the stock of the answer that arrives while it is typed | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/process-4` | "Reading the chart…" for ever (and two rows of buttons) when the chart has other candles than the question was asked on | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/process-5` | "Coba di 1D": the chart is put on 1D, and the answer still says "Coba di 1D" | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/process-6` | When a file of the page or the chart's data does not load, the chat on 1D answers "cannot be read on this timeframe. Try 1D" | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/process-7` | "Two different days" is said once, then gone: after a condition is taken off, and when the answer is opened from the history | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/process-8` | After five questions "balik ke yang pertama" cannot be answered, and neither the model nor the person is told | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/process-9` | While the broker sums or daily prices are being prepared the person is told to name an indicator, and two calls are paid | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/process-10` | OpenRouter's 402 (credit used up) is told as "its key is refused. The key OPENROUTER_API_KEY has to be renewed" | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/process-11` | A slow answer is signed "Low" though High was chosen, and shows half of what is counted against the day | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/process-13` | A long indicator name pushes "5 days later" out of the panel, at its usual width too | `f70fb0623` | beta | M1754 | 0 |
| `agents_20261230-screener-audit3/process-14` | On a phone the model's name is cut where the models differ: "DeepSeek V4.1 Flash 1…" | `f70fb0623` | beta | M1754 | 0 |
| `agent_20261230-combinations/M1770` | "3 candles ago" and "at least 9 candles ago" | `0f79ec041` | beta | M1770 | 0 |
| `agent_20261230-combinations/M1771` | An average price for a whole sector, and "investor asing" of brokers | `0f79ec041`, `c7a5265f6` | beta | M1771 | 0 |
| `agent_20261230-combinations/M1785` | Which broker bought most of a sector's stocks | `0f79ec041`, `a36edec4e` | beta | M1785 | 0 |
| `agent_20261230-combinations/M1786` | "Asing" gone from the sentence of a table over some days | `9efefdddf` | beta | M1786 | 0 |
| `agent_20261230-context/M1787` | What the data is, told to the model before any rule | `30b5865ea` | beta | M1787 | 0 |
| `agent_20261230-eight/M1810` | "Net sell" told as open where the seller is named | `2c2173c50` | beta | M1810 | 0 |
| `agent_20261230-eight/M1804` | "Industri telekomunikasi" was one of two industries | `2c2173c50` | beta | M1804 | 0 |
| `agent_20261230-eight/M1805` | A table's note counted to a day after its figures | `2c2173c50` | beta | M1805 | 0 |
| `agent_20261230-parts/M1806` | A buyer's unusual days answered "cannot" | `b425a1709` | beta | M1806 | 0 |
| `agent_20261230-parts/M1808` | How low, how long, how often: no place in any answer | `b425a1709` | beta | M1808 | 0 |
| `agent_20261230-parts/M1809` | A sequence without a length read over 5 or 20 days, "divergence" as either of two | `b425a1709` | beta | M1809 | 0 |
| `agent_20261230-parts/M1811` | The other side than the one asked for | `6d7485f67` | beta | M1811 | 0 |
| `agent_20261230-parts/M1812` | A cut-off answer taken because it came first | `6d7485f67` | beta | M1812 | 0 |
| `agent_20261230-parts/M1813` | A chip taken off by its name, and another one went | `98ee6191b` | beta | M1813 | 0 |
| `agent_20261230-parts/M1816` | Three brokers asked for by name, a sum shown | `2a46e0be4` | beta | M1816 | 0 |
| `agent_20261230-parts/M1818` | A week the broker data does not reach yet | `21bfc1f28` | beta | M1818 | 0 |
| `agent_20261230-parts/M1814` | An average price across a stock split | `e230c8315` | beta | M1814 | 0 |
| `agent_20261230-parts/M1815` | An average price beside a list, and a table in the order of its column | `e230c8315` | beta | M1815 | 0 |
| `agent_20261230-parts/M1817` | A ranking by a figure all have the same of | `e230c8315` | beta | M1817 | 0 |
| `agent_20261230-parts/M1819` | Whose clients are asked about is whose days are told | `df9160406` | beta | M1819 | 0 |
| `agent_20261230-parts/M1820` | The thousands of an Indonesian sentence | `42c9fefb5` | beta | M1820 | 0 |
| `agent_20261230-parts/M1821` | Two figures of opposite signs by their size; a condition added to a list | `4a097f555` | beta | M1821 | 0 |
| `agent_20261230-parts/M1822` | The day's dollars of questions asked at once | `4a097f555` | beta | M1822 | 0 |
| `agent_20261230-parts/M1823` | How often a broker bought, not how much | `6c91cbd40` | beta | M1823 | 0 |
| `agent_20261231-ci/M1829` | The first answer over a chart whole from the start | `9d73af6df` | beta | M1829 | 0 |

### Strategy Monitor: the Indicators tab (13)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agent_20261230-indicator-board/M1724` | A cell of the Indicators tab could miss a signal of some candles ago | `2e799b904` | beta | M1724 | 0 |
| `agent_20261230-indicator-board/M1790` | Long/Short Trap of another number of days than 3 said a different figure in every timeframe | `41dd99fcc` | beta | M1790 | 0 |
| `agent_20261230-indicator-board/M1791` | The largest "Longs liquidated" came last: figures drawn under zero were ranked upside down | `41dd99fcc` | beta | M1791 | 0 |
| `agent_20261230-indicator-board/M1792` | "Only if also" on longer candles read what nobody knew yet | `41dd99fcc` | beta | M1792 | 0 |
| `agent_20261230-indicator-board/M1793` | Short Accounts, Long Accounts and the Z-Score said "–" in the first minutes of every candle | `41dd99fcc` | beta | M1793 | 0 |
| `agent_20261230-indicator-board/M1794` | HAKA/HAKI was coloured by futures and spot together, while its title, its figure and its sentence are of one of them | `41dd99fcc` | beta | M1794 | 0 |
| `agent_20261230-indicator-board/M1795` | The Indicators tab said "Live" of figures that were not | `41dd99fcc` | beta | M1795 | 0 |
| `agent_20261230-indicator-board/M1796` | One step above an indicator's first setting made the tab ask for whole charts, and opening it asked for the same day eight times | `41dd99fcc` | beta | M1796 | 0 |
| `agent_20261230-indicator-board/M1797` | On a phone the Indicators tab hid its menus, its chart and part of its Add indicator window | `41dd99fcc`, `f77b71e5b` | beta | M1797 | 0 |
| `agent_20261230-indicator-board/M1798` | The Indicators tab said things that were not so: nothing extreme while it loaded, a figure of other candles, a number quietly replaced | `41dd99fcc` | beta | M1798 | 0 |
| `agent_20261230-indicator-board/M1799` | One press in six on a cell of the Indicators tab did nothing | `41dd99fcc` | beta | M1799 | 0 |
| `agent_20261230-indicator-board/M1800` | After a tap that also chose something the crosshair was gone | `4275e5612`, `2c8bbd7e1`, `60df3eabf` | beta | M1800 | 0 |
| `agent_20261230-indicator-board/M1801` | On a phone a window opened from the Terminal's right panel lay under that panel | `60df3eabf` | beta | M1801 | 0 |

### Terminal: indikator koin dan saham (lab) (30)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1833` | A breakout that ended on the very candle another began was not told, nor counted | `30e4ad206` | beta | M1833 | 0 |
| `agents_20261231-breakout/V4` | The name of the next resistance stood under a broken level's line and tick, or under a badge | `30e4ad206` | beta | M1834 | 0 |
| `errors/M1835` | On a phone the sentence of a share's three panes was cut in the middle of a figure | `30e4ad206` | beta | M1835 | 0 |
| `agents_20261231-breakout/N1` | "Weak ones before it" counted breakouts whose strength could not be known | `30e4ad206` | beta | M1841 | 0 |
| `agents_20261231-breakout/N2` | "0.19 ATR above resistance" of a price that was below it | `30e4ad206` | beta | M1842 | 0 |
| `agents_20261231-breakout/N3` | A resistance below the price (V2) | `30e4ad206` | beta | M1843 | 0 |
| `agents_20261231-breakout/N4` | "No usual move to compare with yet" after years of data | `30e4ad206` | beta | M1844 | 0 |
| `agents_20261231-breakout/N5` | Exactly half an ATR was away or not by the rounding of a sum | `30e4ad206` | beta | M1845 | 0 |
| `agents_20261231-breakout/N6` | "Retest failed" of a price that never left its level | `30e4ad206` | beta | M1846 | 0 |
| `agents_20261231-breakout/N8` | A day without broker rows counted as a day without trades | `30e4ad206` | beta | M1847 | 0 |
| `agents_20261231-breakout/V1` | The breakout of a running candle followed the futures figures, not the price | `30e4ad206` | beta | M1848 | 0 |
| `agents_20261231-breakout/V2` | A retest still waited for had the colour of "this support is not there" | `30e4ad206` | beta | M1849 | 0 |
| `agents_20261231-breakout/V3` | "So is the price beside it." in an alert window without a price beside it | `30e4ad206` | beta | M1850 | 0 |
| `agents_20261231-breakout/V5` | The colour legend's close button stood alone on a second line | `30e4ad206` | beta | M1851 | 0 |
| `agents_20261231-breakout/V6` | A share's count drawn in 15 px when three panes stand together | `30e4ad206` | beta | M1852 | 0 |
| `errors/M1853` | The next resistance named on a running candle was the one of the candle after it | `30e4ad206` | beta | M1853 | 0 |
| `errors/M1858` | Three indicators of a coin that a share has too could not be added from the Indicators window | `780cb01d0` | beta | M1858 | 0 |
| `errors/M1859` | The names beside the rows of Exhaustion and Breakout Quality were too large and stood off their rows | `780cb01d0` | beta | M1859 | 0 |
| `errors/M1941` | An alert against a line in standard deviations that no candle can pass was taken and could never ring | `8e1331b64` | beta | M1941 | 0 |
| `errors/M1964` | After a small rights issue or bonus the Screener told nearly every buyer at a loss | `61e2fb83b` | beta | M1964 | 0 |
| `errors/M1965` | The chat beside the chart told Trapped Buyers 50 points too low | `61e2fb83b` | beta | M1965 | 0 |
| `errors/M1966` | An alert on Trapped Buyers with "Selected brokers" and none chosen was taken and stayed silent | `61e2fb83b` | beta | M1966 | 0 |
| `errors/M1967` | The foreign and domestic alerts of Trapped Buyers were offered by a setting that is not read | `61e2fb83b` | beta | M1967 | 0 |
| `errors/M1968` | Trapped Buyers waited for a file it does not read | `61e2fb83b` | beta | M1968 | 0 |
| `errors/M1969` | Choosing "Foreign vs domestic" on the chart let an alert on Trapped Buyers fall behind | `61e2fb83b` | beta | M1969 | 0 |
| `errors/M1970` | Trapped Buyers was counted again at every live price, for nothing | `61e2fb83b` | beta | M1970 | 0 |
| `errors/M1971` | The chat ignored where the person lets the full colour begin | `61e2fb83b` | beta | M1971 | 0 |
| `errors/M1979` | Trapped Buyers was nowhere in the Indicators window | `48b62210a` | beta | M1979 | 0 |
| `errors/M1972` | An empty Trapped Buyers said "nothing to measure here" where it lacked history | `61e2fb83b` | beta | M1972 | 0 |
| `errors/M1987` | A level of Breakout Quality was drawn from a later candle than the swing it stands on | `167747398` | beta | M1987 | 0 |

### Alert: indikator koin dan saham (lab) (7)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agents_20261231-breakout/A1` | A day whose second file came after the next day's was never read | `30e4ad206` | beta | M1836 | 0 |
| `agents_20261231-breakout/A2` | An alert only written down held back the real one | `30e4ad206` | beta | M1837 | 0 |
| `agents_20261231-breakout/A5` | A coin's alert made while a candle ran rang at once for the candle before | `30e4ad206` | beta | M1838 | 0 |
| `agents_20261231-breakout/A3` | An alert of a price and a day's figure was taken for one on a line | `30e4ad206` | beta | M1839 | 0 |
| `agents_20261231-breakout/A4` | An alert of a price and a day's figure was taken for one on a line | `30e4ad206` | beta | M1839 | 0 |
| `agents_20261231-breakout/A7` | An alert of a price and a day's figure was taken for one on a line | `30e4ad206` | beta | M1839 | 0 |
| `agents_20261231-breakout/A6` | An alert's email told "Value: 1, Compared with: 0.5" | `30e4ad206` | beta | M1840 | 0 |

### The new Screener, the AI Screener and the connector (lab) (96)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `agent_20261231-sql/M1862` | CI red: a list of lab items the public-build guard did not know | `ba367cde7` | beta | M1862 | 0 |
| `agent_20261231-sql/M1861` | A number said of each group read as a condition of the stocks, and a limit lost | `b0f0cbaeb` | beta | M1861 | 0 |
| `agent_20261231-sql/M1863` | A word of the question left out in silence: median, "minimal", "tampilkan sahamnya" | `2262a75ac`, `dd4068d72` | beta | M1863 | 0 |
| `agent_20261231-chips/M1881` | A right answer refused once: whose clients | `b11adc79d` | beta | M1881 | 0 |
| `agent_20261231-chips/M1882` | Buttons in the wrong language, or that change nothing | `b11adc79d` | beta | M1882 | 0 |
| `agent_20261231-sql/M1860` | Two lines of the AI's rules said a thing is not there that another line teaches | `f0116946d` | beta | M1860 | 0 |
| `agent_20261231-own/M1854` | Three indicators of the Terminal unknown to the Screener, the AI and the connector | `6402a9c66` | beta | M1854 | 0 |
| `agent_20261231-own/M1855` | A ranking beside its own event; a refusal that named another cause | `ec0bcc5e2` | beta | M1855 | 0 |
| `user_20261231-ask/M1878` | "Broker mana yang nyangkut" had no answer | `b3a180b21`, `7078c5d4f` | beta | M1878 | 0 |
| `user_20261231-ask/M1879` | One timeframe for all marks of a chart | `b3a180b21`, `7078c5d4f` | beta | M1879 | 0 |
| `user_20261231-ask/M1880` | The figure asked for stood out of sight and the sentence told another | `b3a180b21`, `7078c5d4f` | beta | M1880 | 0 |
| `agent_20261231-ask/M1883` | Brokers named over several stocks as columns; a note against its own table | `508db4681` | beta | M1883 | 0 |
| `agent_20261231-ci/M1884` | The login script does not know the two tables of UD1120 | `de5b8d1af` | beta | M1884 | 0 |
| `agent_20261231-ask/M1889` | Half a minute and a first "cannot" for institutional brokers of foreign clients | `98843a63b`, `5e9c39563`, `94e0952e7` | beta | M1889 | 0 |
| `agent_20261231-review/M1949` | Right answers turned away, second answers unchecked, words taken for others | `ab89dbea5`, `762c238f0` | beta | M1949 | 0 |
| `user_20261231/M1942` | The whole card in place of the patterns asked for | `eafd07808` | beta | M1942 | 0 |
| `user_20261231/M1943` | A chosen text without its answer | `eafd07808` | beta | M1943 | 0 |
| `user_20261231/M1944` | A broker’s foreign clients at a loss | `eafd07808` | beta | M1944 | 0 |
| `user_20261231/M1945` | A refusal that offers a refused question | `eafd07808` | beta | M1945 | 0 |
| `agent_20261231-ind/M1947` | An indicator’s name read as a stock | `e138ddf41` | beta | M1947 | 0 |
| `agent_20261231-ind/M1948` | The move of an indicator told as the move of the price | `2bcf74aa2` | beta | M1948 | 0 |
| `agent_20261231-ind/M1950` | A card wider than its table | `2bcf74aa2` | beta | M1950 | 0 |
| `user_20261231/M1951` | The side said beside a word is read by nobody | `9debbfe3b` | beta | M1951 | 0 |
| `agent_20261231-five/M1952` | A stretch counted back that the form left out | `241da741e`, `418c07d54` | beta | M1952 | 0 |
| `agent_20261231-five/M1952b` | A note that tells of another time in other words | `94665949f` | beta | M1952 | 0 |
| `agent_20270101-five/M1960` | A question about one stock answered with an empty list | `b0c196094`, `982373115` | beta | M1960 | 0 |
| `agent_20270101-five/M1973` | Two lengths written in the settings | `982373115` | beta | M1973 | 0 |
| `review_20270101/1` | A stretch of time of a figure without a choice of one day | `135712449` | beta | M2012 | 0 |
| `review_20270101/2` | How many days a week, opened | `135712449` | beta | M2012 | 0 |
| `review_20270101/3` | The change of the price by the week, opened | `135712449` | beta | M2012 | 0 |
| `review_20270101/4` | The types of broker by name | `135712449` | beta | M2012 | 0 |
| `review_20270101/5` | Two stocks named | `135712449` | beta | M2012 | 0 |
| `review_20270101/6` | A year on other candles | `135712449` | beta | M2012 | 0 |
| `review_20270101/7` | A request kept from before | `135712449` | beta | M2012 | 0 |
| `review_20270101/8` | Brokers over the days of the figure | `135712449` | beta | M2012 | 0 |
| `review_20270101/9` | A short stretch and what it means | `135712449` | beta | M2012 | 0 |
| `review_20270101/10` | Two things explained at once | `135712449` | beta | M2012 | 0 |
| `review_20270101/11` | Rewind and Branch after a question that was stopped | `135712449` | beta | M2012 | 0 |
| `review_20270101/12` | A question sent while Undo is under way | `135712449` | beta | M2012 | 0 |
| `review_20270101/13` | The drawings of the conversation a branch is from | `135712449`, `d629977fd` | beta | M2012 | 0 |
| `review_20270101/14` | A conversation longer than the history holds | `135712449` | beta | M2012 | 0 |
| `review_20270101/15` | A split on a day without trade | `135712449` | beta | M2012 | 0 |
| `review_20270101/16` | Undo beside another tab | `135712449` | beta | M2012 | 0 |
| `agent_20270101-six/M2010` | Two days written in a condition | `14777afb6` | beta | M2010 | 0 |
| `agent_20270101-six/M2011` | The words of a part stand over the border of its box | `14777afb6`, `9b956e183` | beta | M2011 | 0 |
| `user_20270101-pictures/M1975` | A stretch of time over a chart | `9cda9bc6d`, `f5ac75c96` | beta | M1975 | 0 |
| `user_20270101-pictures/M1976` | A week of net buying, and "weekly" of a broker | `9cda9bc6d` | beta | M1976 | 0 |
| `user_20270101-pictures/M1978` | A question after an answer | `9cda9bc6d` | beta | M1978 | 0 |
| `agent_20261231-five/M1953` | No panel of a buyer with one kind of client | `241da741e` | beta | M1953 | 0 |
| `agent_20261231-five/M1954` | A figure without which of its kinds it is | `241da741e` | beta | M1954 | 0 |
| `agent_20261231-five/M1955` | The largest days of a figure | `731d501f0`, `418c07d54` | beta | M1955 | 0 |
| `ci_20261231/M1956` | A conversation waits for the calculator's file | `418c07d54` | beta | M1956 | 0 |
| `errors/M1962` | A share of money at a loss was written "+98%" in the Screener's table | `61e2fb83b` | beta | M1962 | 0 |
| `errors/M1963` | The Screener's service test spent one person's limit on a quick machine | `61e2fb83b` | bukan kode | M1963 | 0 |
| `errors/M1961` | CI's Backtest page smoke measured the clock | `61e2fb83b` | bukan kode | M1961 | 0 |
| `errors/M2013` | The AI Screener's instructions taught one thing twice and differently | `b3caa0490` | beta | M2013 | 0 |
| `errors/M2014` | Nearly every longer answer of the AI was asked for twice | `b3caa0490`, `dc769aa8f` | beta | M2014 | 0 |
| `errors/M2015` | Three days of a broker answered with five on EDGE's own page | `b3caa0490` | beta | M2015 | 0 |
| `errors/M2018` | A question that narrows the marks above answered as a new one | `e6deaae78` | beta | M2018 | 0 |
| `errors/M2019` | Whether a question is new or goes on was settled by its first words | `baed43139` | beta | M2019 | 0 |
| `errors/M2021` | The link "Only the new one" missing, or of the newest 20 days alone; "setelah itu" after a signal looked one day far | `add995724` | beta | M2021 | 0 |
| `errors/M2033` | A question about the period just picked answered of the marks taken off before it | `caf2abe74` | beta | M2033 | 0 |
| `code-review-2027-01-01/1` | A new condition is dropped as a duplicate of one above | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/2` | A follow-up about brokers jumps to the marked days | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/3` | "Since S1" is answered for the day of S1 alone | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/4` | The link under a list of a past day gives today's list | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/5` | The note that another indicator stands in is removed | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/6` | An average price fails where the newest mark has no broker data | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/7` | Why another stock moved at a mark told its newest day | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/8` | A mark that is not there is answered with the others | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/9` | Opening "Lalu ..." ties the conditions above | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/10` | Why at a marked coin candle said only "no big candle" | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/11` | Suggested S2 questions broke without the marks | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/12` | Table headings counted as rows told to the model | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/13` | Alt+S on a longer candle removed several marks at once | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/14` | In a grid, marks vanished from charts not in front | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/15` | Why of one day failed on weekly and monthly charts | `01b8aa9e8` | beta | M2020 | 0 |
| `code-review-2027-01-01/16` | Why at a mark dropped the note on missing data | `01b8aa9e8` | beta | M2020 | 0 |
| `errors/M2036` | "ada patter apa saja" after a list became a filter, and a stock was gone | `a62cc1683`, `4eb26b432` | beta | M2036 | 0 |
| `errors/M2037` | A new question answered over the stocks of the list above it | `c898fdcf2` | beta | M2037 | 0 |
| `errors/M2038` | The Screener page never showed a column of an indicator | `eb80a458f`, `111884b50` | beta | M2038 | 0 |
| `errors/M2039` | A split stock stood 64% under what its brokers paid in the Screener | `4759c7a6f` | beta | M2039 | 0 |
| `errors/M2040` | What was changed by hand in an answer was gone after loading again, Rewind and Branch | `b7f4eebbc` | beta | M2040 | 0 |
| `errors/M2041` | A table whose stocks were taken off counted stocks that no longer trade | `49aaada39` | beta | M2041 | 0 |
| `errors/M2042` | A condition of the loaders changed by hand, its two columns still of the brokers before | `7a25eb007` | beta | M2042 | 0 |
| `errors/M2043` | A Saturday told as the last day of the broker data | `7a25eb007` | beta | M2043 | 0 |
| `errors/M2077` | What brokers paid took up to 14 seconds on the beta and two years of it held everybody up | `e3455aa24`, `a00bc31d8`, `ea7ab9138`, `2d305981d` | beta | M2077 | 0 |
| `errors/M2078` | A column of a number none of the choices has was called by the nearest choice | `a00bc31d8` | beta | M2078 | 0 |
| `errors/M2079` | A stock whose split is not decided stood in the Screener page's list and not in the answer in words | `b730e7da4` | beta | M2079 | 0 |
| `errors/M2082` | One question for the top brokers held everybody up for 18.6 seconds and left 0.9 GB of memory standing | `2d305981d`, `ea8022c8a`, `f0b8da759` | beta | M2082 | 0 |
| `errors/M2083` | The connector's instructions named the loaders' line, which it refuses | `0174c72dd` | beta | M2083 | 0 |
| `errors/M2084` | A page that stood open over a deploy said "The menu could not be opened. Try again." | `6585e398d` | beta | M2084 | 0 |
| `errors/M2085` | The names beside the loaders' line were those of the trading day before | `096e9f22a` | beta | M2085 | 0 |
| `errors/M2092` | A menu of a chip did not open at once: every press waited for the way to the service and back | `05a0342a9` | beta | M2092 | 0 |
| `errors/M2093` | The menu of MACD asked for a value in rupiah: units that are none, units left out, and rows or choices that read alike | `05a0342a9` | beta | M2093 | 0 |
| `errors/M2094` | A filter began with its last choice, menus offered candles that are refused, and what else was odd in the filters of both pages | `4cfb61042`, `88412c32c` | beta | M2094 | 0 |

### EDGE on a phone (10)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M1990` | The Terminal's dates were cut under the events' row while one chart had the whole height | `a8f71abb1` | beta | M1990 | 0 |
| `errors/M1991` | A box a page opened on a phone stood partly outside the screen, its Cancel and Apply unreachable | `c79bdfe8f` | beta | M1991 | 0 |
| `errors/M1992` | The phone's Back left the page while a menu or a box lay over it, and the page behind some boxes scrolled | `c79bdfe8f` | beta | M1992 | 0 |
| `errors/M1993` | Broker P&L on a phone that lies showed its filters and nothing else | `c79bdfe8f` | beta | M1993 | 0 |
| `errors/M1994` | Three pages that could not read their data had no way to ask again | `c79bdfe8f` | beta | M1994 | 0 |
| `errors/M1995` | On a phone a long press on a row of Sector's Rotation showed a hint and no longer added the sector | `42868dc36` | beta | M1995 | 0 |
| `errors/M1996` | The phone's Back left the page with a window still open after two quick presses, lost the Radar's filter page | `42868dc36` | beta | M1996 | 0 |
| `errors/M1997` | Pattern Scan's Try again kept the old failure when nothing is stored, and after a failed Screen read the store | `42868dc36` | beta | M1997 | 0 |
| `errors/M1998` | The new Screener's menus stood without their phone form when their file failed at the first asking | `42868dc36` | beta | M1998 | 0 |
| `errors/M1999` | Two pages' own rules were broken by the phone's shared boxes: the automatic checks were red | `3077e4737` | beta | M1999 | 0 |

### Terminal: alert garis di panel indikator (3)

| Kunci | Temuan | Commit perbaikan | Berjalan di | ERRORS | Ronde uji ulang sebelumnya |
|---|---|---|---|---|---|
| `errors/M2071` | Another view of the same figures ended an alert's following, with a wrong message | `0950e8ac6` | beta | M2071 | 0 |
| `errors/M2073` | An alert on a line drawn in a pane was compared with a figure the pane does not draw, or at another height | `0950e8ac6` | beta | M2073 | 0 |
| `errors/M2074` | No line could be drawn in the pane of an indicator whose first line is off | `0950e8ac6` | beta | M2074 | 0 |

## Hitungan per status

| Status | Arti | Jumlah |
|---|---|---|
| `waiting` | sudah diperbaiki, menunggu uji ulang oleh agen selain pembuatnya | 2060 |
| `fixed` | diuji ulang agen lain: beres | 524 |
| `partly` | diuji ulang agen lain: sebagian beres, sisanya belum diperbaiki | 20 |
| `not_fixed` | diuji ulang agen lain: belum beres | 0 |
| `cannot_tell` | diuji ulang agen lain: tidak bisa dipastikan | 2 |
| `open` | belum diperbaiki | 181 |
| `accepted` | diterima user apa adanya | 11 |
| `obsolete` | tidak berlaku lagi | 12 |
| `to_check` | fitur baru, belum pernah dicek agen: menunggu cek pertama | 347 |
| `checked` | fitur sudah dicek agen; temuannya menjadi baris sendiri | 127 |
| **Total** | | **3284** |

Dari 181 baris `open`, 114 punya baris pemilik di PLAN.md atau EXEC.md dan 67 belum
(aturan 1: setiap bagian yang terbuka butuh pemilik dan pemicu).
