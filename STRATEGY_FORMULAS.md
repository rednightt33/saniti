# Rumus Strategy Monitor

Dokumen ini menjelaskan setiap angka di halaman **Strategy Monitor** (EDGE, tab lab di beta, hanya admin) dalam bahasa sederhana. Halamannya menjawab dua pertanyaan: seberapa dekat sebuah
koin dengan syarat sebuah strategi, dan apa yang terjadi kalau sinyalnya dibeli dengan uang simulasi (Paper). Aturan strateginya sendiri ada di `HYPEUSDT_STRATEGIES.md` bagian 8; status dan
rencananya di `EXEC.md` EXEC-STRATEGY-ENGINE.

<!-- explained-for: strategy-worker/src=f9b362af17ba7282670bb3c56f03ac8b, setups.json=021a0b5989201a38981b7117ec8ad6b7, app/strategy.py=fa02bdc53fb0fd0f52cd3e9f7b238f1d, asset-indicator-worker/src/setups.ts=b8b8902787cd79ab32e5725d5e13ccf6, app/strategy_added.py+counted.py=161ef7cf2bf994e8d3837548f4509ea8, strategy_monitor/src/report.ts+sure.ts=de99ceb4577fe01b6cafab65176d8a01 -->

## 1. Dari mana angkanya datang

- **Candle.** Candle 5 menit yang sudah terbit (satu sampai dua bulan) disambung dengan candle berjalan dari TradingView. Candle 1 jam dan 4 jam dijumlah dari situ, dengan jam UTC. Kalau ada candle yang hilang di
  sambungannya, mesin tidak menebak: ia berhenti di candle terakhir yang utuh, dan halaman menyebut jamnya.
- **Hanya candle yang sudah tutup** yang dihitung. Harga yang masih bergerak hanya dipakai untuk menggambar candle terakhir dan menghitung hasil trade yang sedang berjalan.
- **Harga HYPE memakai Binance** sejak 25 September 2026, KuCoin sebelumnya. Aturan yang sama di bursa lain memberi sinyal yang sebagian berbeda.

## 2. Kondisi, dan artinya "terpenuhi"

Tiap strategi punya 2 sampai 10 kondisi. Ada dua jenis (keputusan user 2026-12-28, UD991: "ada yg kondisinya yg penting aktif ada kondisi harus trigger berurutan"):

| Jenis | Di tabel | Cara dihitung |
|---|---|---|
| **Terpicu berurutan** (trigger) | panah bersambung, centang | Sekali terpenuhi, tetap dihitung. Yang berikutnya baru dihitung sesudahnya: candle-nya sendiri harus tutup sesudah trigger sebelumnya. Trigger 1 jam yang candle-nya sudah tutup lebih dulu menunggu candle 1 jam berikutnya. |
| **Harus aktif** (active) | kotak sendiri, titik hijau | Harus benar di candle sinyalnya. Sebelum itu boleh tidak aktif, lalu aktif lagi. |

**Sinyal** muncul di candle pertama saat semua trigger sudah terpenuhi dan semua yang harus aktif benar bersamaan. Kalau trigger-nya sudah selesai tetapi ada yang belum aktif, sinyalnya **ditunggu** paling lama `wait_hours` jam sejak trigger terakhir.
Halaman menulis sampai jam berapa ("waits until 08:25"). Lewat dari itu rantainya mulai dari awal. Selama ditunggu, batas masa siap diganti oleh batas menunggu ini. Strategi yang hanya punya satu trigger menghitungnya dari kejadian terakhir trigger itu, misalnya titik merah yang paling baru.

**Contoh** (bukan strategi yang dipakai): A = EMA 100, B = Volatile, C = EDGE Stochastic, D = Funding; B lalu C berurutan, A dan D harus aktif. B terpicu 19:00, C terpicu 02:25, D belum aktif: belum ada sinyal, ditunggu sampai 08:25 (6 jam). D aktif jam 04:10 dan A juga aktif: sinyal di candle 04:10.

Merah A, C, D dan E tidak punya kondisi yang harus aktif. Keempatnya terpicu berurutan:

1. **Red dots 1h.** Titik merah = harga jauh di bawah rata-ratanya menurut EDGE Volatile, dibaca saat candle 1 jam tutup. Titik yang terpisah paling banyak satu candle dihitung satu gerombolan. Kalau jumlahnya cukup, strategi masuk
   masa siap (**Standby**, latar kuning di grafik, mulai saat titik yang mencukupi tutup), dan masa itu berakhir sekian jam sesudah titik merah terakhir ("Time left"). Candle sinyalnya harus mulai sebelum masa itu berakhir; belinya di candle
   berikutnya, paling lambat tepat saat masa itu berakhir. Backtest di dokumen strategi dihitung dengan cara yang sama.
2. **Breakout 5m.** Candle 5 menit tutup di atas puncak (swing high) terakhir. Merah D punya jalan kedua: bull divergence, lalu Buy A.
3. **Oversold 5m.** Garis WT1 dari **EDGE Stochastic** turun di bawah batasnya. Ini bukan Stochastic RSI dan bukan Stochastic Oscillator: kedua indikator itu bergerak dari 0 sampai 100, sedangkan garis WT1 bisa minus, dan batasnya di sini −40 atau −50.
4. **Engulfing 5m.** Candle hijau yang menutup candle merah sebelumnya. Boleh terjadi di candle yang sama dengan nomor 3.

Trigger yang belum gilirannya ditulis abu-abu. Ia bisa saja sedang "benar" menurut chart, tetapi belum dihitung ("Waits for 2" di daftar). Karena itu **strip hijau** di bawah tiap indikator berarti "syarat ini terpenuhi kalau dibaca sendiri", sedangkan **hijau dengan centang** di tabel
berarti "terpenuhi pada gilirannya". Kotak bergaris hitam adalah trigger yang sedang ditunggu.

Setiap kotak punya dua baris: nama indikatornya, dan di bawahnya **timeframe** candle yang dibaca (1h atau 5m) dengan centang atau titiknya. Di layar sempit namanya disingkat (EDGE Stoch atau STO = EDGE Stochastic, STR = Price Structure, E100 = EMA 100); nama lengkapnya ada di kartu yang muncul saat kursor di atas kotak, misalnya
"EDGE Bullish Price Structure". Kalau tiga huruf pun tidak muat, misalnya 10 kondisi di laptop, trigger ditulis dengan nomornya dan yang aktif dengan titiknya, sama seperti di daftar bawah; kalau timeframe pun tidak muat, hanya baris pertama yang tersisa. Di daftar bawah, timeframe punya kolom sendiri.

Satu gerombolan titik merah hanya memberi satu sinyal. Titik merah lain dari gerombolan yang sudah memberi sinyal ditulis "signal already given" dan kedekatannya 0%: gerombolan berikutnya belum bisa diukur.
Kalau dua gerombolan memberi sinyal di candle yang sama, sinyalnya satu dan memakai stop yang lebih jauh; tabel, grafik, dan trade-nya memakai gerombolan yang sama.

**Contoh** (candle contoh dari mockup): Merah A punya 14 titik merah dan breakout di 74,06, jadi dua dari empat kondisi terpenuhi. EDGE Stochastic masih 36, harus di bawah −50. Strip di bawah EDGE Stochastic punya empat potongan hijau di jam-jam
sebelumnya, tetapi semuanya terjadi sebelum breakout, jadi tidak dihitung.

## 3. "How near": seberapa dekat

Keputusan user 2026-12-27 (UD961): dibandingkan dengan **30 hari terakhir koin itu sendiri**. Angka 80% berarti "sekarang lebih dekat daripada 80% waktu selama 30 hari itu".

- Jaraknya diukur menurut jenis kondisi: berapa persen harga harus bergerak (titik merah, breakout, engulfing), atau berapa angka indikator harus turun (oversold).
- Terpenuhi = 100%. Belum bisa diukur = 0%, misalnya harga sudah di atas puncak terakhir ("above now"): puncak baru harus terbentuk dulu. Now dan Needs yang akan tertulis sama karena pembulatan diberi desimal tambahan ("−49.6", butuh "under −50").
- Butuh 2 titik merah: nilainya rata-rata dari kedua titik. Baru ada 1 berarti separuh, ditambah separuh dari kedekatan titik berikutnya. Tepat sesudah titik pertama harga masih di bawah pitanya, jadi titik kedua memang dekat dan nilainya tinggi, walau kondisinya
  belum terpenuhi. Halaman menulisnya terpisah: "1 of 2 so far, the next nearer than on 97% of the last 30 days".
- Kondisi yang punya dua jalan (Merah D: breakout, atau bull divergence lalu Buy A) memakai jalan yang lebih dekat, dan namanya mengikuti jalan itu. Sesudah terpenuhi, namanya jalan yang benar-benar terjadi.
- Kondisi 1 jam dibandingkan dengan pembacaan 1 jam, kondisi 5 menit dengan pembacaan 5 menit. Kalau candle yang ada kurang dari 30 hari (awal Maret, paling sedikit 28 hari), dipakai semua yang ada.
- Warnanya: merah tua di bawah 30%, merah muda sampai 75%, kuning sampai 90%, hijau muda di atasnya, hijau bila terpenuhi.

## 4. Score

Tiap kondisi bernilai sama. Trigger yang terpenuhi dihitung penuh, yang sedang ditunggu dihitung sesuai kedekatannya, yang belum gilirannya nol. Kondisi yang harus aktif dihitung penuh selama aktif, dan sesuai kedekatannya selama tidak,
tanpa menunggu giliran. Angka 100 hanya untuk semua kondisi terpenuhi; selain itu paling tinggi 99.

**Contoh:** Merah A dengan 2 dari 4 kondisi terpenuhi dan EDGE Stochastic lebih dekat daripada 32% waktu: (1 + 1 + 0,32 + 0) / 4 = **58**. Contoh A B C D di atas saat ditunggu, dengan Funding lebih dekat daripada 38% waktu: (1 + 1 + 1 + 0,38) / 4 = **85**.
Strategi yang semua kondisinya harus aktif (belum ada yang dipakai) memakai rata-rata semua kondisinya. Sinyalnya hanya di candle pertama saat semuanya aktif; sesudah itu score-nya tetap 100 dan halaman menulis "Signal already given".

Score hanya ukuran kedekatan. Score 90 bukan berarti peluang untung 90%. Grafik "Score, last 24 hours" menghitungnya setiap 15 menit, masing-masing dari data yang sudah ada saat itu saja. Garisnya berwarna menurut nilainya:
hitam di bawah 30, merah 30 sampai 50, kuning 50 sampai 75, hijau dari 75.

## 5. Sinyal, stop, target

- **Beli** di harga buka candle 5 menit sesudah candle sinyalnya.
- **Stop** di harga terendah sejak trigger pertama (untuk Merah: titik merah pertama). Kalau jaraknya kurang dari 1%, dipasang di 1%. Kalau lebih dari 2%, sinyalnya tidak diambil.
- Stop hanya berlaku saat **candle 1 jam tutup** di bawahnya, jadi ruginya bisa lebih dari 1R.
- **Stop darurat** (keputusan user 2026-12-27) dipasang di 2 kali jarak stop dan berlaku begitu harga menyentuhnya. Di data HYPE 2025 dan 2026 rugi terburuk mengecil dari −4,61R menjadi sekitar −2,2R.
- **Target** berlaku begitu tersentuh. Lewat **batas waktu**, trade ditutup di harga tutup candle itu.
- **Kapan diberitahukan.** Harga yang tersentuh di candle yang masih berjalan langsung dicatat kalau hasilnya tidak bisa berubah lagi: stop darurat Merah, stop loss strategi AI, dan batas waktu. Target dicatat saat candle 5 menitnya tutup (paling lama 5 menit kemudian), karena di candle yang sama stop masih bisa kena dan stop dihitung lebih dulu.
- Kalau dalam satu candle dua harga sama-sama tersentuh, yang lebih buruk yang dihitung. Kalau candle dibuka melewati harga stop darurat, dipakai harga bukanya.

## 6. Uang simulasi (Paper)

- **Risk** = persen dari saldo awal, tidak membesar saat saldo tumbuh.
- **Ukuran** = risk / (jarak stop x 1,75), paling besar leverage maksimal x saldo awal. Angka 1,75 karena rugi rata-rata strategi ini sekitar 1,75R (`HYPEUSDT_STRATEGIES.md` 8.7). **Contoh:** saldo $1.000, risk 2%, stop 1%:
  20 / (0,01 x 1,75) = **$1.143**, atau 1,1x. Kalau leverage menahan ukurannya, risk yang ditulis ikut turun: ukuran $1.000 dengan stop 1% berisiko 1.000 x 0,01 x 1,75 = $17,50, bukan angka dari setelan.
- **Paling banyak 6 trade terbuka** sekaligus sejak 31 Desember 2026 (keputusan user; sebelumnya 3). Dengan 15 baris strategi AI, batas 3 akan melewatkan 16 sampai 29% sinyal dalam 12 bulan terakhir, batas 6 hanya 3 sampai 5%.
- **Leverage ("1.1x")** sebuah trade adalah ukuran dibagi saldo saat trade itu dibuka. Mengubah saldo sesudahnya tidak mengubah angka trade lama.
- **Result** = perubahan harga dikurangi biaya 0,2% (0,1% saat beli, 0,1% saat jual). **In R** = result dibagi jarak stop (untuk strategi AI: jarak stop ditambah biaya 0,2%, lihat bagian 9). **Contoh:** beli 100, stop 99, target 106 tersentuh: 6% − 0,2% = +5,8%, atau +5,8R, atau $66 untuk ukuran $1.143.
- **Tidak dibeli** kalau, diperiksa berurutan: stop terlalu jauh, terbaca lebih dari 10 menit sesudah candle-nya, sakelar "Trade" barisnya mati (atau strateginya disetel "Signals only" di Trading settings; itu hal yang sama), arah strateginya dijeda, strategi itu masih punya trade di koin yang sama saat candle sinyalnya tutup (juga kalau trade itu berakhir sebelum sinyalnya sempat dibaca), AI pembuatnya hanya mau satu trade per koin dan strategi lainnya sudah masuk di koin itu, jumlah trade terbuka penuh, atau rugi hari itu (WIB)
  sudah mencapai batas. Batas rugi harian diperiksa lagi saat entry: kalau beberapa trade kena stop di antara sinyal dan entry sampai batasnya tercapai, trade baru tidak dibuka. Jarak stop diperiksa lagi di harga belinya; kalau di situ lebih dari 2%, trade juga tidak diambil. Strategi yang dicabut sebelum sempat dibeli ditulis "setup taken off". Sinyal yang candle-nya dikoreksi sebelum entry sampai sinyalnya hilang ditulis "taken back" dan tidak dibeli. Koin yang tidak ditransaksikan siapa pun selama satu candle strateginya sesudah sinyal (10 menit untuk Merah) ditulis "no price" dan tidak dibeli lagi, sama seperti hitungan masa lalunya. Itu hanya ditulis kalau mesinnya memang terus membaca koin itu; kalau candle-nya sendiri berhenti datang, alasannya "no price of its entry could be read". **Setiap alasan tersimpan, terlihat lewat "Show skipped", dan dikirim ke Telegram** (keputusan user 2026-12-31).
  Satu strategi AI hanya memegang satu trade di satu koin, juga kalau versinya sudah berganti.
- **Sakelar.** Kolom "Trade" mematikan satu baris; "Pause trades" di kanan atas mematikan semua strategi long, semua strategi short, atau keduanya. Selama mati, sinyalnya tetap dihitung, disimpan dan dikirim ke Telegram, tetapi tidak ada trade yang dibuka, dan sinyal yang terlewat tidak dibeli belakangan: yang diambil adalah sinyal berikutnya sesudah
  dinyalakan lagi. Trade yang sudah terbuka tetap memakai stop, target dan batas waktunya. Kalau sakelarnya dimatikan sesudah sinyal tetapi sebelum entry-nya terbaca (untuk strategi AI bisa 5 menit), trade-nya tidak dibuka dan alasannya diberitahukan. Kalau sebuah strategi dipantau di beberapa koin, sakelarnya berlaku untuk koin di baris itu saja.
- **If all stops hit** menjumlah risk semua trade yang terbuka: rugi yang biasa terjadi saat stop kena, bukan jarak ke garis stop (Merah 1,75 x jarak stop karena menunggu candle 1 jam ditutup; strategi AI jarak stop ditambah biaya 0,2%). Merah A, C dan E sering membeli di candle yang sama, jadi angka ini bisa beberapa kali risk satu trade.
- **Belum dihitung:** biaya pendanaan (funding) dan selisih harga saat order terisi.

**Stop dan target yang digeser user** (UD1179, 2 Januari 2027). Di tab Trades, label *Stop loss* dan *Take profit* di kanan chart bisa digeser atau diklik untuk mengetik harga. Baru berlaku sesudah Save.

- **Mulai berlaku** di candle 5 menit berikutnya, tidak pernah untuk harga sebelum itu. **Contoh:** disimpan pukul 10.07, berlaku mulai candle 10.10. Kalau stop lama tersentuh pukul 10.08, trade-nya tetap berakhir di stop lama.
- **Yang ditolak:** stop atau target yang sudah dilewati harga sekarang, dan stop di luar stop darurat (Merah), karena stop darurat tidak ikut bergeser. Level yang tidak diubah tidak diperiksa.
- **Cara stop kena tetap sama:** strategi AI dan RP saat harga menyentuhnya, Merah saat candle 1 jam ditutup melewatinya.
- **Risk** sesudah digeser = rugi di stop yang baru, dengan ukuran yang sama. **Contoh:** beli 100, stop 99, risk $20; stop digeser ke 97: risk $60. Stop di atas harga beli: $0.
- **In R** tetap dibagi jarak stop menurut aturannya, supaya satu trade yang digeser masih bisa dibandingkan dengan yang lain.
- **"adjusted"** tertulis di sebuah trade hanya selama stop atau targetnya berbeda dari aturannya. Dikembalikan (*Back to the rule*) berarti labelnya hilang, dan trade itu tidak dihitung sebagai digeser. Satu pengecualian: kalau selagi digeser menurut aturannya trade itu sudah berakhir, ia tetap disebut adjusted, karena Original sudah selesai dan trade ini belum.
- **Catatan trade menyimpan stop dan target menurut aturan.** Geserannya disimpan terpisah (`edge_bff.strategy_moves`), jadi yang asli tidak pernah tertimpa.

## 7. Against the backtest

Baris atas adalah trade Paper sejak mesin menyala; baris abu-abu adalah hasil di `HYPEUSDT_STRATEGIES.md` 8.1 (2025 dan 2026, KuCoin, tanpa stop darurat). Win rate = persen trade yang untung; expectancy = rata-rata hasil per trade dalam R; profit factor = total untung dibagi
total rugi. Trade yang stop atau targetnya digeser user dihitung di sini menurut aturannya (sisi Original di bagian 10), karena di backtest tidak ada yang digeser. Di bawah 30 trade belum bisa dinilai, dan hasil ke depan biasanya lebih rendah daripada backtest karena setelannya dipilih di data yang sama.

## 8. Kalau data berubah atau mesin berhenti

- TradingView kadang memperbaiki candle lama. Sinyal yang sudah tersimpan **tidak ditulis ulang**: barisnya tetap, trade-nya tetap diikuti dari harganya sendiri, dan selisihnya ditandai.
- Candle terakhir lebih tua dari 15 menit: halaman menulis "Stopped" dan Telegram diberi tahu sekali, lalu sekali lagi saat mesin jalan kembali. Umur candle dibaca dari database, jadi tetap diberi tahu walau EDGE atau mesinnya baru dinyalakan ulang.
- **Pesan sinyal.** Setiap sinyal jadi satu pesan, dikirim beberapa detik sesudah harga entry-nya ada: untuk Merah harga buka candle berikutnya, untuk strategi AI harga buka candle yang mulai 5 menit sesudah candle sinyalnya tutup. Isinya apa yang dilakukan Paper: harga dan jam masuk, stop, target, ukuran, risiko dan batas waktunya, atau alasan tidak membeli
  (misalnya "Paper did not buy at 74.30: the stop at 72.64 is 2.2% away, over the 2% limit."). Strategi yang memberi sinyal di candle yang sama dan masuk di saat yang sama digabung dalam satu pesan, masing-masing dengan harga masuknya sendiri kalau berbeda. Sinyal yang tidak dibeli tidak menunggu strategi AI yang baru masuk 5 menit kemudian: alasannya dikirim saat itu juga. Kalau satu menit kemudian harganya belum ada, sinyalnya diberitahukan dulu, dan pesan dengan harganya menyusul.
  Sinyal yang stopnya sudah terlalu jauh saat candle sinyal tutup, atau baru terbaca 10 menit sesudahnya, diberitahukan saat itu juga dengan alasannya. Untuk strategi short, pesannya menulis "sell short signal" dan "sold short".
- **Entry yang baru terbaca terlambat bukan trade.** Kalau mesinnya mati saat candle entry dibuka dan baru kembali lebih dari 10 menit sesudahnya, Paper tidak membelinya, karena Anda juga tidak mungkin ikut masuk di harga itu. Pesannya menyebut harga dan jam entry yang terlewat.
- **Telegram yang sedang gagal** dicoba lagi sampai pesannya berumur satu jam. Kalau tetap tidak terkirim, halaman menulis berapa pesan yang tidak sampai dalam 24 jam terakhir ("2 messages not sent").
- Pesan Telegram dikirim ke satu chat: chat yang disambungkan dari Trading settings halaman ini. Kalau belum ada chat yang tersambung, atau botnya diblokir, halaman menampilkan "Link Telegram" di bagian atas. Pesan yang lahir selama itu tidak dikirim belakangan; sinyalnya sendiri tetap tersimpan dan terlihat di halaman.
- **EDGE sendiri yang mati.** Selama mati tidak ada yang bisa memberi tahu. Begitu kembali, kalau yang terlewat lebih dari 15 menit, satu pesan "Strategy Monitor was away" menyebut dari jam berapa sampai jam berapa. Sinyal selama itu tidak dibeli; stop dan target trade yang terbuka dikejar saat itu juga.
- Mesin atau sumber candle langsung tidak menjawab, tetapi candle terakhir belum setua itu: halaman menulis "Waiting", bukan "Live".
- **Baris yang tidak bisa dinilai.** Kalau mesin tidak bisa menilai sebuah baris, misalnya candle 4 jam koinnya belum lengkap, barisnya tetap tampil dengan angka terakhir paling lama 5 menit. Sesudah itu barisnya hilang dari tabel sampai bisa dinilai lagi, dan tanda "Waiting" menyebut baris mana (misalnya "Pantulan funding on ETH cannot be read right now").
- **Trade terbuka yang tidak bisa diikuti** selama 15 menit diberitahukan di Telegram. Kalau sudah bisa diikuti lagi lalu putus lagi, pesannya dikirim lagi.
- Candle yang sudah dibaca tidak pernah mundur. Kalau sumber candle langsung mati, mesin memakai candle dari berkas terbit begitu ada yang lebih baru.
- Strategi yang butuh lebih banyak candle daripada yang selalu tersedia (28 hari di awal bulan), misalnya EMA 200 di 4 jam, ditolak saat mesin menyala, dengan alasannya.
- Aturan strategi yang berubah di antara sinyal dan belinya: sinyal lama tidak dibeli dengan aturan baru.
- Strategi yang baru ditambahkan atau naik versi mulai dihitung sejak saat itu. Sinyal sebelumnya tidak ditulis sebagai "seen late".
- Sesudah berhenti berhari-hari, semua sinyal selama berhenti tetap ditulis, sebagai "seen late" (tidak dibeli).
- Setelan strategi (risk, leverage, sakelar) tetap tersimpan selama mesinnya diam, juga kalau setelan strategi lain diubah saat itu.
- Mesin tidak menyimpan apa pun. Saat menyala lagi, semuanya dihitung ulang dari candle dan hasilnya sama.

## 9. Strategi dari AI Trader

Keputusan user 2026-12-31 (UD1120): strategi yang dibuat para AI Trader bisa ditaruh di tabel Setups, satu per satu, dipilih oleh user dan dimasukkan oleh agen AI atas permintaan user (prosedurnya di `apps/strategy-worker/README.md`). Tombol "+ Setups" di halaman sudah dibuat tetapi belum dibuka: itu fase berikutnya (keputusan user 2026-12-31). Sesudah masuk tabel, strategi itu diperlakukan seperti Merah:
sinyalnya dikabari ke Telegram dan dibuka sebagai trade Paper di akun Setups. Akun AI Trader-nya sendiri tidak disentuh.

**Yang berbeda dari Merah**

| | Merah | Strategi AI |
|---|---|---|
| Candle | 5 menit dan 1 jam | 15 menit, 1 jam atau 4 jam, menurut strateginya |
| Arah | long | long atau short |
| Beli atau jual | harga buka candle 5 menit berikutnya | harga buka candle 5 menit pertama yang mulai **5 menit sesudah** candle sinyalnya tutup |
| Stop | menunggu candle 1 jam tutup, ditambah stop darurat | langsung berlaku begitu harga menyentuhnya; tidak perlu stop darurat |
| Jarak stop dan target | dari titik terendah, 1% sampai 2% | kelipatan ATR (rata-rata lebar gerak satu candle), dihitung dari harga masuk |
| Ukuran | risk / (jarak stop x 1,75) | risk / (jarak stop + biaya 0,2%), karena stopnya tidak menunggu |
| 1R | jarak stop | jarak stop + biaya 0,2%, sama dengan cara AI-nya dan angka masa lalunya. Trade yang kena stop persis −1R |
| Risk awal | dari `setups.json` | pilihan AI-nya sendiri, juga kalau berbeda per koin; 2% kalau AI-nya tidak menyebut |

**Risk per koin.** Sebagian AI memasang risk berbeda di koin tertentu. **Contoh:** "Pantulan funding" 2%, tetapi 2,5% di BTC dan ETH. Di Trading settings angka 2 bisa diubah, dan di bawah namanya tertulis "2.5% on ETH, BTC". Koin itu ikut berubah dengan perbandingan yang sama: kalau diisi 1, BTC dan ETH menjadi 1,25%.

**Satu trade per AI per koin.** Sebagian aturan AI berbunyi "jangan masuk selama saya punya trade apa pun di koin ini". Paper mengikutinya. **Contoh:** "Short menyerah" (long) dan "Long terjebak" (short) sama-sama milik Claude 7 dan sama-sama di ETH; yang datang kedua dilewati dengan alasannya. Aturan yang tidak menyebutnya tetap satu trade per strategi per koin.

**Versi dikunci.** Yang masuk tabel adalah satu versi. Kalau AI menulis versi baru, baris di Setups tetap memakai versi lama sampai user mengubahnya. Untuk memakai versi baru: minta strateginya dikeluarkan, lalu ditambahkan lagi.

**Kondisi yang digabung.** Sebagian strategi AI meminta beberapa hal terjadi di **satu candle yang sama**, dalam beberapa candle terakhir, lalu disusul pemicunya. Di tabel, kondisi seperti itu digambar sebagai satu kotak bersambung, dan di daftar bawah diberi judul "On one candle, in the last 6". Langkah yang hanya punya satu kondisi berjudul "In the last 6 candles". Kalau ada dua langkah berurutan, keduanya digambar terpisah, sebab yang kedua harus terjadi di candle sesudah yang pertama.
Selebihnya "Active at the signal": harus benar bersama-sama saat candle tutup. Sinyal hanya di candle pertama saat semuanya benar. Kalau sebuah syarat membaca koin lain atau timeframe lain yang candle-nya tutup di saat yang sama, sinyalnya baru dinilai sesudah candle itu juga ada, berapa lama pun terlambatnya. Mesin tidak pernah memakai candle yang lebih lama sebagai gantinya. **Contoh:** jam 12:00 UTC candle BTC 4 jam belum datang; "RP Saat BTC Kuat"
belum dinilai untuk jam itu. Kalau sesudah 10 menit belum juga datang, barisnya ditulis tidak bisa dinilai, beserta candle mana yang ditunggu.

**How near dan Score** dihitung dengan cara yang sama seperti bagian 3 dan 4: dibandingkan dengan 30 hari terakhir koin itu sendiri. Di antara dua penutupan candle, baris menunjukkan keadaan seandainya candle yang sedang berjalan tutup di harga sekarang. Syarat yang saat ini benar tetapi candle-nya belum tutup diberi tanda ✓ di
sebelah angkanya dan bernilai 99%, bukan 100%: ia masih bisa batal. Kalau semua syarat benar di candle yang masih berjalan, tertulis **"All on this candle, if it closes so"**: sinyal baru keluar kalau candle itu tutup seperti itu. **"Signal already given"** hanya ditulis kalau sinyalnya memang sudah keluar di penutupan sebelumnya.

**Cara membaca Now dan Needs.** Syarat "naik lewat" atau "turun lewat" yang angkanya sudah di sisi seberang ditulis **"down through 60"**: RSI 58 sudah di bawah 60, tetapi harus turun *melewati* 60 lagi. Peringkat yang nyaris masuk ditulis dengan satu desimal ("top 5.2%", butuh "top 5%"), dan yang tepat di batas ditulis "just outside". Syarat "dalam 7 candle terakhir"
menulis berapa candle yang lalu ia benar; "this candle" hanya untuk candle yang sedang berjalan. Di kolom Waiting, kejadian yang boleh terpisah beberapa candle ditulis "3 within 7 candles". Di chart, angka tiap langkah berdiri di candle saat syaratnya benar. Chart sebuah trade selalu menggambar pilihan yang dulu memberi sinyal, misalnya likuidasi long, juga kalau sekarang likuidasi short yang lebih dekat.

**Angka masa lalu** ("On past candles") dihitung EDGE sendiri di data koin itu, sesudah biaya 0,1% per sisi, bukan angka yang dilaporkan AI. Dihitung seperti Paper: satu trade per koin pada satu waktu, jadi sinyal yang datang saat trade sebelumnya masih terbuka tidak ikut dihitung.
("Pantulan funding" baru dihitung begitu sejak 31 Desember 2026; sebelumnya angkanya memuat trade yang tumpang tindih.) Trade sejak 1 November 2026 diikuti per candle 5 menit, persis seperti Paper. Yang lebih lama masuk di harga buka candle berikutnya dari strateginya, yaitu harga saat sinyalnya tutup, dan diikuti per candle strateginya (15 menit, 1 jam atau 4 jam):
selisih harga masuknya biasanya sekitar 0,2%.

- **Trades, Won, Avg win, Avg loss**: jumlah trade, persen yang untung, rata-rata untung dan rata-rata rugi dalam persen harga.
- **Win / loss**: rata-rata untung dibagi rata-rata rugi. **Contoh:** untung rata-rata 10,2%, rugi rata-rata 3,1%: 10,2 / 3,1 = 3,3x.
- **A trade** (expectancy): rata-rata hasil satu trade. **95% range**: kisaran yang masuk akal untuk rata-rata itu dari jumlah trade yang ada (rentang kepercayaan 95%, memakai distribusi t). Butuh paling sedikit 5 trade.
- **Profit factor**: total untung dibagi total rugi.
- **Passes**: *Strong* = seluruh 95% range di atas 0. *Enough* = aturan 20/80 dari user: rata-ratanya di atas 0, dan paling sedikit 80% dari rentang 90%-nya di atas 0 (tanpa syarat profit factor sejak 2027-01-01). *No* = tidak memenuhi. *Too few* = kurang dari 5 trade, tidak bisa dinilai dan tidak bisa dipilih.

Angka ini dari masa lalu yang juga dilihat AI saat menyusun strateginya, jadi hasil ke depan biasanya lebih rendah. Angkanya disimpan saat strategi ditambahkan dan tidak berubah sendiri; hasil sejak itu terlihat di tab Trades, "Against the backtest".

### Strategi dari riset pribadi (RP)

Sejak 2027-01-01 (UD1170; user: "ini akanmenjadi strategi yang akan di tambahkan di bagian setups") Setups juga memuat strategi dari riset user sendiri, sepuluh yang pertama untuk HYPE. Aturannya tersimpan di `scripts/strategy/rules`, satu berkas per strategi. Mesin, cara menghitung masa lalu, stop, target, dan Paper-nya sama
dengan strategi AI di atas. Bedanya: di kartunya tertulis "Private research, version 1" tanpa logo AI, di sampingnya keterangan seperti "Unproven, judged from 1 Jan 2027", risk awalnya 1%, dan tiap strategi memegang satu trade sendiri di HYPE, jadi beberapa bisa terbuka bersamaan (batas 6 trade tetap berlaku). Pilihan "Private research" di
daftar strategi menampilkan semuanya.

**Pemicu dan penyaring.** Sebagian aturan ini membedakan dua hal. *Pemicu* adalah kejadiannya; *penyaring* hanya harus benar di candle yang sama. Sinyal keluar di candle saat pemicunya **mulai** benar, kalau saat itu semua penyaringnya benar. Kalau penyaringnya baru benar belakangan, tidak ada sinyal. **Contoh** (angka contoh): "RP Panik Sesaat"
butuh harga di bawah pita bawah Keltner, RSI di bawah 40, dan likuidasi besar sebagai pemicu, lalu EDGE Stochastic di bawah −60 sebagai penyaring. Jam 10:00 ketiga pemicu benar tetapi Stochastic masih −55: tidak ada sinyal. Jam 11:00 Stochastic turun ke −62 dan pemicunya masih benar: tetap tidak ada sinyal, karena pemicunya sudah lewat. Tabel
menulis **"Trigger passed, waits for a new one"**, di daftar syaratnya tertulis "Passed", dan kedekatannya dihitung 50%, sebab pemicunya harus berhenti dulu lalu mulai lagi. Kalau pemicu itu tadi sudah memberi sinyal, tabel menulis **"Signal already given, waits for a new trigger"**. Kalau sebuah strategi punya pemicu tanpa langkah sebelumnya, pemicunya berdiri di bawah judul "Begin together on the candle of the signal", dan penyaringnya di bawah "Active at the signal".

**Angka yang hilang.** Kalau angka sebuah syarat tidak ada di satu candle, tidak ada yang tahu apakah aturannya sudah benar sejak candle itu. Candle sesudahnya karena itu tidak memberi sinyal: lebih baik tidak masuk daripada masuk satu candle terlambat. Ini berlaku untuk semua strategi tambahan di Setups. Di tabel angkanya ditulis "no reading" sejak
5 menit sesudah candle tutup, bukan angka candle sebelumnya, dan sesudah 15 menit Telegram menulis "Futures figures stopped" dengan nama strateginya. Likuidasi satu jam hanya dihitung kalau kedua belas potongan 5 menitnya ada; kalau satu hilang, jam itu dianggap tidak diketahui.

**Candle 5 menit yang hilang dari data terbitan** tetapi pernah tercatat langsung tetap dipakai untuk stop dan target trade yang terbuka.

**Dibandingkan dengan 300 candle.** "In its lowest 50% of the last 300 candles" berarti angka sekarang termasuk separuh terendah dari 300 candle terakhir. Syarat yang tidak menyebut jumlahnya memakai bawaan indikatornya, biasanya 100 candle.

**Angka, bukan ya atau tidak.** Syarat seperti "SMI 1h overbought or oversold" aslinya hanya berbunyi ya atau tidak. Halaman menampilkan angka di baliknya, misalnya Now −32 dan Needs under −40, supaya kedekatannya bisa diukur. Kalau sebuah syarat punya beberapa pilihan (misalnya likuidasi short **atau** long), yang ditampilkan adalah pilihan
yang paling dekat. Sinyalnya sendiri tetap dihitung dari aturan aslinya.

**Kalau mesinnya diam.** Merah dan strategi AI dinilai dua mesin yang berbeda. Kalau salah satu tidak menjawab, baris-barisnya tetap berdiri dengan angka terakhir, halaman menulis "Waiting", dan mesin yang lain jalan terus. Trade yang sedang terbuka ditutup sesudah mesinnya kembali, pada harga dan jam saat stop atau targetnya
sebenarnya tersentuh. Koin yang sepi, misalnya RAY, bisa beberapa menit tanpa satu pun transaksi; itu tidak dihitung sebagai mesin berhenti selama sumbernya masih mengirim data koin itu.

Koin yang dibaca kedua mesin, misalnya HYPE, dihitung terpisah: harganya diambil dari mesin yang masih jalan; kalau hanya satu mesin yang diam, Telegram menyebut strategi mana yang berhenti, dan baru menulis "runs again" kalau mesin itu sendiri sudah kembali. Mesin yang menjawab tetapi belum punya candle koin itu dihitung berdiri di candle terakhir yang pernah dibacanya. Sinyal hanya ditandai "candle dikoreksi" oleh mesin strateginya sendiri, dan candle di chart diambil dari mesin yang masih jalan. Mesin yang lambat menjawab (lebih dari 10 detik) tidak menahan sinyal mesin yang lain; jawabannya dipakai begitu datang.

**Kalau angka futures berhenti datang.** Sebagian strategi AI membaca open interest, funding atau long/short, yang datang dari sumber lain daripada candle. Kalau angka itu tidak datang lagi selama 15 menit, Telegram menyebut koin dan strategi yang terkena, sekali, lalu sekali lagi saat angkanya kembali; halaman menulis "Futures late". Yang diperiksa hanya angka yang dibaca aturan strategi itu sendiri. **Contoh:** kalau long/short ETH berhenti tetapi funding tetap datang, strategi yang hanya membaca funding tidak disebut, karena ia tetap bisa memberi sinyal. "Kembali" baru ditulis kalau ada angka yang lebih baru.
Selama itu strategi tersebut tidak memberi sinyal, sedangkan trade yang terbuka tetap diikuti. Saat candle tutup, mesin menunggu open interest yang belum datang paling lama 150 detik, sesudah sumbernya mencoba sekali lagi di detik ke-130.

**Mengeluarkan strategi** dari tabel tidak menutup trade yang sudah terbuka: stop, target dan batas waktunya tetap jalan. Nama strateginya dan angka harga koinnya tetap tampil di tab Trades.

**Paling banyak 60 baris** strategi AI (satu baris per koin), karena mesin penilainya dipakai bersama semua AI Trader. Lebih dari itu ditolak dengan alasannya.

Strategi yang masuk lewat pesanan yang menunggu harga, atau yang stop dan targetnya mengikuti garis di chart, belum bisa ditaruh di Setups. Alat penambahnya menolak dengan alasannya.

## 10. Tab Stats, Thesis dan Pine

Di kartu chart sebuah strategi ada tab **Chart**, **Thesis**, **Stats** dan **Pine** (UD1177, 2 Januari 2027), di tab Setups untuk strategi yang dipilih dan di tab Trades untuk strategi dari trade yang dipilih. Di Trades, kolom harga Thesis adalah harga trade itu sendiri menurut aturannya; kalau Anda menggesernya, itu ditulis di bawahnya. Di bawah nama strateginya ada satu kalimat tentang strategi itu.

**Stats: satu deret trade.** *Past* adalah trade di candle masa lalu sampai saat Paper mulai memegang strategi itu; *Paper* adalah trade Paper sesudahnya; *All* keduanya bersambung. Trade yang sedang terbuka tepat saat Paper mulai tidak masuk ke mana pun, supaya tidak dihitung dua kali.
Past dihitung sekali untuk tiap versi strategi di tiap koin, lalu disimpan. Paper bertambah sendiri setiap kali sebuah trade selesai. Trade yang masih berjalan tidak masuk hitungan; hasilnya sementara ditulis terpisah.

| Angka | Cara dihitung |
|---|---|
| **Trades, Won** | jumlah trade yang selesai, dan persen yang hasilnya di atas nol sesudah biaya |
| **Avg win, Avg loss** | rata-rata hasil trade yang untung, dan yang rugi, dalam persen |
| **Expectancy** | rata-rata hasil semua trade (sampai 2 Januari 2027 bernama "A trade"). **Contoh:** +3%, −2%, −4%, +1% = −0,5% per trade |
| **Profit factor** | total untung dibagi total rugi. Contoh tadi: 4 / 6 = 0,67 |
| **Deepest fall** | penurunan terdalam garis saldo dari puncaknya |
| **Losing streak** | kalah berturut-turut yang terpanjang |
| **Garis saldo** | seluruh saldo dipakai di tiap trade tanpa leverage dan hasilnya diputar. Trade yang masuk saat trade lain masih terbuka tidak mengubah garis. Cara yang sama dipakai `HYPEUSDT_STRATEGIES.md` 8.1 (Merah A: $100 menjadi $194,02, di sini +94,0%) |
| **Distribution** | berapa trade yang hasilnya jatuh di tiap rentang persen. *To break even* = win rate yang dibutuhkan supaya impas: avg loss / (avg win + avg loss) |
| **Streaks, Months, Exits** | deret menang dan kalah; jumlah hasil per bulan (jam WIB); berapa trade yang berakhir di target, stop, stop darurat dan batas waktu, dengan rata-rata hasilnya |
| **Confidence** | seberapa bisa dipercaya angka-angka itu; lihat di bawah |

**Confidence: seberapa yakin** (UD1179, mockup v19: "confidence CI, profit factor, dan lain-lain", "CI % profit and loss dan CI expectancy"). Trade yang ada ditarik ulang secara acak 2.000 kali, tiap kali sebanyak jumlah trade-nya, dan tiap trade boleh terambil lebih dari sekali. Kurvanya menunjukkan seberapa sering tiap nilai keluar. Trade yang sama selalu memberi kurva yang sama.

- **Rentang 95%** = nilai yang sebenarnya ada di dalamnya sekitar 95 dari 100 kali. Untuk **Expectancy** rumusnya sama dengan rentang 95% strategi AI di halaman ini: rata-rata ± t × simpangan baku / akar jumlah trade. **Contoh:** rata-rata +1,77% dari 31 trade dengan simpangan baku 3,9% = +0,34% sampai +3,21%.
- **Avg win, Avg loss, Won, Profit factor, Deepest fall** memakai hasil tarikan acak, dipotong di kedua ujung. Kalau trade-nya sedikit, potongannya dibuat lebih tipis daripada 2,5% supaya rentangnya cukup lebar: diukur dengan trade buatan, cara biasa hanya benar 88 sampai 92 kali dari 100 pada 10 trade, dan cara ini 93 sampai 97 kali.
- **Chance of profit** = persen tarikan yang rata-ratanya di atas nol.
- **Trades needed** = berapa trade sampai rentang Expectancy tidak lagi menyentuh nol, kalau hasilnya terus seperti sekarang. Strip kalau rata-ratanya rugi.
- **Kalimat di kanan atas** mengikuti rentang Expectancy: seluruhnya di atas nol = "Makes money even at its low end"; menyentuh nol = "may still be luck".
- **Deepest fall** bisa lebih kecil daripada rentangnya: urutan trade yang sebenarnya kebetulan mujur. Rentangnya menunjukkan penurunan yang wajar dari trade yang sama dengan urutan lain.
- **Yang tidak dihitung:** di bawah 10 trade tidak ada kurva; Avg win atau Avg loss dari kurang dari 5 trade ditulis "only 3 won"; kalau semua trade untung atau semua rugi, halaman mengatakannya.
- **Batasnya:** rentang ini hanya menghitung kebetulan, bukan perubahan pasar. Strategi dipilih karena hasil Past-nya bagus, jadi Past cenderung terlalu bagus; Paper lebih jujur.

**Original dan Adjusted** (UD1179: "ada 2 stats, original dan adjusted"). Keduanya hanya berbeda di trade Paper; Past selalu sama.

- **Original** = Paper seandainya tidak ada stop atau target yang digeser. Trade yang digeser tetap diikuti di sampingnya dengan stop dan target aslinya sampai selesai, juga kalau di Paper sudah berakhir.
- **Adjusted** = yang benar-benar terjadi. Saldo Paper memakai yang ini.
- **Sinyal berikutnya ikut dihitung.** Stop yang dilebarkan bisa membuat trade bertahan lebih lama, sehingga Paper melewatkan sinyal berikutnya; menurut aturannya sinyal itu diambil, jadi ia ada di Original. Sebaliknya, stop yang dirapatkan bisa membuat Paper sempat mengambil sinyal yang menurut aturannya dilewati; trade itu hanya ada di Adjusted. Batas jumlah trade dan batas rugi harian juga dihitung sendiri-sendiri.
- **Kalimat di atas tabel:** berapa trade yang berakhir di level yang digeser atau berakhir lain daripada menurut aturannya karena sempat digeser, lalu return Adjusted dikurangi return Original di bagian Paper. **Contoh:** Adjusted +9,9%, Original +9,2%: "+0.7% against the rule". *not over in both yet* = trade yang baru selesai di salah satu sisi, jadi selisihnya masih bisa berubah.

Angka Past bisa sedikit berbeda dari angka di kartu kiri, karena angka di kartu itu dihitung saat strateginya ditaruh di tabel, sedangkan Past dihitung sekali lagi dengan data yang sejak itu bertambah.

**Thesis** hanya ada di strategi riset pribadi (RP). *Why it should work*, *It fails when* dan *Why it goes in* ditulis tangan (`apps/edge-bff/catalog/strategy_thesis.json`). *When it gets out* dibuat dari aturannya sendiri: target dan stop dalam kelipatan "usual hourly move" (ATR 14 di timeframe strateginya), dan batas waktunya. **Contoh:** masuk di 72,14, ATR 0,93, target 3 kali:
72,14 + 2,80 = 74,94. Kolom harganya memakai trade yang sedang terbuka, di stop dan target menurut aturannya walaupun user menggesernya; kalau tidak ada, di mana ketiganya seandainya masuk sekarang. *How often* = persen trade (Past dan Paper) yang berakhir di jalan keluar itu, dengan rata-rata hasilnya.

**Pine** masih kosong untuk semua strategi sampai user memvalidasi strateginya.

## 11. Nilai yang berlaku sekarang

<!-- strategy-live:start -->

Ditulis oleh `scripts/strategy_formulas_doc.py --write` dari kode di repo; jangan diedit dengan tangan.

| Strategi | Versi | Arah | Kondisi (berurutan, kecuali yang `active`) | Standby | Paling lama | Stop | Target | Risk awal Paper |
|---|---|---|---|---|---|---|---|---|
| Merah A | 1 | long | 1. `outside_band` 1h (side below, ma 50, lookback 50, z 2, at_least 2, gap 1); 2. `cross_swing` 5m (side above); 3. `oscillator_level` 5m (tuner 3, side below, level -50); 4. `candle_pattern` 5m (pattern bull_engulfing, same_candle True) | 12 jam | 24 jam | close 1h, 1% sampai 2%, darurat 2R | 4 x ATR 14 (1h) | 2%, 3x |
| Merah C | 1 | long | 1. `outside_band` 1h (side below, ma 26, lookback 50, z 2, at_least 1, gap 1); 2. `cross_swing` 5m (side above); 3. `oscillator_level` 5m (tuner 3, side below, level -50); 4. `candle_pattern` 5m (pattern bull_engulfing, same_candle True) | 24 jam | 48 jam | close 1h, 1% sampai 2%, darurat 2R | 6 x risk | 1%, 3x |
| Merah D | 1 | long | 1. `outside_band` 1h (side below, ma 26, lookback 50, z 2, at_least 1, gap 1); 2. `cross_swing` 5m (side above) atau `divergence` 5m (event bull, early True) lalu `divergence` 5m (event buy_a, same_candle True); 3. `oscillator_level` 5m (tuner 8, side below, level -40); 4. `candle_pattern` 5m (pattern bull_engulfing, same_candle True) | 12 jam | 72 jam | close 1h, 1% sampai 2%, darurat 2R | tidak ada | 1%, 3x |
| Merah E | 1 | long | 1. `outside_band` 1h (side below, ma 26, lookback 100, z 2, at_least 2, gap 1); 2. `cross_swing` 5m (side above); 3. `oscillator_level` 5m (tuner 3, side below, level -50); 4. `candle_pattern` 5m (pattern bull_engulfing, same_candle True) | 12 jam | 48 jam | close 1h, 1% sampai 2%, darurat 2R | 6 x risk | 2%, 3x |

| Ticker yang diawasi | Strategi |
|---|---|
| `CRYPTO:HYPE` | merah_a, merah_c, merah_d, merah_e |

| Jenis kondisi (`src/kinds.ts`) | Isinya |
|---|---|
| `outside_band` | the EDGE Volatile dot outside its band (side below: a red dot under the lower band) |
| `cross_swing` | a close through the last confirmed swing high (above) or low (below) |
| `oscillator_level` | the EDGE Stochastic line (WT1) beyond a level |
| `candle_pattern` | a candle that closes at or beyond the open of the opposite candle before it |
| `divergence` | an EDGE Divergence event: at this candle, or in the last `within_hours` |
| `ema_side` | a close over or under an EMA of its own timeframe |
| `candle_a` | EDGE Price Action: a close beyond Candle A |

| Konstanta (`app/strategy.py`) | Nilai | Arti |
|---|---|---|
| `LATE_SECONDS` | 600 | sinyal yang baru terbaca sesudah sekian detik tidak dibeli |
| `STOPPED_SECONDS` | 900 | candle terakhir setua ini: mesin dianggap berhenti (detik) |
| `FEE_SIDE_PCT` | 0.1 | biaya tiap sisi trade Paper (%) |
| `LOOK_BACK_SECONDS` | 259200 | sinyal yang dibandingkan lagi dengan yang tersimpan (detik) |

| Setelan Paper | Boleh dari | sampai | Awalnya |
|---|---|---|---|
| risk per trade (% saldo awal) | 0.1 | 10 | per strategi |
| leverage maksimal | 1 | 20 | per strategi |
| saldo awal Paper ($) | 10 | 10000000 | 1000 |
| trade terbuka paling banyak | 1 | 20 | 6 |
| berhenti hari itu di rugi (% saldo awal) | 0.5 | 50 | 5 |

| Kode | Sidik jari (md5) |
|---|---|
| `strategy-worker/src` | `f9b362af17ba7282670bb3c56f03ac8b` |
| `setups.json` | `021a0b5989201a38981b7117ec8ad6b7` |
| `app/strategy.py` | `fa02bdc53fb0fd0f52cd3e9f7b238f1d` |
| `asset-indicator-worker/src/setups.ts` | `b8b8902787cd79ab32e5725d5e13ccf6` |
| `app/strategy_added.py+counted.py` | `161ef7cf2bf994e8d3837548f4509ea8` |
| `strategy_monitor/src/report.ts+sure.ts` | `de99ceb4577fe01b6cafab65176d8a01` |

<!-- strategy-live:end -->
