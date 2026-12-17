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
format galeri dan catatan penerapan: `METHOD_FINGERPRINT.md`. Urutan kerja:

1. Kunci label hasil, periode uji akhir dan pembanding (di bawah), sebelum ciri mana pun dilihat.
2. Definisi pullback per indikator (riset standar) dan detektor kausal; uji potong-di-t.
3. Galeri bentuk per timeframe (dipotong di candle sinyal); jawaban user mengatur definisi dan ambang.
4. Fingerprint semua kejadian di data latihan: per ciri dan kelompok, proporsi berhasil, poin di atas pembanding,
   stabilitas (tahun, timeframe, cermin, likuid/kurang likuid), jumlah ciri yang dicoba dicatat.
5. Satu putaran tuning, klaim dikunci (JSON), "go uji akhir" dari user, uji akhir sekali.

## Yang dikunci sebelum mengukur (usulan agent 2026-12-17, menunggu keputusan user)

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
