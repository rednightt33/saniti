"""ERRORS M1661 (UD1018): publisher.INTRADAY_CHANGES_SQL on a throwaway Postgres (PUBLISHER_TEST_POSTGRES_URL; skipped without it, CI sets
it), with two connections: which change records come back is PostgreSQL's own snapshot's to say, so it is tried on PostgreSQL."""
import datetime as dt
import os
import re
import uuid
from pathlib import Path

import pytest

import publisher as pub

psycopg = pytest.importorskip('psycopg')
URL = os.environ.get('PUBLISHER_TEST_POSTGRES_URL')
pytestmark = pytest.mark.skipif(not URL, reason='PUBLISHER_TEST_POSTGRES_URL is not set (a throwaway Postgres)')
MIGRATION = (Path(__file__).resolve().parents[3] / 'database/migrations/20261101_001_intraday_publish.sql').read_text()
BAR = dt.datetime(2026, 12, 28, 2, 0, tzinfo=dt.timezone.utc)


@pytest.fixture()
def two():
    name = 'changes_' + uuid.uuid4().hex[:10]
    with psycopg.connect(URL, autocommit=True) as admin:
        admin.execute(f'CREATE DATABASE {name}')
    url = re.sub(r'/[^/?]*(\?|$)', f'/{name}\\1', URL, count=1) if re.search(r'//[^/]+/', URL) else URL + '/' + name
    publisher, loader = psycopg.connect(url, autocommit=True), psycopg.connect(url, autocommit=False)
    publisher.execute(re.search(r'CREATE TABLE IF NOT EXISTS public\.intraday_publish_change \(.*?\n\);', MIGRATION, re.S).group(0))
    yield publisher, loader
    publisher.close(), loader.close()
    with psycopg.connect(URL, autocommit=True) as admin:
        admin.execute(f'DROP DATABASE {name} WITH (FORCE)')


def write(conn, ticker, tf='5m'):
    conn.execute('INSERT INTO public.intraday_publish_change AS p (ticker, timeframe, changed_from) VALUES (%s, %s, %s) '
                 'ON CONFLICT (ticker, timeframe) DO UPDATE SET changed_at = statement_timestamp()', (ticker, tf, BAR))


def read(conn, seen, snapshot):
    """As intraday_plan does it: what is committed now, then the records. -> (tickers, the newest record seen, the snapshot to keep)"""
    now, snap = conn.execute(pub.DB_NOW_SQL).fetchone()
    rows = conn.execute(pub.INTRADAY_CHANGES_SQL, {'seen': seen, 'from': seen - pub.INTRADAY_CHANGE_OVERLAP, 'snapshot': snapshot}).fetchall()
    return sorted(t for t, *_ in rows), max([seen, *(r[3] for r in rows)]), snap


def test_a_record_comes_back_once_and_one_that_committed_late_still_comes(two):
    publisher, loader = two
    start = publisher.execute(pub.DB_NOW_SQL).fetchone()[0] - dt.timedelta(hours=1)
    write(loader, 'LATE')                                          # its statement runs now, its commit comes later
    write(publisher, 'A'), write(publisher, 'B')
    got, seen, snap = read(publisher, start, None)
    assert got == ['A', 'B']
    assert read(publisher, seen, snap)[0] == [], 'what was published is not read again'
    assert read(publisher, seen, None)[0] == ['A', 'B'], 'without a snapshot the records of the overlap, as before'
    loader.commit()
    got, seen, after = read(publisher, seen, snap)
    assert got == ['LATE'], 'its time is before the newest one seen, its commit after that run'
    assert read(publisher, seen, after)[0] == []
    write(publisher, 'A')
    assert read(publisher, seen, after)[0] == ['A'], 'written again'
    # a record of long ago is not looked at, whatever the snapshot says
    assert read(publisher, seen + pub.INTRADAY_CHANGE_OVERLAP + dt.timedelta(hours=1), snap)[0] == []


def test_the_row_s_number_is_put_on_the_snapshot_s_count(two):
    """32 bits against 64: after 4 billion transactions the row's number starts again from 3."""
    whole = re.search(r'\((now\.n - .+?)\)::text::xid8', pub.INTRADAY_CHANGES_SQL).group(1).replace('intraday_publish_change.xmin::text::bigint', 'x').replace('now.n', 'n')
    for now, row, full in ((1000, 990, 990), (2 ** 32 + 10, 5, 2 ** 32 + 5), (2 ** 32 + 10, 2 ** 32 - 6, 2 ** 32 - 6), (3 * 2 ** 32 + 7, 7, 3 * 2 ** 32 + 7)):
        assert two[0].execute(f'SELECT {whole} FROM (SELECT %s::bigint AS n, %s::bigint AS x) q', (now, row)).fetchone()[0] == full


def test_a_series_is_published_from_the_bar_that_really_changed_since_the_last_run(two):
    """ERRORS M1675: the record's first bar never moves forward, so every load day read and encoded the whole history of every series again."""
    publisher, loader = two
    publisher.execute('CREATE TABLE public.price_stock_idx_intraday (ticker text, timeframe text, bar_time timestamptz, close numeric, PRIMARY KEY (ticker, timeframe, bar_time))')
    bars = lambda conn, ticker, *hours: [conn.execute('INSERT INTO public.price_stock_idx_intraday VALUES (%s, %s, %s, 1) ON CONFLICT (ticker, timeframe, bar_time) DO UPDATE SET close = price_stock_idx_intraday.close + 1',
                                                      (ticker, '5m', BAR + dt.timedelta(hours=h))) for h in hours]
    bars(publisher, 'A', *range(300)), bars(publisher, 'B', *range(300)), bars(loader, 'LATE', 5)
    _, snap = publisher.execute(pub.DB_NOW_SQL).fetchone()
    bars(publisher, 'A', 300, 301), bars(publisher, 'B', 120, 300), loader.commit()
    p = pub.Publisher.__new__(pub.Publisher)
    p.conn = publisher
    todo = [(t, '5m', BAR) for t in ('A', 'B', 'LATE', 'NONE')]
    hour = lambda h: BAR + dt.timedelta(hours=h)
    # a new bar, an old bar that was corrected, one whose transaction ended after the last run looked, and nothing new: as recorded
    assert p.first_changed(todo, snap) == [('A', '5m', hour(300)), ('B', '5m', hour(120)), ('LATE', '5m', hour(5)), ('NONE', '5m', BAR)]
    assert p.first_changed(todo, None) == todo, 'the last run left no snapshot'
    assert p.first_changed(todo, 'not a snapshot') == todo, 'it cannot be asked: every bar since the recorded one, as before'
