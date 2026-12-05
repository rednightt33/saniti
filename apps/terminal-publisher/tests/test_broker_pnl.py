"""EXEC-BROKER-PNL P2/P3: the Broker P&L page's files (broker_pnl.py), from fakes that answer its statements, and through
the publisher (the refresh call with the run's broker basis, the family's index, terminal-api's reading). The SQL itself
(the walk against the prototype's compute(), the refresh, the grants) is rehearsed on PostgreSQL:
verification/broker_pnl/db/rehearsal/rehearse.py."""
from __future__ import annotations

import datetime as dt
import gzip
import importlib.util
import json
import re
import sys
from contextlib import contextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import broker_pnl as B  # noqa: E402
import publisher as pub  # noqa: E402
from test_publisher import BROKERS, PRICES, TODAY, UNIVERSE, FakeBucket, FakeConn, Result, no_wait, offline  # noqa: E402,F401

ROOT = Path(__file__).resolve().parents[3]
AS_OF = '2026-11-09'
PERIOD_FROM = {'20D': '2026-10-13', '1M': '2026-10-12', '3M': '2026-08-11', '6M': '2026-05-06', 'YTD': '2026-01-02'}
SESSIONS = {'20D': 20, '1M': 21, '3M': 63, '6M': 126, 'YTD': 204}
# Feature_09_Broker_Stock rows in STOCK_COLUMNS order (ticker, investor_key, show_key, corr, up_share, net_value,
# traded_value, price_change, last_close, n_uw, n_pf, uw_loss, uw_cost, pf_gain, pf_cost, realized, nearest_cost, loss_d,
# loss_f, gain_d, gain_f, held_lots, held_cost, unrealized, group_net_lots, sides)
STOCK_ROW = ('BBCA', 'all', 'all', 0.10801234567, 0.66666666666, 19077473828.4, 70420236876000.2, -0.164705882352, 5325.0,
             40, 84, -341627195974.4, 1.0e13, 19077473828.6, 2.0e13, -966503755815.2, 5747.2012, -53205294323.3,
             -288421901651.1, 1.0, 2.0, 1234567.12345, 6.0e10 + 0.123, -174349805004.5, 98765.4321, 134)
UNDERWATER_ONLY = ('BBCA', 'F', 'uw', None, float('nan'), 1.0, 70420236876000.0, None, 5325.0, 15, 24, -2.0, 4.0, 0.0, 0.0,
                   0.0, None, 0.0, -2.0, 0.0, 0.0, 1.0, 4.0, -2.0, 1.0, 46)
# Feature_09_Broker_Position rows in SIDE_COLUMNS order
SIDE_ROW = ('2026-01-02', 'BBCA', 'YU', 'F', 6047765.0, 5747.2049991, 7000000.25, 4.1e12, 952235.0, 5.5e11, 1.5, 1.0, 2.0,
            3.0, 4.0, 3.55e12, 5325.0, 'uw', 'dipadd', -255339215114.4)
BASIS = [['ABCD', '2026-07-09', 'RIGHT_ISSUE', 1.25, 'terms', '2026-07-30'],
         ['EFGH', '2026-10-30', 'BONUS_SHARE', 1.0, 'pending', None]]


def terminal_api_bucket():
    spec = importlib.util.spec_from_file_location('terminal_api_bucket', ROOT / 'apps/terminal-api/app/bucket.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class PnlConn(FakeConn):
    """FakeConn plus the Broker P&L statements: the tables of migration 20261206_001 after a refresh of AS_OF."""

    def __init__(self, *a, **kw):
        super().__init__(*a, **kw)
        self.tables, self.round, self.price_sum, self.refreshes = True, '2026-11-09 12:31:00+00', '123.0', []
        self.since = []                                  # BASIS_SINCE_SQL answers (tickers)

    def _rows(self, sql, params):
        answers = {
            B.PROBE_SQL: lambda: [(self.tables,)],
            B.BROKER_DATE_SQL: lambda: [(AS_OF,)],
            B.UNIVERSE_SQL: lambda: [('ABCD',), ('EFGH',), ('BBCA',), ('HNDB',)],
            B.STAMP_SQL: lambda: [(self.round, 'universe-md5', 'functions-md5')],
            B.PRICE_STAMP_SQL: lambda: [(361574, self.price_sum, '2026-12-04 10:00:00+00')],
            B.REFRESH_SQL: lambda: self.refreshes.append(params) or [
                (k, PERIOD_FROM[k], SESSIONS[k], 40000, 30000, 840, 7500, 1000) for k in B.PERIODS],
            B.AS_OF_SQL: lambda: [(AS_OF, '2026-12-05 15:30:00+00')],
            B.PERIODS_SQL: lambda: [(k, PERIOD_FROM[k], SESSIONS[k], 849, 54349, 39259) for k in reversed(B.PERIODS)],
            B.APPLIED_SQL: lambda: [tuple(r) for r in BASIS],
            B.PRICES_THROUGH_SQL: lambda: [('2026-12-04',)],
            B.SESSIONS_SQL: lambda: [('2025-01-02',), ('2026-11-06',), (AS_OF,)],
            B.STOCKS_SQL: lambda: [('BBCA', 'Bank Central Asia Tbk', 'Financials', 'Banks'),
                                   ('PLIN', 'Plaza Indonesia Realty Tbk', 'Undefined', 'Undefined')],
            B.BROKERS_SQL: lambda: [('AK',), ('YU',)],
            B.STOCK_ROWS_SQL: lambda: [STOCK_ROW, UNDERWATER_ONLY],
            B.SIDE_ROWS_SQL: lambda: [SIDE_ROW],
            pub.BASIS_SINCE_SQL: lambda: [(t,) for t in self.since],
        }
        if sql in answers:
            return answers[sql]()
        return super()._rows(sql, params)


def files_by_name():
    return {name: (doc, rows, as_of) for name, doc, rows, as_of in B.build(lambda sql, params: PnlConn(PRICES, BROKERS, UNIVERSE).execute(sql, params).fetchall())}


def test_the_files_are_the_meta_and_a_stocks_and_sides_file_per_period():
    f = files_by_name()
    assert sorted(f) == sorted(['broker_pnl-meta'] + [f'broker_pnl-{kind}-{k.lower()}' for k in B.PERIODS for kind in ('stocks', 'sides')])
    reader = terminal_api_bucket()
    for name, (_, _, as_of) in f.items():
        assert B.NAME.fullmatch(name) and reader.XSECTION_NAME.fullmatch(name), name       # terminal-api's name rule
        assert as_of == AS_OF


def test_meta_names_the_broker_date_the_periods_in_order_the_stocks_and_the_applied_basis():
    meta, rows, _ = files_by_name()['broker_pnl-meta']
    assert meta['schema_version'] == 1 and meta['as_of'] == AS_OF and meta['prices_through'] == '2026-12-04'
    assert [p['key'] for p in meta['periods']] == list(B.PERIODS)            # preset order, whatever the table's
    assert meta['periods'][2] == {'key': '3M', 'from': '2026-08-11', 'sessions': 63, 'stocks': 849, 'sides': 54349,
                                  'holding': 39259}
    assert meta['sessions'] == ['2025-01-02', '2026-11-06', AS_OF]
    # a common stock without a sector shows as Other, its industry as none (the Overview's and Sector's rule)
    assert meta['stocks'] == [{'t': 'BBCA', 'name': 'Bank Central Asia Tbk', 'sector': 'Financials', 'industry': 'Banks'},
                              {'t': 'PLIN', 'name': 'Plaza Indonesia Realty Tbk', 'sector': 'Other', 'industry': None}]
    assert rows == 2 and meta['brokers'] == ['AK', 'YU']
    assert meta['basis'] == {'columns': ['t', 'ex', 'type', 'factor', 'status', 'decided'], 'rows': BASIS}
    # BP-SVC: every digit of the factor the walk applied (the broker-pnl-worker multiplies the lots by it)
    assert B.num(1 / 15, None) == 1 / 15 and B.num(1 / 15, 10) != 1 / 15 and B.num(float('nan'), None) is None
    assert len(meta['notes']) == 4 and all(isinstance(n, str) for n in meta['notes'])        # the page's string[]
    assert '2026-12-04' in meta['notes'][2] and meta['notes'][3].startswith('1 corporate action')


def test_a_stocks_file_is_columnar_and_rounded_rupiah_prices_ratios():
    doc, rows, _ = files_by_name()['broker_pnl-stocks-3m']
    assert doc['period'] == '3M' and doc['from'] == '2026-08-11' and doc['sessions'] == 63 and rows == 2
    assert doc['schema_version'] == 1
    # the page's columns (CONTRACT section 3), in its order; `sides` after them
    assert doc['columns'] == ['ticker', 'investor_key', 'show_key', 'corr', 'up_share', 'net_value', 'traded_value',
                              'price_change', 'last_close', 'n_uw', 'n_pf', 'uw_loss', 'uw_cost', 'pf_gain', 'pf_cost',
                              'realized', 'nearest_cost', 'loss_d', 'loss_f', 'gain_d', 'gain_f', 'held_lots', 'held_cost',
                              'unrealized', 'group_net_lots', 'sides']
    r = dict(zip(doc['columns'], doc['rows'][0]))
    assert r['uw_loss'] == -341627195974 and isinstance(r['uw_loss'], int)            # rupiah: 0 decimals
    assert r['nearest_cost'] == 5747.2 and r['last_close'] == 5325.0                   # prices: 2
    assert r['up_share'] == 0.666667 and r['corr'] == 0.108012 and r['price_change'] == -0.164706   # ratios: 6
    assert r['held_lots'] == 1234567.1235 and r['group_net_lots'] == 98765.4321       # lots: 4 (the basis factor)
    assert r['sides'] == 134 and r['investor_key'] == 'all' and r['show_key'] == 'all' and r['ticker'] == 'BBCA'
    assert r['held_cost'] == 60000000000.12                                           # lots x Rp per share: 2
    u = dict(zip(doc['columns'], doc['rows'][1]))
    assert u['up_share'] is None and u['corr'] is None and u['nearest_cost'] is None  # NaN and NULL: null, valid JSON
    json.dumps(doc, allow_nan=False)
    assert set(doc['means']) >= {'investor_key', 'show_key', 'uw_loss', 'held_cost', 'corr'}


def test_a_sides_file_holds_the_walk_without_its_daily_values():
    doc, rows, _ = files_by_name()['broker_pnl-sides-ytd']
    assert doc['period'] == 'YTD' and rows == 1
    assert doc['columns'] == ['period_start', 'ticker', 'broker', 'investor_type', 'inv_lots', 'avg_cost', 'buy_lots',
                              'buy_value', 'sell_lots', 'sell_value', 'realized_value', 'dip_buy', 'dip_sell', 'rally_buy',
                              'rally_sell', 'net_value', 'last_close', 'status', 'behaviour', 'unrealized_value']
    assert doc['rows'][0] == ['2026-01-02', 'BBCA', 'YU', 'F', 6047765.0, 5747.204999, 7000000.25, 4100000000000, 952235.0,
                              550000000000, 2, 1, 2, 3, 4, 3550000000000, 5325.0, 'uw', 'dipadd', -255339215114]
    assert 'day_index' not in doc['columns'] and 'day_net_value' not in doc['columns']


def test_no_refresh_yet_gives_no_file():
    assert B.build(lambda sql, params: [(None, None)] if sql == B.AS_OF_SQL else []) == []


def test_the_stamp_moves_with_the_broker_date_a_round_the_prices_the_basis_and_the_code():
    conn = PnlConn(PRICES, BROKERS, UNIVERSE)
    s = B.stamp(conn, BASIS)
    assert s[0] == AS_OF and s[1] == conn.round and s[3:5] == ['universe-md5', 'functions-md5'] and s[-1] == B.CODE
    assert B.stamp(conn, BASIS) == s
    assert B.stamp(conn, BASIS[:1]) != s                                       # a basis decision
    conn.round = '2026-11-10 12:31:00+00'
    assert B.stamp(conn, BASIS) != s                                           # a broker round rewrote older dates
    conn.round = s[1]
    conn.price_sum = '124.0'
    assert B.stamp(conn, BASIS) != s                                           # a price history pulled again
    assert B.stamp(type('C', (), {'execute': lambda self, sql, p=None: Result([(None,)])})(), BASIS) == [None, B.CODE]


class TxConn:
    """A connection with transactions: records every statement and the transaction it ran in."""
    def __init__(self):
        self.log, self.tx = [], 0

    @contextmanager
    def transaction(self):
        self.tx += 1
        self.log.append(('BEGIN', self.tx))
        yield
        self.log.append(('COMMIT', self.tx))

    def execute(self, sql, params=None):
        self.log.append((sql, params))
        return Result([('20D', PERIOD_FROM['20D'], 20, 1, 1, 1, 9, 5)] if sql == B.REFRESH_SQL else [(None, None)] if sql == B.AS_OF_SQL else [])


def test_the_refresh_runs_in_a_read_write_transaction_with_its_limits_and_the_basis_as_json():
    conn = TxConn()
    counts = B.refresh(conn, AS_OF, BASIS)
    assert counts == [('20D', PERIOD_FROM['20D'], 20, 1, 1, 1, 9, 5)]
    sqls = [x[0] for x in conn.log]
    assert sqls[0] == 'BEGIN' and sqls[1] == 'SET TRANSACTION READ WRITE'         # the login defaults to read-only
    assert f"SET LOCAL statement_timeout = '{B.REFRESH_TIMEOUT}'" in sqls and sqls[-1] == 'COMMIT'
    as_of, basis = conn.log[sqls.index(B.REFRESH_SQL)][1]
    assert as_of == AS_OF and json.loads(basis) == [
        {'ticker': 'ABCD', 'ex': '2026-07-09', 'type': 'RIGHT_ISSUE', 'factor': 1.25, 'status': 'terms', 'decided': '2026-07-30'},
        {'ticker': 'EFGH', 'ex': '2026-10-30', 'type': 'BONUS_SHARE', 'factor': 1.0, 'status': 'pending', 'decided': None}]
    assert 'refresh_feature_09' in B.REFRESH_SQL and 'public.' in B.REFRESH_SQL


def test_the_files_are_read_in_one_read_only_snapshot_after_the_refresh():
    conn = TxConn()
    B.read_files(conn)
    assert conn.log[:2] == [('BEGIN', 1), ('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY', None)]
    assert conn.log[-1] == ('COMMIT', 1)


def test_every_statement_names_its_schema():
    """terminal_publisher_login's search_path is pg_catalog: every relation and function is public-qualified."""
    for name in dir(B):
        sql = getattr(B, name)
        if name.endswith('_SQL') and isinstance(sql, str):
            for rel in re.findall(r'(?:FROM|JOIN)\s+([A-Za-z_."]+)', sql):
                assert rel.startswith(('public.', 'unnest', 'pg_')) or rel in ('pg_proc', 'pg_namespace'), (name, rel)


def test_the_image_copies_every_module_the_publisher_imports():
    """The Dockerfile names its files: a page family's module it does not copy fails the run at import."""
    here = Path(__file__).resolve().parents[1]
    own = {p.stem for p in here.glob('*.py')}
    imported = set(re.findall(r'^import (\w+)$', (here / 'publisher.py').read_text(), re.M)) & own
    copied = re.search(r'^COPY (publisher\.py .*) \./$', (here / 'Dockerfile').read_text(), re.M).group(1).split()
    assert 'broker_pnl' in imported and {f'{m}.py' for m in imported} | {'publisher.py'} <= set(copied)


# ---- through the publisher ------------------------------------------------------------------------------------------
def publish(conn=None, bucket=None, mode='backfill'):
    conn = conn or PnlConn(PRICES, BROKERS, UNIVERSE)
    bucket = bucket or FakeBucket()
    p = pub.Publisher(conn, bucket, today=TODAY)
    p.run(mode)
    return p, conn, bucket


def test_the_files_are_content_keyed_and_indexed_as_terminal_api_reads_them_and_the_refresh_has_the_runs_basis():
    p, conn, bucket = publish()
    state = bucket.get_json('state.json')
    index = state['broker_pnl']
    assert len(index) == 11 and p.broker_pnl_failed is None
    reader = terminal_api_bucket()
    for name, e in index.items():
        assert re.fullmatch(rf'v1/broker_pnl/{name}\.{e["sha256"][:16]}\.json\.gz', e['key']) and e['as_of'] == AS_OF
    assert reader.page_index(index, 'broker_pnl') == index == pub.broker_pnl_entries(index)
    assert 'broker_pnl' in reader.PAGE_FAMILIES and tuple(pub.PAGES) == reader.PAGE_FAMILIES
    assert not {'broker_pnl', 'broker_pnl_stamp', 'broker_pnl_carry'} & set(reader.STATE_FIELDS)
    assert state['broker_pnl_stamp'][0] == AS_OF and state['broker_pnl_stamp'][-1] == B.CODE
    assert len(conn.refreshes) == 1 and conn.refreshes[0][0] == AS_OF
    meta = json.loads(gzip.decompress(bucket.objects[index['broker_pnl-meta']['key'][3:]]))
    assert meta['as_of'] == AS_OF and len(meta['periods']) == 5


def test_an_unchanged_stamp_neither_refreshes_nor_writes(capsys):
    _, conn, bucket = publish()
    puts = len(bucket.puts)
    publish(conn, bucket, 'daily')
    assert len(conn.refreshes) == 1                                           # no second refresh
    assert not [k for k in bucket.puts[puts:] if k.startswith('broker_pnl/')]
    lines = [json.loads(x) for x in capsys.readouterr().out.splitlines() if x.startswith('{')]
    assert any(x['event'] == 'broker_pnl' and x.get('reason') == 'unchanged' for x in lines)


def test_a_new_broker_round_refreshes_again_and_the_manual_mode_always_does():
    _, conn, bucket = publish()
    conn.round = '2026-11-10 12:31:00+00'
    publish(conn, bucket, 'daily')
    assert len(conn.refreshes) == 2
    publish(conn, bucket, 'broker_pnl')
    assert len(conn.refreshes) == 3


def test_before_the_migration_there_is_no_broker_pnl_and_nothing_else_changes(capsys):
    conn = PnlConn(PRICES, BROKERS, UNIVERSE)
    conn.tables = False
    _, _, bucket = publish(conn)
    assert bucket.get_json('state.json')['broker_pnl'] == {} and conn.refreshes == []
    assert any('price/BBCA/' in k for k in bucket.objects)


def test_a_failed_refresh_keeps_the_published_files():
    _, conn, bucket = publish()
    before = bucket.get_json('state.json')['broker_pnl']
    conn.round = 'next'

    def broken(sql, params, _rows=conn._rows):
        if sql == B.REFRESH_SQL:
            raise RuntimeError('statement timeout')
        return _rows(sql, params)
    conn._rows = broken
    p, _, _ = publish(conn, bucket, 'daily')
    assert p.broker_pnl_failed == 'build' and bucket.get_json('state.json')['broker_pnl'] == before


def test_a_refusal_of_the_refresh_function_is_logged_with_its_sentence_and_any_other_error_with_its_class_only(capsys):
    """ERRORS M590: on dev the refresh failed as `RaiseException` alone; the sentence refresh_feature_09 raises names the
    cause (a basis row, the broker date) and holds no connection detail, so it is logged; a driver error stays its class."""
    import psycopg
    for raised, said in ((psycopg.errors.RaiseException('refresh_feature_09: 2 basis rows are not {"ticker": "ABCD"}'),
                          'refresh_feature_09: 2 basis rows are not {"ticker": "ABCD"}'),
                         (RuntimeError('connection to server at "secret-host" failed'), None)):
        _, conn, bucket = publish()
        conn.round = 'next'

        def broken(sql, params, _rows=conn._rows, raised=raised):
            if sql == B.REFRESH_SQL:
                raise raised
            return _rows(sql, params)
        conn._rows = broken
        capsys.readouterr()
        p, _, _ = publish(conn, bucket, 'daily')
        line = next(json.loads(x) for x in capsys.readouterr().out.splitlines() if '"broker_pnl_failed"' in x)
        assert p.broker_pnl_failed == 'build' and line['error'] == type(raised).__name__ and line.get('message') == said
        assert 'secret-host' not in json.dumps(line)


def test_the_refresh_gets_the_basis_of_its_universe_only_a_warrants_decision_is_left_out():
    """ERRORS M591: on dev the run held a decision of the warrant CYBR-W (the publisher reads every non-index ticker as a
    stock) and refresh_feature_09 refused the whole set ("1 basis rows are not ..."); the decisions are kept to
    feature_09_universe(), the walk's own universe (UD119)."""
    conn = PnlConn(PRICES, BROKERS, UNIVERSE)
    warrant = ['CYBR-W', '2026-06-02', 'STOCK_SPLIT', 2.0, 'terms', '2026-06-23']
    assert B.in_universe(conn, BASIS + [warrant]) == BASIS and B.in_universe(conn, []) == []
    assert B.stamp(conn, BASIS + [warrant]) == B.stamp(conn, BASIS)
    B.files(conn, {}, [], basis=BASIS + [warrant])
    sent = json.loads(conn.refreshes[-1][1])
    assert [r['ticker'] for r in sent] == ['ABCD', 'EFGH']


# ---- the run's basis decisions (publisher.run_basis) ----------------------------------------------------------------
def test_run_basis_takes_this_runs_measurement_the_carried_rows_or_the_events_file_and_keeps_the_worst_status():
    conn = PnlConn(PRICES, BROKERS, UNIVERSE)
    conn.since = ['AAAA', 'BBBB', 'CCCC']
    bucket = FakeBucket()
    p = pub.Publisher(conn, bucket, today=TODAY)
    p.basis_through = '2026-11-09'
    # AAAA: measured this run, the same action twice (two event keys): the worst status wins
    p.basis_cache['AAAA'] = [['2026-07-09', 'RIGHT_ISSUE', 1.25, 'terms', 'adjusted', 1.25, 1.24, 5, 5, '2026-07-30'],
                             ['2026-07-09', 'RIGHT_ISSUE', 1.0, 'unresolved', None, None, None, 0, 0, '2026-07-30'],
                             ['2024-03-01', 'STOCK_SPLIT', 1.0, 'same', 'adjusted', 2.0, 1.0, 5, 5, '2024-03-22']]   # before since
    # BBBB: its events file, named by its manifest; CCCC: carried, its manifest names the same events file
    bucket.objects['events/BBBB/all.x.json.gz'] = gzip.compress(json.dumps({'basis': {
        'ex': ['2026-10-30'], 'type': ['BONUS_SHARE'], 'factor': [1.0], 'status': ['pending']}}).encode())
    for t in ('BBBB', 'CCCC'):
        bucket.objects[f'manifest/{t}.json'] = json.dumps({'datasets': {'events': {'files': {'all': {
            'key': f'v1/events/{t}/all.x.json.gz'}}}}}).encode()
    carried = {'CCCC': {'key': 'v1/events/CCCC/all.x.json.gz', 'rows': [['2025-06-02', 'RIGHT_ISSUE', 1.4, 'terms']]}}
    reads = []
    get = bucket.get_json
    bucket.get_json = lambda key: reads.append(key) or get(key)
    rows, carry = p.run_basis('2025-01-02', carried)
    assert rows == [['AAAA', '2026-07-09', 'RIGHT_ISSUE', 1.0, 'unresolved', '2026-07-30'],
                    ['BBBB', '2026-10-30', 'BONUS_SHARE', 1.0, 'pending', None],
                    ['CCCC', '2025-06-02', 'RIGHT_ISSUE', 1.4, 'terms', '2025-06-23']]
    assert 'events/CCCC/all.x.json.gz' not in reads and 'events/BBBB/all.x.json.gz' in reads
    assert carry['BBBB'] == {'key': 'v1/events/BBBB/all.x.json.gz', 'rows': [['2026-10-30', 'BONUS_SHARE', 1.0, 'pending']]}
    p.basis_through = None
    assert p.run_basis('2025-01-02') == ([], {})
