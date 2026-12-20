"""Rp 10 million following every signal of a setup detail (the user 2026-12-19: "apabila kita punya 10 jt rupiah, fully ikut signal
(buy, TP, SL) specified, mana yang endup in profit dan hancur?", then 1A "iya", 2A "ok", "kita liat aja dulu dari 710 strategi tersebut
distribusinya seperti apa"). For each setup detail that passed step 1 of dictionary_filter.py (filter.json):
- the signals in time order; a buy at the open of the bar after the signal for 10% of the capital then (cash plus the open positions
  at their cost), rounded down to whole lots of 100 shares; at most 10 positions open; a signal arriving with 10 open, or too dear for
  one lot, is skipped and counted;
- the exit by LOCK.json version 3: the first close at or above 2R (take profit) or below the Candle 1 low (stop), no time limit, at
  that close; the 0.4% round-trip cost (label_v3.py ret3); a position is closed before a later entry when its exit bar comes first;
- the capital after every exit is the cash plus the open positions at their cost (positions are not marked to market while open, so
  the drawdown is that of the realised capital); results: the final capital, its growth a year, the deepest fall of the realised capital, the longest run of losing trades
  taken, the share of months with a realised gain, the trades taken and skipped.
  python3 -I portfolio.py DICT_DIR IND_DIR DRILL_JSON[:MODEL_JSON][,DRILL_JSON[:MODEL_JSON]...]"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
from dictionary import details_of

START_CAPITAL, SHARE, SLOTS, LOT = 10_000_000, 0.10, 10, 100


def entries(S, ind):
    """the entry key, exit key and entry price of every signal: the bar after the signal (its open) and the deciding bar
    (label_v3.py w3_bars), on the signal's own timeframe (found 2026-12-20: a daily setup was read on its 1h bars)"""
    ent_k, ext_k, ent_px = [], [], []
    cache = {}
    for tk, tf, key, bars in zip(S['_ticker'], S['_tf'], S['_key'], S['_w3_bars']):
        if (tk, tf) not in cache:
            x = pd.read_csv(f'{ind}/{tk}_{tf}.csv.gz', usecols=['key', 'open']); cache[(tk, tf)] = (x['key'].to_numpy(), x['open'].to_numpy(float))
        keys, opens = cache[(tk, tf)]; t = int(np.searchsorted(keys, key))
        assert keys[t] == key, f'{tk} {tf} {key}: the signal bar is not in the price file'
        ent_k.append(keys[t + 1]); ext_k.append(keys[t + int(bars)]); ent_px.append(opens[t + 1])
    S = S.copy(); S['_ent'], S['_ext'], S['_px'] = ent_k, ext_k, ent_px
    return S


def simulate(X):
    X = X.sort_values(['_ent', '_ticker'])
    cash, open_, curve, taken, skip_full, skip_lot, pnl_month = START_CAPITAL, [], [(X['_ent'].iloc[0], START_CAPITAL)], [], 0, 0, {}
    def close_until(t):
        nonlocal cash
        open_.sort(key=lambda p: p[0])
        while open_ and open_[0][0] < t:
            ext, cost, ret = open_.pop(0)
            gain = cost * ret; cash += cost + gain; taken.append(ret)
            curve.append((ext, cash + sum(p[1] for p in open_)))      # realised capital: cash plus the open positions at cost
            pnl_month[ext[:7]] = pnl_month.get(ext[:7], 0) + gain
    # column arrays, not itertuples (it renames the underscore columns)
    for e_, x_, px, ret in zip(X['_ent'].to_numpy(), X['_ext'].to_numpy(), X['_px'].to_numpy(float), X['_ret3'].to_numpy(float)):
        close_until(e_)
        if len(open_) >= SLOTS: skip_full += 1; continue
        equity = cash + sum(p[1] for p in open_)
        lots = int(SHARE * equity // (px * LOT))
        if lots == 0: skip_lot += 1; continue
        cost = lots * LOT * px
        if cost > cash: skip_full += 1; continue
        cash -= cost; open_.append((x_, cost, ret))
    close_until('9999')
    cap = np.array([c for _, c in curve]); peak = np.maximum.accumulate(cap); dd = ((peak - cap) / peak).max()
    streak = best = 0
    for x in taken:
        streak = streak + 1 if x < 0 else 0; best = max(best, streak)
    years = max((pd.Timestamp(curve[-1][0][:10]) - pd.Timestamp(curve[0][0][:10])).days / 365.25, 1 / 12)
    final = cash
    return {'final': round(final), 'return%': round(100 * (final / START_CAPITAL - 1), 1), 'cagr%': round(100 * ((final / START_CAPITAL) ** (1 / years) - 1), 1),
            'max_dd%': round(100 * dd, 1), 'loss_streak': best, 'months_pos%': round(100 * np.mean([v > 0 for v in pnl_month.values()]), 0) if pnl_month else None,
            'taken': len(taken), 'skip_full': skip_full, 'skip_lot': skip_lot, 'years': round(years, 2),
            'first': curve[0][0][:10], 'last': curve[-1][0][:10]}


if __name__ == '__main__':
    out, ind, specs = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
    S = pd.read_pickle(f'{out}/signals_full.pkl'); S = S[S['_ret3'].notna()].reset_index(drop=True)
    masks = {}
    for k, spec in enumerate(specs, 1):
        dj, _, mj = spec.partition(':')
        for sid, kind, desc, m in details_of(S, dj, mj or None, f'drill{k}'): masks[sid] = m
    masks['H1a'] = np.ones(len(S), bool)
    d = json.load(open(f'{out}/dictionary.json')); R = {r['id']: r for r in d['details']}
    f = json.load(open(f'{out}/filter.json'))
    S = entries(S, ind)

    def mask_of(sid):
        return masks[sid] if sid in masks else next(masks[a] for a in R[sid]['aliases'] if a in masks)

    res = []
    base = simulate(S)
    for r in f['rows']:
        sim = simulate(S[mask_of(r['id'])])
        res.append({'id': r['id'], 'family': r['family'], 'kind': r['kind'], 'desc': r['desc'], 'n': r['n'], 'win%': r['m'].get('win%'), 'payoff': r['m'].get('payoff'),
                    'exp%': r['m'].get('exp%'), 'pf': r['m'].get('pf'), 'hold': r['m'].get('hold_days'), **sim})
    json.dump({'base': base, 'rows': res, 'rule': {'start': START_CAPITAL, 'share': SHARE, 'slots': SLOTS, 'lot': LOT}}, open(f'{out}/portfolio.json', 'w'), ensure_ascii=False)
    D = pd.DataFrame(res)
    print(os.environ.get('SETUP', 'H1a'), 'itself:', base)
    print(D['final'].describe(percentiles=[.05, .1, .25, .5, .75, .9, .95]).round(0).to_string())
    print('below 10 million:', int((D['final'] < START_CAPITAL).sum()), 'of', len(D))
