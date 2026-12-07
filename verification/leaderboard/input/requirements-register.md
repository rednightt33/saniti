# Leaderboard (Flow · Participants · Nego + Cash) — daftar kebutuhan

Status:
- **Done** = ada di file dan sudah dites.
- **Done (tidak dites otomatis)** = ada di file, tetapi belum ada tes otomatis.
- **Open** = belum selesai; perlu keputusan atau backend.

| ID | Kebutuhan | Sumber | Status | Bukti |
|---|---|---|---|---|
| R-01 | File hanya berisi tab Flow, Participants dan Nego + Cash Transaction | Permintaan 6 Des | Done | INT-01, sweep (3 tab) |
| R-02 | Isi ketiga tab sama dengan Leaderboard lengkap | Permintaan 6 Des | Done | INT-03 (0 panel berbeda) |
| R-03 | Semua data masuk lewat satu pintu (`window.EdgeLeaderboard`) | QA backend | Done | INT-01, LIF-01, LIF-06 |
| R-04 | Mode backend tidak pernah memakai dummy; panel tanpa data menyebut data yang ditunggu | QA backend | Done | GAT-01…GAT-05 |
| R-05 | Data yang tidak sesuai kontrak ditolak dengan pesan, bukan digambar | QA backend | Done | CON-01…CON-10 |
| R-06 | Provider async: nomor urut, jawaban lama dibuang, timeout, batal saat dispose, Retry | QA backend | Done | LIF-01…LIF-05 |
| R-07 | Kontrak = SX schema 1 + bagian `ext` (format X), dipangkas untuk tiga tab ini | Pilihan "X" | Done (PROPOSED) | `leaderboard-flow-data-contract.json`, PAR-01…PAR-04 |
| R-08 | z/persentil asing diturunkan dari seri harian bila kolom jadi tidak dikirim | Aturan derive | Done | DER-01 |
| R-09 | Grup broker yang belum dikirim diminta on demand, tanpa mereset filter | Integrasi | Done | LIF-07, PAR-03 |
| R-10 | Satu ukuran = satu angka: hari beli, streak, z dan persentil sektor grup dihitung dari satu seri harian | QA sebelumnya | Done | PAR-03 |
| R-11 | Dispose bersih, tidak ada listener yang bocor saat reload | QA backend | Done | INT-05, INT-06, LIF-05 |
| R-12 | Konteks (tab, sektor, likuiditas, saham, filter grup) bertahan saat data dimuat ulang | Integrasi | Done | INT-04, INT-07, LIF-07 |
| R-13 | Jendela expand: tabel selebar isinya, sisa ruang untuk chart, tanpa kolom Tag kosong | Permintaan 6 Des | Done | sweep (windows), dicek di 1920 px |
| R-14 | Tidak ada overflow, teks rusak, error, atau tepi kartu tidak sejajar di 1440, 1280, 1024, 768 dan 390 px | Preferensi QA | Done | VIS-1280, VIS-1440, QA L01–L15 |
| R-15 | Semua tabel bisa diurutkan lewat header | Preferensi | Done | sweep (sort) |
| R-16 | Scatter f4, p5, b3: Ctrl + drag kotak untuk zoom, semua titik dalam area bernama, drag menggeser, Reset zoom | Permintaan 7 Des | Done | QA Z-*1…5 |
| R-17 | Filter bar bergaya toolbar Broker P&L, kartu putih | Permintaan 5 Des | Done | VIS-1280 |
| R-18 | Definisi *Acc. days 20D* | Calculation spec #1 | Open | di mode backend tampil "—" |
| R-19 | Daftar kelas dan sisi (F/D) tiap broker dari backend (`ext.brokers.cls`, `ext.brokers.type`) | Calculation spec #2 | Open | Kode sudah membaca keduanya; preview memakai dummy |
| R-20 | Endpoint, autentikasi, cache, dan pengiriman seri harian Custom (payload ±22 MB tanpa kompresi) | Backend handoff | Open | belum diukur di jaringan nyata |
| R-21 | Uji dengan backend sungguhan (Level 3/4) | QA backend | Open | tidak diklaim |
| R-22 | Filter Universe (sector / industry / index) di setiap tab | Permintaan 7 Des | Done (index menunggu data) | QA U01–U07 |
| R-23 | Brokers = All \| Chosen; Chosen membuka dialog seperti Broker P&L; pill "+n" | Permintaan 7 Des | Done | QA B01–B16 |
| R-24 | Broker class di Nego + Cash | Permintaan 7 Des | Done | QA S-blk3, G01 |
| R-25 | Chosen dan Broker class tidak bisa aktif bersamaan | Permintaan 7 Des | Done | QA B14, B15 |
| R-26 | Kombinasi filter yang selalu nol tidak bisa dipilih; kartu menyebut filter yang tidak mengubahnya | Temuan QA 7 Des | Done | QA I01–I05, N01–N03, U04 |
| R-27 | Hapus strip "Showing" | Permintaan 7 Des | Done | QA S-* |
| R-28 | Pindah tab ringan | Permintaan 7 Des | Done | QA P01–P03 |
| R-29 | Daftar anggota indeks (LQ45, IDX30, …) untuk kolom Index | Universe | Open | `ext.index` (PROPOSED) |
