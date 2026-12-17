# Metode fingerprint untuk sinyal pullback (dari user 2026-12-17)

User 2026-12-17: "one thing to note adalah kita harus mengambil semua fingerprint dari signal-signal yang proven
succeed. Perhatikan ini..." (lalu handoff di bawah), dan "Contoh HTMl biasa saya dikasih soal spt terlampir" (dua galeri:
`galeri_batas_cup_harian.html` dan `galeri_batas_cup_1jam.html`, tidak disimpan di Git karena gambarnya dari harga nyata).

## Penerapan ke riset pullback (catatan agent)

- Fingerprint dicatat untuk **semua** sinyal, yang berhasil dan yang gagal: sebuah ciri baru berguna kalau nilainya berbeda
  antara sinyal berhasil dan sinyal gagal (handoff bagian 1 dan 5).
- Satu kejadian = satu tembus Candle A (Alpha Price Action BUY) yang memenuhi definisi pullback; fingerprint dihitung di bar
  itu. Satuan hasil: poin di atas entri acak yang dicocokkan.
- Label hasil (berhasil, gagal, kedaluwarsa) dikunci sebelum ciri mana pun dilihat. Usulan yang menunggu keputusan user ada di
  `README.md`, bagian "Yang dikunci sebelum mengukur".
- Daftar ciri: handoff menyuruh menyalin dari `apps/edge-bff/chartpatterns/src/features.ts`. File itu **tidak ada** di repo
  ini (dicek 2026-12-17 di `main` dan 116 ref remote, serta pencarian kode GitHub). Ditanyakan ke user: file dikirim, atau
  daftar disusun dari bagian 4 dan ditunjukkan dulu.
- Uji kausal (aturan 1): output indikator yang dihitung adalah keluaran `F` di `calc/indicators.ts` (yang juga dibaca
  Screener, Backtest dan gerbang look-ahead), bukan gambar label Terminal yang bisa ditaruh di bar lebih awal. Uji potong-di-t
  tetap dijalankan sendiri untuk riset ini sebelum dipakai.
- Model analisis: handoff menyebut Fable 5.2 high. Ditanyakan ke user apakah langkah analisis dijalankan oleh agen Fable 5.2
  high.

## Format galeri (dari contoh user)

- Satu file HTML berdiri sendiri per timeframe (harian, 1 jam), sekitar 12 gambar JPEG 1280×760 di dalam file.
- Tanpa nama saham, tanggal atau harga. Chart berhenti di candle sinyal (penilai tidak melihat sesudahnya).
- Paragraf pembuka: apa yang ditunjukkan, arti tiap tanda (garis, titik, segitiga candle sinyal), "Bila bukan, tulis
  alasannya".
- Per gambar: judul "n / N · mesin menyebut ini: <jenis>", satu pertanyaan, tombol Ya / Bukan / Ragu (tombol 1, 2, 3), kotak
  catatan, Sebelumnya / Berikutnya (Berikutnya aktif setelah dijawab).
- Jawaban disimpan di browser (localStorage per galeri) dan terisi sendiri sebagai teks `TAG id=Y id=N ...` plus baris
  catatan; tombol "Salin semua jawaban", lalu teks ditempel ke chat.
- Galeri menilai **bentuk/definisi** sinyal, bukan berhasil atau gagal.

## Teks handoff dari user (apa adanya)

### 1. Gambaran besar
- Setiap sinyal (pola chart, atau sinyal indikator seperti "RSI keluar dari oversold") adalah satu **kejadian** pada
  satu bar.
- Pada bar itu dicatat **fingerprint**: ciri-ciri yang sudah diketahui saat itu, tanpa mengintip masa depan.
- Setelah itu, data memberi **label hasil**: berhasil, gagal, atau kedaluwarsa.
- Pertanyaan yang diuji: apakah ada ciri yang nilainya berbeda secara konsisten antara sinyal berhasil dan sinyal
  gagal? Kalau ada, dan tetap berlaku di data yang belum pernah dilihat, ciri itu boleh menjadi tanda kualitas atau
  syarat. Kalau tidak, ciri itu hanya disimpan sebagai fakta.

### 2. Pembagian peran
- **Mata manusia:** menilai apakah sinyal itu memang "benar" secara bentuk atau definisi (galeri Y/N). Ini mengatur
  aturan dan ambang deteksi, bukan menilai berhasil atau gagal. Galeri bentuk dipotong di bar sinyal, supaya penilai
  tidak melihat apa yang terjadi sesudahnya.
- **Data (label otomatis):** menentukan berhasil atau gagal dengan aturan tetap yang ditulis sebelum diukur.
- **AI (model analisis: Fable 5.2 high):** menyusun daftar ciri, mengukur, menguji stabilitas, menulis klaim, dan
  melaporkan apa adanya. AI tidak mengubah aturan sesudah melihat hasil uji akhir.
- **Pemilik produk:** memilih opsi, mengunci daftar klaim, memberi "go uji akhir", dan memutuskan nasib ciri yang
  gagal.

### 3. Aturan tetap
1. **Kausal:** setiap ciri fingerprint hanya memakai data sampai bar sinyal. Titik ayun (pivot) hanya boleh dipakai
   setelah bar konfirmasinya lewat (`knownAt`). Wajib ada uji: fingerprint dari data yang dipotong di t sama dengan
   fingerprint dari data penuh.
2. **Label hasil ditulis dulu, baru diukur:** definisi "berhasil", "gagal", dan "kedaluwarsa" (target, batas
   rugi/invalidation, batas waktu) dikunci sebelum ciri mana pun dilihat. Kalau target dan batal tersentuh di bar
   yang sama, itu ambigu dan diberi aturan tetap, bukan dipilih belakangan.
3. **Data latihan dan periode terkunci:** semua eksplorasi dilakukan di data latihan. Periode uji akhir tidak dibaca
   sampai daftar klaim dikunci, lalu dibaca satu kali. Setelah dibaca, periode itu habis sebagai bukti.
4. **Pembanding:** hasil sinyal dibandingkan dengan **entri acak yang dicocokkan dengan pasar** (waktu dan kondisi
   pasar sebanding), bukan dengan nol. Satuan hasilnya poin di atas pembanding pada beberapa horizon.
5. **Tidak ada ambang dari satu contoh**, dan tidak ada ciri yang dipilih karena "kelihatannya bagus" di beberapa
   gambar.
6. Data pasar asli tidak masuk Git. Database dan snapshot hanya dibaca.

### 4. Isi fingerprint (contoh; sesuaikan per sinyal)
Ciri dikelompokkan per jenis. Semuanya dihitung pada bar sinyal:
- **Bentuk:** panjang (bar), kedalaman atau tinggi dibagi ATR, kemiringan garis, tinggi tiang flag dibagi ATR, jumlah
  sentuhan garis.
- **Volume:** volume bar sinyal dibagi rata-rata 20 bar, dan apakah volume menyusut di dalam pola.
- **Volatilitas dan posisi:** lebar Bollinger (squeeze atau tidak), posisi harga di band, ATR relatif terhadap
  sejarahnya.
- **Tren dan konteks:** tren sebelum sinyal (misalnya kemiringan rata-rata), jarak ke tertinggi atau terendah N bar,
  kondisi IHSG saat itu.
- **Kualitas definisi:** tanda Textbook (memenuhi standar bentuk menurut mata pemilik), tanda lower timeframe.
- **Opsional, belum diuji di chart pattern:** arus broker, konteks timeframe lain.

Catatan: daftar persis yang dipakai mesin chart pattern ada di `apps/edge-bff/chartpatterns/src/features.ts`.
Profil 33 sel adalah gabungan kelompok ciri ini. Salin dari sana, jangan dari handoff ini.

### 5. Prosedur pengukuran (di data latihan)
1. **Kumpulkan kejadian:** semua sinyal terkonfirmasi, dengan fingerprint dan label hasilnya. Buang duplikat
   (satu gerakan, satu sinyal).
2. **Kelompokkan nilai ciri:** bagi tiap ciri ke beberapa kelompok, misalnya kuantil atau ambang yang bermakna. Satu
   kelompok harus punya sampel cukup; kelompok kecil ditandai "tidak terbaca".
3. **Ukur per kelompok:**
   - proporsi berhasil dibanding gagal;
   - imbal hasil di atas pembanding pada beberapa horizon;
   - jumlah sampel.
4. **Uji stabilitas.** Sebuah ciri baru dianggap memisahkan kalau arah efeknya sama di:
   - tiap tahun atau sub-periode;
   - tiap timeframe yang relevan (1D, 4h, 1h);
   - sisi naik dan sisi turun (cermin);
   - saham likuid dan kurang likuid.
   Ciri yang efeknya berganti arah antar-periode dianggap kebetulan.
5. **Waspadai terlalu banyak percobaan:** makin banyak ciri dan kelompok yang dicoba, makin besar peluang ada yang
   "lolos" karena kebetulan. Catat berapa ciri yang dicoba. Hanya ciri yang efeknya besar dan stabil yang dibawa ke
   klaim.
6. **Putaran tuning:** ciri yang lolos boleh diusulkan sebagai tanda kualitas, ditanyakan ke pemilik dengan konteks
   dan angka. Satu putaran tuning saja sebelum uji akhir; semua di data latihan.

### 6. Mengunci klaim dan uji akhir
- Tulis daftar klaim yang bisa digugurkan. Contohnya "sinyal X dengan ciri Y mengungguli pembanding sebesar ≥ Z
  poin pada horizon H". Tulis juga ambang lulus dan ukuran sampel minimum. Simpan sebagai file JSON klaim.
- Pemilik memilih panjang daftar dan memberi "go uji akhir". Uji dijalankan satu kali di periode terkunci.
- Laporkan setiap klaim apa adanya: berlaku, gagal, atau tidak terbaca (sampel kurang).
- Ciri yang gagal di uji akhir **tidak** dijadikan skor atau syarat. Pemilik boleh memilih menyimpannya sebagai
  fakta netral di keluaran (seperti CP49 "Simpan sebagai fakta").

### 7. Pelajaran dari chart pattern
- Profil 33 sel dan indikator harga/volume (termasuk Bollinger) tidak memisahkan pola berhasil dari yang gagal di
  data latihan.
- "Volume mengering" sempat lolos di putaran tuning, tetapi gagal di uji akhir (klaim K4). Kesimpulan: lolos di
  data latihan belum bukti.
- Tanda Textbook tidak menaikkan hasil secara stabil, jadi ia tetap standar bentuk, bukan skor.
- Yang terbukti hanya fakta **per jenis sinyal** terhadap pembanding. Contohnya support breakdown +4,9/+6,1/+2,2
  poin; semua pola +1,8/+2,7/+1,2. Jenis-jenis ini justru lahir dari koreksi mata pemilik di galeri.
- Akibatnya produk tidak punya skor per pola. Yang tampil hanya jenis pola, tanda Textbook sebagai standar bentuk,
  dan semua nama ditulis "Potential ...".

### 8. Hasil yang diharapkan per sinyal
1. Definisi label hasil (dikunci).
2. Daftar ciri fingerprint beserta uji kausalitasnya.
3. Tabel per ciri dan kelompok: sampel, proporsi berhasil, imbal hasil di atas pembanding, dan stabilitas.
4. Usulan ciri yang layak (dengan konteks) dan keputusan pemilik.
5. File klaim yang dikunci.
6. Laporan uji akhir.
7. Keputusan akhir: skor, syarat, fakta netral, atau dibuang.
