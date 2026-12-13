"""The intersection rule (the user 2026-12-13: "buat kayak semacam irisan ... antara candle trigger dan broker strength
trigger ... broker strength trigger duluan, baru ada candle, ataupun kebalikannya, dalam beberapa hari terakhir, maka
that's a signal to enter"; "Keduanya diuji dan dibandingkan"; the z-score "setuju"). Rules locked before the run:

Broker Strength series (data up to t):
  FL56 combos: the Rupiah net buy over 50 sessions of {Institutional-heavy, Retail-heavy} x {Foreign, Domestic} (4);
  SEATS: the ticker's seat group (fs_daily.build_group, rebuilt each year from the swings confirmed before it), its
         residual net summed over 50 sessions.
  z = (S - mean) / std over the 250 sessions before t.
BS BUY trigger on t:  (min z of the last 10 sessions <= -1 and z(t) - that min >= 0.5) or S crosses above 0;
BS SELL trigger:      (max z of the last 10 sessions >= +1 and that max - z(t) >= 0.5) or S crosses below 0.
CANDLE BUY: close(t) > high(t-1); CANDLE SELL: close(t) < low(t-1).
SIGNAL BUY on t: one trigger on t and the other on t or within the 5 sessions before (either order); SELL the same.
Trade: buy at the next open; exit at the next open after a SELL signal, at the stop (the lowest low of the 5 sessions
before the entry; a gap below exits at the open) or after 20 sessions at the close; 0.4% per round trip; one at a time.
Comparisons with the same exits: CANDLE BUY alone; BS BUY alone; every day held 20 sessions. SELL signals are also read
on their own: the 20-session return after them (no short selling on IDX: an exit, not a trade).
Years 2021-2026 (the seat groups need swings before the year).
  python fs_irisan.py DATA_DIR SWINGS_DIR SETNAME:T1,T2,... [SETNAME:...]
"""
import json, sys
import numpy as np, pandas as pd
import fs_daily as F
W, Z, K, HOLD, COST = 50, 250, 5, 20, 0.004


def zscore(S):
    m = S.rolling(Z, min_periods=120).mean().shift(1); s = S.rolling(Z, min_periods=120).std().shift(1)
    return (S - m) / s


def bs_triggers(S):
    z = zscore(S); mn = z.rolling(10, min_periods=5).min(); mx = z.rolling(10, min_periods=5).max()
    up0 = (S > 0) & (S.shift(1) <= 0); dn0 = (S < 0) & (S.shift(1) >= 0)
    buy = ((mn <= -1) & (z - mn >= 0.5)) | up0; sell = ((mx >= 1) & (mx - z >= 0.5)) | dn0
    return buy.fillna(False).values, sell.fillna(False).values


def irisan(a, b):
    """True on t when one trigger is on t and the other on t or within the K sessions before"""
    ra = pd.Series(a).rolling(K + 1, min_periods=1).max().astype(bool).values
    rb = pd.Series(b).rolling(K + 1, min_periods=1).max().astype(bool).values
    return (a & rb) | (b & ra)


def trade(px, entry, sell, yr):
    o, h, l, c = px.open.values, px.high.values, px.low.values, px.close.values; n = len(c); out = []; nxt = -1
    for t in np.where(entry & yr)[0]:
        if t <= nxt or t + 1 >= n or t < K: continue
        e = o[t + 1]; st = l[t - K + 1:t + 1].min(); j = t + 1; xp = None
        while j < n and j <= t + HOLD:
            if l[j] <= st: xp = min(o[j], st); break
            if sell[j] and j + 1 < n: xp = o[j + 1]; j += 1; break
            j += 1
        if xp is None: j = min(t + HOLD, n - 1); xp = c[j]
        out.append(xp / e - 1 - COST); nxt = j
    return out


def run(d, swd, t, cls):
    Xn, px, idx = F.load(d, t)
    b = json.load(open(f'{d}/{t}/br.json')); br = pd.DataFrame(b['rows'], columns=b['columns'])
    br['date'] = pd.to_datetime(br.trade_date)
    for c in ['buy_value', 'sell_value']: br[c] = pd.to_numeric(br[c]).fillna(0.0)
    br['net'] = br.buy_value - br.sell_value; br['cls'] = br.broker.map(cls)
    series = {}
    for g, gl in (('inst', 'Institutional-heavy'), ('retail', 'Retail-heavy')):
        for inv in ('Foreign', 'Domestic'):
            s = br[(br.cls == gl) & (br.investor_type == inv)].groupby('date').net.sum().reindex(idx).fillna(0.0)
            series[f'FL56 {g}-{inv[0]}'] = s.rolling(W).sum()
    # the seat group's residual strength, year by year
    sw = F.swing_days(pd.read_csv(f'{swd}/{t}_alpha_swings.csv', parse_dates=['bar', 'confirmed']), px, idx)
    seat = pd.Series(np.nan, index=idx)
    for Y in range(2021, 2027):
        Xr = F.residual(Xn, px, pd.Timestamp(f'{Y}-01-01')); g = F.build_group(Xr, idx, sw, Y)
        if g: seat[idx.year == Y] = Xr[g].sum(axis=1).rolling(W).sum()[idx.year == Y]
        else: seat[idx.year == Y] = np.nan
    # the seat strength needs its own past for the z-score: rebuild it with each year's group over the 250 sessions before
    seat_full = {}
    for Y in range(2021, 2027):
        Xr = F.residual(Xn, px, pd.Timestamp(f'{Y}-01-01')); g = F.build_group(Xr, idx, sw, Y)
        if g: seat_full[Y] = Xr[g].sum(axis=1).rolling(W).sum()
    c, h, l = px.close.values, px.high.values, px.low.values
    cbuy = np.r_[False, c[1:] > h[:-1]]; csell = np.r_[False, c[1:] < l[:-1]]
    yr = (idx.year >= 2021); fwd = px.close.shift(-HOLD) / px.open.shift(-1) - 1
    res = {}
    for name, S in series.items():
        bb, bs = bs_triggers(S)
        res[name] = (bb, bs)
    bbs = np.zeros(len(idx), bool); bss = np.zeros(len(idx), bool)
    for Y, S in seat_full.items():
        bb, bs = bs_triggers(S); m = idx.year == Y; bbs[m] = bb[m]; bss[m] = bs[m]
    res['SEATS'] = (bbs, bss)
    rows = []
    for name, (bb, bs) in res.items():
        sig_b = irisan(cbuy, bb); sig_s = irisan(csell, bs)
        on = yr if name != 'SEATS' else (yr & np.isin(idx.year, list(seat_full)))
        rows.append({'ticker': t, 'series': name, 'rule': 'IRISAN', 'trades': trade(px, sig_b, sig_s, on),
                     'sell_fwd': list(fwd.values[sig_s & on & ~np.isnan(fwd.values)])})
        rows.append({'ticker': t, 'series': name, 'rule': 'BS alone', 'trades': trade(px, bb, sig_s, on), 'sell_fwd': []})
    rows.append({'ticker': t, 'series': '-', 'rule': 'CANDLE alone', 'trades': trade(px, cbuy, csell, yr), 'sell_fwd': []})
    every = list(fwd.values[yr & ~np.isnan(fwd.values)] - COST)
    return rows, every


if __name__ == '__main__':
    d, swd = sys.argv[1], sys.argv[2]
    cls = {r[0]: r[3] for r in json.load(open(f'{d}/broker_profile.json'))['rows']}
    allrows = []; every = {}
    for arg in sys.argv[3:]:
        name, ts = arg.split(':')
        for t in ts.split(','):
            rows, ev = run(d, swd, t, cls)
            allrows += [dict(r, set=name) for r in rows]; every.setdefault(name, []).extend(ev)
    R = pd.DataFrame(allrows)
    pd.set_option('display.width', 220)
    def summ(x):
        tr = np.concatenate([np.array(v) for v in x.trades]) if len(x) else np.array([])
        sf = np.concatenate([np.array(v) for v in x.sell_fwd]) if len(x) else np.array([])
        return pd.Series({'trades': len(tr), 'win': (tr > 0).mean() if len(tr) else np.nan, 'avg': tr.mean() if len(tr) else np.nan,
                          'median': np.median(tr) if len(tr) else np.nan, 'sell_signals': len(sf), 'fwd20_after_sell': sf.mean() if len(sf) else np.nan})
    print('=== all sets (2021-2026) ===')
    print(R.groupby(['rule', 'series']).apply(summ).round(4).to_string())
    for s, x in R.groupby('set'):
        ev = np.array(every[s])
        print(f'\n--- set {s} (every day, 20 sessions after cost: avg {ev.mean():+.4f}, win {(ev > 0).mean():.3f}) ---')
        print(x.groupby(['rule', 'series']).apply(summ)[['trades', 'win', 'avg', 'median', 'fwd20_after_sell']].round(4).to_string())
    R.to_pickle(f'{d}/../irisan_rows.pkl')
