"""EXEC-CHART-PATTERNS: the phase profile of a flag against the data (the user 2026-12-14, a table of what each
indicator is expected to do in the pole, in the flag and at the breakout). Training set only.

    python3 verification/chart_patterns/fingerprint_phases.py [--profile flag-v0-loose-uncalibrated]

Reads out/fingerprint_study/flags-<profile>.json (fingerprint_study.ts; the engine's `<series>_<phase>_change` figures,
pole.ts PHASE_SERIES). For the channel flag and the tight flag apart:
- how often each indicator moves the expected way in each phase (the table's claim, measured);
- whether the flags that follow the profile do better: the win rate against p0 (the driftless-walk chance of the
  target before the invalidation) and the move 20 bars after the breakout above the stock's own drift, in two periods
  (breakout before 2022, 2022 on). A result counts only when both periods agree."""
import argparse, json
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser(); ap.add_argument('--profile', default='flag-v0-loose-uncalibrated'); a = ap.parse_args()
ALL = json.loads((HERE / 'out' / 'fingerprint_study' / f'flags-{a.profile}.json').read_text())['rows']
# the expected direction per phase (+1 rises, -1 falls): the table's columns Pole, Flag, Breakout
EXPECT = {'adx': (1, -1, 1), 'di_plus': (1, -1, 1), 'di_minus': (-1, 1, -1), 'ema_slope': (1, -1, 1), 'roc': (1, -1, 1), 'rsi': (1, -1, 1),
          'smi': (1, -1, 1), 'macd_hist': (1, -1, 1), 'bb_width': (1, -1, 1), 'atr_pct': (1, -1, 1), 'rvol': (1, -1, 1)}
PH = ('pole', 'flag', 'breakout')
for fam, title in (('flag', 'CHANNEL FLAG'), ('tight_flag', 'TIGHT FLAG')):
    rows = [r for r in ALL if r['family'] == fam]
    if not rows: continue
    g = lambda k, src: np.array([np.nan if r['fp'].get(k) is None else r['fp'][k] for r in src], float)
    print(f'\n===== {title}: {len(rows)} flags with a breakout =====')
    print('share of flags moving the expected way (pole | flag | breakout), and the adx7 line for the short ADX')
    hit = {}
    for name, exp in {**EXPECT, 'adx7': (1, -1, 1)}.items():
        cells = []
        for ph, e in zip(PH, exp):
            v = g(f'{name}_{ph}_change', rows); ok = ~np.isnan(v); h = np.where(ok, (np.sign(v) == e), np.nan); hit[(name, ph)] = h
            cells.append(f'{np.nanmean(h) * 100:3.0f}%')
        print(f'  {name:10s} ' + ' | '.join(cells))
    lab = [i for i, r in enumerate(rows) if r['stage'] in ('reached', 'failed') and r['p0'] is not None]
    y = np.array([rows[i]['stage'] == 'reached' for i in lab], float); p0 = np.array([rows[i]['p0'] for i in lab]); early = np.array([rows[i]['date'] < '2022-01-01' for i in lab])
    fw = [i for i, r in enumerate(rows) if r['fwd20'] is not None]
    f20 = np.clip(np.array([rows[i]['fwd20'] - rows[i]['base20'] for i in fw]), -15, 15); e20 = np.array([rows[i]['date'] < '2022-01-01' for i in fw])
    print(f'  all: win {y.mean() * 100:.0f}% / p0 {p0.mean() * 100:.0f}%; move after 20 bars above the stock\'s drift {f20[e20].mean():+.2f} ATR (2018-21), {f20[~e20].mean():+.2f} (2022-24)')

    def line(label, mask_all):
        m, mf = mask_all[lab], mask_all[fw]
        if m.sum() < 15: print(f'  {label:44s} n {int(m.sum())} (too few)'); return
        d = lambda q: f'{(y[q].mean() - p0[q].mean()) * 100:+4.0f}' if q.sum() >= 8 else '   -'
        print(f'  {label:44s} n {int(m.sum()):5d}  win-p0 {d(m)} (2018-21 {d(m & early)}, 2022-24 {d(m & ~early)})   fwd20 {f20[mf & e20].mean():+.2f} / {f20[mf & ~e20].mean():+.2f}')

    print('flags that follow the whole profile of one indicator (all three phases) against those that do not: win - p0 in points; fwd20 = ATR, 2018-21 / 2022-24')
    for name in EXPECT:
        full = np.all([hit[(name, ph)] == 1 for ph in PH], axis=0)
        line(f'{name}: follows', full); line(f'{name}: does not', ~full)
    score = np.nansum([hit[(n, ph)] for n in EXPECT for ph in PH], axis=0)
    q = np.percentile(score, [33.3, 66.7])
    print(f'the profile score (cells out of {len(EXPECT) * 3} that move the expected way): median {np.median(score):.0f}, thirds at {q[0]:.0f} and {q[1]:.0f}')
    line('score: low third', score <= q[0]); line('score: middle third', (score > q[0]) & (score <= q[1])); line('score: high third', score > q[1])
    pre = np.nansum([hit[(n, ph)] for n in EXPECT for ph in ('pole', 'flag')], axis=0); q = np.percentile(pre, [33.3, 66.7])
    print('the same without the breakout bar (pole and flag only):')
    line('pole+flag score: low third', pre <= q[0]); line('pole+flag score: middle third', (pre > q[0]) & (pre <= q[1])); line('pole+flag score: high third', pre > q[1])
