# Aturan AI Trader "dua paruh data" (jalur kembali)

Salinan utuh teks tugas kesepuluh AI yang berlaku 2026-12-29 15:34 WIB sampai teks berikutnya dipasang di hari yang sama. Aturan yang lebih lama: `../rules_two_lanes/`, `../rules_before_two_lanes/`.

| Yang diatur | Di folder ini | Sesudahnya |
|---|---|---|
| Data uji | Claude 6 sampai 10 mencari di paruh pertama dan membuktikan di paruh kedua | semua data, untuk semua AI |
| Ukuran lolos | "lolos uji di koin itu" | sekurangnya 30 trade, untung sesudah biaya, lebih baik dari tanpa sinyal, tetap untung tanpa 5% trade terbaiknya |
| Risiko 1% | sesudah lolos uji | sama, dengan ukuran lolos di atas (pilihan B dari user) |
| Hasil uji | satu tabel per uji | satu tabel per aturan, dan strategi menunjuk aturannya |
| Menutup posisi | alasannya saja | juga: sesuai aturan atau di luar aturan (`by_rule`) |

## Cara kembali

1. **Teks:** `python3 verification/ai_trader/rules_two_halves/text.py N` memberi teks AI nomor N; pasang di scheduled task-nya (hanya prompt).
2. **Formulir uji:** ikut `ai-gateway` `c640dfe8` dan `ai-trader-engine` `b92e7d36`. Database boleh tetap; uji yang sudah berisi beberapa aturan hanya terbaca salah satunya oleh versi lama.
