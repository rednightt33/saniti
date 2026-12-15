"""EXEC-MCAP check round B (read-only): independent recomputation of stock_market_cap, overview_stock_size,
feature_08_weight, stock_traded_value_20d on random dates; Feature_08_Group_Daily structural checks; validator on
other dates; MARKET breadth vs the Overview's BREADTH_SQL; old-vs-new liquidity gate sets."""
import datetime as dt
import json
import math
import os
import random
import sys

import psycopg

import validate_feature_08

P = json.load(open('params.json'))
PRICE = 'public."Price_Stock_Indonesia_IDX"'
F08 = 'public."Feature_08_Group_Daily"'
BACKFILL_CHECK = {'2021-01-25', '2021-01-26', '2022-03-15', '2023-06-27', '2023-12-18', '2024-09-30', '2025-06-30',
                  '2026-10-01', '2026-12-11', '2026-12-14'}


def out(q, **kw):
    print('OUT ' + json.dumps({'q': q, **kw}, default=str), flush=True)


def close(a, b, rel=1e-9):
    if a is None or b is None:
        return a is b
    return math.isclose(float(a), float(b), rel_tol=rel, abs_tol=1e-6)


def cmp_maps(got, want):
    """(missing_in_got, extra_in_got, value_diffs)"""
    miss = sorted(set(want) - set(got))
    extra = sorted(set(got) - set(want))
    diffs = [(t, got[t], want[t]) for t in sorted(set(got) & set(want)) if not close(got[t], want[t])]
    return miss, extra, diffs


with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True, application_name='mcap-check-B') as conn:
    conn.execute('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY')
    conn.execute("SET work_mem = '64MB'")
    q = lambda sql, p=(): conn.execute(sql, p).fetchall()
    market = q("SELECT ticker FROM public.\"Feature_Index_Entity\" WHERE entity_kind = 'MARKET'")
    out('market_entity', rows=market)
    market = market[0][0]
    mdates = [r[0] for r in q(f"SELECT date FROM {PRICE} WHERE ticker = %s AND timeframe = 'Daily' AND is_final "
                              "AND date >= DATE '2021-01-25' ORDER BY date", (market,))]
    out('market_dates', n=len(mdates), first=mdates[0], last=mdates[-1])
    # holidays: the first date after a gap of >= 4 calendar days that is not a normal weekend (>= 5 calendar days) or any 4-day gap
    after_hol = [mdates[i] for i in range(1, len(mdates)) if (mdates[i] - mdates[i - 1]).days >= 4 and mdates[i].year >= 2021]
    out('after_holiday_dates', n=len(after_hol), sample=after_hol[:60])
    rng = random.Random(P['seed'])
    pool = [d for d in mdates if d >= dt.date(2021, 3, 1) and d.isoformat() not in BACKFILL_CHECK]
    ah_pool = [d for d in after_hol if d >= dt.date(2021, 3, 1) and d.isoformat() not in BACKFILL_CHECK]
    # check 1: 9 random + 1 right after a holiday (Lebaran-size gap preferred)
    big = [d for d in ah_pool if (d - mdates[mdates.index(d) - 1]).days >= 6]
    d_hol1 = rng.choice(big or ah_pool)
    c1 = sorted(set(rng.sample(pool, 9) + [d_hol1]))
    # also the earliest dates the history allows, as an edge (not counted in the 10)
    edge = [mdates[19], mdates[20]]
    out('check1_dates', dates=c1, holiday=d_hol1, edge=edge)

    uni = {r[0] for r in q('SELECT "Ticker" FROM public."IDX_Stock_Universe" WHERE "Security Type" = \'stock\'')}
    out('universe', n=len(uni))

    for d in c1 + edge:
        days = [r[0] for r in q(f"SELECT date FROM {PRICE} WHERE ticker = %s AND timeframe = 'Daily' AND is_final AND date <= %s "
                                'ORDER BY date DESC LIMIT 20', (market, d))]
        rows = q(f"SELECT ticker, date, close::float8, volume::float8, market_cap::float8 FROM {PRICE} WHERE timeframe = 'Daily' "
                 'AND is_final AND date = ANY(%s)', (days,))
        seen = {}
        dup = 0
        for t, day, c, v, cap in rows:
            if (t, day) in seen:
                dup += 1
            seen[(t, day)] = (c, v, cap)
        # mine: market cap = value of the latest day in the window holding one
        mc, tv = {}, {}
        newest = {}
        sums = {}
        for (t, day), (c, v, cap) in seen.items():
            if cap is not None and (t not in newest or day > newest[t]):
                newest[t] = day
                mc[t] = cap
            if v is not None and c is not None:
                sums[t] = sums.get(t, 0.0) + c * v
        tv = {t: s / 20 for t, s in sums.items() if s > 0} if len(days) == 20 else {}
        f_mc = {r[0]: r[1] for r in q('SELECT ticker, market_cap FROM public.stock_market_cap(%s)', (d,))}
        f_os = q('SELECT ticker, size_value, size_basis FROM public.overview_stock_size(%s)', (d,))
        f_w = q('SELECT ticker, weight, weight_basis FROM public.feature_08_weight(%s)', (d,))
        f_tv = {r[0]: r[1] for r in q('SELECT ticker, value_20d FROM public.stock_traded_value_20d(%s)', (d,))}
        res = {
            'date': d, 'window': [days[-1], days[0]], 'n_days': len(days), 'dup_rows': dup, 'n_raw': len(rows),
            'mine_mc_n': len(mc), 'mine_tv_n': len(tv),
            'stock_market_cap': {'n': len(f_mc), 'miss_extra_diff': [len(x) for x in cmp_maps(f_mc, mc)],
                                 'first': [list(map(str, x)) for x in cmp_maps(f_mc, mc)[2][:3]] + cmp_maps(f_mc, mc)[0][:3] + cmp_maps(f_mc, mc)[1][:3]},
            'overview_stock_size': {'n': len(f_os), 'bases': sorted({r[2] for r in f_os}),
                                    'vs_mine': [len(x) for x in cmp_maps({r[0]: r[1] for r in f_os}, mc)]},
            'feature_08_weight': {'n': len(f_w), 'bases': sorted({r[2] for r in f_w}),
                                  'vs_mine': [len(x) for x in cmp_maps({r[0]: r[1] for r in f_w}, mc)]},
            'stock_traded_value_20d': {'n': len(f_tv), 'vs_mine': [len(x) for x in cmp_maps(f_tv, tv)],
                                       'first': [list(map(str, x)) for x in cmp_maps(f_tv, tv)[2][:3]]},
            'mc_in_universe': len([t for t in f_mc if t in uni]),
            'bbca_mc': f_mc.get('BBCA'), 'bbca_tv': f_tv.get('BBCA'),
            'mc_nonpositive': len([t for t, v in f_mc.items() if not v > 0]),
        }
        out('check1', **res)

    # ---- check 4: old formula (20261115_020 body, reproduced here as SQL) vs the Leaderboard function, two dates
    for d in (mdates[-1], rng.choice(pool)):
        old = {r[0]: r[1] for r in q(f"""
            WITH days AS (SELECT p.date FROM {PRICE} p WHERE p.ticker = %s AND p.timeframe = 'Daily' AND p.is_final AND p.date <= %s
                          ORDER BY p.date DESC LIMIT 20)
            SELECT p.ticker, (sum(p.close * p.volume) / 20)::float8 FROM {PRICE} p
            WHERE p.date IN (SELECT date FROM days) AND p.timeframe = 'Daily' AND p.is_final AND p.volume IS NOT NULL
            GROUP BY p.ticker HAVING (SELECT count(*) FROM days) = 20 AND sum(p.close * p.volume) > 0""", (market, d))}
        new = {r[0]: r[1] for r in q('SELECT ticker, value_20d FROM public.stock_traded_value_20d(%s)', (d,))}
        res = {'date': d, 'n_old': len(old), 'n_new': len(new), 'value_diffs': [len(x) for x in cmp_maps(new, old)]}
        for gate in (5e8, 5e9):
            # the page: Math.round-like num(size, 0) then size > gate; run on the stock universe as the publisher does
            po = {t for t, v in old.items() if round(v) > gate}
            pn = {t for t, v in new.items() if round(v) > gate}
            res[f'gate_{int(gate)}'] = {'old': len(po), 'new': len(pn), 'only_old': sorted(po - pn)[:5], 'only_new': sorted(pn - po)[:5]}
        mcs = {r[0]: r[1] for r in q('SELECT ticker, size_value FROM public.overview_stock_size(%s)', (d,))}
        # what the gate WOULD pass if it still read the market-cap size (the defect M5-1 prevents)
        res['gate_5e8_if_market_cap'] = len({t for t, v in mcs.items() if round(v) > 5e8})
        out('check4', **res)

    # ---- check 2: Feature_08_Group_Daily
    out('f08_basis', rows=q(f'SELECT weight_basis, count(*), min(date), max(date), count(*) FILTER (WHERE weight_sum IS NOT NULL) FROM {F08} GROUP BY 1 ORDER BY 1'))
    out('f08_basis_vs_weight', rows=q(f"SELECT count(*) FILTER (WHERE weight_sum IS NOT NULL AND weight_basis IS DISTINCT FROM 'market_cap'), "
                                      f"count(*) FILTER (WHERE weight_sum IS NULL AND weight_basis IS NOT NULL), "
                                      f"count(*) FILTER (WHERE weight_sum IS NOT NULL AND NOT weight_sum > 0) FROM {F08}"))
    out('f08_rows_per_date', rows=q(f'SELECT n, count(*), min(date), max(date) FROM (SELECT date, count(*) n FROM {F08} GROUP BY date) s GROUP BY n ORDER BY n'))
    out('f08_dupes', rows=q(f'SELECT count(*) FROM (SELECT date, group_kind, group_name FROM {F08} GROUP BY 1, 2, 3 HAVING count(*) > 1) s'))
    out('f08_groups', rows=q(f'SELECT group_kind, count(DISTINCT group_name), count(*) FROM {F08} GROUP BY 1 ORDER BY 1'))
    out('f08_dates_vs_market', rows=q(f"SELECT (SELECT count(DISTINCT date) FROM {F08}), (SELECT min(date) FROM {F08}), (SELECT max(date) FROM {F08}), "
                                      f"(SELECT count(*) FROM {PRICE} WHERE ticker = %s AND timeframe = 'Daily' AND is_final AND date >= (SELECT min(date) FROM {F08}))", (market,)))
    # chain link over every group/date
    prev_level = {}
    bad_chain, neg, first_bad, total, nulls_with_ret, n_first = [], 0, 0, 0, 0, 0
    last_date = {}
    for kind, name, d, ret, level, members in q(f'SELECT group_kind, group_name, date, ret_1d_w, index_level, members FROM {F08} ORDER BY group_kind, group_name, date'):
        total += 1
        k = (kind, name)
        if level is not None and level <= 0:
            neg += 1
        if k not in prev_level and k not in last_date:
            last_date[k] = d
            n_first += 1
            if level is not None and not math.isclose(level, 100.0, rel_tol=1e-9):
                first_bad += 1
                if len(bad_chain) < 5:
                    bad_chain.append((kind, name, str(d), 'first', ret, level))
            if level is not None:
                prev_level[k] = level
            continue
        last_date[k] = d
        base = prev_level.get(k, 100.0)
        want = None if ret is None else base * (1 + ret / 100)
        if (level is None) != (want is None) or (level is not None and not math.isclose(level, want, rel_tol=1e-9, abs_tol=1e-9)):
            if len(bad_chain) < 10:
                bad_chain.append((kind, name, str(d), ret, level, want))
            else:
                bad_chain.append(None)
        if level is not None:
            prev_level[k] = level
    out('f08_chain', total=total, groups_first=n_first, negative_levels=neg, first_level_not_100=first_bad,
        chain_mismatches=len(bad_chain), sample=[b for b in bad_chain if b][:10])
    out('f08_null_levels', rows=q(f"SELECT group_kind, group_name, count(*) FILTER (WHERE index_level IS NULL), count(*), min(date) FILTER (WHERE index_level IS NOT NULL), max(date) FILTER (WHERE index_level IS NOT NULL) FROM {F08} GROUP BY 1, 2 HAVING count(*) FILTER (WHERE index_level IS NULL) > 0 ORDER BY 3 DESC LIMIT 12"))
    out('f08_null_by_year', rows=q(f"SELECT extract(year FROM date)::int, group_kind, count(*) FILTER (WHERE weight_sum IS NULL), count(*) FILTER (WHERE members = 0), count(*) FROM {F08} GROUP BY 1, 2 ORDER BY 1, 2"))
    # validator on 10 other dates (one right after a holiday)
    rng2 = random.Random(P['seed'] + 1)
    vpool = [d for d in pool if d not in c1]
    vhol = rng2.choice([d for d in ah_pool if d not in c1 and d != d_hol1] or ah_pool)
    vd = sorted(set(rng2.sample(vpool, 9) + [vhol]))
    out('validate_dates', dates=vd, holiday=vhol)
    for d in vd:
        diffs = validate_feature_08.validate(conn, d)
        out('validate', date=d, differences=len(diffs), first=diffs[:3])
    # market-row breadth vs the Overview's BREADTH_SQL on 5 dates
    bd = sorted(rng2.sample([d for d in pool if d not in vd], 4) + [mdates[-1]])
    for d in bd:
        b = q('SELECT count(t.ema_50), count(*) FILTER (WHERE t.close > t.ema_50), count(t.ema_200), count(*) FILTER (WHERE t.close > t.ema_200) '
              'FROM public."Feature_04_Technical_Indicator" AS t WHERE t.trade_date = %s AND t.timeframe = \'Daily\' AND t.asset_type = \'equity\' '
              'AND t.ticker IN (SELECT "Ticker" FROM public."IDX_Stock_Universe" WHERE "Security Type" = \'stock\')', (d,))[0]
        m = q(f"SELECT n_ema50, above_ema50, n_ema200, above_ema200 FROM {F08} WHERE date = %s AND group_kind = 'MARKET'", (d,))
        out('breadth', date=d, overview=list(b), market_row=list(m[0]) if m else None, equal=bool(m) and tuple(b) == tuple(m[0]))
print('JOB_DONE B', flush=True)
