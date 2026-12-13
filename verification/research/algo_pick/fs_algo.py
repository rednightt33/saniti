"""Broker Strength algorithm (the user 2026-12-13: "kita mencari sebuah algo ... once kita dapat this algo, kita bisa apply to
another ticker. Goalnya adalah utilizing broker strength to identify certain broker that lead to future positive or negative
return when they buying or when they're selling, or when the indicator is naik ketika dia negatif, crossing zero, peak di
atas, turun").

Strength = FL56's formula: the Rupiah net buy (buy value - sell value) of a set of brokers summed over the last W = 50
sessions, every board and both investor types (FL56's defaults). It is computed for FL56's two groups (the current
Institutional-heavy and Retail-heavy lists of IDX_Broker_Profile) and for every single broker.

Events on a strength series S (data up to t only; d = S(t) - S(t-5); s = S's standard deviation over the 250 sessions
before t; the same event is not counted again within 10 sessions):
  UP0    S crosses above 0               DN0    S crosses below 0
  PEAK   S > 0.5 s and d turns negative  TROUGH S < -0.5 s and d turns positive
  RISEN  S < 0 and d turns positive      FALLP  S > 0 and d turns negative     (any size)
Outcome: t+1 open to t+20 close, minus the mean of every day of the same ticker and period (excess).
Train 2018-2023 (events whose 20 sessions end before 2024), test 2024-2026. A broker-event is "found" in train when it has
at least 8 events and |t| >= 2; the test then says whether its sign holds (by chance: half). The found brokers whose
buy-side events (UP0, TROUGH, RISEN) lead to gains form a "lead group"; its own strength is tested in 2024-2026.
  python fs_algo.py DATA_DIR TICKER...
"""
import json, sys, warnings
import numpy as np, pandas as pd
warnings.filterwarnings('ignore')
W, H, GAP = 50, 20, 10
SPLIT = pd.Timestamp('2024-01-01')
EVENTS = ['UP0', 'DN0', 'PEAK', 'TROUGH', 'RISEN', 'FALLP']
BUY_EV = ['UP0', 'TROUGH', 'RISEN']


def load(d, t):
    b = json.load(open(f'{d}/{t}/br.json')); br = pd.DataFrame(b['rows'], columns=b['columns'])
    br['date'] = pd.to_datetime(br.trade_date)
    for c in ['buy_value', 'sell_value']: br[c] = pd.to_numeric(br[c]).fillna(0.0)
    p = json.load(open(f'{d}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    net = br.assign(n=br.buy_value - br.sell_value).pivot_table(index='date', columns='broker', values='n', aggfunc='sum').fillna(0.0)
    net = net.reindex(px.index).fillna(0.0)
    net = net[net.index <= br.date.max()]; px = px.loc[net.index]
    return net, px


def classes(d):
    j = json.load(open(f'{d}/broker_profile.json'))
    return {r[0]: r[3] for r in j['rows']}


def events(S):
    """the event days of one strength series, point in time"""
    d = S - S.shift(5); s = S.rolling(250, min_periods=120).std().shift(1)
    up = (d > 0) & (d.shift(1) <= 0); dn = (d < 0) & (d.shift(1) >= 0)
    raw = {'UP0': (S > 0) & (S.shift(1) <= 0), 'DN0': (S < 0) & (S.shift(1) >= 0),
           'PEAK': dn & (S > 0.5 * s), 'TROUGH': up & (S < -0.5 * s), 'RISEN': up & (S < 0), 'FALLP': dn & (S > 0)}
    out = {}
    for k, m in raw.items():
        m = m.fillna(False).values; keep = np.zeros(len(m), bool); last = -10**9
        for i in np.where(m)[0]:
            if i - last >= GAP: keep[i] = True; last = i
        out[k] = pd.Series(keep, index=S.index)
    return out


def excess(px):
    f = px.close.shift(-H) / px.open.shift(-1) - 1
    tr = f.index < SPLIT; ok_tr = tr & (pd.Series(f.index, index=f.index).shift(-H - 1) < SPLIT)
    base_tr, base_te = f[ok_tr].mean(), f[~tr].mean()
    e = f.copy(); e[ok_tr] = f[ok_tr] - base_tr; e[~tr] = f[~tr] - base_te; e[tr & ~ok_tr] = np.nan
    return e, ok_tr, ~tr


def stat(x):
    x = x.dropna(); n = len(x)
    return n, (x.mean() if n else np.nan), (x.mean() / (x.std(ddof=1) / np.sqrt(n)) if n > 2 and x.std() > 0 else np.nan)


def run(d, t, cls, show=True):
    net, px = load(d, t); e, TR, TE = excess(px)
    S = {'GROUP inst': net[[b for b in net.columns if cls.get(b) == 'Institutional-heavy']].sum(axis=1).rolling(W).sum(),
         'GROUP retail': net[[b for b in net.columns if cls.get(b) == 'Retail-heavy']].sum(axis=1).rolling(W).sum()}
    active = (net != 0).sum()
    for b in active[active >= 300].index: S[b] = net[b].rolling(W).sum()
    rows = []
    for name, s in S.items():
        ev = events(s)
        for k in EVENTS:
            n1, m1, t1 = stat(e[ev[k] & TR]); n2, m2, t2 = stat(e[ev[k] & TE])
            rows.append({'ticker': t, 'series': name, 'class': cls.get(name, 'group' if name.startswith('GROUP') else '?'), 'event': k,
                         'n_train': n1, 'ex_train': m1, 't_train': t1, 'n_test': n2, 'ex_test': m2, 't_test': t2})
    T = pd.DataFrame(rows)
    found = T[(T.n_train >= 8) & (T.t_train.abs() >= 2) & (T.n_test >= 3) & ~T.series.str.startswith('GROUP')]
    held = (np.sign(found.ex_train) == np.sign(found.ex_test))
    weak = T[(T.n_train >= 8) & (T.t_train.abs() < 1) & (T.n_test >= 3) & ~T.series.str.startswith('GROUP')]
    held_weak = (np.sign(weak.ex_train) == np.sign(weak.ex_test))
    # the lead group: brokers whose buy-side events led to gains in train (t >= 2)
    lead = sorted(set(found[found.event.isin(BUY_EV) & (found.ex_train > 0)].series))
    lag = sorted(set(found[found.event.isin(BUY_EV) & (found.ex_train < 0)].series))
    grp = {}
    for nm, L in (('LEAD', lead), ('LAG', lag)):
        if not L: continue
        ev = events(net[L].sum(axis=1).rolling(W).sum())
        grp[nm] = {k: stat(e[ev[k] & TE]) for k in EVENTS}
    if show:
        pd.set_option('display.width', 220)
        print(f'\n######## {t}: {len(net)} sessions {net.index[0].date()}..{net.index[-1].date()}; {len(S) - 2} brokers with >= 300 active days')
        print('FL56 groups (events of the group strength; excess forward 20-session return):')
        g = T[T.series.str.startswith('GROUP')][['series', 'event', 'n_train', 'ex_train', 't_train', 'n_test', 'ex_test', 't_test']]
        print(g.round(3).to_string(index=False))
        print(f'\nbroker-events found in train (|t| >= 2, >= 8 events): {len(found)}; sign held in test: {held.mean():.0%} '
              f'(chance 50%; the weak ones |t| < 1 held {held_weak.mean():.0%} of {len(weak)})')
        print(found.sort_values('t_train')[['series', 'class', 'event', 'n_train', 'ex_train', 't_train', 'n_test', 'ex_test']].round(3).to_string(index=False))
        print(f'\nLEAD group (buy-side events -> gains in train): {lead}\nLAG group (buy-side events -> losses in train): {lag}')
        for nm, r in grp.items():
            print(f'{nm} group strength, test 2024-2026:', ', '.join(f'{k} n={v[0]} ex={v[1]:+.3f}' for k, v in r.items() if v[0]))
    return T, found, held, held_weak, lead, lag, grp


if __name__ == '__main__':
    d = sys.argv[1]; cls = classes(d); tickers = sys.argv[2:]
    summ = []; allfound = []; grps = []
    for i, t in enumerate(tickers):
        T, found, held, hw, lead, lag, grp = run(d, t, cls, show=(i == 0))
        summ.append({'ticker': t, 'found': len(found), 'held': held.mean() if len(found) else np.nan, 'held_weak': hw.mean() if len(hw) else np.nan,
                     'lead': ' '.join(lead), 'lag': ' '.join(lag)})
        allfound.append(found); T.to_csv(f'{sys.argv[1]}/../fs_{t}.csv', index=False)
        for nm, r in grp.items():
            for k, v in r.items():
                if v[0]: grps.append({'ticker': t, 'group': nm, 'event': k, 'n': v[0], 'ex': v[1]})
    if len(tickers) > 1:
        S = pd.DataFrame(summ); F = pd.concat(allfound)
        print('\n=== every ticker: broker-events found in train and whether the sign held in 2024-2026 ===')
        print(S.round(2).to_string(index=False))
        print(f'\npooled: {len(F)} found, sign held {(np.sign(F.ex_train) == np.sign(F.ex_test)).mean():.0%} (chance 50%)')
        print('by event:', F.assign(h=np.sign(F.ex_train) == np.sign(F.ex_test)).groupby('event').h.agg(['size', 'mean']).round(2).to_dict('index'))
        print('by broker class:', F.assign(h=np.sign(F.ex_train) == np.sign(F.ex_test)).groupby('class').h.agg(['size', 'mean']).round(2).to_dict('index'))
        G = pd.DataFrame(grps)
        if len(G):
            print('\nLEAD and LAG group strength in 2024-2026, pooled over tickers (event-weighted excess):')
            print(G.groupby(['group', 'event']).apply(lambda x: pd.Series({'tickers': x.ticker.nunique(), 'n': x.n.sum(), 'ex': np.average(x.ex, weights=x.n)})).round(3).to_string())
