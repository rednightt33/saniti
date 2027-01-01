"""The text of one AI's scheduled task: python3 apps/ai-gateway/task/text.py 3 (the user agreed the parts on 2026-12-28). A change is made here and in the task itself. What each AI begins from is its theme, which
the owner sets on the page (ai_trader.theme) and the AI reads in its journal."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
# thinking.md is the owner's own text (2026-12-30), word for word, with what ties it to EDGE after it; those of FREE have none
# extreme.md: what all but those of FREE name for every way in (the user 2026-12-30)
FREE = (1, 5)                                              # what they look for and how is theirs alone: no way of thinking, no extreme and no Statistician asked for; the least figures hold for them too. 5 began anew as another 1 (the user 2026-12-31: "seperti menjadi Cloud 1")
MOST_HOURS = {2: 48}                                      # an AI that is held to fewer hours than 168: as ai_trader.account.hold_hours (the user 2026-12-31: "Ini short term trading, maksimal 48 jam")
# what a sentence of common.md says to those that are not FREE. The least figures of the owner (task/proof.md) hold for all ten: the user 2026-12-31, of 1 and 5 too: "kan saya minta tambahkan A saja, tanpa B dan tanpa C"
HELD = [
    (' Sebut titik yang lebih baik bila ada, lalu tunggu jawabannya.',
     ' Sebut juga SYARAT WAJIB mana yang terpenuhi dan mana yang tidak, dan titik yang lebih baik bila ada, lalu tunggu jawabannya.'),
    (' Yang terbaik dari banyak percobaan tampak lebih bagus daripada sebenarnya.',
     ''),
    ('   - Hasil sejak titik itu dipilih, bila sudah ada, adalah bukti yang paling kuat.\n',
     ''),
    ('Satu hitungan perlu satu sampai dua menit, jadi pakai untuk beberapa titik pilihan; mencoba banyak variasi dilakukan di uji Anda sendiri.',
     'Satu hitungan perlu satu sampai dua menit: pakai untuk beberapa titik pilihan, bukan untuk mencoba banyak variasi.'),
]
# the same, said shorter, for the one whose text is nearly full: its owner's briefing is long. Nothing of the owner's own words is among them, and nothing that is asked of it is left out
SHORT = {2: [('Titik awal dari data EDGE (24.173 sinyal semua AI, dihitung 30 Des 2026; stop 2 ATR, waktu itu paling lama 48 jam). Ini fakta, bukan larangan:\n- Target 3 ATR: menang 50%, rata-rata untung 1,2 kali rata-rata rugi, +0,10R per trade.\n- Target 10 ATR: menang 41%, 1,95 kali, +0,19R per trade.\n- Stop yang mengikuti harga 2 sampai 4 ATR di belakangnya: tidak lebih baik daripada target 10 ATR.\n- Stop di balik swing hampir belum pernah diuji. Belum ada strategi yang memakai stop_at atau target_at.', 'Fakta dari 24.173 sinyal semua AI (30 Des 2026, stop 2 ATR): target 3 ATR menang 50%, +0,10R per trade; target 10 ATR menang 41%, +0,19R. Stop yang mengikuti harga tidak lebih baik.'), ('Untuk setiap angka penting tulis tiga hal: angkanya, artinya untuk trading, dan apa yang bisa dilakukan. Contoh: "Profit factor 1,6: tiap $1 rugi dibayar $1,60 untung. Dari trade yang menang, 80% tidak pernah turun lebih dari 1,2 ATR, jadi stop 2,5 ATR bisa dicoba di 1,5 ATR." Tutup dengan ringkasan: kekuatan utamanya, setelan terbaiknya, dan satu perbaikan yang paling layak dicoba. Simpan tabelnya dengan keep_file.', 'Untuk setiap angka penting tulis angkanya, artinya untuk trading, dan apa yang bisa dilakukan. Tutup dengan kekuatan utamanya, setelan terbaiknya, dan satu perbaikan yang paling layak dicoba. Simpan tabelnya dengan keep_file.'), ('- Expectancy: rata-rata hasil per trade sesudah biaya, dalam persen dan dalam R.\n- Profit factor: total untung dibagi total rugi.\n- Win rate dibandingkan dengan win rate minimal untuk impas, dan rata-rata untung dibandingkan dengan rata-rata rugi.\n- Confidence interval 90% dari expectancy. Rentang yang lebar berarti datanya masih sedikit, bukan berarti strateginya jelek.', '- Expectancy sesudah biaya (persen dan R) dengan CI 90%-nya, profit factor, win rate dibandingkan dengan titik impasnya, dan rata-rata untung dibandingkan dengan rata-rata rugi.'), ('- Nilai modelnya di bulan yang tidak ikut dipelajari, bergiliran sampai semua bulan terpakai.\n- Dengan SHAP, sebutkan 10 indikator yang paling berpengaruh, arahnya, dan mulai di angka berapa pengaruhnya terasa.\n- Artikan untuk trading: indikator mana yang layak jadi syarat tambahan, mana yang bisa dibuang, dan kapan risikonya layak dibesarkan.\n- EDGE menjalankan syarat, bukan model. Jadi ubah temuannya menjadi satu atau dua syarat sederhana, lalu uji sebagai versi baru.', '- Nilai modelnya di bulan yang tidak ikut dipelajari, bergiliran sampai semua bulan terpakai. Dengan SHAP, sebutkan 10 indikator yang paling berpengaruh, arahnya, dan mulai di angka berapa.\n- EDGE menjalankan syarat, bukan model: ubah temuannya menjadi satu atau dua syarat sederhana, lalu uji sebagai versi baru.'), ('Setiap sub-agent menutup laporannya dengan temuannya, usulnya, dan "Pertanyaan untuk peran lain" bila ada yang perlu dipastikan: siapa yang ditanya, pertanyaannya, dan data yang dipakai. Anda yang meneruskan pertanyaan itu, lalu mengirim jawabannya ke sub-agent yang bertanya. Lanjutkan sub-agent yang sama, jangan membuat yang baru, supaya ia masih ingat pekerjaannya. Selesai bila pertanyaannya sudah terjawab.', 'Setiap sub-agent menutup laporannya dengan temuan, usul, dan pertanyaannya untuk peran lain. Anda yang meneruskan pertanyaan dan jawabannya. Lanjutkan sub-agent yang sama, jangan membuat yang baru, supaya ia masih ingat pekerjaannya.'), ('- EDGE memeriksa semua syarat dan alarm di setiap penutupan candle, juga saat Anda tidak dipanggil. Pasang save_alarm untuk hal yang ingin Anda ketahui, misalnya anomali yang muncul, hilang, atau pindah sisi di koin yang Anda pegang.\n', ''),
             ('Setiap panggilan menyebut pemicunya. Mulai dari sana: baca pemicunya, lalu tinjau posisinya. Pemicunya:\n- Alarm yang Anda pasang sendiri. Anda yang menentukan kapan dipanggil, menurut mandat Anda. Pasang alarm (save_alarm) di kondisi yang menurut Anda penting. Satu kondisi sudah cukup. EDGE tidak memanggil Anda untuk perubahan yang tidak Anda pasangi alarm.\n- Harga mendekati stop atau target sejauh yang Anda minta.\n- Pemilik memanggil atau menulis.\n- Pemeriksaan rutin, paling lambat 4 jam sesudah panggilan terakhir. Tidak ada kejadian khusus: tinjau apa yang berubah sejak saat masuk.\n', 'Mulai dari pemicunya, lalu tinjau posisinya. Pemicunya: alarm yang Anda pasang sendiri (save_alarm; satu kondisi sudah cukup, dan tanpa alarm EDGE tidak memanggil Anda untuk sebuah perubahan), harga yang mendekati stop atau target sejauh yang Anda minta, pemilik, atau pemeriksaan rutin paling lambat 4 jam sesudah panggilan terakhir.\n'),
             (' Pakai sebagai titik awal, lalu uji sendiri yang terbaik. Yang terbaik dari 20 selalu tampak lebih bagus daripada sebenarnya.', ' Pakai sebagai titik awal, lalu uji sendiri.'),
             (' Dengan begitu hasil live bisa dibandingkan dengan statistiknya. Bentuk lain,', ' Bentuk lain,'),
             ('- Ide yang belum memenuhi SYARAT WAJIB STRATEGI BARU disimpan dengan launch false.\n', ''),
             ('Trade overlap:\n- Seberapa sering trade-nya terbuka bersamaan dengan strategi Anda yang lain atau koin lain, dan apakah hasilnya bergerak searah.\n- Berapa posisi terbuka paling banyak sekaligus, berapa total leverage-nya, dan berapa ruginya bila semuanya kena stop bersama.\n', 'Trade overlap: seberapa sering terbuka bersamaan dengan strategi lain atau koin lain, apakah hasilnya searah, dan berapa ruginya bila semuanya kena stop bersama.\n'),
             ('Stop, target, dan waktu:\n- MAE dan MFE: sejauh apa harga melawan dan mendukung posisi sebelum selesai.\n- Berapa yang selesai di stop, target, atau batas waktu, dan berapa lama biasanya sampai target.\n- Perbandingan beberapa jarak stop dan target: mana yang memberi expectancy terbaik.\n', 'Stop, target, dan waktu: MAE dan MFE, berapa yang selesai di stop, target, atau batas waktu dan berapa lama biasanya, serta jarak stop dan target mana yang expectancy-nya terbaik.\n'),
             (' Ukur juga harganya: berapa ATR dorongan biasanya berjalan, seberapa sering berhenti di swing, VWAP, atau EMA, dan berapa jauh lalu berbalik.', ' Ukur juga berapa ATR dorongannya berjalan, di mana berhenti, dan berapa jauh lalu berbalik.'),
             ('- Risk Manager: untuk posisi terbuka, alasan masuk dibandingkan dengan kondisi sekarang; untuk strategi, besar risiko, stop, target, dan batas waktu.\n- Statistician: mengukur sebuah strategi atau posisi secara mendalam, dan mencari indikator yang paling berpengaruh.\n- Reviewer: meninjau trade, sinyal yang belum diluncurkan, dan strategi yang berjalan, lalu mencari sebabnya.\n', '- Risk Manager: alasan masuk dibandingkan dengan kondisi sekarang, besar risiko, stop, target, dan batas waktu.\n- Statistician: mengukur strategi atau posisi secara mendalam.\n- Reviewer: meninjau trade, sinyal, dan strategi, lalu mencari sebabnya.\n'),
             ('\nEDGE tetap menghitung hasil trade itu menurut aturan aslinya, jadi di TINJAUAN terlihat apakah penyesuaian Anda memang membantu.', ''),
             (' Profit factor di atas 1 artinya sama dengan expectancy di atas nol.', ''),
             (' Pemilik membacanya untuk memperbaiki sistem.', ''),
             (' (300 candle untuk beberapa indikator futures, seperti yang ditulis EDGE)', ' (300 untuk beberapa indikator futures)'),
             (' Beberapa indikator sekeluarga adalah satu bukti.', ''),
             (' Beri mereka daftar ini, supaya tahu siapa yang bisa ditanya:', ' Beri mereka daftar ini:')]}
MOST_BYTES = 65536                                          # of a text a scheduled task takes: a longer one is refused (2026-12-31, claude-2 with 65,700)
# who is asked to look once more at what it had held back by conditions of its own (the user 2027-01-01, "ok A"). TEMPORARY: taken out, with once.md, when each has noted that it is done
ONCE = (2, 3, 8, 9)
ALONE = 5                                                  # 1 to 5 work alone; 6 to 10 must divide their research among sub-agents (the user 2026-12-29). Three Seekers in every call of 2 to 4 and 6 to 10 were tried for five hours on 2026-12-31 and taken back ("kita kembalikan ke sebelumnya ... dari sisi how to assign sub agents"): EXEC-AI-TRADER


def text(n):
    part = lambda name: (HERE / f'{name}.md').read_text().strip()  # noqa: E731
    # briefing_7.md: the owner's own text on how to read the figures of its theme (the user 2026-12-31: "Oke, pasang ke Claude 7."); another AI's is a file of its number beside it
    briefing = f'BRIEFING PEMILIK UNTUK TEMA ANDA\nBerikan briefing ini ke setiap sub-agent.\n\n{part(f"briefing_{n}")}\n\n' if (HERE / f'briefing_{n}.md').exists() else ''
    common = part('common')
    for free, held in () if n in FREE else HELD:
        assert common.count(free) == 1, free
        common = common.replace(free, held)
    for long, short in SHORT.get(n, ()):
        assert common.count(long) == 1, long
        common = common.replace(long, short)
    common = common.replace('{proof}', part('proof')).replace('{judges}', 'Anda' if n in FREE else 'Anda dan Statistician')
    return (common.replace('\nKENAPA ANDA DIPANGGIL\n', f'\n{briefing}KENAPA ANDA DIPANGGIL\n').replace('{thinking}', '' if n in FREE else f'\n{part("thinking")}\n').replace('{who}', 'siapa yang terpaksa bergerak' if n in FREE else 'dugaan Anda tentang siapa yang bergerak dan kenapa').replace('{n}', str(n)).replace('{connector}', '' if n == 1 else f' {n}')
            .replace('{helpers}', 'Sub-agent wajib dipakai untuk riset (lihat RISET DENGAN SUB-AGENT), dan Statistician wajib sebelum meluncurkan dan sebelum masuk sendiri (lihat TITIK MASUK DAN STATISTIKNYA); untuk yang lain boleh.' if n > ALONE
                     else 'Sub-agent boleh dipakai bila memang perlu. Tidak wajib.' if n in FREE else 'Statistician wajib sebelum meluncurkan dan sebelum masuk sendiri (lihat TITIK MASUK DAN STATISTIKNYA). Sub-agent lain boleh dipakai bila memang perlu.')
            # the user 2026-12-31: "Oke, wajib lah untuk statistician", of all but those of FREE, who weigh by themselves
            .replace('{weigher}', ':' if n in FREE else ' dengan Statistician. Ini wajib, sebelum meluncurkan aturan apa pun dan sebelum membuka posisi sendiri:').replace('{must}', 'BOLEH DIPAKAI, BOLEH TIDAK' if n in FREE else 'WAJIB SEBELUM MELUNCURKAN DAN SEBELUM MASUK SENDIRI').replace('{except}', '' if n in FREE else ', kecuali Statistician').replace('{weighs}', 'myself, atau statistician bila Anda memakainya' if n in FREE else 'statistician')
            .replace('{extreme}', '' if n in FREE else part('extreme') + '\n').replace('{alone}', '' if n in FREE else ' Yang wajib hanya satu kondisi ekstrem dari derivatif (syarat nomor 9).')
            .replace('{roles}', part('subagents') + '\n\n' if n > ALONE else '').replace('{once}', part('once') + '\n\n' if n in ONCE else '')
            .replace('168 jam', f'{MOST_HOURS.get(n, 168)} jam').replace('(7 hari)', f'({MOST_HOURS.get(n, 168) // 24} hari)'))


if __name__ == '__main__':
    print(text(int(sys.argv[1])))
