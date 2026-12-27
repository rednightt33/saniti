"""EXEC-STOCKBIT-DAILY-SPEED B3 (UD580, UD581): where an INDEX entity takes its warmup from. The rules are checked
without a database: resolve_warm is pure, plan_warm and plan_warmups run on a fake connection that answers the few
statements they send. The rows themselves were compared on a local PostgreSQL 16 (old path against new path, 0 differing
rows in every *_INDEX table) and read-only on dev (verification/stockbit_daily_speed)."""
import importlib
import re
import sys
import types
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
IHSG = (ROOT / 'scripts/backfill_index_features.py').read_text()
ENTITY = (ROOT / 'scripts/backfill_index_entities.py').read_text()
MIGRATION = (ROOT / 'database/migrations/20261215_030_index_stage.sql').read_text()


def load():
    """The two scripts as modules; the libraries the planning rules do not use are replaced when they are not installed."""
    for path in (str(ROOT / 'scripts'), str(ROOT / 'features/feature04')):
        if path not in sys.path:
            sys.path.insert(0, path)
    stubs = {'pandas': {}, 'talib': {}, 'engine': {'calculate': None, 'COLUMNS': ()},
             'check_feature_06_sample': {'compute': None},
             'psycopg': {'sql': types.SimpleNamespace(SQL=str, Identifier=str), 'connect': None},
             'psycopg.rows': {'dict_row': None}}
    for name, attrs in stubs.items():
        try:
            importlib.import_module(name)
        except Exception:  # noqa: BLE001 - not installed here (or its C library is not): the rules below do not use it
            module = types.ModuleType(name)
            for key, value in attrs.items():
                setattr(module, key, value)
            sys.modules[name] = module
    return importlib.import_module('backfill_index_features'), importlib.import_module('backfill_index_entities')


b, x = load()
REFRESH = (ROOT / 'apps/stockbit-updater/refresh.py').read_text()


import pytest  # noqa: E402


@pytest.fixture(autouse=True)
def new_path_on():
    """The rules below are the new path's (INDEX_STAGE_MODE=ON, or the dry run of SHADOW); a test of OFF switches it off."""
    b.set_new_path(True)
    yield
    b.set_new_path(False)
D0 = date(2026, 1, 1)
DAYS = [D0 + timedelta(days=i) for i in range(40)]          # the market dates
T1, T2 = datetime(2026, 3, 1, tzinfo=timezone.utc), datetime(2026, 3, 2, tzinfo=timezone.utc)


def window_of(sessions=10):
    def window(from_date):
        before = [d for d in DAYS if d < from_date]
        return before[-sessions:] if len(before) >= sessions else None
    return window


def test_every_warmup_date_staged_with_the_current_stamp_is_stored():
    staged = {d: T1 for d in DAYS}
    r = b.resolve_warm(DAYS[30], window_of(), staged, dict(staged))
    assert (r['warm'], r['from_date'], r['moved']) == ('stored', DAYS[30], [])


def test_a_changed_warmup_date_moves_the_from_date_back_to_it():
    staged = {d: T1 for d in DAYS}
    now = dict(staged)
    now[DAYS[25]] = T2                                         # written again after it was staged
    r = b.resolve_warm(DAYS[30], window_of(), staged, now)
    assert (r['warm'], r['from_date'], r['moved']) == ('stored', DAYS[25], [DAYS[25]])


def test_the_earliest_of_several_changed_dates_wins_also_one_only_the_moved_window_reaches():
    staged = {d: T1 for d in DAYS}
    now = dict(staged)
    now[DAYS[28]] = T2
    now[DAYS[19]] = T2                                         # outside the first window, inside the one of DAYS[28]
    r = b.resolve_warm(DAYS[30], window_of(), staged, now)
    assert (r['warm'], r['from_date'], r['moved']) == ('stored', DAYS[19], [DAYS[28], DAYS[19]])


def test_a_date_whose_quality_row_is_gone_or_new_is_changed():
    staged = {d: T1 for d in DAYS}
    now = dict(staged)
    del now[DAYS[27]]                                          # every raw row of the date was deleted
    assert b.resolve_warm(DAYS[30], window_of(), staged, now)['from_date'] == DAYS[27]
    staged[DAYS[26]] = None                                    # staged when the date had no stamp, stamped since
    assert b.resolve_warm(DAYS[30], window_of(), staged, {**staged, DAYS[26]: T2})['from_date'] == DAYS[26]
    both_none = dict(staged)
    assert b.resolve_warm(DAYS[30], window_of(), staged, both_none)['warm'] == 'stored'


def test_a_warmup_date_never_staged_is_raw_and_keeps_the_from_date():
    staged = {d: T1 for d in DAYS if d != DAYS[24]}
    r = b.resolve_warm(DAYS[30], window_of(), staged, {d: T1 for d in DAYS})
    assert (r['warm'], r['from_date']) == ('raw', DAYS[30]) and 'not staged' in r['reason']


def test_no_internal_rows_at_all_is_raw():
    r = b.resolve_warm(DAYS[30], window_of(), {}, {d: T1 for d in DAYS})
    assert r['warm'] == 'raw' and '10 warmup dates' in r['reason']


def test_too_few_market_dates_is_raw():
    assert b.resolve_warm(DAYS[5], window_of(), {d: T1 for d in DAYS}, {d: T1 for d in DAYS})['warm'] == 'raw'


def test_nothing_is_taken_from_storage_before_rows_from():
    staged = {d: T1 for d in DAYS}
    r = b.resolve_warm(DAYS[30], window_of(), staged, dict(staged), floor=DAYS[25])
    assert r['warm'] == 'raw' and 'rows_from' in r['reason']
    now = dict(staged)
    now[DAYS[22]] = T2                                         # changed, but before rows_from: never the from date
    r = b.resolve_warm(DAYS[30], window_of(), staged, now, floor=DAYS[25])
    assert (r['warm'], r['from_date'], r['moved']) == ('raw', DAYS[30], [])
    r = b.resolve_warm(DAYS[30], window_of(), staged, dict(staged), floor=DAYS[20])
    assert r['warm'] == 'stored'


class Rows(list):
    def fetchone(self):
        return self[0]

    def fetchall(self):
        return list(self)


class FakeDb:
    """Answers what plan_warm and plan_warmups ask; records the statements."""

    def __init__(self, stage=True, staged=None, stamps=None, member_rows=()):
        self.stage, self.staged, self.stamps, self.member_rows, self.sent = stage, staged or {}, stamps or {}, list(member_rows), []

    def execute(self, statement, params=None):
        text = str(statement)
        self.sent.append(text)
        if 'to_regclass' in text:
            return Rows([{'ok': self.stage}])
        if text.startswith('WITH base AS'):
            return Rows(self.member_rows)
        if 'FROM index_stage.staged_date' in text:
            return Rows({'trade_date': d, 'source_checked_at': s} for d, s in self.staged.items())
        if 'FROM public.broker_summary_date_quality' in text:
            return Rows({'trade_date': d, 'checked_at': s} for d, s in self.stamps.items())
        if 'WITH RECURSIVE' in text:
            before, sessions = params
            return Rows({'d': d} for d in [d for d in DAYS if d < before][-sessions:])
        raise AssertionError('unexpected statement: ' + text[:80])


fake = FakeDb


def entity(**kw):
    return dict(dict(ticker='GTEST', mode='continue', from_date=DAYS[38], rows_from=DAYS[0], has_price=False), **kw)


def test_plan_warm_stored_gives_the_entity_its_own_window(monkeypatch):
    monkeypatch.setattr(b, 'WARMUP_SESSIONS', 10)
    monkeypatch.setattr(x.market_window, '__defaults__', (10,))
    staged = {d: T1 for d in DAYS}
    e = x.plan_warm(fake(staged=staged, stamps=dict(staged)), entity())
    assert (e['warm'], e['mode'], e['from_date'], e['window_first'], e['replace']) == ('stored', 'continue', DAYS[38], DAYS[28], False)


def test_plan_warm_stale_date(monkeypatch):
    monkeypatch.setattr(x.market_window, '__defaults__', (10,))
    staged = {d: T1 for d in DAYS}
    e = x.plan_warm(fake(staged=staged, stamps={**staged, DAYS[33]: T2}), entity())
    assert (e['warm'], e['from_date'], e['window_first']) == ('stored', DAYS[33], DAYS[23])


def test_plan_warm_missing_internal_rows(monkeypatch):
    monkeypatch.setattr(x.market_window, '__defaults__', (10,))
    e = x.plan_warm(fake(staged={}, stamps={d: T1 for d in DAYS}), entity())
    assert (e['warm'], e['mode'], e['from_date'], e['window_first']) == ('raw', 'continue', DAYS[38], None)


def test_member_history_change_makes_the_entity_a_first_fill_that_replaces_its_rows(monkeypatch):
    monkeypatch.setattr(x.market_window, '__defaults__', (10,))
    staged = {d: T1 for d in DAYS}
    changed = [{'symbol': 'ABCD', 'what': 'recorded', 'at': T2, 'date': DAYS[3]}]
    e = x.plan_warm(fake(staged=staged, stamps=dict(staged), member_rows=changed), entity(rows_from=DAYS[2]))
    assert (e['warm'], e['mode'], e['from_date'], e['replace']) == ('raw', 'first', DAYS[2], True)
    assert 'ABCD' in e['reason'] and 'member history' in e['reason']


def test_a_first_fill_is_not_planned_from_storage():
    db = fake()
    e = x.plan_warm(db, entity(mode='first', from_date=DAYS[0]))
    assert e['warm'] == 'raw' and not db.sent


def test_a_first_fill_does_not_make_the_continuing_entities_read_its_history(monkeypatch):
    """ERRORS M1468: run_raw reads one range for all it is given, so an entity whose member history changed (first fill,
    from the first broker date) runs in a read of its own; the continuing ones keep their warmup window."""
    monkeypatch.setattr(x, 'market_window_start', lambda db, before, sessions=10: DAYS[max(DAYS.index(before) - 10, 0)])
    for name in ('stage_members', 'create_read_tables'):
        monkeypatch.setattr(x, name, lambda *a, **k: None)
    monkeypatch.setattr(x.b, 'has_stage', lambda db: False)
    reads, staged = [], []
    monkeypatch.setattr(x, 'read_months', lambda db, first, last, detail, collapse, window: reads.append((first, window, sorted(detail), sorted(collapse))))
    monkeypatch.setattr(x, 'stage_entity', lambda db, e, window, start, mode, broker_first, history: staged.append((e['ticker'], mode, window, history)) or {})

    class Db:
        def execute(self, *a):
            return self

        def transaction(self):
            import contextlib
            return contextlib.nullcontext()

    raw = [entity(ticker='B'), entity(ticker='NEWMEMBER', mode='first', from_date=DAYS[12]), entity(ticker='A')]
    groups = x.raw_groups(raw)
    assert [[e['ticker'] for e in g] for g in groups] == [['A', 'B'], ['NEWMEMBER']]
    for g in groups:
        x.run_raw(Db(), g, {'first': DAYS[0], 'last': DAYS[39]}, False, 25, None)
    assert reads == [(DAYS[28], DAYS[28], ['A', 'B'], ['A', 'B']), (DAYS[0], DAYS[2], ['NEWMEMBER'], ['NEWMEMBER'])]
    assert staged == [('A', 'continue', DAYS[28], DAYS[28]), ('B', 'continue', DAYS[28], DAYS[28]), ('NEWMEMBER', 'first', DAYS[2], DAYS[0])]
    assert x.raw_groups([]) == [] and len(x.raw_groups([entity()])) == 1


def test_index_full_keeps_every_entity_raw_and_asks_nothing(monkeypatch):
    staged = {d: T1 for d in DAYS}
    db = fake(staged=staged, stamps=dict(staged))
    ents = x.plan_warmups(db, [entity(), entity(ticker='GTWO')], full=True)
    assert [(e['warm'], e['reason']) for e in ents] == [('raw', 'INDEX_FULL=1')] * 2 and not db.sent


def test_without_the_index_stage_tables_every_entity_is_raw():
    db = fake(stage=False)
    ents = x.plan_warmups(db, [entity()])
    assert ents[0]['warm'] == 'raw' and 'not installed' in ents[0]['reason'] and len(db.sent) == 1


def norm(text):
    return re.sub(r'\s+', '', text)


def test_member_change_reads_both_history_tables_with_stage_members_periods():
    """The periods are stage_members': a list's first members and a stock's first universe row also hold before their
    record; a new period changes its own dates, a closed one the dates from its end; only dates staged before the
    record, with raw rows of the symbol, before the from date count."""
    text = norm(x.MEMBER_CHANGED)
    for needle in ('public."Stock_List_Member_History"', 'public."IDX_Stock_Universe_History"', "'-infinity'::date",
                   'p.recorded_from>base.m', 'p.recorded_to>base.m', 's.member_markISNULLORs.member_mark<c.at',
                   'r."Date"<least(c.hi,%(f)s::date)', "e.member_source='UNIVERSE_SECTOR'", "e.member_source='STOCK_LIST'"):
        assert norm(needle) in text, needle


def test_the_run_wires_the_rules():
    run = ENTITY[ENTITY.index('def run(db, tickers=None'):ENTITY.index('def main():')]
    assert "os.environ.get('INDEX_FULL') == '1'" in run and "INDEX_ENTITY_CONNECTIONS', '2'" in run
    assert 'plan_warmups(db, ents, full)' in run
    raw = ENTITY[ENTITY.index('def run_raw('):ENTITY.index('def run(db, tickers=None')]
    assert "replace=ALLOW_REPLACE and e.get('replace', False)" in raw    # only a member-history re-stage, once allowed
    stored = ENTITY[ENTITY.index('def stage_stored('):ENTITY.index('def run_stored(')]
    assert stored.index('lock(w, ticker)') < stored.index('REPEATABLE READ') < stored.index('plan_warm(w,') < stored.index('read_months(w, from_date')
    assert 'replace' not in stored
    pool = ENTITY[ENTITY.index('def run_stored('):ENTITY.index('def run_raw(')]
    assert 'stop.set()' in pool and 'raise RuntimeError' in pool and 'NeedsRaw' in pool


def test_ihsg_takes_the_same_decision_and_records_only_after_the_writes():
    prepare = IHSG[IHSG.index('def prepare(db,ticker,sample'):IHSG.index('def archive_and_migrate')]
    assert 'resolve_warm(from_date,lambda f:stored_sessions(db,ticker,f),*stage_state(db,ticker))' in prepare
    assert "stage6(db,ticker,from_date,first,collapsed='collapsed6')" in prepare        # the entities' collapsed path
    assert 'validate2(db,start);validate3(db,start)' in prepare and 'compare_sample(db,ticker,sample' in prepare
    apply = IHSG[IHSG.index('def apply_chunks('):IHSG.index('def main():')]
    assert apply.index("emit('chunk_committed'") < apply.index('persist_stage(db,ticker)')
    assert 'persist_stage' not in prepare


def test_feature_02_is_the_stock_formula_and_checks_follow_its_start():
    stage2 = IHSG[IHSG.index('def stage2('):IHSG.index('def stage6(')]
    assert "public.feature_02_insert(ARRAY[%s]::text[],ARRAY[%s]::date[],'bulk5'::regclass,'calc2'::regclass)" in stage2
    assert 'has_batch_f02(db)' in stage2 and 'INSERT_TICKER' in stage2                # kept for a database without it
    validate2 = IHSG[IHSG.index('def validate2('):IHSG.index('def validate6(')]
    assert 'if start is not None:' in validate2 and 'd>=start' in validate2


def test_internal_tables_match_what_the_scripts_write():
    columns = re.findall(r'^\s{4}(\w+) (?:text|date|numeric|bigint|boolean|timestamptz)', MIGRATION, re.M)
    collapsed = columns[:columns.index('collapsed_at') + 1]
    written = ['collapsed_at' if c == 'calculated_at' else c for c in b.COLLAPSED_COLUMNS if c != 'broker']
    assert sorted(collapsed) == sorted(written), (collapsed, written)
    assert columns[len(collapsed):] == ['ticker', 'trade_date', 'source_checked_at', 'member_mark', 'staged_at']
    assert 'index_stage.collapsed' in IHSG and 'index_stage.staged_date' in IHSG


# ---- INDEX_STAGE_MODE: the new path does not start by itself (the equality gate)

def test_mode_parsing(monkeypatch):
    monkeypatch.delenv('INDEX_STAGE_MODE', raising=False)
    assert b.stage_mode() == 'OFF'
    for raw, mode in (('', 'OFF'), ('  ', 'OFF'), ('off', 'OFF'), (' Shadow ', 'SHADOW'), ('ON', 'ON')):
        monkeypatch.setenv('INDEX_STAGE_MODE', raw)
        assert b.stage_mode() == mode
        assert b.stage_mode(raw) == mode
    monkeypatch.setenv('INDEX_STAGE_MODE', 'yes')
    with pytest.raises(ValueError, match='OFF, SHADOW, ON'):
        b.stage_mode()


def test_off_asks_nothing_about_index_stage_or_the_batch_function():
    b.set_new_path(False)
    db = fake()
    assert b.has_stage(db) is False and b.has_batch_f02(db) is False and not db.sent
    ents = x.plan_warmups(db, [entity()])
    assert ents[0]['warm'] == 'raw' and 'INDEX_STAGE_MODE' in ents[0]['reason'] and not db.sent


def test_off_keeps_the_old_checks_and_feature_02_writer():
    prepare = IHSG[IHSG.index('def prepare(db,ticker,sample'):IHSG.index('def archive_and_migrate')]
    assert 'start=sample if (NEW_PATH and from_date is not None) else None' in prepare
    entity_stage = ENTITY[ENTITY.index('def stage_entity('):ENTITY.index('def features_of(')]
    assert "if b.NEW_PATH else None" in entity_stage and 'if not b.NEW_PATH:\n        pass' in entity_stage
    assert 'NEW_PATH=False' in IHSG and 'return NEW_PATH and db.execute' in IHSG


def tables(lost=0, extra=0, absent=0):
    return {'Feature_02_Broker_Rolling_INDEX': {'rows': 10, 'stored': 10, 'lost': lost, 'extra': extra, 'absent': absent},
            'Feature_06_Foreign_Domestic_INDEX': {'rows': 2, 'stored': 2, 'lost': 0, 'extra': 0, 'absent': 0}}


def test_shadow_report_shape_and_equal():
    import json
    report = b.shadow_summary({'GA': {'tables': tables(), 'warm': 'stored', 'from_date': DAYS[3], 'moved': False},
                               'GB': {'tables': tables(), 'warm': 'raw', 'from_date': DAYS[2], 'moved': True}}, 12.34)
    assert report == {'equal': True, 'entities': 2, 'stored_warmup': ['GA'], 'raw_warmup': ['GB'],
                      'moved_from_date': {'GB': str(DAYS[2])}, 'differing': [], 'errors': {},
                      'would_remove_stored_rows': {},
                      'tables': {'Feature_02_Broker_Rolling_INDEX': {'rows': 20, 'stored': 20, 'lost': 0, 'extra': 0},
                                 'Feature_06_Foreign_Domestic_INDEX': {'rows': 4, 'stored': 4, 'lost': 0, 'extra': 0}},
                      'seconds': 12.3}
    json.dumps(report)                                           # goes into Monitoring_Stockbit_Update.index_result


def test_shadow_report_difference_error_and_rows_a_replacing_run_would_remove():
    report = b.shadow_summary({'GA': {'tables': tables(lost=1, extra=2), 'warm': 'stored', 'from_date': DAYS[3]},
                               'GB': {'error': 'RuntimeError: boom'},
                               'GC': {'tables': tables(lost=7, absent=5), 'warm': 'raw', 'from_date': DAYS[0], 'replace': True}}, 1)
    assert report['equal'] is False and report['differing'] == ['GA', 'GC'] and report['errors'] == {'GB': 'RuntimeError: boom'}
    assert report['would_remove_stored_rows'] == {'GC': 5}
    assert report['tables']['Feature_02_Broker_Rolling_INDEX'] == {'rows': 20, 'stored': 20, 'lost': 8, 'extra': 2}
    assert b.shadow_summary({}, 0)['equal'] is False             # nothing compared is not "equal"


def test_shadow_never_raises_and_never_writes_public():
    ihsg = IHSG[IHSG.index('def shadow_ihsg('):IHSG.index('def prepare(db,ticker,sample')]
    assert 'except Exception as exc' in ihsg and 'apply_chunks' not in ihsg and 'finally:\n        set_new_path(False)' in ihsg
    ents = ENTITY[ENTITY.index('def shadow_entities('):ENTITY.index('def run(db, tickers=None')]
    assert 'except Exception as exc' in ents and 'apply_chunks' not in ents and 'b.set_new_path(False)' in ents
    assert 'run_stored(stored, p, False, None' in ents and 'p, False, batch, None, check=check' in ents   # apply=False
    check = IHSG[IHSG.index('def shadow_check('):IHSG.index('def open_session(')]
    assert 'if equal and not replace:persist_stage(db,ticker)' in check      # index_stage only for rows proved equal


def test_on_archives_the_rows_a_member_restage_removes_before_deleting_them():
    """The user 2026-12-15: "Ok hapus otomatis", "dan arsip". Archive, read the archive back, delete: one transaction."""
    assert x.ALLOW_REPLACE is True
    apply = IHSG[IHSG.index('def apply_chunks('):IHSG.index('def main():')]
    block = apply[apply.index('if replace:'):apply.index('projection=')]
    insert, verify, delete = (block.index('INSERT INTO migration_archive.index_feature_rows(snapshot_id,source_table,row_hash,row_data)'),
                              block.index('a.row_hash=md5(to_jsonb(t)::text) AND a.row_data=to_jsonb(t)'), block.index("'DELETE FROM public.{} t WHERE '"))
    assert insert < verify < delete and 'ON CONFLICT DO NOTHING' in block and 'md5(to_jsonb(t)::text),to_jsonb(t)' in block
    assert 'if archived!=doomed:raise RuntimeError' in block and 'if removed!=doomed:raise RuntimeError' in block
    assert apply.index('with db.transaction():') < apply.index('if replace:')
    assert "'archived':archived,'removed':removed" in apply
    run = ENTITY[ENTITY.index('def run(db, tickers=None'):ENTITY.index('def main():')]
    assert "refused = [e for e in todo if e.get('replace') and not ALLOW_REPLACE]" in run        # the way back
    assert "b.set_new_path(mode == 'ON')" in run and "if mode == 'SHADOW' and apply:" in run
    shadow = ENTITY[ENTITY.index('def shadow_entities('):ENTITY.index('def run(db, tickers=None')]
    assert 'migration_archive' not in shadow and 'replace=e.get' in shadow                       # SHADOW reports only


def test_the_round_passes_the_mode_and_carries_the_shadow_result_to_index_result():
    index = REFRESH[REFRESH.index('def index_stage_mode('):REFRESH.index('def refresh_index_entities(')]
    assert "b.set_new_path(mode == 'ON')" in index and "if mode == 'SHADOW':" in index
    assert "shadow = b.shadow_ihsg(ticker, sample, info['from_date'])" in index and "out['shadow'] = shadow" in index
    assert index.index('b.apply_chunks(') < index.index('b.shadow_ihsg(')          # after the old path wrote
    entities = REFRESH[REFRESH.index('def refresh_index_entities('):]
    assert 'mode=index_stage_mode(x.b)' in entities and "out['shadow'] = result['shadow']" in entities
