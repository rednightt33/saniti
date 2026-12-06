"""EXEC-BROKER-PNL P1: local rehearsal of migration 20261206_001 (verification/broker_pnl/db/REHEARSAL.md).

python verification/broker_pnl/db/rehearsal/rehearse.py "postgresql://postgres@127.0.0.1:<port>/postgres" [--no-oracle]

Builds a disposable database `bp_rehearsal` on that server (dropped and created; the cluster role broker_pnl_refresher is
dropped and created by the migration), with the table definitions read from dev (the Sector rehearsal's dev_ddl.sql and
f05_ddl.sql here) and synthetic data (seeded, no market data):
  * 262 weekday sessions ending Mon 2026-11-09 (the as-of date), one weekday without any broker or price row (a holiday);
  * 10 common stocks, among them RGHT (a rights issue `terms` factor 1.25 inside the 3M window), SPLT (a split decided
    `same`, factor 1), NEWL (listed inside the 3M window: no close before the period), SUSP (a suspension: no close and
    no trade on 6 sessions), HAND and HNDB (the hand-computed cases below); a warrant WARX-W with broker rows (not a
    common stock);
  * 12 brokers x Domestic/Foreign, Regular rows with net buys, net sells and n = 0 rows, Nego rows (left out), a side
    with only n = 0 rows in the 20D window (no row), a side trading only before the 20D window (no row).
Then: the migration (sha256 printed), a second application refused, refresh_feature_09 with a basis list (a duplicate
action keeps its worst status), the hand-computed broker-sides of HAND (two buys at two prices, a sell beyond the lots
held, a full sell-out; HNDB: a basis factor 2 on the lots before an ex date), and, unless --no-oracle, the prototype's own
compute() (oracle.js in Chromium) on the same data for every preset and filter: every broker-side of Position and every
per-stock figure of Stock and feature_09_aggregate (broker picks, behaviours) against it, and one Custom range against
feature_09_positions. Grants: the reader reads and aggregates but cannot refresh; terminal_publisher_login refreshes in a
READ WRITE transaction despite default_transaction_read_only. Prints CHECK lines and VERDICT PASS or FAIL.
"""
import datetime as dt
import hashlib
import json
import math
import random
import subprocess
import sys
import time
from pathlib import Path

import psycopg
from psycopg.conninfo import conninfo_to_dict, make_conninfo

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
MIGRATION = ROOT / 'database/migrations/20261206_001_feature_09_broker_position.sql'
DDL = [ROOT / 'verification/sector_analysis/db/rehearsal/dev_ddl.sql', HERE / 'f05_ddl.sql']
DB = 'bp_rehearsal'
AS_OF = dt.date(2026, 11, 9)
PERIODS = ('20D', '1M', '3M', '6M', 'YTD')
FAILS = []


def check(name, ok, detail=''):
    print(f'CHECK {"OK  " if ok else "FAIL"} {name}' + (f' :: {detail}' if detail else ''), flush=True)
    if not ok:
        FAILS.append(name)


# ---- synthetic data -------------------------------------------------------------------------------------------------
def calendar():
    days, d = [], AS_OF
    while len(days) < 263:
        if d.weekday() < 5:
            days.append(d)
        d -= dt.timedelta(days=1)
    days.reverse()
    holiday = days[150]                      # a weekday without any row: not a session
    return [x for x in days if x != holiday], holiday


def tick(p):
    t = 1 if p < 200 else 2 if p < 500 else 5 if p < 2000 else 10 if p < 5000 else 25
    return max(t, round(p / t) * t)


STOCKS = [('ALFA', 'Alfa Bank', 'Financials', 'Banks', 1500), ('BETA', 'Beta Energi', 'Energy', 'Coal', 2400),
          ('GAMA', 'Gama Tbk', 'Industrials', 'Machinery', 480), ('RGHT', 'Rights Tbk', 'Financials', 'Banks', 900),
          ('SPLT', 'Split Tbk', 'Technology', 'Software', 8000), ('NEWL', 'New Listing', 'Technology', 'Software', 300),
          ('SUSP', 'Suspended Tbk', 'Property', 'Real Estate', 120), ('HAND', 'Hand Check', 'Energy', 'Coal', 95),
          ('HNDB', 'Hand Basis', 'Energy', 'Coal', 95),
          ('QUIE', 'Quiet Tbk', 'Property', 'Real Estate', 700)]
BROKERS = ['B%02d' % i for i in range(1, 13)]


def build(ses):
    """-> (universe rows, price rows, broker rows, basis json) and the facts the checks need."""
    rnd = random.Random(20261206)
    n = len(ses)
    idx = {d: i for i, d in enumerate(ses)}
    i_3m = n - 63
    facts = {'rght_ex': ses[i_3m + 20], 'splt_ex': ses[n - 100], 'newl_first': ses[i_3m + 5],
             'susp_gap': ses[n - 30:n - 24], 'hand': ses[n - 40:n - 35], 'hand_prev': ses[n - 41]}
    universe = [(t, name, sec, ind, 'stock') for t, name, sec, ind, _ in STOCKS] + [('WARX-W', 'Warrant X', 'Undefined', 'Undefined', 'warrant')]
    closes = {}
    for t, _, _, _, p0 in STOCKS + [('WARX-W', '', '', '', 50)]:
        p, series = float(p0), {}
        for i, d in enumerate(ses):
            if t == 'NEWL' and d < facts['newl_first']:
                continue
            if t == 'SUSP' and d in facts['susp_gap']:
                continue
            p = p * math.exp(rnd.gauss(0.0003, 0.022))
            if t == 'RGHT' and d == facts['rght_ex']:
                p = p / 1.25                     # the published (adjusted) closes: smooth across ex; drop the session's own move
            series[d] = float(tick(p))
        closes[t] = series
    # RGHT's published history is adjusted: the closes before ex are on the basis after it already (divide by 1.25)
    closes['RGHT'] = {d: (float(tick(c / 1.25)) if d < facts['rght_ex'] else c) for d, c in closes['RGHT'].items()}
    hand = [95.0, 100.0, 110.0, 105.0, 108.0, 90.0]
    for t in ('HAND', 'HNDB'):
        for d in ses:
            if d <= facts['hand_prev']:
                closes[t][d] = 95.0
            elif d in facts['hand']:
                closes[t][d] = hand[1 + facts['hand'].index(d)]
            else:
                closes[t][d] = 90.0
    prices = [(t, d, c) for t, s in closes.items() for d, c in s.items()]

    rows = {}                                  # (ticker, date, broker, investor, board) -> [bv, sv, bl, sl]

    def put(t, d, b, inv, board, bl, sl, px_buy, px_sell):
        bv, sv = int(round(bl * 100 * px_buy)), int(round(sl * 100 * px_sell))
        k = (t, d, b, inv, board)
        if k in rows:
            o = rows[k]
            rows[k] = [o[0] + bv, o[1] + sv, o[2] + bl, o[3] + sl]
        else:
            rows[k] = [bv, sv, bl, sl]

    for t, *_ in STOCKS + [('WARX-W',)]:
        if t in ('HAND', 'HNDB'):
            continue
        for d in ses:
            c = closes[t].get(d)
            if c is None:
                continue
            for b in BROKERS:
                for inv in ('Domestic', 'Foreign'):
                    if rnd.random() > (0.45 if inv == 'Domestic' else 0.25):
                        continue
                    if t == 'QUIE' and b == 'B01' and inv == 'Foreign' and d >= ses[n - 20]:
                        put(t, d, b, inv, 'Regular', 7, 7, c * 1.01, c * 0.99)   # only n = 0 rows in the 20D window
                        continue
                    if t == 'QUIE' and b == 'B02' and inv == 'Foreign' and d >= ses[n - 20]:
                        continue                                                 # trades only before the 20D window
                    bl, sl = rnd.randint(0, 60) * rnd.choice((1, 1, 1, 10)), rnd.randint(0, 60) * rnd.choice((1, 1, 1, 10))
                    if rnd.random() < 0.05:
                        sl = bl                                                  # an n = 0 row
                    if bl == 0 and sl == 0:
                        continue
                    put(t, d, b, inv, 'Regular', bl, sl, c * (1 + rnd.uniform(-0.01, 0.01)), c * (1 + rnd.uniform(-0.01, 0.01)))
                    if rnd.random() < 0.02:
                        put(t, d, b, inv, 'Nego', rnd.randint(100, 900), 0, c * 0.9, c)   # Nego: left out
    # HAND, by hand (the period: the 5 sessions facts['hand']; s0 = hand_prev)
    s1, s2, s3, s4, s5 = facts['hand']
    put('HAND', s1, 'XX', 'Domestic', 'Regular', 10, 0, 100, 0)       # buy 10 @ 100
    put('HAND', s2, 'XX', 'Domestic', 'Regular', 30, 0, 120, 0)       # buy 30 @ 120: avg 115
    put('HAND', s3, 'XX', 'Domestic', 'Regular', 0, 50, 0, 130)       # sell 50 @ 130: 10 beyond the 40 held
    put('HAND', s4, 'XX', 'Domestic', 'Regular', 20, 0, 110, 0)       # buy 20 @ 110
    put('HAND', s5, 'XX', 'Domestic', 'Regular', 0, 20, 0, 105)       # sell 20 @ 105: sold out
    # HNDB: a rights issue decided `terms` with factor 2 and ex date s3 (the factor is the stock's: every side of HNDB)
    put('HNDB', s1, 'YY', 'Foreign', 'Regular', 10, 0, 200, 0)        # raw 10 @ 200 = 20 @ 100 on the price basis (x2)
    put('HNDB', s2, 'YY', 'Foreign', 'Regular', 0, 4, 0, 250)         # raw 4 @ 250 = 8 @ 125
    put('HNDB', s3, 'YY', 'Foreign', 'Regular', 8, 0, 90, 0)          # the ex date: 8 @ 90, not scaled
    put('HAND', s2, 'ZZ', 'Domestic', 'Regular', 5, 5, 111, 109)      # n = 0 only: no row
    put('HAND', s4, 'ZZ', 'Domestic', 'Nego', 500, 0, 100, 0)         # Nego: left out
    put('HAND', facts['hand_prev'], 'WW', 'Domestic', 'Regular', 9, 0, 95, 0)   # before the period
    facts['hand_ex'] = s3
    broker = [(t, d, b, inv, board, *v) for (t, d, b, inv, board), v in sorted(rows.items())]
    basis = [
        {'ticker': 'RGHT', 'ex': facts['rght_ex'].isoformat(), 'type': 'RIGHT_ISSUE', 'factor': 1.25, 'status': 'terms',
         'decided': (facts['rght_ex'] + dt.timedelta(days=21)).isoformat()},
        {'ticker': 'SPLT', 'ex': facts['splt_ex'].isoformat(), 'type': 'STOCK_SPLIT', 'factor': 1.0, 'status': 'same',
         'decided': (facts['splt_ex'] + dt.timedelta(days=21)).isoformat()},
        {'ticker': 'HNDB', 'ex': s3.isoformat(), 'type': 'RIGHT_ISSUE', 'factor': 2.0, 'status': 'terms',
         'decided': (s3 + dt.timedelta(days=21)).isoformat()},
        {'ticker': 'ALFA', 'ex': ses[n - 3].isoformat(), 'type': 'BONUS_SHARE', 'factor': 1.0, 'status': 'pending', 'decided': None},
        {'ticker': 'BETA', 'ex': ses[n - 50].isoformat(), 'type': 'RIGHT_ISSUE', 'factor': 1.0, 'status': 'unresolved',
         'decided': (ses[n - 50] + dt.timedelta(days=21)).isoformat()},
        # the same action twice (two event keys): the worst status (unresolved) is kept, factor 1
        {'ticker': 'GAMA', 'ex': ses[n - 70].isoformat(), 'type': 'RIGHT_ISSUE', 'factor': 1.4, 'status': 'terms',
         'decided': (ses[n - 70] + dt.timedelta(days=21)).isoformat()},
        {'ticker': 'GAMA', 'ex': ses[n - 70].isoformat(), 'type': 'RIGHT_ISSUE', 'factor': 1.0, 'status': 'unresolved',
         'decided': (ses[n - 70] + dt.timedelta(days=21)).isoformat()},
    ]
    return universe, prices, broker, basis, facts


def factor_of(basis, t, d):
    """The product (in ex-date order) of the factors of the terms actions after `d`; an action listed twice keeps its
    worst status (the refresh's rule), so the oracle's lots are the walk's."""
    rank = {'unresolved': 0, 'pending': 1, 'terms': 2, 'same': 3}
    worst = {}
    for b in basis:
        k = (b['ticker'], b['ex'], b['type'])
        if k not in worst or rank[b['status']] < rank[worst[k]['status']]:
            worst[k] = b
    f = 1.0
    for b in sorted((b for b in worst.values() if b['ticker'] == t and b['status'] == 'terms' and b['factor'] != 1
                     and dt.date.fromisoformat(b['ex']) > d), key=lambda b: (b['ex'], b['type'])):
        f *= b['factor']
    return f


def snapshot(ses, universe, prices, broker, basis, kept):
    """The prototype's contract v1.0 payload from the same rows: net lots and the net side's price per session on the
    published prices' basis (the SQL walk's n and px, the same operations), the Regular board buy value per session."""
    close = {}
    for t, d, c in prices:
        close.setdefault(t, {})[d] = c
    stocks, act, tv = [], {}, {}
    names = {u[0]: u for u in universe}
    for t, d, b, inv, board, bv, sv, bl, sl in broker:
        if t not in kept or board != 'Regular':
            continue
        tv.setdefault(t, {}).setdefault(d, 0.0)
        tv[t][d] += float(bv)
        if bl == sl:
            continue
        f = factor_of(basis, t, d)
        n = float(bl - sl) * f
        px = (float(bv) / (float(bl) * 100) if bl > sl else float(sv) / (float(sl) * 100)) / f
        a = act.setdefault((t, b, 'D' if inv == 'Domestic' else 'F'), ([0] * len(ses), [0] * len(ses)))
        k = ses.index(d)
        a[0][k], a[1][k] = n, px
    for t in kept:
        u = names[t]
        stocks.append({'ticker': t, 'name': u[1], 'sector': u[2], 'industry': u[3],
                       'close': [close[t].get(d) for d in ses], 'tradedValue': [tv.get(t, {}).get(d, 0.0) for d in ses]})
    activity = [{'ticker': t, 'broker': b, 'investorType': i, 'clientType': None, 'netLots': a[0], 'avgPrice': a[1]}
                for (t, b, i), a in sorted(act.items())]
    return {'schemaVersion': '1.0', 'meta': {'source': 'external', 'priceAsOf': AS_OF.isoformat(), 'brokerAsOf': AS_OF.isoformat()},
            'sessions': [d.isoformat() for d in ses], 'stocks': stocks, 'brokers': [], 'activity': activity}


# ---- helpers --------------------------------------------------------------------------------------------------------
def near(a, b, rel=1e-9):
    if a is None or b is None:
        return a is None and b is None
    return abs(a - b) <= max(1e-6, rel * max(abs(a), abs(b)))


def main():
    admin_url = sys.argv[1]
    oracle = '--no-oracle' not in sys.argv
    db_url = make_conninfo(**{**conninfo_to_dict(admin_url), 'dbname': DB})
    with psycopg.connect(admin_url, autocommit=True) as a:
        a.execute(f'DROP DATABASE IF EXISTS {DB} WITH (FORCE)')
        if a.execute("SELECT 1 FROM pg_roles WHERE rolname = 'broker_pnl_refresher'").fetchone():
            a.execute('DROP ROLE broker_pnl_refresher')
        for role, login in (('terminal_market_reader', False), ('pgweb_reader', False), ('terminal_publisher_login', True),
                            ('market_ai_sql_reader', False)):
            if not a.execute('SELECT 1 FROM pg_roles WHERE rolname = %s', (role,)).fetchone():
                a.execute(f'CREATE ROLE {role} {"LOGIN" if login else "NOLOGIN"}')
        a.execute(f'CREATE DATABASE {DB}')
    ses, holiday = calendar()
    universe, prices, broker, basis, facts = build(ses)
    with psycopg.connect(db_url, autocommit=True) as c:
        for f in DDL:
            c.execute(f.read_text())
        c.execute('GRANT USAGE ON SCHEMA public TO terminal_market_reader, pgweb_reader')
        c.execute('GRANT SELECT ON public."Feature_05_Foreign_Domestic_Broker_Detail", public."Price_Stock_Indonesia_IDX", '
                  'public."IDX_Stock_Universe" TO terminal_market_reader')
        c.execute('GRANT terminal_market_reader TO terminal_publisher_login')
        with c.cursor() as cur:
            cur.executemany('INSERT INTO public."IDX_Stock_Universe" VALUES (\'Asia\', \'Indonesia\', %s, %s, \'IDX\', %s, \'u\', %s, '
                            '\'x\', \'Yes\', \'ID\', \'IDR\', \'IDR\', \'ISIN\', %s, %s, NULL)',
                            [(name, t, 'IDX:' + t, kind, sec, ind) for t, name, sec, ind, kind in universe])
            cur.executemany('INSERT INTO public."Price_Stock_Indonesia_IDX" (company_name, ticker, tradingview_symbol, date, open, high, '
                            'low, close, volume, source, query_date, timeframe, market_code, market_close_at, is_final, finalized_at) '
                            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 1000, 'test', %s, 'Daily', 'IDX', %s, true, %s)",
                            [(t, t, 'IDX:' + t, d, cl, cl, cl, cl, d, dt.datetime.combine(d, dt.time(9)), dt.datetime.combine(d, dt.time(10)))
                             for t, d, cl in prices])
            cur.executemany('INSERT INTO public."Feature_05_Foreign_Domestic_Broker_Detail" (trade_date, ticker, broker, market_board, '
                            'investor_type, buy_value, sell_value, net_value, buy_lots, sell_lots, net_lots) '
                            'VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)',
                            [(d, t, b, board, inv, bv, sv, bv - sv, bl, sl, bl - sl) for t, d, b, inv, board, bv, sv, bl, sl in broker])
        check('synthetic data loaded', True, f'{len(ses)} sessions (holiday {holiday}), {len(prices)} closes, {len(broker)} broker rows')

        # ---- the migration ------------------------------------------------------------------------------------------
        raw = MIGRATION.read_bytes()
        print('MIGRATION sha256=' + hashlib.sha256(raw).hexdigest(), flush=True)
        c.execute(raw.decode())
        check('migration applied (its own checks passed)', True)
        try:
            c.execute(raw.decode())
            check('a second application is refused', False)
        except psycopg.Error as e:
            c.execute('ROLLBACK')
            check('a second application is refused', 'already exists' in str(e), str(e).splitlines()[0][:120])
        ses_db = c.execute('SELECT public.feature_09_sessions(%s, %s)', (ses[0], AS_OF)).fetchone()[0]
        check('sessions are the broker dates (the holiday is not one)', ses_db == ses and holiday not in ses_db)

        # ---- the refresh as the publisher's login ----------------------------------------------------------------------
        c.execute('ALTER ROLE terminal_publisher_login SET default_transaction_read_only = on')
        pub_url = make_conninfo(**{**conninfo_to_dict(db_url), 'user': 'terminal_publisher_login'})
        with psycopg.connect(pub_url, autocommit=True) as p:
            try:
                p.execute('SELECT * FROM public.refresh_feature_09(%s, %s::jsonb)', (AS_OF, json.dumps(basis)))
                check('a read-only transaction cannot refresh', False)
            except psycopg.Error as e:
                check('a read-only transaction cannot refresh', 'read-only' in str(e), str(e).splitlines()[0][:100])
            with p.transaction():
                p.execute('SET TRANSACTION READ WRITE')
                p.execute("SET LOCAL statement_timeout = '600s'")
                started = time.monotonic()
                counts = p.execute('SELECT * FROM public.refresh_feature_09(%s, %s::jsonb)', (AS_OF, json.dumps(basis))).fetchall()
            check('terminal_publisher_login refreshes in a READ WRITE transaction', len(counts) == 5,
                  f'{round(time.monotonic() - started, 2)} s; ' + '; '.join(f'{k} from {s} {n} sessions {sd} sides {h} holding '
                                                                            f'{st} stocks {sr} rows {ms} ms' for k, s, n, sd, h, st, sr, ms in counts))
            try:
                p.execute('SELECT count(*) FROM public."Feature_09_Broker_Position"')
                p.execute("INSERT INTO public.\"Feature_09_Broker_Basis\" VALUES ('X', '2026-01-01', 'T', 1, 'same', '2026-01-22')")
                check('the publisher login cannot write the tables directly', False)
            except psycopg.Error as e:
                check('the publisher login cannot write the tables directly', 'permission denied' in str(e) or 'read-only' in str(e))
        try:
            c.execute('SELECT * FROM public.refresh_feature_09(%s, NULL)', (holiday,))
            check('a date that is not a broker date is refused', False)
        except psycopg.Error as e:
            check('a date that is not a broker date is refused', 'not a broker date' in str(e))
        bases = c.execute('SELECT ticker, ex_date, event_type, factor, status, decided FROM public."Feature_09_Broker_Basis" ORDER BY 1, 2').fetchall()
        gama = [b for b in bases if b[0] == 'GAMA']
        alfa = [b for b in bases if b[0] == 'ALFA']
        check('basis stored: 6 actions, the duplicate keeps its worst status, pending has no decided date',
              len(bases) == 6 and gama[0][3:5] == (1.0, 'unresolved') and alfa[0][5] is None, str(bases)[:200])
        period = dict((k, (s, n)) for k, s, n, *_ in counts)
        want = {'20D': ses[-20], '1M': ses[-21], '3M': ses[-63], '6M': ses[-126], 'YTD': min(d for d in ses if d.year == AS_OF.year)}
        check('preset starts', all(period[k][0] == want[k] for k in PERIODS), str({k: str(v[0]) for k, v in period.items()}))
        warx = c.execute("SELECT count(*) FROM public.\"Feature_09_Broker_Position\" WHERE ticker = 'WARX-W'").fetchone()[0]
        check('a warrant is not a common stock: no rows', warx == 0)
        quie = c.execute("SELECT broker, investor_type FROM public.\"Feature_09_Broker_Position\" WHERE ticker = 'QUIE' AND "
                         "period_key = '20D' AND broker IN ('B01', 'B02') AND investor_type = 'F'").fetchall()
        check('a side with only n = 0 rows, or no trade, in the period has no row', quie == [])

        # ---- the hand-computed case --------------------------------------------------------------------------------
        s1, s5 = facts['hand'][0], facts['hand'][-1]
        cols = ('broker', 'investor_type', 'inv_lots', 'avg_cost', 'buy_lots', 'buy_value', 'sell_lots', 'sell_value',
                'realized_value', 'dip_buy', 'dip_sell', 'rally_buy', 'rally_sell', 'net_value', 'last_close', 'status',
                'behaviour', 'unrealized_value', 'day_index', 'day_net_value')
        got = {r[0]: dict(zip(cols, r)) for r in c.execute(
            f'SELECT {", ".join(cols)} FROM public.feature_09_positions(%s, %s, ARRAY[\'HAND\', \'HNDB\'])', (s1, s5)).fetchall()}
        # XX-D: buy 10 @ 100 (up), buy 30 @ 120 (up): 40 @ 115; sell 50 @ 130 (down): 40 sold, +40 x 15 x 100 = 60,000,
        # 10 beyond the lots held move nothing; buy 20 @ 110 (up); sell 20 @ 105 (down): -20 x 5 x 100 = -10,000; flat
        xx = {'broker': 'XX', 'investor_type': 'D', 'inv_lots': 0, 'avg_cost': 0, 'buy_lots': 60, 'buy_value': 680000,
              'sell_lots': 70, 'sell_value': 860000, 'realized_value': 50000, 'dip_buy': 0, 'dip_sell': 860000,
              'rally_buy': 680000, 'rally_sell': 0, 'net_value': -180000, 'last_close': 90, 'status': 'flat',
              'behaviour': 'dipsell', 'unrealized_value': 0, 'day_index': [0, 1, 2, 3, 4],
              'day_net_value': [100000, 360000, -650000, 220000, -210000]}
        # YY-F, factor 2 before the ex date s3: 20 @ 100 (up); sell 8 @ 125 (up): +8 x 25 x 100 = 20,000, 12 @ 100 left;
        # s3 buy 8 @ 90 (down, not scaled): 20 @ 96; close 90: underwater, 20 x 100 x (90 - 96) = -12,000
        yy = {'broker': 'YY', 'investor_type': 'F', 'inv_lots': 20, 'avg_cost': 96, 'buy_lots': 28, 'buy_value': 272000,
              'sell_lots': 8, 'sell_value': 100000, 'realized_value': 20000, 'dip_buy': 72000, 'dip_sell': 0,
              'rally_buy': 200000, 'rally_sell': 100000, 'net_value': 172000, 'last_close': 90, 'status': 'uw',
              'behaviour': 'rallyadd', 'unrealized_value': -12000, 'day_index': [0, 1, 2], 'day_net_value': [200000, -100000, 72000]}
        for name, w in (('XX', xx), ('YY', yy)):
            g = got.get(name, {})
            bad = {k: (g.get(k), v) for k, v in w.items()
                   if not (g.get(k) == v if isinstance(v, (str, list)) else near(g.get(k), v, 1e-12))}
            check(f'hand case {name}-{w["investor_type"]} equals the hand computation', not bad, str(bad)[:300])
        check('hand case: the n = 0 side (ZZ), the Nego rows and the side before the period have no row', set(got) == {'XX', 'YY'})
        hs = c.execute("SELECT price_change, last_close, traded_value, daily_return, prev_close, daily_close FROM public.feature_09_stock_days(%s, %s, ARRAY['HAND'])",
                       (s1, s5)).fetchone()
        # traded value: XX's buys 100,000 + 360,000 + 220,000 and ZZ's n = 0 row 5 x 100 x 111 = 55,500 (Nego left out)
        check('hand case: price change 90 / 95 - 1, traded value with the n = 0 rows, daily returns, the close before and every close',
              near(hs[0], 90 / 95 - 1, 1e-15) and hs[1] == 90 and hs[2] == 100000 + 360000 + 220000 + 55500
              and hs[4] == 95 and hs[5] == [100, 110, 105, 108, 90] and [round(x, 12) for x in hs[3]] == [round(x, 12) for x in (100 / 95 - 1, 110 / 100 - 1, 105 / 110 - 1, 108 / 105 - 1, 90 / 108 - 1)],
              str(hs)[:200])
        gap = facts['susp_gap']
        su = c.execute("SELECT daily_close, daily_return, daily_traded_value FROM public.feature_09_stock_days(%s, %s, ARRAY['SUSP'])",
                       (ses[-63], AS_OF)).fetchone()
        at = [ses[-63:].index(d) for d in gap]
        check('a suspension: every session has a close (the last one before it carried over), no return and no value on it',
              None not in su[0] and len({su[0][k] for k in at} | {su[0][at[0] - 1]}) == 1
              and all(su[1][k] is None and su[2][k] == 0 for k in at), str([su[0][at[0] - 1], [su[0][k] for k in at]]))

        # ---- grants -------------------------------------------------------------------------------------------------
        c.execute('SET ROLE terminal_market_reader')
        n_agg = c.execute("SELECT count(*) FROM public.feature_09_aggregate('3M', 'all', 'all', ARRAY['B01-D', 'B03'], 'all')").fetchone()[0]
        n_pos = c.execute("SELECT count(*) FROM public.feature_09_positions(%s, %s, NULL)", (ses[-30], ses[-5])).fetchone()[0]
        try:
            c.execute('SELECT public.refresh_feature_09(%s, NULL)', (AS_OF,))
            denied = False
        except psycopg.Error as e:
            denied = 'permission denied' in str(e)
            c.execute('ROLLBACK')
        c.execute('RESET ROLE')
        check('the reader aggregates and walks a Custom range but cannot refresh', n_agg > 0 and n_pos > 0 and denied)
        c.execute('SET ROLE market_ai_sql_reader')
        try:
            c.execute('SELECT count(*) FROM public."Feature_09_Broker_Position"')
            hidden = False
        except psycopg.Error:
            hidden = True
            c.execute('ROLLBACK')
        c.execute('RESET ROLE')
        check('the AI reader cannot read the tables', hidden)

        # ---- the stored Stock rows equal feature_09_aggregate (one implementation) ---------------------------------------
        same = True
        for k in PERIODS:
            for ik in ('all', 'D', 'F'):
                for sk in ('all', 'uw', 'pf'):
                    a = c.execute('SELECT ticker, sides, n_uw, uw_loss, realized, net_value, up_share, corr FROM '
                                  'public.feature_09_aggregate(%s, %s, %s, NULL, %s)', (k, ik, sk, 'all')).fetchall()
                    s = c.execute('SELECT ticker, sides, n_uw, uw_loss, realized, net_value, up_share, corr FROM '
                                  'public."Feature_09_Broker_Stock" WHERE period_key = %s AND investor_key = %s AND show_key = %s '
                                  'ORDER BY ticker', (k, ik, sk)).fetchall()
                    same = same and len(a) == len(s) and all(x[:3] == y[:3] and all(near(u, v, 1e-12) for u, v in zip(x[3:], y[3:])) for x, y in zip(a, s))
        check('feature_09_aggregate without a pick equals the stored Stock rows (45 combinations; the daily sums hashed: within 1e-12)', same)
        by_code = c.execute("SELECT * FROM public.feature_09_aggregate('6M', 'all', 'all', ARRAY['B02', 'B07-F'], 'all')").fetchall()
        by_side = c.execute("SELECT * FROM public.feature_09_aggregate('6M', 'all', 'all', ARRAY['B02-D', 'B02-F', 'B07-F'], "
                            "'all')").fetchall()
        check('a broker code picks both of its sides', by_code == by_side and len(by_code) > 0)
        try:
            c.execute("SELECT * FROM public.feature_09_aggregate('2W', 'all', 'all', NULL, 'all')")
            check('an unknown period is refused with its fix', False)
        except psycopg.Error as e:
            check('an unknown period is refused with its fix', '20D, 1M, 3M, 6M, YTD' in str(e))

        # ---- the publisher module and terminal-api's queries, every statement they send, as their logins ----------------
        c.execute('GRANT SELECT ON public."Monitoring_Stockbit_Update", public."Feature_Index_Entity" TO terminal_market_reader')
        c.execute("INSERT INTO public.\"Feature_Index_Entity\" (ticker, entity_kind, name, member_source, has_price) "
                  "VALUES ('ALFA', 'MARKET', 'market stand-in', 'ALL_SOURCE_SYMBOLS', true)")
        sys.path.insert(0, str(ROOT / 'apps/terminal-publisher'))
        import broker_pnl                                                    # noqa: E402 (the publisher module)
        rows = [[b['ticker'], b['ex'], b['type'], b['factor'], b['status'], b['decided']] for b in basis]
        with psycopg.connect(pub_url, autocommit=True) as p:
            stamp = broker_pnl.stamp(p, rows)
            files, kept, carry = broker_pnl.files(p, {}, [], basis=rows)
            # UD129: the same main stamp again (only the prices may move): the returns file alone, the others kept
            held = {f[0]: {'key': f'v1/broker_pnl/{f[0]}.x.json.gz'} for f in files}
            light, kept_l, _ = broker_pnl.files(p, {}, [], carry=carry, previous=held, basis=rows,
                                                present={e['key'][3:] for e in held.values()})
        names = sorted(f[0] for f in files)
        stock_rows = {f[0]: f[2] for f in files}
        n3 = c.execute("SELECT count(*) FROM public.\"Feature_09_Broker_Stock\" WHERE period_key = '3M'").fetchone()[0]
        s3 = c.execute("SELECT count(*) FROM public.\"Feature_09_Broker_Position\" WHERE period_key = '3M'").fetchone()[0]
        meta = next(f[1] for f in files if f[0] == 'broker_pnl-meta')
        ret = next((f[1] for f in files if f[0] == 'broker_pnl-returns'), {})
        n_ret = c.execute('SELECT count(*) FROM public.feature_09_universe() AS u WHERE EXISTS (SELECT 1 FROM '
                          'public."Price_Stock_Indonesia_IDX" AS x WHERE x.ticker = u.ticker AND x.is_final)').fetchone()[0]
        check('the publisher module refreshes and reads every file as terminal_publisher_login',
              len(files) == 12 and stamp[0] == AS_OF.isoformat() and stock_rows['broker_pnl-stocks-3m'] == n3
              and stock_rows['broker_pnl-sides-3m'] == s3 and [p_['key'] for p_ in meta['periods']] == list(PERIODS)
              and all(broker_pnl.NAME.fullmatch(n) for n in names) and 'prices_through' not in meta,
              f'{len(files)} files; 3M: {stock_rows["broker_pnl-stocks-3m"]} stock rows, {stock_rows["broker_pnl-sides-3m"]} sides; '
              f'{len(meta["stocks"])} stocks, {len(meta["sessions"])} sessions')
        check('UD129: the returns file ends at the newest price date, one row per common stock with a close',
              ret.get('prices_through') == AS_OF.isoformat() and stamp[-1][0] == AS_OF.isoformat()
              and [h['key'] for h in ret.get('horizons', [])] == [k for k, _ in broker_pnl.RETURNS]
              and len(ret.get('rows', [])) == n_ret, f'{len(ret.get("rows", []))} rows of {n_ret}; horizons {ret.get("horizons")}')
        check('UD129: the same main stamp again rebuilds the returns file alone, every other file kept (no refresh)',
              [f[0] for f in light] == ['broker_pnl-returns'] and sorted(kept_l) == sorted(n for n in names if n != 'broker_pnl-returns'),
              f'{[f[0] for f in light]}, {len(kept_l)} kept')
        sys.path.insert(0, str(ROOT / 'apps/terminal-api'))
        from app.store import Store                                          # noqa: E402 (terminal-api's queries)
        from app import broker_pnl as tapi_bp                                # noqa: E402
        from psycopg.rows import dict_row
        with psycopg.connect(db_url, row_factory=dict_row, autocommit=True) as api:   # the pool hands out idle connections
            api.execute('SET ROLE terminal_market_reader')
            api.execute("SET search_path = terminal, pg_catalog")             # terminal_api_login's search_path
            with api.transaction():
                version, agg = Store.broker_pnl_aggregate(api, '3M', 'all', 'uw', ['B01', 'B03-F'], 'dipadd')
            with api.transaction():
                v2, ses_c, sides_c, stocks_c = Store.broker_pnl_custom(api, ses[-40], ses[-36])
            with api.transaction():
                _, ses_w, sides_w, stocks_w = Store.broker_pnl_custom(api, ses[0], ses[-1], max_sessions=300)
            try:
                with api.transaction():
                    Store.broker_pnl_custom(api, ses[0], ses[-1], limit=120000, max_sessions=300)
                too_large = None
            except tapi_bp.TooLarge as t:
                too_large = t
            still = api.execute('SELECT 1 AS one').fetchone()['one'] == 1     # the stream was cancelled cleanly
            try:
                with api.transaction():
                    Store.broker_pnl_custom(api, ses[0], ses[-1], max_sessions=100)
                too_long = None
            except tapi_bp.TooLong as t:
                too_long = t
        sides_c = [json.loads(j) for j in sides_c]
        check('terminal-api\'s aggregate and Custom queries run as the reader with its search_path',
              version['as_of'] == AS_OF.isoformat() and len(agg) > 0 and ses_c == [d.isoformat() for d in ses[-40:-35]]
              and any(r[1] == 'HAND' and r[2] == 'XX' for r in sides_c) and len(stocks_c) > 0,
              f'{len(agg)} stocks under B01 + B03-F dipadd uw; Custom {len(ses_c)} sessions, {len(sides_c)} sides, {len(stocks_c)} stocks')
        # CONTRACT 5.1: the aggregate in the stocks file's columns; Custom in the sides file's + one net value per session
        shaped = tapi_bp.aggregate_rows(agg, 'all', 'uw')
        figures = {r['ticker']: r for r in c.cursor(row_factory=dict_row).execute(
            "SELECT * FROM public.feature_09_aggregate('3M', 'all', 'uw', ARRAY['B01', 'B03-F'], 'dipadd')").fetchall()}
        check('the aggregate answer has the stocks file\'s columns, rounded as the file is',
              shaped['columns'] == [n for n, _, _ in broker_pnl.STOCK_COLUMNS]
              and all(row[1] == 'all' and row[2] == 'uw' and row[0] in figures for row in shaped['rows'])
              and all(abs(dict(zip(shaped['columns'], row))['uw_loss'] - figures[row[0]]['uw_loss']) <= 0.5
                      for row in shaped['rows']), f'{len(shaped["rows"])} rows')
        want = {}
        for r in c.cursor(row_factory=dict_row).execute('SELECT * FROM public.feature_09_positions(%s, %s, NULL)',
                                                         (ses[0], ses[-1])).fetchall():
            daily = [0.0] * len(ses_w)                    # the raw values: PostgreSQL rounds a half away from 0
            for i, v in zip(r['day_index'], r['day_net_value']):
                daily[i] = v
            want[(r['ticker'], r['broker'], r['investor_type'])] = (r, daily)
        got = [json.loads(j) for j in sides_w]
        cols = list(tapi_bp.CUSTOM_COLUMNS)
        bad = []
        for row in got:
            g = dict(zip(cols, row))
            r, daily = want[(g['ticker'], g['broker'], g['investor_type'])]
            if (len(g['daily_net_value']) != len(daily) or len(row) != len(cols)
                    or any(abs(a - b) > 0.5 + 1e-6 for a, b in zip(g['daily_net_value'], daily)) or g['period_start'] != ses[0].isoformat()
                    or abs(g['avg_cost'] - r['avg_cost']) > 5e-7 or abs(g['inv_lots'] - r['inv_lots']) > 5e-5
                    or abs(g['realized_value'] - r['realized_value']) > 0.5 or g['status'] != r['status']):
                bad.append(g['ticker'] + '/' + g['broker'] + '-' + g['investor_type'])
        days = {r['ticker']: r for r in c.cursor(row_factory=dict_row).execute(
            'SELECT * FROM public.feature_09_stock_days(%s, %s, NULL)', (ses[0], ses[-1])).fetchall()}
        st = [json.loads(j) for j in stocks_w]
        stock_ok = all(len(x) == 5 and len(x[3]) == len(ses_w) == len(x[4])
                       and x[3] == [None if v is None else round(v, 2) for v in days[x[0]]['daily_close']]
                       and x[4] == [round(v) for v in days[x[0]]['daily_traded_value']]
                       and x[1] == (None if days[x[0]]['prev_close'] is None else round(days[x[0]]['prev_close'], 2))
                       for x in st)
        check('Custom: one net value per session (0 where the side did not trade on net), the sides file\'s columns, '
              'and per stock its closes and traded value per session',
              not bad and len(got) == len(want) and stock_ok and len(st) == len(days),
              f'{len(got)} sides x {len(ses_w)} sessions, {sum(len(j) for j in sides_w)} bytes; {len(st)} stocks; '
              f'differ: {bad[:5]}')
        check('a Custom range past its sessions is refused before the walk, with the earliest from that fits',
              too_long is not None and too_long.sessions == len(ses_w) and too_long.first == ses[-100].isoformat(),
              f'{too_long.sessions if too_long else None} sessions, first {too_long.first if too_long else None}')
        check('a Custom answer past its bytes is stopped, and the connection stays usable',
              too_large is not None and too_large.sessions == len(ses_w) and 0 < too_large.sides < len(got) and still,
              f'stopped after {too_large.sides if too_large else None} sides')

        # ---- the prototype as the oracle --------------------------------------------------------------------------------
        if oracle:
            run_oracle(c, ses, universe, prices, broker, basis, facts)
    print('VERDICT ' + ('PASS' if not FAILS else 'FAIL ' + ', '.join(FAILS)), flush=True)
    return 1 if FAILS else 0


SIDE = ('inv_lots', 'avg_cost', 'realized_value', 'buy_lots', 'sell_lots', 'unrealized_value', 'dip_buy', 'dip_sell',
        'rally_buy', 'rally_sell')
PROTO_SIDE = ('inv', 'avg', 'real', 'buyL', 'sellL', 'unreal')


def run_oracle(c, ses, universe, prices, broker, basis, facts):
    work = Path('/tmp') / 'bp_rehearsal_oracle'
    work.mkdir(exist_ok=True)
    kept = [t for t, *_ in STOCKS if t != 'SUSP']           # the prototype drops a stock with a gap in its closes
    snap = snapshot(ses, universe, prices, broker, basis, kept)
    (work / 'snapshot.json').write_text(json.dumps(snap))
    combos = []
    for k in PERIODS:
        for ik in ('all', 'D', 'F'):
            for sk in ('all', 'uw', 'pf'):
                combos.append({'period': k, 'investor': ik, 'show': sk, 'behaviour': 'all'})
        for beh in ('dipadd', 'dipsell', 'rallyadd', 'rallysell'):
            combos.append({'period': k, 'investor': 'all', 'show': 'all', 'behaviour': beh})
        combos.append({'period': k, 'investor': 'all', 'show': 'all', 'behaviour': 'all', 'brokers': ['B01-D', 'B03-F', 'B05-D']})
        combos.append({'period': k, 'investor': 'F', 'show': 'uw', 'behaviour': 'dipadd', 'brokers': ['B02-D', 'B02-F', 'B07-F']})
    custom = {'from': ses[-80].isoformat(), 'to': ses[-31].isoformat()}
    combos.append({'period': custom, 'investor': 'all', 'show': 'all', 'behaviour': 'all'})
    (work / 'combos.json').write_text(json.dumps(combos))
    run = subprocess.run(['node', str(HERE / 'oracle.js'), str(work / 'snapshot.json'), str(work / 'combos.json'),
                          str(work / 'out.json')], capture_output=True, text=True)
    check('the prototype ran on the synthetic snapshot', run.returncode == 0, (run.stderr or '')[-300:])
    if run.returncode:
        return
    res = json.loads((work / 'out.json').read_text())
    check('the prototype raised no page error', not res['errors'], str(res['errors'])[:200])
    side_bad = stock_bad = sides_seen = stocks_seen = 0
    detail = []
    for r in res['results']:
        cb = r['combo']
        if 'rejected' in r:
            check(f'combo accepted {cb}', False, str(r['rejected']))
            continue
        skipped = set(r['skipped'])
        if isinstance(cb['period'], dict):
            # Custom: feature_09_positions over the same sessions against the prototype's broker-sides
            cols = ('ticker', 'broker', 'investor_type') + SIDE + ('status', 'behaviour', 'buy_value')
            sql = {(x[0], x[1] + '-' + x[2]): dict(zip(cols, x)) for x in c.execute(
                f'SELECT {", ".join(cols)} FROM public.feature_09_positions(%s, %s, NULL)', (cb['period']['from'], cb['period']['to'])).fetchall()}
            for o in r['all']:
                sides_seen += 1
                g = sql.pop((o['t'], o['key']), None)
                if not side_equal(o, g):
                    side_bad += 1
                    detail.append(('custom side', o['t'], o['key'], o, g))
            extra = [k for k in sql if k[0] not in skipped and k[0] in {s['ticker'] for s in json.loads((work / 'snapshot.json').read_text())['stocks']}]
            if extra:
                side_bad += len(extra)
                detail.append(('custom sides only in SQL', extra[:5]))
            continue
        k = cb['period']
        if cb['investor'] == 'all' and cb['show'] == 'all' and cb['behaviour'] == 'all' and not cb.get('brokers'):
            cols = ('ticker', 'broker', 'investor_type') + SIDE + ('status', 'behaviour', 'buy_value')
            sql = {(x[0], x[1] + '-' + x[2]): dict(zip(cols, x)) for x in c.execute(
                f'SELECT {", ".join(cols)} FROM public."Feature_09_Broker_Position" WHERE period_key = %s', (k,)).fetchall()}
            for o in r['all']:
                sides_seen += 1
                g = sql.pop((o['t'], o['key']), None)
                if not side_equal(o, g):
                    side_bad += 1
                    detail.append(('side', k, o['t'], o['key'], o, g))
            extra = [x for x in sql if x[0] not in skipped and x[0] != 'SUSP']
            if extra:
                side_bad += len(extra)
                detail.append(('sides only in SQL', k, extra[:5]))
        if not cb.get('brokers') and cb['behaviour'] == 'all':
            q, args = ('SELECT * FROM public."Feature_09_Broker_Stock" WHERE period_key = %s AND investor_key = %s AND show_key = %s',
                       (k, cb['investor'], cb['show']))
        else:
            q, args = ('SELECT * FROM public.feature_09_aggregate(%s, %s, %s, %s, %s)',
                       (k, cb['investor'], cb['show'], cb.get('brokers'), cb['behaviour']))
        cur = c.execute(q, args)
        names = [d.name for d in cur.description]
        sql = {x['ticker']: x for x in (dict(zip(names, row)) for row in cur.fetchall())}
        mode = 'pf' if cb['show'] == 'pf' else 'uw'
        for a in r['rows']:
            stocks_seen += 1
            g = sql.get(a['t'])
            if not stock_equal(a, g):
                stock_bad += 1
                detail.append(('stock', cb, a['t'], a, g))
        shown = {a['t'] for a in r['rows']}
        for t, g in sql.items():
            vis = (g['n_uw'] + g['n_pf'] > 0) if cb['show'] == 'all' else ((g['n_uw'] if mode == 'uw' else g['n_pf']) > 0)
            if vis and t not in shown and t not in skipped and t != 'SUSP':
                stock_bad += 1
                detail.append(('stock shown in SQL only', cb, t))
    for d in detail[:6]:
        print('DETAIL ' + json.dumps(d, default=str)[:900], flush=True)
    check('every broker-side of the prototype equals the SQL walk (Position, Custom)', side_bad == 0 and sides_seen > 0,
          f'{sides_seen} sides compared, {side_bad} differ')
    check('every per-stock figure of the prototype equals Stock / feature_09_aggregate', stock_bad == 0 and stocks_seen > 0,
          f'{stocks_seen} stock rows compared over {len(res["results"])} combinations, {stock_bad} differ')
    skipped = {x for r in res['results'] for x in r['skipped']}
    newl = c.execute("SELECT period_key, price_change FROM public.\"Feature_09_Broker_Series\" WHERE ticker = 'NEWL' ORDER BY 1").fetchall()
    check('NEWL (listed inside the period): the prototype skips it, SQL keeps it with no price change',
          'NEWL' in skipped and any(pc is None for _, pc in newl), str(newl))


def side_equal(o, g):
    if g is None:
        return False
    exact = all(o[a] == g[b] for a, b in zip(PROTO_SIDE, ('inv_lots', 'avg_cost', 'realized_value', 'buy_lots', 'sell_lots',
                                                         'unrealized_value')))
    buckets = (o['bv']['dipadd'] == g['dip_buy'] and o['bv']['dipsell'] == g['dip_sell'] and o['bv']['rallyadd'] == g['rally_buy']
               and o['bv']['rallysell'] == g['rally_sell'])
    return exact and buckets and o['st'] == g['status'] and o['beh'] == g['behaviour'] and near(o['buyAvg'] * o['buyL'] * 100, g['buy_value'], 1e-12)


def stock_equal(a, g):
    if g is None:
        return False
    pairs = [(a['nUW'], g['n_uw']), (a['nPF'], g['n_pf']), (a['uwLoss'], g['uw_loss']), (a['uwCost'], g['uw_cost']),
             (a['pfGain'], g['pf_gain']), (a['pfCost'], g['pf_cost']), (a['realized'], g['realized']), (a['nearest'], g['nearest_cost']),
             (a['lossD'], g['loss_d']), (a['lossF'], g['loss_f']), (a['gainD'], g['gain_d']), (a['gainF'], g['gain_f']),
             (a['netL'], g['group_net_lots']), (a['netV'], g['net_value']), (a['hInv'], g['held_lots']),
             (a['hCost'], g['held_cost']), (a['unr'], g['unrealized']), (a['upShare'], g['up_share']), (a['corr'], g['corr']),
             (a['chg'], g['price_change']), (a['last'], g['last_close']),
             (a['netF'], g['net_value'] / g['traded_value'] if g['traded_value'] else None)]
    return all(near(x, y, 1e-9) for x, y in pairs)


if __name__ == '__main__':
    raise SystemExit(main())
