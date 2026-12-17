"""The full sweep's verdict per feature (the user 2026-12-17: "Sisir ulang dulu baru setup candidate"): fingerprint.py's
effects against the condition-matched comparator on the real prices, joined with the same feature on the mirrored prices
(mirror_prices.py: the sell side), and the stability rules of the handoff: q <= 0.10 over every test, the same direction in
every sub-period and in the liquid and less liquid halves, and the same direction on the mirror where the feature exists
there (Flow has no mirror). Writes sweep_effects.csv.
  python3 -I sweep_merge.py FP_DIR FP_MIRROR_DIR OUT_CSV"""
import sys
import numpy as np
import pandas as pd

fp, fpm, out = sys.argv[1:4]
E = pd.read_csv(f'{fp}/effects_c2_works.csv')
M = pd.read_csv(f'{fpm}/effects_c2_works.csv')
G = pd.read_csv(f'{fpm}/groups_c2_works.csv')


def full(x):
    a, b = str(x).split('/')
    return b != '0' and a == b


def mirror_effect(r):
    """the same feature's effect on the mirror: numeric Q5 minus Q1; a categorical one the main run's top group minus its
    bottom group"""
    if not r.categorical:
        m = M[(M.tf == r.tf) & (M.feature == r.feature)]
        return m.effect_pp.iloc[0] if len(m) else np.nan
    g = G[(G.tf == r.tf) & (G.feature == r.feature)].set_index('group')['d_pp']
    t, b = str(r.top), str(r.bottom)
    for k in list(g.index):
        if str(k) == t: t = k
        if str(k) == b: b = k
    return g[t] - g[b] if t in g.index and b in g.index else np.nan


E['mirror_effect_pp'] = [mirror_effect(r) for r in E.itertuples()]
E['mirror_same'] = np.where(E.mirror_effect_pp.isna(), 'n/a', np.where(np.sign(E.mirror_effect_pp) == np.sign(E.effect_pp), 'ya', 'tidak'))
E['stable'] = E.periods_same.map(full) & (E.liquidity_same == '2/2')
E['robust'] = (E.q <= 0.10) & E.stable & (E.mirror_same != 'tidak')
E.to_csv(out, index=False)
print(f'tests {len(E)}; q<=0.10 {(E.q <= 0.10).sum()}; + stable {((E.q <= 0.10) & E.stable).sum()}; '
      f'+ mirror same or n/a {E.robust.sum()} (mirror same: {((E.q <= 0.10) & E.stable & (E.mirror_same == "ya")).sum()})')
