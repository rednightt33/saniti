# 3. Kelompok kursi Broker Strength di titik swing

**User 2026-12-13:** "B" (simpan sebagai alat analisis, bukan sinyal) dan "catat ya yang tadi sudah ditemukan".

- **Prosedur (berlaku untuk semua ticker; setiap ticker menghasilkan kelompoknya sendiri):**
  1. swing high/low dari Alpha Price Structure (I61) di grafik mingguan, setting bawaan (`alpha_swings.py`);
  2. kursi = broker × jenis investor, aktif ≥ 300 hari; net harian / rata-rata nilai transaksi 20 hari;
  3. buang reaksi kebiasaan terhadap harga (regresi pada return hari itu, 5 dan 20 hari sebelumnya, data latih saja);
  4. skor kursi: net residual 10 hari sesudah swing (beli setelah low, jual setelah high);
  5. kelompok: kursi terbaik ditambah satu per satu selama makin konsisten, maksimal 5; dibentuk ulang setiap awal tahun.
- **Terbukti:** pola itu bertahan di periode uji di 54 ticker: set B 89/116 swing benar (Fisher p < 0,001), set C 90/122
  (p 0,0006). Tanpa membuang reaksi harga, polanya tidak bertahan (efek "sebelum swing" hanyalah gaya kontrarian).
- **Belum berhasil sebagai sinyal:** entry dini (watchlist SMI < -40 + kelompok menembus persentil 80) +0,7% s.d. +2,5%
  per trade, menang sekitar 20%; penyaring konfirmasi (konfirmasi indikator + kelompok membeli) lebih buruk dari yang
  tanpa pembelian kelompok di ketiga set. Petunjuk terbalik (konfirmasi saat kelompok tidak membeli lebih baik) belum diuji
  di saham baru.
- **Irisan candle × Broker Strength (user 2026-12-13, `fs_irisan.py`, `swing_results/irisan_2026-12-13.txt`):** sinyal
  beli bila close menembus high kemarin dan pemicu Broker Strength (skor-z <= -1 lalu naik 0,5, atau tembus 0) terjadi
  dalam 5 hari, urutan bebas; 54 ticker 2021-2026. Hasil per trade: irisan +0,2% s.d. +0,5% (menang sekitar 30%) vs
  candle saja -0,2%; di set C irisan tetap negatif untuk sebagian besar deret. Kelompok kursi tidak lebih baik dari
  grup FL56 (-0,2%). Sinyal jual tidak memprediksi turun (return 20 hari sesudahnya +1,6% s.d. +3,6%).
- **Price action buy + Broker Strength 4 kombinasi + SMA, harian saja (user 2026-12-13, `fs_pa.py`,
  `swing_results/pa_2026-12-13.txt`, `pa_summary.csv`):** pemicu close > high kemarin; filter close > SMA 20/50/100/200
  satu per satu; pra-syarat K1 (strength 50D negatif tapi lebih tinggi dari 5 hari lalu), K2 (dari negatif menjadi
  positif dalam 5 hari), K0 (dalam 5 candle sebelumnya strength di bawah band rata-rata - 1 SD dari 120 hari, seperti
  FL34); 54 ticker 2019-2026, 80 varian. Filter SMA sendiri membantu (return 20 hari +2,0% tanpa filter, +3,3% di atas
  SMA200). Tidak satu pun varian Broker Strength lebih baik dari pembanding secara meyakinkan (0 dari 80 dengan t >= 2;
  0 yang menang di ketiga set). Terbaik: Ritel-Domestik berbalik positif + SMA100/200, +8,3% s.d. +8,7% dalam 20 hari vs
  +3,2% s.d. +3,3% (t sekitar 1, 2 dari 3 set). Terburuk dan konsisten: Institusi-Asing sangat negatif lalu berbalik
  positif (K0+K2), -3% s.d. -5% di bawah pembanding (t -2 s.d. -3,8).
- **Koreksi setelah breakdown per saham (`signals/bspa/results/pa_per_ticker.xlsx`, `pa_excel.py`):** keunggulan Ritel-Domestik K2
  hampir seluruhnya dari ARTO 2019 (tiga sinyal Agustus 2019 dengan return 20 hari +600% s.d. +817%, kenaikan harga yang
  memang terjadi). Tanpa ARTO: +3,7% vs +2,3% (> SMA100) dan +3,1% vs +2,5% (> SMA200); median per sinyal sama dengan
  pembanding; hanya 23 dari 52 saham di atas pembandingnya. Jadi tidak ada kombinasi yang unggul secara umum. Kombinasi
  terbaik per saham tersebar di semua jenis dan kebanyakan hanya 5-10 sinyal (belum bisa dibedakan dari kebetulan).
- **Juga diukur:** balik arah Broker Strength grup (institusi, ritel, asing, domestik) tidak mendahului swing (median 1-3
  hari sesudahnya); gaya broker (kontrarian vs pengejar harga) konsisten lintas ticker.
- **Status:** PLAN.md BROKER-SEAT-GROUPS (alat analisis di Terminal; bentuk, perhitungan dan rilis belum diputuskan).
- **Bukti:** `fs_swing_train.py`, `fs_timing.py`, `fs_seat_greedy.py`, `fs_daily.py`, `swing_results/`.
