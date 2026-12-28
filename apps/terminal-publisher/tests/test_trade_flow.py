"""EXEC-TRADE-FLOW-IND T3: the publisher's trade flow step (trade_flow.py), from a fake that answers its statements, and
through the publisher: the yearly files under content keys, the manifest's dataset and date, state.json's date, the
cross-sectional file of the Screener, a changed stamp, a year that is gone, the table missing, a failure."""
from __future__ import annotations

import gzip
import json
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import publisher as pub  # noqa: E402
import trade_flow as TF  # noqa: E402
from test_publisher import BROKERS, PRICES, TODAY, UNIVERSE, FakeBucket, FakeConn, no_wait, offline  # noqa: E402,F401

# ticker, date, buy value, sell value, buy lots, sell lots, buy trades, sell trades, written at
ROWS = [('BBCA', '2025-12-30', 600.0, 400.0, 6.0, 4.0, 3, 2, '2026-01-03 10:00:00+00'),
        ('BBCA', '2026-01-02', 300.0, 700.0, 3.0, 7.5, 5, None, '2026-01-03 10:00:00+00'),
        ('IHSG', '2026-01-02', 1.0, 1.0, 1.0, 1.0, 1, 1, '2026-01-03 10:00:00+00'),       # an index is never published
        ('ZZZZ', '2026-01-02', 9.0, 9.0, 9.0, 9.0, 1, 1, '2026-01-03 10:00:00+00')]       # nor a code outside the universe


def publish(rows=ROWS, bucket=None, mode='backfill', conn=None, **kw):
    conn = conn or FakeConn(PRICES, BROKERS, UNIVERSE)
    if conn.trade is None and rows is not None:
        conn.trade = list(rows)
    bucket = bucket or FakeBucket()
    p = pub.Publisher(conn, bucket, today=TODAY)
    p.run(mode, **kw)
    return p, conn, bucket


def files(bucket, ticker='BBCA'):
    ds = bucket.get_json(f'manifest/{ticker}.json')['datasets'].get(TF.DATASET)
    return ds, {y: json.loads(gzip.decompress(bucket.objects[f['key'][3:]])) for y, f in (ds or {'files': {}})['files'].items()}


def test_a_year_file_holds_the_sessions_as_columns_with_whole_numbers_and_a_missing_count_as_null():
    doc = TF.doc(1, 'BBCA', 2026, [('2026-01-02', 300.0, 700.0, 3.0, 7.5, 5, None)])
    assert doc['dataset'] == 'trade_flow' and doc['ticker'] == 'BBCA' and doc['year'] == 2026 and doc['columns'] == TF.COLUMNS
    assert [doc[c] for c in TF.COLUMNS] == [['2026-01-02'], [300], [700], [3], [7.5], [5], [None]]
    assert all(isinstance(doc[c][0], int) for c in ('bv', 'sv', 'bl'))


def test_the_step_writes_each_year_and_the_manifest_and_state_name_them(no_wait, offline):
    p, _, bucket = publish()
    ds, docs = files(bucket)
    assert sorted(docs) == ['2025', '2026'] and docs['2026']['bv'] == [300] and docs['2025']['d'] == ['2025-12-30']
    assert ds['data_through'] == '2026-01-02' and ds['first_year'] == 2025
    f = ds['files']['2026']
    assert f['key'].startswith('v1/trade_flow/BBCA/2026.') and f['rows'] == 1 and f['first'] == f['last'] == '2026-01-02'
    assert TF.DATASET not in bucket.get_json('manifest/IHSG.json')['datasets']                 # an index has none
    assert bucket.get_json('state.json')['trade_flow_through'] == '2026-01-02'
    assert p.trade_flow_failed == []


def test_the_screener_file_holds_the_published_stocks_newest_sessions(no_wait, offline):
    _, _, bucket = publish()
    entry = bucket.get_json('state.json')['xsection'][TF.XSECTION]
    doc = json.loads(gzip.decompress(bucket.objects[entry['key'][3:]]))
    assert doc['dataset'] == 'xsection' and doc['name'] == 'tradeflow' and doc['as_of'] == '2026-01-02' and doc['sessions'] == 2
    assert doc['t'] == ['BBCA', 'BBCA'] and doc['d'] == ['2025-12-30', '2026-01-02'] and doc['sf'] == [2, None]
    assert entry['rows'] == 2 and entry['as_of'] == '2026-01-02'


def test_the_long_file_is_the_same_rows_of_more_sessions_and_the_short_one_stays_as_it_was(no_wait, offline, monkeypatch):
    """UD948: screener-table compares a figure with the stock's own past and reads LONG_SESSIONS sessions; the screener-worker
    goes on with its own file, whose bytes know nothing of the other."""
    monkeypatch.setitem(pub.TRADE_FLOW_FILES, TF.XSECTION, 1)
    _, conn, bucket = publish()
    index = bucket.get_json('state.json')['xsection']
    short, long = (json.loads(gzip.decompress(bucket.objects[index[n]['key'][3:]])) for n in (TF.XSECTION, TF.LONG))
    assert short['name'] == 'tradeflow' and short['sessions'] == 1 and short['d'] == ['2026-01-02']
    assert long['name'] == 'tradeflow-long' and long['sessions'] == 2 and long['d'] == ['2025-12-30', '2026-01-02']
    assert long['columns'] == short['columns'] and long['as_of'] == short['as_of'] and index[TF.LONG]['rows'] == 2
    assert pub.verify(conn, bucket, ['BBCA']) == 0
    conn.trade[0] = (*conn.trade[0][:2], 999.0, *conn.trade[0][3:])
    assert pub.verify(conn, bucket, ['BBCA']) > 0


def test_the_long_file_reaches_as_far_back_as_the_table_that_reads_it():
    """One number on both sides: apps/screener-table/src/past.ts PAST_DAYS."""
    ts = (Path(__file__).resolve().parents[2] / 'screener-table' / 'src' / 'past.ts').read_text()
    assert int(re.search(r'export const PAST_DAYS = (\d+)', ts).group(1)) == TF.LONG_SESSIONS == pub.TRADE_FLOW_FILES[TF.LONG]


def test_the_first_run_with_the_long_file_builds_it_on_an_unchanged_table_and_one_that_fails_is_tried_again(no_wait, offline, monkeypatch):
    _, conn, bucket = publish()
    state = bucket.get_json('state.json')
    del state['xsection'][TF.LONG]
    bucket.put('state.json', json.dumps(state).encode(), 'application/json')
    built = pub.Publisher.xsection_tradeflow

    def broken(self, name, *a, **k):
        if name == TF.LONG:
            raise RuntimeError('boom')
        return built(self, name, *a, **k)
    monkeypatch.setattr(pub.Publisher, 'xsection_tradeflow', broken)
    conn.trade.append(('BBCA', '2026-01-05', 10.0, 20.0, 1.0, 2.0, 1, 1, '2026-01-05 10:00:00+00'))
    p, _, _ = publish(conn=conn, bucket=bucket, mode='daily')
    after = bucket.get_json('state.json')
    assert p.xsection_failed == [TF.LONG] and TF.LONG not in after['xsection'] and after['xsection'][TF.XSECTION]['as_of'] == '2026-01-05'
    assert after['trade_flow_stamp'] == state['trade_flow_stamp']           # not all of it is published: the next run builds again
    monkeypatch.setattr(pub.Publisher, 'xsection_tradeflow', built)
    publish(conn=conn, bucket=bucket, mode='daily')
    whole = bucket.get_json('state.json')
    assert whole['xsection'][TF.LONG]['as_of'] == '2026-01-05' and whole['trade_flow_stamp'] != state['trade_flow_stamp']


def test_a_daily_run_writes_only_the_year_whose_stamp_changed(no_wait, offline):
    _, conn, bucket = publish()
    before, _ = files(bucket)
    conn.trade[1] = ('BBCA', '2026-01-02', 350.0, 700.0, 3.0, 7.5, 5, None, '2026-01-04 09:00:00+00')    # a corrected row
    publish(conn=conn, bucket=bucket, mode='daily')
    after, docs = files(bucket)
    assert after['files']['2025'] == before['files']['2025']
    assert after['files']['2026']['key'] != before['files']['2026']['key'] and docs['2026']['bv'] == [350]


def test_a_daily_run_on_an_unchanged_table_builds_nothing_again_and_a_changed_one_does(no_wait, offline, capsys):
    """The step is cheap when nothing changed (the publisher runs daily several times a day): the stamps are read, no
    file is written and the Screener's file is kept without being read or encoded again; a changed row builds both."""
    _, conn, bucket = publish()
    state = bucket.get_json('state.json')
    assert state['trade_flow_stamp'] and state['xsection'][TF.XSECTION]
    capsys.readouterr()
    p, _, _ = publish(conn=conn, bucket=bucket, mode='daily')
    lines = [json.loads(l) for l in capsys.readouterr().out.splitlines() if l.startswith('{')]
    assert [l for l in lines if l['event'] == 'trade_flow'][0]['published'] == 0
    assert [(l['name'], l['reason']) for l in lines if l['event'] == 'xsection_skipped' and l['name'] == TF.XSECTION] == [
        (TF.XSECTION, 'unchanged since the last run')]
    assert not [l for l in lines if l['event'] == 'xsection' and l['name'] in (TF.XSECTION, TF.LONG)]
    after = bucket.get_json('state.json')
    assert after['xsection'][TF.XSECTION] == state['xsection'][TF.XSECTION] and after['trade_flow_stamp'] == state['trade_flow_stamp']
    # a new session: the year's file and the Screener's file are built, and the digest moves
    conn.trade.append(('BBCA', '2026-01-05', 10.0, 20.0, 1.0, 2.0, 1, 1, '2026-01-05 10:00:00+00'))
    publish(conn=conn, bucket=bucket, mode='daily')
    moved = bucket.get_json('state.json')
    assert moved['trade_flow_stamp'] != state['trade_flow_stamp'] and moved['xsection'][TF.XSECTION]['as_of'] == '2026-01-05'
    assert moved['xsection'][TF.XSECTION]['key'] != state['xsection'][TF.XSECTION]['key']
    # the indexed object gone from the bucket (deleted by hand): built again though the table did not change
    del bucket.objects[moved['xsection'][TF.XSECTION]['key'][3:]]
    publish(conn=conn, bucket=bucket, mode='daily')
    again = bucket.get_json('state.json')['xsection'][TF.XSECTION]
    assert again == moved['xsection'][TF.XSECTION] and again['key'][3:] in bucket.objects


def test_a_year_the_table_no_longer_holds_leaves_the_manifest(no_wait, offline):
    _, conn, bucket = publish()
    conn.trade = [r for r in conn.trade if not r[1].startswith('2025')]
    publish(conn=conn, bucket=bucket, mode='daily')
    assert sorted(files(bucket)[0]['files']) == ['2026']


def test_before_the_migration_nothing_is_published_and_the_run_is_whole(no_wait, offline, capsys):
    p, _, bucket = publish(rows=None, mode='daily')
    assert TF.DATASET not in bucket.get_json('manifest/BBCA.json')['datasets']
    state = bucket.get_json('state.json')
    assert state['trade_flow_through'] is None and TF.XSECTION not in state['xsection']
    assert p.trade_flow_failed == [] and pub.partial_files(p) == []
    assert 'trade_flow_unavailable' in capsys.readouterr().out


def test_a_failure_is_a_partial_publication_and_the_rest_is_published(no_wait, offline, capsys):
    conn = FakeConn(PRICES, BROKERS, UNIVERSE)
    conn.trade = list(ROWS)

    def broken(sql, params, _rows=conn._rows):
        if sql == TF.STAMPS_SQL:
            raise RuntimeError('boom')
        return _rows(sql, params)
    conn._rows = broken
    p, _, bucket = publish(conn=conn)
    assert p.trade_flow_failed == ['trade_flow'] and 'trade_flow' in pub.partial_files(p)
    assert bucket.get_json('manifest/BBCA.json')['datasets']['price']['files']                 # the prices are published
    assert 'trade_flow_failed' in capsys.readouterr().out


def test_a_mode_without_the_step_keeps_the_manifests_own_date(no_wait, offline):
    """ERRORS M1416 (C4-F5): the table gains a session, then a run that rewrites the manifests without this step: the
    manifest does not claim a session its files do not hold."""
    _, conn, bucket = publish()
    conn.trade.append(('BBCA', '2026-01-05', 10.0, 20.0, 1.0, 2.0, 1, 1, '2026-01-05 10:00:00+00'))
    publish(conn=conn, bucket=bucket, mode='packs')
    ds, docs = files(bucket)
    assert ds['data_through'] == docs['2026']['d'][-1] == '2026-01-02'
    publish(conn=conn, bucket=bucket, mode='daily')
    ds, docs = files(bucket)
    assert ds['data_through'] == docs['2026']['d'][-1] == '2026-01-05'


def test_a_failure_half_way_keeps_every_manifest_naming_files_that_exist(no_wait, offline):
    """ERRORS M1416: the step rebuilds 2025, then fails on 2026. The manifest names the new 2025 file and the old 2026
    one, both in the bucket; the dates stay the last whole publication's; the next run finishes."""
    _, conn, bucket = publish()
    old, _ = files(bucket)
    rows = conn._rows
    conn.trade = [(*r[:2], r[2] + 1, *r[3:8], '2026-02-01 00:00:00+00') for r in conn.trade]
    conn.trade.append(('BBCA', '2026-01-05', 10.0, 20.0, 1.0, 2.0, 1, 1, '2026-02-01 00:00:00+00'))
    asked = []

    def broken(sql, params):
        if sql == TF.ROWS_SQL:
            asked.append(params)
            if len(asked) == 2:
                raise RuntimeError('statement timeout')
        return rows(sql, params)
    conn._rows = broken
    p, _, _ = publish(conn=conn, bucket=bucket, mode='daily')
    assert p.trade_flow_failed == ['trade_flow'] and len(asked) >= 2
    now, docs = files(bucket)                                       # reads every object the manifest names
    assert now['files']['2025']['key'] != old['files']['2025']['key'] and docs['2025']['bv'] == [601]
    assert now['files']['2026']['key'] == old['files']['2026']['key'] and docs['2026']['bv'] == [300]
    assert old['files']['2025']['key'][3:] in p.replaced and old['files']['2026']['key'][3:] not in p.replaced
    assert now['data_through'] == bucket.get_json('state.json')['trade_flow_through'] == '2026-01-02'
    conn._rows = rows
    publish(conn=conn, bucket=bucket, mode='daily')
    now, docs = files(bucket)
    assert docs['2026']['bv'] == [301, 10] and now['data_through'] == bucket.get_json('state.json')['trade_flow_through'] == '2026-01-05'


def test_another_mode_keeps_the_date_of_the_run_that_last_published(no_wait, offline):
    _, conn, bucket = publish()
    publish(conn=conn, bucket=bucket, mode='events')
    assert bucket.get_json('state.json')['trade_flow_through'] == '2026-01-02'


# ---- ERRORS M1416, C4-F3 and C4-F4 (the user's go 2026-12-25) ---------------------------------------------------------
def changed(conn, date, **at):
    """The table's row of `date` with other columns (by their place), nothing else moved: not its time of writing."""
    conn.trade = [tuple(at.get(f'c{i}', v) for i, v in enumerate(r)) if r[0] == 'BBCA' and r[1] == date else r for r in conn.trade]


@pytest.mark.parametrize('column', range(2, 8))
def test_a_correction_of_any_column_is_published_although_the_time_of_writing_did_not_move(no_wait, offline, column):
    _, conn, bucket = publish()
    before = files(bucket)[0]['files']
    changed(conn, '2025-12-30', **{f'c{column}': 17.0 if column < 6 else 17})
    publish(conn=conn, bucket=bucket, mode='daily')
    after, docs = files(bucket)
    assert docs['2025'][TF.COLUMNS[column - 1]] == [17] and after['files']['2026']['key'] == before['2026']['key']


def test_two_sides_swapped_is_a_change(no_wait, offline):
    _, conn, bucket = publish()
    changed(conn, '2025-12-30', c2=400.0, c3=600.0)                  # the sum of both stays 1,000
    publish(conn=conn, bucket=bucket, mode='daily')
    assert files(bucket)[1]['2025']['bv'] == [400]


def test_a_new_form_of_the_file_is_written_by_the_next_daily_run(no_wait, offline, monkeypatch):
    _, conn, bucket = publish()
    monkeypatch.setattr(TF, 'COLUMNS', TF.COLUMNS[:5])
    assert TF.form() != TF.FORM
    monkeypatch.setattr(TF, 'FORM', TF.form())
    publish(conn=conn, bucket=bucket, mode='daily')
    assert all(d['columns'] == ['d', 'bv', 'sv', 'bl', 'sl'] for d in files(bucket)[1].values())


def test_verify_reads_each_column_and_both_directions(no_wait, offline, capsys):
    _, conn, bucket = publish()
    whole = list(conn.trade)
    assert pub.verify(conn, bucket, ['BBCA']) == 0
    for column in range(2, 8):
        changed(conn, '2025-12-30', **{f'c{column}': 17.0 if column < 6 else 17})
        assert pub.verify(conn, bucket, ['BBCA']) == 1, TF.COLUMNS[column - 1]
        conn.trade = list(whole)
    changed(conn, '2025-12-30', c2=400.0, c3=600.0)                  # the sides swapped
    assert pub.verify(conn, bucket, ['BBCA']) == 1
    conn.trade = [*whole, ('BBCA', '2024-05-02', 1.0, 1.0, 1.0, 1.0, 1, 1, '2026-01-03 10:00:00+00')]
    capsys.readouterr()
    assert pub.verify(conn, bucket, ['BBCA']) == 1                   # a year the table holds and no file does
    assert 'verify_missing_file' in capsys.readouterr().out
