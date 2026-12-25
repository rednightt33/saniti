"""EXEC-MULTI-TIMEFRAME F1 (user go 2026-12-07 "A - jalankan"; UD176 A, UD175 B): the intraday cross-sectional files
`intraday-{tf}` for the Screener: format, window, order, lagging, sessions, which modes rebuild them, verify, and the
state.json `intraday` field terminal-api serves."""
import datetime as dt
import hashlib
import importlib.util
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import publisher as pub  # noqa: E402
from test_publisher import (JKT, ROOT, TODAY, FakeBucket, FakeConn, bar, no_wait, offline)  # noqa: E402,F401

UNIVERSE = [('BBCA', 'Bank Central Asia', 'stock', 'Finance', 'Banks', 'common'),
            ('BBRI', 'Bank Rakyat Indonesia', 'stock', 'Finance', 'Banks', 'common'),
            ('IHSG', 'Composite', 'index', None, None, 'Undefined'),
            ('NEWS', 'Newly listed', 'stock', 'Finance', 'Banks', 'common'),
            ('XIDX', 'Another index', 'index', None, None, 'Undefined')]
# the daily table: BBRI's newest row has volume 0 (it did not trade), an index has no volume
PRICES = [('BBCA', '2026-12-03', 100.0, 110.0, 95.0, 105.0, 1000.0), ('BBCA', '2026-12-04', 105.0, 106.0, 101.0, 102.0, 900.0),
          ('BBRI', '2026-12-03', 50.0, 51.0, 49.0, 50.0, 500.0), ('BBRI', '2026-12-04', 50.0, 50.0, 50.0, 50.0, 0.0),
          ('IHSG', '2026-12-04', 7000.0, 7100.0, 6950.0, 7050.0, None), ('NEWS', '2026-12-04', 10.0, 11.0, 9.0, 10.0, 5.0),
          ('XIDX', '2026-12-04', 900.0, 910.0, 890.0, 905.0, None)]
BROKERS = [('BBCA', '2026-12-04', 'AK', 'Foreign', 'Regular', 500.0, 0.0, 5.0, 0.0, False, 3, 0)]
BARS = [bar('BBCA', '5m', 2026, 12, 3, 9, 0, 100.0), bar('BBCA', '5m', 2026, 12, 3, 9, 5, 101.0),
        bar('BBCA', '5m', 2026, 12, 4, 9, 0, 102.0), bar('BBCA', '5m', 2026, 12, 4, 9, 5, 103.0),
        bar('BBCA', '5m', 2026, 12, 4, 15, 55, 104.0),
        bar('BBRI', '5m', 2026, 12, 2, 9, 0, 50.0), bar('BBRI', '5m', 2026, 12, 3, 9, 0, 51.0),
        bar('IHSG', '5m', 2026, 12, 3, 9, 0, 7000.0),
        bar('GONE', '5m', 2026, 12, 4, 9, 0, 1.0),                   # not in the universe: never published
        bar('BBCA', '1h', 2026, 12, 4, 9, 0, 102.0), bar('IHSG', '1h', 2026, 12, 4, 9, 0, 7010.0)]
# 15m has no COMPLETE session (no bars per year): no file, as for the per-ticker intraday files
TIMEFRAMES = [('5m', 16017), ('1h', 1766), ('15m', None)]
CHECKED = '2026-12-04 10:34:18+00'
QUALITY = [('5m', '2026-12-01', 'INCOMPLETE', CHECKED),                # before the file's span
           ('5m', '2026-12-02', 'BEFORE_DEPTH', CHECKED), ('5m', '2026-12-03', 'INCOMPLETE', CHECKED),
           ('5m', '2026-12-04', 'COMPLETE', CHECKED), ('1h', '2026-12-04', 'UNCHECKED', CHECKED)]
NOW = dt.datetime(2026, 12, 5, 2, 0, tzinfo=dt.timezone.utc)
WINDOW = 3


@pytest.fixture(autouse=True)
def small_window(monkeypatch):
    monkeypatch.setattr(pub, 'INTRADAY_XSECTION_BARS', WINDOW)


def conn_of(bars=None, prices=None, timeframes=None, quality=None, changes=None, now=NOW):
    return FakeConn(list(PRICES if prices is None else prices), BROKERS, UNIVERSE,
                    intraday=list(BARS if bars is None else bars), timeframes=TIMEFRAMES if timeframes is None else timeframes,
                    quality=QUALITY if quality is None else quality, changes=changes, now=now)


def run(mode, conn, bucket=None, **kw):
    bucket = bucket or FakeBucket()
    p = pub.Publisher(conn, bucket, today=TODAY)
    p.run(mode, **kw)
    return p, bucket


def state(bucket):
    return bucket.get_json('state.json')


def xfile(bucket, name):
    entry = state(bucket)['xsection'][name]
    return entry, bucket.get_json(entry['key'][len('v1/'):])


def ts(*wib):
    return int(dt.datetime(*wib, tzinfo=JKT).timestamp())


def built(conn, since=0):
    """The timeframes whose bars an INTRADAY_XSECTION_SQL statement read since statement `since`."""
    return [params[1] for sql, params in conn.calls[since:] if sql == pub.INTRADAY_XSECTION_SQL]


def test_one_file_per_timeframe_with_bars_per_year_holding_the_newest_bars_of_every_published_ticker():
    conn = conn_of()
    p, bucket = run('backfill', conn)
    s = state(bucket)
    assert sorted(n for n in s['xsection'] if n.startswith('intraday-')) == ['intraday-1h', 'intraday-5m']
    entry, doc = xfile(bucket, 'intraday-5m')
    assert {k: doc[k] for k in ('schema_version', 'dataset', 'name', 'timeframe', 'timezone', 'utc_offset_seconds',
                                'bars_per_year', 'window_bars', 'columns')} == {
        'schema_version': pub.SCHEMA_VERSION, 'dataset': 'intraday', 'name': 'intraday-5m', 'timeframe': '5m',
        'timezone': 'Asia/Jakarta', 'utc_offset_seconds': 25200, 'bars_per_year': 16017, 'window_bars': WINDOW,
        'columns': ['t', 'ts', 'o', 'h', 'l', 'c', 'v']}
    # ticker (code point order) then ts ascending although the statement gives the tickers reversed and bars newest
    # first; BBCA's newest WINDOW of its five bars; GONE is outside the universe; NEWS and XIDX have no bar
    assert doc['t'] == ['BBCA'] * 3 + ['BBRI'] * 2 + ['IHSG']
    assert doc['ts'] == [ts(2026, 12, 4, 9, 0), ts(2026, 12, 4, 9, 5), ts(2026, 12, 4, 15, 55),
                         ts(2026, 12, 2, 9, 0), ts(2026, 12, 3, 9, 0), ts(2026, 12, 3, 9, 0)]
    assert (doc['o'], doc['h'], doc['l'], doc['c'], doc['v']) == (
        [102.0, 103.0, 104.0, 50.0, 51.0, 7000.0], [103.0, 104.0, 105.0, 51.0, 52.0, 7001.0],
        [101.0, 102.0, 103.0, 49.0, 50.0, 6999.0], [102.0, 103.0, 104.0, 50.0, 51.0, 7000.0], [100.0] * 6)
    assert doc['tickers'] == [
        {'t': 'BBCA', 'first': ts(2026, 12, 4, 9, 0), 'last': ts(2026, 12, 4, 15, 55), 'rows': 3,
         'last_session': '2026-12-04', 'daily_last_session': '2026-12-04', 'lagging': False},
        # BBRI's newest daily row has volume 0: its newest traded session is 2026-12-03, as its bars
        {'t': 'BBRI', 'first': ts(2026, 12, 2, 9, 0), 'last': ts(2026, 12, 3, 9, 0), 'rows': 2,
         'last_session': '2026-12-03', 'daily_last_session': '2026-12-03', 'lagging': False},
        # an index has no daily volume: its newest final row; its bars stop a session earlier
        {'t': 'IHSG', 'first': ts(2026, 12, 3, 9, 0), 'last': ts(2026, 12, 3, 9, 0), 'rows': 1,
         'last_session': '2026-12-03', 'daily_last_session': '2026-12-04', 'lagging': True}]
    # the failures and BEFORE_DEPTH inside the span (2026-12-02 .. 2026-12-04); a pass status and 2026-12-01 are not
    assert doc['sessions'] == {'incomplete': ['2026-12-03'], 'before_depth': ['2026-12-02']}
    assert (entry['rows'], entry['as_of']) == (6, '2026-12-04')
    assert s['intraday'] == {'5m': {'through': '2026-12-04', 'bars_per_year': 16017, 'window_bars': WINDOW},
                             '1h': {'through': '2026-12-04', 'bars_per_year': 1766, 'window_bars': WINDOW}}
    one = xfile(bucket, 'intraday-1h')[1]
    assert one['t'] == ['BBCA', 'IHSG'] and one['sessions'] == {'incomplete': [], 'before_depth': []}
    assert [e['lagging'] for e in one['tickers']] == [False, False]
    # the bars are the per-ticker intraday files' bars: ts is their t, the prices theirs
    m = bucket.get_json('manifest/BBCA.json')['intraday']['5m']
    current = bucket.get_json(m['files']['current']['key'][len('v1/'):])
    assert current['t'][-WINDOW:] == doc['ts'][:3] and current['c'][-WINDOW:] == doc['c'][:3]
    assert pub.verify(conn, bucket) == 0


def test_the_name_is_one_terminal_api_serves_and_a_timeframe_it_cannot_name_gets_no_file():
    spec = importlib.util.spec_from_file_location('terminal_api_bucket', ROOT / 'apps/terminal-api/app/bucket.py')
    reader = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(reader)
    for tf in ('5m', '15m', '1h', '4h'):
        assert reader.XSECTION_NAME.fullmatch(pub.intraday_xsection_name(tf))
    assert [pub.intraday_xsection_name(tf) for tf in ('1d', 'M5', '5 m', '', None, '1234m')] == [None] * 6
    conn = conn_of(timeframes=TIMEFRAMES + [('1D', 252)])
    _, bucket = run('intraday', conn)
    assert sorted(state(bucket)['intraday']) == ['1h', '5m']


def test_terminal_api_serves_the_index_entries_and_the_intraday_field_as_written():
    spec = importlib.util.spec_from_file_location('terminal_api_bucket', ROOT / 'apps/terminal-api/app/bucket.py')
    reader = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(reader)
    _, bucket = run('intraday', conn_of())
    s = state(bucket)
    assert reader.xsection_index(s['xsection']) == s['xsection'] == pub.xsection_entries(s['xsection'])
    assert reader.intraday_index(s['intraday']) == s['intraday']
    assert 'intraday' in reader.STATE_FIELDS and 'intraday_xsection_stamps' not in reader.STATE_FIELDS


def test_no_intraday_timeframe_reads_nothing_and_writes_an_empty_field():
    conn = conn_of(timeframes=[])
    _, bucket = run('backfill', conn)
    assert state(bucket)['intraday'] == {} and not [n for n in state(bucket)['xsection'] if n.startswith('intraday-')]
    assert pub.DAILY_LAST_TRADED_SQL not in conn.statements and pub.INTRADAY_XSECTION_SQL not in conn.statements


@pytest.mark.parametrize('mode,args', [('events', {}), ('logos', {}), ('packs', {}), ('watchlist', {}),
                                       ('broker-range', {'start_from': '2026-01-01', 'end_to': '2026-12-31'})])
def test_modes_that_do_not_rebuild_carry_the_files_and_the_field_forward(mode, args):
    conn = conn_of()
    _, bucket = run('backfill', conn)
    before = state(bucket)
    n = len(conn.calls)
    run(mode, conn, bucket, **args)
    after = state(bucket)
    assert {k: v for k, v in after['xsection'].items() if k.startswith('intraday-')} == \
           {k: v for k, v in before['xsection'].items() if k.startswith('intraday-')}
    assert after['intraday'] == before['intraday'] and after['intraday_xsection_stamps'] == before['intraday_xsection_stamps']
    assert built(conn, n) == [] and not any(sql == pub.DAILY_LAST_TRADED_SQL for sql, _ in conn.calls[n:])


def test_backfill_and_intraday_rebuild_every_file_and_unchanged_data_puts_nothing():
    conn = conn_of()
    _, bucket = run('intraday', conn)
    keys = {n: e['key'] for n, e in state(bucket)['xsection'].items() if n.startswith('intraday-')}
    for mode in ('backfill', 'intraday'):
        n, puts = len(conn.calls), len(bucket.puts)
        run(mode, conn, bucket)
        assert sorted(built(conn, n)) == ['1h', '5m']
        assert not [k for k in bucket.puts[puts:] if k.startswith('xsection/intraday-')]   # the same bytes, the same key
        assert {n: e['key'] for n, e in state(bucket)['xsection'].items() if n.startswith('intraday-')} == keys


def test_a_daily_run_rebuilds_only_the_files_whose_data_changed():
    conn = conn_of()
    _, bucket = run('backfill', conn)
    first = state(bucket)
    # nothing changed: no file is built (no intraday statement but the stamp's)
    n = len(conn.calls)
    run('daily', conn, bucket)
    assert built(conn, n) == [] and state(bucket)['xsection']['intraday-5m'] == first['xsection']['intraday-5m']
    # a change record of the 5m series only: the 5m file, with the new bar; the 1h file is not read
    conn.intraday.append(bar('BBCA', '5m', 2026, 12, 5, 9, 0, 105.0))
    conn.changes = [('BBCA', '5m', conn.intraday[-1][2], NOW + dt.timedelta(minutes=5))]
    conn.now = NOW + dt.timedelta(minutes=10)
    n = len(conn.calls)
    run('daily', conn, bucket)
    assert built(conn, n) == ['5m']
    entry, doc = xfile(bucket, 'intraday-5m')
    assert doc['ts'][:3] == [ts(2026, 12, 4, 9, 5), ts(2026, 12, 4, 15, 55), ts(2026, 12, 5, 9, 0)]
    assert entry['as_of'] == state(bucket)['intraday']['5m']['through'] == '2026-12-05'
    assert state(bucket)['xsection']['intraday-1h'] == first['xsection']['intraday-1h']
    # the daily table moved (BBRI traded on 2026-12-04 after all): every file's stamp, BBRI now lags in 5m
    conn.prices.append(('BBRI', '2026-12-05', 50.0, 52.0, 49.0, 51.0, 300.0))
    conn.changes, conn.now = [], NOW + dt.timedelta(hours=7)
    n, puts = len(conn.calls), len(bucket.puts)
    run('daily', conn, bucket)
    assert sorted(built(conn, n)) == ['1h', '5m']
    bbri = next(e for e in xfile(bucket, 'intraday-5m')[1]['tickers'] if e['t'] == 'BBRI')
    assert (bbri['daily_last_session'], bbri['lagging']) == ('2026-12-05', True)
    # the 1h file holds no BBRI bar and BBCA's and IHSG's daily sessions did not change: the same bytes, not put again
    assert [k.split('.')[0] for k in bucket.puts[puts:] if k.startswith('xsection/intraday-')] == ['xsection/intraday-5m']
    # the loader rewrote the 1h quality rows (a write of its bars): that file's stamp only
    conn.quality = QUALITY + [('1h', '2026-12-05', 'COMPLETE', '2026-12-05 10:38:26+00')]
    n = len(conn.calls)
    run('daily', conn, bucket)
    assert built(conn, n) == ['1h']
    # bars per year shift (UD175 B): the file carries the new value and so does state.json
    conn.timeframes = [('5m', 16022), ('1h', 1766), ('15m', None)]
    n = len(conn.calls)
    run('daily', conn, bucket)
    assert built(conn, n) == ['5m'] and xfile(bucket, 'intraday-5m')[1]['bars_per_year'] == 16022
    assert state(bucket)['intraday']['5m']['bars_per_year'] == 16022
    assert pub.verify(conn, bucket) == 0


def series_reads(conn, since=0):
    """The (ticker, timeframe) whose newest bar a run asked for: one statement per planned series."""
    return [tuple(params) for sql, params in conn.calls[since:] if sql == pub.INTRADAY_LAST_SQL]


def test_the_records_of_the_last_load_are_published_once_not_on_every_run_inside_the_overlap():
    # PUBLISHER-SPEED-2 P1 (ERRORS M1064): the mark in state.json is the newest changed_at read, so the records of the
    # last load stay inside the 6-hour overlap until the next load. Every run planned them again (3,424 series on dev,
    # 4 to 5.5 minutes) and rebuilt each timeframe's cross-sectional file, with nothing written
    load = NOW - dt.timedelta(hours=1)
    conn = conn_of(changes=[('BBCA', '5m', BARS[2][2], load), ('BBRI', '5m', BARS[6][2], load),
                            ('BBCA', '1h', BARS[9][2], load)])
    _, bucket = run('backfill', conn)
    m = bucket.get_json('manifest/BBCA.json')['intraday']
    assert m['5m']['changed_at'] == m['1h']['changed_at'] == load.isoformat()
    assert 'changed_at' not in bucket.get_json('manifest/IHSG.json')['intraday']['5m']      # no record of that series
    # the first daily run after it: the mark is the backfill's own time, every record is inside the overlap and already
    # published: no series is read and no file is built (this run writes the manifests for the price stamps it adds)
    conn.now = NOW + dt.timedelta(minutes=30)
    n, puts = len(conn.calls), len(bucket.puts)
    p, _ = run('daily', conn, bucket)
    assert series_reads(conn, n) == [] and built(conn, n) == []
    assert not [k for k in bucket.puts[puts:] if k.startswith(('intraday/', 'xsection/intraday-'))]
    # and so on every later run inside the overlap: no manifest is written either
    conn.now = NOW + dt.timedelta(hours=3)
    n, puts = len(conn.calls), len(bucket.puts)
    run('daily', conn, bucket)
    assert series_reads(conn, n) == [] and built(conn, n) == []
    assert not [k for k in bucket.puts[puts:] if k.startswith(('manifest/', 'intraday/', 'xsection/intraday-'))]
    assert pub.verify(conn, bucket) == 0


def test_a_record_committed_late_is_still_published_and_only_its_series():
    # a loader statement that committed after the publisher read the table carries a changed_at before the run's mark:
    # it is newer than what its series was published for, so the overlap finds it and the plan keeps it
    load = NOW - dt.timedelta(hours=1)
    conn = conn_of(changes=[('BBCA', '5m', BARS[2][2], load), ('BBRI', '5m', BARS[6][2], load)])
    _, bucket = run('backfill', conn)
    late = NOW - dt.timedelta(minutes=20)                               # before the backfill's mark (NOW)
    conn.intraday.append(bar('BBRI', '5m', 2026, 12, 4, 9, 0, 52.0))
    conn.changes = [('BBCA', '5m', BARS[2][2], load), ('BBRI', '5m', conn.intraday[-1][2], late)]
    conn.now = NOW + dt.timedelta(minutes=30)
    n = len(conn.calls)
    run('daily', conn, bucket)
    assert series_reads(conn, n) == [('BBRI', '5m')] and built(conn, n) == ['5m']
    assert bucket.get_json('manifest/BBRI.json')['intraday']['5m']['changed_at'] == late.isoformat()
    n = len(conn.calls)
    run('daily', conn, bucket)                                          # published: not again
    assert series_reads(conn, n) == [] and built(conn, n) == []
    assert pub.verify(conn, bucket) == 0


def test_a_planned_series_whose_files_did_not_change_does_not_rebuild_its_timeframes_file():
    # a change record whose bars are the published ones (the loader wrote the same values again): the series takes the
    # new mark, its files keep their keys, and the timeframe's cross-sectional file is not read
    conn = conn_of()
    _, bucket = run('backfill', conn)
    conn.changes = [('BBCA', '1h', BARS[9][2], NOW + dt.timedelta(minutes=5))]
    conn.now = NOW + dt.timedelta(minutes=10)
    n, puts = len(conn.calls), len(bucket.puts)
    run('daily', conn, bucket)
    assert series_reads(conn, n) == [('BBCA', '1h')] and built(conn, n) == []
    assert not [k for k in bucket.puts[puts:] if k.startswith('intraday/')]
    assert bucket.get_json('manifest/BBCA.json')['intraday']['1h']['changed_at'] == (NOW + dt.timedelta(minutes=5)).isoformat()


def test_a_new_file_and_a_missing_object_are_built_by_daily():
    conn = conn_of()
    _, bucket = run('backfill', conn)
    key = state(bucket)['xsection']['intraday-1h']['key'][len('v1/'):]
    body = bucket.objects.pop(key)                                     # deleted by hand
    s = state(bucket)
    del s['xsection']['intraday-5m']                                   # a publication before the file existed
    bucket.put('state.json', json.dumps(s).encode(), 'application/json')
    n = len(conn.calls)
    run('daily', conn, bucket)
    assert sorted(built(conn, n)) == ['1h', '5m'] and bucket.objects[key] == body
    assert sorted(state(bucket)['intraday']) == ['1h', '5m']


def test_the_first_daily_run_after_the_change_builds_every_file():
    """The publication before this change has no `intraday` field and no intraday files."""
    conn = conn_of()
    _, bucket = run('backfill', conn)
    s = state(bucket)
    for name in [n for n in s['xsection'] if n.startswith('intraday-')]:
        del s['xsection'][name]
    for field in ('intraday', 'intraday_xsection_stamps'):
        del s[field]
    bucket.put('state.json', json.dumps(s).encode(), 'application/json')
    n = len(conn.calls)
    run('daily', conn, bucket)
    assert sorted(built(conn, n)) == ['1h', '5m'] and sorted(state(bucket)['intraday']) == ['1h', '5m']


def test_a_timeframe_the_database_no_longer_has_loses_its_file_after_the_wait():
    conn = conn_of()
    _, bucket = run('backfill', conn)
    key = state(bucket)['xsection']['intraday-1h']['key'][len('v1/'):]
    conn.timeframes = [('5m', 16017)]
    p, _ = run('daily', conn, bucket)
    s = state(bucket)
    assert 'intraday-1h' not in s['xsection'] and '1h' not in s['intraday'] and '1h' not in s['intraday_xsection_stamps']
    assert key in p.replaced and key not in bucket.objects
    # a mode that does not rebuild keeps what is published; with no timeframe readable nothing is dropped
    conn.timeframes = []
    run('daily', conn, bucket)
    assert sorted(state(bucket)['intraday']) == ['5m']


def test_a_failed_file_keeps_its_entry_and_is_built_again_by_the_next_daily_run(monkeypatch):
    conn = conn_of()
    _, bucket = run('backfill', conn)
    before = state(bucket)
    conn.intraday.append(bar('BBCA', '5m', 2026, 12, 5, 9, 0, 105.0))
    conn.changes = [('BBCA', '5m', conn.intraday[-1][2], NOW + dt.timedelta(minutes=5))]
    conn.now = NOW + dt.timedelta(minutes=10)
    real = pub.Publisher.xsection_intraday

    def failing(self, tf, *rest):
        if tf == '5m':
            raise RuntimeError('statement timeout')
        return real(self, tf, *rest)
    monkeypatch.setattr(pub.Publisher, 'xsection_intraday', failing)
    p, _ = run('daily', conn, bucket)
    after = state(bucket)
    assert p.xsection_failed == ['intraday-5m'] and pub.partial_files(p) == ['intraday-5m']
    assert after['xsection']['intraday-5m'] == before['xsection']['intraday-5m']
    assert after['intraday']['5m'] == before['intraday']['5m'] and after['intraday_xsection_stamps']['5m'] is None
    monkeypatch.setattr(pub.Publisher, 'xsection_intraday', real)
    conn.changes, conn.now = [], NOW + dt.timedelta(hours=7)          # no change record any more: the lost stamp
    n = len(conn.calls)
    run('daily', conn, bucket)
    assert built(conn, n) == ['5m'] and state(bucket)['intraday']['5m']['through'] == '2026-12-05'


def test_a_series_whose_bar_times_repeat_fails_its_file():
    bars = BARS + [bar('BBRI', '5m', 2026, 12, 3, 9, 0, 51.0)]           # the same bar time twice
    p, bucket = run('intraday', conn_of(bars=bars))
    assert p.xsection_failed == ['intraday-5m'] and 'intraday-5m' not in state(bucket)['xsection']
    assert sorted(state(bucket)['intraday']) == ['1h']


def xsection_problems(conn, bucket, capsys):
    """verify, then the problems it logged for the intraday files: {name: problems}. (A bar change also shows on its
    per-ticker intraday file, a daily change on the price file: verify's count is not this file's alone.)"""
    capsys.readouterr()
    pub.verify(conn, bucket)
    return {e['name']: e['problems'] for e in map(json.loads, capsys.readouterr().out.splitlines())
            if e['event'] == 'verify_mismatch' and e.get('dataset') == 'xsection' and e['name'].startswith('intraday-')}


def test_verify_finds_a_file_that_differs_from_the_table(capsys):
    conn = conn_of()
    _, bucket = run('backfill', conn)
    assert pub.verify(conn, bucket) == 0
    conn.intraday[4] = bar('BBCA', '5m', 2026, 12, 4, 15, 55, 140.0)    # a close corrected after the publication
    found = xsection_problems(conn, bucket, capsys)
    assert list(found) == ['intraday-5m'] and len(found['intraday-5m']) == 1
    assert found['intraday-5m'][0].startswith('BBCA: rows (3, ')
    conn.intraday[4] = BARS[4]
    conn.prices.append(('BBRI', '2026-12-05', 50.0, 52.0, 49.0, 51.0, 300.0))   # BBRI traded after the publication
    found = xsection_problems(conn, bucket, capsys)
    assert list(found) == ['intraday-5m'] and found['intraday-5m'][0].startswith('BBRI: entry ')
    conn.prices.pop()
    conn.quality = QUALITY + [('5m', '2026-12-04', 'INCOMPLETE', CHECKED)]       # a session marked after it
    assert xsection_problems(conn, bucket, capsys) == {
        'intraday-5m': ['sessions differ from price_stock_idx_intraday_quality']}
    conn.quality = QUALITY
    conn.intraday.append(bar('BBRI', '5m', 2026, 12, 4, 9, 0, 52.0))      # a bar loaded after the publication
    found = xsection_problems(conn, bucket, capsys)
    assert list(found) == ['intraday-5m'] and found['intraday-5m'][0].startswith('BBRI: ')
    conn.intraday.append(bar('NEWS', '1h', 2026, 12, 4, 9, 0, 10.0))      # a ticker's first bars
    assert xsection_problems(conn, bucket, capsys)['intraday-1h'] == ['NEWS: in SQL, not in the file']
    del conn.intraday[-2:]
    s = state(bucket)
    s['intraday']['1h']['bars_per_year'] = 1767                         # state.json and the file disagree
    bucket.put('state.json', json.dumps(s).encode(), 'application/json')
    assert xsection_problems(conn, bucket, capsys) == {'intraday-1h': ['bars_per_year is 1766, expected 1767']}
    s['intraday']['1h']['bars_per_year'] = 1766
    bucket.put('state.json', json.dumps(s).encode(), 'application/json')
    assert pub.verify(conn, bucket) == 0


def test_the_stamp_follows_the_window_and_the_form():
    conn = conn_of()
    p = pub.Publisher(conn, FakeBucket(), today=TODAY)
    series, timeframes, _ = p.intraday_plan('daily', {t: pub.data_kind(k) for t, _, k, *_ in UNIVERSE}, {})
    kind = {t: pub.data_kind(k) for t, _, k, *_ in UNIVERSE}
    _, stamps, daily = p.intraday_xsection_plan('daily', kind, timeframes, [], {}, None, {})
    assert daily == {'BBCA': '2026-12-04', 'BBRI': '2026-12-03', 'IHSG': '2026-12-04', 'NEWS': '2026-12-04',
                     'XIDX': '2026-12-04'}
    pub.INTRADAY_XSECTION_BARS = WINDOW + 1                            # restored by the small_window fixture
    assert p.intraday_xsection_plan('daily', kind, timeframes, [], {}, None, {})[1] != stamps
    assert len({stamps['5m'], stamps['1h']}) == 2 and all(len(s) == 16 for s in stamps.values())
    assert hashlib.sha256(b'').hexdigest() not in stamps.values()
