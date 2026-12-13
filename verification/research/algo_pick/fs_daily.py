"""The daily watchlist and entry rules (and, locked 2026-12-13 before set C, FILTER: the CONFIRM trades whose signal
day has the group buying, R10 > 0, against those with R10 <= 0; the user's "Ok"), tested as trades (the user 2026-12-13: "Ok" to the criteria and the tickers; rules
locked before the run: 80th percentile, weekly SMI < -40, 60 sessions).

Per ticker, each year Y from 2021: the seat group is built from the swings confirmed before Y (alpha_swings.py, weekly
I61 defaults) with fs_seat_greedy's method (residual net = net minus its price reaction, fitted on days before Y; the 10
sessions AFTER each swing, signed; seats ranked by t, grown greedily to at most 5); a ticker-year needs >= 6 such swings.
Daily (data up to t; the weekly SMI of the last week that has ended on or before t):
  R10      = the group's residual net over the last 10 sessions (/ 20-session average traded value)
  W1       = weekly SMI < -40 (I61 tracking a swing low)
  W2       = W1 and R10 > 0                                   (watchlist)
  ENTRY    = W2 and R10 crosses above its 80th percentile of the 250 sessions before; buy at the next open
  STOP     = the lowest low since the SMI went below -40 (fixed at entry); a gap below exits at the open
  SELL     = weekly SMI > +40 and R10 below its 20th percentile; sell at the next open
  TIME     = 60 sessions after entry, at the close
  cost 0.4% per round trip; one position per ticker.
Comparisons with the same exits: CONFIRM (buy the session after the weekly SMI crosses back above -40, the indicator's
own swing-low confirmation, no group condition) and W1START (buy when the SMI first goes below -40). Also every day,
held 20 sessions. Earliness: sessions from an ENTRY to the SMI's crossing back above -40 in the same episode.
  python fs_daily.py DATA_DIR SWINGS_DIR SET_NAME TICKER...
"""
import json, sys
import numpy as np, pandas as pd
from alpha_swings import weekly, swings as alpha
B, A, MAXK, COST, HOLD = 20, 10, 5, 0.004, 60


def load(d, t):
    b = json.load(open(f'{d}/{t}/br.json')); br = pd.DataFrame(b['rows'], columns=b['columns'])
    br['date'] = pd.to_datetime(br.trade_date)
    for c in ['buy_value', 'sell_value']: br[c] = pd.to_numeric(br[c]).fillna(0.0)
    br['net'] = br.buy_value - br.sell_value; br['seat'] = br.broker + '-' + br.investor_type.str[0]
    p = json.load(open(f'{d}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    idx = px.index[(px.index >= br.date.min()) & (px.index <= br.date.max())]
    X = br.pivot_table(index='date', columns='seat', values='net', aggfunc='sum').reindex(idx).fillna(0.0)
    act = (X != 0).sum(); X = X[act[act >= 300].index]
    adv = br.groupby('date').buy_value.sum().reindex(idx).fillna(0.0).rolling(20, min_periods=10).mean().shift(1)
    return X.div(adv, axis=0), px.loc[idx], idx


def residual(Xn, px, until):
    c = px.close; Z = pd.DataFrame({'r0': c.pct_change(), 'r5': c.pct_change(5).shift(1), 'r20': c.pct_change(20).shift(1)}, index=Xn.index); Z['k'] = 1.0
    tr = (Xn.index < until) & Z.notna().all(axis=1) & Xn.notna().all(axis=1)
    beta, *_ = np.linalg.lstsq(Z[tr].values, Xn[tr].values, rcond=None)
    return Xn - pd.DataFrame(Z.fillna(0.0).values @ beta, index=Xn.index, columns=Xn.columns)


def tstat(v):
    v = v[~np.isnan(v)]
    return v.mean() / (v.std(ddof=1) / np.sqrt(len(v))) if len(v) > 2 and v.std() > 0 else np.nan


def pctl(s, q, n=250):
    return s.rolling(n, min_periods=120).quantile(q).shift(1)


def build_group(Xr, idx, sw, Y):
    start = pd.Timestamp(f'{Y}-01-01')
    s = sw[(sw.confirmed < start)]
    pos = np.array([idx.get_loc(x) for x in s.day]); ok = pos + A < np.searchsorted(idx, start)
    s, pos = s[ok], pos[ok]
    if len(s) < 6: return None
    sign = np.where(s.kind == 'L', 1.0, -1.0)
    M = Xr[::-1].rolling(A).sum()[::-1].shift(-1).values; S = M[pos] * sign[:, None]
    ts = np.array([tstat(S[:, j]) for j in range(M.shape[1])])
    order = [j for j in np.argsort(-np.nan_to_num(ts, nan=-1e9)) if not np.isnan(ts[j])]
    if not order: return None
    grp = [order[0]]; best = ts[order[0]]
    for j in order[1:MAXK * 4]:
        if len(grp) >= MAXK: break
        tt = tstat(S[:, grp + [j]].sum(axis=1))
        if tt > best: grp, best = grp + [j], tt
    return list(Xr.columns[grp])


def swing_days(sw, px, idx):
    days = []
    for _, r in sw.iterrows():
        wk = px[(px.index > r.bar - pd.Timedelta(days=7)) & (px.index <= r.bar)]
        days.append(wk.high.idxmax() if r.kind == 'H' else wk.low.idxmin() if len(wk) else pd.NaT)
    sw = sw.assign(day=days); return sw[sw.day.isin(idx)]


def simulate(px, entry, stop_lvl, sell, tag=None):
    """trades: entry signal on day t -> buy at t+1 open; exits: stop, SELL signal (next open), 60 sessions (close)"""
    o, h, l, c = px.open.values, px.high.values, px.low.values, px.close.values; n = len(c); out = []; i = 0
    ent = np.where(entry)[0]
    nxt = -1
    for t in ent:
        if t <= nxt or t + 1 >= n: continue
        e = o[t + 1]; st = stop_lvl[t]; exit_px = None; j = t + 1
        while j < n and j <= t + HOLD:
            if not np.isnan(st) and l[j] <= st: exit_px = min(o[j], st) if o[j] < st else st; break
            if sell[j] and j + 1 < n: exit_px = o[j + 1]; j += 1; break
            j += 1
        if exit_px is None: j = min(t + HOLD, n - 1); exit_px = c[j]
        out.append({'entry_day': px.index[t], 'ret': exit_px / e - 1 - COST, 'days': j - t, 'r10': tag[t] if tag is not None else np.nan}); nxt = j
    return out


def run(d, swd, t):
    Xn, px, idx = load(d, t)
    sw = swing_days(pd.read_csv(f'{swd}/{t}_alpha_swings.csv', parse_dates=['bar', 'confirmed']), px, idx)
    w = weekly(d, t); _, smi_w = alpha(w)
    # the weekly SMI of the last week ended on or before each day
    smi = smi_w.reindex(idx, method='ffill')
    smi[idx < smi_w.index.min()] = np.nan
    lows = px.low
    # the lowest low since the SMI went below -40, for each day of an episode
    below = (smi < -40).values; lo = np.full(len(idx), np.nan); run_lo = np.nan
    for i in range(len(idx)):
        if below[i]: run_lo = lows.iloc[i] if (i == 0 or not below[i - 1]) else min(run_lo, lows.iloc[i]); lo[i] = run_lo
        else: run_lo = np.nan
    trades = {'ENTRY': [], 'CONFIRM': [], 'W1START': []}; early = []; groups = {}; w2days = 0; tdays = 0
    for Y in range(2021, 2027):
        g = build_group(residual(Xn, px, pd.Timestamp(f'{Y}-01-01')), idx, sw, Y) if True else None
        if not g: continue
        groups[Y] = g
        Xr = residual(Xn, px, pd.Timestamp(f'{Y}-01-01'))
        R10 = Xr[g].sum(axis=1).rolling(A).sum()
        p80, p20 = pctl(R10, 0.8), pctl(R10, 0.2)
        yr = (idx.year == Y)
        W1 = (smi < -40).values; W2 = W1 & (R10 > 0).values
        entry = yr & W2 & (R10 >= p80).values & ~(R10.shift(1) >= p80.shift(1)).values.astype(bool)
        sell = ((smi > 40) & (R10 < p20)).values
        conf = yr & (smi > -40).values & (smi.shift(1) <= -40).fillna(False).values
        w1s = yr & W1 & ~pd.Series(W1, index=idx).shift(1, fill_value=False).values.astype(bool)
        for k, e in (('ENTRY', entry), ('CONFIRM', conf), ('W1START', w1s)):
            # the stop for CONFIRM: the episode's lowest low (carried to the confirming day)
            st = pd.Series(lo, index=idx).ffill().values if k == 'CONFIRM' else lo
            trades[k] += [dict(r, ticker=t) for r in simulate(px, e, st, sell, R10.values)]
        for tt in np.where(entry)[0]:
            j = tt
            while j < len(idx) - 1 and smi.iloc[j] <= -40: j += 1
            early.append(j - tt)
        w2days += int((yr & W2).sum()); tdays += int(yr.sum())
    every = (px.close.shift(-20) / px.open.shift(-1) - 1 - COST)[(idx.year >= 2021)].dropna()
    return trades, early, groups, w2days, tdays, every


if __name__ == '__main__':
    d, swd, name = sys.argv[1], sys.argv[2], sys.argv[3]; tickers = sys.argv[4:]
    T = {'ENTRY': [], 'CONFIRM': [], 'W1START': []}; E = []; ev = []; G = {}; w2 = td = 0
    for t in tickers:
        tr, early, groups, a, b, every = run(d, swd, t)
        for k in T: T[k] += tr[k]
        E += early; ev.append(every); G[t] = groups; w2 += a; td += b
    pd.set_option('display.width', 220)
    print(f'=== set {name}: {len(tickers)} tickers, 2021-2026; watchlist (W2) on {w2 / max(td, 1):.1%} of ticker-days ===')
    rows = []
    for k, v in T.items():
        r = pd.DataFrame(v)
        if r.empty: rows.append({'rule': k, 'trades': 0}); continue
        rows.append({'rule': k, 'trades': len(r), 'tickers': r.ticker.nunique(), 'win': (r.ret > 0).mean(), 'avg': r.ret.mean(), 'median': r.ret.median(),
                     'worst': r.ret.min(), 'avg_days': r.days.mean(), 'sum': r.ret.sum()})
    allday = pd.concat(ev)
    rows.append({'rule': 'EVERY DAY, 20 sessions', 'trades': len(allday), 'win': (allday > 0).mean(), 'avg': allday.mean(), 'median': allday.median()})
    print(pd.DataFrame(rows).round(3).to_string(index=False))
    if E: print(f'ENTRY came {np.median(E):.0f} sessions (median) before the SMI crossed back above -40 (the indicator\'s confirmation); '
                f'{np.mean(np.array(E) > 0):.0%} came before it')
    c = pd.DataFrame(T['CONFIRM'])
    if len(c):
        f, x = c[c.r10 > 0], c[~(c.r10 > 0)]
        diff = f.ret.mean() - x.ret.mean(); rng = np.random.default_rng(0); lab = (c.r10 > 0).values; sims = []
        for _ in range(5000):
            q = rng.permutation(lab); sims.append(c.ret[q].mean() - c.ret[~q].mean())
        print(f'FILTER (CONFIRM with the group buying, R10 > 0): {len(f)} trades, win {(f.ret > 0).mean():.3f}, avg {f.ret.mean():+.4f}, median {f.ret.median():+.4f} | '
              f'CONFIRM with R10 <= 0: {len(x)} trades, win {(x.ret > 0).mean():.3f}, avg {x.ret.mean():+.4f}, median {x.ret.median():+.4f} | '
              f'difference {diff:+.4f}, chance p = {np.mean(np.array(sims) >= diff):.4f}')
    r = pd.DataFrame(T['ENTRY'])
    if len(r): print('ENTRY per ticker:', ', '.join(f'{k} {len(x)}/{x.ret.mean():+.3f}' for k, x in r.groupby('ticker')))
    print('groups of the last year built:', {t: (max(g), ' '.join(g[max(g)])) for t, g in G.items() if g})
    pd.DataFrame(T['ENTRY']).to_csv(f'{d}/../daily_entry_{name}.csv', index=False)
