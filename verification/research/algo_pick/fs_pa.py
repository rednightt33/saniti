"""Price action buy with Broker Strength pre-conditions and SMA filters, daily data only (the user 2026-12-13: "Uji 1 per 1
filter SMA", "Harus di tutup diatas", "Hitung saja forward return masing2 kombinasi 5 10 20 D atau ketika candle
breakdown candle A low"; the band "Ok": 120 sessions, 1 SD, 5 candles). Rules locked before the run.

Broker Strength S (FL56's formula): the Rupiah net buy (buy - sell) over 50 sessions, every board, of one of 4 combos:
{Institutional-heavy, Retail-heavy} (the current IDX_Broker_Profile classes) x {Foreign, Domestic}.
Band (FL34's pastBand, calc/flow.ts:427): mean +- 1 SD (population) of S over the 120 sessions before t.
  K0 very negative: on some day of the 5 candles before t, S < lower band and S < 0
  K1 less negative: S(t-5) < 0, S(t) < 0, S(t) > S(t-5)
  K2 turned positive: S(t-5) < 0, S(t) > 0
Trigger (price action buy): close(t) > high(t-1). Trend filter: none, or close(t) > SMA 20 / 50 / 100 / 200.
Variants per combo: K1, K2, K0+K1, K0+K2, each with each filter; the baseline is the trigger with the same filter and no
Broker Strength condition.
Outcomes from the next open, 0.4% round-trip cost subtracted: the close 5, 10 and 20 sessions after t; and PA SELL exit:
the first session j > t whose close is below the previous low, out at the next open (at most 60 sessions, then the close).
Every signal day counts (an event study). Period 2019 to the last broker day.
  python fs_pa.py DATA_DIR SETNAME:T1,T2,... [SETNAME:...]
"""
import json, sys
import numpy as np, pandas as pd
W, N, COST, CAP = 50, 120, 0.004, 60
HZ = (5, 10, 20)


def supertrend_up(H, L, C, n=10, f=3.0):
    """the Terminal's Supertrend direction (calc/indicators.ts: ATR by Wilder's average seeded with the mean of the first
    n true ranges)"""
    N = len(C); tr = np.r_[H[0] - L[0], np.maximum.reduce([H[1:] - L[1:], abs(H[1:] - C[:-1]), abs(L[1:] - C[:-1])])]
    atr = np.full(N, np.nan)
    if N > n:
        atr[n - 1] = tr[:n].mean()
        for i in range(n, N): atr[i] = (atr[i - 1] * (n - 1) + tr[i]) / n
    up = np.zeros(N, bool); fu = fl = prev = None; d = 1
    for i in range(N):
        a = atr[i]
        if np.isnan(a): continue
        mid = (H[i] + L[i]) / 2; bu, bl = mid + f * a, mid - f * a
        nfl = bl if fl is None or bl > fl or C[i - 1] < fl else fl
        nfu = bu if fu is None or bu < fu or C[i - 1] > fu else fu
        if prev is None: d = 1
        elif prev == fu: d = 1 if C[i] > nfu else -1
        else: d = -1 if C[i] < nfl else 1
        fl, fu = nfl, nfu; prev = fl if d == 1 else fu; up[i] = d == 1
    return up


def band_lower(S):
    m = S.rolling(N).mean().shift(1); sd = S.rolling(N).std(ddof=0).shift(1)
    return m - sd


def one(d, t, cls):
    b = json.load(open(f'{d}/{t}/br.json')); br = pd.DataFrame(b['rows'], columns=b['columns'])
    br['date'] = pd.to_datetime(br.trade_date)
    for c in ['buy_value', 'sell_value']: br[c] = pd.to_numeric(br[c]).fillna(0.0)
    br['net'] = br.buy_value - br.sell_value; br['cls'] = br.broker.map(cls)
    p = json.load(open(f'{d}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    px = px[px.index <= br.date.max()]; idx = px.index
    o, h, l, c = px.open.values, px.high.values, px.low.values, px.close.values; n = len(c)
    out = {}
    for k in HZ:
        f = np.full(n, np.nan); f[:n - k] = c[k:] / np.r_[o[1:], np.nan][:n - k] - 1 - COST; out[f'f{k}'] = f
    pasell = np.r_[False, c[1:] < l[:-1]]
    ex = np.full(n, np.nan)
    nxt_sell = np.full(n, -1); last = -1
    for i in range(n - 1, -1, -1):
        nxt_sell[i] = last
        if pasell[i]: last = i
    for i in range(n - 2):
        j = nxt_sell[i]
        if j != -1 and j - i <= CAP and j + 1 < n: ex[i] = o[j + 1] / o[i + 1] - 1 - COST
        elif i + CAP < n: ex[i] = c[i + CAP] / o[i + 1] - 1 - COST
    out['pa_exit'] = ex
    trig = np.r_[False, c[1:] > h[:-1]]
    sma = {f'SMA{k}': c > pd.Series(c).rolling(k).mean().values for k in (20, 50, 100, 200)}; sma['none'] = np.ones(n, bool)
    # trend strength filters (the user 2026-12-13: "Sure, boleh ditambahkan"): ADX(14) >= 25 with +DI > -DI; SMA20 > SMA50 >
    # SMA200; Kaufman efficiency ratio over 20 sessions >= 0.3; Supertrend (ATR 10, factor 3, calc/indicators.ts) pointing up
    sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
    from research import adx as _adx
    a_, pdi_, mdi_, _ = _adx(px)
    sma['ADX25'] = ((a_ >= 25) & (pdi_ > mdi_)).fillna(False).values
    m20, m50, m200 = (pd.Series(c).rolling(k).mean().values for k in (20, 50, 200))
    sma['SMA_ALIGN'] = (m20 > m50) & (m50 > m200)
    cs = pd.Series(c); er = (cs - cs.shift(20)).abs() / cs.diff().abs().rolling(20).sum()
    sma['ER30'] = (er >= 0.3).fillna(False).values
    sma['SUPERTREND'] = supertrend_up(h, l, c)
    period = (idx >= '2019-01-01')
    conds = {}; reentry_of = {}
    for g, gl in (('inst', 'Institutional-heavy'), ('retail', 'Retail-heavy')):
        for inv in ('Foreign', 'Domestic'):
            S = br[(br.cls == gl) & (br.investor_type == inv)].groupby('date').net.sum().reindex(idx).fillna(0.0).rolling(W).sum()
            lo = band_lower(S); s5 = S.shift(5)
            k0 = ((S < lo) & (S < 0)).astype(float).shift(1).rolling(5).max().fillna(0).astype(bool).values
            k1 = ((s5 < 0) & (S < 0) & (S > s5)).values; k2 = ((s5 < 0) & (S > 0)).values
            name = f'{g}-{inv[0]}'
            conds[f'{name} K1'] = k1; conds[f'{name} K2'] = k2; conds[f'{name} K0+K1'] = k0 & k1; conds[f'{name} K0+K2'] = k0 & k2
            # K3 (the user 2026-12-13): S was below the band and came back inside it (yesterday below the lower line, today at
            # or above it), on the trigger day or within the 5 sessions before; meant to be read with an SMA filter
            back = ((S.shift(1) < lo.shift(1)) & (S >= lo)).astype(float).rolling(6, min_periods=1).max().fillna(0).astype(bool).values
            conds[f'{name} K3'] = back
            # K3F (the user 2026-12-13, "coba pakai cara kamu"): K3 with only the first break of each re-entry counted
            ev = ((S.shift(1) < lo.shift(1)) & (S >= lo)).values; last = np.full(n, -1); cur = -1
            for i in range(n):
                if ev[i]: cur = i
                last[i] = cur
            reentry_of[f'{name} K3F'] = np.where(back, last, -1); conds[f'{name} K3F'] = back
    rows = []
    for fl, fm in sma.items():
        base = trig & fm & period
        for cname, cm in [('BASE (no BS)', np.ones(n, bool))] + list(conds.items()):
            m = base & cm
            if cname in reentry_of:      # the first signal of each re-entry only
                seen = set(); keep = np.zeros(n, bool)
                for i in np.where(m)[0]:
                    e = reentry_of[cname][i]
                    if e >= 0 and e not in seen: seen.add(e); keep[i] = True
                m = keep
            for i in np.where(m)[0]:
                rows.append((t, fl, cname, idx[i].year, *[out[k][i] for k in ('f5', 'f10', 'f20', 'pa_exit')], idx[i]))
    return rows


if __name__ == '__main__':
    d = sys.argv[1]; cls = {r[0]: r[3] for r in json.load(open(f'{d}/broker_profile.json'))['rows']}
    rows = []
    for arg in sys.argv[2:]:
        s, ts = arg.split(':')
        for t in ts.split(','): rows += [(s, *r) for r in one(d, t, cls)]
    R = pd.DataFrame(rows, columns=['set', 'ticker', 'filter', 'cond', 'year', 'f5', 'f10', 'f20', 'pa_exit', 'date'])
    R.to_pickle(f'{d}/../pa_rows.pkl')
    M = ['f5', 'f10', 'f20', 'pa_exit']
    agg = R.groupby(['filter', 'cond'])[M].agg(['count', 'mean', 'median', lambda x: (x > 0).mean()])
    rowsum = []
    for (fl, cn), x in R.groupby(['filter', 'cond']):
        b = R[(R['filter'] == fl) & (R.cond == 'BASE (no BS)')]
        r = {'filter': fl, 'cond': cn, 'signals': len(x), 'tickers': x.ticker.nunique()}
        for k in M:
            r[f'{k}_avg'] = x[k].mean(); r[f'{k}_win'] = (x[k].dropna() > 0).mean()
        # excess over the baseline, ticker by ticker (each ticker's mean minus its baseline mean), and its t over tickers
        pt = x.groupby('ticker')[['f20', 'pa_exit']].mean(); bt = b.groupby('ticker')[['f20', 'pa_exit']].mean()
        ex = (pt - bt.reindex(pt.index)).dropna()
        for k in ('f20', 'pa_exit'):
            e = ex[k]; r[f'{k}_excess'] = e.mean(); r[f'{k}_t'] = e.mean() / (e.std(ddof=1) / np.sqrt(len(e))) if len(e) > 2 and e.std() > 0 else np.nan
        # sets where the variant beats the baseline on 20 sessions
        sb = x.groupby('set').f20.mean() - b.groupby('set').f20.mean()
        r['sets_beat_f20'] = int((sb > 0).sum()); rowsum.append(r)
    S = pd.DataFrame(rowsum)
    S.to_csv(f'{d}/../pa_summary.csv', index=False)
    pd.set_option('display.width', 250); pd.set_option('display.max_rows', 200)
    cols = ['filter', 'cond', 'signals', 'tickers', 'f5_avg', 'f10_avg', 'f20_avg', 'f20_win', 'pa_exit_avg', 'pa_exit_win', 'f20_excess', 'f20_t', 'pa_exit_excess', 'pa_exit_t', 'sets_beat_f20']
    print('=== baselines (the trigger with each filter, no Broker Strength condition) ===')
    print(S[S.cond == 'BASE (no BS)'][cols].round(4).to_string(index=False))
    V = S[S.cond != 'BASE (no BS)']
    print(f'\n=== {len(V)} variants: the 15 best by 20-session excess over their baseline (t over tickers) ===')
    print(V.sort_values('f20_excess', ascending=False)[cols].head(15).round(4).to_string(index=False))
    print('\n=== the 5 worst ===')
    print(V.sort_values('f20_excess')[cols].head(5).round(4).to_string(index=False))
    print(f'\nvariants with 20-session excess t >= 2: {(V.f20_t >= 2).sum()} of {len(V)} (chance about {0.025 * len(V):.0f}); '
          f'with PA-exit excess t >= 2: {(V.pa_exit_t >= 2).sum()}; beating the baseline in all three sets (20 sessions): {(V.sets_beat_f20 == 3).sum()}')
    print('\nby condition (mean over filters and combos):')
    V2 = V.assign(k=V.cond.str.split(' ').str[1])
    print(V2.groupby('k')[['signals', 'f20_avg', 'f20_excess', 'pa_exit_avg', 'pa_exit_excess']].mean().round(4).to_string())
    print('\nby combo:')
    V2 = V.assign(g=V.cond.str.split(' ').str[0])
    print(V2.groupby('g')[['signals', 'f20_avg', 'f20_excess', 'pa_exit_avg', 'pa_exit_excess']].mean().round(4).to_string())
