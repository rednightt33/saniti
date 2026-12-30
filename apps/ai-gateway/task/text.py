"""The text of one AI's scheduled task: python3 apps/ai-gateway/task/text.py 3 (the user agreed the parts on 2026-12-28). A change is made here and in the task itself. What each AI begins from is its theme, which
the owner sets on the page (ai_trader.theme) and the AI reads in its journal."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
# thinking.md is the owner's own text for 2 to 10 (2026-12-30), word for word, with what ties it to EDGE after it; Claude 1 has none and is free
# extreme.md: what 2 to 10 name for every way in (the user 2026-12-30); Claude 1 is free of it
ALONE = 5                                                  # 1 to 5 work alone; 6 to 10 must divide their research among sub-agents (the user 2026-12-29)


def text(n):
    part = lambda name: (HERE / f'{name}.md').read_text().strip()  # noqa: E731
    # briefing_7.md: the owner's own text on how to read the figures of its theme (the user 2026-12-31: "Oke, pasang ke Claude 7."); another AI's is a file of its number beside it
    briefing = f'BRIEFING PEMILIK UNTUK TEMA ANDA\nBerikan briefing ini ke setiap sub-agent.\n\n{part(f"briefing_{n}")}\n\n' if (HERE / f'briefing_{n}.md').exists() else ''
    return (part('common').replace('\nKENAPA ANDA DIPANGGIL\n', f'\n{briefing}KENAPA ANDA DIPANGGIL\n').replace('{thinking}', '' if n == 1 else f'\n{part("thinking")}\n').replace('{who}', 'siapa yang terpaksa bergerak' if n == 1 else 'dugaan Anda tentang siapa yang bergerak dan kenapa').replace('{n}', str(n)).replace('{connector}', '' if n == 1 else f' {n}')
            .replace('{helpers}', 'Sub-agent wajib dipakai untuk riset (lihat RISET DENGAN SUB-AGENT), dan Statistician wajib sebelum meluncurkan dan sebelum masuk sendiri (lihat TITIK MASUK DAN STATISTIKNYA); untuk yang lain boleh.' if n > ALONE
                     else 'Sub-agent boleh dipakai bila memang perlu. Tidak wajib.' if n == 1 else 'Statistician wajib sebelum meluncurkan dan sebelum masuk sendiri (lihat TITIK MASUK DAN STATISTIKNYA). Sub-agent lain boleh dipakai bila memang perlu.')
            # the user 2026-12-31: "Oke, wajib lah untuk statistician", of 2 to 10; Claude 1 weighs by itself
            .replace('{weigher}', ':' if n == 1 else ' dengan Statistician. Ini wajib, sebelum meluncurkan aturan apa pun dan sebelum membuka posisi sendiri:').replace('{must}', 'BOLEH DIPAKAI, BOLEH TIDAK' if n == 1 else 'WAJIB SEBELUM MELUNCURKAN DAN SEBELUM MASUK SENDIRI').replace('{except}', '' if n == 1 else ', kecuali Statistician').replace('{weighs}', 'myself, atau statistician bila Anda memakainya' if n == 1 else 'statistician')
            .replace('{extreme}', '' if n == 1 else part('extreme') + '\n').replace('{alone}', '' if n == 1 else ' Yang wajib hanya satu kondisi ekstrem dari derivatif (syarat nomor 9).')
            .replace('{roles}', part('subagents') + '\n\n' if n > ALONE else ''))


if __name__ == '__main__':
    print(text(int(sys.argv[1])))
