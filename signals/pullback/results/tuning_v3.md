# Langkah 4: satu putaran tuning (data latihan, 2026-12-17)

User 2026-12-17: "Boleh, lanjut langkah 4 dan tampilkan profil fingerprint". Skrip `verification/research/pullback/tune.py`
(tabel lengkap `tune_v3.csv`), profil `profile.py` (`profile_v3.md`), nama ciri dari registry EDGE (`names.py`).

Setiap setup kandidat dicoba ditambah **satu** ciri kuat dari timeframe-nya (lolos uji, stabil, searah di cermin), memakai
kelompok terbaik ciri itu (sebuah keadaan, atau kuintilnya; batas kuintil dari semua sinyal timeframe itu). 1.591 tambahan
dicoba; 606 menyisakan minimal 100 sinyal. Karena yang terbaik dari banyak percobaan ikut terangkat oleh kebetulan, hanya uji
akhir yang memutuskan.

Usulan agent (menunggu pilihan user); angka = works vs pembanding kondisi sama, R per sinyal sebelum biaya, perkiraan jumlah
sinyal di periode uji akhir (Juli 2025 – Desember 2026) dari kecepatan sinyal di data latihan:

| Setup | Tambahan | Sinyal latihan | Works | Pembanding | Selisih | R / sinyal | t | Cermin | Perkiraan sinyal uji akhir |
|---|---|---|---|---|---|---|---|---|---|
| H1a | dasar | 293 | 46,4% | 33,3% | +13,1 | +0,39 | 4,67 | +9,4 | ±175 |
| H1a+ | + struktur 4 jam turun (V2: LH dan LL) | 191 | 51,8% | 34,7% | +17,1 | +0,55 | 4,64 | +10,9 | ±115 |
| H1c | dasar | 567 | 42,2% | 33,7% | +8,5 | +0,26 | 3,41 | +11,2 | ±340 |
| H1c+ | + close 1 jam di atas EMA 55 | 143 | 49,7% | 30,9% | +18,8 | +0,49 | 4,76 | +11,6 | ±85 |
| D2 | dasar | 185 | 43,2% | 35,5% | +7,7 | +0,30 | 2,91 | +6,6 | ±37 |
| D2+ | + Stochastic 4 jam oversold | 101 | 51,5% | 38,8% | +12,7 | +0,54 | 3,45 | +4,6 | ±20 |
| H4c | dasar | 2.296 | 40,8% | 34,6% | +6,1 | +0,22 | 6,75 | +4,8 | ±620 |
| H4c+ | + −DI mingguan di kuintil teratas (tekanan turun mingguan kuat) | 516 | 46,3% | 36,5% | +9,9 | +0,39 | 5,02 | +6,0 | ±140 |
| H4c+ (alt) | + Stochastic harian oversold | 195 | 45,1% | 31,1% | +14,0 | +0,35 | 3,60 | +7,1 | ±53 |
| H1b | dasar | 446 | 40,1% | 34,5% | +5,7 | +0,20 | 2,76 | (flow) | ±270 |
| H1b+ | + close mingguan di bawah SMA 200 | 203 | 45,3% | 32,9% | +12,4 | +0,36 | 3,64 | (flow) | ±120 |

Biaya 0,4% pulang-pergi dalam R (median risk per setup): H1a 0,12; H1c 0,14; D2 0,09; H4c 0,10; H1b 0,15.

Profil fingerprint (deskriptif, di dalam setup works vs tidak): yang paling membedakan di semua setup adalah **volatilitas**
(NATR, ATR Score, Historical Volatility lebih tinggi pada works) dan **risk yang lebih lebar**; disusul momentum mingguan yang
lebih lemah (ROC mingguan lebih negatif) dan bull divergence di 4 jam / harian dalam 30 candle (works lebih tinggi).
