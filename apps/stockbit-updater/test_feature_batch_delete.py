"""The batch refresh of Feature 02 and 06 deletes by date (migration 20261227_040, ERRORS M1467), on a scratch PostgreSQL with
the live tables' columns and indexes (UPDATER_TEST_POSTGRES_URL): the rows it leaves equal those of the functions of
20261215_020 in every case, and its delete reads the rows of the changed dates, not every row of the tickers."""
import os
import re
from datetime import date, timedelta
from pathlib import Path

import psycopg
import pytest

URL = os.environ.get('UPDATER_TEST_POSTGRES_URL') or os.environ.get('ORC_TEST_POSTGRES_URL')
MIGRATIONS = Path(__file__).resolve().parents[2] / 'database/migrations'
BEFORE, AFTER = '20261215_020_feature_02_06_batch.sql', '20261227_040_feature_02_06_batch_delete_by_date.sql'
F02, F06 = 'public."Feature_02_Broker_Rolling"', 'public."Feature_06_Foreign_Domestic"'
HELPERS = [('20260913_007_create_feature_02_broker_rolling.sql', 'feature_02_empirical_midrank_percentile'),
           ('20261022_003_create_feature_06_foreign_domestic.sql', 'feature_06_midrank_percentile')]
TABLES = '''
CREATE TABLE public."Feature_02_Broker_Rolling" (
    date date NOT NULL, ticker text NOT NULL, broker text NOT NULL, investor_type text NOT NULL, market_board text NOT NULL,
    broker_classification text, buy_value_1d numeric NOT NULL, sell_value_1d numeric NOT NULL, net_value_1d numeric NOT NULL,
    buy_lots_1d numeric NOT NULL, sell_lots_1d numeric NOT NULL, net_lots_1d numeric NOT NULL, net_value_5d numeric, net_value_20d
    numeric, net_value_60d numeric, net_lots_5d numeric, net_lots_20d numeric, net_lots_60d numeric, buy_days_20d smallint,
    sell_days_20d smallint, active_days_20d smallint, stock_trading_days_20d smallint, buy_day_ratio_20d float8,
    buy_share_active_days_20d float8, buy_days_60d smallint, sell_days_60d smallint, active_days_60d smallint, stock_trading_days_60d
    smallint, buy_day_ratio_60d float8, buy_share_active_days_60d float8, net_value_zscore_20d float8, net_value_zscore_60d float8,
    net_value_percentile_20d float8, net_value_percentile_60d float8, positive_net_value_20d numeric, largest_buy_day_20d numeric,
    largest_buy_day_share_20d float8, calculated_at timestamptz NOT NULL DEFAULT statement_timestamp());
CREATE TABLE public."Feature_05_Foreign_Domestic_Broker_Detail" (
    trade_date date NOT NULL, ticker text NOT NULL, broker text NOT NULL, market_board text NOT NULL, investor_type text NOT NULL,
    buy_value numeric NOT NULL, sell_value numeric NOT NULL, net_value numeric NOT NULL, buy_lots numeric NOT NULL, sell_lots numeric
    NOT NULL, net_lots numeric NOT NULL, buy_freq bigint, sell_freq bigint, source_balance_gap boolean NOT NULL, calculated_at
    timestamptz NOT NULL DEFAULT statement_timestamp());
CREATE TABLE public."Feature_06_Foreign_Domestic" (
    trade_date date NOT NULL, ticker text NOT NULL, market_board text NOT NULL, foreign_buy_1d numeric NOT NULL, foreign_sell_1d
    numeric NOT NULL, foreign_net_1d numeric NOT NULL, domestic_buy_1d numeric NOT NULL, domestic_sell_1d numeric NOT NULL,
    domestic_net_1d numeric NOT NULL, foreign_cumulative_net numeric NOT NULL, domestic_cumulative_net numeric NOT NULL,
    foreign_net_5d numeric, foreign_net_10d numeric, foreign_net_20d numeric, foreign_net_40d numeric, foreign_net_60d numeric,
    domestic_net_5d numeric, domestic_net_10d numeric, domestic_net_20d numeric, domestic_net_60d numeric,
    foreign_net_turnover_ratio_1d float8, foreign_net_turnover_ratio_5d float8, foreign_net_turnover_ratio_20d float8,
    foreign_buy_share_1d float8, foreign_sell_share_1d float8, foreign_buy_days_5d smallint, foreign_buy_days_10d smallint,
    foreign_buy_days_20d smallint, foreign_buy_days_40d smallint, foreign_sell_days_5d smallint, foreign_sell_days_10d smallint,
    foreign_sell_days_20d smallint, foreign_sell_days_40d smallint, foreign_net_zscore_5d_base252d float8,
    foreign_net_zscore_10d_base252d float8, foreign_net_zscore_20d_base252d float8, foreign_net_zscore_40d_base252d float8,
    foreign_net_zscore_60d_base252d float8, foreign_net_percentile_5d_base252d float8, foreign_net_percentile_10d_base252d float8,
    foreign_net_percentile_20d_base252d float8, foreign_net_percentile_40d_base252d float8, foreign_net_percentile_60d_base252d
    float8, foreign_net_zscore_5d_base60d float8, foreign_net_zscore_10d_base60d float8, foreign_net_zscore_20d_base60d float8,
    foreign_net_percentile_5d_base60d float8, foreign_net_percentile_10d_base60d float8, foreign_net_percentile_20d_base60d float8,
    foreign_flow_vs_prev_20d numeric, foreign_flow_vs_prev_40d numeric, foreign_strength_20d float8, foreign_strength_50d float8,
    foreign_strength_momentum_5d float8, foreign_buy_freq_1d bigint, foreign_sell_freq_1d bigint, domestic_buy_freq_1d bigint,
    domestic_sell_freq_1d bigint, foreign_freq_imbalance_1d float8, foreign_freq_imbalance_20d float8, foreign_buy_freq_share_1d
    float8, foreign_sell_freq_share_1d float8, foreign_avg_buy_value_per_freq_1d float8, foreign_avg_sell_value_per_freq_1d float8,
    foreign_buy_sell_ticket_ratio_1d float8, foreign_avg_buy_lots_per_freq_1d float8, foreign_avg_sell_lots_per_freq_1d float8,
    domestic_freq_imbalance_1d float8, domestic_freq_imbalance_20d float8, domestic_buy_freq_share_1d float8,
    domestic_sell_freq_share_1d float8, domestic_avg_buy_value_per_freq_1d float8, domestic_avg_sell_value_per_freq_1d float8,
    domestic_buy_sell_ticket_ratio_1d float8, domestic_avg_buy_lots_per_freq_1d float8, domestic_avg_sell_lots_per_freq_1d float8,
    domestic_buy_freq_share_change_5d_vs_prev20d float8, foreign_buy_freq_share_change_5d_vs_prev20d float8,
    domestic_buy_value_per_freq_change_5d_vs_prev20d float8, foreign_buy_value_per_freq_change_5d_vs_prev20d float8,
    domestic_sell_freq_share_change_5d_vs_prev20d float8, foreign_sell_freq_share_change_5d_vs_prev20d float8,
    domestic_sell_value_per_freq_change_5d_vs_prev20d float8, foreign_sell_value_per_freq_change_5d_vs_prev20d float8,
    foreign_value_freq_sign_mismatch_1d boolean, source_balance_gap boolean NOT NULL, calculated_at timestamptz NOT NULL DEFAULT
    statement_timestamp());
CREATE TABLE public."IDX_Broker_Profile" (
    broker_code varchar(2) NOT NULL, broker_name text NOT NULL, broker_type text NOT NULL, broker_classification text);
CREATE UNIQUE INDEX ON public."Feature_02_Broker_Rolling" (ticker, market_board, broker, investor_type, date);
CREATE INDEX ON public."Feature_02_Broker_Rolling" (date, market_board, ticker);
CREATE UNIQUE INDEX ON public."Feature_05_Foreign_Domestic_Broker_Detail" (ticker, trade_date, broker, investor_type, market_board);
CREATE INDEX ON public."Feature_05_Foreign_Domestic_Broker_Detail" (trade_date);
CREATE UNIQUE INDEX ON public."Feature_06_Foreign_Domestic" (ticker, market_board, trade_date);
CREATE INDEX ON public."Feature_06_Foreign_Domestic" (trade_date, market_board);
INSERT INTO public."IDX_Broker_Profile" VALUES ('AA', 'A', 'Foreign', 'Foreign'), ('BB', 'B', 'Domestic', 'Local');
'''
DAYS, TICKERS = 340, ['AAAA', 'BBBB', 'CCCC', 'DDDD', 'EEEE', 'FFFF']
D0 = date(2025, 1, 1)
LAST = D0 + timedelta(days=DAYS - 1)
# every ticker on every date, four brokers of two investor types; FFFF is listed on the last five dates only
ROWS = f'''INSERT INTO public."Feature_05_Foreign_Domestic_Broker_Detail" (trade_date, ticker, broker, market_board, investor_type, buy_value,
    sell_value, net_value, buy_lots, sell_lots, net_lots, buy_freq, sell_freq, source_balance_gap)
  SELECT d, t, b, 'Regular', i, v, w, v - w, v / 10, w / 10, v / 10 - w / 10, 3, 4, false FROM (
    SELECT DATE '{D0}' + n AS d, t, b, i, (hashtext(t || b || i || n) & 1023) * 10::numeric AS v, (hashtext(n || i || b || t) & 1023) * 10::numeric AS w
    FROM generate_series(0, {DAYS - 1}) n, unnest(%s::text[]) t, unnest(ARRAY['AA', 'BB', 'CC', 'DD']) b, unnest(ARRAY['Foreign', 'Domestic']) i
    WHERE t <> 'FFFF' OR n >= {DAYS - 5}) x'''


def functions(name):
    """The CREATE FUNCTION statements of a migration."""
    return re.findall(r'^CREATE (?:OR REPLACE )?FUNCTION .*?^\$function\$;', (MIGRATIONS / name).read_text(), re.S | re.M)


@pytest.fixture()
def db():
    if not URL:
        pytest.skip('UPDATER_TEST_POSTGRES_URL is not set')
    with psycopg.connect(URL, autocommit=True) as c:
        names = ', '.join(re.findall(r'CREATE TABLE (public\."[^"]+")', TABLES))
        c.execute(f'DROP TABLE IF EXISTS {names} CASCADE')
        c.execute('SET check_function_bodies = off')
        for statement in [TABLES] + [f.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION', 1) for f in functions(BEFORE)]:
            c.execute(statement)
        for name, definition in HELPERS:
            text = (MIGRATIONS / name).read_text()
            c.execute(re.search(r'CREATE (?:OR REPLACE )?FUNCTION public\.' + definition + r'\(.*?AS (\$\w*\$).*?\1[^;]*;', text, re.S)[0]
                      .replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION', 1))
        c.execute(ROWS, (TICKERS,))
        yield c
        c.execute(f'DROP TABLE IF EXISTS {names} CASCADE')


def refresh(c, pairs):
    t, d = [p[0] for p in pairs], [p[1] for p in pairs]
    return [c.execute(f'SELECT public.refresh_feature_{n}_batch(%s::text[], %s::date[])', (t, d)).fetchone()[0] for n in ('02', '06')]


def rows(c):
    out = []
    for t in (F02, F06):
        names = [d.name for d in c.execute(f'SELECT * FROM {t} LIMIT 0').description if d.name != 'calculated_at']
        out.append(sorted(c.execute(f'SELECT {", ".join(names)} FROM {t}').fetchall(), key=str))
    return out


def damage(c):
    """Rows a refresh must put right: a changed figure, a row the source no longer has, a row that is missing."""
    for t, d in ((F02, 'date'), (F06, 'trade_date')):
        c.execute(f"DELETE FROM {t} WHERE ticker = 'BBBB' AND {d} = %s", (LAST,))
        c.execute(f"UPDATE {t} SET ticker = 'CCCC', market_board = 'Cash' WHERE ticker = 'EEEE' AND {d} = %s", (LAST - timedelta(days=1),))


CASES = {
    'one date': [(t, LAST) for t in TICKERS],
    'a date of its own each': [(t, LAST - timedelta(days=i * 3)) for i, t in enumerate(TICKERS)],
    'whole history': [(t, None) for t in TICKERS],
    'both kinds': [('AAAA', None), ('BBBB', LAST), ('CCCC', LAST - timedelta(days=2)), ('FFFF', None)],
    'a stock without rows': [('ZZZZ', LAST), ('AAAA', LAST - timedelta(days=1))],
}


@pytest.mark.parametrize('case', CASES)
def test_the_rows_equal_those_of_the_functions_before(db, case):
    got = []
    for name in (BEFORE, AFTER):
        for f in functions(name):
            if '_batch(' in f:
                db.execute(f.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION', 1))
        db.execute(f'TRUNCATE {F02}, {F06}')
        refresh(db, CASES['whole history'])
        damage(db)
        got.append((refresh(db, CASES[case]), rows(db)))
    assert got[0] == got[1] and got[0][0][0] > 0


def test_the_delete_reads_the_changed_dates_only(db):
    for f in functions(AFTER):
        db.execute(f)
    refresh(db, CASES['whole history'])
    db.execute(f'ANALYZE {F02}')
    source = (MIGRATIONS / AFTER).read_text()
    delete = re.search(r'DELETE FROM public."Feature_02_Broker_Rolling" AS r\s+USING [^;]*v_first;', source)[0].rstrip(';')
    delete = delete.replace('p_tickers, p_from)', f"ARRAY{TICKERS}, array_fill('{LAST}'::date, ARRAY[6]))", 1).replace('v_first', f"'{LAST}'::date")
    with db.transaction():
        plan = db.execute('EXPLAIN (ANALYZE, FORMAT JSON) ' + delete).fetchone()[0]
        raise_back = psycopg.Rollback()

        def read(node):
            own = (node.get('Actual Rows', 0) + node.get('Rows Removed by Filter', 0) + node.get('Rows Removed by Join Filter', 0)) * node.get('Actual Loops', 1)
            return max([own] + [read(n) for n in node.get('Plans', [])])
        # 48 rows of the date (6 stocks x 4 brokers x 2 types); the bound of 20261215_020 read all 13,640
        assert read(plan[0]['Plan']) <= 100, plan
        raise raise_back
