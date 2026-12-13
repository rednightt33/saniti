"""Market maker vocabulary over many stocks, and a first point-in-time look at what a group's phase is worth
(the user 2026-12-13: "Lengkapi model dulu. Coba pick saham2 lain agar kita punya vocab luas").

For each ticker:
  1. the groups of seats (broker x investor type) of 2021-2026 (mm_detect.svn), their measures, a role label and the
     overlap with the insider brokers of idx_event_annotation (reference only, with a hypergeometric chance p);
  2. point in time: the groups found in year Y-1 label the phases (mm_detect.phases, data up to each day) of year Y,
     Y = 2022..2026; each phase day's forward return (t+1 open to t+20 close) minus the mean of every day of the same
     ticker-year.
  python mm_vocab.py DATA_DIR OUT_DIR TICKER...
"""
import json, sys, warnings
import numpy as np, pandas as pd
from scipy.stats import hypergeom
import mm_detect as M
warnings.filterwarnings('ignore')
H = 20


def fwd(px, idx):
    o, c = px.open, px.close
    f = c.shift(-H) / o.shift(-1) - 1
    return f.reindex(idx)


def one(d, out, t):
    br, px = M.load(d, t); P0 = M.panels(br); ins = M.insider_brokers(d, t)
    m = P0['V'].index >= '2021-01-01'; P = {k: v.loc[m] for k, v in P0.items()}
    comms, G, anti, ntest = M.svn(P['net'], P['V'])
    tested = list(G.nodes); K = sum(s.split('-')[0] in ins for s in tested)
    vocab = []
    for c in comms:
        b = M.behaviour(P, px, c); k = sum(s.split('-')[0] in ins for s in c)
        vocab.append({'ticker': t, 'group': ' '.join(c), 'role': M.role(b), **b,
                      'insider_seats': k, 'insider_p': hypergeom.sf(k - 1, len(tested), K, len(c)) if ins and k else np.nan,
                      'insider_base': K / len(tested) if tested else np.nan})
    # point in time phases
    rows = []
    for Y in range(2022, 2027):
        fit = (P0['V'].index >= f'{Y - 1}-01-01') & (P0['V'].index <= f'{Y - 1}-12-31')
        Pf = {k: v.loc[fit] for k, v in P0.items()}
        cs, *_ = M.svn(Pf['net'], Pf['V'])
        use = (P0['V'].index >= f'{Y - 1}-01-01') & (P0['V'].index <= f'{Y}-12-31')
        Pu = {k: v.loc[use] for k, v in P0.items()}
        days = Pu['V'].index[Pu['V'].index.year == Y]
        fr = fwd(px, days); base = fr.mean()
        for c in cs:
            b = M.behaviour(Pf, px, c)
            if not b or b['share'] < 0.03: continue
            ph = M.phases(Pu, px, c).reindex(days)
            for name in ('ACC', 'MARKUP', 'DIST'):
                sel = (ph == name) & fr.notna()
                if sel.sum(): rows.append({'ticker': t, 'year': Y, 'role': M.role(b), 'phase': name, 'days': int(sel.sum()),
                                           'fwd': fr[sel].mean(), 'excess': fr[sel].mean() - base, 'win': (fr[sel] > 0).mean()})
    return vocab, rows, px, P, comms


if __name__ == '__main__':
    d, out = sys.argv[1], sys.argv[2]; tickers = sys.argv[3:]
    pd.set_option('display.width', 250); pd.set_option('display.max_colwidth', 48)
    V, R = [], []
    for t in tickers:
        v, r, *_ = one(d, out, t); V += v; R += r; print('done', t, len(v), 'groups', flush=True)
    V = pd.DataFrame(V); R = pd.DataFrame(R)
    V.to_csv(f'{out}/vocab.csv', index=False); R.to_csv(f'{out}/phase_rows.csv', index=False)
    print(f'\n=== THETA {M.THETA}; groups of 2021-2026 with share >= 5% ===')
    show = ['ticker', 'role', 'group', 'seats', 'share', 'net_share', 'spread', 'pull', 'lot_per_trade', 'two_sided', 'foreign_share',
            'pull_rp_per_1pct_bn', 'pull_lots_per_1pct', 'insider_seats', 'insider_p']
    print(V[V.share >= 0.05].sort_values(['ticker', 'share'], ascending=[True, False])[show].round(3).to_string(index=False))
    print('\n=== roles: count and median measures (share >= 5%) ===')
    print(V[V.share >= 0.05].groupby('role')[['share', 'spread', 'pull', 'lot_per_trade', 'two_sided', 'pull_rp_per_1pct_bn']].median().round(3)
          .join(V[V.share >= 0.05].groupby('role').size().rename('groups')).to_string())
    print('\n=== insider overlap: groups whose insider-seat count is above chance (p < 0.05) ===')
    print(V[V.insider_p < 0.05][['ticker', 'role', 'group', 'seats', 'insider_seats', 'insider_base', 'insider_p']].round(4).to_string(index=False))
    if len(R):
        print('\n=== point in time: forward 20-session return after phase days, minus the same ticker-year mean ===')
        def agg(x):
            w = x.days
            return pd.Series({'ticker_years': len(x), 'days': w.sum(), 'excess_wavg': np.average(x.excess, weights=w),
                              'excess_median': x.excess.median(), 'share_positive': (x.excess > 0).mean(), 'win_wavg': np.average(x.win, weights=w)})
        print(R.groupby(['role', 'phase']).apply(agg).round(3).to_string())
        print('\nall roles:'); print(R.groupby('phase').apply(agg).round(3).to_string())
