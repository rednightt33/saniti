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
