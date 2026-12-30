# Aturan AI Trader sebelum "dua jalur trade" (jalur kembali)

Dicatat 2026-12-29 atas permintaan user ("catat aturan existing untuk jalur fallback"), sebelum aturan baru dipasang. Berkas di folder ini adalah salinan utuh teks tugas kesepuluh AI yang berlaku sampai saat itu
(sama dengan `apps/ai-gateway/task/` di `fac14db59`).

| Yang diatur | Sebelumnya (folder ini) | Sesudahnya |
|---|---|---|
| Risiko per trade | paling besar 1%, "lebih kecil bila buktinya lemah" | percobaan 0,25%, terbukti sampai 1% |
| Posisi sekaligus | 5 | 5, di antaranya paling banyak 2 percobaan |
| Ide yang hasil ujinya belum jelas | tidak disebut di teks | boleh menjadi percobaan |
| Tidak masuk | "keputusan yang baik bila tidak ada alasan kuat" | "tetap keputusan yang baik bila tidak ada alasan yang masuk akal" |
| Pilihan sesudah uji (Claude 6 sampai 10) | tolak, amati, atau coba | tolak, percobaan, atau terbukti |
| Rebuker (Claude 6 sampai 10) | berusaha menjatuhkan setiap ide dengan angka | sama, tetapi "belum terbukti" saja tidak menolak percobaan |
| Alarm | bebas, juga yang hanya mengamati | sekurangnya satu yang langsung menuju posisi |
| Candle paling panjang | 1D | 4 jam |

Yang tidak berubah: leverage sampai 5x saldo, berhenti sesudah rugi 5% sehari, uji per koin hanya sebagai saran, lama posisi sekitar 3 hari sebagai saran, tema, empat sub-agent, batas panggilan.

## Cara kembali

1. **Aturan trade:** `python3 verification/ai_trader/rules_before_two_lanes/text.py N` memberi teks lama AI nomor N; pasang di scheduled task-nya (hanya prompt, konektornya jangan disentuh). Tanpa memasang ulang service.
2. **Candle harian:** variabel `AI_TRADER_LONGEST_TIMEFRAME=1D` di `ai-gateway`. Bisa dikembalikan sendiri, tanpa mengubah aturan trade. Mesin tetap mencatat candle harian di setiap trade yang selesai, jadi tidak ada yang hilang.
3. Kedua langkah tidak saling bergantung. Trade yang sudah terbuka tetap berjalan dengan stop dan targetnya sendiri. Alarm dan strategi PERCOBAAN yang sudah disimpan tetap ada sampai AI-nya atau pemilik menghapusnya.
