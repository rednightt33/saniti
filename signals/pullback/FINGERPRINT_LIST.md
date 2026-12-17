# Daftar ciri fingerprint (draf 1, 2026-12-17, menunggu tinjauan user sebelum diukur)

User 2026-12-17, keputusan 3 ("Setuju Rekomendasi"): daftar disusun agent dari bagian 4 handoff, disesuaikan untuk pullback,
dan ditunjukkan dulu sebelum mengukur. `apps/edge-bff/chartpatterns/src/features.ts` yang dirujuk handoff tidak ada di
repo ini.

## Aturan untuk setiap ciri

- Dihitung di candle sinyal (candle tembus Candle A), hanya dengan data sampai candle itu. Semua kolom indikator lolos uji
  potong (332 kolom, 0 yang membaca data sesudahnya). Ciri buatan sendiri di bawah juga diuji potong sebelum dipakai.
- Timeframe lain dipakai di candle terakhirnya yang sudah selesai. Data broker harian dipakai dari hari sebelumnya untuk
  sinyal 4 jam dan 1 jam.
- Supaya sebanding antar saham, nilai disetarakan menurut satuannya di registry, bukan dengan daftar tulisan tangan:
  - satuan harga (`price`, selisih harga): (nilai − close) / ATR14;
  - volume (`raw_volume`, `volume_derived`): dibagi rata-rata 20 candle;
  - kumulatif (OBV, ADL, PVT, NVI, PVI): perubahan 20 candle dibagi rata-rata volume;
  - Rupiah Flow (`IDR`): dibagi nilai transaksi rata-rata 20 hari;
  - persen, osilator, rasio, flag: apa adanya.

  Indikator baru otomatis ikut lewat satuannya.

## Kelompok ciri

| No | Kelompok | Isi | Kira-kira jumlah |
|---|---|---|---|
| A | Bentuk setup (dibuat sendiri dari Price Action) | kedalaman pullback (high A − low Candle 1) / ATR; panjang kaki turun (A → 1) dan kaki naik (1 → tembus) dalam candle; risiko (entri − low Candle 1) dalam ATR dan %; ruang ke high Candle B dalam R, ada atau tidak Candle B; gap entri (open berikutnya − level A) / ATR; posisi close di range candle tembus, badan / range | 10 |
| B | Volume | volume candle tembus / rata-rata 20; volume kaki turun vs kaki naik (menyusut atau tidak); RVOL, OBV, ADL, CMF, MFI, Force, KVO, PVO, Volume ROC, Ease of Movement, Market Facilitation; Alpha Block Money (spike, FA / rata-rata, z volume) | 25 |
| C | Volatilitas dan posisi | lebar Bollinger (persentil 120 candle) dan %B; NATR terhadap median 120 candle; Historical Vol, StdDev / ATR, ADR; Keltner dan Donchian (posisi harga); Alpha Volatile (desil, jarak / ATR); Alpha ATR Score | 20 |
| D | Tren | jarak close ke SMA, EMA, WMA, HMA, KAMA, VWMA, VWAP, Alpha KAMA (dalam ATR) dan kemiringannya; ADX, +DI, −DI; Aroon; arah Supertrend; posisi PSAR; MACD, PPO, TRIX; jarak ke high/low 20, 60, 250 candle | 45 |
| E | Momentum dan osilator | RSI, Stochastic, Stoch RSI, Williams %R, CCI, CMO, TSI, Ultimate, Awesome, ROC, Momentum, BOP: nilai di candle tembus dan nilai terendah di kaki pullback | 30 |
| F | Alpha | semua keluaran Alpha di candle tembus dan di kaki pullback: Extract (BDO vs pita), Stochastic (WT1/WT2, terendah di kaki), Volatile, SMA Band (jarak %), Divergence, Price Structure V1 dan V2 (status swing, high belum ditembus), KAMA (warna, sudut), SMI Multitimeframe (1 jam, 4 jam, harian), ATR Score, Block Money | 45 |
| G | Arus broker (harian) | 46 indikator Flow: Broker Strength empat kursi (nilai, posisi terhadap pita 120 hari, perubahan 5 hari), Foreign Strength, rasio net flow (FL11, FL41), konsentrasi (HHI, Top-N), hari akumulasi top broker, persistensi, Silent Accumulation, Activity Spike, Crossing Share, ukuran transaksi | 70 |
| H | Timeframe lain | untuk sinyal 1 jam dan 4 jam: kelompok D, E, F di candle harian terakhir yang selesai (dan 4 jam untuk sinyal 1 jam) | 40 |
| I | Pasar | IHSG: close vs SMA 50 dan SMA 200, return 20 hari, ADX, volatilitas, di candle terakhir yang diketahui | 8 |
| J | Likuiditas dan harga | nilai transaksi rata-rata 20 hari (log); kelompok likuid / kurang likuid (median per tahun); fraksi harga (tick) | 4 |

Total sekitar 300 ciri untuk sinyal harian dan sekitar 260 untuk sinyal 1 jam. Tanggal dan hari tidak dipakai sebagai ciri,
karena rawan kebetulan.

## Cara mengukur (handoff bagian 5)

- Per ciri: 5 kelompok kuantil, dihitung dari sinyal latihan. Kelompok dengan kurang dari 30 sinyal ditandai "tidak terbaca".
- Per kelompok: proporsi berhasil / gagal / kedaluwarsa, poin di atas pembanding (return dan proporsi berhasil), jumlah sinyal.
- Stabilitas: arah efek sama di tiap tahun, di 1D / 4h / 1h, di cermin sisi jual (Price Action SELL dalam tren turun, aturan
  dicerminkan) dan di saham likuid / kurang likuid.
- Banyak percobaan: jumlah ciri × kelompok × jenis × timeframe dicatat. Klaim hanya untuk ciri yang lolos koreksi banyak
  percobaan (Benjamini-Hochberg, tingkat salah temuan 10%), efeknya besar dan arahnya stabil.
- Pemeriksa tambahan: model pohon (XGBoost) dengan validasi maju di data latihan. Dipakai hanya untuk melihat apakah ada
  gabungan ciri yang melampaui ciri tunggal, bukan untuk membuat klaim.
