"""Reads the handoff as another AI would: only the spec JSON and the test vectors, none of the research code. Applies every family's
conditions to the feature values, then compares the signals selected, their count, win rate and expectancy with the spec.
  python3 -I handoff_check.py SPEC_JSON VECTOR_DIR"""
import json, sys
import numpy as np
import pandas as pd

spec = json.load(open(sys.argv[1])); vd = sys.argv[2]
VF = spec.get('vector_files', {'signals': 'H1a_signals.csv', 'family_signals': 'H1a_family_signals.csv', 'feature_values': 'H1a_feature_values.csv'})
V = pd.read_csv(f"{vd}/{VF['feature_values']}", low_memory=False, float_precision='round_trip')   # exact doubles: many values sit exactly on a threshold
sig = pd.read_csv(f"{vd}/{VF['signals']}")
want = pd.read_csv(f"{vd}/{VF['family_signals']}").set_index('signal_id')['signal_nos']
r = sig['result_after_cost%'].to_numpy(float); win = (sig['outcome'] == 'target').to_numpy()
bad = []
for f in spec['families']:
    ok = np.ones(len(V), bool)
    for c in f['conditions_all_must_hold']:
        col = V[c['feature']]
        if c['type'] in ('is', 'equals_text'): ok &= (col.astype(str) == str(c['value'])).to_numpy() & col.notna().to_numpy(); continue
        if c['type'] == 'equals_g6':
            ok &= pd.to_numeric(col, errors='coerce').map(lambda z: '' if pd.isna(z) else format(z, 'g')).to_numpy() == c['value_text']; continue
        x = pd.to_numeric(col, errors='coerce').to_numpy(float)
        if c['type'] == 'range':
            m = ~np.isnan(x)
            if c['from_inclusive'] is not None: m &= x >= c['from_inclusive']
            if c['to_exclusive'] is not None: m &= x < c['to_exclusive']
        elif c['type'] in ('le',): m = x <= c['value']
        elif c['type'] in ('ge',): m = x >= c['value']
        else: m = x == c['value']
        ok &= m
    got = ' '.join(str(i) for i in V['signal_no'].to_numpy()[ok])
    same = got == want[f['signal_id']]
    n_ok = int(ok.sum()) == f['measures']['signals']
    exp_ok = abs(round(r[ok].mean(), 2) - f['measures']['expectancy%']) < 0.011 if ok.any() else False
    win_ok = abs(round(100 * win[ok].mean(), 2) - f['measures']['win%']) < 0.011 if ok.any() else False
    if not (same and n_ok and exp_ok and win_ok): bad.append((f['signal_id'], int(ok.sum()), f['measures']['signals'], same, exp_ok, win_ok))
print(f"families {len(spec['families'])}; reproduced from the spec alone: {len(spec['families']) - len(bad)}")
for b in bad[:20]: print('  differs:', b)
