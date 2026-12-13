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
- **Juga diukur:** balik arah Broker Strength grup (institusi, ritel, asing, domestik) tidak mendahului swing (median 1-3
  hari sesudahnya); gaya broker (kontrarian vs pengejar harga) konsisten lintas ticker.
- **Status:** PLAN.md BROKER-SEAT-GROUPS (alat analisis di Terminal; bentuk, perhitungan dan rilis belum diputuskan).
- **Bukti:** `fs_swing_train.py`, `fs_timing.py`, `fs_seat_greedy.py`, `fs_daily.py`, `swing_results/`.
