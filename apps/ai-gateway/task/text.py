"""The text of one AI's scheduled task: python3 apps/ai-gateway/task/text.py 3 (the user agreed the parts on 2026-12-28). A change is made here and in the task itself."""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def text(n):
    focus = json.loads((HERE / 'focus.json').read_text())[str(n)]
    own = 'FOKUS ANDA\nBebas: Anda memilih sendiri apa yang dicari.' if focus is None else (HERE / 'market_maker.md').read_text().strip().replace('{title}', focus[0]).replace('{focus}', focus[1])
    return (HERE / 'common.md').read_text().strip().replace('{focus}', own).replace('{n}', str(n)).replace('{connector}', '' if n == 1 else f' {n}')


if __name__ == '__main__':
    print(text(int(sys.argv[1])))
