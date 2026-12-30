# Onboarding harga aset: dari sumber luar sampai tampil dan bergerak di Terminal

Panduan memasukkan harga aset baru (emas, komoditas, FX, indeks, saham luar negeri, koin lain) ke EDGE. Isinya jalan yang ditempuh crypto
(486 koin, 24-25 Desember 2026), urutannya, dan kesalahan yang terjadi di jalan itu supaya tidak terulang.

Permintaan user 2026-12-25: "saya minta tolong untuk dibuatkan dokumen yang mana adalah kayak semacam onboarding asset price. Dari mulai mengambil data
lewat external source, writing ke table, Redis, data live, sampai koneksi ke terminal. Ini gambaran prosedurnya saja, serta loophole ataupun
jebakan-jebakan ataupun kesalahan-kesalahan yang sudah kamu buat tadi ... agar ketika let's say kita onboard harga komoditas atau harga apapun itu,
loophole tersebut tidak perlu terjadi."

**Cara memakai.** Agent membaca seluruh dokumen ini sebelum menarik satu candle pun, menjawab bagian 2 dan 3 bersama user, lalu mengerjakan bagian 4 berurutan.
Bagian 5 wajib untuk aset yang pasarnya tidak buka 24 jam: kodenya belum mendukung. Bagian 6 dibaca lagi di awal setiap langkah. Kata `M1038` dan sejenisnya
adalah nomor kejadian di `ERRORS_AND_SOLUTIONS.md`.

## 1. Gambaran besar

```
 Sumber luar (TradingView; arsip bursa)
      |                                        |
      | sekali: riwayat lama                   | terus-menerus: harga berjalan
      | tiap pagi: candle yang sudah tutup     |
      v                                        v
 asset-price-loader / asset-price-cron    asset-redis-worker
      |                                        |
      v                                        v
 Postgres-Assets  (sumber kebenaran)      Redis-Assets  (hari ini + 2 hari ke belakang)
      |                                        |
      v                                        |
 asset-publisher -> file di bucket             |
      |             (assets/v1/)               |
      v                                        |
 terminal-api                                  |
      |                                        |
      +---------------> edge-bff <-------------+
                           |
                           v
                  Terminal: riwayat dari file, candle terakhir dari Redis
```

Empat aturan yang menopang gambar itu:
- **Yang tersimpan menang.** Halaman memakai harga dari database (lewat file). Redis hanya menyambung candle sesudahnya, dan hanya bila sambungannya terbukti
  tidak berlubang.
- **Satu penulis per tempat.** Database ditulis pemuat dan cron saja; Redis oleh worker saja; file oleh publisher saja. Yang lain membaca dengan login baca saja.
- **Sifat pasar adalah data, bukan kode.** Nama kelas, jam, hari per tahun, mata uang, satuan volume dan pembanding dibaca halaman dari data. Tidak boleh ada
  "bila crypto" atau "bila emas" di kode halaman.
- **Terpisah dari saham IDX.** Database, Redis, worker dan folder file sendiri. Kerusakan di sini tidak boleh mengenai saham.

| Bagian | Layanan Railway | Kode | Penjelasan rinci |
|---|---|---|---|
| Riwayat dan cron harian | `asset-price-loader`, `asset-price-cron` | `apps/asset-price-loader` | `apps/asset-price-loader/README.md` |
| Tabel | `Postgres-Assets` | `database/asset_migrations` | `ASSET_DATABASE_SCHEMA.md` |
| Harga berjalan | `asset-redis-worker`, `Redis-Assets` | `apps/asset-redis-worker` | `apps/asset-redis-worker/README.md` |
| File tampilan | `asset-publisher` | `apps/asset-publisher` | `apps/asset-publisher/README.md` |
| Pengantar file | `terminal-api` | `apps/terminal-api` | `apps/terminal-api/README.md` |
| Halaman dan hak akses | `edge-bff` (beta) | `apps/edge-bff` | `PAGE_LOAD_ARCHITECTURE.md` |

## 2. Keputusan pertama: datanya masuk ke mana

| Data yang mau dimasukkan | Tempatnya | Contoh |
|---|---|---|
| Harga per candle (buka, tertinggi, terendah, tutup, volume) dari aset apa pun | **Tabel yang ada**: baris baru di `asset_catalog`, `asset_venue`, lalu `asset_price` di Postgres-Assets. Tidak ada tabel harga baru per kelas aset | emas, perak, minyak, EURUSD, indeks S&P 500, koin baru |
| Angka lain tentang aset yang sudah ada, dengan irama sendiri | **Tabel baru** di Postgres-Assets, memakai `asset_key` yang sama | funding rate, open interest, likuidasi, market cap harian |
| Harga atau transaksi efek IDX | **Postgres IDX** dan jalurnya sendiri; dokumen ini tidak berlaku. Ikuti `NEW_TABLE_ONBOARDING_PLAN.md` | saham, waran, obligasi IDX |
| Volume data yang bisa menjatuhkan database lain, atau kebutuhan akses yang berbeda | **Postgres baru**, hanya dengan persetujuan user (biaya memori tetap tiap bulan) | crypto dulu: 205,8 juta candle, 27,6 GB |

Menambah kelas aset ke tabel yang ada berarti berbagi satu database: jadwal, memori 2 GB dan volume 50 GB. Hitung dulu tambahan barisnya (bagian 9) dan
tanyakan bila melewati 40 GB.

Tabel baru untuk data bukan harga mengikuti langkah 0, 1, 2, 3 dan 4 di bagian 4; Redis, file dan halaman hanya bila memang akan ditampilkan.

## 3. Pertanyaan yang harus terjawab sebelum mulai

Yang bertanda (U) keputusan user; tanyakan dengan konteks dan angka, jangan ditebak.

1. (U) Aset mana saja? Daftar tetap, atau mengikuti peringkat yang berubah?
2. (U) Sumbernya, dan bolehkah diambil otomatis? Paket TradingView menulis: "Use only with provider authorization for automated access". Risiko ini sudah
   disampaikan dan diterima user untuk crypto; tanyakan lagi untuk sumber lain.
3. (U) Bila satu aset diperdagangkan di banyak tempat: urutan pilihannya, dan mata uang kutipan yang diterima.
4. Jam pasarnya: buka 24 jam, atau punya sesi, akhir pekan, hari libur, dan jam yang bergeser karena daylight saving? **Bila bukan 24 jam, baca bagian 5.**
5. Kapan satu hari dimulai menurut sumber? Lihat jam buka candle hariannya, jangan diasumsikan 00:00 UTC (M1039).
6. Apakah datanya tertunda? Berapa detik? (Crypto 0; saham IDX 600.)
7. Volume berarti apa di sumber itu: jumlah unit, nilai uang, atau jumlah perubahan harga (sering begitu di FX dan emas spot)? Bila bukan volume, simpan kosong.
8. Harga terkecil dan terbesarnya? Bisa nol atau negatif (minyak berjangka pernah negatif; tabel sekarang menolak harga 0 ke bawah)?
9. (U) Pembandingnya di Statistics (crypto: BTCUSDT; saham: IHSG), atau tidak ada.
10. Timeframe apa saja, dan sejauh mana sumber memberi riwayat untuk tiap timeframe?
11. (U) Siapa yang boleh melihat: mulai selalu dari beta, admin saja.

## 4. Prosedur

Tiap langkah punya syarat selesai. Jangan lanjut sebelum syaratnya terbukti dari data, bukan dari perkiraan. Tiap pemasangan (unggah layanan, migrasi,
variabel, push ke `main`) menunggu persetujuan user untuk pemasangan itu.

### Langkah 0. Ukur sumbernya (baca saja, tidak menulis apa pun)
- Ambil 10-30 aset yang mewakili: paling besar, paling kecil, paling sepi, paling muda, dan tiap tempat perdagangan.
- Catat: riwayat terjauh per timeframe, jam buka candle harian, jumlah candle per hari, keterlambatan, batas laju, arti volume, harga terkecil.
- Tanyakan hal yang sama ke sumber dua kali dan bandingkan jawabannya (M1044: 3 dari 1.100 candle bisa berbeda).
- **Selesai bila:** semua pertanyaan bagian 3 terjawab dengan angka, dan kebutuhan ruang (bagian 9) sudah dihitung.

### Langkah 1. Tetapkan identitas aset
- Kode aset `KELAS:KODE` (`METAL:XAU`), huruf besar dan angka saja, aturan `apps/edge-bff/catalog/instrument_codes.json`. Kode ini dipakai sama di database,
  Redis, nama file, alamat dan halaman.
- Identitas ditentukan oleh nomor unik dari sumber, bukan oleh ticker.
- Pilih tempat perdagangan yang benar-benar ramai: hitung candle yang ada transaksinya dan nilai transaksinya selama seminggu, dan bandingkan harganya dengan
  tempat lain.
- **Selesai bila:** daftar aset, yang dilewati beserta alasannya, dan tempat perdagangannya sudah dilihat user.

### Langkah 2. Tabel dan migrasi
- Kelas baru = satu baris di `asset_class` (nama yang tampil, pembanding) dan baris di `asset_venue_tier` (urutan tempat perdagangan, nama yang tampil).
- Perubahan bentuk tabel selalu lewat file baru di `database/asset_migrations/`; file lama tidak pernah diubah. Latih dulu di PostgreSQL kosong.
- Jalankan tes **semua** layanan yang memakai database itu, bukan hanya yang Anda ubah (M1159).
- Perbarui `ASSET_DATABASE_SCHEMA.md`, `table_catalog`, `column_catalog` dan `DATABASE_CHANGELOG.md`.
- Nama pasangan (`BTCUSDT`, `XAUUSD`) dan jumlah desimal harganya diambil dari sumber (`asset_venue.venue_symbol` dan `price_decimals`; langkah `precision` pemuat),
  tidak ditebak dari harga dan tidak ditulis di kode halaman.
- **Selesai bila:** migrasi terbaca kembali di database yang hidup.

### Langkah 3. Isi riwayat
- Uji 10 aset dulu, periksa, baru semuanya. Pemuat aman dijalankan ulang dan melanjutkan dari yang belum selesai.
- Token sumber (bila perlu) dipasang lewat `railway variable set TV_AUTH_TOKEN --stdin` dan dihapus sesudah selesai. Token tidak pernah ditulis di Git, log atau obrolan.
- Riwayat yang lebih tua dari batas sumber dicari di arsip resmi bursa, dan hanya diterima bila sama dengan data yang sudah ada di bagian yang beririsan.
- **Selesai bila:** 0 seri gagal; tiap aset punya putusan LULUS, CATATAN atau GAGAL; mingguan dan bulanan sama dengan sumber untuk contoh acak; yang GAGAL sudah diputuskan user.

### Langkah 4. Cron harian
- Membaca dari candle terakhir yang tersimpan dengan tumpang tindih beberapa hari, hanya candle yang sudah tutup. Jadi hari yang terlewat tertutup sendiri.
- Dua jalan per pagi: yang kedua hanya mengulang yang gagal. Satu pesan Telegram per hari.
- Aset yang mendadak diam atau berubah skala tidak dipindah atau ditulis otomatis: ditanyakan ke user.
- Uji dengan batas waktu di tengah hari, dan jalankan dua kali berturut-turut (jalan kedua tidak boleh mengubah apa pun).
- **Selesai bila:** tiga jalan terjadwal berturut-turut bersih, dibaca dari log.

### Langkah 5. Harga berjalan (Redis)
- Satu seri 5 menit per aset; timeframe lain dijumlah dari situ, setelah dibuktikan sama dengan candle asli sumber.
- Redis tidak menyimpan ke disk: isinya harus bisa dibangun ulang dari sumber dalam hitungan detik. Uji dengan mengosongkannya.
- Simpan tiga hari, supaya cron yang gagal satu hari penuh tidak membuat lubang. Tiap bar menyebut bar sebelumnya, supaya halaman tahu bila ada yang terlewat.
- Situs membaca sebagai pengguna baca saja yang dibuat worker, tidak pernah sebagai pemilik Redis.
- **Selesai bila:** uji satu jam tanpa candle hilang (putuskan sambungan di tengahnya), dan cek harian membandingkan kemarin di Redis dengan database.

### Langkah 6. File tampilan
- Publisher membaca database dan menulis hanya bagian yang berubah, di awalan foldernya sendiri. Uji dengan beberapa aset, lalu semua, lalu `verify`.
- Sifat pasar (jam, hari per tahun, mata uang, satuan volume, pembanding) ditulis ke manifest dari data.
- Jadwal dipasang di pengaturan layanan Railway dan **dibuktikan dari jalan terjadwal pertama**, bukan dari file konfigurasi (M1156).
- **Selesai bila:** `verify` membandingkan setiap file dengan database dan menemukan 0 beda; file saham tidak tersentuh.

### Langkah 7. Pintu dan hak akses
- `terminal-api` melayani kode berkelas dari folder aset; kode tanpa kelas tetap saham.
- Data set baru berstatus lab di `apps/edge-bff/catalog/releases.json`: hanya admin di beta. Uji bahwa akun lain dan situs live tidak mendapat apa pun, termasuk lewat
  alamat yang ditulis tangan. Perbarui `ACCESS_MATRIX.md`.
- **Selesai bila:** tes penolakan lulus untuk tamu, Free, Paid, dan admin situs live.

### Langkah 8. Halaman Terminal
- Gambar contoh dulu, disetujui user, lalu dibangun; sebelum dipasang disandingkan dengan gambar itu.
- Bagian yang tidak punya data (broker, Flow, corporate action, alert) disembunyikan atau diredupkan dengan alasannya, dibaca dari data, bukan dari nama kelas.
- Uji dengan **dua** kelas aset (tiruannya punya CRYPTO dan METAL), supaya aturan yang diam-diam hanya untuk crypto ketahuan.
- Jalankan `look_check_assets.mjs`, `live_check_assets.mjs`, `live_check.mjs` (saham) dan `look_check11.mjs` di `verification/terminal_api/terminal_look/`, dan anggaran `PAGE_PERFORMANCE.md`.
- **Selesai bila:** semuanya lulus, dan halaman saham tidak berubah.

### Langkah 9. Pasang ke beta dan baca kembali
- Gabungkan `main` terbaru dulu, jalankan tes di hasil gabungan termasuk yang bertanda `generated_file` (M1158).
- Urutan: migrasi, pemuat dan cron, worker, publisher, terminal-api, lalu `main` (halaman). Yang membaca dipasang sesudah yang menulis.
- Baca kembali dengan data asli: jumlah aset, beberapa aset di semua timeframe, satu saham sebagai pembanding, dan log semua layanan.
- **Selesai bila:** candle terakhir di halaman sama dengan Redis dan dengan sumber pada menit yang sama, dan catatan (`EXEC.md`, `RAILWAY_CHANGELOG.md`, `RECHECK.md`) terisi.

### Langkah 10. Pantau tiga hari
- Tiap pagi: jalan cron, cek Redis lawan database, publikasi, dan pergantian hari di halaman. Baru sesudah itu mulai kelas aset berikutnya.

## 5. Yang hari ini hanya cocok untuk pasar 24 jam

Bentuk tabelnya umum, tetapi kodenya baru mengenal satu kalender, `24/7 UTC`. Aset dengan kalender lain **sengaja dilewati** dan disebut di log. Untuk emas,
komoditas, FX, indeks atau saham luar negeri, ini harus dibangun dulu:

| Yang belum ada | Di mana | Akibat bila dipaksakan |
|---|---|---|
| Kalender lain | `apps/asset-redis-worker/worker.py` `CALENDAR`; `apps/asset-publisher/publisher.py` `CALENDARS`; `apps/asset-price-loader/loader.py` menulis `'24/7 UTC'` untuk setiap aset | aset tidak punya harga live dan tidak punya file |
| Hari yang tidak mulai 00:00 UTC | worker menjumlah 15m sampai 1D pada kelipatan UTC (`rows_of`) | candle harian dan 4 jam berbeda dari sumber; sesi emas dan FX mulai sore waktu New York |
| Jam yang bergeser karena daylight saving | file dan halaman memakai satu selisih tetap (`utc_offset_seconds`) | setengah tahun jam di chart geser satu jam |
| Data tertunda | worker menutup candle 120 detik sesudah waktunya (`GRACE_S`) tanpa menghitung keterlambatan sumber | candle ditandai tutup sebelum datanya datang |
| Akhir pekan dan libur | `daily.py` `SILENT_DAYS` = 3 hari penuh tanpa candle dianggap diam; kelengkapan menghitung setiap hari kalender | setiap libur panjang bertanya "pindah tempat perdagangan?", dan setiap Sabtu tercatat tidak lengkap |
| Kontrak berjangka yang berganti bulan | tidak ada tempat untuk tanggal pergantian kontrak dan cara menyambungnya | lonjakan palsu tiap pergantian kontrak, indikator rusak |
| Harga 0 atau negatif | syarat tabel `asset_price` (`open > 0`, `low > 0`, `close > 0`) | baris ditolak |
| Daftar aset selain dari CoinMarketCap | `discover.py`, `cmc_id` sebagai nomor unik di `loader.py` | kelas baru butuh penyusun daftar dan nomor unik sendiri |
| Gambar logo | `publisher.py` `LOGO_SOURCES` hanya untuk CRYPTO | halaman menampilkan inisial |
| Screener, Backtest, Watchlist | belum membaca aset berkelas | tidak tersedia; tombolnya diredupkan |
| Alert | membaca aset yang pasarnya buka 24 jam (`apps/alert-worker/src/coins.ts`, jam UTC); indikator futures hanya untuk yang punya kontrak | aset baru yang buka 24 jam ikut sendiri; yang punya jam bursa ditolak sampai ada kalendernya |
| Chat AI di Terminal (beta, UD1045) | menjawab aset yang chartnya terbuka, dihitung di browser dari candle dan data futures yang sudah dimuat chart; jam pasarnya dibaca dari `market` di manifest | aset baru ikut sendiri; angka futures hanya untuk yang punya kontrak |

Kerjakan di lapisan data (satu tabel kalender: zona waktu, jam buka, hari libur, keterlambatan, hari per tahun), lalu pemuat, worker, publisher dan halaman membacanya.
Jangan menambah cabang per kelas aset. Uji pergantian daylight saving, Jumat malam ke Senin, dan satu hari libur.

## 6. Jebakan yang sudah terjadi

### Sumber dan identitas

| Yang terjadi | Pelajaran |
|---|---|
| Satu ticker pernah dipakai koin lain, jadi harga dua koin tercampur dalam satu seri (M1038) | Cari lubang 90 hari atau perubahan skala 3 kali di riwayat; potong di sana. Berlaku untuk saham yang ganti kode dan kontrak berjangka |
| Koin yang ganti nama dianggap tidak ada (M1041) | Cocokkan dengan nomor unik, nama lengkap dan harga; jangan ticker saja |
| Token leverage dan indeks terdaftar sebagai "spot" (M1040) | Kolom jenis dari sumber lebih longgar dari yang kita mau; saring sendiri |
| 57 koin dibaca dari bursa yang hampir tidak memperdagangkannya, satu di antaranya 13 % meleset dari harga pasar (M1132) | Urutan pilihan tidak cukup; uji dulu apakah ramai. Satu candle bukan bukti ada pasar |
| 13 koin berkode sama dengan saham IDX (LINK, DATA, EDGE dan lain-lain) | Selalu pakai `KELAS:KODE`; kode polos tidak pernah menunjuk aset luar IDX |
| Simbol bukan huruf Latin dan simbol kembar tidak muat di aturan kode | Kode aset memakai nomor sumbernya, nama yang tampil tetap aslinya |
| Tiap timeframe punya batas riwayat sendiri: 5 menit hanya 2,5 bulan, harian sejak awal | Ukur per timeframe; cari arsip bursa untuk yang lebih tua; beri tahu user tanggal mulai tiap timeframe |
| Token sumber hanya hidup beberapa jam; pengisian panjang terputus di tengah | Pemuat memeriksa umur token, berhenti rapi sebelum habis, dan melanjutkan dengan yang baru |
| Kode kontrak futures pernah dipakai koin lain (LITUSDT, PUMPUSDT), dan kontrak mati tetap punya file harian bervolume 0 (M1178) | Aturan M1038 berlaku juga untuk kontrak; "ada filenya" bukan bukti masih diperdagangkan |
| File bulanan arsip kehilangan tiga hari untuk 29 kontrak, dan dua kolom kosong hampir setahun (M1178) | Hitung jam per hari sesudah membaca; ambil yang hilang dari file harian; kolom kosong tetap kosong dan disebut di katalog |
| Sumber yang hanya menulis saat ada kejadian (funding, likuidasi): kosong dibaca "tidak berubah" atau "nol", padahal sumbernya sendiri berhenti; funding XMR 535 hari dan likuidasi nol (M1525) | Tentukan saksi yang membedakan "tidak terjadi apa-apa" dari "tidak ada yang mencatat", misalnya BTC untuk likuidasi |
| Lubang diisi dari sumber kedua yang kolomnya lebih sedikit, lalu dijumlahkan: angka sebagian hari tampil sebagai sehari penuh (M1521) | Jumlah yang salah satu bagiannya belum diketahui harus kosong. Ukur dulu apakah aset itu memang bertransaksi di setiap candle: spot RAY dan CVX tidak |
| Candle harian dan 4 jam dari satu sumber, candle 1 jam dari sumber lain: harga tutup hari yang sama berbeda di 40 koin (M1535); berkas bulanan bursa sendiri terpotong di Desember 2021 (M1536) | Bandingkan timeframe panjang dengan yang pendek di semua tahun sebelum terbit, dan tanyakan alamat langsung bursanya mana yang benar (langkah `exact`) |
| Perubahan harian memakai penutupan dua hari lalu, setiap pagi sampai berkas kemarin terbit (M1522); data berhenti tetap disebut "Live" (M1523) | "Dibanding kemarin" harus memeriksa bahwa barisnya memang kemarin. Tanda hidup berisi kapan sumber terakhir terdengar, bukan bahwa layanan kita hidup |

### Waktu dan bentuk harga

| Yang terjadi | Pelajaran |
|---|---|
| Hari di satu bursa tidak mulai 00:00 UTC (M1039) | Baca jam buka candle harian; bila beda, susun hari dari candle yang lebih kecil |
| Cron dijalankan di tengah hari menganggap tujuh bursa mati (M1042) | Aturan "sekian hari penuh" dihitung dari awal hari, bukan dari jam sekarang; uji batas waktu di tengah hari |
| Dua kali bertanya, dua jawaban: candle masa lalu bisa datang dalam dua versi (M1044) | Jangan menuntut sama persis; beri ambang dan catat hitungannya |
| Volume melonjak saat riwayat pindah bursa | Volume hanya milik satu tempat; catat tanggal sambungnya, jangan dibandingkan melewatinya |
| Harga sangat kecil dianggap nol: pita Bollinger PEPE jadi garis datar, dan teks harganya 0,0000 (M1130) | Simpan sebagai angka presisi ganda; ambang dan jumlah desimal diturunkan dari harganya |
| Statistik memakai 252 hari per tahun untuk pasar 365 hari; berpindah timeframe membawa angka lama (M1153) | Hari per tahun dibaca dari data pasar |

### Harga berjalan

| Yang terjadi | Pelajaran |
|---|---|
| Koin yang tidak dijawab sumber saat menyambung tidak pernah ditanya lagi (M1133) | Hitung yang menjawab; tanya ulang yang diam, satu per satu, dengan jeda makin panjang |
| Sesudah sambungan putus, perubahan hilang tanpa ada yang tahu (M665) | Beri nomor urut pada tiap perubahan, dan potret ulang setiap menyambung |
| Harga live menyambung ke riwayat yang tertinggal, hari yang hilang tidak tampak (M667) | Tiap bar menyebut bar sebelumnya; bila tidak bersambung, halaman berhenti dan mengatakan sebabnya |
| Bentuk simpan saham (satu kunci per candle) akan memakan lima kali memori untuk pasar 24 jam | Ukur memori per candle dulu; satu kunci per aset dan timeframe |
| Koin ditambahkan ke chart saham: seluruh permintaan ditolak, harga live sahamnya ikut mati (M1161) | Satu permintaan yang berisi dua jenis aset harus dilayani per jenis; uji campuran, bukan hanya masing-masing |
| Garis koin di chart intraday saham geser tujuh jam, dan datar di 4 jam (M1162) | Dua pasar dicocokkan lewat saat yang sama, bukan lewat tulisan jamnya; jam buka candle mereka tidak pernah sama |

### Layanan, jadwal dan file

| Yang terjadi | Pelajaran |
|---|---|
| Jadwal ditulis di file konfigurasi yang tidak dibaca Railway: jalan sekali, lalu tidak pernah lagi (M1156) | Pasang jadwal di layanan dan buktikan dari jalan terjadwal pertama |
| Satu pembacaan bucket yang dibatalkan mengakhiri seluruh jalan, padahal sudah pernah terjadi dan sudah ada obatnya di publisher saham (M1155, M1160) | Sebelum menulis layanan baru, cari kejadian layanan serupa di `ERRORS_AND_SOLUTIONS.md`; aturan bersama ditulis sekali dan dijaga tes |
| Uji coba tiga koin meninggalkan daftar logo; jalan penuh mengira logo sudah lengkap (M1131) | Nilai kelengkapan dari isinya, bukan dari "filenya sudah ada" |
| Unggahan versi terjadwal langsung berjalan sekali | Set mode sebelum mengunggah |
| Membaca seluruh database membuat memori mencapai batas 2 GB | Sesudah pekerjaan besar jalankan pembersih cache; jangan jadwalkan berdekatan |
| Cron kedua jatuh di tengah publikasi: memori database mencapai batasnya dan pembersih cache ditolak karena ada yang bekerja | Ukur lama tiap pekerjaan, lalu jauhkan jadwalnya |
| Pekerjaan berjam-jam di layanan bersama menghalangi pekerjaan lain | Pengisian besar punya layanannya sendiri |
| Migrasi benar, tetapi tes layanan lain di database yang sama rusak (M1159) | Jalankan tes semua pemakai database |
| Penggabungan bersih dari Git meninggalkan file hasil bangunan yang bukan milik kedua sisi (M1158) | Jalankan tes `generated_file` di hasil gabungan |
| Folder layanan baru punya tes yang tidak pernah dijalankan CI (M1043) | Tambahkan pekerjaan CI di komit yang sama; `test_cdb_ci_coverage.py` memeriksanya |

### Halaman

| Yang terjadi | Pelajaran |
|---|---|
| Pencarian menggambar ulang 962 baris di setiap ketukan, sampai 243 ms (M1151) | Ukur dengan jumlah aset yang sebenarnya, bukan 20 contoh |
| Ruang kosong untuk bagian yang tidak dimiliki aset itu (M1152) | Bagian tanpa data dihapus beserta tempatnya |
| Pilihan pasar menabrak tombol di layar ponsel (M1154) | Uji dengan nama pasar terpanjang di 360 px |
| Uji tampilan sudah lama merah karena usang, jadi kerusakan baru tidak akan terlihat (M1157, M1163) | Jalankan semua uji **sebelum** mengubah apa pun, supaya merah lama dan baru bisa dibedakan |
| UNI tertulis 4,38 padahal di TradingView 4,379: aturan saham (paling banyak 2 desimal) ikut dipakai; 48 dari 108 koin berharga 1 ke atas terpotong (M1165) | Jumlah desimal datang dari sumber per pasangan; bandingkan satu harga di layar dengan sumbernya untuk aset murah, sedang dan mahal |
| Pasangan terbit sebagai `BINANCE:BTCUSDT` karena tiruan di tes menulis `BTCUSDT` (M1166) | Bentuk data tiruan disalin dari satu berkas yang benar-benar terbit, bukan dari ingatan |
| Tab EDGE menampilkan ikon umum, tanpa logo koin (M1167) | Selain halaman, periksa juga semua tempat di luar halaman yang menulis nama, harga atau logo aset: tab, daftar baru dibuka, pencarian tab baru |
| Koin bisa dicari di Terminal tetapi tidak di tab baru: pencariannya punya salinan daftar sendiri (M1176) | Kedua pencarian membaca `apps/edge-bff/shared/instruments.ts`; kelas aset baru muncul di keduanya dari daftarnya, tanpa kode. Jangan membuat salinan ketiga |
| Setiap tab koin yang tidak dilihat tetap menggambar harga live; dengan empat tab koin, pindah tab jadi 0,7 detik dan buka tab sampai 6 detik, saham ikut lambat (M1171, ditemukan user) | Pasar 24 jam tidak pernah berhenti: ukur dengan beberapa tab terbuka di kerangka EDGE yang sebenarnya, bukan satu halaman saja |
| Setiap buka tab, saham juga, menunggu satu berkas status tambahan dari wilayah lain (M1170, ditemukan user) | Hitung berapa kali server membaca penyimpanan sebelum dan sesudah menambah sumber; yang bisa dibaca di latar belakang tidak dibaca saat orang menunggu |
| Koin baru meminta harga live setelah jawaban pertamanya datang, dan aset yang dibuka lagi dibaca dari awal (M1173, ditemukan user) | Ukur pindah aset dua arah (koin ke saham, saham ke koin) dan bolak-balik A, B, A, B dengan jarak server yang sebenarnya (200 ms), bukan hanya bukaan pertama |
| Beban live diukur dengan 34.560 candle, padahal file yang terbit paling banyak 10.000 | Tiruan memakai batas yang sama dengan yang sebenarnya |

## 7. Daftar periksa

Salin ke rencana di `EXEC.md` dan isi buktinya.

- [ ] Bagian 3 terjawab; yang bertanda (U) dijawab user, tercatat dengan kata-katanya
- [ ] Bagian 5 sudah dibaca; yang belum ada sudah dibangun dan diuji untuk kalender aset ini
- [ ] Langkah 0: angka terukur dari sumber, ditanya dua kali
- [ ] Langkah 1: daftar aset, yang dilewati, dan tempat perdagangannya disetujui user
- [ ] Langkah 2: migrasi dilatih, diterapkan, dibaca kembali; tes semua pemakai database lulus
- [ ] Langkah 3: 0 seri gagal; putusan per aset; token dihapus
- [ ] Langkah 4: tiga jalan terjadwal bersih; dua jalan berturut-turut tidak mengubah apa pun
- [ ] Langkah 5: uji satu jam dengan putus sambungan; Redis dikosongkan dan terisi lagi; cek harian lulus
- [ ] Langkah 6: `verify` 0 beda; jalan terjadwal pertama terbukti; file saham tidak berubah
- [ ] Langkah 7: tamu, Free, Paid dan situs live ditolak
- [ ] Langkah 8: gambar contoh disetujui dan disandingkan; dua kelas aset diuji; anggaran kecepatan terpenuhi; saham sama
- [ ] Langkah 9: dipasang dengan persetujuan per pemasangan; dibaca kembali dengan data asli; jalan kembali tertulis
- [ ] Langkah 10: tiga hari dipantau
- [ ] Kejadian baru dicatat di `ERRORS_AND_SOLUTIONS.md` dan barisnya ditambahkan di bagian 6
- [ ] `RECHECK.md` memuat yang baru diuji pembuatnya saja

## 8. Contoh: harga emas

1. **Tempat data:** harga per candle, jadi tabel yang ada. Kelas `METAL`, aset `METAL:XAU`. Tidak perlu database atau tabel harga baru.
2. **Yang ditanyakan ke user:** emas spot (XAUUSD) atau kontrak berjangka (GC)? Spot biasanya tidak punya volume sebenarnya; berjangka punya volume, tetapi berganti kontrak dan
   datanya bisa tertunda. Juga: sumber dan izinnya, pembanding, dan apakah harga rupiah per gram ikut (turunan emas dan USDIDR, bukan sumber baru).
3. **Yang harus dibangun dulu (bagian 5):** kalender dengan jeda harian, akhir pekan dan libur; awal hari yang mengikuti New York; daylight saving; aturan diam yang tidak
   menghitung akhir pekan; logo.
4. **Yang tinggal dipakai:** kode aset, tabel, cron, bentuk file, terminal-api, hak akses, halaman dan aliran live. Kelas METAL sudah ada di tiruan uji tampilan.
5. **Ukurannya kecil:** sepuluh logam tidak menambah biaya yang terasa. Kesulitannya di jam pasar, bukan di jumlah data.

## 9. Angka acuan (crypto, Desember 2026)

| Hal | Angka |
|---|---|
| Aset | 486 koin di 11 bursa, dari 600 yang dilihat |
| Tersimpan | 205,8 juta candle, 27,6 GB (sekitar 130 byte per candle) |
| Pengisian riwayat dari TradingView | 3.078 seri, 77 menit, 8 sambungan |
| Cron harian | 145.000-194.000 candle baru, 7,5 menit |
| Redis | sekitar 69 MB untuk tiga hari (dihitung dari contoh); worker 61 MB; 10 sambungan |
| Publikasi penuh | 10.064 file, 781 MB, 41 menit; `verify` 85 menit |
| Publikasi satu hari baru untuk semua koin | 3.402 file, 238 MB, 30 menit; halaman memuat hari kemarin sejak sekitar 08:07 WIB |
| Harga sampai ke server EDGE | sekitar 2 milidetik sesudah ditulis ke Redis |
| Biaya harga live | sekitar USD 2 per bulan (perkiraan) |

Perkiraan ruang aset baru: candle per hari x hari x 130 byte. Satu aset 24 jam dengan enam timeframe menambah 463 candle, sekitar 60 KB per hari.

## 10. Merawat dokumen ini

Dokumen ini diperbarui di komit yang sama ketika: satu baris bagian 5 selesai dibangun (barisnya dihapus dan langkahnya dilengkapi), layanan atau nama filenya berubah,
atau kesalahan baru terjadi saat onboarding aset (satu baris di bagian 6). `scripts/tests/test_asset_price_onboarding_doc.py` gagal bila file yang disebut tidak ada,
nomor kejadian tidak tercatat, atau batas di bagian 5 sudah tidak sesuai dengan kodenya. Isinya baru ditulis dan diuji oleh pembuatnya; jalurnya baru dilalui satu kelas aset.
