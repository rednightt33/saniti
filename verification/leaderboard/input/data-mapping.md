# Leaderboard (Flow · Participants · Nego + Cash) — peta data per panel

File: `EDGE_Leaderboard_flow-participants-nego.html` · 6 Desember 2026

Cara membaca:
- **SX** = file overview yang sudah ada di backend (`overview-series`, `overview-meta`, `overview-day`, schema 1). Datanya asli.
- **ext** = bagian baru yang diusulkan (PROPOSED). Detail tiap field ada di `leaderboard-flow-data-contract.json`.
- **Kalau tidak ada** = yang tampil di mode backend bila datanya belum dikirim. Di mode ini tidak pernah ada angka dummy.

Grup broker dipilih dari filter bar: Investor (All / Foreign / Domestic), Brokers (All / Chosen) dan Broker class. Kalau filternya **Foreign atau Domestic + semua broker + semua kelas**, angkanya dihitung dari SX (domestic net = −foreign net). Grup lain dibaca dari `ext.groups[groupKey]`, dan halaman memintanya ke backend saat grup itu dipilih.

## Flow

| Panel | Judul | Sumber di mode backend | Kalau tidak ada |
|---|---|---|---|
| f1 | Top net foreign buy / sell | SX `day.stocks.fnet_1d/5d/1m`; Custom: `ext.daily.fnet`; grup lain: `ext.groups` | Custom menunggu `daily.fnet`; 1D/5D/1M tetap jalan |
| f2 | Foreign buy ÷ sell | `ext.stocks.fbuy_1d/fsell_1d/fbuy_5d/fsell_5d`; Custom: `ext.daily.fgross` + `daily.fnet` | Menunggu |
| f3 | Top 3 buyers vs top 3 sellers | `ext.stocks.top3_score_1d/5d/10d`, `top3_buyers/sellers`; Custom: `ext.daily.tb3` | Menunggu |
| f4 | Net foreign vs price | SX `fnet_5d` + `r5d`; tag z/persentil dari `ext.stocks.foreign_z5/pctl5`, atau diturunkan dari `ext.daily.fnet` | Panel jalan; tag z kosong |
| f5 | Concentrated net buying | `ext.concentration[1/5/20].k/cr3` | Menunggu |
| f6 | Institution vs retail | `ext.stocks.inst_retail_20d/5d`, `inst_top_broker/share`; Custom: `ext.daily.ir` | Menunggu |

## Participants

| Panel | Judul | Sumber | Kalau tidak ada |
|---|---|---|---|
| p1 | Net flow per session | Foreign/Domestic: SX `series.flow`; grup lain: `ext.groups[k].market.net/share/buy` | Menunggu grup |
| p2 | Foreign sector rotation | Seri harian grup: `ext.daily.fnet` (Foreign/Domestic) atau `ext.groups[k].daily.fnet` | Menunggu seri harian |
| p3 | Net flow by sector | Net per saham grup; persentil sektor dihitung dari seri harian yang sama | Persentil tampil "—" bila seri harian tidak ada |
| p4 | Largest net buy and net sell | `day.stocks.fnet_*` atau `ext.groups[k].stocks` | Menunggu grup |
| p5 | Consistency vs strength | Hari beli dari seri harian grup + net ÷ nilai | Menunggu seri harian |
| p6 | Net buy days, last 20 sessions | Seri harian grup | Menunggu seri harian |
| sp-net | Group net per stock (tabel) | Sama dengan p4 | Menunggu grup |
| sp-cons | Most consistent buying (tabel) | Hari beli 20/5/60 dari seri harian; kolom *Acc. days 20D* | Menunggu seri harian; *Acc. days* tampil "—" (definisi belum disepakati) |

## Nego + Cash Transaction

Semua panel b1–b6 membaca `ext.nonreg.events` (satu baris per crossing). Total, peringkat, histori dan premi dihitung di halaman dari daftar itu. Kalau datanya tidak ada, keenam panel menunggu.

| Panel | Judul | Catatan |
|---|---|---|
| b1 | Non-regular value per session | Nego dan Cash per sesi, 60 sesi |
| b2 | Largest non-regular value | Peringkat per saham |
| b4 | Every crossing | Satu baris per crossing |
| b6 | Foreign: non-regular vs Regular board | Sisi Regular board dari SX `series.flow` |
| b3 | Non-regular value vs own history | Butuh histori event ≥ 1 tahun untuk rata-rata 1Y |
| b5 | Premium and discount crossings | `prem_pct` = harga crossing ÷ close Regular − 1 |

## Tidak dipakai oleh ketiga tab ini
`ext.bars` (OHLC harian) dan kolom teknikal `ext.stocks` (vol_ratio, vol_z, high/low 52 minggu, ADX, cross EMA, vol_change) hanya dipakai tab Technical dan Cross-angle di Leaderboard lengkap.

## Tambahan 1.2
| Elemen | Sumber | Catatan |
|---|---|---|
| Warna kode dan label Domestic/Foreign di dialog Brokers | `ext.brokers.type[]` (atau `side[]` / `foreign[]`) | Tanpa itu: mayoritas `buyer_foreign` / `seller_foreign` di crossing; preview: dummy (tertulis di dialog) |
| Broker class di Nego + Cash | `ext.brokers.cls[]` | Crossing ikut bila pembeli **atau** penjual di kelas itu. Tanpa `cls` di mode backend: tombol nonaktif |
| Universe: Sector / Industry | `meta` sektor dan industri tiap saham (sudah ada) | Jumlah = saham di universe Liquidity yang aktif |
| Universe: Index | `ext.index` (PROPOSED) | Kolom disembunyikan sampai ada |
