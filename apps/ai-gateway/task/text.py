"""The text of one AI's scheduled task: python3 apps/ai-gateway/task/text.py 3 (the user agreed the parts on 2026-12-28). A change is made here and in the task itself."""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


TWINS = 5                                                  # 6 to 10 carry the focus of 1 to 5 and differ in one thing, their sub-agents (the user 2026-12-29), so that the two can be compared


def text(n):
    focus, helped = json.loads((HERE / 'focus.json').read_text())[str(n - TWINS if n > TWINS else n)], n > TWINS
    own = 'FOKUS ANDA\nBebas: Anda memilih sendiri apa yang dicari.' if focus is None else (HERE / 'market_maker.md').read_text().strip().replace('{title}', focus[0]).replace('{focus}', focus[1])
    return ((HERE / 'common.md').read_text().strip().replace('{focus}', own).replace('{n}', str(n)).replace('{connector}', '' if n == 1 else f' {n}')
            .replace('{helpers}', 'Sub-agent wajib dipakai untuk riset; aturannya di bagian SUB-AGENT.' if helped else 'Sub-agent boleh dipakai bila memang perlu. Tidak wajib.')
            .replace('{roles}', (HERE / 'subagents.md').read_text().strip() + '\n\n' if helped else ''))


if __name__ == '__main__':
    print(text(int(sys.argv[1])))
