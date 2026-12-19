# Strategi pullback (riset, dimulai 2026-12-17)

**Keputusan user 2026-12-17:** "Ini entirely different ya, dengan strategi-strategi sebelumnya. Jadi melalui chat ini kita
akan build library of signal yang 3 di atas, tadi sudah kita lock." "Timeframe daily perlu dipakai. Jadi nanti arahnya
kita akan buat another page di Edge yang isinya adalah signal-signal yang ke-trigger berdasarkan karakteristik saham
tersebut ... Tapi untuk fase pertama kita akan mencari sebuah baseline case yang mana kalau kita apply di baseline case,
kepada most of the stocks, maka it's work. Untuk seluruh saham pilihan, kita bisa go with IDX 100 ... Silakan kamu tarik
dulu harga-harganya, kemudian indikator-indikator yang relevan, termasuk juga indikator alpha divergence dan alpha price
structure V2 untuk setiap timeframenya."
Sebelumnya (2026-12-17): metode "AI + mata manusia" (handoff EXEC-CHART-PATTERNS) dipakai; strategi buy on pullback di
timeframe lebih kecil (contoh 1 jam), pemicu selalu Alpha Price Action BUY (tembus Candle A), indikator: Alpha Extract,
Alpha Stochastic, Alpha Volatile, Alpha SMA Band.

## Library sinyal (posisi 2026-12-17)

| No | Sinyal | Status | Dokumen |
|---|---|---|---|
| 1 | Teknikal INDY | dikunci, disimpan | `../notes/01_indy_technical.md` |
| 2 | BSPA (Broker Strength × Price Action), K0/K1/K2 | dikunci | `../bspa/RULE.md` |
| 3 | K3 (BSPA buy on pullback) | dikunci | `../bspa/RULE.md` |
| 4 | Pullback teknikal (dokumen ini) | riset fase 1: baseline yang bekerja di sebagian besar saham | ini |

## Fase 1: data

- Saham: **KOMPAS100** (`Stock_List` INDEX:555, 100 anggota per 2026-12-16). Tidak ada indeks bernama IDX100 di
  database; KOMPAS100 satu-satunya indeks 100 saham (bisa diganti). Catatan: daftar anggota saat ini, bukan riwayat
  (bias saham yang bertahan).
- Harga: harian sejak 2018 (`Price_Stock_Indonesia_IDX`), 4 jam sejak 2020 dan 1 jam sejak 2023
  (`price_stock_idx_intraday`); hanya dibaca, tidak masuk Git (`verification/research/pullback/export_prices.py`).
- Indikator dihitung dengan kode Terminal sendiri (`verification/research/pullback/compute_indicators.ts`, setelan
  bawaan): Alpha Price Action BUY dan SELL (Candle 1/A/B, lookback 30, tembus wick), Alpha Extract, Alpha Stochastic,
  Alpha Volatile, Alpha SMA Band, Alpha Divergence, Alpha Price Structure V2, Alpha Bullish Price Structure, Alpha ATR
  Score; per timeframe 1D, 4h, 1h.
- Catatan: "Candle A" di sini adalah definisi Alpha Price Action BUY (bukan "close > high kemarin" yang dipakai BSPA).

## Metode: fingerprint (user 2026-12-17)

User 2026-12-17: "kita harus mengambil semua fingerprint dari signal-signal yang proven succeed. Perhatikan ini..." dan
handoff "Fingerprint, memisahkan sinyal yang berhasil dari yang gagal dengan data", plus dua contoh galeri. Teks lengkap,
format galeri dan catatan penerapan: `METHOD_FINGERPRINT.md`. Alur lengkap dan hasil akhirnya: bagian "Metode langkah demi langkah" dan "Hasil akhir" di bawah.

## Fase 1b: semua indikator EDGE (2026-12-17)

User 2026-12-17: "Kamu juga perlu tarik kayaknya semua indikator yang tersedia di Edge untuk 100 stiker tersebut untuk
semua time frame. Ini seharusnya berguna untuk cari fingerprintnya. Kemudian boleh list down kira-kira metode kita akan
seperti apa. Dan end up-nya akan seperti apa nanti."

- Dihitung dengan kode EDGE sendiri, setelan bawaan (`verification/research/pullback/compute_all.ts`):
  - 67 indikator harga Terminal (I01-I67, termasuk semua Alpha), setiap output, di 1D, 4h dan 1h. Alpha SMI
    Multitimeframe dihitung di timeframe barnya sendiri; timeframe lain digabung belakangan, masing-masing pada saat ia
    sudah diketahui.
  - 46 indikator Flow (data broker, jadi hanya harian) lewat jalur Backtest, dengan klasifikasi broker saat ini
    (`IDX_Broker_Profile`), sisi beli dan jual, dan Broker Strength (FL56) untuk empat kursi (Institusi/Ritel ×
    Asing/Domestik; FL57 juga per kelompok). Tidak ikut: FL18, FL19, FL20, FL23, FL44, FL45, FL51, FL52 (memilih broker
    atau titik awal dengan data sesudahnya; di Backtest perlu tanggal awal), FL31 (butuh data insider), FL49 dan FL50
    (tampilan Terminal saja, tidak ada di registry Screener). Output pita referensi (di atas/di bawah band) tidak ikut
    karena garis referensinya mati di setelan bawaan; pita bisa diturunkan dari nilainya sendiri.
- Data broker: `IDX_Broker_Summary` 100 saham sejak 2018 sampai 2026-12-15, 10.427.025 baris
  (`verification/research/pullback/export_broker.py`), hanya dibaca, tidak masuk Git.
- Hasil: harian 187.528 bar × 310 kolom; 4 jam 300.078 bar × 220 kolom; 1 jam 607.856 bar × 220 kolom (sekitar 1 GB
  gzip, di luar Git). Tidak ada indikator yang gagal dihitung.
- Uji kausal (aturan 1 handoff, `causality_check.py`): 6 saham (BBRI, GOTO, ANTM, TLKM, AMMN, BUVA) × 3 timeframe ×
  potongan di 35/55/75/90% data, 310 kolom, 37.141.890 nilai dibandingkan: **0 kolom** membaca data sesudah titik potong.

## Fase 2 dimulai (2026-12-17)

- Alpha SMI Multitimeframe dihitung sungguhan dengan 3 timeframe (1 jam, 4 jam, harian), dengan cara yang sama seperti
  Terminal membacanya (user 2026-12-17: "Gunakan juga alpha multitimeframe SMA, tarik aja dulu datanya"; di EDGE yang ada
  hanya Alpha SMI Multitimeframe, I67). Jam tutup sesi diambil dari bar IHSG. Uji potong diulang: 332 kolom, 40.625.238
  nilai, 0 yang membaca data sesudahnya.
- Jenis sinyal (draf 1) dan jumlahnya di data latihan: `PULLBACK_TYPES.md`. Galeri bentuk harian dan 1 jam (16 gambar
  masing-masing) dikirim ke user.
- Draf daftar ciri fingerprint untuk ditinjau sebelum diukur: `FINGERPRINT_LIST.md`.

## Keluarga B/O/A: BDO, outlier, tembus Candle A (user 2026-12-17)

User 2026-12-17 (dengan chart SRTG harian dan 1 jam): "Sebenarnya data ini bukan data pullback sih. Tapi ini data kayak
semacam rally ... untuk memfilter pertama-tama I think kamu harus mencari dulu poin di mana BDO itu trigger dan ada outlier
dan pisahkan ketika either BDO dan outlier ini terjadi, mana yang ketika sebelum BDO dan outlier tersebut terjadi, candle
break titik candle A dan menghasilkan good return. Jadi ini kayak arsiran juga. Bisa aja BDO terjadi duluan, kemudian
outlier, begitupun sebaliknya. Dan bisa candle itu break sebelum BDO trigger, atau setelah BDO trigger tapi sebelum outlier
terjadi." Lalu: "Ini bisa setup rally harga jatuh terlalu dalam di time frame kecil. Tapi di time frame besar ini bisa jadi
hanya 2 candle merah. The point adalah mencari tahu kapan indikator trigger ini works dan kapan tidak. Jadi kalau kamu
apply fitur trend, mungkin harus di-apply di fitur trend time frame yang lebih besar. Atau misalkan bisa apply juga gate,
misalkan di time frame yang lebih besar sudah break EMA tertentu, while at the same time di time frame yang lebih kecil,
BDO, outlier, dan candle sudah menunjukkan sinyal."

- B = Alpha Extract label BULL; O = titik merah Alpha Volatile di bawah pita (candle pertama tiap rangkaian); A = tembus
  Candle A (Alpha Price Action BUY).
- Data latihan harian (hitungan saja): 2.368 B, 1.623 O, 6.746 A; median O datang 2 candle sebelum B. Urutan dalam ±30
  candle: O→B→A 566, O→A→B 507, A→B→O 148, B→O→A 105, A→O→B 78, B→A→O 72 (1 jam: 1.665, 956, 344, 323, 409, 145).
- Usulan agent (menunggu "go"): beli di open sesudah kejadian terakhir dari ketiganya; jarak maksimal 30 candle (lookback
  Candle A); tanpa filter tren di timeframe sinyal; tren dan gate dari timeframe lebih besar (1 jam → 4 jam dan harian,
  4 jam → harian, harian → mingguan dari candle minggu terakhir yang selesai): close di atas EMA 20/50/100/200 dan baru
  tembus EMA itu (dalam 5 candle timeframe besar); data dulu, galeri untuk urutan yang unggul.

- User 2026-12-17 sesudah hasil pertama: "Yes, jadi tugasmu adalah kamu melempar kepada saya mana movement yang kira-kira
  saya deem works, mana yang tidak agar terlebih dahulu kita bisa tahu mana yang dicari"; "Saya perlu lihat movement
  selanjutnya lebih jauh lagi dibanding sekarang yg kau kasih"; "either B atau O harus terjadi dulu sebelum A... B/O terjadi
  bareng A. A yang jadi trigger utama. Stick with that dulu". Hasil (versi 2) dan galeri gerakan: `results/boa_train.md`.

- User 2026-12-17: "A" (label utama works dari mata user, 2R tetap sebagai cek dagang; `LOCK.json` version_2). Hasil versi 3:
  gate timeframe besar di atas EMA memperburuk B/O/A, di bawah EMA memperbaikinya; terkuat harian O→B+A dengan mingguan di bawah
  EMA 50 (+13,2 poin works, t 4,45). Rincian: `results/boa_train.md`.

## Label versi 3 dari user (2026-12-17, dikonfirmasi user: "Benar"; `LOCK.json` version_3)

Jawaban galeri kandidat (apa adanya): `CAND1D c01=Y c02=Y c03=N c04=Y c05=Y c06=Y c07=N c08=N c09=N c10=N c11=N c12=N`;
`CAND4H f01=Y f02=Y f03=N f04=Y f05=Y f06=N f07=N f08=N f09=N f10=Y f11=N f12=Y f13=Y f14=N f15=N f16=Y`;
`CAND1H g01=N g02=Y g03=Y g04=Y g05=N g06=N g07=Y g08=Y g09=N g10=Y g11=N g12=Y g13=Y g14=N g15=N g16=Y`.
User: "Ini masih di luar strategi divergence kita. Itu adalah jawaban saya, dan menurut saya kita sudah bisa mulai memfilter
mana yang pada akhirnya achieve 2R tanpa previously close di bawah risk, dan mengambil fingerprint masing-masing mana yang
works dan yg tidak / Works : eventually close diatas or = Reward terlepas berapa lama kemudian / Tidak: close dibawah arsiran
abu terbawah (we call it risk) / Paham gak maksud saya".

Pemahaman agent (dikonfirmasi user 2026-12-17: "Benar", diterapkan ketat): works = sesudah entri ada close ≥ reward (entri + 2R) tanpa close di bawah risk (low
Candle 1) sebelumnya, tanpa batas waktu; tidak = close di bawah risk lebih dulu; wick tidak dihitung; yang belum mencapai
keduanya sampai akhir data latihan disisihkan. Aturan close ini cocok dengan 37 dari 44 jawaban galeri (label 2R lama 26 dari
44); rincian `results/candidates_gallery_answers.csv`.

## Drill-down fingerprint per setup (diminta user 2026-12-18, metode menunggu konfirmasi)

User 2026-12-18 (menandai tabel setup dasar / + satu ciri dan hasil label ulang): "Untuk semua setup yang saya remark ini,
kita akan lakukan drill down. Yang perlu dilakukan drill down adalah konstelasi setiap indikator, setiap value of that
indikator, profilnya seperti apa across time frame. goal-nya adalah untuk setiap setup tersebut kita benar-benar squeeze out
every fingerprint, that would enhance and boost setup that saya remark. Goalnya adalah: untuk setiap setup yang di remark,
finger print spt apa yang tendensinya berhasil/ alpha? Also di HTML maksudnya median works dan tidak works apa ya? Feel free
untuk konfirmasi dan tanyakan dulu apabila masih ada yang belum jelas/ amigu/ kamu pikir punya cara better". Usulan agent dan
pertanyaannya: di jawaban sesi 2026-12-18 (peta nilai per indikator per timeframe, aturan kombinasi 2–3 ciri, dan cek
konfirmasi di bagian akhir data latihan sebelum uji akhir).

## Alur kerja sinyal (user 2026-12-18)

User 2026-12-18: "Jadi nanti arahnya untuk setiap setup di atas kan kita akan lakukan drill down seperti yang sudah kamu
lakukan di atas. Ini nanti akan jadi signal based event. Sejam, 4 jam akan dilakukan scan, kira-kira ticker mana saja yang fall
within selected setup. Dan ini akan kita buat mesinnya di belakang. (fase alpha) But this is for later. Jadi flow-nya, idea (A) >
setup (H1A dll yang sudah kau list diatas) (B) > tes 1-1 set up dan buat statsnya (C) > select approve aturan for each setup dan
masukan ke git untuk fase alpha (D) / sekarang sudah beres tes1-1 set up > tinggal buat stats (diatas tambahkan confidence
interval expentancy dan tradeoverlap metrics) dan filter mana yang worth it or no."

Alur diperbarui user 2026-12-18: "Jadi flow-nya, idea (A) > setup (H1A dll yang sudah kau list diatas) (B) > tes 1-1 set up
dan buat statsnya (C) > Buat aturan (D) Filter yang lolos (D) masukan ke git untuk fase alpha (E)", dan "Filternya harus kita
agree bersama dulu nanti untuk setiap nature strategy": aturan saringan disepakati bersama per jenis strategi sebelum dipakai.

Metrik tambahan yang diminta: rentang keyakinan expectancy; Total Signals, Unique Entry Dates, Overlapping Trades %,
Same-Ticker Overlap %, Average / Maximum Concurrent Positions, Effective Sample Size, Trade Rejection Rate, Capital Utilization.
Statistik semua setup (tanpa saringan): `results/setup_stats.json` (`verification/research/pullback/setup_stats.py`).
Metode tes per setup yang sistematis (satu perintah, setiap angka batas, cara membaca halaman): `SETUP_TEST_METHOD.md`.

## Uji akhir pilot H1a (user 2026-12-18; `LOCK.json` version_4)

Keputusan user 2026-12-18:
- "Kok ada pilihan H1A yang dibawa maju? Semuanya dibawa maju untuk kita cek. Ngapain? Bawa masuk sebagian, kerja sebagian."
- "Go uji akhir H1a"
- "konfirmasi pemahaman ... 2. Aturan kombinasi (kedalaman ditentukan data) DARI aturan 1-20 / 3. Peta nilai setiap indikator
  di setiap timeframe --> semua yang ada di HTML"
- "Ikutkan model dan H1a+"
- Sebelumnya: "gak usah, 15 menit, 1 jam dan 4 jam nanti setup finding tersendiri".

Cakupan: H1a, H1a+, model skor (sepertiga populasi dan setup), Aturan 1-20 halaman drill, dan seluruh peta nilai (1.238 baris,
5.427 kotak). 14 setup lain tetap terkunci. Semua definisi dibekukan dari data latihan di
`results/lock_final_H1a.json` (aturan: ciri, operator, ambang; peta nilai: batas kuintil atau level; model: SHA-256 berkas,
kolom, batas sepertiga; keputusan skala harga; batas tersier pembanding) dan di-commit sebelum periode akhir dibaca.
Label sama dengan halaman: **bertahan** = >= 20 sinyal akhir yang selesai, expectancy sesudah biaya > 0, alpha expectancy > 0
(**kuat**: batas bawah rentang 95% juga > 0, untuk setup); **tidak terbaca** = < 20; **tidak bertahan** = sisanya. Pembanding
kebetulan: urutan kelompok terbaik vs terburuk per baris peta nilai (50% kalau kebetulan), sisi kotak terhadap setup, aturan di
atas H1a, AUC model terhadap 0,5. Kode: `verification/research/pullback/final_test.py` (freeze, check, run).

**Hasil (2026-12-18, `results/final_H1a.md`):**
- **H1a bertahan tapi tidak kuat:** 157 sinyal, expectancy +0,61%, rentang −2,54 s/d +3,72, alpha +2,22 (latihan +2,09).
- **H1a+ bertahan tapi tidak kuat:** 90 sinyal, +1,51%, alpha +2,88.
- **Aturan 1–20:** 12 bertahan dan 8 tidak, tapi hanya 10 dari 20 di atas H1a sendiri (setara kebetulan).
- **Model skor:** sepertiga H1a berurutan (−1,05 / +0,40 / +3,15%); AUC populasi 0,51.
- **Peta nilai:** 57% baris bertahan urutannya (kebetulan 50%); 80 baris beda terbesar 69%, dengan beda menyusut sekitar lima kali.

Catatan yang ditemukan saat membekukan (2026-12-18): dengan pandas 3 kolom teks (kelas B/O/A, jalur flow FL34/FL56) bertipe
`str`, bukan `object`, sehingga drill (aturan, peta nilai, model) membacanya sebagai kosong. Drill H1a tidak pernah memakai
ciri teks itu. Dibekukan apa adanya untuk uji ini; perbaikannya untuk drill berikutnya (lihat `SETUP_TEST_METHOD.md` bagian 9).

## Drill ulang H1a dengan konstelasi IHSG (user 2026-12-18, dijalankan 2026-12-18)

User 2026-12-18: "Coba untuk H1A kita drill down lagi. Kita kembali ke fase cari dan cek. Bisa nggak kamu drill lagi, include
konstelasi IHSG accross timeframe, diatas atau dibawah EMA tertentu. 2026 indeed a tough year. IHSG kita saja sudah drop 40%
YTD". Dicek di data: IHSG 8.647 di akhir 2025, 5.076 per 2026-12-16 (−41,3%); puncak 9.135 (2026-01-20), terendah 4.904
(2026-11-03).

Pilihan user (2026-12-18):
- **1A:** hanya data latihan lama (cari sebelum 2025, cek Januari – Juni 2025). Periode Juli 2025 – Desember 2026 tidak dipakai.
- **2B:** semua indikator EDGE ditambah grid moving average di IHSG 1 jam, 4 jam, harian, dan mingguan, diperlakukan seperti
  timeframe lain saham.
- **3 "ya":** kolom teks (kelas B/O/A, jalur flow FL34/FL56) dibuat terbaca oleh drill.

User juga bertanya apakah metrik rentang keyakinan dan tumpang-tindih sudah ada di halaman uji akhir. Jawabannya: sebagian
(lihat percakapan 2026-12-18).

User 2026-12-18: "Next harus di show semua di each H1A yang di drill ... Confidence expentancy harus di show, trade overlapo
metrics kasih saya ringkasannya. Go drill ulang". Selesai 2026-12-18: `results/drill_H1a_v2.md`. Setiap aturan dan setiap
sepertiga model kini punya rentang 95% expectancy dan baris tumpang-tindih (cari dan cek).

## Kamus strategi: semua setup detail di seluruh data (user 2026-12-18, menunggu "go")

User 2026-12-18:
- "Goalnya adalah sebenarnya ini kayak semacam strategi dictionary dulu ... sinyal-sinyal yang secara statistik worth it untuk
  dicoba ... Dari semua sinyal-sinyal ini, mana yang sesuai dengan karakteristik saham tersebut ketika sinyal ini trigger".
- "hasilnya dilihat dulu, baru kita filter sesuai dengan hasil tersebut".
- **"Waktu yang dipakai juga semua yang ada. Bukan dipisah2 ya. Catat."** Semua setup detail dijalankan di 100 saham dan
  seluruh periode data (1 jam: 2023 – 2026-12-16), tanpa pembagian cari/cek dan tanpa periode uji akhir.
- "Kita cluster dan cari kesamaan yang bagus dan yang tidak. Maybe pakai kondisi IHSG at that time dll ... bukan berdasarkan
  year, tapi berdasarkan fingerprint setiap indikator/ kondisi IHSG dll. Setiap kondisi-kondisi kapan signal tersebut trigger."

Pilihan user (2026-12-18): **1A** statistik dan tumpang-tindih untuk semua setup detail, investigasi "kenapa" hanya untuk keluarga yang user pilih dari tabel; **2A** batas nilai setiap setup detail dipertahankan persis seperti di HTML; **3A** fingerprint ringkas sekitar 25 ciri kondisi pasar dan saham untuk investigasi "kenapa". Analisis works vs gagal dilakukan di dalam satu setup detail (user: "sinyal = setup detail ya, bukan accross setup detail yang lain ... setup detail A di 2024 bagus, tapi 2025 jeblok.. then we shud investigate, why?"). Tumpang-tindih antar setup detail diukur dengan statistik standar (user: "Gunakan aja statistik yang biasa dipakai untuk mendeteksi ini"). Terbuka: cakupan (semua 9.358 kotak, 80 kartu teratas, atau hanya aturan dan model) dan batas satu keluarga (usulan Jaccard >= 0,8).

Istilah: **setup** = sinyal dasar (H1a, 293 sinyal di latihan); **setup detail** = setup ditambah syarat dari drill (satu aturan
atau satu kotak peta nilai). Konsekuensi yang disampaikan ke user: tanpa data yang tidak dipakai untuk memilih, pembuktiannya
hanya lewat uji maju; setup 1 jam lain (H1b, H1c) tidak lagi punya periode uji akhir yang bersih.

## Permintaan untuk handoff berikutnya (user 2026-12-19)

"nanti pada saat hand off saya minta juga untuk dikasih top 10 deh dari strategi setup detailnya yang likely, balance, win rate,
ekspektansi bagus tapi juga bukan merupakan kebetulan." Setiap handoff setup (mulai H1a+) memuat daftar 10 setup detail teratas.
Cara mengurutkannya diusulkan dan disepakati saat handoff dibuat: seimbang antara win rate dan expectancy, serta lolos uji kebetulan.

## Drill dan kamus digabung, drill diulang (user 2026-12-19)

User 2026-12-19: "Kenapa nggak langsung drill dan kamus langsung dijadikan satu?", lalu sesudah usulan proses gabungan: "Catat ya,
kalau gitu drillnya mesti diulang."

**Proses gabungan (satu perintah per setup):**
1. Bangun sinyal setup di seluruh data (2023 – Desember 2026).
2. Drill di seluruh data, dua versi (tanpa dan dengan IHSG):
   - batas kelompok peta nilai dari seluruh data;
   - aturan kombinasi dicari di 2023–2025 dan dicek di 2026;
   - model skor dilatih di 2023–2025 dan dibaca di 2026.
3. Kamus, saringan 1–5, uji 1–4, PBO, Monte Carlo, kepekaan, dan modal 10 juta dari hasil yang sama.
4. Satu bundel keluaran: halaman drill, kamus, tabel saringan dan uji, top 10, spec handoff, dan pemeriksa.

**Konsekuensi yang dicatat:** drill H1a, H1a+, dan H1c+ yang sudah ada (data sampai Juni 2025) harus diulang dengan proses ini. Hasil dan
handoff H1a dan H1a+ yang sekarang tetap berlaku sampai versi barunya selesai, lalu diganti.

**Dibangun dan dijalankan untuk H1c+ (user 2026-12-19: "H1C+.").** Resepnya ada di `SETUP_TEST_METHOD.md` bagian 11
(`pipeline.py`, `run_pipeline.sh`). Hasilnya ada di `results/kamus_H1c_plus.md`, dan handoff-nya di `handoff/HANDOFF_H1C_PLUS.md`.
- H1c+ untung di 2023–2025 (+3,32%), tetapi rugi di 2026 (−3,51%).
- 3 setup detail terbukti lebih baik dari H1c+ sendiri sesudah koreksi, dan ketiganya positif di 2026 (18–25 sinyal).
- Dari 99 keluarga dengan ≥ 10 sinyal di 2026, hanya 13 yang positif di 2026.

Berikutnya H1a dan H1a+ diulang dengan proses yang sama.

**D2+ (user 2026-12-19: "siapkan data untuk d2+ dan drill d2+").** Populasi harian 2018–2026 dibangun, lalu D2+ di-drill di seluruh
data (cari 2020–2025, cek 2026). Hasilnya ada di `results/drill_D2_plus.md`.
- D2+ sendiri: 141 sinyal, +4,34% (rentang +0,73 s/d +8,10), dan +5,96% di bagian cari.
- Di 2026 D2+ rugi −1,93%, sedangkan semua sinyal harian rata-rata −7,71%.
- Aturan kombinasi tidak bertahan di 2026 (1 dari 20 dan 0 dari 19 positif), dan model skor tidak berurutan.
- Kamus D2+ belum dijalankan.

## Item tertunda (user 2026-12-17)

- **Divergence di timeframe lebih kecil sebelum tembus Candle A** (user 2026-12-17: "kalau di time frame misalkan 1 jam dia
  sudah break candle A, tapi di time frame di bawahnya misalkan 15 menit atau 5 menit. Sebelum di time frame 1 jam break
  candle A terdeteksi divergence, ini bisa juga dijadikan salah satu kandidat signal trigger yang bisa kita cek terhadap
  konstelasi-konstelasi indikator lainnya yang determine kapan ini works dan ini kapan tidak works. Dimasukkan ke pending
  item aja setelah hal di atas dijalankan"). Pemicu: dijalankan sesudah setup kandidat diukur dan diberi galeri. Catatan
  data: bar 15 menit baru ada sejak November 2025 dan 5 menit sejak Juli 2026, seluruhnya di dalam periode uji akhir yang
  dikunci (Juli 2025 – Desember 2026). User 2026-12-17: "kita hanya maksimal 1 jam ya. 30 menit dan 15 menit tidak ada?"
  Fakta di dev (`price_stock_idx_intraday`, dicek 2026-12-17 untuk BBRI dan ANTM): 5m sejak 2026-07-13, 15m sejak
  2025-11-03, 1h sejak 2023-01-02, 4h sejak 2020-01-02; 30m tidak ada. Untuk riset (data latihan sebelum Juli 2025)
  timeframe terkecil yang bisa dipakai adalah 1 jam, jadi item ini dijalankan sebagai divergence 1 jam sebelum tembus
  Candle A di 4 jam atau harian.
- **Setup 15 menit sebagai riset tersendiri** (user 2026-12-18: "gak usah, 15 menit, 1 jam dan 4 jam nanti setup finding
  tersendiri"). Drill 15 menit tidak ditambahkan ke drill H1a. Pemicu: sesudah uji akhir setup 1 jam, 4 jam dan harian
  (data 15 menit sejak 2025-11-03 seluruhnya di periode uji akhir; dicek ulang 2026-12-18 untuk BBRI, ANTM, TLKM). Riset itu
  punya pembagian cari/cek sendiri di data 15 menit, dan ujian aslinya uji maju (fase alpha).

## Metode langkah demi langkah

| No | Langkah | Siapa | Hasil |
|---|---|---|---|
| 1 | Kunci aturan main: label hasil (berhasil, gagal, kedaluwarsa), periode uji akhir, pembanding | user memutuskan | aturan tertulis sebelum ciri apa pun dilihat |
| 2 | Definisi pullback per indikator Alpha (riset standar), dalam tren naik, lalu pemicu tembus Candle A | agent | detektor kausal per jenis sinyal dan timeframe |
| 3 | Galeri bentuk per timeframe (format contoh user, dipotong di candle sinyal) | user menilai Y/N | definisi dan ambang dikoreksi; jenis sinyal yang "benar" |
| 4 | Kumpulkan semua kejadian di data latihan, satu gerakan satu sinyal | agent | tabel kejadian per jenis × timeframe |
| 5 | Fingerprint setiap kejadian: semua kolom di atas pada bar sinyal, konteks timeframe lain dan IHSG pada saat diketahui, likuiditas | agent | sekitar 300 ciri per kejadian |
| 6 | Label otomatis dan poin di atas pembanding per horizon | agent | hasil tiap kejadian |
| 7 | Fakta per jenis sinyal: apakah jenis itu sendiri mengungguli entri acak, di berapa dari 100 saham | agent | tabel jenis sinyal |
| 8 | Ciri yang memisahkan berhasil dari gagal: per ciri, kelompok kuantil, proporsi berhasil, poin di atas pembanding, stabilitas (tahun, timeframe, cermin sisi jual, likuid/kurang likuid), jumlah percobaan dicatat; model pohon (XGBoost) hanya sebagai pemeriksa | agent | daftar pendek ciri yang besar dan stabil |
| 9 | Satu putaran tuning: ciri yang lolos ditanyakan dengan konteks dan angka | user memutuskan | ciri yang dibawa ke klaim |
| 10 | Kunci klaim (file JSON) dan "go uji akhir" | user | klaim yang bisa digugurkan |
| 11 | Uji akhir sekali di periode terkunci; laporan apa adanya | agent | berlaku, gagal, atau tidak terbaca per klaim |
| 12 | Keputusan per ciri: skor, syarat, fakta netral, atau dibuang | user | isi sinyal untuk produk |

## Hasil akhir (yang diharapkan)

- Per jenis sinyal pullback (misalnya "Potential pullback Alpha Stochastic + tembus Candle A", harian atau 1 jam): fakta
  yang terbukti di periode terkunci, contohnya "+x poin di atas entri acak dalam 10 hari, berlaku di y dari 100 saham".
- Ciri fingerprint yang lolos uji akhir menjadi tanda kualitas atau syarat; yang gagal menjadi fakta netral atau dibuang.
  Pelajaran chart pattern: kemungkinan besar yang terbukti hanya fakta per jenis sinyal, bukan skor per sinyal.
- Masuk ke library sinyal (INDY, BSPA, K3, pullback) dan, sesudah rencananya disetujui, ke mesin sinyal
  (EXEC-SIGNAL-ENGINE) dan halaman sinyal EDGE: per saham yang ter-trigger hari ini, jenis sinyal, timeframe, fakta
  historis jenisnya, tanda kualitas bila ada, titik batal (low Candle 1) dan target. Halaman itu rencana terpisah.

## Yang dikunci sebelum mengukur (dikunci 2026-12-17, `LOCK.json`)

User 2026-12-17: "Setuju Rekomendasi" atas empat rekomendasi (target 2R; periode uji akhir Juli 2025 – Desember 2026;
daftar ciri fingerprint disusun agent dan ditunjukkan ke user sebelum mengukur; analisis di sesi ini) beserta aturan yang
diusulkan bersamanya (di bawah). Aturan lengkap yang dipakai kode: `LOCK.json`. Tambahan agent saat mengunci: entri yang
open-nya sudah di bawah titik batal dihitung "tidak masuk" (dilaporkan terpisah), dan sinyal latihan hanya yang seluruh
jendela hasilnya selesai sebelum 1 Juli 2025.

User 2026-12-17 (untuk diuji nanti): "Oscilator + candle pattern pada titik tertentu juga bisa jadi trigger entry..
piercing, hammer ini nanti untuk kita test later." EDGE sudah punya 20 pola candle di Backtest
(`apps/edge-bff/backtest/src/core/candles.ts`).

Usulan yang disetujui:

- **Entri:** open bar berikutnya sesudah bar tembus Candle A. Biaya 0,4% pulang-pergi.
- **Gagal (invalidation):** harga menyentuh low Candle 1 lebih dulu.
- **Berhasil:** harga menyentuh target lebih dulu. Pilihan target: 2R (entri + 2 × jarak entri ke low Candle 1;
  rekomendasi), high Candle B, atau entri + 2 ATR(14).
- **Kedaluwarsa:** tidak menyentuh keduanya dalam 20 bar (harian), 30 bar (4 jam, sekitar 15 hari bursa) atau 35 bar
  (1 jam, sekitar 5 hari bursa).
- **Target dan batal di bar yang sama:** dihitung gagal.
- **Imbal hasil:** poin di atas pembanding pada horizon harian 5/10/20 bar, 4 jam 10/20/30 bar, 1 jam 7/14/35 bar.
- **Pembanding:** per sinyal 20 entri acak dari saham dan timeframe yang sama, di kuartal kalender yang sama, dengan
  kondisi tren harian yang sama (di atas atau di bawah SMA50) dan aturan keluar yang sama (jarak batal yang sama dalam
  ATR).
- **Periode uji akhir yang dikunci:** Juli 2025 – Desember 2026, tidak dibaca sampai klaim dikunci. Latihan: harian
  2018 – Juni 2025, 4 jam 2020 – Juni 2025, 1 jam 2023 – Juni 2025.
