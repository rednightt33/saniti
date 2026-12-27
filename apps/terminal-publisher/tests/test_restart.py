"""ERRORS M1478, UD670: a stock back after more than 60 market days has no figure that would reach over its suspension: the rule
(restart.py), the statement on a throwaway Postgres (PUBLISHER_TEST_POSTGRES_URL) and what the pages' files hold."""
from __future__ import annotations

import datetime as dt
import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import overview  # noqa: E402
import restart  # noqa: E402
import volatile  # noqa: E402
import watchlist as W  # noqa: E402
from test_watchlist import DATES, Fake  # noqa: E402

URL = os.environ.get('PUBLISHER_TEST_POSTGRES_URL')


def test_a_figure_is_empty_while_it_would_reach_over_the_suspension():
    back = restart.Restarts([('WSKT', '2026-12-23'), ('AKKU', '2026-12-21'), ('AKKU', '2026-12-22'), ('AKKU', '2026-12-23')])
    assert back.short('WSKT', '2026-12-23', 5) and not back.short('WSKT', '2026-12-23', 1)
    assert [back.short('AKKU', d, 3) for d in ('2026-12-18', '2026-12-21', '2026-12-23')] == [False, True, False]   # before it came back: as it was
    assert not back.short('BBCA', '2026-12-23', 252)
    assert back.row('2026-12-23', ('WSKT', 188.0, -6.9, -18.3, None), (0, 0, 6, 21)) == ('WSKT', 188.0, -6.9, None, None)
    assert back.row('2026-12-23', ('BBCA', 1.0, 2.0), (6, 21)) == ('BBCA', 1.0, 2.0)


def test_every_column_of_a_statement_has_its_days():
    """A column added to a statement without its days fails (Restarts.row zips strictly)."""
    count = lambda sql: sql.split(' FROM ')[0].count('::float8') + sql.split(' FROM ')[0].count('close > t.')   # noqa: E731
    assert [len(overview.DAY_NEEDS), len(overview.FLOW_NEEDS), len(W.F01_NEEDS), len(W.F06_NEEDS)] == [
        count(overview.DAY_SQL), count(overview.STOCK_FLOW_SQL), count(W.F01_SQL), count(W.F06_SQL)]


def test_the_watchlist_leaves_them_empty_and_keeps_the_day():
    f = Fake(broker=DATES[-1])
    f.back = [('AAAA', DATES[-1])]
    doc = W.build(f.run)['watchlist-stocks']
    i, j = doc['ticker'].index('AAAA'), doc['ticker'].index('BBBB')
    plain = W.build(Fake(broker=DATES[-1]).run)['watchlist-stocks']
    v, p = doc['values'], plain['values']
    kept = {k for k in W.KEYS if v[k][i] is not None}
    assert kept == {'fn1'} and doc['r1d'][i] == plain['r1d'][i] and doc['last'][i] == plain['last'][i] and doc['r1m'][i] is None
    assert all(v[k][j] == p[k][j] for k in W.KEYS)                       # another stock is as it was


def test_the_liquidity_starts_again_too():
    day = lambda i: (dt.date(2023, 1, 2) + dt.timedelta(days=i)).isoformat()   # noqa: E731
    rows = [(day(i), 0, 0, 0, 100.0, volatile.LIQUID_VALUE / 100) for i in range(60)]
    rows += [((dt.date(2026, 12, 1) + dt.timedelta(days=i)).isoformat(), 0, 0, 0, 100.0 + i % 3, volatile.LIQUID_VALUE / 1000) for i in range(25)]
    h = volatile.Heat()
    h.add('WSKT', rows)
    assert not [d for d in h.days if d >= '2026']


@pytest.mark.skipif(not URL, reason='PUBLISHER_TEST_POSTGRES_URL is not set (a throwaway Postgres)')
def test_the_statement_finds_the_stocks_and_their_days():
    import psycopg
    n = 3 * restart.HORIZON + 200
    days = [d for d in (dt.date(2020, 1, 6) + dt.timedelta(days=i) for i in range(n * 2)) if d.weekday() < 5][:n]
    with psycopg.connect(URL, autocommit=True) as c, c.transaction(force_rollback=True):
        c.execute('DROP TABLE IF EXISTS public."Price_Stock_Indonesia_IDX", public."IDX_Stock_Universe", public."Feature_Index_Entity" CASCADE')
        c.execute('CREATE TABLE public."Price_Stock_Indonesia_IDX" (ticker text, date date, timeframe text, is_final boolean)')
        c.execute('CREATE TABLE public."IDX_Stock_Universe" ("Ticker" text, "Security Type" text)')
        c.execute('CREATE TABLE public."Feature_Index_Entity" (ticker text, entity_kind text)')
        c.execute("INSERT INTO public.\"Feature_Index_Entity\" VALUES ('IHSG', 'MARKET')")
        own = {'IHSG': days, 'FULL': days,
               'AWAY': days[:-70] + days[-3:],                               # 67 days away, three since
               'NEAR': days[:-63] + days[-3:],                               # 60 days away: an ordinary gap
               'LONG': days[:50] + days[-10:],                               # away since before the window that is read
               'DONE': days[:100] + days[-restart.HORIZON:],                 # back for a year
               'NEWS': days[-5:]}                                            # a new listing
        with c.cursor() as cur:
            cur.executemany('INSERT INTO public."Price_Stock_Indonesia_IDX" VALUES (%s, %s, \'Daily\', true)', [(t, d) for t, v in own.items() for d in v])
            cur.executemany('INSERT INTO public."IDX_Stock_Universe" VALUES (%s, %s)', [(t, 'index' if t == 'IHSG' else 'stock') for t in own])
        back = restart.read(lambda sql, p: c.execute(sql, p).fetchall(), days[-1])
        assert back.days == {'AWAY': [d.isoformat() for d in days[-3:]], 'LONG': [d.isoformat() for d in days[-10:]]}
        assert list(restart.read(lambda sql, p: c.execute(sql, p).fetchall(), days[-4]).days) == ['DONE', 'LONG']   # before AWAY came back, and DONE not yet back a year
