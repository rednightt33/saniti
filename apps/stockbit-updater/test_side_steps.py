"""EXEC-STOCKBIT-DAILY-SPEED P2 (the user 2026-12-15: "Langkah event dan daftar saham jalan bersamaan dengan langkah
hitung"): the event load and the stock lists run beside the broker fetch and the Feature steps, the Radar waits for
them, a failed event load still fails the round, a stock-list failure stays a warning, and a failed or stopped round
stops the event load. No database and no Stockbit: main() runs with every step replaced."""
from __future__ import annotations

import threading
import time
from datetime import datetime, timedelta, timezone

import pytest

import updater
from test_round_end import Conn, ended


class FakeProc:
    def __init__(self):
        self.terminated = False

    def poll(self):
        return 0 if self.terminated else None

    def terminate(self):
        self.terminated = True

    def wait(self, timeout=None):
        return 0

    def kill(self):
        self.terminated = True


@pytest.fixture
def rnd(monkeypatch, tmp_path):
    log, sent, conns, order = [], [], [], []
    events_started = threading.Event()
    state = {'proc': FakeProc(), 'lists_conn': None}

    def connect(purpose='stockbit-updater', timeout_ms=900000):
        conns.append(Conn(log)); return conns[-1]

    class Loader:
        def __init__(self, *a, **k):
            pass

        def run(self, verify_date=None):
            order.append('broker_start')
            assert events_started.wait(5), 'the event load did not start beside the broker fetch'
            order.append('broker_end')
            return {'dates': ['2026-12-11'], 'rows': 1}

    def run_events(token, started=None):
        order.append('events_start')
        if started:
            started(state['proc'])
        events_started.set()
        time.sleep(0.2)
        if state.get('events_fail'):
            raise RuntimeError('Event load failed (exit 1): boom')
        order.append('events_end')
        return {'reconcile_corporate_action': {'new': 1, 'changed': 0, 'removed': 0}, 'committed': {}}

    def lists_run(conn, token, execution_id, emit):
        state['lists_conn'] = conn
        if state.get('lists_fail'):
            raise RuntimeError('lists boom')
        order.append('lists_end')
        return {'status': 'SUCCESS'}

    def radar(emit, events_changed=False):
        order.append(('radar', events_changed)); return {'tickers': 0}

    monkeypatch.setattr(updater, 'connect', connect)
    monkeypatch.setattr(updater, 'notify', sent.append)
    monkeypatch.setattr(updater, 'HEARTBEAT_SECONDS', 3600)
    monkeypatch.setattr(updater, 'FINISH_WAITS', (0,))
    monkeypatch.setattr(updater, 'token_expiry', lambda t: datetime.now(timezone.utc) + timedelta(days=1))
    monkeypatch.setattr(updater.broker_import, 'BrokerImport', Loader)
    monkeypatch.setattr(updater, 'run_events', run_events)
    monkeypatch.setattr(updater.stock_lists, 'run', lists_run)
    monkeypatch.setattr(updater.refresh, 'refresh_broker_features', lambda emit: (order.append('features'), {'changed_dates': ['2026-12-11']})[1])
    monkeypatch.setattr(updater.refresh, 'index_needed', lambda changed: True)
    monkeypatch.setattr(updater.refresh, 'refresh_index', lambda emit: (order.append('index'), {})[1])
    monkeypatch.setattr(updater.refresh, 'refresh_index_entities', lambda emit: {})
    monkeypatch.setattr(updater.refresh, 'refresh_radar', radar)
    monkeypatch.setattr(updater, 'refresh_table_status', lambda: 1)
    monkeypatch.setenv('STATE_DIR', str(tmp_path))
    monkeypatch.setenv('STOCKBIT_TOKEN', 'a.b.c')
    monkeypatch.setenv('UPDATER_MODE', 'APPLY')
    return log, sent, conns, order, state


def test_events_run_beside_the_broker_fetch_and_the_radar_waits_for_them(rnd):
    log, sent, conns, order, state = rnd
    assert updater.main() == 0
    assert order.index('events_start') < order.index('broker_end')          # started before the broker fetch ended
    radar = next(i for i, x in enumerate(order) if isinstance(x, tuple))
    assert order.index('events_end') < radar and order.index('lists_end') < radar
    assert order[radar] == ('radar', True)                                  # the round's events reach the Radar
    (end,) = ended(log)
    assert end['status'] == 'SUCCESS' and len(sent) == 1
    fields = [p for sql, p in log if 'SET events' in sql or 'SET stock_lists' in sql]
    assert len(fields) == 2                                                 # both recorded by the main thread


def test_the_stock_lists_use_a_connection_of_their_own(rnd):
    log, sent, conns, order, state = rnd
    assert updater.main() == 0
    assert state['lists_conn'] is not None and state['lists_conn'] is not conns[0] and state['lists_conn'].closed


def test_a_failed_event_load_still_fails_the_round_and_the_radar_does_not_run(rnd):
    log, sent, conns, order, state = rnd
    state['events_fail'] = True
    assert updater.main() == 1
    (end,) = ended(log)
    assert end['status'] == 'FAILED' and 'Event load failed' in end['last_error']
    assert not any(isinstance(x, tuple) for x in order) and len(sent) == 1


def test_a_stock_list_failure_is_a_warning_and_the_round_goes_on(rnd):
    log, sent, conns, order, state = rnd
    state['lists_fail'] = True
    assert updater.main() == 0
    assert any(isinstance(x, tuple) for x in order)
    (lists,) = [p['stock_lists'] for sql, p in log if 'SET stock_lists' in sql]
    assert 'lists boom' in lists.obj['failed']


def test_the_trade_flow_runs_after_the_broker_load_and_its_failure_is_a_warning(rnd, monkeypatch):
    """EXEC-STOCKBIT-FLOW F4 (UD640): on the loader's own fetcher, before the Features; recorded in `broker.trade_flow`."""
    log, sent, conns, order, state = rnd

    def flow(pg, get_json, emit):
        order.append('trade_flow')
        if state.get('flow_fail'):
            raise OSError('flow boom')
        return {'dates': ['2026-12-11'], 'rows': 9, 'failed': {}}
    monkeypatch.setattr(updater.trade_flow_day, 'run', flow)
    for fail, expected in ((False, {'dates': ['2026-12-11'], 'rows': 9, 'failed': {}}), (True, {'error': 'OSError: flow boom'})):
        state['flow_fail'] = fail
        del log[:], order[:]
        assert updater.main() == 0
        assert order.index('broker_end') < order.index('trade_flow') < order.index('features')
        saved = [p['broker'].obj for sql, p in log if 'SET broker' in sql and isinstance(p, dict) and 'broker' in p]
        assert saved[-1]['trade_flow'] == expected
        assert ended(log)[-1]['status'] == 'SUCCESS'


def test_a_failed_broker_fetch_stops_the_event_load(rnd, monkeypatch):
    log, sent, conns, order, state = rnd

    class Broken:
        def __init__(self, *a, **k):
            pass

        def run(self, verify_date=None):
            time.sleep(0.05)
            raise ValueError('Missing summary/date mismatch')
    monkeypatch.setattr(updater.broker_import, 'BrokerImport', Broken)
    assert updater.main() == 1
    assert state['proc'].terminated                                         # its one transaction rolls back
    (end,) = ended(log)
    assert end['status'] == 'FAILED' and 'Missing summary' in end['last_error']


def test_a_stop_before_the_subprocess_starts_terminates_it_when_it_starts():
    side = updater.SideSteps('a.b.c', 'r1', open_conn=lambda: None)
    side.stop()
    proc = FakeProc()
    side._started(proc)
    assert proc.terminated
