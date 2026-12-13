"""When does Broker Strength turn, against the weekly I61 swings? (the user 2026-12-13: "Ok" to step 1 and 2). Rules fixed
before the run.

Strength S = FL56's formula (Rupiah net buy over 50 sessions, every board, both investor types) for the current
Institutional-heavy list, the Retail-heavy list, and the foreign and domestic totals.
Turns of S, point in time: a zigzag on S whose reversal is one standard deviation of S over the 250 sessions before; a
PEAK is confirmed on the day S has fallen that far below its highest value since the last trough (TROUGH: the mirror). Each
turn has its extreme day and its confirmation day.
For each price swing (alpha_swings.py, the session of the weekly extreme) the nearest turn of the matching kind (peak for
a swing high, trough for a swing low) within 60 sessions either side: its lead (extreme day minus swing day, in sessions,
negative = S turned first) and whether its confirmation came before the indicator's confirmation of the swing.
Precision: the share of S turns that have a price swing of the matching kind within 40 sessions, against the same turns
moved by a random offset (2,000 draws).
  python fs_timing.py DATA_DIR SWINGS_DIR TICKER...
"""
import json, sys
import numpy as np, pandas as pd
W = 50; rng = np.random.default_rng(0)


def series(d, t):
    b = json.load(open(f'{d}/{t}/br.json')); br = pd.DataFrame(b['rows'], columns=b['columns'])
    br['date'] = pd.to_datetime(br.trade_date)
    for c in ['buy_value', 'sell_value']: br[c] = pd.to_numeric(br[c]).fillna(0.0)
    br['net'] = br.buy_value - br.sell_value
    p = json.load(open(f'{d}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    idx = px.index[(px.index >= br.date.min()) & (px.index <= br.date.max())]
    cls = {r[0]: r[3] for r in json.load(open(f'{d}/broker_profile.json'))['rows']}
    br['cls'] = br.broker.map(cls)
    S = {'inst': br[br.cls == 'Institutional-heavy'], 'retail': br[br.cls == 'Retail-heavy'],
         'foreign': br[br.investor_type == 'Foreign'], 'domestic': br[br.investor_type == 'Domestic']}
    return {k: v.groupby('date').net.sum().reindex(idx).fillna(0.0).rolling(W).sum() for k, v in S.items()}, px, idx


def turns(S):
    sd = S.rolling(250, min_periods=120).std().shift(1).values; v = S.values; idx = S.index
    out = []; mode = 0; hi = lo = None; hi_i = lo_i = 0
    for i in range(len(v)):
        if np.isnan(v[i]) or np.isnan(sd[i]): continue
        if hi is None: hi = lo = v[i]; hi_i = lo_i = i
        if v[i] > hi: hi, hi_i = v[i], i
        if v[i] < lo: lo, lo_i = v[i], i
        if mode >= 0 and v[i] <= hi - sd[i]:
            out.append(('PEAK', idx[hi_i], idx[i], hi)); mode = -1; lo, lo_i = v[i], i
        elif mode <= 0 and v[i] >= lo + sd[i]:
            out.append(('TROUGH', idx[lo_i], idx[i], lo)); mode = 1; hi, hi_i = v[i], i
    return pd.DataFrame(out, columns=['kind', 'extreme', 'confirmed', 'value'])


def swing_days(sw, px, idx):
    days = []
    for _, r in sw.iterrows():
        wk = px[(px.index > r.bar - pd.Timedelta(days=7)) & (px.index <= r.bar)]
        days.append(wk.high.idxmax() if r.kind == 'H' else wk.low.idxmin())
    sw = sw.assign(day=days); return sw[sw.day.isin(idx)]


def match(sw, T, idx, invert=False):
    """for each swing, the nearest turn of the matching kind (invert: a peak for a low, as for a series that moves against
    the price)"""
    pos = {d: i for i, d in enumerate(idx)}; rows = []
    for _, r in sw.iterrows():
        want = ('PEAK' if r.kind == 'H' else 'TROUGH') if not invert else ('TROUGH' if r.kind == 'H' else 'PEAK')
        c = T[T.kind == want]
        if c.empty: continue
        lag = np.array([pos[e] - pos[r.day] for e in c.extreme])
        j = np.argmin(np.abs(lag))
        if abs(lag[j]) > 60: rows.append({'swing': r.kind, 'day': r.day.date(), 'lead': np.nan, 'turn_confirmed_first': np.nan}); continue
        tc = c.iloc[j].confirmed
        rows.append({'swing': r.kind, 'day': r.day.date(), 'lead': lag[j], 'turn_confirmed': tc.date(), 'swing_confirmed': r.confirmed.date(),
                     'turn_confirmed_first': tc < r.confirmed})
    return pd.DataFrame(rows)


def precision(sw, T, idx, invert=False):
    pos = {d: i for i, d in enumerate(idx)}
    sp = {'H': np.array([pos[d] for d in sw[sw.kind == 'H'].day]), 'L': np.array([pos[d] for d in sw[sw.kind == 'L'].day])}
    def rate(off):
        ok = []
        for _, r in T.iterrows():
            k = ('H' if r.kind == 'PEAK' else 'L') if not invert else ('L' if r.kind == 'PEAK' else 'H')
            p = pos[r.extreme] + off
            ok.append(len(sp[k]) and np.min(np.abs(sp[k] - p)) <= 40)
        return np.mean(ok) if ok else np.nan
    real = rate(0); sims = [rate(rng.integers(-500, 500)) for _ in range(400)]
    return real, float(np.mean([s >= real for s in sims]))


if __name__ == '__main__':
    d, swd = sys.argv[1], sys.argv[2]; out = []
    pd.set_option('display.width', 220)
    for t in sys.argv[3:]:
        S, px, idx = series(d, t)
        sw = swing_days(pd.read_csv(f'{swd}/{t}_alpha_swings.csv', parse_dates=['bar', 'confirmed']), px, idx)
        for name, s in S.items():
            T = turns(s)
            for inv in (False, True):
                M = match(sw, T, idx, inv); prec, p = precision(sw, T, idx, inv)
                m = M.dropna(subset=['lead'])
                out.append({'ticker': t, 'series': name, 'reading': 'against price' if inv else 'with price', 'swings': len(sw), 'turns': len(T),
                            'matched': len(m), 'median_lead': m.lead.median() if len(m) else np.nan,
                            'turned_first_share': (m.lead < 0).mean() if len(m) else np.nan,
                            'confirmed_first_share': m.turn_confirmed_first.astype(float).mean() if len(m) else np.nan,
                            'precision': prec, 'precision_p': p})
                if t == sys.argv[3] and name == 'inst' and not inv:
                    print(f'{t} institutional strength (with price): each swing and the nearest strength turn')
                    print(M.to_string(index=False))
    O = pd.DataFrame(out); O.to_csv(f'{d}/../timing_all.csv', index=False)
    print('\nper ticker and series (median_lead in sessions, negative = strength turned before the price swing):')
    print(O.round(2).to_string(index=False))
    print('\npooled over tickers:')
    print(O.groupby(['series', 'reading']).agg(tickers=('ticker', 'size'), matched=('matched', 'sum'), median_lead=('median_lead', 'median'),
                                                 confirmed_first=('confirmed_first_share', 'mean'), precision=('precision', 'mean'),
                                                 tickers_p05=('precision_p', lambda x: int((x <= 0.05).sum()))).round(2).to_string())
