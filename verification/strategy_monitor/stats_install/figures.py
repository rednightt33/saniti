"""The same figures counted anew, in another language, from the same answers."""
import json, subprocess, sys
from pathlib import Path
H = Path(__file__).resolve().parent; f = sys.argv[1]
L = [json.loads(l[l.index('STATS [') + 6:]) for l in open(f) if 'STATS [' in l]
page = json.loads(subprocess.run(['node', '--experimental-strip-types', '--no-warnings', '--import', str(H.parents[2] / 'apps/backtest-worker/loader/register.mjs'), str(H / 'figures.mjs'), f], capture_output=True, text=True, check=True).stdout)
def mine(T):
    w = [x[2] for x in T if x[2] > 0]; l = [x[2] for x in T if x[2] <= 0]; n = len(T); bal = top = 1.0; free = -1; worst = 0.0; run = long = 0
    for a, z, p, _ in T:
        if a >= free: free = z; bal *= 1 + p / 100
        top = max(top, bal); worst = min(worst, bal / top - 1); run = run + 1 if p <= 0 else 0; long = max(long, run)
    return [n, 100 * len(w) / n if n else None, sum(w) / len(w) if w else None, sum(l) / len(l) if l else None, (sum(w) + sum(l)) / n if n else None, sum(w) / -sum(l) if l and sum(l) else None, 100 * (bal - 1) if n else None, 100 * worst if n else None, long]
bad = checked = 0; overlap = []
for (s, t, a), got in zip(L, page):
    past, paper = a['past'] or [], a['paper']
    for k, T in zip((2, 3, 4), (past + paper, past, paper)):
        for x, y in zip(mine(T), got[k]):
            checked += 1
            if (x is None) != (y is None) or x is not None and abs(x - y) > .01: bad += 1; print('OTHER', s, t, k, x, y)
    c = a['paper_from']
    if c and (any(x[1] > c for x in past) or any(x[0] < c for x in paper)): overlap.append((s, t))
print('rows', len(L), 'figures compared', checked, 'different', bad, '| rows where the past goes into Paper', overlap)
for (s, t, a), g in zip(L, page): print(f"{s:8} {t[7:]:5} past {len(a['past']) if a['past'] is not None else None} paper {len(a['paper'])} | all: won {g[2][1] and round(g[2][1],1)} win {g[2][2] and round(g[2][2],2)} loss {g[2][3] and round(g[2][3],2)} a trade {g[2][4] and round(g[2][4],2)} factor {g[2][5] and round(g[2][5],2)} return {g[2][6] and round(g[2][6],2)} deepest fall {g[2][7] and round(g[2][7],1)} | past return {g[3][6] and round(g[3][6],2)}")
