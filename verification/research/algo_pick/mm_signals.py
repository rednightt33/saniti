"""Layer 4: are the market maker phases worth a signal? (the user 2026-12-13: "3" = both, the distribution warning first,
then the buy signal). Rules fixed before the run; everything point in time: the groups of year Y-1 (mm_detect.svn) label
year Y's phases (mm_detect.phases, data up to each day), Y = 2022..2026.

A. Distribution warning. Event = the first day of a DIST episode of a large group (lot per trade >= 0.9x the stock's or
   foreign share >= 60%; share >= 3%). Outcome: t+1 open to t+20 close, and the worst low of those 20 sessions.
   Matched control: the other days of the same ticker-year with the price in the top 40% of its 120-session range (DIST
   needs that, so the control removes "near a high" as the explanation). Chance test: the events of each ticker-year
   shifted round that year's matched days, 2,000 times.
B. Buy signal. Trigger (fixed in advance) on day t, entry t+1 open, triple barrier +-1 sigma x sqrt(20), 20 sessions,
   0.4% round-trip cost, one trade at a time per ticker:
     T1 quiet + market up: ADX < 20, close within 5% of EMA50, IHSG above its EMA50 (the INDY finding: INDY left out)
     T2 breakout: close above the prior 20-session high with volume >= 1.5x its 20-session average
     T3 cost cross: close crosses above a large group's average buy price of the last 60 sessions
   each with and without "a large group was in ACC within the last 20 sessions". Chance test for ACC: the ACC flags
   shifted round each ticker-year, 2,000 times, the trigger days kept.
  python mm_signals.py DATA_DIR OUT_DIR TICKER...
"""
import json, sys, warnings
import numpy as np, pandas as pd
import mm_detect as M
import research as R
warnings.filterwarnings('ignore')
H, COST = 20, 0.004
rng0 = np.random.default_rng(0)


def large(b): return b and b['share'] >= 0.03 and (b['lot_per_trade'] >= 0.9 or b['foreign_share'] >= 0.6)


def ticker_frame(d, t, ihsg):
    br, px = M.load(d, t); P0 = M.panels(br)
    px = px[px.index <= P0['V'].index.max()]
    idx = px.index
    f = pd.DataFrame(index=idx)
    c = px.close; f['c'] = c
    a, pdi, mdi, atr = R.adx(px); f['adx'] = a
    f['c_ema50'] = c / R.ema(c, 50) - 1
    ih = ihsg.close.reindex(idx).ffill(); f['ihsg_up'] = ih > R.ema(ih, 50)
    f['brk'] = (c > px.high.rolling(20).max().shift(1)) & (px.volume >= 1.5 * px.volume.rolling(20).mean().shift(1))
    lo, hi = c.rolling(120, min_periods=40).min(), c.rolling(120, min_periods=40).max(); f['rng'] = (c - lo) / (hi - lo)
    f['fwd'] = c.shift(-H) / px.open.shift(-1) - 1
    f['low20'] = px.low[::-1].rolling(H).min()[::-1].shift(-1) / px.open.shift(-1) - 1
    lab = R.labels(px); f['tb_ret'] = lab.ret; f['tb_exit'] = lab.exit
    f['dist_start'] = False; f['dist_any'] = False; f['acc_recent'] = False; f['dist_retail'] = False; f['cost_cross'] = False; f['year'] = idx.year
    for Y in range(2022, 2027):
        fit = (P0['V'].index >= f'{Y - 1}-01-01') & (P0['V'].index <= f'{Y - 1}-12-31')
        Pf = {k: v.loc[fit] for k, v in P0.items()}
        if len(Pf['V']) < 120: continue
        cs, *_ = M.svn(Pf['net'], Pf['V'])
        use = (P0['V'].index >= f'{Y - 1}-01-01') & (P0['V'].index <= f'{Y}-12-31')
        Pu = {k: v.loc[use] for k, v in P0.items()}
        days = idx[idx.year == Y]
        for g in cs:
            b = M.behaviour(Pf, px, g)
            if not b or b['share'] < 0.03: continue
            ph = M.phases(Pu, px, g).reindex(idx).fillna('')
            start = (ph == 'DIST') & (ph.shift(1) != 'DIST')
            acc20 = (ph == 'ACC').astype(int).rolling(H, min_periods=1).max().astype(bool)
            if large(b):
                f.loc[days, 'dist_start'] |= start[days]; f.loc[days, 'dist_any'] |= (ph == 'DIST')[days]; f.loc[days, 'acc_recent'] |= acc20[days]
                gs = [s for s in g if s in Pu['buy_value'].columns]
                bv = Pu['buy_value'][gs].sum(axis=1).rolling(60, min_periods=20).sum()
                bl = Pu['buy_lots'][gs].sum(axis=1).rolling(60, min_periods=20).sum()
                cost = (bv / (bl * 100)).reindex(idx)
                cross = (c > cost) & (c.shift(1) <= cost.shift(1))
                f.loc[days, 'cost_cross'] |= cross[days].fillna(False)
            else:
                f.loc[days, 'dist_retail'] |= start[days]
    f['t1'] = (f.adx < 20) & (f.c_ema50.abs() <= 0.05) & f.ihsg_up
    f['t2'] = f.brk; f['t3'] = f.cost_cross
    f = f[f.year >= 2022]; f['ticker'] = t
    return f


def dist_test(F, col):
    """events vs matched control (same ticker-year, price in the top 40% of its range)"""
    rows = []; ev_all = []
    for (t, y), g in F.groupby(['ticker', 'year']):
        m = g[(g.rng >= 0.6) & g.fwd.notna()]
        e = m[m[col]]
        if len(e) == 0 or len(m) < 30: continue
        ctrl = m[~m[col]]
        rows.append({'ticker': t, 'year': y, 'events': len(e), 'ev_fwd': e.fwd.mean(), 'ctrl_fwd': ctrl.fwd.mean(),
                     'ev_low': e.low20.mean(), 'ctrl_low': ctrl.low20.mean()})
        ev_all.append((m.fwd.values, m[col].values))
    T = pd.DataFrame(rows)
    if T.empty: return T, np.nan, np.nan
    real = np.average(T.ev_fwd - T.ctrl_fwd, weights=T.events)
    sims = []
    for _ in range(2000):
        num = den = 0.0
        for fw, ev in ev_all:
            s = np.roll(ev, rng0.integers(1, len(ev))); k = s.sum()
            if k: num += (fw[s].mean() - fw[~s].mean()) * k; den += k
        sims.append(num / den)
    p = float(np.mean([x <= real for x in sims]))       # one-sided: the events are worse than chance
    return T, real, p


def trades(g, sig):
    """one trade at a time: entry t+1 open, exit at the barrier or the 20th close, minus the cost"""
    out = []; nxt = pd.Timestamp.min
    for t in g.index[sig.values]:
        if t <= nxt or np.isnan(g.tb_ret.get(t, np.nan)): continue
        out.append(g.tb_ret[t] - COST); nxt = g.tb_exit[t]
    return out


def buy_test(F, trig, exclude=()):
    res = {}
    for name, use_acc in ((f'{trig} alone', False), (f'{trig} + ACC', True)):
        allr = []
        for t, g in F.groupby('ticker'):
            if t in exclude: continue
            s = g[trig] & (g.acc_recent if use_acc else True)
            allr += trades(g, s)
        a = np.array(allr)
        res[name] = {'trades': len(a), 'win': (a > 0).mean() if len(a) else np.nan, 'avg': a.mean() if len(a) else np.nan,
                     'sum': a.sum() if len(a) else 0.0}
    # chance test: does ACC add anything on top of the trigger? ACC shifted round each ticker-year
    real = res[f'{trig} + ACC']['avg']; sims = []
    for _ in range(500):
        allr = []
        for (t, y), g in F.groupby(['ticker', 'year']):
            if t in exclude: continue
            acc = np.roll(g.acc_recent.values, rng0.integers(1, len(g)))
            allr += trades(g, g[trig] & acc)
        sims.append(np.mean(allr) if allr else np.nan)
    sims = np.array([x for x in sims if not np.isnan(x)])
    res[f'{trig} + ACC']['p_acc_adds'] = float(np.mean(sims >= real)) if len(sims) and not np.isnan(real) else np.nan
    return res


if __name__ == '__main__':
    d, out = sys.argv[1], sys.argv[2]; tickers = sys.argv[3:]
    ih = json.load(open(f'{d}/ihsg.json')); ihsg = pd.DataFrame(ih['rows'], columns=ih['columns'])
    ihsg['date'] = pd.to_datetime(ihsg.date); ihsg = ihsg.set_index('date').astype(float)
    F = pd.concat([ticker_frame(d, t, ihsg) for t in tickers]); F.to_pickle(f'{out}/signals_frame.pkl')
    pd.set_option('display.width', 220)
    base = F[F.fwd.notna()]
    print(f'{len(tickers)} tickers, {len(base)} days 2022-2026; all-day forward 20-session return {base.fwd.mean():+.4f}; '
          f'days near a high (top 40% of range) {base[base.rng >= 0.6].fwd.mean():+.4f}')
    print('\n=== A. Distribution warning (event = first day of a DIST episode) ===')
    for col, label in (('dist_start', 'large groups'), ('dist_retail', 'retail-like groups (comparison)')):
        T, real, p = dist_test(F, col)
        if T.empty: print(label, 'no events'); continue
        print(f'\n{label}: {int(T.events.sum())} events in {len(T)} ticker-years; forward 20 sessions: events {np.average(T.ev_fwd, weights=T.events):+.4f} '
              f'vs matched control {np.average(T.ctrl_fwd, weights=T.events):+.4f} -> difference {real:+.4f}, chance p = {p:.4f}; '
              f'worst low in 20 sessions: events {np.average(T.ev_low, weights=T.events):+.4f} vs control {np.average(T.ctrl_low, weights=T.events):+.4f}; '
              f'ticker-years worse than control {(T.ev_fwd < T.ctrl_fwd).mean():.0%}')
        by = T.assign(diff=T.ev_fwd - T.ctrl_fwd).groupby('ticker').apply(lambda x: pd.Series({'events': x.events.sum(), 'diff': np.average(x['diff'], weights=x.events)}))
        print('per ticker (difference vs control):', ', '.join(f'{k} {v["diff"]:+.3f} ({int(v.events)})' for k, v in by.iterrows()))
    print('\n=== B. Buy signal: trades (entry t+1 open, +-1 sigma x sqrt(20) barriers, 20 sessions, 0.4% cost) ===')
    allr = []
    for t, g in F.groupby('ticker'): allr += trades(g, pd.Series(True, index=g.index))
    a = np.array(allr); print(f'every day (baseline): {len(a)} trades, win {(a > 0).mean():.3f}, avg {a.mean():+.4f}')
    rows = []
    for trig, ex in (('t1', ('INDY',)), ('t2', ()), ('t3', ())):
        for k, v in buy_test(F, trig, ex).items(): rows.append({'signal': k, **v})
    print(pd.DataFrame(rows).round(4).to_string(index=False))
    print('\nT1 = ADX < 20, close within 5% of EMA50, IHSG above EMA50 (INDY excluded: it is where T1 came from); '
          'T2 = 20-session breakout on 1.5x volume; T3 = close crosses above a large group\'s 60-session average buy price.')
