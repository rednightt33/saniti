"""The version 3 label (signals/pullback/LOCK.json version_3; the user 2026-12-17: "Benar", then "Boleh jalan ke 1-3"):
works = after the entry (the open after the Candle A break), a close at or above reward (entry + 2 x (entry - risk))
before any close below risk (the low of Candle 1), with no time limit; tidak = a close below risk first; only closes
count. A signal with neither by the end of the data read (here the training data, before 2025-07-01) is unresolved and set
aside. The comparator is the condition-matched one of boa_cmp2.py (same stock, timeframe, year, Alpha Bullish Price
Structure, Alpha Stochastic Oversold, depth and volatility terciles; 20 bars), each with risk at the signal's distance in
ATR(14) and reward at 2R; its works share is read over the comparator entries that resolved.
Adds to each signal: w3 (1 works, 0 tidak, empty unresolved), w3_bars (bars to the deciding close), c3_works (the
comparator's share), c3_resolved (how many of its 20 resolved), ret3 (the trade's result: the deciding close over the entry,
minus the 0.4% cost), c3_ret and c3_bars (the comparator's mean result and bars).
  python3 -I label_v3.py IND_DIR SIGNALS_CSV OUT_CSV"""
import glob, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
from boa import FINAL_START, N_PA, SEED

K = 20
COST = 0.004       # LOCK.json: round trip
COLS = ['key', 'open', 'high', 'low', 'close', 'atr.atr', 'alpha_price_structure.structure', 'alpha_stochastic.in_os',
        'alpha_sma_band.distance_pct', 'natr.natr']


def first_close(C, start, reward, risk):
    """(1 works / 0 tidak / None, bars) from bar start on: the first close at or above reward or below risk"""
    n = len(C)
    for lo, hi in ((start, start + 200), (start + 200, start + 2000), (start + 2000, n)):
        if lo >= n: break
        seg = C[lo:min(hi, n)]
        up = np.flatnonzero(seg >= reward); dn = np.flatnonzero(seg < risk)
        u = up[0] if len(up) else None; d = dn[0] if len(dn) else None
        if u is not None or d is not None:
            if d is None or (u is not None and u < d): return 1, lo + u - start + 1
            return 0, lo + d - start + 1
    return None, None


if __name__ == '__main__':
    ind, signals, out = sys.argv[1:4]
    sig = pd.read_csv(signals, low_memory=False)
    rng = np.random.default_rng(SEED + 3)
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
        O, C, atr = (d[c].to_numpy(float) for c in ('open', 'close', 'atr.atr'))
        year = d['key'].str[:4].to_numpy()
        st = d['alpha_price_structure.structure'].to_numpy(); os_ = d['alpha_stochastic.in_os'].to_numpy(float)
        dep = np.digitize(d['alpha_sma_band.distance_pct'].to_numpy(float), cuts[tf]['alpha_sma_band.distance_pct'])
        vol = np.digitize(d['natr.natr'].to_numpy(float), cuts[tf]['natr.natr'])
        g = sig[(sig.ticker == tk) & (sig.tf == tf)]
        n = len(d)
        ok = np.zeros(n, bool); ok[N_PA:n - 1] = True
        ok &= ~np.isnan(st) & ~np.isnan(os_) & np.isfinite(atr) & (atr > 0)
        ok[g['t'].astype(int).to_numpy()] = False
        for idx, r in g.iterrows():
            t = int(r.t)
            if r.not_entered == 1 or t + 1 >= n: res.append((idx, np.nan, np.nan, np.nan, 0, np.nan, np.nan, np.nan)); continue
            w, bars = first_close(C, t + 1, r.entry + 2 * (r.entry - r.cut), r.cut)
            c3, nres, c3r, c3b = np.nan, 0, np.nan, np.nan
            r_atr = (r.entry - r.cut) / atr[t] if np.isfinite(atr[t]) and atr[t] > 0 else np.nan
            if np.isfinite(r_atr) and not np.isnan(st[t]) and not np.isnan(os_[t]):
                base = ok & (year == year[t]) & (st == st[t]) & (os_ == os_[t])
                for m in (base & (dep == dep[t]) & (vol == vol[t]), base & (dep == dep[t]), base):
                    pool = np.flatnonzero(m)
                    if len(pool) >= 5: break
                if len(pool):
                    outs, rets, hb = [], [], []
                    for i in rng.choice(pool, size=K, replace=len(pool) < K):
                        e = O[i + 1]; risk = e - r_atr * atr[i]
                        wi, bi = first_close(C, i + 1, e + 2 * (e - risk), risk)
                        if wi is not None: outs.append(wi); rets.append(C[i + bi] / e - 1 - COST); hb.append(bi)
                    nres = len(outs)
                    if outs: c3, c3r, c3b = float(np.mean(outs)), float(np.mean(rets)), float(np.mean(hb))
            # the trade's result: exit at the deciding close (a gap past a line is taken as it came), minus the cost
            ret = np.nan if w is None else float(C[t + bars] / r.entry - 1 - COST)
            res.append((idx, np.nan if w is None else float(w), np.nan if bars is None else float(bars), c3, nres, ret, c3r, c3b))
        print(tk, tf, flush=True)
    R = pd.DataFrame(res, columns=['idx', 'w3', 'w3_bars', 'c3_works', 'c3_resolved', 'ret3', 'c3_ret', 'c3_bars']).set_index('idx')
    sig = sig.join(R)
    sig.to_csv(out, index=False)
    e = sig[sig.not_entered == 0]
    print(f'entered {len(e)}; resolved {e.w3.notna().sum()} (works {int((e.w3 == 1).sum())}, tidak {int((e.w3 == 0).sum())}); '
          f'unresolved {e.w3.isna().sum()}; with a comparator {e.c3_works.notna().sum()}')
