"""EXEC-CHART-PATTERNS step 3: what follows a pole, as frequencies (after_pole.ts), and whether those frequencies hold
from one period to the next (a suggestion is calibrated only if the share it states in the build period is the share
seen in the check period).

    python3 verification/chart_patterns/after_pole.py --dataset idx_1d_300 [--profile flag-v0-uncalibrated] [--split 2022-01-01]"""
import argparse, json
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser(); ap.add_argument('--dataset', required=True); ap.add_argument('--profile', default='flag-v0-uncalibrated'); ap.add_argument('--split', default='2022-01-01')
a = ap.parse_args()
R = json.loads((HERE / 'out' / 'after_pole' / f'poles-{a.dataset}-{a.profile}.json').read_text())['rows']
b = np.array([r['date'] < a.split for r in R]); CATS = ['tight_flag', 'flag', 'pennant', 'continued', 'collapsed', 'nothing']
first = np.array([r['first'] for r in R])
print(f'===== {a.dataset}: {len(R)} poles; build period {int(b.sum())}, check period {int((~b).sum())}')
share = lambda m: ' '.join(f'{c} {np.mean(first[m] == c) * 100:4.1f}%' for c in CATS)
print('the first thing after a pole\n  build:', share(b), '\n  check:', share(~b))
print('how a confirmed breakout on the pole ended (reached its target / failed), any time after the pole:')
for f in ('tight_flag', 'flag', 'pennant'):
    for nm, m in (('build', b), ('check', ~b)):
        st = [r['fams'][f]['stage'] for r, mm in zip(R, m) if mm and f in r['fams']]
        if st: print(f'  {f:10s} {nm}: on {len(st) / m.sum() * 100:4.1f}% of poles; reached {np.mean([x == "reached" for x in st]) * 100:4.1f}%, failed {np.mean([x == "failed" for x in st]) * 100:4.1f}% (n {len(st)})')
res = np.array([r['resolve'] for r in R]); RES = ['goes_on', 'undone', 'neither']
rshare = lambda m: ' '.join(f'{c} {np.mean(res[m] == c) * 100:4.1f}%' for c in RES) + f' (n {int(m.sum())})'
print('\nhow it resolved within the outcome window: a close beyond the pole\'s end (goes_on: RBR / DBD), beyond its start (undone: RBD / DBR), or neither')
for nm, m in (('every pole', np.ones(len(R), bool)), ('first = collapsed', first == 'collapsed'), ('first = tight_flag', first == 'tight_flag'), ('first = continued', first == 'continued')):
    print(f'  {nm:20s} build: {rshare(m & b)}\n  {"":20s} check: {rshare(m & ~b)}')
dp = np.array([r['deepest'] for r in R]); col = first == 'collapsed'
print('  the collapsed poles by how deep the give-back went before it resolved (in poles): build -> check, share that goes_on / is undone')
for lo, hi in ((0.5, 0.62), (0.62, 0.8), (0.8, 1.0), (1.0, 99)):
    m = col & (dp > lo) & (dp <= hi)
    print(f'    {lo:.2f}-{hi:.2f}: n {int((m & b).sum())}/{int((m & ~b).sum())}  goes_on {np.mean(res[m & b] == "goes_on") * 100:4.1f}->{np.mean(res[m & ~b] == "goes_on") * 100:4.1f}  undone {np.mean(res[m & b] == "undone") * 100:4.1f}->{np.mean(res[m & ~b] == "undone") * 100:4.1f}')
print('  the collapsed poles by pole length (thirds of the build period): goes_on / undone, build -> check')
bars = np.array([r['bars'] for r in R], float); q = np.percentile(bars[b], [33.3, 66.7])
for lb, m in (('short', bars <= q[0]), ('mid', (bars > q[0]) & (bars <= q[1])), ('long', bars > q[1])):
    m = m & col; print(f'    {lb:5s} goes_on {np.mean(res[m & b] == "goes_on") * 100:4.1f}->{np.mean(res[m & ~b] == "goes_on") * 100:4.1f}  undone {np.mean(res[m & b] == "undone") * 100:4.1f}->{np.mean(res[m & ~b] == "undone") * 100:4.1f}  neither {np.mean(res[m & b] == "neither") * 100:4.1f}->{np.mean(res[m & ~b] == "neither") * 100:4.1f}')
for nm, dv in (('poles up', 1), ('poles down', -1)):
    m = np.array([r['dir'] == dv for r in R]); print(f'  {nm}: build {rshare(m & b)} | check {rshare(m & ~b)}')
f20 = np.array([np.nan if r['fwd20'] is None else np.clip(r['fwd20'], -15, 15) for r in R])
print(f'the move 20 bars after the pole is known, in the pole\'s direction: build {np.nanmean(f20[b]):+.2f} ATR, check {np.nanmean(f20[~b]):+.2f} ATR')
print('\ncalibration: the shares by thirds of one figure (cuts from the build period); build -> check, in percent')
for k in ('atr', 'bars', 'prior', 'adx7', 'speed', 'efficiency'):
    v = np.array([np.nan if r[k] is None else r[k] for r in R], float); q = np.nanpercentile(v[b], [33.3, 66.7])
    print(f'  {k} (thirds at {q[0]:.2f}, {q[1]:.2f})')
    for lb, m in (('low ', v <= q[0]), ('mid ', (v > q[0]) & (v <= q[1])), ('high', v > q[1])):
        print(f'    {lb} ' + '  '.join(f'{c[:9]} {np.mean(first[m & b] == c) * 100:4.1f}->{np.mean(first[m & ~b] == c) * 100:4.1f}' for c in CATS) + f'   fwd20 {np.nanmean(f20[m & b]):+.2f}->{np.nanmean(f20[m & ~b]):+.2f}')
err = []
for k in ('atr', 'bars', 'prior', 'adx7'):
    v = np.array([np.nan if r[k] is None else r[k] for r in R], float); q = np.nanpercentile(v[b], [33.3, 66.7])
    for m in (v <= q[0], (v > q[0]) & (v <= q[1]), v > q[1]):
        for c in CATS: err.append(abs(np.mean(first[m & b] == c) - np.mean(first[m & ~b] == c)) * 100)
print(f'\nmean gap between the share stated (build) and the share seen (check), over those cells: {np.mean(err):.1f} points; largest {np.max(err):.1f}')
