"""EXEC-MCAP check C-01 (ERRORS M717): a publication's stamp covers the database functions it names and every public
function they call, so a change inside a wrapped function (stock_market_cap behind overview_stock_size and
feature_08_weight) rebuilds the carried files. The SQL part runs on a throwaway Postgres (PUBLISHER_TEST_POSTGRES_URL;
skipped without it, CI sets it), on functions made for the test, not on the ones that found the gap."""
import os
import re
import uuid

import pytest

import broker_pnl
import fnstamp
import leaderboard
import overview
import sector


def test_names_are_checked():
    for bad in ([], ['Overview'], ['x; DROP TABLE t'], ["a'b"]):
        with pytest.raises(ValueError):
            fnstamp.closure_sql(bad)
    assert fnstamp.closure_sql(['b', 'a', 'a']) == fnstamp.closure_sql(['a', 'b'])


def test_every_function_stamp_of_the_publisher_is_a_closure():
    """No module fingerprints a function by its own body alone (md5(prosrc) of one named function): every place goes
    through fnstamp, so a function a stamp names may become a wrapper without the stamp missing what it calls."""
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    for name in os.listdir(here):
        if name.endswith('.py') and name != 'fnstamp.py':
            text = open(os.path.join(here, name)).read()
            assert not re.search(r'md5\(\s*p?\.?prosrc\s*\)', text), f'{name} fingerprints a function body without fnstamp'
    assert fnstamp.closure_sql(['overview_stock_size']) in overview.SIZE_FN_SQL
    assert fnstamp.closure_sql(['overview_stock_size']) in overview.STAMP_SQL
    assert sector.WEIGHT_FN_SQL == 'SELECT ' + fnstamp.closure_sql(['feature_08_weight', 'overview_stock_size'])
    assert sector.TRADED_FN_SQL == 'SELECT ' + fnstamp.closure_sql(['stock_traded_value_20d'])
    assert fnstamp.closure_sql(['stock_traded_value_20d']) in leaderboard.STAMP_SQL
    assert fnstamp.closure_sql(broker_pnl.FUNCTIONS) in broker_pnl.STAMP_SQL


def test_the_recent_sessions_fingerprint_reads_market_cap():
    """the tile sizes and the sector weights come from market_cap: a late or corrected value of a recent date counts"""
    assert 'market_cap' in overview.FP_PRICE_SQL


psycopg = pytest.importorskip('psycopg') if os.environ.get('PUBLISHER_TEST_POSTGRES_URL') else None
URL = os.environ.get('PUBLISHER_TEST_POSTGRES_URL')
sql_only = pytest.mark.skipif(not URL, reason='PUBLISHER_TEST_POSTGRES_URL is not set (a throwaway Postgres)')


@pytest.fixture(scope='module')
def db():
    name = 'fnstamp_' + uuid.uuid4().hex[:10]
    with psycopg.connect(URL, autocommit=True) as admin:
        admin.execute(f'CREATE DATABASE {name}')
    url = re.sub(r'/[^/?]*(\?|$)', f'/{name}\\1', URL, count=1) if re.search(r'//[^/]+/', URL) else URL + '/' + name
    conn = psycopg.connect(url, autocommit=True)
    yield conn
    conn.close()
    with psycopg.connect(URL, autocommit=True) as admin:
        admin.execute(f'DROP DATABASE {name} WITH (FORCE)')


def define(conn, sql):
    conn.execute(sql)


def stamp(conn, names):
    return conn.execute('SELECT ' + fnstamp.closure_sql(names)).fetchone()[0]


def members(conn, names):
    return [r[0] for r in conn.execute(fnstamp.closure_names_sql(names)).fetchall()]


@sql_only
def test_a_change_in_a_called_function_changes_the_stamp(db):
    define(db, 'CREATE FUNCTION public.depth_two(d date) RETURNS int LANGUAGE sql AS $$ SELECT 2 $$')
    define(db, 'CREATE FUNCTION public.depth_one(d date) RETURNS int LANGUAGE sql AS $$ SELECT public.depth_two(d) + 1 $$')
    # plpgsql, unqualified call with a space before the parenthesis
    define(db, 'CREATE FUNCTION public.top_level(d date) RETURNS int LANGUAGE plpgsql AS $$ BEGIN '
               'RETURN depth_one (d) * 10; END $$')
    define(db, 'CREATE FUNCTION public.unrelated(d date) RETURNS int LANGUAGE sql AS $$ SELECT 7 $$')
    define(db, 'CREATE FUNCTION public.depth_one_more(d date) RETURNS int LANGUAGE sql AS $$ SELECT 9 $$')
    assert members(db, ['top_level']) == ['public.depth_one(d date)', 'public.depth_two(d date)', 'public.top_level(d date)']
    before = stamp(db, ['top_level'])
    define(db, 'CREATE OR REPLACE FUNCTION public.unrelated(d date) RETURNS int LANGUAGE sql AS $$ SELECT 8 $$')
    define(db, 'CREATE OR REPLACE FUNCTION public.depth_one_more(d date) RETURNS int LANGUAGE sql AS $$ SELECT 10 $$')
    assert stamp(db, ['top_level']) == before            # a function no body calls (nor one whose name only starts alike)
    define(db, 'CREATE OR REPLACE FUNCTION public.depth_two(d date) RETURNS int LANGUAGE sql AS $$ SELECT 3 $$')
    assert stamp(db, ['top_level']) != before            # two calls down
    # a function that calls itself ends, and a name nobody defines gives the empty stamp, not an error
    define(db, 'CREATE FUNCTION public.again(n int) RETURNS int LANGUAGE sql AS $$ SELECT CASE WHEN n > 0 THEN public.again(n - 1) ELSE 0 END $$')
    assert members(db, ['again']) == ['public.again(n integer)']
    assert stamp(db, ['nobody_defines_this']) == db.execute("SELECT md5('')").fetchone()[0]
    # the publisher's login reads with search_path pg_catalog: the same closure and the same stamp (R3-N1)
    same = stamp(db, ['top_level'])
    db.execute('SET search_path = pg_catalog')
    try:
        assert members(db, ['top_level']) == ['public.depth_one(d date)', 'public.depth_two(d date)', 'public.top_level(d date)']
        assert stamp(db, ['top_level']) == same
    finally:
        db.execute('RESET search_path')
    # a quoted call and a BEGIN ATOMIC body (its calls in pg_depend, its text not in prosrc) are followed too (R3-N2)
    define(db, 'CREATE FUNCTION public.inner_q(d date) RETURNS int LANGUAGE sql AS $$ SELECT 4 $$')
    define(db, 'CREATE FUNCTION public.outer_q(d date) RETURNS int LANGUAGE sql AS $$ SELECT public."inner_q"(d) $$')
    define(db, 'CREATE FUNCTION public.inner_a(d date) RETURNS int LANGUAGE sql RETURN 5')
    define(db, 'CREATE FUNCTION public.outer_a(d date) RETURNS int LANGUAGE sql BEGIN ATOMIC SELECT public.inner_a(d) + 1; END')
    assert members(db, ['outer_q']) == ['public.inner_q(d date)', 'public.outer_q(d date)']
    assert members(db, ['outer_a']) == ['public.inner_a(d date)', 'public.outer_a(d date)']
    before = stamp(db, ['outer_a'])
    define(db, 'CREATE OR REPLACE FUNCTION public.inner_a(d date) RETURNS int LANGUAGE sql RETURN 6')
    assert stamp(db, ['outer_a']) != before
