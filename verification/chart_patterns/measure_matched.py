"""EXEC-CHART-PATTERNS: every pattern type against random entries that carry the market's own drift (the user
2026-12-15: "Pisahkan tren pasar"), on the training candidates of one dataset (replay.ts --profile v0).

    python3 verification/chart_patterns/measure_matched.py --dataset idx_1d_300 --split 2022-01-01 --mode market|stock|near [--k 20] [--seed 11]

measure_all.py compares with a driftless walk, so a type that trades up in a rising market looks better than it is.
Here every breakout gets --k matched random entries of the same direction, with the same target and invalidation, the
same window (config maxOutcomeBars = 60 bars), read the engine's way (a high at the target = reached, a low below the
invalidation = failed, both in one bar = neither for the reach and a loss for the result, neither in the window = its
last close). Three ways to draw them:
- market: the SAME BAR (date and time) in OTHER stocks of the dataset, the two distances in units of each stock's own
  ATR(14) at the entry. What the whole market did from that bar on is in the matched entries; nothing of the pattern's
  own stock is. This is the control for the market's trend.
- stock: the same stock, a bar up to --far bars away from the pattern whose own window does not touch the pattern
  (from its start to 60 bars after its breakout), distances in percent of the entry close. The stock's own long drift
  is in the matched entries.
- near: the same stock within --near bars of the breakout bar. BIASED, kept to show it: the bars before a breakout hold
  the pattern's own pole, a move chosen with hindsight, so entries drawn there are not random (first run 2026-12-15:
  every pattern that follows a rally fell 5 to 12 points below such entries).
- matched: the share of the matched entries that reached, of those that met one of the two levels;
- excess = the pattern's reach - its own matched entries' reach, per pattern (those whose matched entries have at
  least 5 with an outcome), with a 90% range, and apart in the build and the check period;
- result: the pattern's mean result minus its matched entries' mean result, percent of the entry price.
--dump FILE also writes one row a breakout (its type, stage, its matched entries' reach, its fingerprint and marks) for
the studies of what separates reached from failed; the file holds market data and stays out of Git.
The marks as in measure_all.py. The final-test period is LOCKED: no matched entry reads a bar on or after test_from.
In sample: nothing here is the final test, except with --final-test (EXEC.md step 1.12, CP47): the one reading of the
final-test candidates (replay.ts --final-test), every bar loaded, the matched entries on the same bars; --split then
only fills the build and check columns and is given as the first day after the data."""
import argparse, json, random
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser(); ap.add_argument('--dataset', required=True); ap.add_argument('--split', required=True); ap.add_argument('--profile', default='flag-v0-uncalibrated')
ap.add_argument('--dump', default=None); ap.add_argument('--final-test', action='store_true')
ap.add_argument('--mode', required=True, choices=['market', 'stock', 'near']); ap.add_argument('--far', type=int, default=400)
ap.add_argument('--k', type=int, default=20); ap.add_argument('--near', type=int, default=120); ap.add_argument('--seed', type=int, default=11); ap.add_argument('--window', type=int, default=60)
a = ap.parse_args(); D = HERE / 'datasets' / a.dataset; man = json.loads((D / 'manifest.json').read_text()); test_from = man['split']['test_from']
SET = 'test' if a.final_test else 'train'
doc = json.loads((HERE / 'out' / f"candidates-{man['snapshot_id']}-{a.profile}-{SET}.json").read_text())
bars = {}
def stock(t):
    if t not in bars:
        rows = [r for r in json.loads((D / f'{t}.json').read_text())['rows'] if a.final_test or r[0][:10] < test_from]      # the locked period is loaded only by --final-test
        H, L, C = (np.array([r[k] for r in rows], float) for k in (2, 3, 4))
        tr = np.maximum(H - L, np.maximum(np.abs(H - np.roll(C, 1)), np.abs(L - np.roll(C, 1)))); tr[0] = H[0] - L[0]
        atr = np.full(len(C), np.nan); atr[13:] = np.convolve(tr, np.ones(14) / 14, 'valid')                 # a plain 14-bar mean of the true range
        bars[t] = (H, L, C, atr / C, {r[0]: k for k, r in enumerate(rows)}, [r[0] for r in rows])
    return bars[t]
TICKERS = [x['ticker'] for x in man['tickers']]
def walk(H, L, C, i, d, up, dn):
    """one entry at bar i's close: (stage, result in share of the entry)"""
    c = C[i]; T = c * (1 + d * up); I = c * (1 - d * dn)
    for u in range(i + 1, i + a.window + 1):
        hitT = H[u] >= T if d == 1 else L[u] <= T; hitI = L[u] < I if d == 1 else H[u] > I
        if hitT and hitI: return 'ambiguous', -dn
        if hitT: return 'reached', up
        if hitI: return 'failed', -dn
    return 'expired', d * (C[i + a.window] - c) / c
rnd = random.Random(a.seed); rows = {}; skipped = 0
dump = []
for p in doc['patterns']:
    t, Lv = p['times'], p['levels']
    if t['confirmed'] is None or p['duplicateOf'] or Lv['target'] is None or p['stage'] not in ('reached', 'failed', 'expired', 'ambiguous'): continue
    H, L, C, A, _, T = stock(p['ticker']); i = t['confirmed']; c = C[i]; d = p['dir']; up, dn = d * (Lv['target'] - c) / c, d * (c - Lv['invalidation']) / c
    if not (up > 0 and dn > 0): skipped += 1; continue
    if p['stage'] == 'expired':
        if t['outcome'] is None: continue
        res = d * (C[t['outcome']] - c) / c
    else: res = up if p['stage'] == 'reached' else -dn
    won = lost = 0; mres = 0.0
    if a.mode == 'market':
        if not A[i] > 0: continue
        draws = []
        for o in rnd.sample(TICKERS, len(TICKERS)):
            if o == p['ticker']: continue
            H2, L2, C2, A2, at, _ = stock(o); x = at.get(T[i])
            if x is None or x < 60 or x + a.window >= len(C2) or not A2[x] > 0: continue
            draws.append((H2, L2, C2, x, up / A[i] * A2[x], dn / A[i] * A2[x]))
            if len(draws) == a.k: break
        if len(draws) < a.k: continue
        for H2, L2, C2, x, u2, d2 in draws:
            s, r = walk(H2, L2, C2, x, d, u2, d2); mres += r; won += s == 'reached'; lost += s == 'failed'
    else:
        last = len(C) - 1 - a.window
        if a.mode == 'near': pool = [x for x in range(max(60, i - a.near), min(last, i + a.near) + 1) if x != i]
        else: pool = [x for x in range(max(60, t['start'] - a.far), min(last, i + a.far) + 1) if x + a.window < t['start'] or x > i + a.window]
        if len(pool) < a.k: continue
        for x in rnd.sample(pool, a.k):
            s, r = walk(H, L, C, x, d, up, dn); mres += r; won += s == 'reached'; lost += s == 'failed'
    rows.setdefault(p['type'], []).append((p['stage'], won / (won + lost) if won + lost >= 5 else np.nan, res - mres / a.k, p['refDate'] < a.split, res))
    if a.dump: dump.append({'id': p['id'], 'ticker': p['ticker'], 'type': p['type'], 'stage': p['stage'], 'matched': won / (won + lost) if won + lost >= 5 else None, 'build': p['refDate'] < a.split, 'dir': p['dir'], 'fingerprint': p['fingerprint'], 'flags': p['flags']})
def line(name, R):
    st = np.array([r[0] for r in R]); pm = np.array([r[1] for r in R]); dr = np.array([r[2] for r in R]); b = np.array([r[3] for r in R])
    m = ((st == 'reached') | (st == 'failed')) & ~np.isnan(pm); y = (st == 'reached').astype(float)
    ex = lambda k: float('nan') if (k & m).sum() < 30 else float((y[k & m] - pm[k & m]).mean() * 100)
    if m.sum() < 30: return f'| {name} | {len(R)} | n < 30 | | | | | | |'
    e, eb, ec = ex(np.ones(len(R), bool)), ex(b), ex(~b); dd = (y - pm)[m] * 100; half = 1.645 * dd.std(ddof=1) / np.sqrt(len(dd)); lo, hi = e - half, e + half
    mark = '~' if np.isnan(eb) or np.isnan(ec) else '+' if eb > 0 and ec > 0 and lo > 0 else '-' if eb < 0 and ec < 0 and hi < 0 else '~'
    rh = 1.645 * dr.std(ddof=1) / np.sqrt(len(dr)) * 100; f = lambda v: 'n < 30' if np.isnan(v) else f'{v:+.1f}'
    return (f'| {name} | {len(R)} | {y[m].mean() * 100:.1f}% | {pm[m].mean() * 100:.1f}% | {e:+.1f} ({lo:+.1f}..{hi:+.1f}) | {f(eb)} | {f(ec)} | '
            f'{dr.mean() * 100:+.2f}% ({dr.mean() * 100 - rh:+.2f}..{dr.mean() * 100 + rh:+.2f}) | {mark} |')
print(f'### {a.dataset} ({a.profile}, {"FINAL-TEST set, one reading" if a.final_test else "training set"}, build before {a.split}, check from it); {sum(len(v) for v in rows.values())} breakouts, {a.k} matched entries each, mode {a.mode}, seed {a.seed}; {skipped} left out (target already passed at the close)\n')
print('| type | breakouts | reach | matched | excess, points (90% range) | build | check | result above matched (90% range) | mark |\n|---|---|---|---|---|---|---|---|---|')
for t in sorted(rows): print(line(t, rows[t]))
print(line('ALL', [r for v in rows.values() for r in v]))
if a.dump: Path(a.dump).write_text(json.dumps(dump))
