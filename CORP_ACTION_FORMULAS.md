# Rumus halaman Corporate Actions

<!-- explained-for: corp_actions.py=5148158a15fe4404d0481ddd7f120b26, corporate_action_on_price_grid=2b0e96999666f21e6f3e5b2a0d1f7160, corporate_action_price_basis=d83f9ebbe155f7faf5bdbbcff8bbe46b, corporate_action_payout=723390dacf384f6a460ab92f85a41b69 -->

Dokumen ini menjelaskan setiap angka di halaman **Corporate Actions** EDGE dalam bahasa sederhana, dengan contoh nyata.
Keputusan user: EXEC.md EXEC-CORP-ACTION (UD88-UD98, 2026-11-30). Cacat yang diperbaiki: ERRORS M583.

## 1. Dari mana datanya

- **Aksi korporasi:** tabel `idx_event_annotation`, diisi ulang setiap putaran runner Stockbit. Isinya dividen, saham
  bonus, split, reverse split, rights issue, waran (termasuk waran terstruktur di ticker induknya), tender offer, RUPS
  dan public expose, lengkap dengan tanggal dan syaratnya. Tanggal pengumuman tidak ada di Stockbit.
- **Harga:** tabel `Price_Stock_Indonesia_IDX`, harga harian dari TradingView sejak 2 Januari 2018.
- **Nama dan sektor:** `IDX_Stock_Universe`. Hanya saham yang dimuat; reksa dana dan indeks tidak. Ticker yang punya
  event tetapi tidak ada di daftar saham EDGE tetap ditampilkan dengan tanda (mungkin baru tercatat, disuspensi, atau
  sudah delisting), **kecuali** kode yang bukan kode saham: kode saham BEI selalu empat huruf, jadi seri waran (CYBR-W)
  dan kode reksa dana indeks (R-LQ45X) keluar; kode yang huruf depannya di daftar EDGE lebih banyak dipakai reksa dana
  daripada saham (X: 45 reksa dana, 3 saham per 30 November 2026) juga keluar (XAFA, XBNI). Kode yang keluar tercatat di
  berkas (`left_out`) dan di log publisher.
- **Tanggal palsu dari sumber:** Stockbit mengirim tanggal yang kosong sebagai 0001-01-01, 1970-01-01, atau 1116-12-07.
  Tidak ada aksi korporasi BEI sebelum bursa dibuka kembali (10 Agustus 1977) atau sesudah 2100, jadi tanggal seperti itu
  disimpan kosong (loader `stockbit_events.term_date`; baris lama dibetulkan migrasi `20261130_003`).
- **Penutupan terakhir tiap saham:** berkas memuat penutupan final terakhir setiap saham (`closes`) untuk kepala panel
  riwayat, juga untuk saham yang hanya punya RUPS atau waran.
- **Berkas halaman:** publisher (`corp_actions.py`) membangun satu berkas `corp_actions-events` dari tabel di atas dan
  dari fungsi database `corporate_action_payout()`. Berkas dibangun ulang setiap kali isinya berubah, jadi ikut setiap
  putaran Stockbit dan setiap hari harga baru.
- **Berkas dibagi dua supaya halaman cepat terbuka (ERRORS M653 butir 5, keputusan pengguna 11 Desember 2026):**
  isi berkas itu juga ditulis sebagai dua bagian. Angkanya sama persis dengan berkas utuh; yang berbeda hanya baris mana
  yang ada di bagian mana.
  - `corp_actions-recent` (bagian terbaru): semua aksi yang tanggal kuncinya pada atau sesudah **tanggal 1 pada bulan
    yang 3 bulan sebelum bulan harga terakhir**, termasuk semua aksi yang akan datang. Bagian ini juga membawa daftar
    saham, harga penutupan terakhir, jenis aksi dan jumlah per status dari seluruh berkas.
  - `corp_actions-older` (bagian riwayat): semua baris sebelum tanggal itu.
  - Contoh nyata (11 Desember 2026, harga terakhir 10 Desember 2026): batasnya 1 September 2026. Bagian terbaru berisi
    543 dari 19.304 aksi (39 KB terkompresi), bagian riwayat 18.761 aksi (524 KB). Berkas utuh 560 KB.
  - Halaman membaca bagian terbaru dulu dan langsung menggambar tampilan awalnya (periode 3M, selalu di dalam bagian
    terbaru karena jendela "3 bulan dari hari ini" tidak pernah mulai sebelum batas itu). Bagian riwayat dibaca sesudah
    tampilan pertama muncul. Selama riwayat belum datang, tampilan yang membutuhkannya (pencarian, periode 1Y atau All,
    rentang yang mulai sebelum batas, panel History) menulis "Loading earlier events" dan tidak menampilkan jumlah atau
    daftar yang belum lengkap.
  - Batas diambil dari data (tanggal harga terakhir), bukan dari jam server, jadi data yang sama selalu menghasilkan
    bagian yang sama. Kedua bagian membawa tanda publikasi yang sama (`part.set`); bila halaman mendapat dua bagian dari
    publikasi berbeda, ia membaca ulang keduanya.
  - `corp_actions-events` (berkas utuh) tetap diterbitkan: situs live yang masih memakai halaman lama membacanya, dan
    halaman baru memakainya bila sebuah publikasi belum punya bagian.

## 2. Masalah yang diselesaikan: harga tersimpan sudah disesuaikan

TradingView menulis ulang seluruh riwayat harga setiap kali ada split, saham bonus atau rights issue, supaya grafik
tidak meloncat. Akibatnya harga lama yang tersimpan **bukan** harga yang benar-benar diperdagangkan hari itu.

Contoh BBCA: split 1:5 pada 13 Oktober 2021. Harga cum date dividen 7 April 2021 tersimpan **6.250**, padahal hari itu
diperdagangkan **31.250** (6.250 x 5). Nominal dividen dari Stockbit adalah nominal asli hari itu: Rp 432 per saham.

- Rumus lama: 432 / 6.250 = **6,91 %** (salah).
- Rumus halaman ini: 432 / 31.250 = **1,38 %** (benar).

Terminal tidak lagi menampilkan yield, harga sesudah split dan premium tender (keputusan user UD89 "C"); halaman ini
menampilkannya dengan rumus yang benar.

## 3. Mengembalikan harga yang diperdagangkan (`corporate_action_price_basis`)

Untuk setiap saham, aksi yang mengubah jumlah saham diproses dari yang **terbaru** ke yang terlama. Faktornya:

| Aksi | Faktor | Contoh |
|---|---|---|
| Split, reverse split | baru / lama | split 1:5 -> 5; reverse split 10:1 -> 0,1 |
| Saham bonus, dividen saham | (lama + baru) / lama | bonus 131:1 -> 132/131 |
| Rights issue | harga cum asli / harga teoretis ex-rights | ENRG 2:1 harga tebus 310 -> 1.440 / 1.063,33 |
| Rights issue dengan harga tebus di atas harga pasar | 1 (TradingView tidak menyesuaikan) | TOWR 2025, TRIS 2019 |

Faktor bertumpuk. Harga asli = harga tersimpan x hasil kali faktor semua aksi **sesudah** tanggal itu.

Contoh SIDO (split 1:2 pada September 2020, lalu bonus 131:1 pada September 2021):
- Dividen Rp 27, cum 17 April 2020: harga tersimpan 590,49228 x 2 x 132/131 = **1.190**. Yield 27 / 1.190 = **2,27 %**
  (rumus lama 4,57 %).
- Dividen Rp 18,9, cum 9 April 2021: hanya bonus sesudahnya: 784,01496 x 132/131 = **790**. Yield **2,39 %**.

Untuk rights issue, harga cum asli dihitung balik dari harga teoretis yang disimpan TradingView:
harga asli = ((lama + baru) x harga tersimpan - baru x harga tebus) / lama.
Contoh ENRG (cum 2 Oktober 2026): ((2 + 1) x 1.063,332 - 1 x 310) / 2 = **1.440**, persis harga transaksinya.

**Apakah riwayat sudah memuat aksi itu?** Tidak selalu. Aksi sesudah muat awal yang belum ditarik ulang (PSSI, PPGL, BMAS
November 2026) belum disesuaikan. Fungsi memutuskannya dari data, per aksi:
1. Lima harga penutupan terakhir sebelum tanggal ex (sesudah aksi sebelumnya) diuji dua kali: dikali faktor ("sudah
   disesuaikan") dan tidak dikali ("belum"). Yang benar jatuh tepat di fraksi harga BEI.
2. Bila keduanya jatuh di fraksi (split angka bulat menjaga harga tetap bulat), loncatan harga di tanggal ex yang
   memutuskan: riwayat yang belum disesuaikan turun kira-kira sebesar rasio aksi di tanggal ex; yang sudah disesuaikan
   tidak meloncat.
3. Bila aksi tidak punya rasio atau harga tebus, tidak ada harga di sekitarnya, atau ujinya ambigu atau gagal, semua
   angka **sebelum** aksi itu ditandai tidak pasti dan disembunyikan.

## 4. Fraksi harga BEI (`corporate_action_on_price_grid`)

Harga saham BEI selalu rupiah bulat dalam fraksinya (sejak 2016): di bawah Rp 200 per 1; Rp 200 - < 500 per 2;
Rp 500 - < 2.000 per 5; Rp 2.000 - < 5.000 per 10; Rp 5.000 ke atas per 25. Harga yang dihitung balik dianggap sah bila
selisihnya ke kelipatan fraksi terdekat paling banyak 0,05 % dari harga dan paling banyak 0,4 fraksi (TradingView
membulatkan harga yang disesuaikan; FORU kembali sebagai 2.560,33). Contoh: 1.190 sah; 1.180,98 tidak.

## 5. Angka di kolom Remarks (`corporate_action_payout`)

Setiap dividen tunai, tender offer dan saham bonus mendapat:

| Angka | Rumus | Harga yang dipakai |
|---|---|---|
| Yield dividen | nominal / harga x 100 | lampau: harga asli pada **cum date**; upcoming dan running: **penutupan terakhir** |
| Premium/diskon tender | (harga tender / harga - 1) x 100 | lampau: harga asli pada **akhir periode penawaran**; berjalan: **penutupan terakhir** |
| Saham bonus | baru / lama x 100 | tanpa harga |

Halaman memilih harga menurut status event (Past memakai harga hari acuan; Upcoming dan Running memakai penutupan
terakhir). Angka disimpan dengan 6 desimal dan dibulatkan sekali di halaman menjadi 2 desimal (ITMG 1,714985 → 1,71 %). Contoh nyata (data per 30 November 2026): dividen SIDO Rp 10, cum 2 November 2026: 10 / 328 = **3,05 %**;
tender TGUK Rp 56, periode sampai 8 Desember 2026 (masih berjalan): 56 / 87 - 1 = **-35,6 %** (diskon); bonus 30:1:
**3,33 %** saham baru.

Hari acuan dividen yang tidak punya cum date di sumber: sesi terakhir sebelum tanggal ex.

**Tanda "check the terms" (keputusan user UD104 B, 2026-11-30):** premium tender di bawah **-80 %** tetap ditampilkan (hitungannya
benar), tetapi di bawah angkanya tertulis "check the terms" dan tooltip-nya meminta memeriksa syarat penawaran (harga per saham,
kelas saham, split atau rights issue di sekitarnya). Contoh: PACK, penawaran Rp 37 terhadap harga transaksi 2.000 pada akhir
periode (26 Maret 2025): -98,1 %. Batasnya konstanta halaman `TENDER_CHECK_BELOW` (`apps/edge-bff/corp_actions/src/model.ts`).

## 6. Kapan angka disembunyikan

Angka tidak pernah ditampilkan bila tidak pasti benar. Statusnya ikut di berkas, dan halaman menuliskan alasannya.

| Status | Arti |
|---|---|
| `ok` | angka tampil |
| `upcoming` | hari acuan sesudah sesi terakhir bursa (penutupan terakhir terbaru dari semua saham): belum terjadi |
| `no_date` | sumber tidak memberi hari acuan (dividen tanpa cum date dan ex date, tender tanpa akhir periode) |
| `before_first_price` | sebelum harga pertama tersimpan (2 Januari 2018) |
| `no_price` | tidak ada harga dalam 10 hari sebelum hari acuan, ticker tanpa harga, atau harga saham itu berhenti sebelum hari acuannya (disuspensi atau delisting: PLIN, SUPR, IBST, EDGE). Untuk event yang akan datang, penutupan terakhir saham itu lebih dari 10 hari sebelum sesi terakhir bursa (halaman, `STALE_DAYS`; contoh IBST, dividen Rp 111,04 ex 7 Januari 2027: penutupan terakhirnya 20 April 2026) |
| `basis_uncertain` | ada aksi sesudahnya yang tidak bisa dipastikan (rasio kosong, uji ambigu atau gagal) |
| `off_grid` | harga yang dihitung balik tidak jatuh di fraksi BEI: ada aksi yang tidak tercatat di Stockbit atau rasionya salah (contoh SMRA, ASJT, SOCI, SAPX, SDRA) |
| `action_between` | (penutupan terakhir) ada split, bonus atau rights di antara hari acuan dan penutupan terakhir, jadi skalanya beda |
| `no_amount` | nominal kosong di sumber |
| `not_idr` | dividen bukan rupiah |

Keputusan tampil/sembunyi **tidak disimpan sebagai daftar**: dihitung ulang dari data setiap kali berkas dibangun. Selama
datanya sama hasilnya sama; bila Stockbit melengkapi aksi yang hilang, memperbaiki rasio, atau harga ditarik ulang,
angkanya otomatis benar dan tampil. Jumlah per status ada di berkas (`statuses`) dan di log publisher setiap lari.

Hasil di dev (30 November 2026): 3.058 dividen saham sejak 2018 yang punya harga dekat hari acuannya: **3.008 tampil**,
39 dasar harga tidak pasti, 10 di luar fraksi; tender 114 tampil. Dicek ulang oleh perhitungan Python terpisah: 5.516
dividen dan tender, 0 beda.

## 7. Tanda "Baru"

Event yang pertama kali terlihat (`first_seen_at`) di putaran Stockbit terakhir **yang menambah event**. Putaran yang
tidak menambah apa pun (misalnya putaran kedua di hari yang sama) tidak menghapus tanda itu. Baris yang sekadar berubah
isinya tidak menjadi "Baru".

Label "Events to" di kepala halaman memakai putaran terakhir yang **memuat** event, menambah atau tidak
(`loaded_round`), jadi menunjukkan kesegaran data, bukan tanggal tanda "Baru".

## 8. Angka teknis yang dihasilkan kode

<!-- corp-action-live:start -->

Ditulis oleh `scripts/corp_action_formulas_doc.py --write` dari kode di repo; jangan diedit dengan tangan.

| Konstanta publisher (`corp_actions.py`) | Nilai | Arti |
|---|---|---|
| `SCHEMA` | 1 | versi format file |
| `FILE` | corp_actions-events | nama file halaman (utuh, seluruh riwayat) |
| `RECENT` | corp_actions-recent | nama bagian terbaru file (yang dibaca halaman lebih dulu) |
| `OLDER` | corp_actions-older | nama bagian riwayat file (baris sebelum bagian terbaru) |
| `RECENT_MONTHS` | 3 | bagian terbaru mulai dari tanggal 1 pada bulan sekian bulan sebelum bulan harga terakhir |
| `STOCK` | stock | "Security Type" saham di IDX_Stock_Universe (reksa dana dan indeks tidak dimuat) |
| `MAINTAINED_BY` | daily, backfill, events, corp_actions | mode publisher yang membangun ulang file bila isinya berubah |

| Kode | Sumber | Sidik jari (md5) |
|---|---|---|
| `corp_actions.py` | `apps/terminal-publisher/corp_actions.py` (= `CODE` publisher) | `5148158a15fe4404d0481ddd7f120b26` |
| `corporate_action_on_price_grid` | isi fungsi di `database/migrations/20261130_002_corporate_action_payout.sql` | `2b0e96999666f21e6f3e5b2a0d1f7160` |
| `corporate_action_price_basis` | isi fungsi di `database/migrations/20261130_002_corporate_action_payout.sql` | `d83f9ebbe155f7faf5bdbbcff8bbe46b` |
| `corporate_action_payout` | isi fungsi di `database/migrations/20261130_003_corporate_action_dates_and_statuses.sql` | `723390dacf384f6a460ab92f85a41b69` |

<!-- corp-action-live:end -->
