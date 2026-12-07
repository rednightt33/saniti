# Leaderboard (Flow · Participants · Nego + Cash) — spesifikasi perhitungan

Rumus berlaku untuk backend (kalau backend mengirim kolom jadi) dan untuk halaman (kalau halaman menurunkannya sendiri dari `ext.daily`). Keduanya harus memberi angka yang sama. Tes `DER-01` membandingkan z dan persentil yang dihitung halaman dengan hitungan Python yang ditulis terpisah dari spesifikasi ini (selisih relatif ≤ 1e-6).

Semua flow memakai Regular board kecuali disebut lain. Rupiah tanpa pembagi ribuan. Nilai kosong = `null`.

## Flow

| Ukuran | Rumus | Panel |
|---|---|---|
| Foreign net | foreign buy − foreign sell (Rp) | f1, f4, P1–P4 |
| Net ÷ nilai | net jendela ÷ (nilai transaksi rata-rata 20D × jumlah sesi) × 100 | tag f1, f4, p5 |
| Foreign buy ÷ sell | foreign buy ÷ foreign sell; hanya bila buy + sell ≥ Rp 1 M | f2 |
| Top-3 score | (Σ net 3 broker net-buy terbesar − Σ \|net\| 3 broker net-sell terbesar) ÷ total buy × 100. Garis acuan FL24: ≥ +10 Big Acc, ≥ +6 Acc, −6…+6 Neutral, ≤ −6 Dist, ≤ −10 Big Dist | f3 |
| k | jumlah broker dengan net > 0 di jendela | f5 |
| CR3 | net 3 pembeli terbesar ÷ total net semua pembeli (0–1) | f5 |
| Skor f5 | CR3 − 3/k, diperingkat dalam 5 kelompok k (k ≥ 10); jendela panjang menjumlah net per broker di jendela itu | f5 |
| Inst − retail | (net broker institution-heavy − net broker retail-heavy) ÷ total buy × 100 (FL34) | f6 |
| Foreign z 5 sesi | jumlah net 5 sesi hari ini dibanding semua jumlah 5 sesi bergulir dalam 252 sesi sebelumnya: (now − mean) ÷ SD sampel; minimal 60 pembanding | tag f4, Participants |
| Foreign persentil 5 sesi | jumlah pembanding < now ÷ banyaknya × 100 | idem |
| Jendela Custom | jumlah (net) atau rata-rata (skor) dari seri harian `ext.daily.*` antara dua tanggal yang dipilih | f1, f2, f3, f6 |

## Participants (grup broker)

- **Seri harian grup** = net grup per sesi. Foreign = `daily.fnet`; Domestic = −`daily.fnet`; grup lain = `ext.groups[k].daily.fnet`.
- **Hari beli 20 / 5 / 60** = banyaknya sesi dengan net grup > 0 dalam 20 / 5 / 60 sesi terakhir. **Streak** = sesi berturut-turut dengan tanda yang sama sampai hari ini.
- **z dan persentil per saham**: Foreign/Domestic memakai foreign z dan persentil 5 sesi (Domestic: tanda z dibalik, persentil = 100 − p). Grup lain: `ext.groups[k].stocks.z5 / pctl5`.
- **Persentil sektor (p3)** = net sektor di jendela ini dibanding semua jendela sepanjang sama dalam 252 sesi sebelumnya, dari penjumlahan seri harian saham di sektor itu. Kosong bila pembandingnya kurang dari 60.
- **Share grup (p1)** = (buy grup + sell grup) ÷ (2 × turnover pasar) × 100.
- **Rotasi sektor (p2)** = net sektor 5 sesi terakhir dibanding 5 sesi sebelumnya, dari seri harian.

## Nego + Cash Transaction

- Satu event = satu crossing Nego atau Cash: tanggal, saham, nilai, premi terhadap close Regular, broker pembeli/penjual, dan apakah masing-masing asing.
- **Premi tertimbang** = Σ(premi × nilai) ÷ Σ nilai. Kosong bila ada event tanpa premi.
- **× own 1Y avg (b3)** = nilai non-regular jendela ini ÷ rata-rata nilai jendela sepanjang sama dalam 1 tahun.
- **Foreign non-regular vs Regular (b6)** = net asing dari event (beli asing − jual asing) dibanding net asing Regular board dari SX.
- Filter **Per stock, at least** (Any / Rp 1 M / Rp 10 M) berlaku untuk jumlah nilai per saham di jendela.

## Keputusan terbuka

1. **Acc. days 20D** (tabel *Most consistent buying*): definisinya belum ada. Di preview masih dummy (ditandai †); di mode backend tampil "—".
2. **Daftar kelas broker** (institution-heavy / retail-heavy / mixed): siapa yang memelihara daftar dan seberapa sering berubah. Dipakai f6 dan filter Broker class.
3. **Grup "Chosen"** berisi kode broker pilihan bebas, jadi backend perlu endpoint per grup (on demand), bukan file statis.
4. **Seri harian untuk jendela Custom** (`fgross`, `tb3`, `ir`) membuat payload besar (lihat handoff). Perlu diputuskan: dikirim di awal, atau baru diminta saat pengguna memilih Custom.
5. **Histori event non-regular** untuk b3 (rata-rata 1 tahun): sampai berapa jauh ke belakang backend menyimpan event.
