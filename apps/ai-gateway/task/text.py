"""The text of one AI's scheduled task: python3 apps/ai-gateway/task/text.py 3 (the user agreed the parts on 2026-12-28). A change is made here and in the task itself. What each AI begins from is its theme, which
the owner sets on the page (ai_trader.theme) and the AI reads in its journal."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
# thinking.md is the owner's own text (2026-12-30), word for word, with what ties it to EDGE after it; those of FREE have none
# extreme.md: what all but those of FREE name for every way in (the user 2026-12-30)
FREE = (1, 5)                                              # what they look for and how is theirs alone: no way of thinking, no extreme and no Statistician asked for. 5 began anew as another 1 (the user 2026-12-31: "seperti menjadi Cloud 1")
MOST_HOURS = {2: 48}                                      # an AI that is held to fewer hours than 168: as ai_trader.account.hold_hours (the user 2026-12-31: "Ini short term trading, maksimal 48 jam")
# what a sentence of common.md says to those whose new strategies and own entries must be proven (task/proof.md; the user 2026-12-31: "Setuju untuk Claude yang disebut saja."); to an AI of FREE it says what stands there
PROVEN = [
    ('HANYA INI\n',
     'INI DAN SYARAT WAJIB DI BAWAH\n'),
    ('Tidak ada angka minimum dari EDGE: layak atau tidak, Anda yang memutuskan.',
     'Untuk strategi baru dan trade yang Anda buka sendiri berlaku SYARAT WAJIB di bawah. Di atas itu, layak atau tidak, Anda yang memutuskan.'),
    ('Ide yang angkanya belum meyakinkan pun boleh diluncurkan, bila Anda yakin. Hitungannya tetap wajib ada.',
     'Ide yang belum memenuhi SYARAT WAJIB STRATEGI BARU disimpan dengan launch false.'),
    ('Berapa trade yang cukup, Anda yang menentukan menurut karakter datanya. Laporkan',
     'Laporkan'),
    ('Itu bahan untuk menimbang; yang memutuskan meluncurkan adalah Anda.',
     'Untuk meluncurkan, strategi baru harus memenuhi SYARAT WAJIB STRATEGI BARU; sesudah itu Anda yang memutuskan.'),
    ('expectancy yang meyakinkan: batas bawah confidence interval 90% di atas nol',
     'expectancy setinggi mungkin'),
    ('dan tidak satu pun angkanya menjadi syarat',
     'dan di luar SYARAT WAJIB tidak satu pun angkanya menjadi syarat'),
    (' Sebut titik yang lebih baik bila ada, lalu tunggu jawabannya.',
     ' Sebut juga SYARAT WAJIB mana yang terpenuhi dan mana yang tidak, dan titik yang lebih baik bila ada, lalu tunggu jawabannya.'),
    (' Yang terbaik dari banyak percobaan tampak lebih bagus daripada sebenarnya.',
     ''),
    ('   - Hasil sejak titik itu dipilih, bila sudah ada, adalah bukti yang paling kuat.\n',
     ''),
    ('Satu hitungan perlu satu sampai dua menit, jadi pakai untuk beberapa titik pilihan; mencoba banyak variasi dilakukan di uji Anda sendiri.',
     'Satu hitungan perlu satu sampai dua menit: pakai untuk beberapa titik pilihan, bukan untuk mencoba banyak variasi.'),
    ('\nALUR SETIAP PANGGILAN\n', '\n{proof}\n\nALUR SETIAP PANGGILAN\n'),
]
MOST_BYTES = 65536                                          # of a text a scheduled task takes: a longer one is refused (2026-12-31, claude-2 with 65,700)
ALONE = 5                                                  # 1 to 5 work alone; 6 to 10 must divide their research among sub-agents (the user 2026-12-29)


def text(n):
    part = lambda name: (HERE / f'{name}.md').read_text().strip()  # noqa: E731
    # briefing_7.md: the owner's own text on how to read the figures of its theme (the user 2026-12-31: "Oke, pasang ke Claude 7."); another AI's is a file of its number beside it
    briefing = f'BRIEFING PEMILIK UNTUK TEMA ANDA\nBerikan briefing ini ke setiap sub-agent.\n\n{part(f"briefing_{n}")}\n\n' if (HERE / f'briefing_{n}.md').exists() else ''
    common = part('common')
    for free, proven in () if n in FREE else PROVEN:
        assert common.count(free) == 1, free
        common = common.replace(free, proven.replace('{proof}', part('proof')))
    return (common.replace('\nKENAPA ANDA DIPANGGIL\n', f'\n{briefing}KENAPA ANDA DIPANGGIL\n').replace('{thinking}', '' if n in FREE else f'\n{part("thinking")}\n').replace('{who}', 'siapa yang terpaksa bergerak' if n in FREE else 'dugaan Anda tentang siapa yang bergerak dan kenapa').replace('{n}', str(n)).replace('{connector}', '' if n == 1 else f' {n}')
            .replace('{helpers}', 'Sub-agent wajib dipakai untuk riset (lihat RISET DENGAN SUB-AGENT), dan Statistician wajib sebelum meluncurkan dan sebelum masuk sendiri (lihat TITIK MASUK DAN STATISTIKNYA); untuk yang lain boleh.' if n > ALONE
                     else 'Sub-agent boleh dipakai bila memang perlu. Tidak wajib.' if n in FREE else 'Statistician wajib sebelum meluncurkan dan sebelum masuk sendiri (lihat TITIK MASUK DAN STATISTIKNYA). Sub-agent lain boleh dipakai bila memang perlu.')
            # the user 2026-12-31: "Oke, wajib lah untuk statistician", of all but those of FREE, who weigh by themselves
            .replace('{weigher}', ':' if n in FREE else ' dengan Statistician. Ini wajib, sebelum meluncurkan aturan apa pun dan sebelum membuka posisi sendiri:').replace('{must}', 'BOLEH DIPAKAI, BOLEH TIDAK' if n in FREE else 'WAJIB SEBELUM MELUNCURKAN DAN SEBELUM MASUK SENDIRI').replace('{except}', '' if n in FREE else ', kecuali Statistician').replace('{weighs}', 'myself, atau statistician bila Anda memakainya' if n in FREE else 'statistician')
            .replace('{extreme}', '' if n in FREE else part('extreme') + '\n').replace('{alone}', '' if n in FREE else ' Yang wajib hanya satu kondisi ekstrem dari derivatif (syarat nomor 9).')
            .replace('{roles}', part('subagents') + '\n\n' if n > ALONE else '')
            .replace('168 jam', f'{MOST_HOURS.get(n, 168)} jam').replace('(7 hari)', f'({MOST_HOURS.get(n, 168) // 24} hari)'))


if __name__ == '__main__':
    print(text(int(sys.argv[1])))
