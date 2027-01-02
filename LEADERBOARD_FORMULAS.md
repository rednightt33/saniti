# Rumus halaman Leaderboard (Flow, Participants, Nego + Cash)

<!-- explained-for: leaderboard.py=110e5e2ce1e05b49bf53cfeff04a5d39, src/leaderboard.ts=f17b91fca29a995c4e9d0f8eea09aea7, page/model.ts=ae3c3fef4f75f87444be3ea937bd6152, page/ctx.ts=dd657984c15130cc487022556ef09c07, page/panels.ts=913d23b5683d645fb841ae9399e87f85, page/cards.ts=40a9880e2891ddaaa3fb1af63e66babc -->

Dokumen ini menjelaskan setiap angka halaman Leaderboard dalam bahasa sehari-hari, dengan contoh asli dari database dev
(data broker per 9 November 2026). Aturannya sama dengan dokumen rumus halaman lain (AGENTS.md, "Leaderboard formulas"):
setiap perubahan `apps/terminal-publisher/leaderboard.py`, `apps/broker-pnl-worker/src/leaderboard.ts` atau berkas halaman
yang menghitung angka (`apps/edge-bff/leaderboard/src/model.ts`, `ctx.ts`, `panels.ts`, `cards.ts`; bagian 5) memperbarui
dokumen ini di commit yang sama. Kontrak teknisnya: `verification/leaderboard/CONTRACT.md`. Keputusan user:
EXEC.md EXEC-LEADERBOARD (14 saran, 7 Desember 2026).

Singkatan: "M" = miliar rupiah. "Broker" = perusahaan sekuritas (kode dua huruf, misalnya AK, KZ). "Klien asing" dan
"klien domestik" = jenis investor pada setiap baris transaksi broker summary (bukan asal negara brokernya).

## 1. Dua tanggal: tanggal broker dan tanggal harga

- **Tanggal broker** (`broker_date`) = tanggal terakhir data broker summary (Feature 05). Di dev sekarang 9 Nov 2026.
- **Tanggal harga** (`price_date`) = tanggal harga penutupan terakhir IHSG. Di dev sekarang 4 Des 2026.
- Data broker tertinggal 19 sesi dari harga sampai ronde broker Stockbit berikutnya (keputusan 1: ronde dijalankan nanti).

Semua angka flow dihitung **per tanggal broker**, dan harga yang dipasangkan dengan flow juga diambil **pada tanggal
broker itu** (keputusan 2). Contoh: BBCA di Leaderboard menunjukkan close Rp 5.325 dan return 5 hari +6,93% per 9 Nov,
bukan close 4 Des. Tanggal harga hanya label di kepala halaman. Ini menutup cacat utama prototipe (AUDIT D-01): net asing
3-9 Nov dulu dipasangkan dengan return 10-17 Nov.

"Sesi" di semua jendela = tanggal broker (tanggal yang punya file broker harian), bukan sesi saham itu sendiri.
Jendela 1D = tanggal broker terakhir; 5D = 5 tanggal broker terakhir (3-9 Nov); 10D = 27 Okt-9 Nov; 1M = 20 tanggal
broker (13 Okt-9 Nov).

## 2. File `leaderboard-day`: angka setiap saham

Semua dari papan **Regular**. Saham = saham biasa (`Security Type` stock, sama dengan Market Overview; daftar lengkapnya
`universe`) yang punya angka di file keluarga ini: baris Regular di 20 tanggal broker terakhir, baris Feature 01 di
tanggal broker, **atau baris Nego/Tunai di 312 tanggal** `leaderboard-nonreg` (cek C1207-A04). Pada 9 Nov: 861 saham, yaitu
844 ditambah 17 saham yang belakangan hanya bertransaksi Nego/Tunai (ADHI, PPGL, PTPP, SUPR dan lainnya: tidak ada baris
Regular di 20 tanggal dan tidak ada baris Feature 01 di tanggal broker, jadi semua angka flow mereka kosong). Dengan begitu
setiap baris Nego/Tunai punya sahamnya di daftar ini dan panel per saham tab Nego + Cash menemukannya. Daftar indeks untuk
pemilih Universe hanya memuat anggota yang ada di daftar saham ini (cek C1207-A03: IPAC, anggota tanpa angka apa pun,
keluar dari daftarnya). Angka yang datanya tidak ada ditulis kosong (`null`), tidak pernah 0 dan tidak pernah dikarang.

### 2.1 Net asing dan nilai transaksi (f1, sp-net, sp-cons)

- **Net asing** = beli klien asing − jual klien asing, dijumlah di jendela. BBCA 1D: beli Rp 1.154,33 M − jual
  Rp 631,18 M = **+Rp 523,15 M** (sama persis dengan Feature 06 `foreign_net_1d`).
- **Net domestik** = − net asing (di papan Regular selalu berlawanan persis: 16.684 baris dicek, 0 beda).
- **Nilai transaksi** (`value_1d`, `value_5d`, `value_10d`, `value_1m`) = jumlah nilai beli semua broker di jendela.
  BBCA 5D: Rp 5.782,55 M; 10D (27 Okt-9 Nov): Rp 14.565,92 M. `value_10d` dipakai p5 pada jendela 10D (Net ÷ nilai 10
  sesi yang sama; dulu halaman memakai rata-rata 20 sesi × 10).
- **Industri** (`industry`) = kolom `Industry` tabel `IDX_Stock_Universe`, untuk grup Industry di pemilih Universe:
  58 industri, 8 saham tanpa industri (`Undefined` ditulis kosong). BBCA dan BMRI: Banks; TLKM: Telecommunication
  Services.
- **Net ÷ nilai** (`fnv_5d`, `fnv_1m`) = net ÷ nilai transaksi di **sesi yang sama** × 100 (keputusan 3/4). BBCA 5D:
  1.155,46 ÷ 5.782,55 × 100 = **+19,98%**. BBCA 1M: −3.284,22 ÷ 38.924,95 × 100 = −8,44%.
- "Net buy 20D" di tabel Most consistent buying = net 1M (20 sesi); "Net ÷ value 20D" = `fnv_1m`. Peringkat akumulasi
  (urutan "Most accumulation") dihitung halaman dari angka ini di dalam universe yang sedang tampil.

- **Return 5D dan 1M** di jendela peringkat dan sumbu tegak f4 = Feature 01: 5 dan 20 hari terakhir saham itu sendiri
  bertransaksi, bukan sesi bursa (dipertahankan user 2026-12-24, UD615 B); tooltip kolomnya menulis itu.
  **Saham yang kembali setelah suspensi panjang (user 2026-12-27, UD670; `apps/terminal-publisher/restart.py`):** setelah jeda
  lebih dari 60 hari bursa tanpa transaksi, Return 5D dan 1M kosong sampai saham itu punya cukup hari sejak kembali; 1D tetap
  ada, dibanding penutupan terakhir sebelum suspensi. Contoh 23 Des: WSKT (kembali setelah sekitar 3,5 tahun) 1D −6,93%, 5D dan 1M kosong.

### 2.2 Beli dan jual kotor asing dan domestik (f2)

- `fbuy`/`fsell` = beli/jual klien asing; `dbuy`/`dsell` = beli/jual klien domestik, 1D dan 5D, semuanya dari data
  (keputusan 9; prototipe dulu mengarang gross domestik, D-02).
- Contoh BBCA 1D: beli domestik = total beli Rp 1.491,96 M − beli asing Rp 1.154,33 M = **Rp 337,63 M**; jual domestik
  Rp 860,77 M.
- Rasio beli ÷ jual dihitung halaman (spesifikasi: hanya bila beli + jual ≥ Rp 1 M; 194 saham lolos pada 9 Nov).

### 2.3 Skor top-3 broker (f3, sama dengan Terminal FL24)

1. Untuk setiap broker: net = beli − jual di jendela, klien asing dan domestik dijumlah.
2. Tiga broker dengan net positif terbesar = pembeli top-3; tiga dengan net negatif terbesar = penjual top-3. Kalau net
   sama besar, kode broker yang lebih awal menurut abjad didahulukan.
3. Skor = (net pembeli top-3 + net penjual top-3) ÷ total beli jendela × 100.

Contoh BBCA 5D (3-9 Nov): pembeli KZ, ZP, AK memegang net +Rp 1.237,01 M; penjual BK, CC, XL −Rp 973,38 M; total beli
Rp 5.782,55 M. Skor = (1.237,01 − 973,38) ÷ 5.782,55 × 100 = **+4,56** (garis FL24: ≥ +6 Acc, ≥ +10 Big Acc). Daftar
broker kini disimpan per jendela (1D: KZ, TP, AK; 10D: ZP, YU, KZ), tidak lagi selalu daftar 5D (D-17).

### 2.4 Konsentrasi pembeli (f5)

- **k** = jumlah broker dengan net positif di jendela.
- **CR3** = net tiga pembeli terbesar ÷ net semua pembeli (0-1).
- BBCA 1D: 11 broker net beli, tiga terbesar memegang **97,66%** (sama dengan Feature 03). 5D: 21 broker, 69,24%.
  1M: 71 broker, 48,35%.
- Skor f5 (CR3 − 3/k, diperingkat dalam 5 kelompok k) dihitung halaman dari dua angka ini.

### 2.5 Institusi vs ritel (f6, sama dengan Terminal FL34)

- Kelas broker dari `IDX_Broker_Profile`: Institutional-heavy (25 broker), Retail-heavy (19), Mixed (23), Niche (45)
  (keputusan 5: empat kelas). Kelas berlaku sama untuk semua tanggal (kondisi terkini).
- **Skor** = (net broker Institutional-heavy − net broker Retail-heavy) ÷ total beli × 100. Mixed dan Niche tidak masuk
  ke kedua kaki.
- Contoh rumus pada BBCA 1D (Feature 03): institusi +Rp 468,12 M, ritel −Rp 218,39 M, total beli Rp 1.491,96 M →
  (468,12 + 218,39) ÷ 1.491,96 × 100 = +46,01. Halaman memakai 5D (+3,95) dan 20D (−15,01).
- **Broker institusi teratas** = broker Institutional-heavy dengan net positif terbesar; **porsinya** = net-nya ÷ jumlah
  net positif semua broker Institutional-heavy × 100. BBCA 20D: **KZ, 69,45%**. Kosong bila tidak ada broker institusi
  yang net beli (239 saham di 5D pada 9 Nov).

### 2.6 Z-score dan persentil net asing 5 sesi (f4, Participants)

Aturan spesifikasi (keputusan 8), sama untuk semua panel dan semua grup:

1. Seri harian = net asing saham per tanggal broker (dari `overview-stocks`, kosong bila saham tidak ditransaksikan).
2. Jumlah 5 sesi dihitung untuk setiap tanggal; jumlah yang menyentuh hari kosong dilewati.
3. Pembanding = jumlah 5 sesi pada 252 tanggal sebelumnya yang tidak kosong. **Minimal 60**; kurang dari itu, z dan
   persentil kosong.
4. z = (sekarang − rata-rata pembanding) ÷ simpangan baku sampel. Persentil = porsi pembanding yang **lebih kecil**
   dari sekarang × 100.
5. Domestik: z dibalik tandanya; persentil domestik dihitung sendiri (tidak sama dengan 100 − p bila ada nilai yang
   sama persis, misalnya 52 saham dengan net 5 sesi tepat 0 pada 9 Nov, 47 di antaranya punya persentil).

Contoh BBCA 9 Nov dengan 252 pembanding: net 5 sesi Rp 1.155,46 M, **z = 1,10, persentil 94,84** (Feature 06 memberi z
yang sama 1,105; persentilnya midrank, sama pada BBCA). `z5_n` menuliskan banyak pembanding yang dipakai.

**Dipakai juga oleh Screener baru dan AI Screener** (UD943, user 27 Des 2026: "Barengin saja sama leaderboard sekalian."): tiga
indikator di `apps/screener-table/catalog.json` mengambil angka halaman ini dari file yang sama dengan fungsi `model.ts`: `lb_unusual`
(z-score dan persentil bagian ini, asing dan domestik), `nego_price` (premi tertimbang dan harga rata-rata, bagian 3 dan 5.6) dan
`nego_value` (nilai, × rata-rata setahunnya, net asing di luar pasar reguler). Saham tanpa transaksi Nego di jendela itu bernilai 0,
dan preminya kosong. `apps/screener-table/tests/pages.test.ts` membandingkan keduanya. Angka lain halaman ini sudah ada di Screener
dengan rumus Terminal (FL24, FL34, FL16, FL38, FL26, FL30) dan tidak diambil dua kali.

### 2.7 Follow toolbar: f3, f5 dan f6 untuk investor atau broker tertentu

Keputusan user 26 Desember 2026 ("B, bangun keduanya"; f5 sejak 27 Desember, UD950). Panel f3 (Top 3 buyers vs top 3
sellers), f5 (Concentrated net buying) dan f6 (Institution vs retail) punya tombol **All investors | Follow toolbar**:

- **All investors** (posisi awal): rumus 2.3, 2.4 dan 2.5, klien asing dan domestik lewat semua broker, apa pun isi toolbar.
- **Follow toolbar**: rumusnya sama, tetapi net setiap broker hanya menghitung transaksi yang dipilih di toolbar.
  **Pembaginya tetap total beli saham itu seluruhnya**, jadi skor selalu berarti "sekian persen dari perdagangan saham itu".
- Contoh BBCA 5D (17-23 Des 2026):

  | Yang dihitung | Skor | Pembeli top-3 | Penjual top-3 |
  |---|---|---|---|
  | All investors | +21,62 | ZP, YU, SH | SQ, XL, RX |
  | Foreign | +22,97 | YU, ZP, CC | RX, BK, KZ |
  | Domestic | −6,03 | ZP, AK, KZ | SQ, CC, XL |

  Skor Foreign + Domestic **tidak** sama dengan skor All, karena tiga broker teratasnya berbeda.
- **f6** hanya mengikuti Investor type. Skor Foreign + Domestic = skor All: BBCA 1M −1,02 + 5,88 = +4,86. Broker class tidak
  dipakai (satu sisi pembandingnya akan hilang; keterangan panel menulis "Broker class not used"), dan broker pilihan
  ditolak dengan alasannya, tidak pernah diganti angka semua investor.
- Dengan paling banyak tiga broker, skor f3 sama dengan net grup ÷ total beli.
- Tidak ada broker grup itu yang bertransaksi (net) di jendela: skornya **kosong**, bukan 0, dan sahamnya tidak ikut
  diperingkat.
- Label Big Acc/Acc/Dist (FL24) hanya untuk All investors, karena batasnya dibuat untuk semua investor.
- Sumber: Foreign/Domestic lewat semua broker dari file `leaderboard-investor` (dibaca hanya saat tombol dipakai, tanpa
  worker); kelas dan broker pilihan dari jawaban grup worker yang sama dengan f1, f2 dan f4 (bagian 4); Custom dari worker.
- **f5** memakai rumus 2.4 dan 5.5 pada net grup itu: k = broker grup yang net beli, CR3 = porsi tiga terbesar dari net beli
  grup. Syaratnya tetap minimal 10 pembeli bersih, jadi grup kecil menyisakan sedikit saham. Kurang dari 20 (isi kartu):
  panel menulis jumlahnya ("Only 1 of 376 stocks has 10 net buyers here"). Tidak ada: panel menulis alasannya dan jalan
  keluarnya. Broker pilihan kurang dari 10: ditolak dengan alasannya. Diukur di dev, 376 saham likuid, data 26 Nov-23 Des:
  saham dengan minimal 10 pembeli bersih, 1D / 5D / 1M:

  | Yang dihitung | 1D | 5D | 1M |
  |---|---|---|---|
  | All investors | 301 | 363 | 369 |
  | Domestic | 286 | 356 | 366 |
  | Foreign | 1 | 20 | 51 |
  | Retail-heavy (kedua investor) | 109 | 187 | 202 |
  | Mixed (kedua investor) | 14 | 66 | 124 |
  | Niche (kedua investor) | 4 | 22 | 72 |
  | Institutional-heavy (kedua investor) | 0 | 1 | 0 |

## 3. File `leaderboard-nonreg`: transaksi Nego dan Cash

Satu baris = **satu saham, satu hari, satu papan** (Nego atau Cash/Tunai), keputusan 3. EDGE tidak menyimpan crossing
satu per satu, jadi baris ini menuliskan semua broker pembeli dan penjual hari itu dengan nilainya. Riwayat: 312
tanggal broker (1 tahun + 60 sesi, keputusan 8).

Cara membacanya (opsi B, keputusan user 7 Des 2026): setiap kali data broker berubah, publisher membaca ulang **semua**
312 tanggal dari database, tidak menyimpan baris lama di filenya sendiri. Bacaan itu lewat indeks parsial
`Feature_05_Foreign_Domestic_Broker_Detail_nonregular_idx` (migrasi `20261207_001_feature_05_nonregular_index.sql`), yang
hanya memuat baris Nego dan Tunai Feature 05 (±1,8% baris tabel: 824.390 dari 46,4 juta menurut statistik tabel, 7 Des
2026): 95.925 baris saham di 312 tanggal sampai 9 Nov (102.460 baris semua kode di rentang itu) dalam satu perintah, bukan
sekitar 6,7 juta baris yang harus dilewati tanpa indeks itu. Bila indeks belum ada atau tidak valid, publisher tetap
membaca dengan cara lama (20 tanggal per perintah, lebih lambat, hasil sama) dan baris lognya menyebut indeks mana yang
dipakai. Bila hanya tanggal harga yang bergeser, file ini tidak ditulis ulang.

- **Nilai** = jumlah nilai beli semua baris papan itu (sama dengan jumlah nilai jual).
- **Harga rata-rata** = nilai ÷ (lot × 100 lembar), disamakan dengan basis harga terbit bila ada aksi korporasi
  sesudah hari itu (lot × faktor, seperti Broker P&L).
- **Premi** = (harga rata-rata ÷ close Regular **hari yang sama** − 1) × 100 (D-08: prototipe memakai close terakhir).
  Kosong bila tidak ada close hari itu, atau bila basis aksi korporasi sesudahnya masih pending. Harga dan close ditulis
  4 desimal dan premi dihitung dari keduanya yang sudah dibulatkan, jadi kedua kolom itu menghasilkan premi yang sama
  (cek C1207-B02: close BNBR yang disesuaikan rights issue, 34,8936, dulu ditulis 34,89 sementara premi memakai nilai
  penuhnya).
- **Titik ganti basis lot** (cek C1207, temuan B01): bila lot broker sebuah split berganti basis bukan di tanggal ex
  (rentang broker diunduh ulang sesudah aksi), publisher menemukan sesi gantinya dari data (VWAP Regular ÷ close melompat
  sebesar faktor) dan memakai faktor itu untuk hari-hari sebelum sesi tersebut saja. PBSA (split 1:2, ex 14 Okt 2026, lot
  baru disesuaikan mulai 1 Sep 2026): 40 baris Nego sebelum 1 Sep (Rp 255,4 miliar) dulu berharga 2× close dengan premi
  +34,8 % sampai +210,8 % (median +107,5 %); sekarang harga ÷ 2, lot × 2, premi −32,6 % sampai +55,4 % (median +3,75 %).
  Contoh 22 Jul 2026: harga 695 → 347,5, close 402,5, premi +72,67 % → −13,66 %.
- **single** = tepat 1 transaksi beli dan 1 jual: baris itu memang satu crossing, harganya harga crossing itu. Pada 60
  tanggal terakhir 3.517 dari 7.142 baris single.
- **Asing/domestik di sisi crossing** = jenis investor klien di baris itu (keputusan 11), bukan asal broker.
- **Net asing non-regular** (b6) = beli klien asing − jual klien asing dari baris ini.

Contoh 9 Nov:
- SMMA Nego Rp 71,19 M, broker DH beli dan jual (crossing sendiri), harga rata-rata Rp 11.547,72 vs close Rp 21.400 →
  premi **−46,04%**.
- MPRO Nego Rp 400,00 M, II beli, ID jual, satu crossing, harga Rp 11.800; tidak ada close Regular hari itu → premi kosong.
- BMRI Nego Rp 78,40 M dalam 429 transaksi: pembeli AK klien asing Rp 63,36 M, AK klien domestik Rp 9,64 M, CC Rp 4,52 M,
  CP, CD, ZP; penjual AK klien asing Rp 73,00 M, CC, CP, CD, ZP. Harga rata-rata Rp 3.718,26 vs close Rp 3.710 → premi
  +0,22%. Net asing non-regular = 63,36 − 73,00 = −Rp 9,64 M.

**Dua file** (opsi B ukuran file browser, keputusan user 7 Des 2026): saat tab Nego + Cash dibuka, halaman hanya membaca
`leaderboard-nonreg-recent`: baris 60 tanggal broker terbaru, ditambah total nilai pasar per papan per sesi dan total
nilai setiap saham per papan per sesi untuk ke-312 tanggal. Total per saham (b3) dari baris yang sama, dalam run yang sama:
hasilnya sama persis dengan menjumlah baris setahun. Total pasar (b1) diambil dari entitas pasar IHSG di Feature 06 _INDEX
(cek C1207-B04), yaitu efek yang sama dengan penyebut b1 (nilai Regular pasar di `overview-series`): semua efek di broker
summary, termasuk waran, right, reksa dana dan saham yang sudah delisting. Karena itu total pasar sedikit lebih besar dari
jumlah baris saham: di 312 tanggal, Nego Rp 945.555,8 M lawan Rp 942.028,0 M baris saham; Cash Rp 1.770,5 M lawan Rp 82,9 M
(Cash kebanyakan efek selain saham). File setahun
`leaderboard-nonreg` baru diunduh bila rentang Custom mulai sebelum 60 tanggal itu, atau bila filter broker (Chosen atau
kelas) dipakai di tab itu; selama diunduh, panel yang membutuhkannya menulis "Loading the year of non-regular rows…".
Ukuran 9 Nov: 0,53 MB gzip untuk file pembuka, 1,66 MB untuk file setahun (39.042 baris).

Premi tertimbang satu saham di satu jendela (b5) = Σ(premi × nilai) ÷ Σ nilai dari barisnya, masing-masing terhadap
close harinya sendiri, dan kosong bila satu baris tanpa premi (dihitung halaman, bagian 5.6; kontrak teknisnya kini
menulis aturan yang sama, cek C1207-F08).

## 4. Grup broker dan jendela Custom (broker-pnl-worker)

Grup selain "asing atau domestik, semua broker, semua kelas" (pilihan Chosen dan kelas broker) dihitung oleh modul
Leaderboard di broker-pnl-worker dari file broker harian yang sudah terbit, tanpa PostgreSQL (keputusan 6).

Sejak UD203 (user 2026-12-11; ERRORS M656) worker memuat data ini hanya saat halaman Leaderboard dipakai, dan menyimpan
nilai beli dan jual satu hari sebagai bilangan bulat rupiah (48 bit) bila semua nilai hari itu bulat dan di bawah 2^48;
hari dengan satu nilai pecahan disimpan seperti sebelumnya (desimal 64 bit). Rumus dan angka jawabannya tidak berubah:
nilai dibaca kembali persis sama. Contoh: nilai beli Rp 12.345.678.900 disimpan sebagai 2 × 4.294.967.296 + 3.755.744.308
dan dibaca lagi Rp 12.345.678.900. Selama data dimuat, halaman menampilkan grup atau rentang itu sebagai "sedang
disiapkan" dan bertanya lagi sendiri, sampai 2 menit lamanya (UD207, dihitung dalam waktu; sebelumnya 8 kali, sekitar
40 detik).

Sejak UD207 (user 2026-12-13, EXEC-WAKE-FIXES) file broker harian yang sudah pernah diunduh disimpan di disk worker
(volume kecil, `BROKER_PNL_CACHE_DIR`) menurut sidik isinya (sha256), dan saat worker bangun hari itu dibaca dari disk
tanpa meminta izin unduh lagi; isinya diperiksa ulang terhadap sidiknya, dan salinan yang rusak diunduh ulang. Rumus dan
angka jawabannya tidak berubah: byte yang dibaca sama dengan yang diterbitkan. Contoh: sesudah tidur, 60 hari jendela
Leaderboard yang sama dibaca dari disk (`days_from_disk` 60 di log `leaderboard_refresh`), hanya hari baru yang diunduh.

- **Kunci grup**: jenis investor (asing, domestik, semua) | semua broker atau pilihan | kode broker pilihan | kelas.
  "Semua investor lewat semua broker" ditolak karena net-nya nol di setiap saham.
- **Broker pilihan dengan jenis investor masing-masing (UD162, user 2026-12-08)**: di kotak Chosen setiap broker punya
  tombol Domestic dan Foreign sendiri, jadi satu grup bisa berisi "BK asing + DX domestik". Kuncinya `mix|sel||BKFDXD|all`:
  setiap kode broker diikuti D atau F. Net grup = jumlah (beli − jual) baris broker itu untuk jenis investor yang dipilihnya
  saja. Contoh: BK asing beli 10 M jual 4 M, DX domestik beli 3 M jual 5 M → net grup = (10 − 4) + (3 − 5) = 4 M. Bila
  semua broker pilihan memakai jenis investor yang sama, kuncinya kunci biasa (`mix|sel||AKFKZF|all` = `f|sel||AKKZ|all`),
  jadi satu grup selalu satu kunci dan satu jawaban di cache. Paling banyak 40 broker. Selama Broker = Chosen, tombol
  Investor type di toolbar abu-abu, karena jenis investornya diatur per broker; toolbar hanya menawarkan Foreign dan
  Domestic (tanpa All).
- **Satu kelas dari kotak Chosen (UD165 a, user 2026-12-08)**: kotak Chosen juga punya baris kelas (None dan 4 kelas)
  dengan tombol Domestic dan Foreign sendiri. Kelas dengan Domestic + Foreign = semua investor yang bertransaksi lewat broker
  kelas itu, kunci `all|all|||niche`; dengan satu tipe saja = kunci kelas biasa (`d|all|||inst`). Selama kelas dari kotak
  berlaku, Broker class di toolbar kembali ke All; memilih kelas di toolbar membatalkan kelas dari kotak.
- **Net grup per hari** = jumlah (beli − jual) baris broker dan jenis investor anggota grup. 0 bila grup tidak bertransaksi
  hari itu tetapi sahamnya ditransaksikan; kosong bila sahamnya tidak ditransaksikan sama sekali.
- **Skor top-3 (1D/5D/10D), k dan CR3 (1D/5D/1M) grup** (sejak Follow toolbar, bagian 2.7) ada di jawaban grup yang sama:
  f3 dan f5 tidak menambah permintaan ke worker. Seri harian per saham hanya ikut bila diminta (UD951: tab Participants,
  jendelanya, dan f1 Custom); angkanya sama, tab Flow menerima jawaban yang 10-15 kali lebih kecil. Hanya baris grup di 20
  tanggal terbaru yang dibaca untuk ini, sekali.
- Net 1D/5D/20D, beli/jual kotor 1D/5D (f2 grup), Net ÷ nilai 5D/20D, z-score dan persentil (aturan 2.6), dan seri
  harian per saham (untuk Buy days 5/20/60, streak, p2, p3, p5, p6). Worker memegang 312 tanggal broker terakhir, angka `history`
  dari file leaderboard-day (sama dengan riwayat Nego/Cash, UD153), jadi rentang Custom apa pun yang ditawarkan tab Nego +
  Cash dihitung utuh.
- **Pasar grup** (p1) = jumlah net, beli dan jual grup serta nilai transaksi di **semua saham biasa yang ada di file broker
  harian tanggal itu** (daftar `universe`), termasuk saham yang dulu bertransaksi tetapi tidak lagi ada di daftar saham
  terkini (cek C1207-C04: dulu hanya 844 saham terkini, jadi 13 Agu 2025 nilai transaksinya Rp 18.819,0 M, bukan Rp 18.884,6
  M). Pembilang dan penyebut share-nya memakai saham yang sama.
- **Share grup** (p1) = (beli grup + jual grup) ÷ (2 × nilai transaksi semua saham itu) × 100. Share asing/domestik p1
  membaca `series.flow` (IHSG, semua efek): pasarnya sedikit lebih luas (0,06% nilai transaksi pada 9 Nov).
- **Jendela Custom** (f2, f3, f5, f6; keputusan 7) dihitung **tepat** di rentang yang dipilih: net setiap broker
  dijumlah di seluruh rentang, lalu rumus 2.2-2.5 dipakai sekali; dengan grup, juga sekali lagi untuk transaksi grup itu
  saja (kolom `g...`, bagian 2.7). Bukan rata-rata skor harian (rata-rata skor top-3 harian
  memakai broker top-3 yang berbeda tiap hari, jadi tidak sebanding dengan 5D/10D).

## 5. Angka yang dihitung halaman

Halaman (`apps/edge-bff/leaderboard/src`) menghitung sendiri angka yang bergantung pada pilihan pengguna (grup broker,
jendela, universe, filter Nego). Contoh di bawah dihitung dengan kode halaman itu sendiri pada data dev 9 Nov 2026.

### 5.1 Hari beli, hari jual, streak (p5, p6, sp-net, sp-cons)

- Seri harian = net grup per tanggal broker (asing: `overview-stocks`; grup lain: worker). Hari tanpa transaksi saham itu
  kosong: bukan hari beli, bukan hari jual.
- **Hari beli N** = banyak sesi dari N terakhir dengan net > 0; **hari jual** = net < 0.
- **Streak** = sesi berturut-turut sampai tanggal broker dengan tanda yang sama (+ beli, − jual); 0 bila hari terakhir
  datar atau tanpa transaksi.
- BBCA (asing), net 8 sesi terakhir (M): −503,49, −5,95, −116,14, −23,85, +133,28, +303,89, +218,99, +523,15. Hari beli
  **4 dari 5**, 9 dari 20, 28 dari 60; hari jual 11 dari 20; streak **+4**.

### 5.2 Persentil jendela (p1, p3, p4, b1)

Aturan yang sama dengan 2.6 (keputusan 8), untuk jendela N sesi apa pun: jumlah N sesi sekarang dibanding jumlah N sesi
pada 252 tanggal sebelumnya; jendela yang menyentuh hari kosong dilewati; minimal 60 pembanding; persentil = porsi
pembanding yang lebih kecil × 100. Generator dokumen ini memeriksa bahwa minimal dan jumlah pembanding halaman sama dengan
publisher dan worker.

- BBCA net asing 5D Rp 1.155,46 M: persentil **94,84**, sama persis dengan `foreign_pctl5` publisher (2.6).
- BBCA 1M −Rp 3.284,22 M: persentil 43,65.
- Dipakai pada saham (p4 "Pctl vs own 252"), jumlah sektor (p3), jumlah pasar per sesi (ubin p1) dan total non-regular per
  sesi (ubin b1).
- Ubin 1D, 5D dan 1M p1 dan b1 (di kartu dan di jendelanya; EXEC-REFINE-17DEC RF15, user 2026-12-17, UD407 "A2 + B1")
  menulis persentil itu sebagai garis 0-100 dengan tanda di 10 dan 90 dan titik di persentilnya, dengan kalimat
  "Percentile 23 of the past year" di bawahnya (dulu "pctl 23"); angkanya tidak berubah. Persentil yang tidak bisa dihitung
  (kurang dari 60 pembanding) tertulis "Percentile — of the past year" tanpa titik. Kalimat itu satu baris seperti mockup:
  di ubin yang isinya lebih sempit dari 153 px, kata "of the past year" disembunyikan ("Percentile 23") dan kalimat utuhnya
  ada di tooltip ubin; angkanya tetap sama. Nama ubin: "1D last session", "5D last
  5 sessions", "1M last 20 sessions" (ubin yang lebih sempit dari 150 px, di kartu yang sempit, hanya "1D", "5D", "1M"); ubin b1 tetap menulis porsi nilainya ("25.7% of value") di baris bawah angka. Angka ubin tidak pernah terpotong:
  angka yang lebih lebar dari ubinnya (misalnya "−Rp 385.9B", 114 px, di ubin 106 px pada layar 1440 px) diperkecil hurufnya
  sampai muat utuh, paling kecil 12 px (ERRORS M924); nilainya tidak berubah.

### 5.3 Jumlah per sektor (p2, p3)

- **Net sektor** = jumlah net grup semua saham sektor itu yang lolos batas likuiditas (default: rata-rata nilai 20 sesi
  > Rp 500 juta). Rata-rata nilai 20 sesi dibaca dari fungsi database `stock_traded_value_20d` (sejak EXEC-MCAP M5-1,
  2026-12-14): ukuran likuiditas, bukan market cap. Ukuran kotak Market Overview memakai fungsi lain
  (`overview_stock_size`) yang pindah ke market cap, sehingga batas likuiditas Leaderboard tidak ikut berubah. Stempel
  publikasi memuat isi fungsi itu beserta setiap fungsi yang dipanggilnya (`fnstamp.py`, ERRORS M717), jadi perubahan
  fungsinya menulis ulang file Leaderboard. Net 5D asing 9 Nov: Industrials +Rp 441,52 M (29 saham), Financials +Rp 415,36 M (40 saham),
  Basic Materials −Rp 575,89 M (55 saham).
- **Net ÷ nilai sektor** = net sektor ÷ jumlah nilai transaksi saham-sahamnya di sesi yang sama × 100. Financials 5D:
  415,36 ÷ 13.854,83 × 100 = **3,00%**. Saham yang tidak bertransaksi di jendela itu menyumbang 0 dan tidak mengosongkan
  sektornya (ERRORS M1097: satu saham yang disuspensi membuat "Net ÷ nilai" seluruh sektor hilang); kosong hanya bila tidak
  satu pun saham sektor itu punya nilai.
- **Rotasi** (p2) = net sektor N sesi terakhir dibanding N sesi sebelumnya. Untuk rentang Custom, legenda "Previous"
  menulis tanggal jendela sebelumnya sendiri (contoh: rentang 1-5 Des memakai "Previous 24 Nov – 28 Nov", ERRORS M1097). **Persentil sektor** (p3) = 5.2 pada seri
  net harian sektor.
- Seri harian sektor pada sesi yang tidak satu pun sahamnya bertransaksi kosong (bukan 0), sama dengan aturan per saham.
- Jendela dicari pada tanggal seri itu sendiri (cek C1207-E01): seri grup dari worker memegang 312 tanggal broker, seri
  `overview-stocks` 281. Jendela 5D atau rentang Custom yang sama punya indeks lain di kedua daftar, jadi halaman tidak
  pernah memakai indeks satu daftar pada daftar lain. Rentang yang mulai sebelum seri tidak dihitung sebagian: panel
  menulis tanggal pertama seri.

### 5.4 Net ÷ nilai dan rasio beli ÷ jual di halaman (f1, f2, f4, p4, p5)

- Tag Net ÷ nilai = net ÷ nilai transaksi di **sesi yang sama** × 100, aturan yang sama dengan `fnv_*` (2.1): 5D dan 1M
  dari file, 1D (`value_1d`), 10D (`value_10d`) dan Custom (nilai dari worker) dihitung halaman. BBCA 1D: 523,15 ÷
  1.491,96 × 100 = 35,06%.
- **Net 10D dan Custom** dijumlah halaman dari seri harian grup, pada tanggal seri itu sendiri. Sesi tanpa transaksi
  dihitung 0, tetapi jendela yang tidak punya satu pun sesi bertransaksi **tidak punya angka** (kosong, bukan Rp 0), sama
  dengan `value_*` dan `fnet_*` publisher untuk 1D, 5D, 1M (cek C1207-A05). Contoh: saham yang tidak bertransaksi 10 sesi
  terakhir tidak masuk daftar 10D, bukan masuk dengan net 0.
- **Rasio f2** = beli ÷ jual grup, hanya bila beli + jual ≥ Rp 1 M. BBCA 1D asing: 1.154,33 ÷ 631,18 = **1,83×**. Rasio di
  atas 0 tetapi di bawah 0,001 ditulis "<0,001×" (bukan "0,000×", cek C1207-D10).
- **Level f3** (garis FL24): skor ≥ +10 Big Acc, ≥ +6 Acc, ≤ −6 Dist, ≤ −10 Big Dist, selebihnya Neutral.

### 5.5 Peringkat f5

1. Skor = CR3 − 3/k (seberapa jauh di atas pembagian rata tiga pembeli teratas), hanya saham dengan k ≥ 10.
2. Saham diurutkan menurut k dan dibagi lima kelompok sama besar; persentil = urutan skor di dalam kelompoknya (0-100). Kelompok
   berisi kurang dari 5 saham tidak diberi persentil (sejak 27 Des 2026, UD950): urutan di antara 1-4 saham tidak berarti.
- BBCA 1D: k 11, CR3 0,9766 → skor 0,9766 − 3/11 = **0,7038**. Di universe default 390 saham punya k ≥ 10; BBCA di
  kelompok pertama (78 saham, k 10-12) dengan persentil **94,8**. GOTO (k 29, skor 0,8246) persentil 100; TLKM (k 15,
  skor 0,4486) 11,7.

### 5.6 Nego + Cash per saham (b2, b3, b5, b6)

Untuk satu saham di satu jendela, dari baris `leaderboard-nonreg` yang lolos filter papan dan broker:
- **Nilai** = jumlah nilai baris. **Porsi nilai** (b2, b3) = nilai non-regular ÷ (nilai non-regular semua broker + nilai
  Regular di sesi yang sama) × 100.
- **Dengan filter broker (Chosen atau kelas), setiap angka hanya bagian broker itu sendiri** (ERRORS M1097): nilai satu
  baris = yang lebih besar antara jumlah yang dibeli dan jumlah yang dijual broker itu di baris itu (broker yang
  mempertemukan dua kliennya membeli dan menjual saham yang sama: dihitung sekali), net asingnya hanya klien asing broker itu,
  dan porsi nilainya terhadap seluruh nilai saham itu. Contoh: di satu baris Nego BBCA senilai Rp 78,7 M, broker BB hanya
  membeli Rp 294 ribu; dengan BB dipilih angkanya Rp 294 ribu (dulu Rp 78,7 M, nilai seluruh baris).
- **Premi tertimbang** (b5) = Σ(premi × nilai) ÷ Σ nilai, setiap baris terhadap close harinya sendiri; kosong bila satu
  baris tanpa premi. **Harga rata-rata** = Σ nilai ÷ Σ(nilai ÷ harga). **Nilai ÷ harian** = nilai ÷ rata-rata nilai 20
  sesi. Kolom close di sebelahnya adalah close **tanggal broker** (judulnya "Close 9 Nov"), jadi untuk jendela beberapa
  hari harga rata-rata ÷ close itu tidak sama dengan premi tertimbang (cek C1207-F07).
- **Net asing non-regular** (b6) = Σ beli klien asing − Σ jual klien asing. **Net asing Regular** di sebelahnya: 1D, 5D, 1M
  dari file; Custom dijumlah dari net asing harian `overview-stocks` pada rentang yang sama. Seri itu mulai lebih lambat
  dari sesi non-regular (di dev 12 Sep 2025 lawan 28 Jul 2025): rentang yang mulai lebih awal mengosongkan kolom Regular
  dan Arah, dan kartu menulis tanggal pertama yang bisa dibandingkan (cek C1207-F03). **Total** (EXEC-REFINE-23DEC D18) =
  net asing non-regular + net asing Regular, kosong bila yang Regular kosong; contoh +Rp 90,1 M di luar papan Regular dan
  −Rp 28,5 M di Regular → Total +Rp 61,6 M, arah **Opposite**. Tabelnya memuat semua saham, dimulai dari net non-regular
  terbesar (beli atau jual); tanpa batang sejak 2026-12-23. Klik pertama pada kolom Off-board mengurutkannya dari jual bersih
  terbesar (▲), klik berikutnya mengembalikan urutan awal. Angka di bawah Rp 1 juta di tabel ini ditulis dalam ribuan
  ("+Rp 691.3K", dulu "+Rp 691,325", kolom jadi tidak rata); di HP 390 px ke bawah "Rp"-nya tidak ditulis supaya semua
  kolom utuh. Nilainya tidak berubah.
- **Penjelasan istilah** (D16): tab Nego + Cash tidak lagi menulis paragraf rumus di bawah panel; setiap istilah punya satu
  kalimat di ikon ⓘ (judul kolom, atau di samping judul panel bila kolomnya tidak muat atau panelnya grafik). Rumus
  lengkapnya di dokumen ini. **Batang** daftar peringkat (D15) = nilai baris itu dibagi nilai terbesar di daftarnya
  sendiri; tooltip menyebut nilainya dalam satu kalimat. Panel yang satu urutannya dibagi dua kolom (b2: peringkat 1–10 dan
  11–20) memakai satu skala: batang peringkat 11 diukur terhadap peringkat 1 (dulu terhadap kolomnya sendiri). Batang
  "Net flow by sector" (p3) diukur terhadap net sektor terbesar di daftarnya, ke kanan beli, ke kiri jual.
- BMRI 5D, 5 baris Nego (3, 4, 5, 6 dan 9 Nov) dengan premi +4,51%, −0,35%, +1,03%, −1,14%, +0,22% →
  nilai Rp 330,62 M, premi tertimbang **−0,11%**, harga rata-rata Rp 3.644,17, net asing non-regular −Rp 48,58 M;
  porsi nilai 330,62 ÷ (330,62 + 2.674,88) = **11,00%**; nilai ÷ harian 330,62 ÷ 915,01 = 0,36×.
- **× rata-rata 1 tahun sendiri** (b3) = nilai jendela ÷ rata-rata nilai jendela sepanjang sama pada 252 tanggal
  sebelumnya; kosong bila riwayat kurang (D-20). BMRI 5D: **0,82×**; 1M: 0,55×.
- Syaratnya ada pada **awal jendela**: harus ada 252 sesi sebelum sesi pertama jendela. Dengan 312 sesi non-regular, awal
  paling cepat adalah sesi ke-253 (di dev 14 Agu 2026, tanggal pertama file recent). Rentang Custom yang mulai lebih awal
  tidak bisa dijawab: panel menulis "Not available" dengan tanggal awal paling cepat, tanpa mengunduh file setahun (cek
  C1207-F04; syarat lama membandingkan panjang file, bukan awal jendela, sehingga pesan itu tidak pernah muncul).

### 5.7 Porsi grup dan total per sesi (p1, b1)

- **Porsi asing** (p1) = (beli asing + jual asing) ÷ (2 × nilai transaksi pasar) × 100, dari `overview-series`
  `series.flow` (IHSG). 9 Nov: (3.258,2 + 3.141,6) ÷ (2 × 8.153,2) × 100 = **39,25%**. Domestik = (2 × nilai − beli − jual
  asing) ÷ (2 × nilai) × 100. Grup lain: `market.share` worker.
- **% nilai non-regular** (b1) = total Nego + Cash sesi ÷ (total itu + nilai Regular pasar) × 100, pembilang dan penyebut
  dari entitas pasar yang sama (IHSG di Feature 06 _INDEX, semua efek; cek C1207-B04). 9 Nov: Nego Rp 1.130,00 M + Cash
  Rp 0,01 M, Regular Rp 8.153,16 M → 1.130,01 ÷ 9.283,17 × 100 = **12,17%**.
- Dengan filter broker (Chosen atau kelas), pembilangnya nilai non-regular broker itu, dan penyebutnya tetap **seluruh
  pasar** (entitas IHSG yang sama): nilai Nego + Cash semua broker + nilai Regular pasar. Jadi angkanya porsi broker itu dari seluruh nilai pasar,
  selalu ≤ angka tanpa filter (cek C1207-A06; sebelumnya penyebutnya nilai broker itu sendiri + nilai Regular pasar,
  campuran dua populasi). Ubin 1D, 5D, 1M perlu nilai Regular setiap sesi jendelanya; tanpa itu kosong.

- **Urutan tabel saat diklik header** (UI_TABLES_LAYOUT.md T9, UD250, ERRORS M707; `model.ts` `multiSort`). Satu kolom:
  urut menurut kolom itu, baris tanpa angka di bawah ke dua arah. Dua kolom atau lebih: setiap baris diberi peringkat di
  tiap kolom menurut arah kolom itu (angka sama = peringkat sama, tanpa angka = peringkat terakhir), peringkatnya
  dijumlah, lalu urut dari jumlah terkecil; jumlah sama diurut menurut kolom pertama. Contoh: Net 5D ↓ lalu Ticker ↑,
  saham A peringkat 1 dan 40 (jumlah 41), saham B peringkat 5 dan 3 (jumlah 8): B di atas A. Catatan di bawah judul:
  "Ranked by Net 5D ↓ + Ticker ↑". Angka tabel tidak berubah, hanya urutannya.
- **Urutan awal tabel** (sebelum header diklik) memakai kuncinya satu per satu, bukan jumlah peringkat (ERRORS M1097):
  kunci pertama menentukan, kunci kedua hanya memisahkan angka yang sama. Contoh Buy days: 5 dari 5 hari selalu di atas 4
  dari 5, dan sesama 5 dari 5 diurut menurut net terbesar.
- **Nama kolom angka yang diperingkat** di jendela besar mengikuti ukurannya (Net, Buy ÷ sell, Score, CR3 − 3/k, Value);
  dulu semuanya "Value" (ERRORS M1097).

## 6. Ukuran file (dev, data 9 Nov 2026)

| File | Mentah | gzip | Dasar |
|---|---|---|---|
| `leaderboard-day` | 0,42 MB | 0,15 MB | diukur (844 saham, dengan `industry` dan `value_10d`) |
| `leaderboard-nonreg-recent` (dibaca saat tab dibuka) | 1,73 MB | 0,53 MB | diukur (7.142 baris dari 60 tanggal, ditambah total per sesi 312 tanggal) |
| `leaderboard-nonreg`, 312 tanggal (dibaca bila perlu) | 6,37 MB | 1,66 MB | diukur (39.042 baris, 28 Jul 2025 - 9 Nov 2026) |
| jawaban grup worker (dengan seri harian) | 0,6-2,6 MB | 0,7 MB untuk 3 broker | diukur di beta 7 Des 2026 (log worker); worker mengompresnya sekali (gzip tingkat 4) dan edge-bff meneruskan bytenya apa adanya |
| jawaban Custom worker | 0,13-0,14 MB | | diukur di beta 7 Des 2026 (1 sampai 20 tanggal) |

**Tidak login dan Free (EXEC-VISITOR-LIVE, 2027-01-02):** semua angka di halaman ini dihitung dengan cara yang sama. Bedanya hanya penanda: di panel yang nama sahamnya tertutup, titik saham yang dipilih tidak ditandai (`page/cards.ts` menanyakannya ke `shared/visitor.ts`).

## 7. Yang tidak ada di data EDGE

- Crossing satu per satu (pembeli dan penjual tiap transaksi): hanya per saham-hari-papan (bagian 3).
- Riwayat kelas broker: kelas terkini dipakai untuk semua tanggal.
- Riwayat anggota indeks: anggota per 9 Nov 2026 (riwayat dicatat sejak tanggal itu).
- "Acc. days 20D": dihapus (keputusan 4).

<!-- leaderboard-live:start -->

Ditulis oleh `scripts/leaderboard_formulas_doc.py --write` dari kode di repo; jangan diedit dengan tangan.

| Konstanta (`apps/terminal-publisher/leaderboard.py`) | Nilai | Arti |
|---|---|---|
| `SCHEMA` | 1 | versi format file |
| `DAY_SESSIONS` | 20 | tanggal broker terbaru yang dijumlah leaderboard-day (jendela terpanjangnya) |
| `WINDOWS` | 1, 5, 10, 20 | jendela agregat 20 tanggal (tanggal broker) |
| `TOP3_WINDOWS` | 1, 5, 10 | jendela skor top-3 (f3) |
| `CONC_WINDOWS` | 1, 5, 20 | jendela k dan CR3 (f5) |
| `IR_WINDOWS` | 5, 20 | jendela institusi vs ritel (f6) |
| `TOP_N` | 3 | broker teratas di skor top-3 dan CR3 |
| `NONREG_SESSIONS` | 312 | tanggal broker di leaderboard-nonreg (1 tahun + 60 sesi) |
| `NONREG_CHUNK` | 312 | tanggal per perintah baca non-regular lewat indeks parsial (satu perintah setahun) |
| `NONREG_CHUNK_SLOW` | 20 | tanggal per perintah bila indeks parsial tidak ada (lebih lambat, hasil sama) |
| `NONREG_INDEX` | Feature_05_Foreign_Domestic_Broker_Detail_nonregular_idx | indeks parsial baris non-regular Feature 05 (migrasi 20261207_001) |
| `Z_WINDOW` | 5 | sesi yang dijumlah z-score |
| `Z_BASE` | 252 | pembanding z-score: jumlah 5 sesi pada tanggal sebelumnya |
| `Z_MIN` | 60 | pembanding minimal; kurang dari ini z dan persentil kosong |
| `PRICE_DIGITS` | 4 | desimal harga dan close leaderboard-nonreg; premi dihitung dari keduanya yang sudah dibulatkan |

| Konstanta (`apps/broker-pnl-worker/src/leaderboard.ts`) | Nilai | Arti |
|---|---|---|
| `WINDOW` | 312 | tanggal broker yang dipegang worker bila leaderboard-day tidak membawa `history` (file sejak UD153 membawa NONREG_SESSIONS: seri harian grup dan rentang Custom) |
| `HISTORY_MAX` | 600 | batas atas `history` yang diterima worker (penjaga memori, sekitar 0,45 MB per tanggal); batas bawahnya Z_BASE + Z_WINDOW |
| `Z_WINDOW` | 5 | sesi yang dijumlah z-score |
| `Z_BASE` | 252 | pembanding z-score |
| `Z_MIN` | 60 | pembanding minimal |
| `TOP_N` | 3 | broker teratas |
| `MAX_CODES` | 40 | broker pilihan per grup |
| `LB_CACHE` | 32 | jawaban yang disimpan (gzip) |
| `LB_GZIP_LEVEL` | 4 | tingkat gzip jawaban, sekali per jawaban |

| Konstanta halaman (`apps/edge-bff/leaderboard/src`) | Berkas | Nilai | Arti |
|---|---|---|---|
| `PCTL_MIN` | `model.ts` | 60 | pembanding minimal persentil jendela (p1, p3, p4, b1) |
| `PCTL_BASE` | `model.ts` | 252 | tanggal sebelumnya yang dibandingkan persentil jendela |
| `B3_BASE` | `panels.ts` | 252 | jendela sebelumnya untuk "x rata-rata 1 tahun" (b3) |
| `F5_K_MIN` | `model.ts` | 10 | pembeli minimal (k) untuk skor f5 |
| `F5_GROUPS` | `model.ts` | 5 | kelompok k untuk persentil f5 |
| `F5_PCTL_MIN` | `model.ts` | 5 | saham minimal dalam satu kelompok k untuk menulis persentil f5 |
| `FL24_BIG` | `model.ts` | 10 | skor top-3 untuk Big Acc / Big Dist (FL24) |
| `FL24_ACC` | `model.ts` | 6 | skor top-3 untuk Acc / Dist (FL24) |
| `F2_FLOOR` | `panels.ts` | 1e9 | beli + jual minimal (Rp) untuk rasio f2 |

| File | Kolom |
|---|---|
| `leaderboard-day` `stocks` | `t`, `industry`, `close`, `r1d`, `r5d`, `r1m`, `size`, `value_1d`, `value_5d`, `value_10d`, `value_1m`, `fnet_1d`, `fnet_5d`, `fnet_1m`, `fnv_5d`, `fnv_1m`, `fbuy_1d`, `fsell_1d`, `fbuy_5d`, `fsell_5d`, `dbuy_1d`, `dsell_1d`, `dbuy_5d`, `dsell_5d`, `top3_score_1d`, `top3_score_5d`, `top3_score_10d`, `top3_buyers_1d`, `top3_buyers_5d`, `top3_buyers_10d`, `top3_sellers_1d`, `top3_sellers_5d`, `top3_sellers_10d`, `foreign_z5`, `foreign_pctl5`, `domestic_pctl5`, `z5_n`, `buyers_1d`, `cr3_1d`, `inst_retail_5d`, `inst_retail_20d`, `inst_top_broker_5d`, `inst_top_broker_20d`, `inst_top_share_5d`, `inst_top_share_20d` |
| `leaderboard-investor` `F`, `D` | `top3_score_1d`, `top3_score_5d`, `top3_score_10d`, `top3_buyers_1d`, `top3_buyers_5d`, `top3_buyers_10d`, `top3_sellers_1d`, `top3_sellers_5d`, `top3_sellers_10d`, `k_1d`, `k_5d`, `k_1m`, `cr3_1d`, `cr3_5d`, `cr3_1m`, `inst_retail_5d`, `inst_retail_20d`, `inst_top_broker_5d`, `inst_top_broker_20d`, `inst_top_share_5d`, `inst_top_share_20d` |
| `leaderboard-nonreg` `rows` | `d`, `t`, `board`, `value`, `lots`, `price`, `close`, `prem_pct`, `fbuy`, `fsell`, `tx_buy`, `tx_sell`, `single`, `buyers`, `sellers` |
| worker Custom `rows` | `t`, `value`, `fbuy`, `fsell`, `dbuy`, `dsell`, `fnet`, `top3_score`, `top3_buyers`, `top3_sellers`, `k`, `cr3`, `inst_retail`, `inst_top_broker`, `inst_top_share` (+ `gbuy`, `gsell`, `gnet`, `gtop3_score`, `gtop3_buyers`, `gtop3_sellers`, `gk`, `gcr3`, `ginst_retail`, `ginst_top_broker`, `ginst_top_share` dengan grup) |

| Kode | Sidik jari (md5) |
|---|---|
| `leaderboard.py` | `110e5e2ce1e05b49bf53cfeff04a5d39` |
| `src/leaderboard.ts` | `f17b91fca29a995c4e9d0f8eea09aea7` |
| `page/model.ts` | `ae3c3fef4f75f87444be3ea937bd6152` |
| `page/ctx.ts` | `dd657984c15130cc487022556ef09c07` |
| `page/panels.ts` | `913d23b5683d645fb841ae9399e87f85` |
| `page/cards.ts` | `40a9880e2891ddaaa3fb1af63e66babc` |

<!-- leaderboard-live:end -->
