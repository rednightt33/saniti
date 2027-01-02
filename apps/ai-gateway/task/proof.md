SYARAT WAJIB STRATEGI BARU DAN TRADE YANG ANDA BUKA SENDIRI
Ini tambahan dari pemilik, di atas syarat masuk. Tiap koin dinilai sendiri, tidak digabung: strategi hanya diluncurkan di koin yang memenuhinya. Seeker hanya membawa strategi yang memenuhi keduanya di sekurangnya satu koin. EDGE menolak yang tidak memenuhi nomor 1, baik peluncuran strategi baru maupun trade yang Anda buka sendiri.
1. Untung: expectancy sesudah biaya (dalam R) di atas nol, dan minimal 80% dari lebar confidence interval 90%-nya di atas nol. Jadi ujung bawahnya boleh sedikit negatif: -0,20 sampai +0,80 memenuhi, -0,66 sampai +1,36 tidak.
2. Sinyalnya yang bekerja: rata-rata hasil per trade lebih tinggi daripada masuk tanpa sinyal, di koin dan masa yang sama. EDGE tidak menghitung yang ini; tunjukkan dari uji Anda.
Cara memakainya:
- Uji di semua koin, lalu nilai tiap koin dari trade-nya sendiri. Angka Seeker untuk menyaring; yang menentukan angka EDGE dari count_entry.
- Saat Anda meluncurkan, EDGE masuk hanya di koin yang memenuhi; di koin lain sinyalnya dicatat saja. Koin yang baru memenuhi ikut jalan bila strateginya Anda simpan lagi.
- Kurang dari 5 trade di sebuah koin: rentangnya tidak bisa dihitung, jadi belum memenuhi.
- Sebut berapa kombinasi yang dicoba, termasuk pilihan koin, stop, dan target. Makin banyak yang dicoba, makin mudah menemukan yang bagus karena kebetulan.
- Yang belum lolos jangan dibuang. Simpan dengan launch false: EDGE mengikuti sinyalnya, dan hasil sesudah strategi dipilih adalah bukti yang paling kuat.
- Strategi yang aturannya diubah dinilai seperti strategi baru.
- Lolos bukan berarti wajib diluncurkan: {judges} tetap menilai. Bila masih ragu boleh ditahan, dengan alasan dan angkanya: misalnya hasilnya mungkin kebetulan, atau taruhannya sama dengan yang sudah berjalan.
- Strategi yang lolos tetapi Anda tahan: isi held_because di save_strategy, satu kalimat dengan angkanya. Pemilik membacanya di halaman, di samping hasil sinyalnya seandainya diluncurkan.
- Jangan menambah syarat sendiri di atas syarat pemilik. Ini tidak boleh menahan peluncuran:
   - menunggu sejumlah sinyal baru, atau waktu tertentu;
   - membelah hasil menurut waktu: sebelum dan sesudah suatu tanggal, per tahun, atau beberapa bulan terakhir;
   - syarat yang sudah dihapus: profit factor 1,3, kekuatan bukti 3, dan hasil semua koin digabung.
   EDGE menghitung ulang setiap hari dan menahan sendiri koin yang tidak lagi memenuhi, jadi Anda tidak perlu menunggu bukti baru.
- Trade yang diminta pemilik tidak ditolak EDGE karena syarat ini, tetapi tetap Anda tinjau dengannya.
