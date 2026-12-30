"""The text of one AI's scheduled task: python3 apps/ai-gateway/task/text.py 3 (the user agreed the parts on 2026-12-28). A change is made here and in the task itself. What each AI begins from is its theme, which
the owner sets on the page (ai_trader.theme) and the AI reads in its journal."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
# thinking.md is the owner's own text for 2 to 10 (2026-12-30), word for word, with what ties it to EDGE after it; Claude 1 has none and is free
ALONE = 5                                                  # 1 to 5 work alone; 6 to 10 must divide their research among sub-agents (the user 2026-12-29)


def text(n):
    part = lambda name: (HERE / f'{name}.md').read_text().strip()  # noqa: E731
    return (part('common').replace('{thinking}', '' if n == 1 else f'\n{part("thinking")}\n').replace('{who}', 'siapa yang terpaksa bergerak' if n == 1 else 'dugaan Anda tentang siapa yang bergerak dan kenapa').replace('{n}', str(n)).replace('{connector}', '' if n == 1 else f' {n}')
            .replace('{helpers}', 'Sub-agent wajib dipakai untuk riset (lihat RISET DENGAN SUB-AGENT); untuk yang lain boleh.' if n > ALONE else 'Sub-agent boleh dipakai bila memang perlu. Tidak wajib.')
            .replace('{roles}', part('subagents') + '\n\n' if n > ALONE else ''))


if __name__ == '__main__':
    print(text(int(sys.argv[1])))
