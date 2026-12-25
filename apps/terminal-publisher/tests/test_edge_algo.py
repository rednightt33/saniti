"""FUTURE_PLAN EDGE-ALGO-FLOW: the publisher's EDGE algo step (edge_algo.py), from a fake that answers its statements,
and through the publisher (the refresh call, the two parts under content keys, the manifest entry terminal-api reads, the
older part kept while its content does not change). The SQL itself is tested on PostgreSQL by test_edge_algo_sql.py."""
from __future__ import annotations

import gzip
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import edge_algo as E  # noqa: E402
import publisher as pub  # noqa: E402
from test_publisher import BROKERS, PRICES, TODAY, UNIVERSE, FakeBucket, FakeConn, no_wait, offline  # noqa: E402,F401

# BBCA's rows as the tables hold them after a build: two picks (Dec 2025 short, Jan 2026 ok) and four sessions
PICKS = [('2025-12-01', None, None, 0, 0, 'short_history', None, None, None, None),
         ('2026-01-02', '2025-01-02', '2025-12-31', 250, 40, 'ok', 0.0012345678, 1.2345678, 0.0876543, 248)]
MEMBERS = [('2026-01-02', 'A', 'YP', 'Domestic', -0.31234, 0.12345),
           ('2026-01-02', 'F', 'AK', 'Foreign', 0.41234, 0.08765), ('2026-01-02', 'F', 'ZP', 'Foreign', 0.20001, 0.03),
           ('2026-01-02', 'F', 'YP', 'Foreign', 0.15, 0.02), ('2026-01-02', 'S', 'AK', 'Foreign', 0.5, 0.09)]
# A4-A7 (UD309) after the A5 columns: price_z10, break_z, break_mark, under_mark, valley_mark, break_pick, break_r20, break_r60,
# under_share, under_cost, under_members, valley_low1, valley_low2, valley_move, valley_net
NO_A4_A7 = (None, None, None, None, False, False, False, None, None, None, None, None, None, None, None)
DAYS = [('2025-12-30', None, 'none', 9.6e11, None, None, None, None, False, None, None, False, None) + NO_A4_A7,
        ('2025-12-31', 0.0123456789, None, 1.0e12, None, None, None, None, False, None, None, False, None) + NO_A4_A7,
        ('2026-01-02', -0.0291262, 'limit', 1.1e12, 2.5e10 + 0.4, -1.0e10, 1.2e10, None, False, -1.234, 0.0, False, None,
         -0.5, -0.71234, False, False, False, None, None, None, None, None, None, None, None, None, None),
        ('2026-01-05', -0.01, None, 1.2e12, 3.0e10, -2.0e10, 1.1e10, 1.6789, True, -1.2, 0.03, True,
         [['AK', 'Foreign', 0.5, -0.2, 0.03]],
         -1.23456, -2.3456, True, True, True, '2025-09-01', -0.21, 0.45, 0.2512345, 4210.456,
         [['ZP', 'Foreign', 4300.5, 0.12], ['YP', 'Domestic', 4100.25, 0.13]],
         '2025-11-03', '2025-12-29', -0.0612345, 5.4e10 + 0.6)]


class AlgoConn(FakeConn):
    """FakeConn plus the EDGE algo statements: migration 20261215_100 applied and BBCA built."""

    def __init__(self, *a, **kw):
        super().__init__(*a, **kw)
        self.tables, self.refreshes, self.days = True, [], list(DAYS)
        self.answer = [('BBCA', '2026-01-05', 1, 0, 'ok', 12), ('ABCD', None, 0, 0, 'not_built', 0)]

    def _rows(self, sql, params):
        def window(rows, at):
            lo, hi = params['lo'], params['hi']
            first = max([p[0] for p in PICKS if p[0] <= lo], default=lo)
            return [r for r in rows if first <= r[at] < hi] if at == 0 and rows is not self.days else \
                [r for r in rows if lo <= r[0] < hi]
        answers = {
            E.PROBE_SQL: lambda: [(self.tables,)],
            E.REFRESH_SQL: lambda: self.refreshes.append(params) or list(self.answer),
            E.BUILT_SQL: lambda: [('BBCA',)],
            E.UNIVERSE_SQL: lambda: [('BBCA',)],
            E.LAST_SQL: lambda: [(self.days[-1][0] if params[0] == 'BBCA' else None,)],
            E.NEWEST_PICK_SQL: lambda: [('2026-01-02', 'ok', 250, 3, 1, '2025-01-02', '2025-12-31')],
            E.PICKS_SQL: lambda: window(PICKS, 0),
            E.MEMBERS_SQL: lambda: window(MEMBERS, 0),
            E.DAYS_SQL: lambda: window(self.days, 0),
        }
        if sql in answers:
            return answers[sql]()
        return super()._rows(sql, params)


def publish(conn=None, bucket=None, mode='backfill', **kw):
    conn = conn or AlgoConn(PRICES, BROKERS, UNIVERSE)
    bucket = bucket or FakeBucket()
    p = pub.Publisher(conn, bucket, today=TODAY)
    p.run(mode, **kw)
    return p, conn, bucket


def algo_files(bucket, ticker='BBCA'):
    entry = bucket.get_json(f'manifest/{ticker}.json')['algo']
    return entry, {n: json.loads(gzip.decompress(bucket.objects[e['key'][3:]])) for n, e in entry['parts'].items()}


def test_the_parts_split_at_the_year_before_and_the_recent_part_names_the_older_one():
    assert E.recent_from('2026-01-05') == '2025-01-01'
    new, old = E.parts('BBCA', (PICKS[1:], MEMBERS, DAYS[2:]), (PICKS, [], DAYS[:2]), '2026-01-05',
                       E.status_of(('2026-01-02', 'ok', 250, 3, 1, '2025-01-02', '2025-12-31')), '2025-01-01')
    assert new['part'] == {'name': 'recent', 'from': '2025-01-01', 'rows': 2, 'older': {'digest': old['part']['digest'], 'rows': 2}}
    assert old['part']['digest'] == E.digest({k: v for k, v in old.items() if k != 'part'})
    assert new['status'] == {'state': 'ok', 'from': '2026-01-02', 'sessions': 250, 'followers': 3, 'absorbers': 1,
                             'window': ['2025-01-02', '2025-12-31']} and 'status' not in old
    # members by a dictionary, each role in rank order with [index, Corr., share]; the sides as F/D
    assert new['members'] == ['YP:D', 'AK:F', 'ZP:F', 'YP:F']
    row = dict(zip(new['picks']['columns'], new['picks']['rows'][0]))
    assert row['F'] == [[1, 0.4123, 0.0877], [2, 0.2, 0.03], [3, 0.15, 0.02]] and row['A'] == [[0, -0.3123, 0.1235]]
    assert row['S'] == [[1, 0.5, 0.09]] and row['a'] == 0.0012346 and row['b'] == 1.234568 and row['status'] == 'ok'
    days = new['days']
    assert days['columns'] == E.DAY_COLUMNS and days['d'] == ['2026-01-02', '2026-01-05']
    # rupiah as whole numbers, a return to 6 places, flags as 0/1, the switchers of a marked session by date
    assert days['fol'] == [25000000000, 30000000000] and days['r'] == [-0.029126, -0.01] and days['gm'] == [0, 1]
    assert days['note'] == ['limit', None] and new['switch'] == {'2026-01-05': [['AK', 'F', 0.5, -0.2, 0.03]]}
    # A4-A7: the 10-session move, the two Corr. and z every session; the marks as 0/1; a marked session's details by date
    assert days['pz10'] == [-0.5, -1.235] and 'br' not in days and 'bp' not in days
    assert days['bz'] == [-0.712, -2.346] and days['bm'] == days['um'] == days['vm'] == [0, 1]
    assert new['break'] == {'2026-01-05': ['2025-09-01', -0.21, 0.45]}
    assert new['under'] == {'2026-01-05': [4210.46, 0.25123, 2, [['ZP', 'F', 4300.5, 0.12], ['YP', 'D', 4100.25, 0.13]]]}
    assert new['valley'] == {'2026-01-05': ['2025-11-03', '2025-12-29', -0.06123, 54000000001]}
    assert old['break'] == old['under'] == old['valley'] == {}


def test_a_pick_that_is_not_ok_says_why_in_plain_words():
    assert E.status_of(('2026-12-01', 'short_history', 112, 0, 0, '2026-07-07', '2026-11-30'))['reason'] == \
        ('Needs 120 sessions of broker data before a pick; the pick of 01 Dec 2026 had 112. '
         'The next pick is on the first session of next month.')
    assert E.status_of(('2026-12-01', 'few_members', 250, 2, 4, '2025-11-14', '2026-11-30'))['reason'] == \
        'Fewer than 3 members followed the price over the 250 sessions before the pick of 01 Dec 2026 (2).'
    assert E.status_of(None) == {'state': 'none', 'reason': 'No pick yet.'}


def test_a_price_history_pulled_again_recomputes_from_the_changed_year():
    todo = [('price', 'BBCA', 2026, 's'), ('price', 'BBCA', 2024, 's'), ('price', 'BBCA', 2023, 's'),
            ('events', 'TLKM', None, 's'), ('broker', 'ASII', 2026, None)]
    assert E.recompute_plan(todo, 2026) == {'BBCA': '2023-01-01'}


def test_the_step_refreshes_then_writes_both_parts_and_the_manifest_entry_terminal_api_reads(no_wait, offline):
    p, conn, bucket = publish(mode='daily')
    # the first run publishes BBCA's 2025 price year (a year before the last one): read as a history pulled again
    assert conn.refreshes == [('2026-01-02', 'daily', '{"BBCA": "2025-01-01"}', None)] and p.edge_algo_failed == []
    publish(conn, bucket, 'daily')
    assert conn.refreshes[-1] == ('2026-01-02', 'daily', None, None)
    entry, files = algo_files(bucket)
    assert set(entry) == {'rule', 'through', 'from', 'status', 'parts', 'older_digest'} and entry['rule'] == 1
    assert entry['through'] == '2026-01-05' and entry['from'] == '2025-01-01' and entry['status']['state'] == 'ok'
    for name, e in entry['parts'].items():
        assert re.fullmatch(rf'v1/algo/BBCA/{name}\.{e["sha256"]}\.json\.gz', e['key'])
    assert entry['parts']['recent']['first'] == '2025-12-30' and entry['parts']['recent']['rows'] == 4
    assert files['recent']['part']['older']['digest'] == files['older']['part']['digest'] == entry['older_digest']
    # the manifest's named keys include the parts (delete_replaced and the cleanup keep them)
    assert {e['key'][3:] for e in entry['parts'].values()} <= pub.named_keys(bucket.get_json('manifest/BBCA.json'))


def test_a_new_session_rewrites_the_recent_part_only(no_wait, offline):
    _, conn, bucket = publish(mode='daily')
    before, _ = algo_files(bucket)
    conn.days.append(('2026-01-06', 0.02, None, 1.3e12, 4.0e10, -1.0e10, 2.0e10, 1.0, False, -0.9, 0.0, False, None) + NO_A4_A7)
    conn.answer = [('BBCA', '2026-01-06', 1, 0, 'ok', 9)]
    puts = len(bucket.puts)
    publish(conn, bucket, 'daily')
    after, files = algo_files(bucket)
    assert after['parts']['older'] == before['parts']['older'] and after['parts']['recent'] != before['parts']['recent']
    assert files['recent']['part']['older']['digest'] == before['older_digest'] and after['through'] == '2026-01-06'
    assert not any(k.startswith('algo/BBCA/older') for k in bucket.puts[puts:])
    # a change before the recent part's first day (a correction) writes the older part again
    conn.answer = [('BBCA', '2024-06-03', 300, 30, 'ok', 900)]
    conn.days[0] = ('2023-12-29', 0.01, None, 9.0e11, None, None, None, None, False, None, None, False, None) + NO_A4_A7
    publish(conn, bucket, 'daily')
    again, _ = algo_files(bucket)
    assert again['parts']['older'] != before['parts']['older'] and again['older_digest'] != before['older_digest']


def test_before_the_migration_there_is_no_algo_and_nothing_else_changes(no_wait, offline, capsys):
    conn = AlgoConn(PRICES, BROKERS, UNIVERSE)
    conn.tables = False
    p, _, bucket = publish(conn, mode='daily')
    assert conn.refreshes == [] and 'algo' not in (bucket.get_json('manifest/BBCA.json') or {}) and p.edge_algo_failed == []
    assert any('price/BBCA/' in k for k in bucket.objects)
    assert 'edge_algo_unavailable' in capsys.readouterr().out


def test_the_manual_mode_builds_in_batches_then_writes_every_file(no_wait, offline, monkeypatch):
    monkeypatch.setattr(E, 'FULL_BATCH', 1)
    conn = AlgoConn(PRICES, BROKERS, UNIVERSE)
    p, conn, bucket = publish(conn, mode='edge_algo', only=['BBCA', 'ZZZZ'])
    assert conn.refreshes == [('2026-01-02', 'full', None, ['BBCA']), ('2026-01-02', 'full', None, ['ZZZZ'])]
    assert algo_files(bucket)[0]['status']['state'] == 'ok'


def test_a_broker_range_recomputes_its_stocks_from_its_first_date(no_wait, offline):
    p, conn, bucket = publish(mode='broker-range', start_from='2026-01-02', end_to='2026-01-02', only=['BBCA'])
    assert conn.refreshes == [('2026-01-02', 'daily', '{"BBCA": "2026-01-02"}', None)]


def test_a_failed_refresh_is_a_partial_publication_and_the_rest_is_published(no_wait, offline, capsys):
    conn = AlgoConn(PRICES, BROKERS, UNIVERSE)

    def broken(sql, params, _rows=conn._rows):
        if sql == E.REFRESH_SQL:
            raise RuntimeError('connection to server at "secret-host" failed')
        return _rows(sql, params)
    conn._rows = broken
    p, _, bucket = publish(conn, mode='daily')
    assert p.edge_algo_failed == ['edge_algo'] and pub.partial_files(p) == ['edge_algo']
    out = capsys.readouterr().out
    assert 'edge_algo_failed' in out and 'RuntimeError' in out and 'secret-host' not in out
    assert bucket.get_json('state.json')['finished_at']


def test_a_failure_after_a_stock_was_changed_keeps_its_manifest_naming_files_that_exist(no_wait, offline, monkeypatch):
    """ERRORS M1416, the trade flow step's failure on the EDGE algo's: BBCA's entry is changed in memory and its files are in the bucket, then the
    step fails. The manifest is put all the same, and no object a manifest names is deleted."""
    _, conn, bucket = publish()
    old, _ = algo_files(bucket)
    real = pub.Publisher.publish_algo

    def half(self, ticker, changed_from=E.FIRST):
        self.manifest(ticker)['algo'] = {**self.manifest(ticker)['algo'], 'rule': 'before'}
        real(self, ticker, changed_from)
        raise RuntimeError('statement timeout')
    monkeypatch.setattr(pub.Publisher, 'publish_algo', half)
    conn.days = conn.days[:-1]
    p, _, _ = publish(conn, bucket, mode='edge_algo', only=['BBCA'])
    assert p.edge_algo_failed == ['edge_algo']
    now, docs = algo_files(bucket)                                  # reads every object the manifest names
    assert now['parts']['recent']['key'] != old['parts']['recent']['key'] and docs['recent']
    assert old['parts']['recent']['key'][3:] in p.replaced


def test_a6_files_carry_the_largest_buyers_below_their_cost_and_count_the_rest():
    many = [[f'B{k}', 'Foreign', 4000.0 + k, 0.05 - k / 1000] for k in range(9)]
    day = DAYS[3][:23] + (many,) + DAYS[3][24:]
    new, _ = E.parts('BBCA', (PICKS[1:], MEMBERS, [day]), ([], [], []), '2026-01-05',
                     E.status_of(('2026-01-02', 'ok', 250, 3, 1, '2025-01-02', '2025-12-31')), '2025-01-01')
    cost, share, n, who = new['under']['2026-01-05']
    assert n == 9 and len(who) == E.UNDER_SHOWN == 6 and [w[0] for w in who] == [f'B{k}' for k in range(6)]
