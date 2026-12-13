"""Seat-level Broker Strength on clear swings, picked one by one and grown greedily (the user 2026-12-13: "B"). Rules fixed
before the run.

Seat = broker x investor type (FL56's choices, at the finest level), every board; seats with >= 300 active days.
Two versions of each seat's daily net (Rupiah / the stock's 20-session average traded value before the day):
  RAW      the net itself;
  RESIDUAL the net minus its usual reaction to the price: a least-squares fit, on train days only, of the net on the day's
           return and the returns of the 5 and 20 sessions before; the fitted part is removed on every day (train and
           test use the train coefficients).
Swing windows (alpha_swings.py, weekly I61): BEFORE = sum of the 20 sessions ending on the swing day; AFTER = the 10
sessions after it (before the indicator confirms). Signed +1 at lows, -1 at highs.
Selection on train swings (to 2023): seats ranked by the t of their signed values (mean / standard error over the
swings); the group starts with the best seat and takes the next ranked seat while the group's t improves, at most 5.
Test (2024 onwards): the group's mean signed value against 2,000 random sets of test dates with the same mix of lows and
highs (p), and the share of test swings it got right.
  python fs_seat_greedy.py DATA_DIR SWINGS_DIR TICKER...
"""
import json, sys
import numpy as np, pandas as pd
SPLIT = pd.Timestamp('2024-01-01'); B, A, MAXK = 20, 10, 5
rng = np.random.default_rng(0)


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
    V = br.groupby('date').buy_value.sum().reindex(idx).fillna(0.0)
    adv = V.rolling(20, min_periods=10).mean().shift(1)
    return X.div(adv, axis=0), px.loc[idx], idx


def residual(Xn, px):
    c = px.close; Z = pd.DataFrame({'r0': c.pct_change(), 'r5': c.pct_change(5).shift(1), 'r20': c.pct_change(20).shift(1)}, index=Xn.index)
    Z['k'] = 1.0
    tr = (Xn.index < SPLIT) & Z.notna().all(axis=1) & Xn.notna().all(axis=1)
    beta, *_ = np.linalg.lstsq(Z[tr].values, Xn[tr].values, rcond=None)
    fit = pd.DataFrame(Z.fillna(0.0).values @ beta, index=Xn.index, columns=Xn.columns)
    return Xn - fit


def swing_days(sw, px, idx):
    days = []
    for _, r in sw.iterrows():
        wk = px[(px.index > r.bar - pd.Timedelta(days=7)) & (px.index <= r.bar)]
        days.append(wk.high.idxmax() if r.kind == 'H' else wk.low.idxmin())
    sw = sw.assign(day=days); return sw[sw.day.isin(idx)]


def tstat(v):
    v = v[~np.isnan(v)]
    return v.mean() / (v.std(ddof=1) / np.sqrt(len(v))) if len(v) > 2 and v.std() > 0 else np.nan


def run(d, swd, t):
    Xn, px, idx = load(d, t)
    sw = swing_days(pd.read_csv(f'{swd}/{t}_alpha_swings.csv', parse_dates=['bar', 'confirmed']), px, idx)
    pos = np.array([idx.get_loc(x) for x in sw.day]); sign = np.where(sw.kind == 'L', 1.0, -1.0)
    tr = (sw.day < SPLIT).values; te = ~tr
    out = []
    for ver, Xv in (('RAW', Xn), ('RESIDUAL', residual(Xn, px))):
        for win in ('BEFORE', 'AFTER'):
            W = Xv.rolling(B).sum() if win == 'BEFORE' else Xv[::-1].rolling(A).sum()[::-1].shift(-1)
            M = W.values; S_tr = M[pos[tr]] * sign[tr][:, None]
            ts = np.array([tstat(S_tr[:, j]) for j in range(M.shape[1])])
            order = [j for j in np.argsort(-np.nan_to_num(ts, nan=-1e9)) if not np.isnan(ts[j])]
            if not order or te.sum() == 0: continue   # too few train swings for a t, or no test swing
            grp = [order[0]]; best = ts[order[0]]
            for j in order[1:MAXK * 4]:
                if len(grp) >= MAXK: break
                cand = grp + [j]; tt = tstat(S_tr[:, cand].sum(axis=1))
                if tt > best: grp, best = cand, tt
            g = M[:, grp].sum(axis=1)
            sig_te = g[pos[te]] * sign[te]; real = np.nanmean(sig_te)
            valid = np.where(~np.isnan(g))[0]; pool = valid[idx[valid] >= SPLIT]
            kl, kh = int((sign[te] > 0).sum()), int((sign[te] < 0).sum())
            sims = []
            for _ in range(2000):
                pl = rng.choice(pool, kl, replace=False); ph = rng.choice(pool, kh, replace=False)
                sims.append(np.nanmean(np.concatenate([g[pl], -g[ph]])))
            out.append({'ticker': t, 'version': ver, 'window': win, 'group': ' '.join(Xv.columns[grp]), 'seats': len(grp),
                        'train_t': best, 'train_right': (S_tr[:, grp].sum(axis=1) > 0).mean(), 'test_swings': int(te.sum()),
                        'test_score': real, 'test_right': (sig_te > 0).mean(), 'test_p': float(np.mean(np.array(sims) >= real))})
    return out


if __name__ == '__main__':
    d, swd = sys.argv[1], sys.argv[2]; rows = []
    for t in sys.argv[3:]: rows += run(d, swd, t)
    R = pd.DataFrame(rows); R.to_csv(f"{d}/../seat_greedy{__import__('os').environ.get('OUT_SUFFIX', '')}.csv", index=False)
    pd.set_option('display.width', 250); pd.set_option('display.max_colwidth', 40)
    print(R.round(3).to_string(index=False))
    print('\npooled over tickers (chance: test_score > 0 in half, p <= 0.10 in a tenth):')
    print(R.groupby(['version', 'window']).agg(tickers=('ticker', 'size'), score_pos=('test_score', lambda x: (x > 0).mean()),
          p10=('test_p', lambda x: (x <= 0.10).mean()), right=('test_right', 'mean'), median_p=('test_p', 'median')).round(2).to_string())
    seats = R.group.str.split().explode()
    print('\nseats picked (broker-investor) in >= 3 ticker groups:', seats.str.split('-').str[0].value_counts().loc[lambda s: s >= 3].to_dict())
