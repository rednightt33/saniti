"""EXEC-STOCKBIT-DAILY-SPEED B2 (UD545): Feature 02 and 06 in batches over a few reused connections, and the shadow
comparison of the equality gate. No database needed: connections are fakes that record what they ran; the SQL of the
batch functions is rehearsed on PostgreSQL 16 (migration 20261215_020, EXEC.md EXEC-STOCKBIT-DAILY-SPEED)."""
from __future__ import annotations

import threading
from datetime import date

import pytest

import refresh

D1, D2 = date(2026, 12, 10), date(2026, 12, 11)


class Rows(list):
    def fetchone(self):
        return self[0] if self else None

    def fetchall(self):
        return list(self)


class Conn:
    """one connection: records statements; `fail` names a ticker whose batch raises"""

    def __init__(self, log, fail=None, missing=()):
        self.log, self.fail, self.missing = log, fail, set(missing)
        self.commits = self.rollbacks = 0
        self.closed = False

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.close()
        return False

    def close(self):
        self.closed = True

    def commit(self):
        self.commits += 1

    def rollback(self):
        self.rollbacks += 1

    def execute(self, sql, params=None):
        if sql.startswith('SET LOCAL'):
            return Rows([])
        if 'to_regprocedure' in sql:
            return Rows([(None if params[0] in self.missing else params[0],)])
        if 'FROM pg_attribute' in sql:
            return Rows([('date',), ('ticker',), ('net_value_20d',)])
        if sql.startswith('TRUNCATE'):
            self.log.append(('truncate', sql))
            return Rows([])
        if 'EXCEPT ALL' in sql:
            self.log.append(('compare', sql))
            return Rows([(0, 0, 7, 7)])
        if isinstance(params, dict) and 't' in params:
            if self.fail in params['t']:
                raise RuntimeError(f'batch of {self.fail} failed')
            self.log.append(('batch', sql, tuple(params['t']), tuple(params['d']), threading.get_ident()))
            return Rows([(len(params['t']) * 3,)])
        raise AssertionError(f'unexpected statement {sql[:80]}')


class Pool:
    def __init__(self, fail=None, missing=()):
        self.log, self.conns, self.fail, self.missing = [], [], fail, missing

    def connect(self):
        c = Conn(self.log, self.fail, self.missing)
        self.conns.append(c)
        return c


@pytest.fixture
def pool(monkeypatch):
    p = Pool()
    monkeypatch.setattr(refresh, 'connect', p.connect)
    return p


def pairs(n, d=D1):
    return [(f'T{i:03d}', d) for i in range(n)]


def test_chunks_keep_ticker_order_and_size():
    parts = refresh.chunks([('BBB', D1), ('AAA', D2), ('CCC', None)], 2)
    assert parts == [[('AAA', D2), ('BBB', D1)], [('CCC', None)]]
    assert [len(p) for p in refresh.chunks(pairs(25), 10)] == [10, 10, 5]


def test_batch_mode_default_and_refusal(monkeypatch):
    monkeypatch.delenv('FEATURE_BATCH_MODE', raising=False)
    assert refresh.batch_mode() == 'OFF'
    monkeypatch.setenv('FEATURE_BATCH_MODE', 'shadow')
    assert refresh.batch_mode() == 'SHADOW'
    monkeypatch.setenv('FEATURE_BATCH_MODE', 'FAST')
    with pytest.raises(refresh.RefreshFailed, match='FEATURE_BATCH_MODE must be one of OFF, SHADOW, ON'):
        refresh.batch_mode()


def test_run_pool_sends_every_ticker_once_over_reused_connections(pool):
    events = []
    rows = refresh.run_pool(refresh.F02_BATCH, pairs(95), lambda e, **kw: events.append((e, kw)), 'f02_progress',
                            size=10, workers=4)
    batches = [x for x in pool.log if x[0] == 'batch']
    sent = [t for b in batches for t in b[2]]
    assert sorted(sent) == [t for t, _ in pairs(95)] and len(sent) == 95
    assert all(b[3] == (D1,) * len(b[2]) for b in batches)
    assert len(batches) == 10 and rows == 95 * 3
    assert len(pool.conns) <= 4 and all(c.closed for c in pool.conns)       # reused, then closed
    assert sum(c.commits for c in pool.conns) == 10                         # one transaction per batch
    assert events[-1] == ('f02_progress', {'done': 95, 'of': 95, 'seconds': events[-1][1]['seconds']})


def test_run_pool_failure_stops_later_batches_and_raises(monkeypatch):
    p = Pool(fail='T020')
    monkeypatch.setattr(refresh, 'connect', p.connect)
    with pytest.raises(refresh.RefreshFailed, match='batch of T020 failed'):
        refresh.run_pool(refresh.F06_BATCH, pairs(50), lambda e, **kw: None, 'f06_progress', size=10, workers=1)
    sent = [t for x in p.log if x[0] == 'batch' for t in x[2]]
    assert sent == [t for t, _ in pairs(20)]                     # batches after the failed one never started
    assert p.conns[0].rollbacks == 1 and p.conns[0].closed


def test_run_pool_nothing_to_do(pool):
    assert refresh.run_pool(refresh.F02_BATCH, [], lambda e, **kw: None, 'x') == 0
    assert pool.conns == []


def test_shadow_compare_reads_the_columns_and_skips_calculated_at(pool):
    out = refresh.shadow_compare(refresh.F02, refresh.SHADOW_F02, 'date', pairs(3))
    assert out == {'only_public': 0, 'only_shadow': 0, 'public_rows': 7, 'shadow_rows': 7, 'equal': True}
    sql = [x[1] for x in pool.log if x[0] == 'compare'][0]
    assert 'r.date, r.ticker, r.net_value_20d' in sql and 'calculated_at' not in sql
    assert 'EXCEPT ALL' in sql and refresh.SHADOW_F02 in sql and 'r.date >= k.p_from' in sql


def test_shadow_run_writes_the_shadow_tables_and_never_raises(monkeypatch):
    p = Pool()
    monkeypatch.setattr(refresh, 'connect', p.connect)
    events = []
    out = refresh.shadow_run(pairs(12), lambda e, **kw: events.append((e, kw)))
    assert out['equal'] is True and out['f02']['written'] == 36 and out['f06']['written'] == 36
    kinds = [x[0] for x in p.log]
    assert kinds[0] == 'truncate' and 'shadow."Feature_02_Broker_Rolling"' in p.log[0][1]
    statements = [x[1] for x in p.log if x[0] == 'batch']
    assert all('feature_02_insert' in s for s in statements[:2]) and all('feature_06_insert' in s for s in statements[2:])
    assert events[-1][0] == 'batch_shadow'
    p2 = Pool(missing=('public.feature_02_insert(text[],date[],regclass,regclass)',))
    monkeypatch.setattr(refresh, 'connect', p2.connect)
    out = refresh.shadow_run(pairs(3), lambda e, **kw: None)
    assert out['equal'] is False and 'migration 20261215_020 is not applied' in out['error']
    assert not [x for x in p2.log if x[0] == 'batch']


class Round:
    """refresh_broker_features with every database call faked; `seq` keeps the order of the steps"""

    def __init__(self, monkeypatch, mode, missing=()):
        self.seq = []
        monkeypatch.setenv('FEATURE_BATCH_MODE', mode)
        monkeypatch.setattr(refresh, 'changed_dates', lambda emit: [D1])
        monkeypatch.setattr(refresh, 'analyze', lambda t: self.seq.append(('analyze', t)))
        monkeypatch.setattr(refresh, 'run_in', self.run_in)
        monkeypatch.setattr(refresh, 'connect', lambda: RoundConn(self, missing))
        monkeypatch.setattr(refresh, 'run_pool', lambda st, pairs, emit, event, **kw: self.seq.append(('pool', st)) or 9)
        monkeypatch.setattr(refresh, 'shadow_run', lambda pairs, emit: self.seq.append(('shadow', len(pairs))) or {'equal': True})

    def run_in(self, sql, args=(), timeout='30min'):
        self.seq.append(('run_in', sql.split('(')[0][-40:].strip()))
        if 'RECON' in sql or sql == refresh.RECON06:
            return (5, 0, 5)
        if 'count(*) FROM (SELECT DISTINCT date' in sql:
            return (4, 4)
        if 'FROM public."Feature_05' in sql and 'Feature_02' in sql:
            return (40, 40)
        return (1,)


class RoundConn:
    def __init__(self, r, missing):
        self.r, self.missing = r, set(missing)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def commit(self):
        pass

    def rollback(self):
        pass

    def execute(self, sql, params=None):
        if sql.startswith('SET LOCAL'):
            return Rows([])
        if 'refresh_feature_05' in sql:
            return Rows([(3,)])
        if sql == refresh.ROW_DIFF:
            return Rows([(3, 3, 0)])
        if 'to_regprocedure' in sql:
            return Rows([(None if params[0] in self.missing else params[0],)])
        if 'SELECT ticker, min(trade_date)' in sql:
            return Rows([('AAAA', D1), ('BBBB', D1)])
        if 'SELECT DISTINCT date' in sql:
            return Rows([(D1,)])
        raise AssertionError(sql[:80])


def steps(seq):
    out = []
    for kind, what in seq:
        if kind == 'pool':
            out.append('F02 batch' if 'feature_02' in what else 'F06 batch')
        elif kind == 'run_in' and 'refresh_feature_02' in what:
            out.append('F02 one')
        elif kind == 'run_in' and 'refresh_feature_06' in what:
            out.append('F06 one')
        elif kind == 'run_in' and 'refresh_feature_03' in what:
            out.append('F03')
        elif kind == 'shadow':
            out.append('shadow')
        elif kind == 'analyze':
            out.append('analyze ' + what.split('"')[1][:10])
    return out


def test_on_mode_runs_the_batches_between_the_same_checks(monkeypatch):
    r = Round(monkeypatch, 'ON')
    out = refresh.refresh_broker_features(lambda e, **kw: None)
    assert out['batch_mode'] == 'ON' and out['batch_shadow'] is None
    assert steps(r.seq) == ['analyze Feature_05', 'F02 batch', 'analyze Feature_02', 'F03', 'analyze Feature_03',
                            'F06 batch', 'analyze Feature_06']
    assert r.seq.index(('pool', refresh.F02_BATCH)) < min(i for i, (k, w) in enumerate(r.seq) if k == 'run_in')


def test_shadow_mode_keeps_the_old_calls_then_compares(monkeypatch):
    r = Round(monkeypatch, 'SHADOW')
    out = refresh.refresh_broker_features(lambda e, **kw: None)
    assert steps(r.seq) == ['analyze Feature_05', 'F02 one', 'F02 one', 'analyze Feature_02', 'F03',
                            'analyze Feature_03', 'F06 one', 'F06 one', 'analyze Feature_06', 'shadow']
    assert out['batch_mode'] == 'SHADOW' and out['batch_shadow'] == {'equal': True}


def test_off_mode_is_the_old_path(monkeypatch):
    r = Round(monkeypatch, 'OFF')
    out = refresh.refresh_broker_features(lambda e, **kw: None)
    assert 'shadow' not in steps(r.seq) and 'F02 batch' not in steps(r.seq)
    assert out['batch_mode'] == 'OFF'


def test_on_mode_refuses_without_the_migration(monkeypatch):
    Round(monkeypatch, 'ON', missing=('public.refresh_feature_02_batch(text[],date[])',))
    with pytest.raises(refresh.RefreshFailed, match='needs migration 20261215_020'):
        refresh.refresh_broker_features(lambda e, **kw: None)


def test_radar_ticker_step_uses_the_pool_only_in_on_mode(monkeypatch):
    import test_radar_step as rs
    for mode, pooled in (('ON', True), ('SHADOW', False), ('OFF', False)):
        fake = rs.Fake(tickers=[('AAAA', rs.D2), ('BBBB', rs.D3)])
        monkeypatch.setattr(refresh, 'connect', fake.connect)
        monkeypatch.setattr(refresh, 'run_in', fake.run_in)
        monkeypatch.setattr(refresh, 'analyze', lambda t: None)
        monkeypatch.setenv('FEATURE_BATCH_MODE', mode)
        sent = []
        monkeypatch.setattr(refresh, 'run_pool', lambda st, pairs, emit, event, **kw: sent.append((st, list(pairs))) or 2)
        refresh.refresh_radar(lambda e, **kw: None)
        ticker_calls = [c for c in fake.calls if c[0] == 'refresh_feature_07']
        if pooled:
            assert sent == [(refresh.RADAR_BATCH, [('AAAA', rs.D2), ('BBBB', rs.D3)])] and not ticker_calls
        else:
            assert not sent and len(ticker_calls) == 2
        assert [c for c in fake.calls if c[0] == 'refresh_feature_07_day']   # the day step stays serial
