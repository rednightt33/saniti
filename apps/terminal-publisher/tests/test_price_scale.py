"""ERRORS M1502, UD672: price_scale.py, which daily candle carries a corporate action twice (made-up figures)."""
from __future__ import annotations

import datetime as dt
import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import price_scale as S  # noqa: E402

URL = os.environ.get('PUBLISHER_TEST_POSTGRES_URL')


def days(*ratios, price=None):
    """One day per ratio of volume over lots; the price carries the same adjustment unless given."""
    return [(f'2026-06-{i + 1:02d}', r, (price or {}).get(i, 1 / r)) for i, r in enumerate(ratios)]


def test_a_day_that_carries_the_action_twice_stands_apart_from_both_sides():
    assert S.twice(days(2, 2, 2, 4, 2, 2, 1, 1)) == [('2026-06-04', 2.0)]
    assert S.twice(days(1.3, 1.3, 1.69, 1, 1)) == [('2026-06-03', 1.3)]                                   # the last session before the ex date
    assert [d for d, _ in S.twice(days(1.14, 1.14, 1.2996, 1.2996, 1.14, 1.14))] == ['2026-06-03', '2026-06-04']   # two sessions


def test_what_is_no_second_adjustment():
    assert S.twice(days(2, 2, 2, 1, 1, 1)) == []                                                          # an ex date
    assert S.twice(days(1, 1, 1.05, 1, 1)) == []                                                          # no action to carry twice
    assert S.twice(days(2, 2, 1.8, 2, 2, price={2: 0.5})) == []                                           # volume missing, the price right
    assert S.twice(days(1.2, 3.1, 1.7, 9.4, 1.1, 2.2)) == []                                              # the call-auction board: no steady ratio
    assert S.twice(days(2, 2, 2, 4)) == []                                                                # its other side is not there yet


def test_a_candle_of_the_last_sessions_of_a_year_is_judged_in_the_next():
    """ERRORS M1593: an ex date of early January; the sessions after the candle come when only the new year's prices change."""
    dates = ['2026-12-22', '2026-12-23', '2026-12-28', '2026-12-29', '2026-12-30', '2027-01-04', '2027-01-05']
    rows = [('PUDP', d, k, 1 / k) for d, k in zip(dates, (2, 2, 2, 2, 4, 1, 1))]
    assert S.check(lambda *_: rows, {'PUDP': S.first_day(2027)}) == [{'ticker': 'PUDP', 'date': '2026-12-30', 'factor': 2.0}]
    assert S.check(lambda *_: rows, {'PUDP': '2027-01-01'}) == []                                         # what the run asked before


@pytest.mark.skipif(not URL, reason='PUBLISHER_TEST_POSTGRES_URL is not set (a throwaway Postgres)')
def test_the_statement_and_the_check():
    import psycopg
    with psycopg.connect(URL, autocommit=True) as c, c.transaction(force_rollback=True):
        c.execute('DROP TABLE IF EXISTS public."Price_Stock_Indonesia_IDX", public."IDX_Stock_Flow_Daily" CASCADE')
        c.execute('CREATE TABLE public."Price_Stock_Indonesia_IDX" (ticker text, date date, timeframe text, is_final boolean, open numeric, high numeric, low numeric, close numeric, volume numeric)')
        c.execute('CREATE TABLE public."IDX_Stock_Flow_Daily" (ticker text, trade_date date, market_board text, buy_value numeric, sell_value numeric, buy_lots numeric, sell_lots numeric)')
        for ticker, odd in (('PUDP', 3), ('FINE', None)):
            for i in range(8):
                day, k = dt.date(2026, 6, 1) + dt.timedelta(days=i), 4 if i == odd else 2
                c.execute('INSERT INTO public."IDX_Stock_Flow_Daily" VALUES (%s, %s, \'Regular\', 2400000, 1600000, 60, 40)', (ticker, day))      # 100 lots at 400
                c.execute('INSERT INTO public."Price_Stock_Indonesia_IDX" VALUES (%s, %s, \'Daily\', true, %s, %s, %s, %s, %s)', (ticker, day, *[400 / k] * 4, 10000 * k))
        run = lambda sql, params: c.execute(sql, params).fetchall()   # noqa: E731
        assert S.check(run, {'PUDP': '2026-06-01', 'FINE': '2026-01-01'}) == [{'ticker': 'PUDP', 'date': '2026-06-04', 'factor': 2.0}]
        assert S.check(run, {'PUDP': '2026-06-05'}) == [] and S.check(run, {}) == []
