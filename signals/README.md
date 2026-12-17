# Sinyal per saham (riset dan aturan)

Folder ini menyimpan aturan sinyal dan catatan riset yang user minta dicatat (user 2026-12-14: "buat 1 folder deh di git to
save this rule dan pindahkan yg td kita sudah catat kedalamnya"). Skrip yang menghasilkan angkanya tetap di
`verification/research/algo_pick/` (README di sana); data mentah tidak disimpan di Git (dibaca dari dev, hanya baca).

| Isi | Untuk apa |
|---|---|
| [bspa/RULE.md](bspa/RULE.md) | **Aturan BSPA** (Broker Strength × Price Action): pemicu, kondisi, filter, kriteria, gerbang, cara hitung risk/reward, keputusan user |
| [bspa/results/](bspa/results/) | Hasil BSPA: matriks per saham (Excel), aturan per saham dan tanggal sinyalnya (Excel, HTML), matriks 54 saham |
| [pullback/](pullback/README.md) | Strategi pullback teknikal (riset fase 1, baseline untuk sebagian besar saham, KOMPAS100, 1D/4h/1h); metode fingerprint: [METHOD_FINGERPRINT.md](pullback/METHOD_FINGERPRINT.md) |
| [notes/](notes/README.md) | Tiga catatan riset yang diminta dicatat: pola teknikal INDY, deteksi market maker, kelompok kursi Broker Strength |

Rencana terkait: `PLAN.md` BS-PA-SIGNALS dan BROKER-SEAT-GROUPS, `EXEC.md` EXEC-SIGNAL-ENGINE (menunggu go),
`FUTURE_PLAN.md` ALGO-PICK-TECH dan MM-DETECT.
