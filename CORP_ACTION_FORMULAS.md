# Rumus halaman Corporate Actions

<!-- explained-for: corp_actions.py=ede751cc5862035cf566e52d9f7f5a01, corporate_action_on_price_grid=2b0e96999666f21e6f3e5b2a0d1f7160, corporate_action_price_basis=d83f9ebbe155f7faf5bdbbcff8bbe46b, corporate_action_payout=a2ba11f7ac445f4b47e657c616264a1d -->

Dokumen ini menjelaskan setiap angka di halaman **Corporate Actions** EDGE dalam bahasa sederhana, dengan contoh nyata.
Keputusan user: EXEC.md EXEC-CORP-ACTION (UD88-UD98, 2026-11-30). Cacat yang diperbaiki: ERRORS M583.

## 1. Dari mana datanya

- **Aksi korporasi:** tabel `idx_event_annotation`, diisi ulang setiap putaran runner Stockbit. Isinya dividen, saham
  bonus, split, reverse split, rights issue, waran (termasuk waran terstruktur di ticker induknya), tender offer, RUPS
  dan public expose, lengkap dengan tanggal dan syaratnya. Tanggal pengumuman tidak ada di Stockbit.
- **Harga:** tabel `Price_Stock_Indonesia_IDX`, harga harian dari TradingView sejak 2 Januari 2018.
- **Nama dan sektor:** `IDX_Stock_Universe`. Hanya saham yang dimuat; reksa dana dan indeks tidak. Ticker yang punya
  event tetapi tidak ada di daftar saham EDGE tetap ditampilkan dengan tanda (mungkin baru tercatat, disuspensi, atau
  sudah delisting).
- **Berkas halaman:** publisher (`corp_actions.py`) membangun satu berkas `corp_actions-events` dari tabel di atas dan
  dari fungsi database `corporate_action_payout()`. Berkas dibangun ulang setiap kali isinya berubah, jadi ikut setiap
  putaran Stockbit dan setiap hari harga baru.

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
terakhir). Contoh nyata (data per 30 November 2026): dividen SIDO Rp 10, cum 2 November 2026: 10 / 328 = **3,05 %**;
tender TGUK Rp 56, periode sampai 8 Desember 2026 (masih berjalan): 56 / 87 - 1 = **-35,6 %** (diskon); bonus 30:1:
**3,33 %** saham baru.

Hari acuan dividen yang tidak punya cum date di sumber: sesi terakhir sebelum tanggal ex.

## 6. Kapan angka disembunyikan

Angka tidak pernah ditampilkan bila tidak pasti benar. Statusnya ikut di berkas, dan halaman menuliskan alasannya.

| Status | Arti |
|---|---|
| `ok` | angka tampil |
| `upcoming` | hari acuan belum terjadi (dipakai penutupan terakhir) |
| `before_first_price` | sebelum harga pertama tersimpan (2 Januari 2018) |
| `no_price` | tidak ada harga dalam 10 hari sebelum hari acuan, atau ticker tanpa harga |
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

## 8. Angka teknis yang dihasilkan kode

<!-- corp-action-live:start -->

Ditulis oleh `scripts/corp_action_formulas_doc.py --write` dari kode di repo; jangan diedit dengan tangan.

| Konstanta publisher (`corp_actions.py`) | Nilai | Arti |
|---|---|---|
| `SCHEMA` | 1 | versi format file |
| `FILE` | corp_actions-events | nama file halaman |
| `STOCK` | stock | "Security Type" saham di IDX_Stock_Universe (reksa dana dan indeks tidak dimuat) |
| `MAINTAINED_BY` | daily, backfill, events, corp_actions | mode publisher yang membangun ulang file bila isinya berubah |

| Kode | Sumber | Sidik jari (md5) |
|---|---|---|
| `corp_actions.py` | `apps/terminal-publisher/corp_actions.py` (= `CODE` publisher) | `ede751cc5862035cf566e52d9f7f5a01` |
| `corporate_action_on_price_grid` | isi fungsi di `database/migrations/20261130_002_corporate_action_payout.sql` | `2b0e96999666f21e6f3e5b2a0d1f7160` |
| `corporate_action_price_basis` | isi fungsi di `database/migrations/20261130_002_corporate_action_payout.sql` | `d83f9ebbe155f7faf5bdbbcff8bbe46b` |
| `corporate_action_payout` | isi fungsi di `database/migrations/20261130_002_corporate_action_payout.sql` | `a2ba11f7ac445f4b47e657c616264a1d` |

<!-- corp-action-live:end -->
