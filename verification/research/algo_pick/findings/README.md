# Temuan riset aliran broker (dicatat 2026-12-13)

Tiga temuan yang diminta user untuk dicatat dan dikunjungi lagi ("Dijadikan satu folder saja di Git untuk kita visit").
Skrip dan hasil mentahnya ada di folder induk (`verification/research/algo_pick/`); semua hanya membaca dev lewat pgweb.

1. [01_indy_technical.md](01_indy_technical.md) — pola teknikal INDY (FUTURE_PLAN.md ALGO-PICK-TECH)
2. [02_market_maker_detection.md](02_market_maker_detection.md) — siapa pemain besar dan apa yang mereka lakukan (FUTURE_PLAN.md MM-DETECT)
3. [03_broker_strength_seat_groups.md](03_broker_strength_seat_groups.md) — kelompok kursi Broker Strength di titik swing (PLAN.md BROKER-SEAT-GROUPS)

**Metode BSPA (Broker Strength × Price Action)** — nama untuk metode Excel pertama (`pa_per_ticker.xlsx`, `fs_pa.py`):
pemicu close > high kemarin, filter SMA 20/50/100/200, Broker Strength 50 hari (FL56) dibagi 4 kursi
(Institusi/Ritel × Asing/Domestik) dengan kondisi K1/K2/K0+K1/K0+K2. Prinsip (user 2026-12-13): setiap ticker punya
kriteria Broker Strength-nya sendiri, dipilih dari kombinasi yang forward return, win rate dan jumlah sampelnya baik.

**Kondisi K3 (BSPA, buy on pullback)** — K3 (user 2026-12-13, "Masukkan dulu deh K3 ini ke dokumentasi untuk kita combine nanti ke trigger signal nanti.
Alongside BSPA yang existing"): Broker Strength 50 hari sempat di bawah band (rata-rata - 1 SD dari 120 sesi
sebelumnya), lalu masuk kembali ke band (kemarin di bawah batas bawah, hari itu di atas atau sama); dalam 5 sesi sejak
masuk kembali terjadi break candle A (close > high candle sebelumnya) dengan close di atas SMA (20/50/100/200, satu per
satu); beli di open besoknya (buy on pullback). Hasil awal (74 saham, `swing_results/k3_passing.csv`): 67 aturan di 15
saham lolos (>= 20 sinyal, menang > 60%, rata-rata >= 0,33 × ATR × √holding), terkuat Institusi-Asing K3 (TPIA, PTRO,
WIFI, BBNI, BTPS). Catatan: sinyal K3 masih bisa beruntun (31% sinyal berikutnya dalam <= 3 hari, setara K1), karena
jendela 5 sesi memuat beberapa break dan strength bisa keluar-masuk band berulang; usulan: hanya break pertama per
kejadian masuk kembali (belum diputuskan).
