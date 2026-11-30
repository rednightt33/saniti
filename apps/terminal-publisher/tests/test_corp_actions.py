"""EXEC-CORP-ACTION F3: the Corporate Actions page's file (corp_actions.py), from a fake database that answers its
statements, and once through the publisher (the family's index, its key, terminal-api's reading)."""
import datetime as dt
import gzip
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import corp_actions as C  # noqa: E402

UTC = dt.timezone.utc
STARTED = dt.datetime(2026, 11, 9, 12, 31, tzinfo=UTC)
OLD = dt.datetime(2026, 10, 25, 17, 4, tzinfo=UTC)
NEW = dt.datetime(2026, 11, 9, 12, 50, tzinfo=UTC)
LOADED = dt.datetime(2026, 11, 10, 3, 2, tzinfo=UTC)     # a later round that added nothing


def ev(key, t, typ, d, role='EX_DATE', amt=None, ro=None, rn=None, seen=OLD, **kw):
    """an EVENTS_SQL row"""
    base = dict(ins=None, cum=None, ex=None, rec=None, pay=None, st=None, en=None, cur=None, ef=None, ee=None, pct=None,
                sh=None, time=None, venue=None)
    base.update(kw)
    return (key, t, typ, base['ins'], d, role, base['cum'], base['ex'], base['rec'], base['pay'], base['st'], base['en'],
            amt, base['cur'], ro, rn, base['ef'], base['ee'], base['pct'], base['sh'], base['time'], base['venue'], seen)


EVENTS = [
    ev('CA:dividend:1', 'AAAA', 'DIVIDEND', '2026-11-18', amt=52.0, cum='2026-11-17', ex='2026-11-18', cur='IDR', seen=NEW),
    ev('CA:dividend:2', 'AAAA', 'DIVIDEND', '2021-04-08', amt=432.0, cum='2021-04-07', ex='2021-04-08', cur='IDR'),
    ev('CA:stocksplit:3', 'AAAA', 'STOCK_SPLIT', '2021-10-13', ro=1.0, rn=5.0, cum='2021-10-12', ex='2021-10-13'),
    ev('CA:rups:4', 'BBBB', 'RUPS', '2026-12-17', 'MEETING_DATE', rec='2026-11-19', st='2026-12-17', time='10:00',
       venue='Friendly Room, Harris Suites'),
    ev('CA:tender:5', 'GONE', 'TENDER_OFFER', '2026-11-09', 'OFFER_START', amt=56.0, st='2026-11-09', en='2026-12-08',
       pct=21.47, sh=766735515.0),
    ev('CA:dividend:6', 'XIJI', 'DIVIDEND', '2026-11-10', amt=10.0, cur='IDR'),
    ev('CA:bonus:7', 'BBBB', 'BONUS_SHARE', '2026-11-06', ro=30.0, rn=1.0),
    ev('CA:warrant:8', 'BBBB', 'WARRANT', '2026-12-01', 'TRADING_START', amt=695.0, st='2026-12-01', en='2028-11-29',
       ef='2027-06-01', ee='2028-12-01', ins='BBBBZPCQ7A'),
    # outside EDGE's list and not stocks (ca-check1 B-7, D-4): an index fund code, a warrant series, a fund's letter
    ev('CA:dividend:9', 'R-LQ45X', 'DIVIDEND', '2024-05-02', amt=3.0, cur='IDR'),
    ev('CA:stocksplit:10', 'CYBR-W', 'STOCK_SPLIT', '2023-01-05', ro=1.0, rn=2.0),
    ev('CA:dividend:11', 'XAFA', 'DIVIDEND', '2022-08-01', amt=7.0, cur='IDR'),
]
PAYOUT = [
    ('CA:dividend:1', None, None, None, 'upcoming', '2026-11-27', 486.0, 10.699588477, 'ok', None),
    ('CA:dividend:2', '2021-04-07', 31250.0, 1.3824, 'ok', '2026-11-27', 486.0, 88.8888, 'action_between', None),
    ('CA:tender:5', None, None, None, 'no_price', None, None, None, 'no_price', None),
    ('CA:dividend:6', None, None, None, 'no_price', None, None, None, 'no_price', None),
    ('CA:bonus:7', None, None, None, None, None, None, None, None, 3.3333333),
]
UNIVERSE = [('AAAA', 'PT A Tbk', 'Financials', 'stock'), ('BBBB', 'PT B Tbk', 'Energy', 'stock'),
            ('XIJI', 'Premier ETF JII', 'Undefined', 'fund')]


class Fake:
    def __init__(self, events=EVENTS, rnd=(STARTED, NEW)):
        self.events, self.rnd, self.seen = events, rnd, []

    def run(self, sql, params):
        self.seen.append(sql)
        return {C.EVENTS_SQL: self.events, C.PAYOUT_SQL: PAYOUT, C.UNIVERSE_SQL: UNIVERSE,
                C.ROUND_SQL: [self.rnd] if self.rnd else [], C.LOADED_SQL: [('2026-11-09',)],
                C.LOADED_ROUND_SQL: [(STARTED, LOADED)] if self.rnd else [],
                C.CLOSES_SQL: [('AAAA', '2026-11-27', 486.0), ('BBBB', '2026-11-27', 1234.5), ('CCCC', '2026-11-27', 50.0)],
                C.PRICES_SQL: [('2026-11-27',)]}[sql]


def rows(doc):
    return [dict(zip(doc['columns'], vals)) for vals in zip(*(doc[c] for c in doc['columns']))]


def test_stocks_and_tickers_outside_edges_list_funds_left_out():
    doc = C.build(Fake().run)
    ts = [r['t'] for r in rows(doc)]
    assert 'XIJI' not in ts                                   # a fund (UD92: stocks only)
    assert 'GONE' in ts and doc['outside'] == ['GONE']        # outside the list: shown, marked (the user 2026-11-30)
    assert doc['stocks'] == {'AAAA': ['PT A Tbk', 'Financials'], 'BBBB': ['PT B Tbk', 'Energy']}
    assert doc['types'] == ['BONUS_SHARE', 'DIVIDEND', 'RUPS', 'STOCK_SPLIT', 'TENDER_OFFER', 'WARRANT']


def test_every_term_is_the_typed_column_and_the_figures_come_from_the_function():
    r = {x['t'] + x['type'] + x['d']: x for x in rows(C.build(Fake().run))}
    past = r['AAAADIVIDEND2021-04-08']
    assert (past['amt'], past['cum'], past['ex'], past['day_d'], past['day_c'], past['day_v'], past['day_s']) == (
        432.0, '2021-04-07', '2021-04-08', '2021-04-07', 31250.0, 1.3824, 'ok')
    assert past['last_v'] is None and past['last_s'] == 'action_between'    # a split after it: no last-close figure
    up = r['AAAADIVIDEND2026-11-18']
    assert up['day_v'] is None and up['day_s'] == 'upcoming' and up['last_v'] == 10.699588 and up['last_s'] == 'ok'
    rups = r['BBBBRUPS2026-12-17']
    assert (rups['time'], rups['venue'], rups['rec'], rups['role']) == ('10:00', 'Friendly Room, Harris Suites', '2026-11-19', 'MEETING_DATE')
    w = r['BBBBWARRANT2026-12-01']
    assert (w['ins'], w['ef'], w['ee'], w['amt']) == ('BBBBZPCQ7A', '2027-06-01', '2028-12-01', 695.0)
    t = r['GONETENDER_OFFER2026-11-09']
    assert (t['pct'], t['sh'], t['day_s']) == (21.47, 766735515, 'no_price')
    assert r['BBBBBONUS_SHARE2026-11-06']['bonus'] == 3.333333


def test_new_marks_the_actions_first_seen_in_the_latest_round():
    r = {x['t'] + x['d']: x['new'] for x in rows(C.build(Fake().run))}
    assert r['AAAA2026-11-18'] == 1 and r['AAAA2021-04-08'] == 0
    assert all(v == 0 for v in (x['new'] for x in rows(C.build(Fake(rnd=None).run))))   # no round: nothing new
    assert C.build(Fake().run)['round'] == {'started': STARTED.isoformat(), 'finished': NEW.isoformat()}


def test_a_hidden_figure_is_counted_by_its_reason():
    doc = C.build(Fake().run)
    assert doc['statuses']['DIVIDEND.day.upcoming'] == 1 and doc['statuses']['DIVIDEND.last.action_between'] == 1
    assert doc['statuses']['TENDER_OFFER.day.no_price'] == 1
    assert 'DIVIDEND.day.no_price' not in doc['statuses']                  # the fund's row is not counted
    assert C.log_fields([(C.FILE, doc, 0, None)]) == {'statuses': doc['statuses'], 'outside': 1,
                                                      'left_out': ['CYBR-W', 'R-LQ45X', 'XAFA'], 'rows': 7}


def test_stamp_builds_once_and_files_reuses_it():
    class Conn:
        def __init__(self):
            self.f = Fake()

        def execute(self, sql, params):
            rows_ = self.f.run(sql, params)
            return type('R', (), {'fetchall': lambda _self: rows_, 'fetchone': lambda _self: rows_[0]})()
    conn = Conn()
    stamp = C.stamp(conn)
    assert stamp[-1] == C.CODE and len(conn.f.seen) == 8
    files, kept, carry = C.files(conn, {}, [])
    assert len(conn.f.seen) == 8 and kept == [] and carry == {'code': C.CODE}          # no second build
    (name, doc, n, as_of), = files
    assert name == 'corp_actions-events' and C.NAME.fullmatch(name) and n == 7 and as_of == '2026-11-09'
    assert C.digest(doc) == stamp[0]


def test_an_empty_table_gives_no_file():
    assert C.build(Fake(events=[]).run) is None


def test_the_file_is_json_and_names_its_columns():
    doc = C.build(Fake().run)
    json.dumps(doc, allow_nan=False)
    assert set(doc['columns']) == set(C.COLUMNS) and all(len(doc[c]) == len(doc['t']) for c in C.COLUMNS)
    assert re.fullmatch(r'[a-z0-9][a-z0-9_-]{0,31}', C.FILE)


def test_codes_outside_the_list_that_are_not_shares_are_left_out():
    """ca-check1 B-7, D-4: a warrant series, an index fund code and a code of the letter EDGE's list gives to funds are
    not stocks: left out like the funds, named in `left_out`, never in `outside`."""
    doc = C.build(Fake().run)
    assert doc['outside'] == ['GONE'] and doc['left_out'] == ['CYBR-W', 'R-LQ45X', 'XAFA']
    assert not {'CYBR-W', 'R-LQ45X', 'XAFA'} & set(doc['t'])


def test_the_file_names_every_stocks_last_close_and_the_latest_load():
    """ca-check1 I-4: the History header's close for a stock without a payout row; B-1: the latest round that loaded,
    whether or not it added events (the New mark keeps `round`)."""
    doc = C.build(Fake().run)
    assert doc['closes'] == {'AAAA': ['2026-11-27', 486.0], 'BBBB': ['2026-11-27', 1234.5]}   # stocks of the file only
    assert doc['loaded_round'] == {'started': STARTED.isoformat(), 'finished': LOADED.isoformat()}
    assert doc['round']['finished'] == NEW.isoformat()


def test_the_build_reads_one_snapshot():
    """ca-check1 B-4: the statements run inside one REPEATABLE READ READ ONLY transaction when the connection has one."""
    class Tx:
        def __init__(self, log):
            self.log = log

        def __enter__(self):
            self.log.append('BEGIN')

        def __exit__(self, *a):
            self.log.append('END')

    class Conn:
        def __init__(self):
            self.f, self.log = Fake(), []

        def transaction(self):
            return Tx(self.log)

        def execute(self, sql, params=None):
            self.log.append(sql)
            rows_ = [] if sql.startswith('SET TRANSACTION') else self.f.run(sql, params)
            return type('R', (), {'fetchall': lambda _self: rows_, 'fetchone': lambda _self: rows_[0]})()
    conn = Conn()
    C.stamp(conn)
    assert conn.log[0] == 'BEGIN' and conn.log[1].startswith('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
    assert conn.log[-1] == 'END' and C.EVENTS_SQL in conn.log[2:-1] and C.PAYOUT_SQL in conn.log[2:-1]
