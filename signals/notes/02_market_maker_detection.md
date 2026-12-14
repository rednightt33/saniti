# 2. Siapa pemain besar dan apa yang mereka lakukan

**User 2026-12-13:** "kamu tadi sudah bisa menjawab siapa pemain besar dan apa yang sudah mereka lakukan. Masukkan ini ke
dalam catatan ... Nanti kita akan explore catatan ini dan deep dive further."

- **Metode:** kursi = broker × jenis investor; kursi yang net beli/jual di hari yang sama lebih sering dari kebetulan
  dihubungkan (statistically validated network, Tumminello dkk. 2012), lalu jaringannya dipecah menjadi kelompok. Hanya
  data broker summary; data insider KSEI (pemegang ≥5%) hanya pembanding.
- **Temuan di 14 saham (2021-2026):**
  - kelompok ritel (YP, PD, XC, XL, KK, CC-D, ...) dan asing institusi (AK, BK, CC, ZP, TP; membeli di hari naik) muncul
    di hampir semua saham;
  - di BULL, BIPI, OASA, ITMA, COCO satu kelompok berhimpitan dengan broker pemegang saham ≥5% jauh di atas kebetulan
    (BULL p 0,0002, ITMA < 0,0001); susunan broker yang sama muncul di beberapa saham;
  - BULL dan BIPI punya pasangan cermin penjual-pembeli sekitar Rp 21-24 T (2021-2022), dugaan perputaran volume
    (belum dicek dengan saham beredar dan transfer di luar bursa);
  - ITMA: satu kelompok 87% transaksi, 95% bersisi ganda (ciri memoles volume).
- **Sebagai sinyal:** fase akumulasi/markup/distribusi belum berguna (distribusi hilang terhadap pembanding hari dekat
  puncak).
- **Bukti:** `mm_detect.py`, `mm_vocab.py`, `mm_signals.py`, `GROUPS_BULL_BIPI.md`, `charts/`, `results_vocab_2026-12-13.txt`.
