"""Tests 2 and 3 of EXEC-STOCKBIT-ACTIVITY, read-only: the fetch by broker against Stockbit (the token in a file given as
STOCKBIT_TOKEN_FILE, never printed) and the stored rows (pgweb, read-only).

  python3 live_check.py verify 2026-11-09          test 2: every column of every stored row, both ways (compare_day's rule)
  python3 live_check.py new 2026-11-10 2026-12-11   test 3: dates not stored, against the 20 stored dates before them
Prints facts only (counts, keys, columns); writes nothing.
"""
from __future__ import annotations

import json
import os
import statistics
import sys
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(Path(__file__).parent), str(ROOT / 'apps/stockbit-updater'), str(ROOT / 'verification/terminal_api')]
import activity_fetch as af  # noqa: E402
import pgq  # noqa: E402
import stockbit_ihsg_daily as source  # noqa: E402

COLS = ['Date', 'Symbol', 'Broker', 'Investor Type', 'Market Board', 'Buy Value', 'Sell Value', 'Net Value',
        'Buy Lots', 'Sell Lots', 'Net Lots', 'Avg Buy', 'Avg Sell', 'buy_freq', 'sell_freq']
# the round's symbols, as BrokerImport.symbols() with M663's window
SYMBOLS_SQL = '''SELECT "Ticker" FROM public."IDX_Stock_Universe" WHERE "Ticker" ~ '^[A-Z]{4}$'
  UNION SELECT ticker FROM public."Price_Stock_Indonesia_IDX" WHERE date >= least((SELECT max("Date") FROM public."IDX_Broker_Summary"), current_date - 30) AND ticker ~ '^[A-Z]{4}$'
  UNION SELECT "Symbol" FROM public."IDX_Broker_Summary" WHERE "Date" >= (SELECT max("Date") FROM public."IDX_Broker_Summary") - 30 AND "Symbol" ~ '^[A-Z]{4}$' '''


def q(sql):
    r = pgq.q(sql)
    if 'rows' not in r:
        raise SystemExit(f'query failed: {r}')
    return r['rows']


def fetcher():
    token = Path(os.environ['STOCKBIT_TOKEN_FILE']).read_text().strip()
    f = source.StockbitFetcher(token, 60.0, 0.0, 1000)
    return lambda path: f.get_json(path)[0]


def dec(v):
    return None if v is None else Decimal(str(v))


def stored(day):
    out = {}
    cols = ','.join(f'"{c}"' for c in COLS)
    for inv in ('Domestic', 'Foreign'):
        for board in ('Regular', 'Nego', 'Tunai'):
            for r in q(f'''SELECT {cols} FROM public."IDX_Broker_Summary" WHERE "Date"='{day}' AND "Investor Type"='{inv}' AND "Market Board"='{board}' '''):
                r = list(r)
                r[0] = str(r[0])[:10]
                for i in range(5, 13):
                    r[i] = dec(r[i])
                r[13], r[14] = (None if r[13] is None else int(r[13])), (None if r[14] is None else int(r[14]))
                out[tuple(r[:5])] = tuple(r)
    return out


def verify(day):
    symbols = [r[0] for r in q(SYMBOLS_SQL)]
    a = af.ActivityDay(fetcher(), workers=2)
    day_symbols, payloads, stats = a.fetch_date(day, symbols)
    fetched = {tuple(r[:5]): tuple(r) for p in payloads for r in p['rows']}
    db = stored(day)
    missing, extra = db.keys() - fetched.keys(), fetched.keys() - db.keys()
    diff = {}
    for k in fetched.keys() & db.keys():
        cols = [COLS[i] for i in range(15) if fetched[k][i] != db[k][i]]
        if cols:
            diff[k] = cols
    def tiny(k, c):     # an average whose last digits differ (two float computations of the same quotient)
        i = COLS.index(c); x, y = fetched[k][i], db[k][i]
        return c.startswith('Avg') and x is not None and y is not None and abs(x - y) <= abs(y) * Decimal('1e-12')
    real = {k: [c for c in cs if not tiny(k, c)] for k, cs in diff.items()}
    real = {k: cs for k, cs in real.items() if cs}
    print(json.dumps({'test': 2, 'date': day, **{k: v for k, v in stats.items() if k != 'dropped_symbols'},
                      'dropped_outside_round': stats['dropped_symbols'], 'fetched_rows': len(fetched), 'stored_rows': len(db),
                      'missing_in_fetch': len(missing), 'new_in_fetch': len(extra), 'rows_with_a_different_column': len(diff),
                      'rows_differing_only_in_average_last_digits': len(diff) - len(real),
                      'rows_with_a_real_difference': len(real), 'real_difference_symbols': sorted({k[1] for k in real}),
                      'real_difference_columns': sorted({c for cs in real.values() for c in cs}),
                      'missing_examples': [list(k) for k in sorted(missing)[:3]], 'new_examples': [list(k) for k in sorted(extra)[:3]],
                      'issues': sum(len(p['issues']) for p in payloads)}, default=str))
    for k, cols in sorted(real.items())[:8]:
        print('  differs', list(k), {c: (str(fetched[k][COLS.index(c)]), str(db[k][COLS.index(c)])) for c in cols})


def mad_ok(value, history):
    med = statistics.median(history)
    mad = statistics.median([abs(h - med) for h in history])
    allowed = max(5 * mad, 0.10 * med)
    return abs(value - med) <= allowed, med, allowed


def new(days):
    symbols = [r[0] for r in q(SYMBOLS_SQL)]
    a = af.ActivityDay(fetcher(), workers=2)
    for day in days:
        hist = q(f'''SELECT "Date"::date, count(*), count(DISTINCT "Broker"), count(DISTINCT "Symbol") FILTER (WHERE "Symbol" ~ '^[A-Z]{{4}}$')
                    FROM public."IDX_Broker_Summary" WHERE "Date" < '{day}' AND "Date" >= '{day}'::date - 60
                    GROUP BY 1 ORDER BY 1 DESC LIMIT 20''')
        day_symbols, payloads, stats = a.fetch_date(day, symbols)
        rows = [r for p in payloads for r in p['rows']]
        n_rows, n_brokers = len(rows), len({r[2] for r in rows})
        n_syms = len({r[1] for r in rows if af.FOUR.match(r[1])})
        checks = {}
        for name, value, col in (('rows', n_rows, 1), ('brokers', n_brokers, 2), ('four_letter_symbols', n_syms, 3)):
            ok, med, allowed = mad_ok(value, [h[col] for h in hist])
            checks[name] = {'value': value, 'median_20': med, 'allowed_diff': round(allowed, 1), 'ok': ok}
        # buy and sell totals per symbol (every buyer has a seller on the exchange's books, per board)
        imbalance = sorted({r[1] for p in payloads for i in p['issues'] if 'imbalance' in i['issue'] for r in p['rows'][:1]})
        # each symbol's Regular buy lots x 100 against its price-table volume
        vol = {t: Decimal(str(v)) for t, v in q(f'''SELECT ticker, volume FROM public."Price_Stock_Indonesia_IDX"
               WHERE date = '{day}' AND lower(timeframe) IN ('daily','1d','d') AND volume IS NOT NULL''')}
        lots = {}
        for r in rows:
            if r[4] == 'Regular':
                lots[r[1]] = lots.get(r[1], Decimal(0)) + r[8]
        both = [s for s in lots if s in vol and vol[s] > 0]
        equal = [s for s in both if lots[s] * 100 == vol[s]]
        off = sorted(((s, str(lots[s] * 100), str(vol[s])) for s in both if lots[s] * 100 != vol[s]),
                     key=lambda x: -abs(Decimal(x[1]) - Decimal(x[2])))
        print(json.dumps({'test': 3, 'date': day, 'filters': stats['filters'], 'requests': stats['requests'],
                          'throttled': stats['throttled'], 'seconds': stats['seconds'], 'checks': checks,
                          'long_codes': stats['long_codes'], 'dropped_outside_round': stats['dropped_symbols'],
                          'symbols_with_buy_sell_imbalance': imbalance[:10], 'imbalance_count': len(imbalance),
                          'volume_check': {'symbols_compared': len(both), 'regular_lots_x100_equal_volume': len(equal),
                                           'largest_differences': off[:5]}}, default=str), flush=True)


if __name__ == '__main__':
    verify(sys.argv[2]) if sys.argv[1] == 'verify' else new(sys.argv[2:])
