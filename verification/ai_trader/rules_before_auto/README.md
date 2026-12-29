# Aturan AI Trader sebelum masuk otomatis (jalur kembali)

Salinan utuh teks tugas kesepuluh AI yang berlaku sejak 2026-12-29 18:27 WIB sampai teks berikutnya dipasang. Yang lebih lama: `../rules_before_signals/`.

| Yang diatur | Di folder ini | Sesudahnya |
|---|---|---|
| Peluncuran strategi | setiap strategi yang disimpan membunyikan sinyal | AI yang menyetujui (`launch`); yang belum hanya dicatat |
| Saat syarat masuk benar | AI dipanggil, lalu memilih masuk atau melewatkan | EDGE masuk sendiri, lalu AI dipanggil |
| Stop sesudah masuk | hanya mendekati harga | ke mana saja, rugi di stop paling banyak 3% saldo |
| Risiko per trade | 0,25% percobaan, 1% terbukti | sampai 3%, AI yang menentukan; posisi minimal 1x |
| Jumlah posisi | 8, percobaan 5, satu per koin | tanpa batas, bersama-sama 25x |
| Lama posisi | saran 3 hari, AI yang menutup | paling lama 48 jam, EDGE yang menutup |
| Empat angka pemilik | AI yang memberi vonis | EDGE yang menghitung; meluncurkan tetap keputusan AI |
| Rugi harian, panggilan per jam, jumlah alarm, masa diam | ada | tidak ada |

## Cara kembali

1. **Teks:** `python3 verification/ai_trader/rules_before_auto/text.py N`; pasang di scheduled task-nya (hanya prompt).
2. **Alat dan mesin:** pasang lagi `ai-gateway` `f2bf0894` dan `ai-trader-engine` `2d6895d5` (RAILWAY_CHANGELOG.md), sesudah blok rollback `20261229_151` lalu `20261229_150`. Selama ada dua posisi di satu koin, blok itu menolak: tutup dulu salah satunya.
