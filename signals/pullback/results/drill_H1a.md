# Drill-down pilot: H1a (B/O/A 1 jam + Stochastic harian oversold), data latihan, 2026-12-18

User 2026-12-18: "oke jalankan keduanya. mulai dari 1 setup dulu agar saya bs cek arah trejactory before u do it on massive
scale". Skrip: `verification/research/pullback/drill.py` (peta nilai, aturan kombinasi dengan kedalaman dari data, model skor),
`drill_page.py` (halaman). Label versi 3; alpha = works dikurangi candle acak kondisi sama. Bagian cari: sebelum 2025-01-01;
bagian cek: Januari – Juni 2025.

Perbaikan data sebelum pilot: keputusan "kolom ini level harga" kini dibuat sekali per kolom dari semua saham
(`fingerprint.py` `decide_price_levels`); sebelumnya per saham, sehingga sebagian saham menyimpan harga mentah (pilot pertama
menampilkan "swing low mingguan ≤ 643"). Nama ciri Flow berkurung siku diperbaiki (`names.py`). Fitur dibangun ulang (`fp5`);
hasil sisir sebelumnya (`sweep_v4_effects.csv`) dibangun dengan aturan lama dan akan diulang saat perluasan.

## Hasil

- Setup sendiri bertahan di bagian cek: alpha +12,3 (cari, 191 sinyal) → +14,6 (cek, 102 sinyal); works 46,4% vs candle acak 33,3%.
- Model skor (XGBoost, semua ciri, dilatih di bagian cari semua sinyal 1 jam): AUC populasi di cek 0,54 (lemah untuk populasi),
  tetapi untuk sinyal H1a di bagian cek: skor rendah works 29,4% (alpha +5,8), tengah 52,9% (+17,6), tinggi 58,8% (+20,5).
  Ciri yang paling dipakai: IHSG di bawah SMA 200 dan turun 20 hari (lebih baik), tren mingguan lemah (KAMA mingguan, PVI/PVT
  mingguan turun, +DI mingguan rendah), gap entri di atas level A kecil, risk dalam ATR kecil, kemiringan SMA 20/21 1 jam naik.
- Aturan kombinasi: 35.294 kondisi dicoba; aturan teratas berkedalaman 3–4 dengan sekitar 50 sinyal di bagian cari dan 6–25 di
  bagian cek; semua aturan teratas tetap positif di cek (alpha +14 sampai +39), tetapi sampel cek kecil. Unsur yang berulang:
  struktur 4 jam turun (LL), SMI oversold di 1 jam / 4 jam / harian, Ease of Movement 4 jam di atas persentil 60, belum ada swing
  high baru di 1 jam, institusi asing net jual harian (FL57), SMI 4 jam naik selama kaki pullback.
- Peta nilai: 1.238 ciri × 5 kelompok di setiap timeframe; satu sel sekitar 58 sinyal (ketidakpastian ±13 poin), jadi yang
  dibaca adalah pola yang searah di beberapa sel dan di bagian cek, bukan satu sel.

## Metrik strategi (user 2026-12-18: "Oke, terapkan semua metrik itu untuk H1A dulu")

Skrip `verification/research/pullback/metrics.py`; hasil per trade dari `label_v3.py` (`ret3`: keluar di close penentu, sesudah
biaya 0,4%; pembanding `c3_ret`). Drawdown dan rugi beruntun: semua sinyal berurutan waktu dengan ukuran sama (trade yang tumpang
tindih tidak dihitung bersih); halaman menampilkan drawdown bila tiap trade memakai 10% modal.

| H1a | Sinyal | Win rate (rentang) | Rata untung | Rata rugi | Payoff | Expectancy | Profit factor | Alpha expectancy | Hold (hari) | Sinyal/bulan |
|---|---|---|---|---|---|---|---|---|---|---|
| Semua latihan | 293 | 46,4% (41–52) | +10,1% | −5,4% | 1,88 | +1,81% | 1,63 | +2,09% | 7,3 | 9,8 |
| Cari (2023–2024) | 191 | 46,1% (39–53) | +9,0% | −4,9% | 1,85 | +1,53% | 1,58 | +1,75% | 7,9 | 8,0 |
| Cek (Jan–Jun 2025) | 102 | 47,1% (38–57) | +12,1% | −6,4% | 1,90 | +2,33% | 1,69 | +2,73% | 6,1 | 17,1 |

Risiko (semua latihan): rugi beruntun terpanjang 11; drawdown terdalam 15,5% modal bila tiap trade 10% modal; trade terburuk
−14,8%; 15% untung dari 5 trade terbaik; per tahun 2023 +2,05%, 2024 +0,86%, 2025 +2,33%; 60% saham positif.
Model skor di sinyal H1a bagian cek: expectancy skor rendah +0,77% (PF 1,21), tengah +2,20% (1,66), tinggi +4,03% (2,32).
