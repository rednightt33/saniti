"""EXEC-CHART-PATTERNS: the user's four steps (2026-12-15) on the training set of a dataset:
1. the flags that reached their target and those that failed, from one period (the build period);
2. the fingerprint figures that tell them apart there;
3. made into a filter;
4. the filter read on the period it was not made from (the check period): the share that reaches the target with the
   filter, without it, and against random entries with the same target and stop (p0).

    python3 verification/chart_patterns/fingerprint_filter.py --dataset idx_1d_300 [--family tight_flag] [--split 2022-01-01]

Reads out/fingerprint_study/flags-<dataset>-<profile>.json (fingerprint_study.ts with CP_DATASET). Training set only:
the final-test period (2025 on) is not in the file.
- A rule is one figure and one side of one cut (x <= q or x >= q, q a decile of the build period). Its worth is the
  EXCESS it selects: (win rate - mean p0) of the flags it keeps, so that a rule which only picks near targets and far
  stops scores nothing. A rule keeps at least 15% of the build period's flags.
- The filter: the best rule, then up to two more, each the best on the flags the earlier ones kept (at least 8% of the
  build period's flags left). Everything is chosen on the build period alone.
- Also the ten best single rules, each read on the check period: how many keep their sign there says how much of the
  build period's edge is real."""
import argparse, json
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser()
ap.add_argument('--dataset', required=True); ap.add_argument('--profile', default='flag-v0-loose-uncalibrated')
ap.add_argument('--family', default='tight_flag'); ap.add_argument('--split', default='2022-01-01')
a = ap.parse_args()
rows = [r for r in json.loads((HERE / 'out' / 'fingerprint_study' / f'flags-{a.dataset}-{a.profile}.json').read_text())['rows']
        if r['family'] == a.family and r['stage'] in ('reached', 'failed') and r['p0'] is not None]
y = np.array([r['stage'] == 'reached' for r in rows], float); p0 = np.array([r['p0'] for r in rows]); build = np.array([r['date'] < a.split for r in rows])
f20 = np.array([np.nan if r['fwd20'] is None else float(np.clip(r['fwd20'] - r['base20'], -15, 15)) for r in rows])
keys = sorted(k for k in rows[0]['fp'] if not k.endswith('_stock_median') and k not in ('last_low_stood', 'squeeze_at_ref'))
X = np.array([[np.nan if r['fp'].get(k) is None else float(r['fp'][k]) for k in keys] for r in rows])
ex = lambda m: float(y[m].mean() - p0[m].mean()) if m.sum() else float('nan')
line = lambda name, m: f'  {name:44s} n {int(m.sum()):6d}  reach {y[m].mean() * 100:5.1f}%  random {p0[m].mean() * 100:5.1f}%  excess {ex(m) * 100:+5.1f}  after 20 bars {np.nanmean(f20[m]):+.2f} ATR'
print(f'===== {a.dataset} {a.family}: {len(rows)} flags with an outcome; build period before {a.split}: {int(build.sum())} ({int(y[build].sum())} reached), check period: {int((~build).sum())} ({int(y[~build].sum())} reached)')
if build.sum() < 300 or (~build).sum() < 300: raise SystemExit('too few flags in one of the periods')
print(line('build period, all flags', build)); print(line('check period, all flags (no filter)', ~build))


def rules(mask, floor):
    out = []
    for j, k in enumerate(keys):
        v = X[:, j]; ok = mask & ~np.isnan(v)
        if ok.sum() < 200: continue
        for q in np.unique(np.nanpercentile(v[ok], range(10, 100, 10))):
            for side in ('<=', '>='):
                m = ok & ((v <= q) if side == '<=' else (v >= q))
                if m.sum() >= floor: out.append((ex(m), k, side, float(q)))
    return sorted(out, reverse=True)


sel = lambda k, side, q: (X[:, keys.index(k)] <= q) if side == '<=' else (X[:, keys.index(k)] >= q)
single = rules(build, 0.15 * build.sum())
print('\nstep 2: the ten best single rules of the build period, and the same rule on the check period (excess in points; base = all flags of that period)')
seen, kept, n = set(), 0, 0
for e, k, side, q in single:
    if k in seen: continue
    seen.add(k); m = sel(k, side, q); n += 1
    eb, ec = (e - ex(build)) * 100, (ex(m & ~build) - ex(~build)) * 100
    kept += ec > 0
    print(f'  {k:30s} {side} {q:9.3f}   build {eb:+5.1f} (n {int((m & build).sum())})   check {ec:+5.1f} (n {int((m & ~build).sum())})')
    if n == 10: break
print(f'  rules that still beat their base on the check period: {kept} of {n}')
print('\nstep 3: the filter (each rule chosen on the build period, on what the earlier rules kept)')
mask = np.ones(len(rows), bool); chosen = []
for step in range(3):
    cand = rules(build & mask, 0.08 * build.sum())
    cand = [c for c in cand if c[1] not in [x[0] for x in chosen]]
    if not cand or cand[0][0] <= ex(build & mask) + 0.01: break
    e, k, side, q = cand[0]; chosen.append((k, side, q)); mask &= sel(k, side, q)
    print(f'  rule {step + 1}: {k} {side} {q:.3f}')
    print(line('    build period, with the filter so far', build & mask)); print(line('    check period, with the filter so far', ~build & mask))
print('\nstep 4: the check period')
print(line('without the filter', ~build)); print(line('with the filter', ~build & mask)); print(line('the flags the filter drops', ~build & ~mask))
rng = np.random.default_rng(3); idx = np.where(~build)[0]; d = []
for _ in range(1000):
    s = rng.choice(idx, len(idx)); ms = mask[s]
    if ms.sum() > 10: d.append((y[s][ms].mean() - p0[s][ms].mean()) - (y[s].mean() - p0[s].mean()))
print(f'  the filter\'s gain in excess over no filter on the check period: {(ex(~build & mask) - ex(~build)) * 100:+.1f} points (90% range {np.percentile(d, 5) * 100:+.1f} to {np.percentile(d, 95) * 100:+.1f})')
