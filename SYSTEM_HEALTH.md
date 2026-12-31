# System Health EDGE

Apa saja yang diperiksa terjadwal, hasil terakhirnya, dan yang belum selesai (user 2026-12-31: "buat MD terpisah, judulnya System Health MD. Isinya adalah item-item yang merits untuk dicek on schedule beserta update hariannya,
apakah sistem health kita dalam artian data yang di display dan lain-lain sudah correct atau belum"). Diperbarui pada setiap pemeriksaan (01:50, 04:50, 07:50, 10:50, 13:50, 16:50, 19:50, 22:50 WIB). Sesudah chat diringkas, mulai dari sini.
Bukti dan rincian tiap temuan (T1, T2, dan seterusnya) ada di `verification/service_watch/TEMUAN.md`.

Pemeriksaan terakhir: 2026-12-31T16:50:35+07:00

Aturan mengisi: `python3 verification/service_watch/watch.py --doc` harus menjawab "lengkap" sebelum commit. Status: BENAR, SALAH (menyebut temuannya), SEBAGIAN (sebagian tidak terbaca), TERLAMBAT, BELUM DICEK. BENAR hanya bila sungguh
diperiksa pada waktu yang tertulis. Pertanyaan pengguna Screener tidak pernah ditulis di sini.

## 1. Keadaan sekarang (31/12/2026 16:52 WIB)

- Sistem: normal. Pembaruan harian: berhasil. Bursa libur 31/12 dan 01/01, jadi tidak ada harga saham baru sampai 04/01 sore. Data broker berhenti di 23/12.
- **Yang akan datang:** stock split ADES 1:10, menurut berita mulai 15/01/2027, belum ada di database (T18).

**Yang masih salah di situs.** Selama tabel ini berisi, setiap laporan dan pemberitahuan HP diawali PERLU DILIHAT dan menyebut semua barisnya (user 2026-12-31: "Kenapa ini tidak dikasih tahu ke saya setiap kali alert schedule trigher?").

| Masalah | Yang tampil | Yang benar | Sejak | Menunggu |
|---|---|---|---|---|
| Candle intraday PKPK 28 Desember, 5m sampai 4h (T16) | 66,5 sampai 71,25: grafiknya seperti jatuh dari 707 ke 70 | 665 sampai 712,5 | 28/12 | izin U3 |
| Untung-rugi dan harga rata-rata broker PKPK (T15) | rugi 89,3% (3 bulan) | sekitar +7%, perkiraan | 30/12 | izin U1 |
| Untung-rugi dan harga rata-rata broker PRDA (T15) | rugi 82,7% (3 bulan) | belum dihitung | 18/12, perkiraan | izin U1 |
| Kapitalisasi pasar 46 saham, hanya tanggal 28 Desember (T17) | misalnya BEEF 0,21 kali | jumlah saham hari sebelumnya | 28/12 | izin U4 |
| AI Screener (beta) salah menjawab dengan empat cara (T8, T9, T11, T13); T11 mungkin sudah diperbaiki sesi lain | urutan, kata "konsisten", syarat lanjutan, dan pasar yang terlewat | lihat bagian 7 | 31/12 | izin U5: membuktikannya perlu pertanyaan berbayar |

## 2. Yang diperiksa

| Id | Yang diperiksa | Cara | Seberapa sering | Terakhir (WIB) | Hasil |
|---|---|---|---|---|---|
| S1 | Situs beta dan live menjawab | `/ready` | 3 jam | 31/12 16:50 | BENAR |
| S2 | Memori tiap layanan dan lonjakannya | Railway | 3 jam | 31/12 16:50 | BENAR: 4,40 GB, 0,42 di antaranya pekerjaan sekali jalan orc-test-runner |
| S3 | Isi disk tiap volume | Railway | harian | 31/12 09:16 | SEBAGIAN: Postgres 72,3 GB; Postgres-Assets naik 1,4 ke 30,6 GB dalam 7 hari. Batas volumenya belum terbaca |
| S4 | Error di log semua layanan | log Railway | 3 jam | 31/12 16:50 | BENAR: tidak ada kegagalan baru; satu koneksi database ai-gateway putus 15:26 dan dibuang sendiri |
| S5 | Jadwal berjalan, selesai, dan tidak lebih lama dari biasanya | Railway | 3 jam | 31/12 16:50 | BENAR |
| S6 | Dampak perubahan P1 sampai P4 | TEMUAN bagian 6 | 3 jam | 31/12 16:50 | BENAR: tidak ada tanda bahaya |
| D1 | Harga harian saham: jumlah, tanggal, isi | database | 3 jam | 31/12 16:50 | BENAR: 902 baris, sampai 30/12 |
| D2 | Harga dan yield obligasi Indonesia dan AS | database | 3 jam | 31/12 16:50 | BENAR: sampai 30/12; ID20Y memang gagal tiap hari |
| D3 | Candle intraday saham 5m, 15m, 1h, 4h | database | 3 jam | 31/12 16:50 | BENAR: 858 saham sampai 30/12 (selain T16) |
| D4 | Indikator harian (Feature 01, Feature 04) | database | 3 jam | 31/12 16:50 | BENAR |
| D5 | Data sektor (Feature 08) | database | 3 jam | 31/12 16:50 | SEBAGIAN: tanggalnya 30/12; dampak T17 ke bobot 28 dan 29/12 belum diukur |
| D6 | Harga koin | log saja | 3 jam | 31/12 16:50 | SEBAGIAN: 486 koin terbit menurut log; isi harganya tidak terbaca dari sini |
| D7 | Penerbitan ke situs | log penerbit | 3 jam | 31/12 16:50 | BENAR |
| D8 | Data broker dan Trade Flow | database | 3 jam | 31/12 16:50 | TERLAMBAT: sampai 23/12, 3 hari bursa di belakang harga (28, 29, 30). Lihat M1 |
| D9 | Harga langsung saat jam bursa | hasil pemeriksaan harian idx-redis-worker | harian | - | BELUM DICEK |
| I1 | Rata-rata harga beli broker di dalam rentang harga | `--integrity` | 3 jam | 31/12 16:50 | SALAH: PKPK, PRDA (T15) |
| I2 | Candle intraday di dalam rentang candle harian | `--integrity` | 3 jam | 31/12 16:50 | SALAH: PKPK 28/12 (T16) |
| I3 | SMA di dalam rentang harga yang dirata-rata | `--integrity` | 3 jam | 31/12 16:50 | BENAR |
| I4 | Tidak ada lompatan harga harian di atas batas bursa, setahun | `--integrity` | 3 jam | 31/12 16:50 | BENAR |
| I5 | Kapitalisasi pasar tidak melompat sehari | `--integrity` | 3 jam | 31/12 16:50 | SALAH: 46 saham pada 28/12 (T17) |
| I6 | Harga sama dengan TradingView: saham yang baru punya aksi, dan 3 saham lain bergantian | konektor TradingView | harian | 31/12 09:16 | BENAR: PKPK harian, 108 bulan sama persis |
| N1 | Berita stock split, reverse split, saham bonus, dividen saham | pencarian berita | harian | 31/12 09:16 | SALAH: ADES belum ada di database (T18) |
| N2 | Berita rights issue | pencarian berita | harian | 31/12 09:16 | BENAR: GIAA, IRSX, ULTJ, KOTA sudah ada di database |
| N3 | Berita IPO, delisting, suspensi, ganti kode atau nama | pencarian berita | harian | 31/12 09:16 | SEBAGIAN: IPO dicari (WANG, RAIN); yang lain belum |
| N4 | Kalender libur bursa 2027 | pencarian berita | mingguan | 31/12 10:52 | BENAR: lihat bagian 4. Tanggal Maret dan Juni ke atas dicocokkan lagi mendekati waktunya |
| C1 | Pertanyaan orang ke AI Screener dijawab benar | dibaca dan dihitung ulang | 3 jam | 31/12 16:50 | SALAH: sejak 31/12 23 pertanyaan, 10 benar, 9 salah, 4 tidak bisa diperiksa |
| C2 | Hasil Screener sama dengan database | 3 uji sendiri | 3 jam | 31/12 16:50 | BENAR: 24 dari 24 uji sejak 30/12 |
| C3 | Tabel Screener (live dan beta) dari hari bursa terakhir | log | 3 jam | 31/12 16:50 | BENAR |
| V1 | Angka yang tergambar di halaman (Terminal, Overview, Leaderboard, Broker P&L, Radar, Sector) sama dengan database | belum ada caranya: halamannya perlu login | harian | - | BELUM DICEK |

## 3. Pekerjaan yang masih manual

Tidak ada yang berjalan sendiri kalau lupa. Pemeriksa melihat tandanya setiap hari dan memberi tahu user; yang menulis ke database atau memakai token tetap menunggu izin user.

| Id | Pekerjaan | Siapa | Tandanya harus dikerjakan | Akibat kalau lupa | Keadaan sekarang |
|---|---|---|---|---|---|
| M1 | Data broker, Trade Flow, Radar, anggota indeks dan grup | user: token Stockbit baru, lalu Run Now stockbit-updater (sekitar 40 menit sampai 3 jam) | D8 tertinggal dari harga | Semua angka broker, asing, dan Radar berhenti di tanggal lama | Terakhir 27/12; data sampai 23/12 |
| M2 | Kalender aksi korporasi dan transaksi insider | ikut putaran M1 | Berita (N1, N2) menyebut aksi yang tidak ada di database | Split tidak dikenali, halaman Corporate Actions kurang | ADES belum ada |
| M3 | Tarik ulang riwayat harga sesudah split: harian, intraday, indikator, sektor, jumlah saham | agen, dengan izin user (`UPDATE_TABLE.md` C2) | I2 sampai I5, atau patahan harga di Telegram | Harga lama sebelum split tampil di grafik | PKPK selesai 30/12; berikutnya ADES |
| M4 | Membetulkan candle yang salah dari TradingView | agen, dengan izin user (C2 langkah 1b dan 2b) | I2, I4 | Grafik dan pola salah di hari itu | PKPK 28/12 (T16) |
| M5 | Saham baru atau diperdagangkan lagi | agen dan user (`NEW_STOCK_ONBOARDING.md`) | N3 | Sahamnya tidak ada di EDGE | WANG 11/01, RAIN 12/01 |
| M6 | Delisting, ganti kode, nama, atau sektor | agen, dengan izin user (migrasi) | N3 | Saham mati tetap tampil, atau nama dan sektor salah | 8 emiten disebut akan delisting sukarela mulai Februari 2027: namanya belum dicocokkan |
| M7 | Profil broker baru | agen, dengan izin user | Kode broker tanpa profil | Jenis brokernya kosong di Screener | Tidak ada (dicek 31/12, data 23/12) |
| M8 | Daftar koin | agen (`asset-price-loader`, `discover.py`) | Koin besar baru atau pindah tempat perdagangan | Koinnya tidak ada | Belum dicek |
| M9 | Terbitkan ulang Overview | agen, dengan izin user | Tanggal lama ditulis ulang tanpa perubahan harga | Angka lama di Overview | Tidak ada |
| M10 | Saldo atau batas kunci AI berbayar | user | AI Screener menolak karena saldo | AI Screener berhenti menjawab | Saldonya tidak terbaca dari sini |

## 4. Kalender aksi korporasi

Yang mengubah skala harga (split, bonus, rights issue) dan pencatatan baru. Kolom "Di database" dibaca skrip setiap pemeriksaan untuk baris STOCK_SPLIT, REVERSE_SPLIT, BONUS_SHARE, STOCK_DIVIDEND, RIGHT_ISSUE.

| Saham | Aksi | Rasio | Tanggal ex | Di database | Sumber dan catatan |
|---|---|---|---|---|---|
| PKPK | STOCK_SPLIT | 1:10 | 2026-12-29 | ya | Database, TradingView |
| IRSX | RIGHT_ISSUE | 1:2 | 2026-12-30 | ya | Database, berita |
| ULTJ | RIGHT_ISSUE | 15200:11517 | 2027-01-11 | ya | Database, Kontan |
| KOTA | RIGHT_ISSUE | 100:935 | 2027-01-11 | ya | Database, berita: belum efektif sampai 30/12, tanggalnya bisa berubah |
| WANG | IPO | | 2027-01-11 | | Prospektus awal menurut berita |
| RAIN | IPO | | 2027-01-12 | | Prospektus awal menurut berita |
| ADES | STOCK_SPLIT | 1:10 | 2027-01-15 | belum | Disetujui RUPSLB 16/12 (journalarta.com 19/12); tanggalnya dari berita sebelum RUPSLB (investor.id), belum ada pengumuman resmi yang ditemukan |
| PACK | RIGHT_ISSUE | 627:1000 | 2027-02-18 | ya | Database |

**Libur bursa** (Pengumuman BEI Peng-00169/BEI.POP/09-2026 menurut berita; dibaca 31/12): 31/12/2026 dan 01/01/2027, buka 04/01, libur lagi 05/01 (Isra Mikraj), buka 06/01. Lalu 05/02, 08/03 sampai 12/03, 25/03, 19/05 dan 20/05, 01/06,
17/08 (sebagian berita berbeda), 24/12, 31/12. Pada hari libur tidak ada harga saham baru: itu wajar.

## 5. Belum selesai

Semua baris 5.1 dan 5.2 disebut di setiap laporan (user 2026-12-31: "Setiap laporan harus mengikutsertakan pending item atau isu yang belum diadres"). Baris dihapus hanya sesudah selesai atau diputuskan user.

### 5.1 Menunggu keputusan user

| Id | Tentang | Yang diusulkan | Ditanyakan | Temuan |
|---|---|---|---|---|
| U1 | Angka broker sesudah split (PKPK, PRDA; berikutnya ADES) | Penerbit data memakai aturan yang sudah ada di Terminal (`shared/price-basis.ts brokerSteps`): lompatan skala dibaca dari datanya, tanpa menunggu 21 hari; aksi yang ex-nya sesudah hari broker terakhir ikut. Hanya split, reverse split, saham bonus. Mengubah keputusan user 16/11 "A". Disarankan pertama, sebelum ADES | 31/12 09:08 | T15 |
| U2 | Riwayat harga sesudah split | Tarik ulang otomatis bila patahannya cocok dengan rasio aksi yang tercatat | 31/12 09:08 | M3 |
| U3 | Candle intraday salah skala (PKPK 28/12) | Dibetulkan otomatis; penentunya harga hari sebelum dan sesudahnya | 31/12 09:08 | T16 |
| U4 | Kapitalisasi pasar salah sehari (46 saham, 28/12) | Kolom cadangan TradingView tidak dicampur; bila kolom utama kosong, jumlah saham kemarin dipakai. Data 28/12 dibetulkan sekali (menulis ke database) | 31/12 09:08 | T17 |
| U5 | Empat kesalahan AI Screener (tadinya lima; T12 terbukti beres di beta) | Selidiki dan siapkan perbaikan, sesudah melihat pekerjaan sesi AI Screener. Uji ke AI berbayar perlu izin terpisah, paling banyak 5 pertanyaan | 31/12 01:57 | T8 T9 T11 T13 |
| U6 | Pembersih cache dan jendela baca belum ada di `main` | Gabungkan branch `claude/service-watch-fix-postgres-cache` dan migrasi `20261230_150` sesudah pantauannya baik. Sebelum itu, unggahan postgres-memory-cron dari `main` oleh sesi lain menghapus perubahannya | belum; sesudah 02/01 | P2 P3 P4 |
| U7 | Token Stockbit baru: data broker berhenti di 23/12 | Putaran M1: data broker 28 sampai 30/12, dan memastikan split ADES masuk | 31/12 | D8 T18 |
| U8 | Dokumen ini belum ada di `main` | Gabungkan supaya sesi lain ikut membacanya | belum | |
| U10 | Cakupan pemeriksaan harian | Daftar lengkapnya dikirim ke user 31/12: jawaban Screener, alert, email dan Telegram ke pengguna, tiket bantuan, login, pembayaran, halaman, harga langsung. Tabel alert, email, tiket, dan pembayaran belum terbaca (peran pgweb hanya boleh membaca `ai_screener_questions` dan `jobs`): perlu jendela baca tanpa identitas, seperti untuk Screener | 31/12 | |
| U9 | Angka dan batas yang ditambahkan pemeriksa, belum disetujui | Belum disetujui user: lonjakan mulai 100 MB; waktu selesai jadwal 45 menit; pembersih 10 menit dan 0,5 GB; "lebih lama" 1,5 kali dan 3 menit; kelonggaran 1%, 3%, 0,1%, 2%; lompatan harian 36%; intraday 7 hari semua saham dan 60 hari saham beraksi; pengingat aksi 3 hari; database dibaca satu per satu; berita dicari pukul 07:50; 3 saham per hari dicocokkan dengan TradingView; tanggal akhir pantauan P1 sampai P4 | 31/12 | |

### 5.2 Menunggu waktu

| Kapan | Apa |
|---|---|
| 04/01 17:00 sampai 19:30 | Harga hari bursa pertama 2027 masuk; "patahan tersisa" PKPK tertutup sendiri; pembersih cache di sela pekerjaan sore (P2). 31/12 dan 01/01 libur |
| 31/12 18:05 (bursa libur, jadi mungkin baru 04/01) | Sesi lain memeriksa candle intraday PKPK 28/12 (UD1062): lihat hasilnya sebelum mengerjakan U3 |
| 02/01 malam | Laporan hemat sebenarnya P2 dan P3, lalu tanyakan U6. Hanya satu hari bursa penuh sesudah pemasangan (30/12 malam): bandingkan juga sesudah 04/01 |
| 06/01 | Pantauan P1 dan P4 selesai |
| 08/01 | Tanpa U1, PRDA baru benar sesudah tanggal ini; PKPK 19/01, dan hanya bila data brokernya sudah sampai |
| 08/01 sampai 19/01 | ULTJ, KOTA, WANG, RAIN, ADES: periksa satu per satu di semua tabel, sebelum dan sesudah tanggalnya |
| Tanpa tanggal | Belum diketahui apakah pemberitahuan sampai di HP user |

### 5.3 Usul hemat yang belum dipilih user (jangan dibangun tanpa perintah)

Pemeriksaan harian idx-redis-worker di proses terpisah (sekitar 90 MB); idx-redis-worker tidur di luar jam bursa; terminal-api satu proses; cache Postgres dibuang begitu penerbitan pagi selesai (sekitar $1 per bulan, diputuskan sesudah 02/01).

## 6. Riwayat pemeriksaan (terbaru di atas)

| Waktu (WIB) | Hasil | Memori | Pembaruan data | Screener: pertanyaan / uji sendiri | Yang baru |
|---|---|---|---|---|---|
| 31/12 16:50 | perlu dilihat: yang lama belum dibetulkan | 4,40 GB (24 jam 4,51) | bursa libur; penerbitan koin tiap jam selesai | 0 / 3 benar | T12 beres di beta |
| 31/12 13:50 | normal | 3,76 GB (24 jam 4,59) | bursa libur; penerbitan koin tiap jam selesai | 0 / 3 benar | tidak ada |
| 31/12 10:50 | normal | 3,76 GB (24 jam 4,68) | bursa libur; penerbitan koin tiap jam selesai | 0 / 3 benar | T19 |
| 31/12 09:00 | normal; sesudahnya pemeriksaan integritas dan berita dibuat dan menemukan empat masalah | 3,77 GB (24 jam 4,78) | semua jadwal pagi selesai, 486 koin terbit | 0 / 3 benar | T15, T16, T17, T18 |
| 31/12 07:50 | normal | 7,03 GB (24 jam 4,82) | saham dan obligasi lengkap; koin masih diterbitkan | 0 / 3 benar | T14 |
| 31/12 04:50 | perlu dilihat | tidak dicatat | tidak ada yang jatuh tempo | 6: 4 benar, 2 salah / 3 benar | T11, T12, T13 |
| 31/12 01:50 | perlu dilihat | tidak dicatat | tidak ada yang jatuh tempo | 17: 6 benar, 7 salah, 4 tidak bisa diperiksa / 3 benar | T8, T9, T10 |
| 30/12 23:50 | normal | tidak dicatat | data 30/12 lengkap | tidak terbaca / tidak ada alat | T5, T6, T7 |

## 7. Jawaban AI Screener yang salah

Setiap jawaban salah mendapat baris (user 2026-12-31: "Setiap jawaban yang salah juga harus ditaruh di sini"). Hanya jenisnya, dengan contoh buatan sendiri: repo ini publik dan pertanyaan pengguna itu pribadi.

| Waktu | Jenis kesalahan (contoh buatan) | Seharusnya | Status |
|---|---|---|---|
| 31/12 00:34 sampai 00:43 | "Tidak bisa dijawab" saat harga rata-rata beli diminta di bawah sebuah daftar (dua kali) | Datanya ada | Diperbaiki sesi lain di beta (M1815), belum diuji ulang di sini |
| 31/12 00:34 sampai 00:43 | Harga rata-rata beli mencampur saham sebelum dan sesudah split | Tidak ditampilkan selama skalanya belum pasti | Diperbaiki di beta (M1814), belum diuji ulang di sini |
| 31/12 00:34 sampai 00:43 | Diminta membuang satu filter, yang dibuang filter lain | Filter yang disebut | Diperbaiki di beta (M1813), belum diuji ulang di sini |
| 31/12 00:34 sampai 00:43 | Diminta 3 nama broker per saham, dijawab satu angka gabungan | Tabel nama broker | Diperbaiki di beta (M1816), belum diuji ulang di sini |
| 31/12 00:39 | "Tambahkan yang paling banyak dibeli asing": kolomnya muncul, urutannya tidak berubah | Diurutkan menurut pembelian asing | TERBUKA (T8) |
| 31/12 00:04 | "Naik 5 hari secara konsisten" menghasilkan saham yang naik 3 dari 5 hari | Naik setiap hari, atau diberitahukan bahwa syaratnya tidak dipakai | TERBUKA (T9) |
| 31/12 03:22 | Pertanyaan lanjutan menghilangkan syarat "asing beli 3 hari berturut-turut": 35 saham | 6 saham | TERBUKA (T11); mungkin ikut beres dengan M1821, belum dibuktikan |
| 31/12 03:23 | "Beli 5 harinya lebih besar dari jual 20 harinya": tidak terjawab | 5 saham | BERES di beta: M1821, dibuktikan lewat konektor 31/12 16:53 |
| 31/12 03:17 | "Dibeli institusi" dihitung di semua pasar, bukan pasar reguler (jawabannya dinilai benar, angkanya berbeda) | Pasar reguler, atau diberitahukan | TERBUKA, kecil (T13) |
