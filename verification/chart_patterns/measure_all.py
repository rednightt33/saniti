"""EXEC-CHART-PATTERNS: every pattern type against random entries (the user 2026-12-15: "Ukur ulang semua pola"), on the
training candidates of one dataset (replay.ts --profile v0). The final-test period is not in the file.

    python3 verification/chart_patterns/measure_all.py --dataset idx_1d_300 --split 2022-01-01 [--profile flag-v0-uncalibrated]

Per type, the breakouts that are not duplicates and have a target the breakout bar's close has not passed:
- reach: the share that met the target before the invalidation, of those that met one of them;
- random (p0): the chance a driftless walk from the breakout bar's CLOSE meets the same target before the same
  invalidation, down / (up + down), averaged; excess = reach - random, with a 90% range (normal, on the per-pattern
  differences) and read apart in the build period (before --split) and the check period (from it);
- result: the mean result of every breakout in percent of the entry price, entry at the breakout bar's close: + the
  distance to the target when reached, - the distance to the invalidation when failed (or when both fell in one bar),
  the close of the last bar of its window when neither came. A driftless walk gives 0.
After the table, every type that carries a quality mark (a boolean of `flags`, read from the file, such as `textbook`
or `lowerTimeframe`) is read apart with and without it.
A type is marked: "+" when the excess is above 0 in both periods and its 90% range is above 0; "-" when it is below 0
in both and the range is below 0; "~" otherwise (no stable difference). In-sample: nothing here is the final test."""
import argparse, json
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser(); ap.add_argument('--dataset', required=True); ap.add_argument('--split', required=True); ap.add_argument('--profile', default='flag-v0-uncalibrated'); a = ap.parse_args()
D = HERE / 'datasets' / a.dataset; snap = json.loads((D / 'manifest.json').read_text())['snapshot_id']
doc = json.loads((HERE / 'out' / f'candidates-{snap}-{a.profile}-train.json').read_text())
bars = {}
def close(t, i):
    if t not in bars: bars[t] = json.loads((D / f'{t}.json').read_text())['rows']
    return bars[t][i][4]
rows, skipped = {}, 0
for p in doc['patterns']:
    t, L = p['times'], p['levels']
    if t['confirmed'] is None or p['duplicateOf'] or L['target'] is None or p['stage'] not in ('reached', 'failed', 'expired', 'ambiguous'): continue
    c = close(p['ticker'], t['confirmed']); up, dn = p['dir'] * (L['target'] - c), p['dir'] * (c - L['invalidation'])
    if not (up > 0 and dn > 0): skipped += 1; continue
    if p['stage'] == 'expired':
        if t['outcome'] is None: continue
        res = p['dir'] * (close(p['ticker'], t['outcome']) - c) / c
    else: res = up / c if p['stage'] == 'reached' else -dn / c
    rows.setdefault(p['type'], []).append((p['stage'], dn / (up + dn), res, p['refDate'] < a.split, {k: v for k, v in p['flags'].items() if isinstance(v, bool)}))
def line(name, R):
    st = np.array([r[0] for r in R]); p0 = np.array([r[1] for r in R]); res = np.array([r[2] for r in R]); b = np.array([r[3] for r in R])
    m = (st == 'reached') | (st == 'failed'); y = (st == 'reached').astype(float)
    def ex(k):
        k = k & m
        return (float('nan'), 0) if k.sum() < 30 else (float((y[k] - p0[k]).mean() * 100), int(k.sum()))
    e, n = ex(np.ones(len(R), bool)); eb, nb = ex(b); ec, nc = ex(~b)
    if n == 0: return f'| {name} | {len(R)} | n < 30 | | | | | | |'
    d = (y - p0)[m] * 100; half = 1.645 * d.std(ddof=1) / np.sqrt(len(d)); lo, hi = e - half, e + half
    mark = '~' if np.isnan(eb) or np.isnan(ec) else '+' if eb > 0 and ec > 0 and lo > 0 else '-' if eb < 0 and ec < 0 and hi < 0 else '~'
    f = lambda v: 'n < 30' if np.isnan(v) else f'{v:+.1f}'
    return (f'| {name} | {len(R)} | {y[m].mean() * 100:.1f}% | {p0[m].mean() * 100:.1f}% | {e:+.1f} ({lo:+.1f}..{hi:+.1f}) | {f(eb)} | {f(ec)} | '
            f'{(st == "expired").mean() * 100:.0f}% | {res.mean() * 100:+.2f}% | {mark} |')
print(f'### {a.dataset} ({a.profile}, training set, build before {a.split}, check from it); {sum(len(v) for v in rows.values())} breakouts, {skipped} left out (target already passed at the close)\n')
print('| type | breakouts | reach | random | excess, points (90% range) | build | check | no outcome | mean result | mark |\n|---|---|---|---|---|---|---|---|---|---|')
for t in sorted(rows): print(line(t, rows[t]))
marked = []
for t in sorted(rows):
    for k in sorted({k for r in rows[t] for k in r[4]}):
        for v in (True, False): marked.append(line(f'{t}, {k} {"yes" if v else "no"}', [r for r in rows[t] if r[4].get(k) is v]))
print(line('ALL', [r for v in rows.values() for r in v]))
if marked: print('\nBy quality mark (a mark is never a rule: both rows are reported patterns):\n\n| type, mark | breakouts | reach | random | excess, points (90% range) | build | check | no outcome | mean result | mark |\n|---|---|---|---|---|---|---|---|---|---|\n' + '\n'.join(marked))
