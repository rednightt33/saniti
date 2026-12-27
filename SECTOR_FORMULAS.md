# Rumus Sector Analysis (dev)

<!-- explained-for: sector.py=18b0584320a264bb324e6d197d244e7c, refresh_feature_08_day=04c532e911d08570d5a4e49a4ce26510, feature_08_weight=d50d377f4793bc09e0715d8899709ebe -->

Dokumen ini menjelaskan **setiap angka halaman Sector Analysis** (tab "Sector Analysis" di EDGE) dengan bahasa
sederhana dan contoh angka asli dev. Pakai dokumen ini saat ingin mengubah rumus, atau saat bertanya dari mana sebuah
angka datang. Keputusan user yang membentuk rumusnya ada di `EXEC.md` EXEC-SECTOR-ANALYSIS (UD66 A-J, UD67 "1A 2A 3
go", 26 Nov 2026); kontrak antarbagian di `verification/sector_analysis/CONTRACT.md`.

- **Sumber kebenaran:**
  - Fungsi database `public.refresh_feature_08_day(date)` (migrasi `20261126_001`): angka per kelompok per tanggal di
    tabel `Feature_08_Group_Daily` (anggota, breadth EMA, naik/tetap/turun, return tertimbang, indeks industri).
  - Fungsi database `public.feature_08_weight(date)`: **satu-satunya** sumber bobot (keputusan D1). Sejak 15 Des 2026
    bobotnya **market cap** (`stock_market_cap`, basis `market_cap`), sama dengan ukuran kotak Overview; bagian 3
    menjelaskan rumusnya dan basis sebelumnya (nilai transaksi).
  - `apps/terminal-publisher/sector.py`: membaca Postgres dan menulis file `sector/*.json.gz` di storage.
  - Halaman (`apps/edge-bff/sector`, bagian S4): menghitung yang bergantung pada pilihan pengguna (periode, urutan,
    peta rotasi, pasangan, korelasi, beta) dari file-file itu. Halaman tidak pernah membaca database.
- **Angka yang berlaku** (jendela, periode, sidik jari kode) ada di bagian paling bawah, ditulis otomatis dari kode.
- **Contoh** memakai data asli dev: tanggal halaman **Rabu 25 Nov 2026**, sesi sebelumnya Selasa 24 Nov 2026, 300 sesi
  seri sejak 1 Sep 2025. Rupiah ditulis dalam miliar (Rp M) atau triliun (Rp T). Angka grup (bagian 2-5) dihitung oleh
  SELECT dari fungsi refresh itu sendiri, dijalankan read-only di dev sebelum migrasi diterapkan
  (`verification/sector_analysis/db/crosscheck_dev_20261126.txt`, 0 beda dengan hitungan ulang independen).

## Cara dokumen ini dijaga tetap benar

1. **Setiap push ke GitHub:** tes `scripts/tests/test_sector_formulas_doc.py` menjalankan
   `scripts/sector_formulas_doc.py --repo`. Tes merah bila konstanta atau sidik jari di bagian bawah tidak sama dengan
   kode, atau penjelasan di atas ditulis untuk versi kode yang lain (baris `explained-for`).
2. **Setelah migrasi diterapkan di dev:** `--check` juga membandingkan kedua fungsi di database dev dengan isi migrasinya
   (masuk ke workflow harian `database-schema-docs.yml` setelah migrasi diterapkan; sebelum itu fungsinya belum ada di
   dev).
3. **Aturan kerja (AGENTS.md):** setiap perubahan rumus Sector Analysis memperbarui dokumen ini di commit yang sama:
   jalankan `python3 scripts/sector_formulas_doc.py --write`, perbarui penjelasan, samakan baris `explained-for`.

"Sidik jari" = md5 dari isi kode. Sidik jari `sector.py` juga dipakai publisher sebagai `CODE`: kalau berubah, publisher
menulis ulang semua file harian Sector Analysis, dan menulisnya sebagai elemen terakhir `sector_stamp` di `state.json`.

---

## Gambaran: dari mana angka datang

```
Postgres (harga harian final, Feature 04, daftar saham)
  ─► refresh_feature_08_day (dipanggil feature-04-worker setelah Feature 04 tanggal itu selesai)
  ─► Feature_08_Group_Daily (per tanggal: pasar, 11 sektor, 58 industri)
  ─► publisher (sector.py) ─► sector-meta, sector-series, sector-day-<tanggal>, sector-stocks-<indeks>
  ─► halaman (menghitung periode, peringkat, rotasi, pasangan, beta dari file)
```

| File | Isinya | Kapan diunduh |
|---|---|---|
| `sector-meta` | pasar (IHSG), pembanding (IHSG, LQ45), basis bobot dan labelnya, periode, 11 sektor (nama, nama pendek, kode indeks), industri dengan sektornya, semua saham biasa (nama, sektor, industri), 20 tanggal pilihan | saat halaman dibuka |
| `sector-series` | 300 sesi: penutupan IHSG, LQ45 dan 11 indeks sektor; breadth per kelompok (IHSG dan tiap sektor); level dan jumlah anggota tiap industri | saat halaman dibuka |
| `sector-day-<tanggal>` | satu tanggal: semua saham yang punya penutupan final hari itu (penutupan, volume, return, bobot, posisi terhadap EMA, lama status) | tanggal yang dipilih |
| `sector-stocks-<indeks>` | satu sektor: penutupan harian setiap sahamnya selama 300 sesi (nama file memakai kode indeks huruf kecil, misalnya `sector-stocks-idxfinance`) | hanya saat garis saham atau beta saham sektor itu dibuka; kesebelas file saat rentang Custom dipilih di Advancers and decliners atau kolom "Up <rentang>" (bagian 8.7) |

---

## 1. Tanggal dan periode

- **Sesi** = satu tanggal pasar: tanggal dengan penutupan harian final IHSG (entitas `MARKET` di `Feature_Index_Entity`).
- **20 tanggal pilihan** (keputusan I) sama persis dengan Overview: 20 tanggal pasar terbaru yang punya baris Feature 01.
- **Periode** (keputusan E, sama dengan Overview): 1D = 1 sesi, 3D = 3, 1W = 5, 2W = 10, 1M = 20, 3M = 60, 6M = 120,
  1Y = 252. "4W/8W/12W" = 20/40/60 sesi; langkah mingguan = 5 sesi.
- **YTD**: dari penutupan sesi terakhir tahun sebelumnya. Contoh: untuk 25 Nov 2026 dasarnya **30 Des 2025**.
- **Custom**: sama dengan Overview (`OVERVIEW_FORMULAS.md` bagian 12b): dasar return = sesi sebelum sesi pertama rentang,
  rentang paling panjang 365 hari. Tanggal di luar data **ditolak** dengan pesan (seperti Overview), dan popover menulis
  rentang persis seperti kartu menuliskannya: kartu return dari penutupan dasar ("3 Sep – 26 Nov · 60 sessions" untuk
  sesi pertama 4 Sep), garis breadth (sebuah level, bukan return) dari sesi pertamanya sendiri. Rentang yang tersimpan di
  alamat halaman tetapi keluar dari data tanggal yang dipilih dipotong ke data yang ada dengan catatan di kartu, atau
  diganti periode bawaan kartu dengan catatan; tidak pernah diganti diam-diam (cek 1, 27 Nov 2026: RP-1, OR-6, BD-7).
- **Return sebuah indeks atau saham selama n sesi** = (penutupan hari ini / penutupan n sesi sebelumnya − 1) × 100.
  Contoh IHSG 25 Nov 2026: 5.197,61 / 5.241,59 − 1 = **−0,84%** (1D); 1W −0,96%; 1M −1,60%; 3M −21,20%; YTD −39,89%;
  1Y −37,66%.
- Pembanding semua kartu adalah IHSG; Beta & Correlation boleh memakai LQ45 (keputusan A1).

## 2. Kelompok dan anggotanya (`Feature_08_Group_Daily`)

Satu baris per tanggal pasar per kelompok:

| Kelompok | Nama di tabel | Anggota |
|---|---|---|
| `MARKET` | kode pasar (`IHSG`) | semua saham biasa (`Security Type` = stock), sektor "Undefined" ikut |
| `SECTOR` | nama sektor IDX (misalnya `Financials`) | saham dengan `IDX_Stock_Universe."Sector"` itu (11 sektor dari `Feature_Index_Entity`) |
| `INDUSTRY` | nama industri IDX-IC (misalnya `Banks`) | saham dengan `"Industry"` itu, kecuali "Undefined"; sektornya = sektor kebanyakan sahamnya |

- **members** = anggota yang punya penutupan harian final pada tanggal itu. Contoh 25 Nov 2026: pasar **837**,
  Financials **98**, Banks **46**.
- **Keanggotaan memakai klasifikasi hari ini** (sama dengan Overview dan Feature 01): saham yang pindah sektor dihitung di
  sektor barunya untuk semua tanggal lama. Riwayat berbasis keanggotaan sekarang punya bias survivorship.
- Kelompok tetap punya baris walau tidak ada anggota yang bertransaksi (members 0).

## 3. Bobot (satu basis, bisa diganti)

- **Sejak 15 Des 2026 (EXEC-MCAP M5-3, diterapkan di dev; user: "Dihitung ulang sejak tanggal 2021 ... Go"):**
  `feature_08_weight(tanggal)` = **market cap** saham (`stock_market_cap`, basis `market_cap`, label "market
  capitalisation"), untuk **semua** tanggal sejak 25 Jan 2021 (dihitung ulang sekali: 1.419 tanggal, 99.330 baris).
- Sebelumnya (sampai 14 Des 2026): rata-rata nilai transaksi 20 sesi, Σ(penutupan × volume) ÷ 20 (`adv20_value`), ukuran
  likuiditas; kini ada di `stock_traded_value_20d` (Leaderboard, dan "Value traded" di Market map).
- Semua bobot halaman memakai basis ini: indeks industri, luas kotak peta, "top-N terbesar", ukuran titik.
- **weight_sum** = jumlah bobot anggota pada tanggal itu. Contoh 14 Des 2026 (market cap): pasar Rp 8.325 T (832
  anggota), Financials Rp 2.625 T, Banks Rp 2.127 T (81% dari Financials). BBCA sendiri Rp 715 T, sekitar 27% dari
  Financials. (Dengan nilai transaksi dulu, 25 Nov 2026: pasar Rp 9,39 T per hari, BBCA 39% dari Financials.)
- Ganti basis = versi baru fungsi ini (nama basis baru), lalu hitung ulang semua tanggal (job backfill). Halaman membaca
  labelnya dari file, jadi halaman tidak berubah.
- Saham tanpa market cap pada tanggal itu tidak punya bobot: tidak ikut return tertimbang, luas kotak dan "top-N". Ada
  dua sebab: TradingView tidak punya riwayat jumlah saham kuartalan/tahunannya (tanggal lama), atau tidak ada market cap
  harian dalam 20 sesi. Contoh: **Consumer Electronics** (satu anggota, DOSS) tidak punya level indeks dari 2025 sampai
  14 Des 2026, karena DOSS tidak punya riwayat jumlah saham. Sejak 14 Des 2026 DOSS punya market cap harian (Rp 215,6
  M), jadi level industri itu mulai lagi pada refresh 15 Des 2026 (MC15 A: aturannya tetap "tanpa market cap, tanpa
  bobot"). 30 saham mendapat market cap pertamanya dari data harian 14 Des 2026 (ERRORS M722).
- **EXEC-MCAP M5-3 (diterapkan di dev 15 Des 2026; MC2 "2A", MC14):** migrasi `20261214_005` membuat
  `feature_08_weight` = `stock_market_cap(tanggal)`, basis `market_cap` (label "market cap", MC22 b): market cap baris
  harga final terbaru pada atau sebelum tanggal itu yang punya market cap, paling jauh 20 sesi pasar ke belakang. Sesudah
  migrasi, job backfill (`verification/sector_analysis/db/backfill/backfill_job.py`) menghitung ulang setiap tanggal
  `Feature_08_Group_Daily` supaya tidak ada deret yang mencampur dua basis; validator independen kini menghitung kedua
  basis (gladi `bdeb1332`: 8 tanggal 2021-2026, 0 beda; total pasar 14 Des 2026 Rp 8.325 T). Contoh: return 1 hari
  tertimbang pasar 14 Des 2026 = −0,56 % (bobot market cap 11 Des).
- **"Value traded" di Market map** (SW4): sejak M5-3 file harian membawa `value_20d` per saham
  (`stock_traded_value_20d`, rata-rata nilai transaksi 20 sesi). Pilihan "Value traded" menggambar kotak dengan nilai
  itu, "Weight" dengan bobot (market cap); file lama tanpa kolom itu menampilkan pilihan "Value traded" nonaktif dengan
  alasannya.
- **Riwayat bobot per saham di file per sektor** (`sector-stocks-<indeks>`, EXEC-SECTOR-WINDOWS, keputusan user 13 Des
  2026 "SW1 A --> siapkan port nanti utk updoate ke MCAP"): untuk tiap anggota dan tiap tanggal seri (300 sesi):
  - `raw_weight` = `feature_08_weight` tanggal itu (Rp market cap untuk basis `market_cap`; dulu Rp per hari untuk
    `adv20_value`);
  - `weight` = **pangsa bobot di sektornya** = bobot saham ÷ jumlah bobot semua anggota sektor yang punya bobot tanggal
    itu × 100, 3 desimal; kosong bila saham tidak punya bobot (tidak punya market cap dalam 20 sesi). Contoh dengan
    angka 25 Nov 2026: BBCA Rp 715,55 T dari Financials Rp 2.536,03 T = **28,216%** (dengan nilai transaksi dulu:
    Rp 1,10 T dari Rp 2,80 T per hari = 39,286%).
  - `weight_basis`, `weight_label` dan `weight_fn` (sidik jari fungsi bobot **beserta setiap fungsi yang dipanggilnya**,
    sekarang `stock_market_cap`; `fnstamp.py`, ERRORS M717) ikut ditulis. Publisher membawa bobot dari
    publikasi sebelumnya selama `weight_fn` sama, dan membaca ulang hanya tanggal yang belum ada plus 3 tanggal terbaru
    (jendela koreksi). Bila fungsi bobot diganti (misalnya ke market cap), `weight_fn` berubah dan **semua 300 tanggal
    dibaca ulang** otomatis: inilah "port" ke market cap, tanpa perubahan lain di publisher maupun halaman.
  - Penutupan 300 tanggal di file yang sama juga dibawa dari publikasi sebelumnya, dan setiap lari dibandingkan dengan
    tabel harga (`overview.moved_stocks`, ERRORS M1118). Saham yang riwayatnya ditulis ulang (split yang ditarik ulang) dibaca
    utuh, dan semua bobot serta file harian dibuat lagi pada lari itu.
  - Satu panggilan `feature_08_weight` per tanggal, 10–18 ms di dev (`verification/sector_analysis/db/EXPLAIN.md`): lari
    pertama atau mode manual sekitar 300 panggilan (±5 detik), lari harian biasanya 3–4 panggilan.
- **Kontribusi saham di jendela expand** (dipakai halaman, bukan file): untuk rentang dari sesi *a* sampai *b*, bobot
  awal sᵢ = pangsa bobot saham pada sesi *a* (dinormalkan ulang ke saham yang punya close di *a* dan *b*); return keranjang
  = Σ sᵢ × rᵢ; **kontribusi saham = sᵢ × rᵢ** (poin persen), sehingga jumlah kontribusi = return keranjang. Keranjang
  ini memakai bobot market cap penuh, jadi returnnya **bisa berbeda dari indeks sektor resmi IDX** (yang memakai market
  cap free float); halaman menampilkan keduanya berdampingan dan menamai bobotnya dengan `weight_label`.

## 4. Breadth: saham di atas EMA50 dan EMA200

- **n_ema50** = anggota yang punya baris Feature 04 (Daily) dengan `ema_50` terisi; **above_ema50** = dari mereka, yang
  `close > ema_50` (close milik Feature 04). Sama untuk EMA200. Close yang sama persis dengan EMA dihitung **tidak** di
  atas.
- **% di atas EMA50** = above_ema50 / n_ema50 × 100. Contoh 25 Nov 2026: pasar 133 / 837 = **15,9%**; EMA200 132 / 829
  = 15,9%; Financials 22 / 98 = 22,4% (EMA200 14 / 98 = 14,3%); Banks 12 / 46 = 26,1%.
- Baris pasar **sama persis** dengan breadth Overview (`BREADTH_SQL`): dev 25 Nov 2026 Overview 837 / 133 / 829 / 132.
- Tidak ada EMA20 (keputusan C1: Feature 04 tidak punya EMA20). Saham baru yang belum punya EMA tidak masuk penyebut.

## 5. Naik, tetap, turun (A/U/D)

- Setiap anggota dibandingkan dengan **penutupan finalnya sendiri sebelumnya** (setelah suspensi, itu bisa beberapa
  hari pasar yang lalu). Saham baru tanpa penutupan sebelumnya tidak masuk ketiganya.
- Contoh 25 Nov 2026: pasar **197 naik, 187 tetap, 453 turun**; Financials 24 / 31 / 43; Banks 12 / 10 / 24.
- **1D di halaman = angka ini** (sama dengan Overview): kartu Advancers and decliners, kolom "Up 1D" Breadth heatmap dan
  jendelanya memakai `adv/unch/dec` seri. File harian tidak bisa: `r1d`-nya diukur per sesi pasar, jadi kosong untuk saham
  yang tidak bertransaksi di sesi sebelumnya. Contoh dev 26 Nov 2026: seri **311 / 204 / 323** (838 saham, sama dengan
  Overview), sedangkan `r1d` hanya 310 / 202 / 322 (834; BBMD, DUTI, RONY, SURE tidak bertransaksi 25 Nov). Jendela daftar
  saham menyebut saham yang tidak bisa diberi status itu (cek 1 D-2, BD-6).
- Halaman menghitung A/U/D untuk 1W dan 1M sendiri dari return di file harian (bagian 7). Saham tanpa return itu tidak
  dihitung, dan kartu menyebutnya (misalnya "830 of 838 stocks have a 1W return").

## 6. Return tertimbang harian dan indeks industri

- **ret_1d_w** = 100 × Σ w(kemarin) × (penutupan hari ini / penutupan sebelumnya − 1) ÷ Σ w(kemarin), atas anggota yang
  punya kedua penutupan dan bobot pada sesi pasar sebelumnya. Bobot **kemarin** dipakai supaya transaksi hari itu sendiri
  tidak ikut menimbang return hari itu.
- Contoh 14 Des 2026 (bobot market cap 11 Des): pasar **−0,557%**, Financials −0,574%, Banks −0,666%. Ini **bisa
  berbeda dari indeks resmi IDX** karena IDX menimbang dengan kapitalisasi free float, kita dengan market cap penuh.
  (Dengan nilai transaksi dulu, 25 Nov 2026: pasar −1,593%, Financials −0,162% sedangkan IDXFINANCE −0,31%.)
- **index_level** (indeks buatan EDGE untuk industri; industri tidak punya indeks resmi): 100 pada tanggal pertama
  kelompok, lalu level(t) = level terakhir × (1 + ret_1d_w / 100). Contoh hitungan: bila level Banks kemarin 100,
  hari ini 100 × (1 − 0,00129) = 99,871. Hari tanpa return (tidak ada anggota dengan dua penutupan dan bobot) levelnya
  kosong dan level terakhir dipakai lagi besoknya.
- Riwayat dimulai **25 Jan 2021** (tanggal pertama indeks sektor IDX) lewat job backfill; sebelum backfill selesai
  publisher tidak menerbitkan file (tidak pernah setengah terisi).
- Return sebuah industri untuk periode = level(akhir) / level(awal) − 1. Industri dengan 1 anggota returnnya = return
  satu saham itu, bila saham itu punya market cap (Consumer Electronics, satu anggota DOSS tanpa riwayat market cap,
  tidak punya level dari 2025 sampai 14 Des 2026; lihat bagian 3). Periode yang awalnya jatuh sebelum level pertama
  dalam 300 sesi seri returnnya kosong ("—"), bukan dihitung dari level lain. File seri menyimpan level kosong pada hari tanpa return (misalnya
  Alternative Energy Equipment 16 dan 21-25 Sep 2026); **halaman memakai level terakhir** untuk hari itu, jadi return yang
  awal atau akhirnya jatuh di hari itu tetap terhitung (cek 1 D-8).
- **Beda dengan indeks sektor resmi.** Baris sektor di halaman adalah indeks resmi IDX (kapitalisasi free float); baris
  industri adalah indeks EDGE di atas (market cap penuh). Keduanya bisa berbeda besar, bahkan arah: dev 26 Nov 2026
  (bobot market cap), 1Y Transportation & Logistic resmi −18,2%, ketiga industrinya Logistics & Deliveries −4,7%,
  Passenger Ground Transportation −32,2%, Airlines −57,0%; 1M Technology resmi −9,7%, Internet Applications & Services
  −7,2% (dengan bobot nilai transaksi dulu +9,4%: arah berbeda). Metodenya tidak diubah (keputusan D1); kartu Sector
  drill-down menuliskan bedanya setiap kali baris industri dibuka (cek 1 D-1).

## 7. File harian: angka per saham (`sector-day-<tanggal>`)

Setiap saham biasa dengan penutupan final pada tanggal itu, urut sesuai `meta.stocks` (kolom `i`). Contoh **BBCA, 25 Nov
2026**:

| Kolom | Rumus | BBCA |
|---|---|---|
| `close`, `volume` | penutupan dan volume harian final | 5.825; 164.649.600 lembar |
| `r1d`, `r5d`, `r1m`, `r3m` | (penutupan / penutupan 1, 5, 20, 60 sesi pasar sebelumnya − 1) × 100; kosong bila salah satu tidak ada | +0,43% (vs 5.800); +1,30% (vs 5.750); +10,43% (vs 5.275); −12,73% (vs 6.675) |
| `weight` | `feature_08_weight` tanggal itu (market cap) | Rp 715,55 T |
| `value_20d` | `stock_traded_value_20d` tanggal itu: Σ(penutupan × volume) 20 sesi ÷ 20 (luas kotak "Value traded" di Market map) | Rp 1,10 T per hari |
| `above_ema50`, `above_ema200` | 1 bila close Feature 04 > EMA, 0 bila tidak, kosong tanpa EMA | 1 (5.825 > 5.634,95); 0 (5.825 < 6.343,67) |
| `d_ema50`, `d_ema200` | (close / EMA − 1) × 100 | +3,37%; −8,18% |
| `days50`, `days200` | berapa sesi (baris Feature 04 saham itu sendiri) berturut-turut sampai hari ini statusnya sama, paling banyak 300 ("300+") | 3; 251 |
| `since50`, `since200` | sesi pertama status itu; kosong bila sudah 300+ | 23 Nov 2026; 10 Nov 2025 |

- Catatan: return di file ini dihitung dari penutupan per **sesi pasar** (seperti grafik Overview), bukan
  `return_20d_pct` Feature 01 (yang menghitung observasi saham itu sendiri). Saham yang disuspensi di sesi dasar
  returnnya kosong.
- **Kolom Days di halaman** = jumlah **sesi pasar** dari `since` sampai tanggal halaman (keduanya dihitung), supaya sama
  dengan tanggal Since. `days50`/`days200` di file (baris saham itu sendiri) hanya dipakai bila `since` lebih tua dari 300
  sesi seri atau kosong ("300+": paling sedikit). Contoh dev 26 Nov 2026: INPS di atas EMA50 sejak 27 Agu, 19 baris
  sendiri, **66 sesi pasar** → halaman menulis 66 (cek 1 D-3).
- **Pembulatan:** penutupan di `sector-series` dan `sector-stocks` ditulis 2 desimal (sama dengan seri Overview); return
  di file harian dihitung dari penutupan tanpa pembulatan. Selisihnya paling besar 0,005 per harga (misalnya SINI 2 Sep
  2025: 2.460,00 di file saham, 2.459,9978 di tabel harga), di bawah pembulatan angka yang tampil (cek 1 D-6).
- Lama status dihitung sekali dari riwayat Feature 04, lalu setiap hari cukup +1 dari file kemarin (atau mulai lagi dari
  1 bila statusnya berubah).

## 8. Kartu halaman (dihitung halaman dari file)

Nama netral (keputusan A, UD67 2A): "Rotation map", sumbu "Relative strength" dan "Momentum". Kartu tersembunyi di
prototipe dihapus (keputusan H). Rumus kartu mengikuti audit prototipe final (`verification/sector_analysis/final/
formulas.md`), dengan periode keputusan E. "pp" = poin persentase (selisih dua persen).

**Dipakai juga oleh Screener baru dan AI Screener** (UD943, user 27 Des 2026: "Maksudnya lanjut ke sektor analisis."): enam indikator
di `apps/screener-table/catalog.json` (`sec_gain`, `sec_rank`, `sec_map`, `sec_breadth`, `sec_up`, `vs_sector`) memberi setiap saham
angka sektornya atau industrinya: selisih return dengan IHSG, peringkat dan rating, kuadran rotasi, % saham di atas EMA50/200, %
saham naik 1D, dan return saham dikurangi return sektornya. Dihitung dari file yang sama dengan fungsi halaman ini (`model.ts`), untuk 21
sesi terakhir. Mengubah rumus di sini mengubahnya di sana juga; `apps/screener-table/tests/pages.test.ts` membandingkan keduanya.
Beda kecil: peringkat dan rating di sana ada untuk 1W, 1M, 3M dan YTD, dan peringkat industri hanya menghitung industri yang punya level.

### 8.1 Tab Overview
- **Baris KPI:** IHSG 5D (5.197,61; −50,27 poin; −0,96%); "Beating IHSG 5D" = jumlah sektor dengan return 5D − IHSG 5D
  > 0: **4 / 11** (Financials +0,95 pp, Transportation & Logistic +0,90, Healthcare +0,70, Industrials +0,51);
  "Strongest sector 5D" = **Financials +0,95 pp**; "Improving" = jumlah sektor di kuadran Improving peta rotasi.
- **Cumulative Return:** garis (penutupan / penutupan dasar − 1) × 100 sejak dasar periode (1M, 3M bawaan, YTD,
  Custom); daftar kanan = return periode, urut dari terbesar. Contoh 1M Financials +2,53%, IHSG −1,60%.
- **Momentum (horizon vs horizon):** titik sektor dengan x = return satu horizon, y = horizon lain (bawaan x = 3M,
  y = 1M). Financials: x −10,87%, y +2,53% ("Turning up": turun di horizon panjang, naik di horizon pendek). Nama sudut
  mengikuti sumbu mana yang horizonnya lebih pendek: x = 1W dan y = 1M membuat "Turning up" pindah ke kanan bawah (x ≥ 0,
  y < 0); dua horizon yang sama panjang diberi nama netral "Up on 1M only" (cek 1 OR-1).
- **Sector × Horizon:** tabel return 1D, 1W, 1M, 3M, 6M, YTD, 1Y. Financials: −0,31 / −0,00 / +2,53 / −10,87 / +4,56 /
  −19,07 / −14,58%.
- **Market map:** kotak per industri, luas = Σ bobot (bagian 3), isinya 10 saham terbesar per bobot, warna = return 5D
  saham − IHSG 5D (pp). Label industri = rata-rata tertimbang bobot dari selisih itu.

### 8.2 Tab Relative Strength
- **Relative Return:** return sektor n sesi (3, 5 bawaan, 10, atau Custom: bagian 8.7) − return IHSG n sesi. 5D:
  Financials **+0,95 pp** (tertinggi), Technology −2,27 pp (terendah).
- **Rank change:** peringkat 1-11 menurut selisih itu, pada tanggal pembanding (5, 10, 20 sesi lalu, atau Custom) dan
  hari ini; garis hijau bila naik ≥ 3 peringkat, merah bila turun ≥ 3.
- **Weekly excess heatmap:** sel = selisih 5 sesi per blok 5 sesi yang tidak tumpang tindih, mundur dari tanggal halaman
  (4 atau 8 minggu); urut bawaan menurut selisih 20 sesi.
- **Sector drill-down:** per sektor return 3D, 1W, 1M, 3M, YTD; vs IHSG 1M dan 3M; **RS rating** 1-99 = urutan selisih
  1M di antara 11 sektor (1 + 98 × (N − 1 − k) / (N − 1), k = posisi dari atas): Financials **99** (+4,13 pp), Basic
  Materials 1 (−13,81 pp). **Baris industri diberi rating di antara semua 58 industri** (bukan di dalam sektornya), dan
  kartu menuliskannya (cek 1 D-4); Δ 4W = rating hari ini − rating 20 sesi lalu; % di atas EMA50 (bagian 4); kuadran rotasi;
  **Momentum** g = selisih 5D − selisih 1M × 5/20: Financials 0,95 − 4,13 × 5/20 = **−0,08** → "Steady" (Gaining bila
  > +0,5, Fading bila < −0,5). Baris industri memakai level industri (bagian 6) untuk 3M, YTD, Δ 4W dan kuadran.
- **Sector stocks:** garis kumulatif 10 saham terbesar per bobot dari `sector-stocks-<indeks>` (penutupan asli, bukan
  garis buatan).

### 8.3 Tab Rotation
- **Rotation map** (rumus milik kita sendiri, bukan JdK): r = penutupan sektor / penutupan IHSG; **Relative strength**
  = 100 × r / rata-rata 20 sesi r; **Momentum** = 100 × Relative strength hari ini / Relative strength 5 sesi lalu.
  Kuadran: keduanya ≥ 100 Leading; strength ≥ 100 dan momentum < 100 Weakening; strength < 100 dan momentum ≥ 100
  Improving; selain itu Lagging. Contoh Financials: r = 0,24135, rata-rata 20 sesi 0,23809, Relative strength
  **101,37**, 5 sesi lalu 101,61, Momentum **99,76** → **Weakening**. Ekor = titik mingguan (4, 8, 12 minggu).
- **Direction & speed:** perubahan (Δ strength, Δ momentum) selama 1, 2 atau 4 minggu; arah = sudut atan2, kecepatan =
  panjang vektornya.
- **Rotation detail:** kuadran sekarang dan 5/10/20 sesi lalu; kecepatan = jarak yang ditempuh dalam 5 sesi; perubahan
  kuadran terakhir pada seri harian. Bila tanggal peta dipilih di strip IHSG, kartu ini ikut tanggal itu dan menuliskannya;
  kuadran saham (return harian file) tetap tanggal halaman dan menulis "as of" tanggal itu (cek 1 RP-3).
- **Stock momentum quadrant:** titik saham sektor terpilih, x = r1m saham − return 20 sesi pembanding, y = r5d saham −
  return 5 sesi pembanding; ukuran titik = bobot.

### 8.4 Tab Pair Matrix
- **Pair matrix:** sel = return sektor baris − sektor kolom selama periode (spread), atau korelasi Pearson return harian
  (20, 60, 120 sesi). Contoh Financials − Energy 1M: 2,53 − (−7,59) = **+10,12 pp**; korelasi 60 sesi **0,78**.
- **Pair ratio:** rasio Q = penutupan A / penutupan B, rata-rata MA (20, 50) dan pita ± 2 simpangan baku (populasi), z =
  (Q − rata-rata) / simpangan. Financials / Energy dengan MA50: Q 0,5372, rata-rata 0,4672, simpangan 0,0438, **z
  +1,60** (di dalam pita).
- **Pasangan otomatis** (keputusan user UD79 1A, putaran visual 2): halaman dibuka **tanpa pasangan terpilih**. Selama tidak
  ada pilihan, Pair ratio memakai pasangan berurut yang rasionya paling jauh dari rata-rata 60 sesinya (|z| terbesar di
  antara 110 pasangan berurut) dan menuliskan "Automatic pair"; pasangan itu tidak disimpan sebagai pilihan, jadi matriks
  tidak menandai baris mana pun dan tidak ada sel yang diredupkan. File 26 Nov 2026: **Energy / Basic Materials, z
  +2,46**. Klik pada sel, nama sektor, baris Stretched pairs atau baris Beta memilih pasangan; klik kedua pada yang sama
  membatalkan pilihan dan kembali ke pasangan otomatis. Jendela Beta and correlation tanpa pilihan menampilkan saham
  sektor A pasangan otomatis dan menuliskannya.
- **Beta & Correlation** ke IHSG atau LQ45, W sesi (20, 60, 120 bawaan, 252): β = kovarians / varians return harian,
  korelasi Pearson, alpha = return sektor − β × return pembanding. Financials 120 sesi vs IHSG: **β 0,75**, korelasi
  **0,93**, return +4,56% vs IHSG −7,10%, alpha +4,56 − 0,75 × (−7,10) = **+9,86 pp**. Beta saham dihitung sama dari
  `sector-stocks-<indeks>`.
- **Stretched pairs:** 55 pasangan diurutkan menurut |spread| H sesi (3, 5, 20, atau Custom: bagian 8.7). Jendelanya (putaran visual 2) hanya
  berisi "Spread across horizons" (Spread 1D, 3D, 1W, 2W, 1M, 3M; kolom |1M| dihapus): "Rank by" mengurutkan menurut
  |spread| horizon itu (kolomnya diberi latar), "Leader still ahead"/"Leader behind" menyaring pasangan dengan spread
  horizon itu > 0 / < 0 (mati bila Rank by 1M, karena pemimpin 1M selalu di depan), "Show Top 7" membatasi barisnya.

### 8.5 Tab Breadth
- **Breadth vs Price:** garis % di atas EMA50 (atau EMA200) per tanggal dari `sector-series.breadth` (pasar atau satu
  sektor; nilai asli Feature 04 per sektor, bukan garis buatan), dengan IHSG di sumbu kanan; Δ = selisih dengan 5 sesi
  lalu.
- **Breadth heatmap table:** per sektor % saham naik 1D (hitungan seri, bagian 5), 1W/1M (dari `r5d`, `r1m` hari itu,
  saham yang punya return itu), kolom "Up <rentang>" bila pengguna memilih rentang (bagian 8.7), % di atas EMA50 dan
  EMA200, Δ EMA50 1W dari riwayat breadth sektor (tetap 1W). Baris "IHSG (all)"
  juga menghitung saham tanpa sektor IDX-IC ("Other", dev 26 Nov 2026: 8 saham, sehingga 11 baris sektor berjumlah 830 dan
  IHSG 838); tooltip barisnya menyebutnya (cek 1 D-7).
- **Breadth by sector:** % di atas EMA50, % dengan r5d > IHSG 5D, atau % dengan r5d > 0, per sektor.
- **Advancers · Unchanged · Decliners:** jumlah saham naik/tetap/turun per sektor; 1D dari hitungan seri (bagian 5,
  sama dengan Overview), 1W dan 1M dari return harian dengan penyebut yang disebut, Custom dari file saham (bagian 8.7);
  rincian memakai `close` dan `volume` asli.
- **Stock detail:** per saham status di atas/bawah EMA, jaraknya (`d_ema50`, `d_ema200`; jarak yang dibulatkan ke 0 tetap
  bertanda, "−0.0%" untuk saham sedikit di bawah EMA), lama status dalam sesi pasar dan sejak kapan (bagian 7).

### 8.6 Warna sel heatmap (putaran visual 2, keputusan user UD77 2A)
Setiap sel heatmap memakai **7 tingkat warna pekat Overview** (`apps/edge-bff/overview/src/model.ts` `colorOf`, bertanda):
hijau 600 / 500 / 300, abu datar, merah 300 / 500 / 600, teks putih pada tingkat 500 dan 600, sama di tema terang dan
gelap (hanya abu datar yang mengikuti tema, seperti `--ov-flat` Overview). Nilai diubah ke skala Overview:
c = (nilai − pusat) / batas × 3; c ≥ 3 tingkat terkuat, c ≥ 1,5 tingkat tengah, selain itu tingkat muda; nilai yang tidak
tepat di pusat selalu mendapat paling sedikit tingkat muda, hanya nilai tepat di pusat yang abu. Jadi **tingkat terkuat
dicapai tepat pada batas kolom**, tingkat tengah mulai setengah batas. Nilai dibaca **seperti yang tercetak di sel**
(dibulatkan ke desimal yang tampil; cek 2 BD2-4): sel bertuliskan "0 pp" atau "50%" abu, dan dua sel bertulisan sama
di kolom yang sama berwarna sama. Contoh 26 Nov 2026, kolom Δ EMA50 1W tabel Breadth: IHSG +0,3 pp tercetak "0 pp" →
abu datar (dulu hijau muda di samping "0 pp" Cons. Cyc yang abu). Warna teks naik/turun mengikuti aturan yang sama.
- Batas per kartu: Sector × horizon = |return| terbesar di kolom horizon itu; Market map = |5D − IHSG 5D| terbesar di antara
  ubin; Weekly excess heatmap = |selisih| terbesar di seluruh sel; Breadth heatmap table = pusat 50%, batas 50 poin (100%
  terkuat, 75% tengah) dan kolom Δ = batas 25 pp; Pair matrix spread = |spread| terbesar di matriks.
- Contoh file 26 Nov 2026, kolom 1M Sector × horizon: batas = |Basic Materials −10,51%| → merah 600 (c = −3,00);
  Technology −9,71% → c = −2,77 → merah 500; Financials +5,21% → c = +1,49 → hijau 300 (tepat di bawah setengah batas);
  Healthcare −0,39% → merah 300.
- **Korelasi** (Pair matrix mode Correlation) memakai tingkat yang sama dengan dua warnanya sendiri, navy (bergerak
  bersama) dan merah (berlawanan), pada skala tetap karena korelasi bukan ukuran relatif: tingkat terkuat dari ±0,8, tengah
  dari ±0,4, muda di bawahnya. Korelasi 60 sesi antarsektor 26 Nov 2026 berkisar 0,64-0,94 (Financials / Energy 0,78 →
  navy 500); skala tetap 1,0 akan mewarnai hampir semuanya tingkat tengah.
- Saat sektor dikunci atau pasangan dipilih, **sel lain tidak lagi diredupkan** (dulu 32%); baris terpilih ditandai di sel
  namanya (tebal, latar terpilih, garis kiri).

### 8.7 Rentang Custom di Relative return, Stretched pairs, Advancers and decliners dan kolom "Up <rentang>"
Keputusan user 28 Nov 2026 (UD83 "1A", UD84 "2A (Δ tetap 1W)", V11-V12). Rentangnya dipilih dengan popover Custom yang
sama dengan Cumulative return (bagian 1): **dasar = penutupan sesi sebelum From**, akhir = sesi terakhir rentang, paling
panjang 365 hari, paling sedikit 5 sesi; kartu menulis rentang mulai dari tanggal penutupan dasar itu. Rumus tiap kartu
sama dengan periode tetapnya, hanya sesinya diganti rentang itu:
- **Relative return:** return indeks sektor selama rentang − return IHSG selama rentang (atau return sektor saja pada
  "Absolute"); jendelanya menambah kolom Custom dan Rank-nya mengurutkan kolom itu. Rank change tetap memakai jendela
  3D/5D/10D (peringkat satu rentang tetap tidak punya riwayat).
- **Stretched pairs:** spread pasangan = (return sektor A − return IHSG) − (return sektor B − return IHSG) selama rentang;
  pasangan tetap dibaca dengan pemimpin 1M di depan, diurutkan menurut |spread| rentang. Filter "Leader still ahead" /
  "Leader behind" menyaring spread rentang > 0 / < 0, dan mati hanya bila rentangnya persis 1M terakhir (sama seperti Rank
  by 1M). Kolom tetap jendela (1D-3M) tidak berubah; kolom Custom ditambahkan di sampingnya.
- **Advancers and decliners** dan **kolom "Up <rentang>"** (setelah Up 1M): return setiap saham selama rentang dihitung
  dari file `sector-stocks-<indeks>` (penutupan akhir ÷ penutupan dasar − 1), bukan dari file harian. Halaman memuat
  kesebelas file (sekitar 1 MB) dan kartu menunggu dengan tanda "Loading…" sampai semuanya masuk: tidak pernah menghitung
  sebagian pasar. Saham tanpa kedua penutupan tidak dihitung dan penyebutnya disebut, seperti 1W dan 1M. Baris "IHSG
  (all)" tidak bisa menghitung saham tanpa sektor IDX-IC ("Other") karena mereka tidak punya file saham; kartu
  menyebutnya.
- Contoh file 26 Nov 2026, rentang From 1 Okt sampai 26 Nov 2026 (dasar 30 Sep, 41 sesi): IHSG 6.071,14 → 5.242,17 =
  −13,65%; Financials 1.308,24 → 1.258,59 = −3,80%, jadi Relative return **+9,86 pp** (tertinggi). Stretched pairs teratas
  Financials / Basic Materials **+26,1 pp** (−3,80 − (−29,91)). Advancers: IHSG (all) **102 naik, 13 tetap, 704 turun**
  dari 819 saham yang punya kedua penutupan (838 saham hari itu; 8 "Other" tanpa file), Financials 12 / 2 / 81 dari 95;
  kolom "Up 30 Sep – 26 Nov" IHSG 102 / 819 = 12%, Financials 12 / 95 = 13%. Pemeriksaan silang: rentang 5 sesi
  terakhir dari file saham memberi hitungan 1W yang persis sama dengan `r5d` file harian di kesebelas sektor; IHSG (all)
  kurang 7 saham, yaitu saham "Other" yang punya `r5d`.

### 8.8 Jendela expand (EXEC-SECTOR-WINDOWS, go user 2026-12-13)

Tombol expand di setiap kartu membuka jendela dari mockup final (`verification/sector/mockups/`). Jendela menghitung dari file
yang sama dengan kartunya (seri, file harian, file saham per sektor); yang baru:

- **Bobot dan kontribusi saham** (Cumulative return, Relative return, Market map, Sector · stocks, jendela pasangan): keranjang
  bagian 3. Bobot awal sᵢ = bobot saham pada sesi awal tampilan (`weight` di file saham, riwayat per tanggal) dibagi jumlah
  bobot anggota yang punya harga di awal dan akhir tampilan. Return keranjang = Σ sᵢ × rᵢ; kontribusi saham = sᵢ × rᵢ (pp).
  Jumlah kontribusi = return keranjang, yang bisa berbeda dari indeks resmi IDX; jendela menulis keduanya berdampingan
  ("Basket weighted by …: x · official index y"). File lama tanpa riwayat bobot memakai bobot tanggal halaman dan berkata begitu.
  *Contoh ilustrasi (bukan data):* tiga saham berbobot 50/30/20 % dengan return +4 %, −2 %, +1 % → kontribusi +2,00 pp,
  −0,60 pp, +0,20 pp; keranjang +1,60 %.
  *Contoh nyata* (dev, bobot market cap; Financials 1M = 16 Nov → 14 Des 2026, 94 saham dengan harga di kedua ujung):
  BBRI bobot awal 18,51 % × return −6,77 % = **−1,254 pp**; BBCA 27,40 % × +3,57 % = **+0,979 pp**; BMRI 14,42 % ×
  −2,82 % = −0,407 pp; BBNI 5,34 % × −6,11 % = −0,327 pp; BSWD 0,75 % × −34,83 % = −0,262 pp; LIFE 0,84 % × −27,72 % =
  −0,234 pp. Jumlah semua kontribusi = keranjang **−1,448 %**, sedangkan indeks resmi IDXFINANCE −1,91 % (free float)
  (`verification/mcap/m54_contrib.log`).
- **Rentang Custom kartu** (keputusan SW7 A, 2026-12-13): kartu yang sedang memakai rentang Custom membuka jendelanya pada
  rentang itu (pilihan "Custom" terpilih di rail; Rank change: tanggal pembanding; Breadth heatmap table: kolom "Up <rentang>"),
  dihitung dengan fungsi kartu yang sama (`relSpan`, `compare`, `weeks`, `rankBy`, `adPeriod`, `rangeOn`, `customSpan`), jadi
  angkanya sama dengan kartu.
- **Tabel mengikuti zoom:** zoom grafik tanggal → semua angka "in view" dihitung ulang untuk sesi yang terlihat (return,
  kontribusi, statistik periode); zoom scatter → tabel hanya memuat titik yang terlihat ("x of y in the chart's view").
- **Stocks up** (Relative return): jumlah saham sektor yang penutupan akhirnya di atas penutupan awal tampilan (file saham
  semua sektor; selama belum lengkap tampil "…").
- **Peringkat dalam sektor** (Rank change): urutan return n hari setiap saham di antara saham sektornya, pada tanggal pembanding
  dan tanggal halaman; "Change" = peringkat lalu − peringkat kini.
- **RS rating** (Sector drill-down): 1–99 = round(1 + 98 × (N−1−k) / (N−1)) atas return periode − IHSG, k = urutan dari terbesar
  (`M.rate`, sama dengan kartu); sektor dibanding sektor, industri dibanding industri (indeks industri bagian 6), saham
  dibanding semua saham hari itu. Return saham 1W/1M/3M dari file harian (5/20/60 sesi, sama dengan kartu); YTD dari file saham
  semua sektor.
- **Rotasi saham** (Rotation map, Direction and speed, Rotation detail): rumus relative strength dan momentum bagian 8.3
  diterapkan pada penutupan saham terhadap IHSG; arah, kecepatan, kuadran lalu dan "Last change" sama seperti untuk sektor.
- **Kuadran momentum saham:** x = return 1M saham − acuan, y = return 5D saham − acuan (acuan IHSG atau indeks sektornya sendiri),
  dari file harian; ukuran titik = bobot saham di sektornya.
- **Share of the spread / gap** (jendela pasangan): kontribusi keranjang sisi A dihitung positif, sisi B negatif; jumlahnya =
  selisih return kedua keranjang. "Pasangan otomatis" = pasangan yang rasionya paling jauh dari rata-rata 60 sesinya (sama
  dengan kartu); klik kedua pada pasangan terpilih kembali ke pasangan otomatis (UD79 1A).
- **Beta dan korelasi** (jendela Beta): beta dan korelasi return harian n sesi terhadap acuan (sama dengan kartu); Δ beta = beta
  kini − beta n sesi sebelumnya; alpha = return − beta × return acuan.
- **Breadth vs price:** garis = % saham di atas EMA (bagian 4); status EMA, jarak, "Since" dan "Days" setiap saham dari file
  harian pada tanggal halaman (keputusan SW3 1); return saham mengikuti tampilan. Hanya EMA50 dan EMA200 (SW2 1, kontrak C1).

## 9. Kapan file diperbarui

- `feature-04-worker` menyelesaikan run Feature 04 harian (sekitar 17:05 WIB), lalu menghitung ulang Feature 08 untuk 5
  sesi terakhir (jendela koreksi Feature 04) sampai tanggal terbaru, satu tanggal per perintah, berurutan.
- Publisher berjalan dengan pemicu yang sama dengan Overview (sinyal loader dan lari pengaman 07:30 WIB). File harian
  dibangun ulang hanya bila inputnya berubah: tanggal baru, baris harga (termasuk market cap) atau Feature 04 di 3
  tanggal terbaru berubah, atau fungsi bobot, fungsi nilai transaksi atau fungsi yang dipanggil keduanya berubah.
  Seri dan file per sektor ditulis ulang bila isinya berubah.
- Mode manual `sector` (Run Now dengan `TERMINAL_PUBLISH_MODE=sector`) membangun semua dari database lagi: bacaan besar,
  jadi Postgres di-restart sesudahnya (AGENTS.md).

## Angka yang berlaku

<!-- sector-live:start -->

Ditulis oleh `scripts/sector_formulas_doc.py --write` dari kode di repo; jangan diedit dengan tangan.

| Konstanta publisher (`sector.py`) | Nilai | Arti |
|---|---|---|
| `DAY_DATES` | 20 | tanggal yang bisa dipilih (file sector-day), sama dengan Overview |
| `SERIES_SESSIONS` | 300 | sesi pasar di sector-series dan sector-stocks, sama dengan Overview |
| `RECHECK_SESSIONS` | 3 | tanggal pasar terbaru yang isi inputnya dicek setiap lari |
| `STATUS_CAP` | 300 | batas hitungan lama status terhadap EMA (ditampilkan "300+") |
| `HISTORY_TICKERS` | 50 | saham per kueri hitung mundur Feature 04 |
| `READ_THREADS` | 4 | file publikasi sebelumnya yang dibaca bersamaan |
| `PERIODS` | 1D = 1, 3D = 3, 1W = 5, 2W = 10, 1M = 20, 3M = 60, 6M = 120, 1Y = 252 | sesi per periode (keputusan E, sama dengan Overview) |
| `RETURNS` | r1d = 1, r5d = 5, r1m = 20, r3m = 60 | return saham di file sector-day (nama, sesi pasar) |
| `BENCHMARK` | LQ45 | indeks pembanding kedua (Beta & Correlation) |
| `OTHER` | Other | nama sektor untuk "Undefined" |
| `BASIS_LABELS` | adv20_value = 20-day average traded value, market_cap = market cap | label basis bobot yang ditulis di sector-meta |
| `SHORT` | Basic Materials = Basic Mat., Consumer Cyclicals = Cons. Cyc, Consumer Non-Cyclicals = Non-Cyc, Infrastructures = Infra, Properties & Real Estate = Property, Transportation & Logistic = Transport, Healthcare = Health, Technology = Tech | nama pendek sektor (sama dengan halaman Overview) |
| `BACKFILL_LOCK` | feature_08_group_backfill | kunci advisory pengisian riwayat Feature 08 |

| Kode | Sumber | Sidik jari (md5) |
|---|---|---|
| `sector.py` | `apps/terminal-publisher/sector.py` (= `CODE` publisher) | `18b0584320a264bb324e6d197d244e7c` |
| `refresh_feature_08_day` | isi fungsi di `database/migrations/20261126_001_feature_08_group_daily.sql` | `04c532e911d08570d5a4e49a4ce26510` |
| `feature_08_weight` | isi fungsi di `database/migrations/20261214_005_sector_weight_market_cap.sql` | `d50d377f4793bc09e0715d8899709ebe` |

<!-- sector-live:end -->
