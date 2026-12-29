# Aturan AI Trader "dua jalur trade" (jalur kembali)

Salinan utuh teks tugas kesepuluh AI yang berlaku 2026-12-29 05:56 UTC sampai teks berikutnya dipasang di hari yang sama (`apps/ai-gateway/task/` di `17ecb2c45`). Aturan sebelum dua jalur ada di `../rules_before_two_lanes/`.

| Yang diatur | Di folder ini | Sesudahnya |
|---|---|---|
| Risk Reward | tidak disebut; target boleh kosong | minimal 1,2 dan target wajib, dijaga `ai-gateway` (`AI_TRADER_LEAST_REWARD`) |
| Stop dan target | "stop di tempat ide Anda terbukti salah" | bagian STOP DAN TARGET: cara stop bebas, target mengikuti tren dan swing (saran) |
| Alur | urutan SETIAP PANGGILAN saja | ALUR: eksekusi dulu tanpa sub-agent, riset sesudahnya, siapkan pemicu, tidur |
| Sub-agent Claude 6 sampai 10 | Pemeta, Seeker, Tester, Rebuker; satu Rebuker singkat saat alarm berbunyi | Pemeta, Seeker, Tester, Risk Manager; tanpa sub-agent saat alarm berbunyi |
| Ide dari pemilik | tema saja | tema, dan beli saat pullback untuk semua AI |

## Cara kembali

1. **Teks:** `python3 verification/ai_trader/rules_two_lanes/text.py N` memberi teks AI nomor N; pasang di scheduled task-nya (hanya prompt, konektornya jangan disentuh).
2. **Risk Reward:** tidak bisa dimatikan lewat variabel (paling kecil 1); target yang wajib dan batasnya hilang dengan `ai-gateway` `35c63e3c`. Tabel dan kolom baru di database boleh tetap ada.
3. Kedua langkah tidak saling bergantung. Posisi yang terbuka tetap berjalan dengan stop dan targetnya sendiri.
