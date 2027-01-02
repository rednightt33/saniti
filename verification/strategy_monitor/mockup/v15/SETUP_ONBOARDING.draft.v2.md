# Onboarding setup: dari ide strategi sampai berdiri di tabel Setups dengan benar

> **Draf versi 2, 3 Januari 2027** (versi 1: 2 Januari; ditambah: peta berkas, Stats, Thesis, Confidence, stop yang digeser, M2080, M2090, M2091). Kalau disetujui, berkas ini pindah ke folder utama sebagai `SETUP_ONBOARDING.md` dan disebut di `AGENTS.md`.

Referensi untuk AI yang akan memasukkan, mengubah, atau memeriksa sebuah strategi di Strategy Monitor → Setups. **Bukan SOP:** urutan langkah dan perintahnya ada di `apps/strategy-worker/README.md` ("A setup").
Dokumen ini berisi hal yang tidak terlihat dari perintah itu: apa yang harus ada dulu, apa yang jangan dilakukan, kesalahan yang sudah pernah terjadi, dan cara tahu bahwa hasilnya benar-benar jadi.

Permintaan user 2027-01-02: "dokumen onboarding set up yang bisa dijadikan reference (bukan SOP), known error about it. Goal: jika di baca AI lain maka setups bisa onboard as smooth as possible. Needs and avoids, slop, hal2 yang perlu
diperhatikan dan can cause error."

**Cara memakai.** Baca bagian 1 sampai 3 sebelum menulis satu aturan pun. Buka bagian 4 saat mengerjakan hal yang disebut di judulnya. Cocokkan bagian 5 dan 6 sebelum bilang selesai. Kata `M2060` dan sejenisnya adalah nomor kejadian di
`ERRORS_AND_SOLUTIONS.md`, tempat cerita lengkap dan buktinya.

## 1. Gambaran besar

```
 aturan (syarat, koin, timeframe, stop, target, batas waktu)
      |
      v
 mesin penilai ── membaca candle + data futures ──> nilai tiap syarat, di setiap candle tutup
      |
      | semua syarat benar untuk pertama kali
      v
 SINYAL (disimpan sekali, tidak pernah ditulis ulang)
      |
      | 5 menit kemudian, di harga buka candle 5 menit berikutnya; Merah: langsung di candle berikutnya
      v
 TRADE PAPER ── stop, target, batas waktu dikunci saat masuk ──> hasil
```

| Jenis | Kode | Mesin | Datanya | Aturannya tersimpan di |
|---|---|---|---|---|
| Merah | `merah_` | `strategy-worker` | harga saja | `apps/strategy-worker/setups.json` |
| Riset pribadi | `rp_` | `asset-indicator-worker` | harga, indikator, futures | `scripts/strategy/rules/rp_<n>.json`, lalu tabel `edge_bff.strategy_added` |
| AI Trader | `ai_` | `asset-indicator-worker` | harga, indikator, futures | strategi milik AI-nya, lalu tabel yang sama |

Yang memutuskan membeli atau melewati sinyal adalah `edge-bff` (`app/strategy.py`), bukan mesin penilai.

**Peta berkas: satu setup baru menyentuh apa saja**

| Yang ditulis | Di mana | Kalau terlupa |
|---|---|---|
| Aturannya | `setups.json` (Merah) atau `scripts/strategy/rules/rp_<n>.json` | Tidak ada setup |
| Satu kalimat definisi | `apps/edge-bff/catalog/strategy_about.json`; strategi AI memakai kunci `ai:<nama dari AI-nya>` supaya versi baru tetap memakainya | Kosong di bawah nama strategi |
| Thesis: kenapa harus jalan, kapan gagal, alasan tiap syarat | `apps/edge-bff/catalog/strategy_thesis.json`, hanya riset pribadi (`rp_`) | Tab Thesis tidak muncul |
| Trade masa lalu untuk tab Stats | `edge_bff.strategy_past`; `ADD_OWN` dan `ADD` mengisinya sendiri, Merah lewat `PAST_FILE` | Stats menulis "not counted yet" |
| Kapan keluar (target, stop, batas waktu) | Tidak ditulis di mana pun; halaman membuatnya dari aturan | |

Dua berkas `catalog` ikut kode `edge-bff`, jadi baru terlihat sesudah `edge-bff` dipasang. Aturan `rp_` dan `ai_` adalah data dan tidak perlu pemasangan, kecuali aturannya memakai hal yang belum dikenal mesin.

## 2. Needs: yang harus ada dulu

| Yang dibutuhkan | Kenapa |
|---|---|
| **Aturan yang bisa dijawab ya atau tidak** di setiap candle tutup, tanpa kata "biasanya" atau "kira-kira" | Mesin tidak menebak |
| **Mana yang harus berurutan, mana yang cukup benar saat sinyal, mana yang harus mulai di candle sinyal** | Tiga arti berbeda dengan sinyal yang berbeda (M2055) |
| **Nama indikator persis seperti di katalog EDGE**, dengan output, panjang, dan jendela persentilnya | Persentil bawaan memakai 100 candle untuk sebagian indikator dan 300 untuk yang lain |
| **Koin dan timeframe**, dan bukti diukur di koin itu sendiri | Merah versi awal untung di HYPE dan rugi di sepuluh koin lain |
| **Stop, target, batas waktu, risk** | Stop dan target dalam ATR; batas waktu 1 sampai 720 jam; risk 0,1 sampai 10% |
| **Satu trade per strategi, atau satu trade per AI di koin itu** | Menentukan sinyal mana yang dilewati (M1910) |
| **Daftar trade acuan**: jam masuk, harga, cara keluar | Satu-satunya cara membuktikan aturannya dibaca sama |
| **Sumber harga riset** | Bursa lain memberi sinyal lain. HYPE di EDGE memakai KuCoin sampai 25 September 2026, lalu Binance |
| **Satu kalimat definisi** tanpa istilah indikator | Tampil di bawah nama strategi |
| **Thesis** untuk riset pribadi: alasan ekonominya, kapan gagal, arti tiap syarat | Tab Thesis; ditulis tangan dan dicocokkan dengan aturannya |
| **Pine, atau alasan tidak bisa** | Lihat bagian 7 |
| **Persetujuan user** untuk strategi, koin, dan namanya | Nama paling panjang 18 huruf |

**Batas mesin:** paling banyak 10 syarat (pilihan "atau" ikut dihitung), 60 baris di tabel, dan paling sedikit 5 trade masa lalu. Lebih dari 20 koin yang dibaca perlu diukur memorinya dulu (M1924).

## 3. Avoids: yang jangan dilakukan

- **Jangan mengubah aturan tanpa menaikkan versinya.** Sinyal yang tersimpan menyebut versinya; aturan yang berubah diam-diam membuat riwayatnya bohong.
- **Jangan memakai ulang nomor `rp_`.** Aturan yang berubah mengambil nomor berikutnya.
- **Jangan memasukkan aturan yang memakai hal baru sebelum mesinnya terpasang.** Mesinnya dulu, barisnya kemudian (M2029, M2026).
- **Jangan menulis ulang sinyal yang sudah disimpan**, walaupun candle-nya dikoreksi.
- **Jangan menyamakan "angkanya tidak ada" dengan "syaratnya tidak benar".** Ini sumber kesalahan paling mahal (bagian 4A).
- **Jangan memakai candle lama sebagai pengganti candle yang belum datang.**
- **Jangan menyebut hasil masa lalu sebagai bukti.** Strateginya dipilih sesudah hasil itu terlihat. Di bawah 30 trade Paper, belum bisa dinilai. Sebut juga rentang 95%-nya: kalau ujung bawahnya rugi, bisa jadi hanya kebetulan.
- **Jangan mengembalikan `edge-bff` ke versi lama selama ada trade yang hanya dikenal versi baru.** Stop dan targetnya tidak diawasi siapa pun (M2028).
- **Jangan menambah syarat atau batas yang tidak ada di riset user** tanpa bertanya.
- **Jangan memasang apa pun** tanpa izin user untuk pemasangan itu.

## 4. Kesalahan yang sudah pernah terjadi

### A. Data terlambat, hilang, atau tidak utuh

Akibatnya paling mahal: sinyal yang salah, atau sinyal yang benar tetapi terlambat.

| Gejala | Kenapa terjadi | Yang dipakai sekarang | Catatan |
|---|---|---|---|
| Strategi dinilai dengan candle BTC yang lama | Candle 1 jam dan 4 jam tutup bersamaan, tetapi BTC datang beberapa detik lebih lambat | Tunggu candle yang tutup di saat itu. Sesudah 10 menit barisnya tertulis tidak bisa dinilai | M1909, M2060 |
| Sinyal keluar satu candle terlambat | Candle sebelumnya tidak punya angka, lalu dibaca "belum terpenuhi" | Ada tiga jawaban: benar, tidak, tidak tahu. "Tidak tahu" tidak pernah memulai sinyal | M2032, M2061 |
| Angka likuidasi jam lalu tampil sebagai yang terbaru | Angka terakhir dibawa terus tanpa batas umur | Dibawa paling lama 5 menit sesudah candle tutup, lalu "no reading" | M1897, M2062 |
| Open interest dinilai sebelum utuh | Menunggu lebih singkat daripada percobaan terakhir pengambilnya | Waktu tunggu lebih panjang dari percobaan terakhir sumbernya | M1896 |
| Stop yang tersentuh terlewat | Candle 5 menitnya tidak ada di data terbitan, dan data langsung hanya dipakai untuk yang lebih baru | Lubang di data terbitan diisi candle langsung | M2057 |
| Trade tidak diikuti lagi | Candle masuknya hilang dari terbitan berikutnya | Diikuti dari harga masuk yang tersimpan | M1907 |
| Masa lalu hanya 17 trade, padahal seharusnya 26 | Dihitung saat mesin baru menyala dan belum membaca seluruh sejarah koinnya | Mesin menolak dengan `STARTING`; ulangi semenit kemudian. Cocokkan tanggal mulainya dengan hitungan sebelumnya | M2080 |

**Pertanyaan untuk setup baru:** sumber apa saja yang dibaca, berapa lama tiap sumber boleh terlambat, dan apa yang terlihat di halaman kalau salah satunya tidak datang?

### B. Dari sinyal ke trade

| Gejala | Yang dipakai sekarang | Catatan |
|---|---|---|
| Membeli padahal di-pause, sakelarnya mati, atau batas rugi harian tercapai selama jeda 5 menit | Semua larangan ditanya dua kali: saat sinyal dan saat masuk | M1908, M2056 |
| Membeli padahal posisi sebelumnya masih terbuka saat sinyal | Ditanya keadaan di jam sinyal, bukan di jam sinyalnya dibaca | M2056 |
| Membeli sinyal yang sudah dibatalkan koreksi candle | Ditanya lagi tepat sebelum masuk | M1911 |
| Masuk berjam-jam sesudah sinyal | Lewat 10 menit, atau tidak ada yang memperdagangkan koinnya: dilewati | M1901, M1913 |
| Long dan short dari satu AI di koin yang sama | Aturan "satu per koin" dibaca untuk seluruh strategi AI itu | M1903, M1910 |
| Risk selalu 2%, apa pun pilihan AI-nya | Risk diambil dari aturannya, per koin kalau berbeda | M1920 |
| Stop yang digeser user dinilai untuk harga sebelum digeser | Level baru berlaku mulai candle 5 menit berikutnya; levelnya disimpan dengan jam berlakunya | UD1179 |
| Pemeriksaan baru "boleh masuk atau tidak" hanya membaca trade yang sebenarnya | Dua dunia dihitung: yang terjadi dan yang menurut aturan. Baca lewat `world` (`REAL`, `RULED`), jangan langsung dari tabel | UD1179, `tests/test_strategy_moves.py` |
| Masa lalu dan Paper tidak cocok | Keduanya memakai cara yang sama: biaya, jeda masuk, satu trade per waktu, ukuran R | M1802, M1906, M1919 |

### C. Yang tertulis di halaman dan di Telegram

| Gejala | Yang dipakai sekarang | Catatan |
|---|---|---|
| Dua langkah berurutan digambar sebagai satu candle | Dikelompokkan dari nomor langkah, bukan dari tulisan judulnya | M2022 |
| Syarat "A atau B" menampilkan angka A padahal B yang terpenuhi | Yang ditampilkan dan disimpan adalah pilihan yang benar-benar terpenuhi | M2023, M2053 |
| "Signal already given" sebelum ada sinyal | Hanya ditulis kalau sinyalnya memang pernah keluar | M2024, M2051 |
| Tanda di chart berdiri di candle yang salah | Tanda berdiri di candle saat syaratnya benar | M2052 |
| "top 5%, butuh top 5%" padahal belum masuk | Satu desimal di dekat batas, dan "just outside" | M2054 |
| Syarat "tidak terjadi" tertulis seperti terjadi | Kalimat bentuk negatif dites sendiri | M2025 |
| Sinyal dilewati tanpa alasan | Setiap alasan disimpan dan diberitahukan | M1898 |
| Tulisan yang dibuat untuk long dipakai untuk short | Semua kalimat dites dengan satu short | M1926 |
| "Adjusted" tetap tertulis sesudah stop dikembalikan | Dinilai dari level yang berlaku sekarang, bukan dari pernah atau tidaknya digeser | M2091 |
| Kepala kolom di tab lain hilang sesudah gaya halaman diubah | Nama gaya dicari dulu di seluruh halaman; sesudah mengubah `page.css` semua bagian tes tampilan dijalankan, termasuk AI Trader | M2090 |
| Tab Thesis, Stats, dan kartunya berkata lain tentang strategi yang sama | Angka keluar dan hitungan dibuat dari satu sumber: aturannya dan trade yang tersimpan | KS-21 |

### D. Mesin mati, dua mesin, dan pemasangan

| Gejala | Yang dipakai sekarang | Catatan |
|---|---|---|
| Koin tampak hidup padahal mesinnya mati, karena mesin lain membaca koin yang sama | Kesehatan dihitung per mesin, bukan per koin | M1899, M1917, M1931 |
| Satu aturan rusak menghentikan semua strategi | Setiap aturan, sinyal, dan trade ditangani sendiri | M1914 |
| Mematikan satu sakelar menghapus setelan strategi lain | Setelan strategi yang mesinnya diam tetap disimpan | M1900 |
| Mesin lama melewati bagian aturan yang tidak dikenalnya | Bagian yang tidak dikenal ditolak dengan namanya | M2026, M2029 |
| Salah ketik di berkas aturan diterima diam-diam | Setiap nama dan batas diperiksa; nama yang muncul dua kali ditolak | M2027, M2058 |
| Tes merah karena izin login database | Migrasi yang memberi izin menjalankan tes izinnya | M1884, M1905 |

## 5. Slop: terlihat jadi, tetapi belum

| Kelihatannya | Cara membongkarnya |
|---|---|
| "Sinyalnya sudah sama" karena jumlahnya sama | Bandingkan jam demi jam, bukan jumlahnya |
| "Sudah dites" dengan satu koin, satu arah, satu strategi | Pakai strategi berlangkah, pilihan "atau", short, koin murah di bawah 1 sen, dan nama terpanjang |
| Tes yang lulus juga di kode lama | Jalankan di kode sebelum perbaikan; harus gagal di sana |
| Halaman dicek saat tenang | Lihat juga saat sinyal keluar, sesudah sinyal, trade terbuka, mesin mati, data terlambat |
| Syarat terakhir terpotong, tabel menyentuh tepi | Ukur di lebar 1440, 1152, dan 390 dengan daftar terpanjang (M1895, M2059) |
| Angka masa lalu yang bagus | Buka Stats → Confidence: rentang 95%, peluang untung, dan berapa trade yang dibutuhkan. Lihat juga tiga trade terbaiknya |
| Tampilan dicek dari gambar saja | Jalankan `tests/look/check.mjs`. Di gambar 1440 px rapi, di laptop 1280 dan 1366 px teksnya pernah bertindihan 2 sampai 10 px |
| Alasan di dokumen ditulis dari ingatan | Tunjuk barisnya di kode, lognya, atau datanya |

## 6. Tanda selesai

Setup disebut selesai kalau semuanya terbukti, bukan hanya terpasang:

1. Trade masa lalunya sama dengan daftar acuan: jam masuk, harga masuk, stop, target, cara keluar. Yang berbeda dijelaskan satu per satu.
2. Semua koinnya dinilai, tidak ada yang tertulis "cannot be judged".
3. Penutupan candle sungguhan pertama diamati, termasuk saat koin atau timeframe lain tutup bersamaan.
4. Strategi lain yang sudah ada memberi sinyal yang sama persis seperti sebelumnya.
5. Halaman dilihat di laptop dan HP, dalam keadaan menunggu, sinyal, dan trade terbuka.
6. Definisi satu kalimat dan Thesis-nya (untuk `rp_`) dibaca ulang terhadap aturannya; tab Stats menampilkan jumlah trade Past yang sama dengan hitungan saat strategi dimasukkan.
7. Pine-nya dicocokkan, atau alasan tidak bisanya tertulis.
8. Kriteria berhasil ditulis **sebelum** dipasang, lalu diukur sesudahnya satu per satu (contoh: `verification/strategy_monitor/confidence_install/`).
9. `EXEC.md`, `DATABASE_CHANGELOG.md`, dan dokumen ini diperbarui di pekerjaan yang sama.

## 7. Pine dan TradingView

- **Yang tersedia di TradingView** untuk kontrak Binance: harga, volume, open interest (`_OI`), funding (`_FR`), likuidasi (`_LQBUY`, `_LQSELL`), rasio akun long/short (`_LSR`).
- **Yang tidak tersedia:** beli dan jual agresif. Setup yang membaca L/S Trap atau CVD tidak bisa dibuat Pine-nya dengan hasil yang sama.
- **Funding** di sana adalah yang sedang berjalan; EDGE membaca yang terakhir dibayar.
- **Jam tanpa likuidasi** tidak punya candle di TradingView dan harus dihitung nol.
- **Selisih yang wajar:** EDGE masuk 5 menit sesudah candle tutup, Pine di candle berikutnya. Data EDGE untuk likuidasi 1 jam mulai Januari 2026, di TradingView Mei 2025 untuk HYPE.

## 8. Merawat dokumen ini

Kesalahan baru menambah satu baris di bagian 4 pada pekerjaan yang sama, dengan nomor catatannya. Kesalahan yang terulang untuk kedua kalinya naik ke bagian 3.
