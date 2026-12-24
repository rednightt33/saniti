"""EXEC-CHART-PATTERNS: the base's length against the outcome (the user 2026-12-15: "Yg berhasil and tdk mesti di cek
panjang basenya"). Training candidates of a dataset (replay.ts), the base family, breakouts that reached their target
or failed. Against p0, the chance a driftless walk from the breakout line meets the target before the invalidation
(from the breakout bar's close, read from the dataset's bars), in two periods.

    python3 verification/chart_patterns/base_length.py --file out/candidates-<snapshot>-flag-v0-uncalibrated-train.json"""
import argparse, json
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser(); ap.add_argument('--file', required=True); ap.add_argument('--split', default='2022-01-01'); ap.add_argument('--data', default='datasets/idx_1d_300'); a = ap.parse_args()
P = [p for p in json.loads((HERE / a.file).read_text())['patterns'] if 'base' in p['type'] and p['times']['confirmed'] is not None and not p['duplicateOf']
     and p['stage'] in ('reached', 'failed') and p['levels']['target'] is not None]
_bars = {}
def close(p):
    if p['ticker'] not in _bars: _bars[p['ticker']] = json.loads((HERE / a.data / f"{p['ticker']}.json").read_text())['rows']
    return _bars[p['ticker']][p['times']['confirmed']][4]
for t in ('rally_base_rally', 'drop_base_drop', 'drop_base_rally', 'rally_base_drop', 'all'):
    R = [p for p in P if t == 'all' or p['type'] == t]
    y = np.array([p['stage'] == 'reached' for p in R], float); b = np.array([p['refDate'] < a.split for p in R])
    cl = np.array([close(p) for p in R]); up = np.array([abs(p['levels']['target'] - c) for p, c in zip(R, cl)]); dn = np.array([abs(c - p['levels']['invalidation']) for p, c in zip(R, cl)])
    p0 = dn / (up + dn); bars = np.array([p['fingerprint']['base_bars'] for p in R]); rel = np.array([p['fingerprint']['base_to_leg_bars'] for p in R])
    d = lambda m: f'{y[m].mean() * 100:4.1f}% / {p0[m].mean() * 100:4.1f}% ({(y[m].mean() - p0[m].mean()) * 100:+5.1f})' if m.sum() >= 15 else f'n {int(m.sum())}'
    print(f'\n{t}: {len(R)} breakouts; reached / random (excess): all {d(np.ones(len(R), bool))}')
    for lb, m in (('base 3 bars', bars <= 3), ('base 4-6', (bars >= 4) & (bars <= 6)), ('base 7-10', (bars >= 7) & (bars <= 10)), ('base 11+', bars >= 11)):
        print(f'  {lb:12s} n {int(m.sum()):5d}  all {d(m)}   build {d(m & b)}   check {d(m & ~b)}')
    if t == 'all':
        for lb, m in (('base <= 1/4 of the leg', rel <= 0.25), ('1/4 - 1/2', (rel > 0.25) & (rel <= 0.5)), ('1/2 - 1', (rel > 0.5) & (rel <= 1)), ('> the leg', rel > 1)):
            print(f'  {lb:22s} n {int(m.sum()):5d}  all {d(m)}   build {d(m & b)}   check {d(m & ~b)}')
