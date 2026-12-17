"""The pullback signals of the research (signals/pullback/PULLBACK_TYPES.md), detected on the indicators compute_all.ts
wrote, on the TRAINING data only: every row from 2025-07-01 on (the locked final period, signals/pullback/LOCK.json) is
dropped before anything is read. No outcome is computed here.
- trigger: Alpha Price Action BUY break_a = 1 on bar t; Candle 1 and Candle A found as the indicator finds them (the 30
  completed bars before t; Candle 1 the lowest low, a tie the most recent; A the first older bar whose high is above
  Candle 1's high); the pullback leg = bars t - a .. t;
- trend (the first screen): the last daily bar known at t (the bar t itself on 1D; the session before on 4h and 1h) closes
  above its SMA 50 and that SMA is above its value 20 daily bars before;
- one signal per stock, timeframe and Candle 1 bar (the first break of that pullback);
- a signal is kept when its whole outcome window (the entry bar t + 1 to the expiry or the longest horizon) fits before
  the final period;
- types: BASE (every signal) and one flag per Alpha condition inside the leg (TYPES below).
Writes events.csv (one row per signal, the type flags, Candle 1/A offsets, entry and invalidation prices) and prints the
counts per type and timeframe.
  python3 -I detect.py IND_DIR OUT_DIR"""
import glob, json, os, sys
import numpy as np
import pandas as pd

FINAL_START = '2025-07-01'
WINDOW = {'1D': 20, '4h': 30, '1h': 35}        # LOCK.json: the expiry (>= the longest horizon) in bars from the entry
N = 30                                          # Price Action BUY lookback (its default)
PA = 'price_action_buy'
COLS = ['key', 'open', 'high', 'low', 'close', f'{PA}.break_a', f'{PA}.level_a', 'atr.atr',
        'alpha_stochastic.wt1', 'alpha_stochastic.middle', 'alpha_extract.bull', 'alpha_sma_band.lower', 'alpha_volatile.outside_down', 'alpha_sma_band.upper', 'alpha_sma_band.sma',
        'alpha_divergence.bull_div', 'alpha_price_structure_v2.confirmed_low', 'alpha_price_structure_v2.swing_low',
        'alpha_smi_mtf.smi1', 'alpha_smi_mtf.smi2', 'alpha_smi_mtf.smi3']

# Alpha SMI Multitimeframe at its defaults (the registry's): which SMI is the chart's own timeframe, which the higher one
# (none on 1D, whose own is the daily SMI), and its Oversold level
_REG = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../apps/edge-bff/terminal/src/data/indRegistry.json')))
_SMI = {q['k']: q['def'] for q in next(r for r in _REG if r['key'] == 'alpha_smi_mtf')['params']}
_TFNAME = {'1D': 'daily', '4h': '4h', '1h': '1h'}
SMI_OS = float(_SMI['os_level'])
def smi_cols(tf):
    tfs = [_SMI['tf1'], _SMI['tf2'], _SMI['tf3']]
    own = f'alpha_smi_mtf.smi{tfs.index(_TFNAME[tf]) + 1}'
    higher = f'alpha_smi_mtf.smi{tfs.index("daily") + 1}' if _TFNAME[tf] != 'daily' else None
    return own, higher

# the Alpha condition of each type, read on the pullback leg (bars t - a .. t, Candle 1 at t - c1); one place, read by the
# gallery too. Levels are the indicator's own (its middle, its bands), not numbers chosen here. STOCH: a first draft with
# the Oversold level (-60) found no daily signal (in a daily uptrend the lowest WT1 of a leg has a median of +14.5), so the
# draft reads the indicator's middle level; the shape galleries correct the definitions (handoff: the owner's eye sets the
# rules and thresholds of detection).
ANY = lambda f: (lambda d, leg, t, c1: any(f(d, j) for j in leg))
TYPES = {
    'STOCH': ('Alpha Stochastic: WT1 turun di bawah level tengah (0)',
              ANY(lambda d, j: d['alpha_stochastic.wt1'][j] < d['alpha_stochastic.middle'][j])),
    'EXTRACT': ('Alpha Extract: label BULL (BDO naik dari bawah pita)', ANY(lambda d, j: d['alpha_extract.bull'][j] == 1)),
    'VOLATILE': ('Alpha Volatile: jarak ke EMA26 di bawah pita Z', ANY(lambda d, j: d['alpha_volatile.outside_down'][j] == 1)),
    'SMABAND': ('Alpha SMA Band: low Candle 1 menyentuh pita SMA 50 dan close bertahan di atas pita bawah',
                lambda d, leg, t, c1: d['low'][t - c1] <= d['alpha_sma_band.upper'][t - c1]
                and all(d['close'][j] >= d['alpha_sma_band.lower'][j] for j in leg)),
    'DIVERGENCE': ('Alpha Divergence: bullish divergence terkonfirmasi', ANY(lambda d, j: d['alpha_divergence.bull_div'][j] == 1)),
    'SMI_MTF': ('Alpha SMI Multitimeframe: SMI timeframe sendiri turun ke Oversold (-40), SMI harian tetap di atas 0',
                lambda d, leg, t, c1: any(d['_smi_own'][j] < SMI_OS for j in leg) and (d['_smi_high'] is None or d['_smi_high'][t] > 0)),
    'PSV2_HL': ('Alpha Price Structure V2: swing low lebih tinggi terkonfirmasi',
                ANY(lambda d, j: d['alpha_price_structure_v2.confirmed_low'][j] == 1 and j > 0
                    and d['alpha_price_structure_v2.swing_low'][j] > d['alpha_price_structure_v2.swing_low'][j - 1])),
}


def load(path, extra=()):
    want = set(COLS) | set(extra)
    df = pd.read_csv(path, usecols=lambda c: c in want, low_memory=False)
    return df[df['key'] < FINAL_START].reset_index(drop=True)


def daily_trend(d1):
    """per daily date: close above SMA 50 and SMA 50 above its value 20 bars before"""
    sma = d1['alpha_sma_band.sma']
    return pd.Series(((d1['close'] > sma) & (sma > sma.shift(20))).values, index=d1['key'].values)


def detect(ticker, tf, df, trend):
    d = {c: df[c].to_numpy() for c in df.columns if c != 'key'}
    own, higher = smi_cols(tf)
    d['_smi_own'], d['_smi_high'] = d[own], (d[higher] if higher else None)
    keys = df['key'].to_numpy()
    L, H = d['low'], d['high']
    n, last_t = len(df), len(df) - 1 - WINDOW[tf]     # entry t + 1 .. t + WINDOW inside the training data
    tkeys = np.array(trend.index)
    seen, out = set(), []
    for t in np.flatnonzero(d[f'{PA}.break_a'] == 1):
        if t < N or t > last_t: continue
        c1 = 1
        for i in range(2, N + 1):
            if L[t - i] < L[t - c1]: c1 = i
        a = next((i for i in range(c1 + 1, N + 1) if H[t - i] > H[t - c1]), 0)
        if not a or (t - c1) in seen: continue
        if not np.isclose(H[t - a], d[f'{PA}.level_a'][t]): raise AssertionError(f'{ticker} {tf} {keys[t]}: Candle A differs from the indicator')
        day = keys[t][:10]
        k = np.searchsorted(tkeys, day, side='right' if tf == '1D' else 'left') - 1   # 1D: the day itself; intraday: the session before
        if k < 0 or not trend.iloc[k]: continue
        seen.add(t - c1)
        leg = range(t - a, t + 1)
        row = {'ticker': ticker, 'tf': tf, 't': int(t), 'key': keys[t], 'c1': c1, 'a': a, 'entry': float(df['open'][t + 1]),
               'cut': float(L[t - c1]), 'level_a': float(H[t - a]), 'atr': float(d['atr.atr'][t])}
        for name, (_, f) in TYPES.items(): row[name] = int(bool(f(d, leg, t, c1)))
        out.append(row)
    return out


if __name__ == '__main__':
    ind, outdir = sys.argv[1], sys.argv[2]
    os.makedirs(outdir, exist_ok=True)
    rows = []
    for p in sorted(glob.glob(f'{ind}/*_1D.csv.gz')):
        ticker = os.path.basename(p)[:-len('_1D.csv.gz')]
        d1 = load(p); trend = daily_trend(d1)
        for tf in ('1D', '4h', '1h'):
            f = f'{ind}/{ticker}_{tf}.csv.gz'
            if os.path.exists(f): rows += detect(ticker, tf, d1 if tf == '1D' else load(f), trend)
    ev = pd.DataFrame(rows)
    ev['not_entered'] = (ev['entry'] <= ev['cut']).astype(int)
    ev.to_csv(f'{outdir}/events.csv', index=False)
    print(f'last training key: before {FINAL_START}; signals {len(ev)}')
    for tf, g in ev.groupby('tf'):
        print(f'{tf}: {len(g)} signals, {g.ticker.nunique()} stocks, not entered {g.not_entered.sum()}')
        for name in ['BASE', *TYPES]:
            s = g if name == 'BASE' else g[g[name] == 1]
            per = s.groupby('ticker').size()
            print(f'  {name:11s} {len(s):6d} signals  stocks {s.ticker.nunique():3d}  stocks with >= 20: {(per >= 20).sum():3d}')
