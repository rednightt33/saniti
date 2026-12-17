"""EDGE algo large test, phase 1 (README.md in this folder: every definition and criterion, written before the run).

    python3 verification/edge_algo/large_test/large_test.py --fetch      # read the rows into the scratch folder (pgweb, read-only)
    python3 verification/edge_algo/large_test/large_test.py --analyse    # write results_v1.json and REPORT_v1.md here

The rows (market data) stay in DATA (the session's scratch folder, never Git); only aggregates are written here.
"""
import argparse
import json
import math
import os
import random
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'terminal_api'))
DATA = Path(os.environ.get('EDGE_LARGE_TEST_DATA', '/tmp/claude-0/s/171970430511/scratchpad/large_test'))
ALGOS = {'A3': 'gap_mark', 'A4': 'break_mark', 'A5': 'switch_mark', 'A6': 'under_mark', 'A7': 'valley_mark'}
HORIZONS = (5, 10, 20)
PRIMARY = 10
SPLIT = '2022-07-01'
NAMED = {'BBRI', 'BUMI', 'ANTM', 'ADRO', 'JECX'}   # README "Hold-out": these and the 30 largest by traded value
SHAPED = set()
PLACEBOS, BOOT, SEED, MIN_EVENTS = 200, 1000, 20261217, 20


def q(sql):
    import pgq
    r = pgq.q(sql)
    if 'error' in r:
        raise SystemExit('pgweb: ' + r['error'][:300])
    return r['rows']


def fetch():
    DATA.mkdir(parents=True, exist_ok=True)
    tickers = [r[0] for r in q('SELECT DISTINCT ticker FROM public.edge_algo_pick ORDER BY 1')]
    ihsg = q("SELECT date::text, close::float8 FROM public.\"Price_Stock_Indonesia_IDX\" WHERE ticker = 'IHSG' "
             "AND timeframe = 'Daily' AND is_final ORDER BY 1")
    json.dump(ihsg, open(DATA / 'ihsg.json', 'w'))
    rows = []
    for k in range(0, len(tickers), 30):
        names = ','.join("'%s'" % t for t in tickers[k:k + 30])
        rows += q('SELECT d.ticker, d.trade_date::text, d.ret, d.traded_value::float8, d.followers_value::float8, '
                  'd.absorbers_value::float8, d.pick_from::text, d.price_z10, d.gap_mark, d.break_mark, d.switch_mark, '
                  'd.under_mark, d.valley_mark, f.foreign_net_1d::float8 '
                  'FROM public.edge_algo_day AS d LEFT JOIN public."Feature_06_Foreign_Domestic" AS f '
                  "ON f.ticker = d.ticker AND f.trade_date = d.trade_date AND f.market_board = 'Regular' "
                  f'WHERE d.rule_version = 1 AND d.ticker IN ({names}) ORDER BY 1, 2')
        print('fetched', min(k + 30, len(tickers)), 'of', len(tickers), len(rows), flush=True)
    json.dump(rows, open(DATA / 'days.json', 'w'))


def mean(x):
    return sum(x) / len(x) if x else float('nan')


def pearson(a, b):
    n = len(a)
    if n < 10:
        return None
    ma, mb = mean(a), mean(b)
    va = sum((x - ma) ** 2 for x in a)
    vb = sum((y - mb) ** 2 for y in b)
    if va <= 0 or vb <= 0:
        return None
    return sum((x - ma) * (y - mb) for x, y in zip(a, b)) / math.sqrt(va * vb)


def analyse():
    rnd = random.Random(SEED)
    ihsg = dict(json.load(open(DATA / 'ihsg.json')))
    idates = sorted(ihsg)
    rows = json.load(open(DATA / 'days.json'))
    by = defaultdict(list)
    for r in rows:
        by[r[0]].append(r)
    value = defaultdict(float)
    for r in rows:
        if '2022-01-01' <= r[1] <= '2026-12-11' and r[3]:
            value[r[0]] += r[3]
    SHAPED.update(NAMED | set(sorted(value, key=value.get, reverse=True)[:30]))

    def market(d0, d1):
        """IHSG's return from the close of d0 to the close of d1 (the last IHSG close on or before each date)"""
        import bisect
        a = idates[bisect.bisect_right(idates, d0) - 1] if bisect.bisect_right(idates, d0) else None
        b = idates[bisect.bisect_right(idates, d1) - 1] if bisect.bisect_right(idates, d1) else None
        return None if a is None or b is None else ihsg[b] / ihsg[a] - 1

    # outcome of an entry at session i+1 held h sessions, market-adjusted
    outcomes = {}
    for t, rs in by.items():
        n = len(rs)
        for h in HORIZONS:
            for i in range(n):
                j0, j1 = i + 1, i + 1 + h
                if j1 >= n:
                    continue
                g, ok = 1.0, True
                for j in range(j0 + 1, j1 + 1):
                    if rs[j][2] is None or abs(rs[j][2]) > 0.35:   # README: the move guard of 20261216_100
                        ok = False
                        break
                    g *= 1 + rs[j][2]
                m = market(rs[j0][1], rs[j1][1]) if ok else None
                if ok and m is not None:
                    outcomes[(t, i, h)] = (g - 1 - m) * 100
    results = {'version': 1, 'shaped_stocks': sorted(SHAPED), 'algos': {}, 'lines': {}}
    for name, col in ALGOS.items():
        k = {'gap_mark': 8, 'break_mark': 9, 'switch_mark': 10, 'under_mark': 11, 'valley_mark': 12}[col]
        out = {}
        for h in HORIZONS:
            ev, ctrl, falls_of, n_ev_of = [], [], {}, {}
            for t, rs in by.items():
                last = -10 ** 9
                fall_idx = [i for i, r in enumerate(rs) if r[7] is not None and r[7] <= -1 and not r[k] and (t, i, h) in outcomes]
                falls_of[t] = fall_idx
                cnt = 0
                for i, r in enumerate(rs):
                    if r[k] and i - last >= h and (t, i, h) in outcomes:
                        ev.append((t, r[1], outcomes[(t, i, h)]))
                        last, cnt = i, cnt + 1
                n_ev_of[t] = cnt
                ctrl += [(t, rs[i][1], outcomes[(t, i, h)]) for i in fall_idx]
            hold = [e for e in ev if e[0] not in SHAPED]
            hold_c = [c for c in ctrl if c[0] not in SHAPED]
            eff = mean([e[2] for e in hold]) - mean([c[2] for c in hold_c]) if hold and hold_c else None
            # month resampling of the effect
            months = defaultdict(lambda: ([], []))
            for e in hold:
                months[e[1][:7]][0].append(e[2])
            for c in hold_c:
                months[c[1][:7]][1].append(c[2])
            keys = list(months)
            boots = []
            for _ in range(BOOT if h == PRIMARY else 200):
                pick = [months[rnd.choice(keys)] for _ in keys]
                a = [x for p in pick for x in p[0]]
                b = [x for p in pick for x in p[1]]
                if a and b:
                    boots.append(mean(a) - mean(b))
            boots.sort()
            ci = [boots[int(0.025 * len(boots))], boots[int(0.975 * len(boots)) - 1]] if len(boots) > 40 else None
            # date placebo: per stock, as many fall sessions as it has events
            obs = mean([e[2] for e in hold])
            ge, draws = 0, 0
            if hold:
                for _ in range(PLACEBOS):
                    s = []
                    for t, cnt in n_ev_of.items():
                        if t in SHAPED or not cnt or not falls_of[t]:
                            continue
                        s += [outcomes[(t, i, h)] for i in rnd.sample(falls_of[t], min(cnt, len(falls_of[t])))]
                    if s:
                        draws += 1
                        ge += mean(s) >= obs
            p = (ge + 1) / (draws + 1) if draws else None
            halves = {}
            for nm, f in (('first', lambda d: d < SPLIT), ('second', lambda d: d >= SPLIT)):
                a = [e[2] for e in hold if f(e[1])]
                b = [c[2] for c in hold_c if f(c[1])]
                halves[nm] = {'effect': mean(a) - mean(b) if a and b else None, 'events': len(a)}
            per = defaultdict(lambda: ([], []))
            for e in hold:
                per[e[0]][0].append(e[2])
            for c in hold_c:
                per[c[0]][1].append(c[2])
            stocks = [mean(a) > mean(b) for a, b in per.values() if len(a) >= 3 and b]
            shaped = [e[2] for e in ev if e[0] in SHAPED]
            out[str(h)] = {'events': len(hold), 'control': len(hold_c), 'event_mean': obs if hold else None,
                           'control_mean': mean([c[2] for c in hold_c]) if hold_c else None, 'effect': eff,
                           'ci95_month': ci, 'placebo_p': p, 'halves': halves,
                           'stocks_above_control': [sum(stocks), len(stocks)],
                           'shaped_stocks': {'events': len(shaped), 'mean': mean(shaped) if shaped else None}}
        results['algos'][name] = out
    # Holm over the five at the primary horizon
    ps = sorted((v[str(PRIMARY)]['placebo_p'] or 1.0, a) for a, v in results['algos'].items())
    m, run = len(ps), 0.0
    for r, (p, a) in enumerate(ps):
        run = max(run, min(1.0, (m - r) * p))
        v = results['algos'][a][str(PRIMARY)]
        v['placebo_p_holm'] = run
        v['pass'] = bool(run < 0.05 and v['ci95_month'] and v['ci95_month'][0] > 0 and v['events'] >= MIN_EVENTS
                         and all((x['effect'] or 0) > 0 for x in v['halves'].values()))
    # A1/A2: out-of-sample likeness per pick
    for nm, col in (('A1', 4), ('A2', 5)):
        diffs, more = [], 0
        for t, rs in by.items():
            if t in SHAPED:
                continue
            groups = defaultdict(list)
            for r in rs:
                if r[6] and r[2] is not None and r[3] and r[col] is not None and r[13] is not None:
                    groups[r[6]].append((r[col] / r[3], r[13] / r[3], r[2]))
            for g in groups.values():
                a = pearson([x[0] for x in g], [x[2] for x in g])
                b = pearson([x[1] for x in g], [x[2] for x in g])
                if a is not None and b is not None:
                    d = a - b if nm == 'A1' else -a - (-b)
                    diffs.append(d)
                    more += d > 0
        diffs.sort()
        results['lines'][nm] = {'picks': len(diffs), 'median_diff_vs_foreign': diffs[len(diffs) // 2] if diffs else None,
                                'share_more_than_foreign': more / len(diffs) if diffs else None}
    json.dump(results, open(HERE / 'results_v1.json', 'w'), indent=1)
    print(json.dumps({a: v[str(PRIMARY)] for a, v in results['algos'].items()}, indent=1)[:4000])
    print(json.dumps(results['lines'], indent=1))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--fetch', action='store_true')
    ap.add_argument('--analyse', action='store_true')
    a = ap.parse_args()
    if a.fetch:
        fetch()
    if a.analyse:
        analyse()
