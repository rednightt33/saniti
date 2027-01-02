# Prompt pemasangan: popup Guest dan User free di EDGE, dengan latar blur (v1, 2 Januari 2027)

Salin bagian "PROMPT" ke sesi yang akan membangunnya. Bagian "Konsep" untuk dibaca pemilik.

## Konsep

- Pengguna mengklik sesuatu yang terkunci. Halaman yang sedang ia lihat tetap di tempatnya, **menjadi buram dan gelap**, dan popup muncul di tengah.
- Popup ditutup (X, Esc, "Not now"): blur hilang, pengguna kembali persis di tempat semula.
- **Guest** (belum login) melihat popup daftar/masuk. Tidak ada kata soal berbayar.
- **User free** (login, belum bayar) melihat popup "See when the money flow turns". "See plans" membuka halaman pilih paket, ukuran penuh, tanpa blur.
- Blur dipasang satu kali di kerangka situs, jadi berlaku untuk semua halaman, termasuk halaman yang ditambahkan nanti.

| Bagian | Nilai |
|---|---|
| Blur latar | 9 px |
| Gelap, tema terang | `rgba(15,17,22,.38)` |
| Gelap, tema gelap | `rgba(0,0,0,.58)` |
| Muncul | 0,18 detik; tanpa gerakan bila perangkat meminta "reduce motion" |
| Browser tanpa dukungan blur | latar lebih gelap (`.62`), popup tetap terbaca |

## PROMPT

Pasang popup Guest dan User free di EDGE, **beta dulu**. Baca `AGENTS.md`, `ACCESS_MATRIX.md`, `LIVE_PROMOTION.md` dan `.claude/skills/edge-design-system/` sebelum menulis kode. Tampilan acuannya sudah disetujui pemilik; hasil harus sama 1:1:

- `verification/paywall/final_1_guest_v11.html` (daftar, masuk, kode email, lupa password, selesai)
- `verification/paywall/final_2_user_free_v11.html` (popup, pilih paket, ringkasan, QR, hasil)
- sumbernya di `verification/paywall/src/`; keputusan pemilik di `EXEC.md` baris UD1180.

### 1. Tempat memasang: kerangka situs, sekali

Kotak terkunci sekarang digambar di `apps/edge-bff/static/edge-app.js`: `lockBox`, `LockedDialog` (jendela) dan `LockedTabPage` (tab terkunci penuh). Halaman hanya mengirim pesan `locked` (contoh: `terminal/src/app/locked.ts` `askLocked`, `shared/example-view.ts`). Ganti **isi dan tampilan** kotak itu. Jangan mengubah pesan dari halaman, dan jangan membuat popup di tiap halaman. Kotak Contact support (`kind: "support"`) dan "plan ended" tetap memakai kalimatnya sendiri, dengan latar blur yang sama.

### 2. Latar blur

- Satu lapisan `position: fixed; inset: 0` milik kerangka, di atas bingkai halaman dan menu, di bawah popup, dengan `backdrop-filter: blur(9px)` (dan `-webkit-`) serta warna gelap pada tabel di atas. Sudah dibuktikan di Chromium bahwa lapisan di kerangka memburamkan isi bingkai (iframe). Uji juga di Safari/WebKit dan Firefox.
- Jangan memakai `filter: blur` pada bingkainya: semua halaman harus digambar ulang dan berat saat harga berjalan.
- Selama popup terbuka: halaman dan menu di belakang `inert`, tidak bisa diklik, digulir atau dicapai Tab. Sesudah ditutup, fokus kembali ke tempat klik dan posisi gulir tidak berubah.
- `@supports not (backdrop-filter: blur(1px))`: latar lebih gelap, `.62`.
- **Tab yang terkunci penuh** (Corporate Actions, Broker P&L, Leaderboard, Alerts, Pattern Scan) tidak punya halaman di belakangnya. Usulan: klik di menu **tidak berpindah tab**; popup muncul di atas halaman yang sedang terbuka, dan halaman itu yang buram. Bila alamatnya dibuka langsung, tampilkan latar polos EDGE di belakang popup. Jangan mengambil data yang tidak dimiliki pengguna hanya untuk diburamkan: data di balik blur tetap bisa dibaca dari browser.

### 3. Guest

- Sambungkan ke jalur yang sudah ada, tanpa jalur baru: `/api/v1/auth/register`, `/register/verify`, `/sign-in`, `/password/forgot`, `/password/reset`. Pakai aturan, pesan galat dan perlindungan CSRF dari `RegisterForm`, `LoginForm` dan `ForgotForm` yang sekarang; satu logika untuk popup dan halaman `/login`, `/register`.
- Akun dengan kode authenticator meneruskan ke langkah MFA yang ada.
- **Pendaftaran bisa sedang ditutup** (`/api/v1/auth/config` `registration: false`, keadaan situs live sekarang). Bila ditutup, popup membuka "Sign in" dan menulis "Registration opens soon"; formulir daftar tidak ditampilkan.
- Sesudah berhasil, pengguna tetap di halaman tempat ia mengklik, dengan hak yang dibaca ulang.
- Tidak ada kata paid, plan, upgrade atau free di popup Guest.

### 4. User free

- Popup Money Flow memakai gambar ilustrasi dari sumbernya, bukan data asli, dan tetap menulis "Illustration, not real figures". Tidak ada nama saham, nama broker, nama indikator, "institutional" atau "retail".
- Kalimatnya menjelaskan aliran, bukan ramalan harga. Jangan menambah "leading", "signal" atau janji hasil (hasil ukurnya di `EXEC.md` UD1180).
- "See plans" membuka halaman pilih paket di alamat sendiri, misalnya `/plans`.
- **Tahap 1 berhenti di halaman pilih paket:** harga "Coming soon" dan tombol "Choose" tidak aktif. Ringkasan, QR dan hasil **tidak dipasang** sampai pemilik memberi nama paket, harga, isi, periode, Terms, Privacy, dan akun Midtrans siap. QR contoh tidak boleh tampil ke pengguna.

### 5. Aturan kode

- CSP kerangka: `script-src 'self'`, jadi tidak ada skrip di dalam HTML. CSS final memuat gaya dasar untuk seluruh halaman; ambil hanya bagian popup dan batasi ke kelasnya sendiri, supaya tampilan EDGE yang lain tidak berubah.
- Kalimat masuk ke `static/edge-labels.js`. Huruf Inter sudah ada di EDGE; jangan disisipkan lagi.
- Hak akses tidak berubah. Bila ternyata berubah, perbarui `ACCESS_MATRIX.md`.
- Popup hanya dimuat saat dibutuhkan; anggaran `PAGE_PERFORMANCE.md` berlaku.

### 6. Selesai bila

1. Di Terminal, Overview, Radar, Screener dan satu tab terkunci penuh: klik terkunci memunculkan popup yang benar untuk guest dan user free, dengan halaman di belakangnya buram.
2. Teks halaman di belakang tidak terbaca; popup sendiri tajam. Diukur dari gambar layar, bukan dari nama kelas.
3. Tutup dengan X, Esc dan "Not now": tab, posisi gulir, chart dan fokus sama seperti sebelumnya.
4. Lebar 1440, 1366, 1152, 390 dan 360 px, tema terang dan gelap: popup muat, tidak ada geser ke samping.
5. Dengan harga berjalan di belakang, membuka popup tidak membuat halaman tersendat (catat angkanya, sebelum dan sesudah).
6. Daftar, kode email, masuk, salah password dan pendaftaran tertutup diuji pada database tes.
7. Tes yang ada tetap lulus: `test_guest_browser.py`, `test_3e_locked_tabs_browser.py`, `test_3e_example_browser.py`, `test_live_terminal_locked.py`. Tes yang mengunci kalimat lama diubah bersama alasannya, tidak dilewati.
8. Gambar hasil dan mockup disandingkan dan dikirim ke pemilik **sebelum** meminta izin memasang.

### 7. Urutan dan izin

1. Inspeksi kode terbaru, lalu kirim rencana singkat dan pertanyaan yang tersisa. Tunggu "go".
2. Bangun di branch, uji, kirim gambar berdampingan.
3. Minta izin untuk **beta**. Situs live hanya atas permintaan pemilik, dengan langkah `LIVE_PROMOTION.md`.
4. Catat di `EXEC.md`, `RAILWAY_CHANGELOG.md` dan `verification/records/recheck_ledger.json`.

Jalan kembali: satu saklar yang mengembalikan kotak "Sign in" dan "upgrade" yang lama.
