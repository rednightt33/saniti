# Rumus Broker P&L (dev)

<!-- explained-for: broker_pnl.py=217bcfb53e50a28507f3f83592e3c094, terminal-api broker_pnl.py=7ebad7860940236a6bdac5584cba3fd5, broker_pnl_criteria.json=b936503a72da34df78bbe610368bc285, worker figures.ts=8feb39d0bdd22bbe208205747e535e39, worker answers.ts=0ccfb383a00bff2b3e3f22ed4413d271, worker round.ts=d18627bb0f55ceb69f086a8952151402, feature_09_universe=ce225bc0171edf958da5dbf20ab3d9da, feature_09_sessions=c30849fcdb62dcf7faa6985e55b5ede6, feature_09_walk_step=7b9009ffe571097ecec6981ef8a9af27, feature_09_positions=f1a6ea0d3ca719c253665c167a8ae7fd, feature_09_stock_days=3d793e8caadc9d0b8c2f864c4ac8eb3d, feature_09_stock_figures=184a66d9848b393f5fe484b0c7ed2a26, feature_09_aggregate=3919f6f030ff9d5b72754dab5799dd74, refresh_feature_09=080b1e23409975412a772e9e5c5e4320 -->

Dokumen ini menjelaskan **setiap angka halaman Broker P&L** (tab "Broker P&L" di EDGE) dengan bahasa sederhana dan
contoh angka asli dev. Pakai dokumen ini saat ingin mengubah rumus, atau saat bertanya dari mana sebuah angka datang.
Keputusan user yang membentuk rumusnya ada di `EXEC.md` EXEC-BROKER-PNL (UD116-UD126, go "setuju UD126, go P0 sampai
P6", 5 Des 2026); kontrak antarbagian di `verification/broker_pnl/CONTRACT.md`; acuan setiap angka adalah fungsi
`compute()` prototipe (`verification/broker_pnl/prototype/edge-broker-pnl-final.html` baris 1352).

- **Sumber kebenaran:**
  - Fungsi database migrasi `20261206_001`: `feature_09_positions` (jalan setiap broker-side: lot dipegang, harga rata-rata,
    untung/rugi), `feature_09_stock_days` (penutupan, perubahan harga, nilai transaksi per sesi),
    `feature_09_stock_figures` (angka per saham untuk filter apa pun), `refresh_feature_09` (mengisi tabel
    `Feature_09_Broker_*` untuk lima periode tetap) dan `feature_09_aggregate` (pilihan broker atau perilaku).
  - `apps/terminal-publisher/broker_pnl.py`: memanggil refresh lalu menulis file `broker_pnl/*.json.gz` di storage.
  - `apps/terminal-api/app/broker_pnl.py`: kueri pilihan broker/perilaku dan Custom, dengan batasnya.
  - `apps/broker-pnl-worker` (BP-SVC, "Jalankan servis opsi C", 5 Des 2026): service sendiri yang menjawab dua kueri itu
    menggantikan terminal-api (bila edge-bff diberi `BROKER_PNL_WORKER_URL`), dari file broker harian yang dipegang di
    memori, dengan jalan TypeScript halaman yang sama (`model.ts`). Bentuk jawabannya sama persis; angkanya sama dengan
    fungsi PostgreSQL sampai rupiah (bagian 8).
  - Halaman (`apps/edge-bff/broker_pnl`, bagian P5): membaca file itu; jendela saham dan Custom di jendela saham
    mengulang jalan yang sama dalam TypeScript untuk satu saham (diuji sama sampai rupiah terhadap baris SQL).
- **Angka yang berlaku** (periode, batas waktu, antrean, sidik jari kode) ada di bagian paling bawah, ditulis otomatis
  dari kode.
- **Contoh** memakai data asli dev: tanggal broker terbaru **Senin 9 Nov 2026** (harga sudah sampai 4 Des 2026, data
  broker belum), dari job DRYRUN dev `a9575c67` (lihat `DATABASE_CHANGELOG.md`, EXEC-BROKER-PNL P1), dan contoh hitung
  tangan dari gladi lokal (`verification/broker_pnl/db/REHEARSAL.md`). Rupiah ditulis dalam miliar (Rp M) atau
  triliun (Rp T).

## Cara dokumen ini dijaga tetap benar

1. **Setiap push ke GitHub:** tes `scripts/tests/test_broker_pnl_formulas_doc.py` menjalankan
   `scripts/broker_pnl_formulas_doc.py --repo`. Tes merah bila konstanta atau sidik jari di bagian bawah tidak sama dengan
   kode, atau penjelasan di atas ditulis untuk versi kode yang lain (baris `explained-for`).
2. **Setiap hari:** workflow `database-schema-docs.yml` menjalankan `--check`: fungsi-fungsi di database dev harus sama
   dengan isi migrasi terbarunya.
3. **Aturan kerja (AGENTS.md):** setiap perubahan rumus Broker P&L memperbarui dokumen ini di commit yang sama: jalankan
   `python3 scripts/broker_pnl_formulas_doc.py --write`, perbarui penjelasan, samakan baris `explained-for`.

"Sidik jari" = md5 dari isi kode. Sidik jari `broker_pnl.py` juga dipakai publisher sebagai `CODE` (bagian utama
stempel, bagian 7): kalau berubah, publisher me-refresh tabel dan menulis ulang semua file Broker P&L.

---

## Gambaran: dari mana angka datang

```
Feature 05 (broker per hari, board Regular) + harga harian final + daftar saham + keputusan basis aksi korporasi
  ─► refresh_feature_09 (dipanggil publisher setelah putaran broker; sekitar 1-2 menit)
  ─► Feature_09_Broker_Position (per broker-side per periode), _Series (per saham per periode),
     _Stock (per saham per periode per filter bawaan), _Basis (keputusan basis)
  ─► publisher (broker_pnl.py) ─► broker_pnl-meta, broker_pnl-stocks-<periode>, broker_pnl-sides-<periode>
  ─► halaman (tabel, scatter, kartu); filter broker/perilaku lewat terminal-api POST /broker_pnl/aggregate
     (atau broker-pnl-worker POST /v1/aggregate bila edge-bff memakainya: dari file broker harian, bukan PostgreSQL)
harga harian final saja (tanpa data broker, tanpa refresh)
  ─► publisher (broker_pnl.py returns_read) ─► broker_pnl-returns (kolom Price 1W, 1M, 3M, YTD; bagian 6a)
```

| File | Isinya | Kapan diunduh |
|---|---|---|
| `broker_pnl-meta` | tanggal broker (`as_of`), lima periode (awal, jumlah sesi, saham, broker-side, yang masih memegang), daftar sesi sejak 2 Jan 2025, semua saham biasa (nama, sektor, industri), kode broker, keputusan basis yang dipakai (faktor dengan semua digitnya: broker-pnl-worker mengalikan lot dengannya persis seperti SQL; dulu dibulatkan 10 desimal, sehingga faktor di bawah 0,1 kehilangan satu digit), daftar indeks (`lists`, bagian 2), catatan. Sejak UD129 meta tidak lagi menyebut tanggal harga (stempelnya tidak membaca harga sesudah tanggal broker, jadi tanggal itu akan basi); tanggal harga ada di `broker_pnl-returns` | saat halaman dibuka |
| `broker_pnl-stocks-<periode>` | per saham dan filter bawaan (Investor all/D/F × Show all/uw/pf): semua angka tabel (bagian 6) | periode yang dipilih |
| `broker_pnl-sides-<periode>` | per broker-side: hasil jalan (bagian 4) tanpa nilai harian | hanya bila filter Behaviour atau Broker dipakai |
| `broker_pnl-returns` | UD129: tanggal harga terbaru (`prices_through`, juga pil "Prices to" di kepala halaman), horizon (`horizons`: kunci, jumlah sesi, tanggal awal, nama kolom), per saham biasa penutupan terakhir (`close`) dan return tiap horizon (`r_1w`, `r_1m`, `r_3m`, `r_ytd`; bagian 6a), dan catatan "Broker data to …, prices to …" | saat halaman dibuka |

`<periode>`: `20d`, `1m`, `3m`, `6m`, `ytd`.

---

## 1. Sesi dan periode

- **Sesi** = tanggal yang punya data broker (tanggal dagang Feature 05, board apa pun). Di dev ada 440 sesi dari
  2 Jan 2025 sampai 9 Nov 2026, sama persis dengan kalender IHSG (dicek job probe P1).
- **Halaman berakhir di tanggal broker terbaru** (UD121), bukan di tanggal harga. Di dev: 9 Nov 2026, padahal harga
  sudah sampai 4 Des 2026 (catatan "Broker data to …, prices to …", sejak UD129 di file `broker_pnl-returns`).
  Kecualinya hanya kolom Price 1W, 1M, 3M, YTD (UD129, bagian 6a), yang berakhir di tanggal harga terbaru.
- **Periode tetap** (dihitung server sekali per putaran broker): 20D = 20 sesi terakhir, 1M = 21, 3M = 63, 6M = 126,
  YTD = semua sesi tahun tanggal broker. Contoh dev (berakhir 9 Nov 2026): 20D mulai 13 Okt, 1M 12 Okt, 3M 11 Agu,
  6M 6 Mei, YTD 2 Jan 2026 (204 sesi).
- **Custom** (rentang bebas): di beta saja untuk halaman utama, dihitung server saat diminta (`POST /broker_pnl/custom`,
  paling jauh 2 Jan 2025, paling panjang 63 sesi = 3 bulan, sama dengan periode 3M, `MAX_CUSTOM_SESSIONS`, bagian 8;
  keputusan user 2026-12-05 "Untuk custom buat 3 bulan saja"; halaman menolak rentang lebih panjang sebelum bertanya ke
  server, dengan angka sesi 3M dari file meta); di jendela
  saham dihitung halaman sendiri untuk satu saham.
- **Jendela saham dan kartu memakai sesi yang sama dengan tabel** (cek C1207-G02): halaman berjalan di daftar sesi file
  meta, bukan di hari harga saham itu. Sesi tanpa penutupan sendiri (suspensi) memakai penutupan terakhir sebelumnya:
  dihitung naik, tanpa return untuk Corr., lilinnya kosong; sebelum penutupan pertama (saham baru tercatat) tidak ada
  penutupan. Sama dengan SQL dan broker-pnl-worker. Dulu jendela BRAM 3M menulis "58 sessions" dan up share 17/58 =
  29,3%, padahal tabel 17/63 = 27,0%; baris broker pada sesi tanpa penutupan juga terlewat.

## 2. Saham, board dan investor

- **Saham biasa saja** (UD119): `IDX_Stock_Universe` dengan `Security Type` = `stock` (862 di dev). Waran, right, reksa
  dana dan indeks tidak ikut. 21 saham biasa belum punya sektor (`Undefined`, misalnya PLIN, AKKU); mereka tetap ikut
  dan ditulis sektornya "Other" di meta (aturan Overview dan Sector Analysis).
- **Daftar indeks** (`lists` di meta; filter Universe halaman, permintaan pengguna 6 Des 2026: "filter by sektor, by
  industry, ataupun by index"): setiap daftar berjenis `INDEX` yang aktif di tabel `Stock_List` (sumber yang sama dengan
  file referensi `stock_lists` Terminal), dengan tanggal anggotanya (`last_seen_at` putaran stockbit-updater terakhir yang
  memuatnya) dan anggotanya yang termasuk saham halaman ini. Contoh rekaan (tes publisher): LQ45 per 28 Nov 2026 dengan
  anggota BBCA; IDX30 per 28 Nov tanpa anggota di halaman (tetap tertulis, jumlahnya 0); `as_of` blok = tanggal terbaru
  (28 Nov). Tanpa tabel itu (database lama) `lists` bernilai null dan halaman menyebut daftar indeks belum ada. Daftar
  ini ikut meta, jadi diperbarui bersama meta (saat bagian utama stempel berubah, bagian 7), bukan setiap putaran daftar;
  tanggalnya ditampilkan di pemilih filter. Filter itu sendiri dihitung di halaman: dalam satu kelompok (Sektor,
  Industri, Indeks) pilihan digabung dengan ATAU, antarkelompok dengan DAN; saham tanpa daftar tidak cocok dengan pilihan
  indeks mana pun. Tidak ada angka yang berubah karenanya: filter hanya memilih baris.
- **Board Regular saja** (UD117): baris Nego dan Tunai tidak dihitung.
- **Investor** (UD118): `D` = klien domestik, `F` = klien asing dari broker itu (kolom `investor_type` Feature 05: asal
  klien, bukan domisili broker). Satu broker = dua **broker-side**, misalnya `YU-D` dan `YU-F`.

## 3. Dari baris broker ke lot bersih dan harga

Untuk setiap baris Feature 05 (saham, tanggal, broker, investor, Regular):
- **Lot bersih** `n = lot beli − lot jual` hari itu. Hari dengan `n = 0` tidak masuk jalan (tetap masuk nilai transaksi).
- **Harga sisi bersih** `px`: hari beli bersih `nilai beli / (lot beli × 100)`; hari jual bersih
  `nilai jual / (lot jual × 100)`. 1 lot = 100 saham.
- **Basis aksi korporasi** (UD122, sama dengan Backtest): harga yang dipublikasikan sudah disesuaikan untuk aksi
  korporasi, lot broker dari Stockbit tidak selalu. Publisher mengukur setiap aksi (P9) dan memberi status:
  `terms` (harga membawa aksi, lot tidak), `same` (sudah satu basis), `pending` (21 hari setelah ex belum lewat),
  `unresolved`. Untuk setiap aksi `terms` dengan tanggal ex **sesudah** hari baris itu:
  `n × faktor` dan `px ÷ faktor` (nilai rupiah tetap). Beberapa aksi: faktornya dikalikan berurutan tanggal ex.
  Aksi `same`, `pending`, `unresolved` dipakai sebagai faktor 1. Aksi sesudah tanggal broker belum bisa diukur (belum
  ada data broker sesudahnya) dan belum dipakai. Publisher hanya mengirim keputusan untuk saham yang dihitung halaman
  ini (`feature_09_universe`, saham biasa); keputusan waran seperti CYBR-W tidak ikut (ERRORS M591: sebelumnya satu
  keputusan waran membuat `refresh_feature_09` menolak seluruh kiriman).
  - Contoh hitung tangan (saham HNDB, rights issue `terms` faktor 2, ex hari ke-3): beli 10 lot @ Rp 200 sebelum ex
    menjadi 20 lot @ Rp 100; jual 4 lot @ Rp 250 menjadi 8 lot @ Rp 125; pada hari ex beli 8 @ Rp 90 tidak diubah.
  - **Titik ganti basis yang bukan tanggal ex** (cek C1207, temuan B01, 7 Des 2026): Stockbit menyesuaikan split dan
    saham bonus pada setiap baris yang diambil sesudah aksinya. Bila rentang broker diunduh ulang sesudah aksi, lot
    sebelum awal rentang itu tetap di basis lama. PBSA (split 1:2, ex 14 Okt 2026): VWAP Regular ÷ close 1,97-2,03 setiap
    sesi sampai 31 Agu 2026, 0,98-1,01 mulai 1 Sep 2026 (30 sesi sebelum ex). Jendela 21 hari di sekitar tanggal ex
    hanya melihat satu basis, jadi aksinya `same` dan lot sebelum 1 Sep tidak pernah dikalikan 2. Sekarang publisher
    mencari sesi tempat rasio itu melompat sebesar faktor aksinya (`broker_step`, hanya split, reverse split, saham bonus
    dan dividen saham dengan faktor minimal 1,1, mulai dari tanggal ex aksi sebelumnya, paling jauh 730 hari) dan
    menulisnya sebagai baris basis sendiri: tanggalnya 1 Sep 2026, status `terms`, faktor 2, `decided` sama dengan
    aksinya (4 Nov 2026); baris aksinya tetap `same`. Rumus di atas tidak berubah: lot sebelum 1 Sep × 2 dan harga ÷ 2.
    Diukur di dev atas semua split, reverse split dan saham bonus sejak 2021: hanya PBSA yang berubah. Akibatnya untuk
    PBSA per 9 Nov 2026 (harga terakhir Rp 276): YTD 50 dari 95 broker-side berubah, lot yang dipegang 1.940.166 →
    3.263.841 lot, rata-rata biaya Rp 802,64 → Rp 547,09, status XA-D berubah; 6M 16 dari 69 berubah, lot 1.121.907 →
    1.531.503, biaya Rp 464,32 → Rp 365,37; 3M 10 dari 63 berubah, lot 793.025 → 805.537, biaya Rp 334,57 → Rp 333,56,
    status YB-D berubah; 1M dan 20D tidak berubah (`verification/broker_basis_step/`).

## 4. Jalan setiap broker-side

Setiap broker-side mulai **0 lot pada sesi pertama periode** (UD116; posisi sebelum periode tidak diketahui), lalu
sesi demi sesi:
- **Beli bersih** (`n > 0`): harga rata-rata baru = `(rata × lot dipegang + px × n) / (lot dipegang + n)`; lot dipegang
  bertambah `n`.
- **Jual bersih** (`n < 0`): yang terjual dari persediaan `m = min(jumlah dijual, lot dipegang)`; untung/rugi
  terealisasi potensial bertambah `m × (px − rata) × 100`; lot dipegang berkurang `m`. **Jual melebihi yang dipegang**
  tidak menggerakkan apa pun di luar persediaan. Bila lot dipegang habis, rata-rata kembali 0.
- **Sisa debu lot dianggap habis** (cek C1207-G03, migrasi `20261207_120`; **belum diterapkan di dev** saat ditulis 7 Des
  2026: halaman dan broker-pnl-worker sudah memakainya, tabel dan file yang ditulis SQL baru mengikutinya setelah migrasi
  diterapkan dan publisher menghitung ulang). Feature 05 menyimpan sebagian lot dengan sisa pembulatan komputer
  (74,99999999999999 lot, bukan 75), sehingga jual habis bisa menyisakan sekitar 0,00000000000001 lot. Dulu sisa itu
  membuat broker-side tetap berstatus underwater atau in profit (lotnya tertulis 0,0), ikut dihitung di "Underwater x of
  y" dan bisa menjadi Nearest cost. Kini: bila sisa lot sesudah jual kurang dari **0,000001 lot** (`LOT_DUST` di
  `model.ts` = `IF inv < 1e-6` di `feature_09_walk_step`; sepersejuta lot = 0,0001 lembar, jauh di bawah satu lembar,
  kepemilikan terkecil yang mungkin), lot dipegang menjadi 0 dan rata-rata 0 (flat). Contoh nyata beta (YTD, 7 Des 2026):
  BRPT broker AD domestik beli 35 lot @ 960 lalu jual 34,99999999999999 lot: sebelumnya tersisa 7,1 × 10⁻¹⁵ lot dengan
  rata 960 (underwater, penutupan 795), kini flat; Nearest cost IMPC YTD menjadi 752,14 (dulu 748,88 dari broker-side
  debu). Pembaca file (`sideRows`, `customRows`) juga membaca broker-side dengan lot di bawah batas itu sebagai flat,
  jadi file lama tetap terbaca benar untuk filter Behaviour, Broker dan Custom.
- Broker-side yang tidak punya beli maupun jual bersih di periode itu tidak punya baris.

Contoh hitung tangan (saham HAND, broker XX klien domestik; penutupan 95 sebelum periode lalu 100, 110, 105, 108, 90):

| Sesi | Transaksi | Lot dipegang | Rata-rata | Terealisasi |
|---|---|---|---|---|
| 1 | beli 10 @ 100 | 10 | 100 | 0 |
| 2 | beli 30 @ 120 | 40 | (100×10 + 120×30)/40 = 115 | 0 |
| 3 | jual 50 @ 130 (10 melebihi yang dipegang) | 0 | 0 | 40 × (130 − 115) × 100 = 60.000 |
| 4 | beli 20 @ 110 | 20 | 110 | 60.000 |
| 5 | jual 20 @ 105 (habis) | 0 | 0 | 60.000 + 20 × (105 − 110) × 100 = 50.000 |

Hasil: lot beli 60 (Rp 680.000), lot jual 70 (Rp 860.000), nilai bersih −Rp 180.000, status flat. Kolom per
broker-side (file `sides` dan tabel `Feature_09_Broker_Position`): `inv` lot dipegang di akhir, `avg` rata-rata,
`buy_lots`/`buy_value` dan `sell_lots`/`sell_value` (lot dan rupiah hari beli bersih / jual bersih), `realized`,
`net_value` = jumlah `n × px × 100`.

## 5. Hari naik/turun, perilaku, status, untung/rugi belum terealisasi

- **Hari naik** = penutupan final saham hari itu ≥ penutupan finalnya sebelumnya. Hari tanpa penutupan (atau penutupan
  pertama saham) dihitung naik (tidak berubah).
- **Empat ember rupiah** (`|n| × px × 100`): beli di hari turun `dip_buy`, jual di hari turun `dip_sell`, beli di hari
  naik `rally_buy`, jual di hari naik `rally_sell`.
- **Perilaku** = ember terbesar: `dipadd` (Add on dip), `dipsell` (Sell on dip), `rallyadd` (Add on rally),
  `rallysell` (Sell on rally); bila sama besar, urutan itu yang menang. Contoh HAND XX: beli di hari naik Rp 680.000,
  jual di hari turun Rp 860.000 → `dipsell`.
- **Penutupan terakhir** = penutupan final terakhir saham pada atau sebelum tanggal broker.
- **Status**: `uw` (underwater: masih memegang lot dan penutupan < rata-rata), `pf` (in profit: memegang, penutupan ≥
  rata-rata), `flat` (tidak memegang).
- **Untung/rugi belum terealisasi potensial** = `lot dipegang × 100 × (penutupan − rata-rata)`; 0 bila flat.
  Contoh HNDB YY-F: 20 lot @ rata Rp 96, penutupan Rp 90 → `uw`, 20 × 100 × (90 − 96) = −Rp 12.000.
- Contoh dev BBCA 3M: broker-side terbesar YU-F memegang 6.047.765 lot dengan rata Rp 5.747,20; penutupan 9 Nov
  Rp 5.325 → underwater, −Rp 255,3 M.

## 6. Angka per saham (tabel, scatter, panel)

Dihitung atas broker-side yang lolos filter **Investor** (all/D/F), **Broker** (kode = kedua sisinya, atau `YP-D`)
dan **Behaviour**. Filter **Show** (all/uw/pf) hanya memilih broker-side untuk angka yang ditandai *(show)*:

Setiap baris file `broker_pnl-stocks-<periode>` (dan jawaban aggregate) adalah satu saham untuk satu kombinasi
`investor_key` (all/D/F) dan `show_key` (all/uw/pf), dengan kolom berikut (urutannya mengikuti `columns`; Rupiah = lot
× 100 × harga):

| Kolom file | Arti | Rumus |
|---|---|---|
| `n_uw`, `n_pf` | broker-side underwater / in profit | hitungan status, semua broker-side filter Investor (tidak tergantung Show) |
| `uw_loss`, `uw_cost` | rugi underwater dan modalnya | jumlah belum terealisasi / `lot × 100 × rata` broker-side `uw`; **Depth** (kolom tabel sejak UD129) = `uw_loss / uw_cost` |
| `pf_gain`, `pf_cost` | untung kertas dan modalnya | sama untuk `pf`; **Gain %** = `pf_gain / pf_cost` |
| `nearest_cost` | rata-rata terendah di antara yang underwater | harga pertama yang "membebani" bila harga naik; kolom tabel **Nearest cost** (UD129): harga ini, dengan jaraknya `nearest / penutupan − 1` di sebelahnya (abu-abu) dan di tooltip |
| `loss_d`, `loss_f`, `gain_d`, `gain_f` | pembagian domestik / asing | rugi (atau untung) broker-side D dan F terpisah |
| `realized` *(show)* | untung/rugi terealisasi potensial | jumlah `realized` broker-side |
| `held_lots`, `held_cost` *(show)* | lot dipegang dan modalnya | `held_cost` = jumlah `lot × rata` (lot × Rp per saham, tanpa × 100, `hCost` prototipe); **Avg cost** = `held_cost / held_lots`; **Close vs cost** = `penutupan / avg cost − 1` |
| `unrealized` *(show)* | Unrealized P&L tabel | jumlah belum terealisasi broker-side yang memegang |
| `group_net_lots` *(show)* | Group net lots | jumlah `lot beli − lot jual` |
| `net_value` *(show)* | rupiah bersih kelompok | **Net ÷ value** = `net_value / traded_value` |
| `traded_value` | nilai transaksi saham | jumlah nilai beli semua baris broker board Regular di periode (setiap transaksi punya satu pembeli) |
| `up_share` *(show)* | bagian sesi kelompok beli bersih | sesi dengan jumlah nilai bersih harian kelompok minimal Rp1 (`UP_MIN_NET`, UD131), dibagi jumlah sesi periode |
| `corr` *(show)* | Corr. | korelasi Pearson antara return harian saham dan `nilai bersih harian kelompok / nilai transaksi hari itu`, atas sesi yang punya nilai transaksi dan return; kosong bila kurang dari 20 sesi atau tidak ada variasi |
| `price_change` | Price (periode) | `penutupan terakhir / penutupan terakhir sebelum periode − 1`; kosong untuk saham yang baru tercatat di dalam periode |
| `last_close` | Close | penutupan terakhir |

Halaman menampilkan saham bila (Show = all: `n_uw + n_pf > 0`; Show = uw: `n_uw > 0`; Show = pf: `n_pf > 0`).
Filter **Accumulation** dihitung halaman dari angka per saham di atas, dengan kriteria yang **tidak ditulis di kode
halaman**. Kriteria disimpan di satu file, `apps/edge-bff/catalog/broker_pnl_criteria.json` (keputusan user 2026-12-05:
"agar disiapkan slot atau jalur masuk yang memudahkan nanti ketika kita mau tambahkan kriteria atau meng-upgrade
parameter pada existing filter"). edge-bff menyajikan file itu ke halaman, lalu halaman membuat tombol, tooltip dan uji
baris dari isinya.
- Angka yang boleh diuji sebuah kriteria (`figures` di file):
  - `net_share` = `net_value / traded_value` (kolom **Net ÷ value**);
  - `price_change` dan `up_share`, kolom file di atas;
  - `corr` (**Corr.**), `cost_distance` (**Close vs cost**), `depth` (**Depth**), `gain_share` (**Gain %**);
  - jumlah broker-side yang memegang, yang underwater dan yang untung.
- Angka yang tidak diketahui untuk sebuah saham (misalnya Corr. dengan kurang dari 20 sesi) membuat syaratnya gagal,
  sehingga saham itu tidak lolos.
- Tiga kriteria sekarang sama dengan prototipe:
  - *Net buy ≥ 6%*: `net_share ≥ 0,06`;
  - *Bought on weakness*: `price_change < 0` dan `net_share ≥ 0,03`;
  - *Steady buying*: `net_share > 0` dan `up_share ≥ 0,60`.
- Angka yang berlaku dan tahap rilis setiap kriteria ada di tabel "Kriteria Accumulation" pada bagian "Angka yang
  berlaku" di bawah.
- Tahap rilis: `lab` = hanya di beta; `released` = di kedua situs untuk yang memegang halaman.
- **Nama dan kelas broker (UD162, user 2026-12-08).** File meta kini membawa `broker_profile` (nama dan kelas tiap broker
  dari `IDX_Broker_Profile`, urutannya sama dengan `brokers`). Pemilih broker memakainya untuk menampilkan kode + nama dan
  untuk tombol kelas (Institutional-heavy, Retail-heavy, Mixed, Niche): satu klik kelas memilih semua broker-side kelas itu
  untuk tipe investor yang dinyalakan, tanpa menampilkan daftar kodenya.
- **Broker tanpa transaksi di periode itu (UD188, user 2026-12-10: "tidak ada logic yang membuat dia di grayed out ...
  Kalau seandainya user memilih broker yang tidak ada trade atau position, ya nanti di remark aja").** Tombol abu-abu
  UD165 b (2026-12-08) dicabut: di kotak Chosen semua tombol Domestic/Foreign bisa dipilih. Setelah angka periode itu
  terbaca, halaman melihat baris yang dipakainya sendiri (file sides periode preset, atau jawaban Custom): broker-side
  yang dipilih tetapi tidak punya baris dengan beli, jual, atau lot yang dipegang ditulis di bawah toolbar, misalnya
  "No trade or position in this period: XJ · Domestic + Foreign." Untuk kelas broker, catatan hanya muncul bila tidak
  satu pun anggotanya punya baris. Angka P&L tidak berubah: broker-side itu memang tidak punya baris yang bisa dihitung.
  File meta masih membawa `period_sides` (UD165 b), tetapi halaman tidak membacanya lagi.
- **Grup semua broker (UD152, user 2026-12-07: "tombol Accumulation dinonaktifkan dengan catatan 'pilih tipe investor
  atau broker dulu'").** Pada setelan bawaan (Investor All, tanpa Broker, Behaviour All, Show All) grupnya adalah semua
  broker-side saham itu. Setiap lot dibeli satu sisi dan dijual sisi lain, jadi net grup hampir 0: yang terbaca hanya sisa
  pembulatan. Contoh cek C1207-G01 (3M, setelan bawaan): Net buy ≥ 6% dan Bought on weakness 0 saham, Steady buying 219
  dari 849 saham hanya karena sisa positif yang sangat kecil (median |Net ÷ value| 0,05%). Dengan Investor Domestic:
  Net buy 107 saham. Karena itu angka yang membaca net grup sendiri ditandai di file (`reads_group_net`: `net_share`,
  `up_share`, `corr`, `cost_distance`), dan kriteria yang memakai salah satunya dimatikan (abu-abu) di setelan itu dengan
  catatan "Pick an Investor type or a broker first". Pilihan kriteria tetap disimpan: begitu tipe investor, broker,
  Behaviour atau Show dipilih, kriteria itu berlaku lagi. Kriteria baru yang hanya membaca posisi (misalnya `depth`)
  tetap aktif.

Contoh perubahan:
- Mengganti 6% menjadi 5% = ubah `min_net` menjadi 0.05. Tombol otomatis menjadi "Net buy ≥ 5%".
- Menambah kriteria "beli searah harga" = satu entri baru, misalnya `corr ≥ 0,3` dan `net_share > 0`, ditambah satu baris
  di `releases.json`.
Langkahnya ada di `verification/broker_pnl/CONTRACT.md` bagian 5.2.

**Dipakai juga oleh Screener baru dan AI Screener** (UD943, user 27 Des 2026): sembilan indikator `pnl_*` di
`apps/screener-table/catalog.json` mengambil angka di atas dari file yang sama, dengan fungsi halaman ini (`storedRows`,
`sideRows`), untuk 1M, 3M, 6M dan YTD. Mengubah rumus di sini mengubahnya di sana juga; `apps/screener-table/tests/pages.test.ts`
membandingkan keduanya. Satu yang hanya ada di sana: "How a broker trades" sebuah broker dengan klien domestik dan asing di satu
saham = ember terbesar dari jumlah kedua sisinya (halaman ini menuliskannya per sisi).

Contoh dev BBCA 3M (11 Agu - 9 Nov 2026, filter bawaan):

| Investor | Broker-side | Underwater | In profit | Rugi underwater | Nilai bersih | Up share | Corr. |
|---|---|---|---|---|---|---|---|
| all | 134 | 40 | 84 | −Rp 341,6 M | +Rp 19,1 M | 0,667 | 0,108 |
| D | 88 | 25 | 60 | −Rp 53,2 M | +Rp 4,46 T | 0,540 | −0,566 |
| F | 46 | 15 | 24 | −Rp 288,4 M | −Rp 4,44 T | 0,476 | 0,566 |

Harga BBCA turun 16,47% di periode itu. Klien domestik membeli bersih Rp 4,46 T melawan arah harga (Corr. −0,57),
klien asing menjual bersih hampir sama besar. Saham dengan rugi underwater terbesar di 3M: EMAS (−Rp 933,5 M, depth
−33,0%), ISAT (−Rp 680,6 M, −30,7%), BRMS (−Rp 629,7 M, −40,4%), PTRO, CUAN.

**Kolom Depth dan Nearest cost** (UD129, user 6 Des 2026: "tambahkanke kolom juga saja"; dulu hanya di panel samping
yang sudah dihapus). Keduanya dibaca dari baris yang sama, tanpa angka baru dari server, dan berakhir di tanggal broker
seperti kolom lain:
- **Depth** = `uw_loss / uw_cost`: seberapa dalam broker-side underwater rugi terhadap modalnya. Contoh dev EMAS 3M:
  −33,0%. Saham tanpa broker-side underwater: "—". Urutan pertama klik: paling dalam dulu.
- **Nearest cost** = `nearest_cost`, ditulis sebagai harga; di sebelahnya (abu-abu) jaraknya dari penutupan,
  `nearest_cost / penutupan − 1` (selalu positif: broker-side underwater punya rata-rata di atas penutupan). Mengurutkan
  kolom ini mengurutkan harganya. Contoh hitung tangan (angka rekaan): tiga broker-side underwater dengan rata
  Rp 5.747, Rp 5.600 dan Rp 5.410, penutupan Rp 5.325 → Nearest cost Rp 5.410, jaraknya 5.410 / 5.325 − 1 = +1,6%.

**Scatter Depth vs size** (UD130, user 6 Des 2026: "Hanya yang terbesar: tampilkan 30 saham dengan rugi terbesar,
berlabel. Sisanya jadi titik pudar di latar belakang"): angkanya tidak berubah (x = Depth atau Gain %, y = `uw_loss`
atau `pf_gain`, skala log). Yang berubah hanya cara menggambar: N saham dengan ukuran terbesar (rugi underwater
terbesar di tampilan Underwater, untung kertas terbesar di tampilan In profit; sama besar: urut ticker) digambar penuh
dan diberi label bila labelnya muat tanpa menimpa label atau titik penuh lain (paling banyak 100 label); sisanya titik
pudar. Pilihan **Top 30** (bawaan), **Top 100**, **All** di kepala kartu dan di jendelanya, disimpan per browser.
Saham yang dipilih selalu digambar penuh dan diberi label lebih dulu, walau di luar N.

## 6b. Corr. per broker-side dan lapisan "Who holds the inventory" (UD142)

Persetujuan pengguna 6 Des 2026 ("ok pakai A, bangun usulan filternya"; definisi A).

- **Corr. per broker-side** (kolom Corr. di daftar pemegang kartu dan jendela "Who holds the inventory"):
  - Rumusnya sama persis dengan Corr. saham (bagian 6, F-14), dihitung untuk "kelompok" yang isinya satu broker-side
    saja. Halaman memanggil fungsi yang sama (`model.ts` `daily`, lewat `sideCorr`); tidak ada rumus kedua.
  - y = nilai bersih broker-side itu pada hari tersebut (lot bersih × harga sisi bersihnya × 100) dibagi nilai transaksi
    saham hari itu. x = return harian penutupan. Corr. = korelasi Pearson x dan y.
  - Sesi yang dihitung sama dengan Corr. saham: setiap sesi periode yang punya nilai transaksi dan penutupan sebelumnya.
    Hari ketika broker itu tidak bertransaksi tetap ikut dengan y = 0.
  - Kurang dari 20 sesi, atau tidak ada variasi: ditulis "—".
- **Cara membaca.**
  - Positif: broker itu membeli pada hari harga naik (dan menjual pada hari turun), ikut arah.
  - Negatif: broker itu membeli pada hari harga turun, menyerap penjualan.
  - Angka ini menggambarkan cara bertransaksi, bukan untung atau rugi.
- **Contoh nyata (BREN, periode 3M 11 Agu - 9 Nov 2026, 63 sesi, data beta yang ditangkap 6 Des 2026).** Sepuluh
  pemegang terbesar di akhir periode, berurut lot yang dipegang:

  | Broker-side | Lot dipegang | Porsi | Corr. |
  |---|---|---|---|
  | NI-D | 1.001.350 | 28,9% | +0,18 |
  | DX-F | 619.177 | 17,9% | +0,07 |
  | KZ-F | 456.131 | 13,2% | +0,08 |
  | TP-F | 295.918 | 8,5% | +0,03 |
  | OD-D | 196.494 | 5,7% | −0,14 |
  | XL-D | 165.846 | 4,8% | −0,10 |
  | MG-D | 131.200 | 3,8% | −0,15 |
  | CP-D | 69.965 | 2,0% | +0,06 |
  | ZP-D | 68.564 | 2,0% | +0,08 |
  | XC-D | 47.593 | 1,4% | −0,21 |

  - DX-F hanya bertransaksi 7 dari 63 hari. Hari lainnya ikut dengan y = 0, jadi Corr.-nya kecil (+0,07).
  - Corr. saham BREN untuk kelompok semua broker-side: +0,25.
  - BBCA pada periode yang sama: SQ-D −0,54, XL-D −0,58 dan YP-D −0,66 (menyerap saat harga turun); YU-F +0,04.
  - Seluruh broker-side satu saham dihitung dalam kira-kira 1 ms (BREN, 110 broker-side). Hasilnya disimpan per
    broker-side, sehingga hanya dihitung sekali per saham dan periode.
- **Lapisan grafik.**
  - Kartu menampilkan 10 pemegang terbesar di akhir periode sebagai lapisan berwarna; sisanya digabung menjadi "Other N".
    Dulu hanya 4 lapisan.
  - Broker yang dipilih selalu menjadi lapisan, menggantikan lapisan terakhir.
  - Jendela "Who holds the inventory" bisa memilih jumlah lapisan (4, 10 atau semua) dan porsi minimum (pemegang di
    bawahnya masuk Other). Urutan peringkat bisa Lots/Share, Avg, vs cost (paling dalam di bawah biaya lebih dulu) atau
    Corr. Peringkat ini menentukan pemegang mana yang menjadi lapisan dan urutan daftarnya.
  - Broker yang ditambahkan lewat kotak "Add to the layers" juga selalu menjadi lapisan selama jendela terbuka.
  - Tidak ada angka yang berubah karenanya: hanya pengelompokan gambar.
- **Kumpulan broker sebuah jendela** (permintaan pengguna 6 Des 2026: "opsi untuk remove all broker").
  - Berlaku di jendela detail saham, "Close and avg cost" dan "Who holds the inventory"; tidak di scatter.
  - "Remove all brokers" mengosongkan daftar. Broker ditambahkan satu per satu dan hanya broker itu yang tampil (baris,
    garis biaya, lapisan, panel net lots). "All brokers" kembali ke semua broker.
  - Ini pilihan jendela, bukan filter Broker halaman: tabel halaman adalah daftar saham, dan tanpa broker sama sekali
    tabel itu akan kosong. Kumpulan ini tidak mengubah angka saham mana pun.

## 6a. Return harga 1W, 1M, 3M, YTD (UD129)

User 6 Des 2026: "a. Horizon apa? Usul saya: Price 1W, 1M, 3M, YTD." dan "B — sampai harga terbaru (4 Dec)". Empat
kolom ini **berakhir di tanggal harga terbaru**, bukan di tanggal broker: di dev harga sampai Jumat 4 Des 2026 sementara
data broker sampai Senin 9 Nov 2026. Kepala kolomnya menyebut tanggal itu ("Price to 4 Dec"), tooltipnya menyebut kedua
tanggal.
- **Horizon** didefinisikan sekali, di `broker_pnl.py` `RETURNS` (tabel "Angka yang berlaku"): 1W = 5 sesi, 1M = 21
  sesi, 3M = 63 sesi, YTD = dari penutupan terakhir tahun sebelumnya. Halaman membaca kolom, label dan jumlahnya dari
  file `broker_pnl-returns` (`horizons`); tidak ada daftar horizon yang ditulis di halaman.
- **Sesi** = tanggal penutupan final harian pasar (IHSG, `Feature_Index_Entity` MARKET). Tanggal akhir = tanggal
  terbaru itu; tanggal awal 1W = sesi pasar ke-5 sebelum tanggal akhir (di dev, tanpa hari libur di antaranya, Jumat
  27 Nov 2026), 1M ke-21, 3M ke-63; YTD = sesi pasar terakhir tahun sebelumnya (31 Des atau sesi terakhir sebelum itu).
- **Rumus** per saham biasa (`feature_09_universe`): `penutupan akhir / penutupan awal − 1`, dengan penutupan akhir =
  penutupan final terakhir saham pada atau sebelum tanggal akhir, penutupan awal = penutupan final terakhirnya pada atau
  sebelum tanggal awal. Saham yang disuspensi membawa penutupan terakhirnya (sama dengan `feature_09_stock_days`), jadi
  return selama suspensi 0%.
- **Kosong ("—")**: saham tanpa penutupan pada atau sebelum tanggal awal (baru tercatat sesudahnya), atau penutupan awal
  0. Saham tanpa penutupan sama sekali sampai tanggal akhir tidak punya baris.
- Contoh hitung tangan (angka rekaan, sama dengan tes `apps/terminal-publisher/tests/test_broker_pnl.py`): penutupan
  4 Des Rp 5.400; 27 Nov Rp 5.000 → Price 1W = 5.400 / 5.000 − 1 = +8,0%; penutupan terakhir 2025 Rp 9.875 → Price YTD
  = 5.400 / 9.875 − 1 = −45,3%. Saham yang baru tercatat di bulan itu: Price 1W terisi, Price 1M, 3M dan YTD "—".
- Dibulatkan 6 desimal (rasio), penutupan 2 desimal, seperti kolom lain.
- **Biaya:** satu kueri, satu tusukan indeks `Price_Stock_Indonesia_IDX_final_idx` (ticker, date DESC) per saham per
  tanggal (862 saham × 5 tanggal = 4.310 tusukan). Diukur di database lokal dengan data rekaan seukuran dev (2,8 juta
  baris harga, 900 ticker): 59 ms dingin, 42 ms hangat, 17.252 buffer; tidak perlu indeks baru.

## 7. Kapan tabel dan file diperbarui

- Publisher (lari harian, dan Run Now setelah putaran broker Stockbit) menghitung **stempel** dengan dua bagian:
  - **bagian utama**: tanggal broker terbaru, putaran broker terakhir yang selesai (putaran bisa menulis ulang tanggal
    lama), sidik isi harga 400 hari sampai tanggal broker, daftar saham, kode fungsi database (fungsi `FUNCTIONS`
    beserta setiap fungsi yang dipanggilnya, misalnya `feature_09_walk` dan `feature_09_product` yang tidak ada di
    daftar; `fnstamp.py`, ERRORS M717), keputusan basis, dan `CODE`;
  - **bagian ringan** (elemen terakhir, UD129): tanggal harga terbaru dan sidik setiap penutupan yang dibaca return
    (bagian 6a).
- Bila seluruh stempel sama dengan `broker_pnl_stamp` di `state.json`: tidak ada refresh dan tidak ada file baru.
- Bila **bagian utama** berubah: `refresh_feature_09(tanggal broker, keputusan basis)` menulis ulang keempat tabel dalam
  satu transaksi (sekitar 1-2 menit di dev; bacaan besar Feature 05, jadi Postgres di-restart sesudahnya menurut
  AGENTS.md), lalu semua file ditulis ulang dari tabel, `broker_pnl-returns` bersamanya.
- Bila **hanya bagian ringan** berubah (kasus harian selama data broker tertinggal: harga 10 Nov - 4 Des 2026 di dev):
  hanya `broker_pnl-returns` yang dibangun ulang (sekitar 40 ms kueri); file lain dipertahankan, tanpa refresh. Syaratnya:
  `broker_pnl_carry.main` (bagian utama yang dipakai file-file itu) sama dengan bagian utama sekarang, dan setiap file
  lain yang diindeks masih ada di storage; selain itu publisher me-refresh dan menulis semuanya.
- Mode manual `broker_pnl` (Run Now dengan `TERMINAL_PUBLISH_MODE=broker_pnl`) selalu me-refresh.
- Mode `verify` membandingkan `broker_pnl-returns` dengan return yang diberikan harga saat itu; harga yang lebih baru
  dari publikasi terbaca sebagai selisih sampai lari berikutnya menerbitkannya.

## 8. Batas kueri terminal-api dan broker-pnl-worker

- `POST /broker_pnl/aggregate` (pilihan broker sampai 20, atau perilaku): dibaca dari tabel Position dan Series saja
  (tidak pernah dari Feature 05); jawaban disimpan di memori per refresh dan pertanyaan; paling banyak 4 kueri
  bersamaan, antrean 16, menunggu paling lama 5 detik, lalu 429 dengan waktu tunggu; batas waktu kueri 15 detik (504).
  Di dev (job `dedea76b`): pilihan 3 broker 3M 0,5 detik; satu perilaku YTD 4,8 detik saat cache dingin, 1,3 detik
  sesudahnya.
- `POST /broker_pnl/custom` (beta saja): 1 kueri bersamaan, batas waktu 60 detik. Jawabannya: `sessions` (tanggal
  rentang), per broker-side kolom file `broker_pnl-sides` ditambah `daily_net_value` (satu nilai per sesi, 0 bila
  broker-side itu tidak beli/jual bersih hari itu), dan `stocks` per saham: `prev_close` (penutupan sebelum rentang),
  `last_close`, `close` dan `traded_value` per sesi. Halaman menghitung angka per saham dengan rumus bagian 6.
  PostgreSQL menulis JSON tiap baris, jadi terminal-api tidak memegang jutaan angka sebagai objek Python.
  Batasnya (terminal-api juga melayani situs live, jadi satu jawaban Custom tidak boleh menghabiskan memorinya atau
  waktunya): rentang paling panjang 63 sesi (3 bulan, keputusan user 2026-12-05), ditolak 400 `custom_range_too_long`
  sebelum dihitung, dengan `from`
  paling awal yang muat; jawaban di atas `MAX_CUSTOM_BYTES` (120 MB) dihentikan dan ditolak 400
  `custom_range_too_large`; keduanya menunjuk kolom `from`. Ukuran di dev (job `f0630e2c`, work_mem 64 MB): 3M (63
  sesi) 11 detik dan 27 MB; YTD (204 sesi) 36 detik dan 76 MB; seluruh rentang sejak 2 Jan 2025 (440 sesi) 149 detik
  dan 158 MB, melewati batas waktu 60 detik. Batas awalnya 250 sesi; user memilih 3 bulan (63 sesi, 11 detik). Rencana
  berikutnya (UD128 C): service Broker P&L sendiri yang memegang data broker harian di memori, seperti screener-worker,
  sehingga Custom tidak lagi dihitung PostgreSQL per permintaan.
- Keduanya hanya untuk kunci gateway EDGE; edge-bff memeriksa hak pengguna.

**broker-pnl-worker (BP-SVC).** Bila edge-bff diberi `BROKER_PNL_WORKER_URL` dan kuncinya, kedua kueri di atas dijawab
oleh service `apps/broker-pnl-worker`, tanpa PostgreSQL per permintaan:
- **Datanya:** file `broker_pnl-meta` (periode, sesi, keputusan basis), file harga xsection (penutupan) dan file broker
  harian `broker-YYYY-MM-DD`. Publisher kini menerbitkan file broker harian untuk setiap tanggal broker sejak 2 Jan 2025
  (dulu hanya 60 terakhir, untuk Screener; screener-worker tetap membaca 60 terbaru saja). Hari-hari periode tetap (dari
  awal periode terpanjang, biasanya YTD, sampai `as_of`) dipegang di memori; hari yang lebih lama dibaca dari storage
  saat sebuah rentang Custom memerlukannya, lalu disimpan (paling banyak `BROKER_PNL_OLD_DAYS` hari).
- **Rumusnya:** satu jalan TypeScript, `walk`, `sumSides`, `daily` dan `factorAt` dari `model.ts` halaman, diberi
  masukan persis seperti fungsi SQL: sesi = tanggal broker, board Regular, faktor basis `terms` per sesi, penutupan
  terakhir pada atau sebelum setiap sesi (sesi tanpa penutupan sendiri dianggap naik, seperti `coalesce(..., true)` di
  SQL), saham tanpa penutupan sampai akhir rentang tidak punya posisi. Lima periode tetap dijalankan sekali per
  publikasi (YTD sekitar 0,2 detik di dev); aggregate hanya menjumlahkan posisi tersimpan.
- **Pembulatannya:** seperti rute asalnya. Aggregate dibulatkan seperti Python di terminal-api (setengah ke genap);
  Custom seperti PostgreSQL menulisnya (15 digit dulu, lalu setengah menjauhi nol: 2,675 menjadi 2,68 di Custom dan
  2,67 di aggregate).
- **Bukti sama (dev, read-only):** job `e404d718` membandingkan 1.976.577 nilai (enam aggregate: perilaku YTD, pilihan 3
  broker-side 3M, investor F underwater 6M, dua kode broker 1M, investor D rallysell 20D, YTD tanpa filter; dua Custom:
  3M 63 sesi dan 3-14 Mar 2025) dengan `feature_09_aggregate` dan SQL Custom terminal-api. Semua sama setelah pembulatan,
  kecuali `up_share` 9 saham di YTD tanpa filter (BUVA, COCO, DUTI, JRPT, KREN, MEJA, PADI, SINI, SMMA), dihitung dengan
  aturan lama (> 0); sejak aturan Rp1 (migrasi `20261206_051`) selisih itu tidak bisa muncul lagi: lihat bagian 9.
  Gladi lokal (database rehearsal, termasuk kasus hitung tangan HAND/HNDB): 9.013 nilai, semua sama.
- **Kecepatan:** di dev, aggregate 9-93 ms di worker (SQL 0,27-3,5 detik); Custom 3M (54.349 broker-side, 25,9 MB) 0,6
  detik (SQL 13,6 detik). Uji beban lokal 20 permintaan berbeda sekaligus: 20 terjawab, paling lama 0,6 detik
  (terminal-api di beta: 9 dari 20 ditolak 429).
- **Batasnya:** sama dengan terminal-api (paling banyak 240 broker-side sejak UD162, supaya satu kelas broker utuh bisa dipilih; Custom paling banyak 63 sesi dan 120 MB, dengan
  penolakan dan kode yang sama: 400 `custom_range_too_long` dengan `from` paling awal yang muat, 429 `busy` dengan waktu
  tunggu, 504 `broker_pnl_too_slow`, 404 `broker_pnl_not_refreshed`). Antrean, jalur per pemilik (setiap akun antre di
  jalurnya sendiri, giliran ke jalur yang paling lama belum dilayani) dan batas waktu diatur variabel
  `BROKER_PNL_*` (README worker).
- **Pesan penolakan untuk pengguna (cek C1207, 7 Des 2026):** penolakan yang bisa disebabkan pengguna membawa `say`, satu
  kalimat biasa tanpa nama internal yang menyebut sebab dan jalan keluarnya (rentang Custom terlalu panjang: "This period
  holds 300 sessions; one calculation covers at most 63 (3 months). Pick a start on or after 2026-08-07, or an earlier
  end."). edge-bff meneruskannya ke halaman sebagai `details.reason` dan pesan penolakan (kodenya pindah ke
  `details.code`). 429 `busy` menyebut jalurnya (`lane`: `account` bila permintaan akun itu sendiri yang memenuhi jalurnya,
  `all` bila antrean semua pengguna penuh) dan sampai ke halaman sebagai 429 `BUSY` dengan waktu tunggunya, bukan lagi
  "batas paket" (`LIMIT_REACHED`).

## 9. Yang perlu diingat saat membaca angka

- Posisi sebelum awal periode tidak diketahui: broker yang sudah lama memegang terlihat "mulai dari 0".
- Harga rata-rata adalah harga rata-rata sisi bersih per hari, bukan setiap transaksi; biaya transaksi tidak dihitung.
- Angka "potensial": bukan laba yang dibukukan broker.
- Aksi korporasi `pending`/`unresolved` (catatan `basis_open` di meta) belum disesuaikan: rata-rata di sekitar tanggal
  ex bisa berbeda basis dengan penutupan. Sejak cek C1207-G04 halaman **menyebut sahamnya**: catatan data di kepala
  halaman mendaftar setiap aksi terbuka (saham, jenis, tanggal ex, status, dari blok `basis` file meta), dan tanda kecil
  "Basis" di samping ticker (tabel Stocks dan daftar jendela Depth) muncul bila tanggal ex jatuh **di dalam** periode
  (sesudah sesi pertamanya, sampai sesi terakhirnya): hanya di periode itu baris sebelum dan sesudah ex tercampur dua
  basis. Jendela saham menulis "Broker basis open in this period: …" di jalurnya. Contoh beta 7 Des 2026: FORU (rights
  issue, ex 22 Sep, unresolved) bertanda di 3M, 6M dan YTD, tidak di 20D dan 1M (ex sebelum sesi pertamanya). Deteksi
  basisnya sendiri dikerjakan terpisah (cek C1207, FX-D).
- **Up share: hari naik minimal Rp1** (keputusan user UD131, 2026-12-06: "hari baru dihitung naik kalau beli bersihnya
  minimal Rp1"; ERRORS M593). Up share menghitung sesi ketika kelompok broker membeli bersih paling sedikit Rp1. Alasannya:
  bila kelompoknya semua broker-side sebuah saham dan semua transaksi hari itu terjadi di satu harga, jumlahnya tepat
  0 rupiah, tetapi hasil hitung komputer bisa 0,0000001 rupiah di atas atau di bawah 0 tergantung urutan penjumlahan
  (SQL menjumlahkan dalam urutan hash, worker dan halaman dalam urutan broker). Dengan aturan lama (> 0) hari seperti itu
  terhitung "naik" di satu tempat dan "tidak" di tempat lain (job `e404d718`: 1-2 sesi dari 204 di 9 saham). Dengan batas
  Rp1, sisa pecahan sekecil itu tidak pernah dihitung. Contoh: kelompok membeli bersih Rp0,5 pada satu hari, hari itu
  tidak naik; Rp1 atau lebih, naik (gladi lokal 2026-12-06: HAND 3M, up share 4/63 tetap pada Rp0,5 dan menjadi 5/63
  pada Rp1). Angkanya satu: `UP_MIN_NET = 1` di `model.ts` (dipakai halaman dan broker-pnl-worker) dan `g.v >= 1` di
  `feature_09_stock_figures` (migrasi `20261206_051`); tes `model.test.ts` membandingkan keduanya.

## Angka yang berlaku

<!-- broker-pnl-live:start -->

Ditulis oleh `scripts/broker_pnl_formulas_doc.py --write` dari kode di repo; jangan diedit dengan tangan.

| Konstanta | Nilai | Arti |
|---|---|---|
| `broker_pnl.py` `PERIODS` | 20D, 1M, 3M, 6M, YTD | periode tetap yang dihitung server setiap putaran broker |
| `broker_pnl.py` `RETURNS` | 1W = 5 sesi, 1M = 21 sesi, 3M = 63 sesi, YTD = akhir tahun lalu | kolom Price 1W-YTD tabel Stocks (UD129): sesi pasar ke belakang dari tanggal harga terbaru; YTD dari penutupan terakhir tahun sebelumnya |
| `broker_pnl.py` `SESSIONS_FROM` | 2025-01-02 | sesi pertama di broker_pnl-meta dan aksi korporasi tertua yang basisnya dikirim |
| `broker_pnl.py` `REFRESH_TIMEOUT` | 900s | batas waktu refresh_feature_09 di transaksi publisher |
| `broker_pnl.py` `MAINTAINED_BY` | daily, backfill, broker_pnl | mode publisher yang membangun ulang file bila stempelnya berubah |
| `terminal-api broker_pnl.py` `MAX_BROKERS` | 240 | broker paling banyak per permintaan aggregate |
| `terminal-api broker_pnl.py` `AGGREGATE_TIMEOUT` | 15s | batas waktu kueri aggregate |
| `terminal-api broker_pnl.py` `AGGREGATE_GATE` | 4, 16, 5 | aggregate: kueri bersamaan, antrean, detik menunggu |
| `terminal-api broker_pnl.py` `CUSTOM_TIMEOUT` | 60s | batas waktu kueri Custom |
| `terminal-api broker_pnl.py` `CUSTOM_GATE` | 1, 2, 10 | Custom: kueri bersamaan, antrean, detik menunggu |
| `terminal-api broker_pnl.py` `MAX_CUSTOM_SESSIONS` | 63 | rentang Custom terpanjang (sesi); di atasnya ditolak dengan 400 sebelum dihitung |
| `terminal-api broker_pnl.py` `MAX_CUSTOM_BYTES` | 120000000 | jawaban Custom terbesar (byte JSON); di atasnya ditolak dengan 400 |
| `terminal-api broker_pnl.py` `CUSTOM_WORK_MEM` | 64MB | work_mem transaksi Custom (satu kueri Custom sekaligus) |
| `terminal-api broker_pnl.py` `CACHE_SIZE` | 256 | jawaban aggregate yang disimpan di memori terminal-api |
| `terminal-api broker_pnl.py` `CUSTOM_CACHE` | 2 | jawaban Custom yang disimpan di memori terminal-api |
| `worker answers.ts` `MAX_BROKERS` | 240 | worker: broker atau broker-side paling banyak per aggregate (sama dengan terminal-api) |
| `worker answers.ts` `MAX_CUSTOM_SESSIONS` | 63 | worker: rentang Custom terpanjang (sesi), ditolak 400 sebelum dihitung |
| `worker answers.ts` `MAX_CUSTOM_BYTES` | 120000000 | worker: jawaban Custom terbesar (byte JSON), ditolak 400 |

Kriteria Accumulation (`apps/edge-bff/catalog/broker_pnl_criteria.json`; tahap dari `catalog/releases.json`):

| Id | Tombol | Syarat (angka yang tidak diketahui = gagal) | Tahap |
|---|---|---|---|
| `net` | Net buy ≥ 6% | `net_share` ≥ 6% (`min_net`) | released |
| `weak` | Bought on weakness | `price_change` < 0% dan `net_share` ≥ 3% (`min_net`) | released |
| `steady` | Steady buying | `net_share` > 0% dan `up_share` ≥ 60% (`min_up`) | released |

| Kode | Sumber | Sidik jari (md5) |
|---|---|---|
| `broker_pnl.py` | `apps/terminal-publisher/broker_pnl.py` (= `CODE` publisher) | `217bcfb53e50a28507f3f83592e3c094` |
| `terminal-api broker_pnl.py` | `apps/terminal-api/app/broker_pnl.py` | `7ebad7860940236a6bdac5584cba3fd5` |
| `broker_pnl_criteria.json` | `apps/edge-bff/catalog/broker_pnl_criteria.json` (kriteria Accumulation) | `b936503a72da34df78bbe610368bc285` |
| `worker figures.ts` | `apps/broker-pnl-worker/src/figures.ts` (broker-pnl-worker) | `8feb39d0bdd22bbe208205747e535e39` |
| `worker answers.ts` | `apps/broker-pnl-worker/src/answers.ts` (broker-pnl-worker) | `0ccfb383a00bff2b3e3f22ed4413d271` |
| `worker round.ts` | `apps/broker-pnl-worker/src/round.ts` (broker-pnl-worker) | `d18627bb0f55ceb69f086a8952151402` |
| `feature_09_universe` | isi fungsi di `database/migrations/20261206_001_feature_09_broker_position.sql` | `ce225bc0171edf958da5dbf20ab3d9da` |
| `feature_09_sessions` | isi fungsi di `database/migrations/20261206_001_feature_09_broker_position.sql` | `c30849fcdb62dcf7faa6985e55b5ede6` |
| `feature_09_walk_step` | isi fungsi di `database/migrations/20261207_120_feature_09_lot_dust.sql` | `7b9009ffe571097ecec6981ef8a9af27` |
| `feature_09_positions` | isi fungsi di `database/migrations/20261206_001_feature_09_broker_position.sql` | `f1a6ea0d3ca719c253665c167a8ae7fd` |
| `feature_09_stock_days` | isi fungsi di `database/migrations/20261206_001_feature_09_broker_position.sql` | `3d793e8caadc9d0b8c2f864c4ac8eb3d` |
| `feature_09_stock_figures` | isi fungsi di `database/migrations/20261206_051_feature_09_up_rule.sql` | `184a66d9848b393f5fe484b0c7ed2a26` |
| `feature_09_aggregate` | isi fungsi di `database/migrations/20261206_001_feature_09_broker_position.sql` | `3919f6f030ff9d5b72754dab5799dd74` |
| `refresh_feature_09` | isi fungsi di `database/migrations/20261206_001_feature_09_broker_position.sql` | `080b1e23409975412a772e9e5c5e4320` |

<!-- broker-pnl-live:end -->
