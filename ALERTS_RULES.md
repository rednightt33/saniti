# Aturan Alert EDGE

Dokumen ini menjelaskan, dalam bahasa sederhana, **semua aturan alert** di EDGE: kondisi apa saja yang bisa dipakai,
kapan alert berbunyi, batasnya, dan dari mana datanya. Kontrak teknisnya ada di `apps/edge-bff/alerts/CONTRACT.md`;
dokumen ini adalah penjelasannya untuk dibaca orang (EXEC-TERMINAL-ALERTS A9). Angka contoh di bawah adalah contoh, bukan
data pasar.

## 1. Gambaran besar

- Alert dibuat di **Terminal** (tombol Alert atau Alt + A, tombol jam di baris indikator, atau klik kanan pada gambar)
  dan dikelola di **panel Alerts** di sisi kanan Terminal dan di **halaman Alerts** (tab Alerts di menu kiri).
- Yang memeriksa alert adalah layanan **alert-worker**. Setiap **15 detik** ia membaca setiap alert aktif terhadap bar
  harga saham itu (riwayat yang diterbitkan plus harga live), lalu menghitung kondisinya dengan **rumus yang sama** dengan
  Screener dan Backtest (bahasa kondisi bersama). Satu (saham, interval) dihitung sekali untuk semua alert yang membacanya.
- Saat kondisi terpenuhi, worker mengirim "bunyi" ke edge-bff. edge-bff menulis **Log**, mengirim **toast** dan
  **notifikasi browser** ke halaman EDGE yang terbuka, **bunyi** (bila dipilih), dan **email** (bila dipilih dan masih
  di bawah batas).
- **Harga live tertunda sekitar 10 menit** dari bursa (data kita), sama dengan candle live Terminal. Alert harga bisa
  berbunyi paling cepat sekitar 10 menit sesudah harga itu terjadi di bursa.
- Alert **Flow** (data broker) membaca data broker yang sudah **terbit** (biasanya sore/malam sesudah ronde broker),
  bukan harga live.

## 2. Enam belas kondisi

Setiap kondisi membaca satu **garis** (harga Close/Open/High/Low, satu output indikator, satu output Flow, atau garis
gambar) dan membandingkannya dengan **angka** atau **garis lain**.

**Silang dan banding (8):**
1. **Crossing**: garis melintasi target, ke atas atau ke bawah. Contoh: Close melintasi 4.300 → berbunyi pada bar yang
   Close-nya pindah sisi dari bar sebelumnya.
2. **Crossing Up**: melintasi ke atas saja (bar sebelumnya di bawah atau sama, bar ini di atas).
3. **Crossing Down**: melintasi ke bawah saja.
4. **Greater Than**: lebih besar dari target pada bar ini.
5. **Less Than**: lebih kecil dari target pada bar ini.
6. **Above By**: harga (Close, High, Low atau Open) paling sedikit X **di atas** sebuah garis di grafik harga.
7. **Below By**: harga paling sedikit X **di bawah** garis itu.
8. **Above or Below By** (UD545, user 23 Des "Go, bangun keduanya"): harga paling sedikit X dari garis itu, **ke arah mana
   pun**. Satu alert untuk kedua sisi pita. Contoh: Close Above or Below By 2 Std dev Buy VWAP · Rolling berbunyi saat harga
   keluar dari pita ±2 std dev di sekitar VWAP itu. X harus lebih dari 0; tepat X sudah berbunyi, sama dengan Above By.

**Above By, Below By dan Above or Below By** (EXEC-ALERT-LINE-GAP, nama disetujui user 18 Des; mockup `ALERT_LINE_GAP_MOCKUP.html` v1,
"aight G thats good") mengukur jarak harga ke garis dalam salah satu dari tiga satuan:
- **Price**: rupiah. Contoh: Close Above By 150 SMA (20) berbunyi bila Close ≥ SMA + 150.
- **%**: persen dari nilai garis. Contoh: Low Below By 3% SMA (20) berbunyi bila Low ≤ SMA − 3% × SMA.
- **Std dev**: kelipatan sebaran harga di sekitar garis itu sendiri, yaitu akar rata-rata kuadrat (harga − garis) selama
  N bar **sebelum** bar yang dicek (keputusan 1A; N bawaan 20, boleh 5 sampai 250, dihitung pada interval alert; bar yang
  dicek tidak ikut dihitung, supaya lonjakannya tidak melebarkan sebarannya sendiri). Contoh: Close Above By
  2 Std dev VWAP berbunyi bila Close − VWAP ≥ 2 × sebaran. Mirip Bollinger Band, tetapi pusatnya garis yang dipilih
  (SMA, VWAP, garis harga Flow…), bukan selalu SMA.
**Deviation bands** (UD546, user 24 Des): bila indikator Flow di chart menyalakan Deviation bands, angkanya terisi sendiri dari
pita itu (Std dev dan jumlah bar), dengan catatan asalnya, dan alert ikut bila pitanya diubah. Bila Anda menulis angka sendiri,
alert memakai angka Anda dan tidak ikut. Pita itu juga bisa dipilih sebagai garis: **Upper band** dan **Lower band** (contoh:
Close Crossing Buy VWAP · Rolling Upper band berbunyi saat harga menembus pita atas), dan untuk Channel keduanya terisi
langsung (Close Outside Channel … bands). Alert mengukur sebaran 5 sampai 250 sesi; pita di luar itu tidak bisa dipilih, dengan
alasannya.
Ketiganya hanya ditawarkan bila yang dibaca adalah **harga** dan ada **garis di skala harga** grafik (indikator overlay
atau garis harga Flow seperti FL43). Untuk RSI, volume, garis di panel bawah, atau grafik tanpa garis harga, dialog
menampilkannya **n/a** dengan alasannya. Rumusnya sama dengan Screener dan Backtest (transform `gap`).

**Channel (4)** dengan batas atas dan bawah (angka atau garis, mis. Bollinger Upper dan Lower):
9. **Entering Channel**: dari luar masuk ke dalam channel.
10. **Exiting Channel**: dari dalam keluar.
11. **Inside Channel**: berada di dalam channel pada bar ini.
12. **Outside Channel**: berada di luar channel pada bar ini.

**Gerakan (4)** dalam N bar:
13. **Moving Up**: naik paling sedikit X (satuan garisnya) dalam N bar. Contoh: RSI naik 10 dalam 5 bar.
14. **Moving Down**: turun paling sedikit X dalam N bar.
15. **Moving Up %**: naik paling sedikit X% dalam N bar.
16. **Moving Down %**: turun paling sedikit X% dalam N bar.

**Moving Up % dan Moving Down %** hanya ditawarkan untuk garis yang **tidak pernah di bawah nol** (harga, volume, RSI,
dst.; keputusan user 6A). Untuk garis yang bisa negatif (mis. net buy Flow, MACD) dialog menonaktifkannya dan menyebut
alasannya, karena persen dari angka negatif atau nol tidak bermakna.

**Jenis output menentukan bentuk kondisi** (keputusan 2A; `apps/edge-bff/shared/alert-output-kinds.json`):
- **nilai** (harga, RSI, MACD, net Flow…): 16 kondisi di atas (Above By, Below By dan Above or Below By hanya untuk harga);
- **nilai Flow terhadap garis acuannya sendiri** (UD545; user 23 Des: "ketika value HI keluar dari, in this case percentile,
  maka alert akan trigger"): selama **Reference line** indikator Flow menyala (Average, Percentile atau Standard deviation),
  dialog menawarkan **Above …** dan **Below …** garis itu, dan untuk Standard deviation juga **Outside ±k SD**, dengan
  angka garisnya di namanya ("Above Percentile 90 (40)"). Ini sebuah *keadaan*: **Starts** (hari pertama melewati garis)
  atau **Holds for N bars**. Berlaku untuk ke-28 indikator Flow yang punya Reference line; pada indikator dua sisi, tiap
  sisi punya sendiri ("Buy above Average 20"). Alert mengikuti garisnya: angka atau jenis garis diganti di indikator, alert
  ikut. Bila garisnya dimatikan, alert tetap memakai garis terakhir. Pesan alert menyebut nilai dan garisnya;
- **kejadian** (sinyal EDGE seperti "ENTER LONG", swing terkonfirmasi I61): **Appears**, berbunyi pada bar sinyal itu
  muncul;
- **keadaan** (mis. Oversold, Overbought): **Starts** (bar pertama keadaan itu) atau **Holds for N bars** (sudah N bar);
- **kategori** (mis. fase): **From … To …** (berganti dari satu kategori ke kategori lain).
- **tanpa alert**: garis per broker, dan output yang tidak bisa dihitung alert-worker. Worker memakai rumus Screener,
  jadi indikator dan output yang **khusus Terminal** tidak ditawarkan di dialog alert: **I68 Chart Patterns** (keputusan
  CP55 B: pola hanya di Terminal dan halaman Pattern Scan), **FL49** dan **FL50** (Daily Quadrant, Rotation), pita STD
  **FL34** (+1 SD, −1 SD, Band) dan garis nol **FL55**/**FL56**; juga **FL31** (Insider Net Change), karena data insider
  tidak diterbitkan ke worker. Sebelumnya sebagian ditawarkan lalu ditolak saat Save (ERRORS M893).

**Setelan indikator Flow yang dikirim ke worker** (ERRORS M1022): hanya setelan yang ikut menghitung angkanya
(`flow_params` di `alert-output-kinds.json`, ditulis dari pemeriksaan worker sendiri). Setelan yang hanya menggambar (Plot, warna
garis acuan, Deviation bands) tidak ikut. Garis Flow yang dimulai dari candle pertama di layar (FL18, FL19, FL20, FL44, FL45) belum
bisa diberi alert sebelum tanggal mulainya dipilih (UD541).

**Kotak alert yang dibuka dari sebuah indikator** (menu ⋯ indikator itu di legend, "Add alert on …"; UD546, user 24 Des
"Go, bangun sesuai gambar"):
- indikator yang garisnya di chart harga (SMA, Bollinger, VWAP, SuperTrend, garis harga Flow…) membuka sebagai **Price (Close) →
  Crossing → garis itu**; rata-rata volume sebagai **Volume → Crossing → garisnya**; indikator di panel sendiri (RSI, MACD, net
  Flow) dan sinyal tetap membuka pada nilainya sendiri;
- daftar pilihannya hanya memuat harga dan **indikator itu**. Untuk membandingkan dua indikator, buka dari tombol **Alert** di
  toolbar, **Alt+A**, atau **+** di panel Alerts: di sana semua indikator di chart tersedia;
- Bollinger, Keltner, Donchian dan VWAP: Channel langsung terisi garis atas dan bawahnya;
- **Donchian**: garisnya dibentuk High dan Low bar yang sama, jadi Upper hanya bisa Crossing Up dan Lower hanya Crossing Down.

Sampai **5 kondisi** dalam satu alert; semuanya harus terpenuhi pada bar yang sama (AND).

**Pilihan parameter sama dengan chart**: alert membaca satu saham, jadi pilihan parameter indikator adalah pilihan chart,
bukan pilihan Screener yang dipersempit untuk menyaring banyak saham. Contoh: VWAP dengan anchor **Session** (bawaan chart)
bisa diberi alert dan dihitung sama dengan garis VWAP di chart (ERRORS M908 A-01, EXEC-ALERT-LAYOUTS L7).

**Garis smoothing** (MA dan Smoothing BB pada SMA, EMA, RSI, CCI, OBV; keputusan 4B, mati di chart secara bawaan, 6A)
bisa dipilih sebagai garis alert seperti output lain. Pengaturannya (jenis MA, panjang, pengali BB) disebut di nama alert
hanya bila garis smoothing dibaca (UD338 "Option B prime").

**Alert ikut pengaturan indikatornya** (UD464 nomor 5, user 2026-12-19: "alert should stick to value"; menggantikan
keputusan 7A; EXEC-ALERT-LAYOUTS L1): alert yang dibuat pada indikator di chart mengingat indikator itu. Bila pengaturan
indikator itu diubah (mis. RSI 14 menjadi 21), alertnya ikut membaca pengaturan baru, di semua ticker, dan nama bawaannya
ikut berganti ("RSI (14, close) Crossing 70" menjadi "RSI (21, close) Crossing 70"); nama yang ditulis sendiri tidak diubah.
Hanya indikator di layout yang sama: salinan layout lain tidak ikut. Menghapus indikator itu bertanya dulu (menyebut
ticker alertnya) lalu menghapus alertnya; menghapus layout juga menghitung dan menghapus alert indikator layout itu. Alert
yang dibuat sebelum aturan ini tetap dengan parameternya.

## 3. Alert pada gambar

Garis dan bentuk yang digambar di chart bisa menjadi target (klik kanan gambar → "Add alert on …"; bila gambar itu sudah
punya alert, menunya "Edit alert on …" dan membuka alert itu, yang terbaru bila ada beberapa; Alt+A sama; ERRORS M995):
- **Garis tren, ray, extended line**: harganya di setiap bar mengikuti kemiringan garis, **diperpanjang per bar**
  (keputusan 2A). Ray dimulai dari titik pertamanya.
- **Garis horizontal, horizontal ray**: harganya tetap.
- **Parallel channel, rectangle, price range**: dua sisinya (atas, bawah); rectangle dan price range hanya di antara
  kedua waktunya kecuali diperpanjang.
- **Fib retracement**: harga level yang dipilih.
- **Long/short position**: target dan stop, dibaca dari bar entry sampai ujung kanan kotak yang digambar; sesudah ujung kanan alert berhenti membaca, dan dialog menyebutkan tanggal ujungnya (UD348 C, user 2026-12-18). Geser ujung kanan untuk membaca lebih lama.
- Garis yang digambar di **pane indikator** (mis. pane Flow FL34) dibuat lewat klik kanan garis itu, "Add alert on
  horizontal line…". Alert membaca seri pane itu (pengguna memilih seri bila pane menggambar lebih dari satu) dan
  mengikuti pengaturan pane: bila pengaturan pane berubah, Terminal mengirim seri dengan pengaturan baru ke alertnya,
  letak garisnya tetap (kata user: "Alert mengikuti aturan panel yang baru"; ERRORS M845). Garis di **Flow Timeline**
  (panel bawah) belum bisa diberi alert: belum ada seri Flow Timeline yang bisa dihitung alert-worker (ditanyakan,
  UD344).
- **Klik kanan** pada gambar langsung memilih gambar itu, jadi menunya menawarkan alertnya (ERRORS M846).
- Setiap pemberitahuan (toast, notifikasi browser, email, Log) menyebut **tanggal data** yang dibaca: "Broker data of
  Wed 16 Dec" untuk alert Flow, "15m bar of 10:30" (hari itu) atau "15m bar of Wed 09 Dec, 10:15" (hari sebelumnya) untuk alert harga, dengan " · late" bila terlambat
  (ERRORS M847).

**Klik alert di panel Alerts** (kanan; EXEC-ALERT-LAYOUTS L4): alert pada gambar membawa chart ke garisnya, garis dipilih
dan tanda jamnya disorot sebentar; garis di layout lain: catatan "This alert's line is on the layout …" dengan tombol Open
layout; alert pada indikator: baris legend indikatornya disorot; alert ticker lain: Terminal pindah ke ticker itu lalu
menunjukkannya; alert harga biasa tidak punya garis.

**Klik alert di halaman Alerts** (barisnya atau Open chart; EXEC-REFINE-23DEC D17), dan **Open chart** di toast atau klik
notifikasi browser: Terminal terbuka di ticker dan timeframe alert itu, langsung di **layout tempat gambar atau
indikatornya berada**, lalu garis atau indikatornya disorot seperti di atas. Layout dibuka seperti lewat menu Layout:
perubahan yang belum disimpan ditanyakan dulu. Alert tanpa layout membuka ticker dan timeframenya saja, di layout yang
sedang terbuka; bila layoutnya sudah dihapus, begitu juga, dengan kalimat yang mengatakannya.

**Alert mengikuti gambarnya:** menggeser gambar menggeser alertnya. Menghapus gambar yang dipakai alert bertanya dulu
("This drawing is used in an alert. Remove it anyway?") dan, bila diteruskan, ikut menghapus alertnya. Gambar yang dipakai
alert diberi tanda jam. Sebaliknya, menghapus alert **tidak** menghapus gambarnya, dan Log-nya tetap ada.

## 4. Kapan berbunyi (Trigger) dan kedaluwarsa

- **Once only**: sekali, lalu alert berhenti (status "Triggered · stopped"). Alert baru berhenti bila ada notifikasi yang
  benar-benar sampai (toast, notifikasi browser, atau email terkirim; UD346 B, 18 Des). Bunyi di luar jadwal notifikasi atau
  di atas batas email dicatat di Log ("Muted", "Email not sent") dan alert tetap aktif sampai bunyi berikutnya sampai. Alert
  tanpa saluran sama sekali (semua dimatikan) berhenti pada bunyi pertamanya; Log-lah salurannya.
- **Once per bar** (bawaan): paling banyak sekali per bar, segera saat kondisi terpenuhi di bar berjalan.
- **Once per bar close**: hanya saat bar ditutup dan kondisinya masih terpenuhi.
- **Once per minute**: paling banyak sekali per menit selama kondisi terpenuhi.
- Alert **Flow** hanya interval harian (1D) dan hanya Once only atau Once per bar, karena data broker harian.
- Alert **harga terhadap garis Flow** (mis. Close Crossing FL43, atau Close Above By 2 Std dev FL43) juga harian dan Once
  only atau Once per bar, tetapi dibaca **sepanjang hari** pada bar harga live terhadap garis Flow **terbitan terakhir**
  (data broker hari sebelumnya), lalu **dicek lagi malam hari** saat data broker hari itu terbit dan garisnya berubah
  (EXEC-ALERT-LINE-GAP keputusan 6 dan 7). Aturan Trigger tetap: Once per bar berbunyi sekali per candle, jadi pengecekan
  malam hanya berbunyi bila candle hari itu belum berbunyi; Once berhenti sesudah bunyi pertama. Dialog menulis kepalanya
  "BBRI, 1D" dan catatan kapan alert ini dibaca.
- **Saat alert dibuat** (UD470 B, user 2026-12-19: "langsung lah"; "A harusnya alert langsung bunyi, B tidak"): alert
  langsung menilai harga sekarang. Bila bursa buka, bar yang sedang berjalan dinilai. Bila bursa tutup, candle tutup
  terakhir adalah harga sekarang: kalau candle itu sudah memenuhi semua kondisi, alert **langsung berbunyi sekali** (dikirim
  seperti bunyi biasa, diberi tanggal candle itu), apa pun Trigger-nya; Once only lalu berhenti. Contoh: ANTM tutup 2.580
  di atas horizontal ray 2.555,66 yang mulai sebelum candle itu: bunyi saat dibuat. Garis yang **mulainya sesudah** candle
  terakhir belum punya candle di atasnya, jadi belum dibandingkan; bunyi menunggu candle yang sampai ke garis. Candle yang
  lebih lama tidak berbunyi. Alert Flow: tanggal data broker terakhir dengan aturan yang sama. Mengedit kondisi alert
  sama dengan membuat ulang (dinilai lagi), tetapi candle yang sudah berbunyi tidak berbunyi dua kali.
- **Expiration**: Open-ended, End of day, 1 week, 1 month, atau tanggal sendiri (jam Jakarta). Sesudah lewat, status
  "Stopped · expired"; untuk menyalakannya lagi, beri tanggal yang lebih jauh (Edit).
- **Bar terlewat** (worker restart atau deploy): bar yang terlewat diperiksa saat worker kembali dan dikirim dengan tanda
  **late** sampai **1 jam** ke belakang; yang lebih lama hanya dicatat di Log, tidak dikirim (keputusan 3A).
- **Data broker beberapa hari sekaligus** (data terlambat, backfill): alert Flow diperiksa **hari demi hari** sesuai urutan,
  setiap bunyi diberi tanggal datanya (keputusan 2A).
- **Aksi korporasi** (split, bonus, rights) dan suspensi: alert **tetap berjalan** (keputusan 4B). Garis yang digambar
  pada skala harga lama tidak disesuaikan otomatis.

## 5. Notifikasi

- **Toast** di halaman EDGE yang terbuka (semua halaman, bukan hanya Terminal): tetap tampil sampai ditutup, paling
  banyak tiga, sisanya "+N more" (kotak 10 mockup). Tombolnya: Open chart dan Log. Alert yang terbaca sampai 1 jam
  sebelumnya (misalnya sesudah worker atau EDGE dimulai ulang) tetap tampil, dengan tanda terlambat; yang lebih tua dari
  1 jam hanya masuk Log dan titik merah. Server dan browser memakai batas yang sama (pemeriksaan 18 Des, D-01). Log di
  halaman Alerts dan panel kanan Terminal ikut diperbarui saat toast muncul, tanpa menunggu satu menit (P-03).
- **Notifikasi browser**: hanya selama ada tab EDGE terbuka (keputusan 5A); muncul juga bila tab itu sedang dilihat
  (UD468 B, 18 Des). Alert yang hanya memakai notifikasi browser (toast mati) juga memunculkan toast di tab yang sedang
  dilihat (UD468 A), supaya tidak terlewat.
  Izinnya diminta dari browser (tombol Allow di Notification settings, atau saat menyimpan alert dengan pilihan browser).
- **Bunyi**: Chime, Bell, atau Pop, dimainkan bersama toast atau notifikasi browser yang terkirim. Dibuat oleh browser
  sendiri (tanpa file suara). Browser baru mengizinkan bunyi sesudah ada klik atau tombol keyboard di halaman, jadi EDGE
  menyiapkannya pada klik pertama (D-05); tab yang dibuka lalu tidak pernah disentuh bisa tetap diam.
- **Email**: lewat antrean email EDGE yang sama dengan kode masuk (Resend), dengan batas di bagian 6. Log menulis "sent"
  saat email masuk antrean; bila email itu akhirnya gagal (sesudah 4 kali coba) atau alamatnya menolak email, Log berubah
  menjadi "Email failed" atau "Email not sent: the address refuses mail" (D-06).
- **Telegram** (user 23 Des: "Send to Telegram"; pilot di beta, akun admin): alert bisa dikirim ke Telegram di HP lewat bot
  EDGE Alerts, walaupun tidak ada halaman EDGE yang terbuka.
  - Menautkan: tombol **Link Telegram** (di layar Notifications sebuah alert, atau di Notification settings) menampilkan
    kode QR dan tombol Open Telegram; tekan **Start** di chat bot, lalu EDGE tahu sendiri. Kode berlaku 10 menit dan sekali
    pakai. Satu akun EDGE satu Telegram, dan satu Telegram satu akun EDGE.
  - Dipilih per alert (UD543 A). Sesudah ditautkan, alert **baru** otomatis memakai Telegram; alert lama tetap seperti semula
    sampai dinyalakan (tombol "Turn on for all my alerts").
  - Alert yang berbunyi pada saat yang sama digabung menjadi satu pesan berisi daftar (UD544 A), supaya HP berbunyi sekali.
  - Isi pesan: ticker, nama alert, pesan sendiri, nilai yang dibaca (misalnya "RSI 28.6"), tanggal datanya, dan tombol Open
    chart. Harga di EDGE terlambat sekitar 10 menit; pesan yang membaca harga live menyebutnya.
  - Mengikuti Jadwal di bawah, sama seperti email. Pesan yang tertahan lebih dari 1 jam tidak dikirim lagi.
  - Berhenti: Disconnect di Notification settings, atau kirim /stop ke bot. Bila bot diblokir di Telegram, EDGE menulisnya di
    layar itu dan di Log ("Telegram not sent: the bot is blocked").
  - Satu arah: bot tidak menerima perintah selain /start dan /stop.
- **Jadwal** (Notification settings): 24/7, Market hours (Senin–Jumat, jam bursa, waktu Jakarta), atau Custom (hari dan
  jam sendiri). Di luar jadwal alert **tetap diperiksa**, tetapi yang berbunyi hanya dicatat di Log sebagai **Muted**.
  Jam jadwal dihitung per menit utuh: jadwal sampai 16:30 masih mencakup 16:30:59 (D-02).
- **Bunyi yang membaca data broker di luar jadwal ditahan** (UD467, user 19 Des: "A: dikirim saat bursa buka keesokan
  harinya"; jadwal Custom sama: "Custom ikut aturan A"): alert Flow, dan pengecekan malam alert harga terhadap garis Flow,
  membaca data broker yang terbit malam hari. Kalau saat itu jadwal tertutup, bunyinya langsung masuk Log dengan status
  "Held until the schedule opens", lalu toast, notifikasi browser dan emailnya dikirim saat jadwal buka berikutnya: Market
  hours pukul 08:45 hari kerja berikutnya (Jumat malam menjadi Senin 08:45; jadwal ini tidak mengenal hari libur bursa),
  Custom pada jam mulai hari berikutnya yang dipilih. Alert "Once only" baru selesai saat itu. Bila alertnya dijeda,
  dihapus atau sudah selesai sebelum jadwal buka, tidak ada yang dikirim ("Not sent: the alert stopped first"); bila
  jadwalnya diubah, bunyi itu menunggu pembukaan jadwal yang baru. Saat terkirim, baris Log-nya naik ke paling atas. Bunyi
  alert harga biasa di luar jadwal tetap Muted.
- **Titik merah** di tab Alerts (menu kiri) dan di ikon Alerts pada rel kanan Terminal selama ada bunyi yang belum dibaca.

## 6. Batas

- **Jumlah alert**: Paid paling banyak **25** per akun, dihitung dari **semua** alert termasuk yang dijeda dan berhenti
  (keputusan 1A). Admin (beta) tanpa batas. Angka ini hak paket (`terminal.alerts_max`), jadi diubah lewat data paket,
  tanpa mengubah kode.
- **Alert garis**: dari 25 alert itu, paling banyak **5** boleh **alert garis**: setiap Above By / Below By, dan setiap
  alert yang membaca harga sekaligus data broker (harga terhadap garis Flow), karena keduanya dibaca sepanjang hari
  (UD465, user 18 Des: "tetap 25 yang basic, maksimal 5 diantaranya jenis baru"). Semua status dihitung. Alert garis
  ke-6 ditolak dengan pesan "You have reached your plan's limit for Line alerts held (5)…"; alert biasa tetap bisa dibuat
  sampai 25. Halaman Alerts menulis "9 of 25 alerts used · 5 of 5 line alerts". Hak paket `terminal.line_alerts_max`
  (migrasi `20261218_030`); admin tanpa batas. Saat alert dirilis ke live, jenis ini terbuka untuk semua pengguna yang
  boleh membuat alert (user 18 Des: "buka untuk semua pengguna ketika di live").
- **Email alert**: Paid paling banyak **20 per orang per hari** (hari Jakarta), hak paket `terminal.alert_emails_day`,
  berlaku di situs live; admin tanpa batas. Bunyi di atas batas tetap muncul sebagai toast dan notifikasi browser, dan Log
  mencatat "Email not sent: daily limit".
- **Tidak ada batas bersama**: email alert hanya dibatasi per orang (UD347 C, 18 Des); batas gabungan untuk seluruh EDGE
  (dulu `EDGE_ALERT_EMAIL_BUDGET`, 60 sehari) dihapus. Kuota Resend untuk kode masuk dan MFA ditinjau bersama paket Resend
  EDGE (register UD337).
- **Log** disimpan **90 hari** (keputusan 8A); panel Alerts di Terminal menampilkan 30 hari terakhir.
- **Sudah dibaca** (user 2026-12-19): bunyi yang belum dibaca bertitik biru dan dihitung di "N new". Klik barisnya di Log
  (halaman Alerts atau panel Alerts Terminal) menandai bunyi itu sudah dibaca; tombol **Mark all read** menandai semuanya.
- **Siapa melihat apa**: Paid membuat alert dan membuka halaman Alerts; tidak login dan Free melihat tab Alerts dengan
  kotak Sign in / upgrade (keputusan 3A); `ACCESS_MATRIX.md`.

## 7. Harga live di Watchlist (A7)

Panel Watchlist di Terminal dan halaman Watchlist menampilkan harga live daftar akun (tertunda sekitar 10 menit) di atas
penutupan harian. Aturannya ada di `WATCHLIST_FORMULAS.md` bagian 3.

## 8. Jalur data (siapa membaca apa)

| Bagian | Membaca | Menulis |
|---|---|---|
| Terminal (dialog, panel) | `/api/v1/alerts` (edge-bff) | alert lewat edge-bff, yang meminta alert-worker memeriksa kondisinya dulu |
| alert-worker | bar terbitan terminal-api (akun layanannya sendiri, UD340 A), harga live Redis (user baca-saja), daftar alert dari edge-bff | bunyi ke edge-bff |
| edge-bff | tabel `edge_bff.alerts`, `alert_events`, `alert_settings` | Log, antrean email, aliran ke halaman terbuka |
| Halaman Alerts, toast shell | `/api/v1/alerts`, `/api/v1/alerts/stream` | jeda, lanjut, hapus, pengaturan |
