"""A comparator matched to the CONDITION of each B/O/A signal (option A, the user 2026-12-17: "Setelah itu ..."; the
handoff's rule 4: random entries matched to comparable market conditions). Fingerprint round 1 showed the version 1
comparator (same quarter and daily trend) leaves the condition out, and that bars in the same condition work as often as
the signals (signals/pullback/results/fingerprint_v1.md). Here, per signal, 20 random bars of the same stock and
timeframe in the same calendar year whose condition on their own bar is the same: Alpha Bullish Price Structure
(bearish / mixed / bullish), Alpha Stochastic in Oversold or not, the depth below the SMA 50 (Alpha SMA Band distance %,
terciles of the timeframe) and the volatility (NATR, terciles of the timeframe); not a signal bar; the works rule and the
entry of LOCK.json version 2. When fewer than 5 bars match, volatility then depth are dropped from the match (the level
used is written). Training data only.
  python3 -I boa_cmp2.py IND_DIR SIGNALS_CSV OUT_CSV"""
import glob, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
from boa import VIEW, FINAL_START, N_PA, SEED

K = 20
COLS = ['key', 'open', 'high', 'low', 'close', 'alpha_price_structure.structure', 'alpha_stochastic.in_os',
        'alpha_sma_band.distance_pct', 'natr.natr']


def works_all(H, L, O, tf):
    """works (LOCK.json version 2) of an entry at the open of t + 1, for every bar t with a whole view window"""
    n, v = len(H), VIEW[tf]
    w = np.full(n, np.nan)
    for t in range(N_PA, n - 1 - v):
        e = O[t + 1]; h = H[t + 1:t + 1 + v]; l = L[t + 1:t + 1 + v]; pk = int(np.argmax(h))
        rise = h[pk] / e - 1; fall = max(0.0, 1 - l[:pk + 1].min() / e)
        w[t] = float(rise >= 0.10 and rise >= 2 * fall)
    return w


if __name__ == '__main__':
    ind, signals, out = sys.argv[1:4]
    sig = pd.read_csv(signals, low_memory=False)
    rng = np.random.default_rng(SEED + 2)
    # terciles of depth and volatility per timeframe, over all bars of the training data
    frames = {}
    for tf in ('1D', '4h', '1h'):
        for f in sorted(glob.glob(f'{ind}/*_{tf}.csv.gz')):
            tk = os.path.basename(f)[:-len(f'_{tf}.csv.gz')]
            if not ((sig.ticker == tk) & (sig.tf == tf)).any(): continue
            d = pd.read_csv(f, usecols=COLS, low_memory=False)
            frames[(tk, tf)] = d[d['key'] < FINAL_START].reset_index(drop=True)
    cuts = {}
    for tf in ('1D', '4h', '1h'):
        allv = pd.concat([d for (tk, t), d in frames.items() if t == tf])
        cuts[tf] = {c: np.nanpercentile(allv[c], [100 / 3, 200 / 3]) for c in ('alpha_sma_band.distance_pct', 'natr.natr')}
    res = []
    for (tk, tf), d in frames.items():
        H, L, O = (d[c].to_numpy(float) for c in ('high', 'low', 'open'))
        w = works_all(H, L, O, tf)
        year = d['key'].str[:4].to_numpy()
        st = d['alpha_price_structure.structure'].to_numpy()
        os_ = d['alpha_stochastic.in_os'].to_numpy()
        dep = np.digitize(d['alpha_sma_band.distance_pct'].to_numpy(float), cuts[tf]['alpha_sma_band.distance_pct'])
        vol = np.digitize(d['natr.natr'].to_numpy(float), cuts[tf]['natr.natr'])
        g = sig[(sig.ticker == tk) & (sig.tf == tf)]
        sig_bars = set(g['t'].astype(int))
        ok = ~np.isnan(w) & ~np.isnan(st) & ~np.isnan(os_.astype(float))
        ok[list(sig_bars)] = False
        for idx, r in g.iterrows():
            t = int(r.t)
            if np.isnan(st[t]) or np.isnan(float(os_[t])):
                res.append((idx, np.nan, -1)); continue
            base = ok & (year == year[t]) & (st == st[t]) & (os_ == os_[t])
            for level, m in ((2, base & (dep == dep[t]) & (vol == vol[t])), (1, base & (dep == dep[t])), (0, base)):
                pool = np.flatnonzero(m)
                if len(pool) >= 5: break
            if len(pool) == 0: res.append((idx, np.nan, -1)); continue
            pick = rng.choice(pool, size=K, replace=len(pool) < K)
            res.append((idx, float(np.mean(w[pick])), level))
        print(tk, tf, flush=True)
    r = pd.DataFrame(res, columns=['idx', 'c2_works', 'c2_level']).set_index('idx')
    sig = sig.join(r)
    sig.to_csv(out, index=False)
    e = sig[(sig.not_entered == 0) & sig.c2_works.notna()]
    print('matched:', len(e), 'levels:', e.c2_level.value_counts().to_dict())
