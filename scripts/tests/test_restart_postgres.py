"""EXEC-PG-EVICT (UD206, ERRORS M660, M443; the user 2026-12-12: "Go bangun opsi A, restart terjadwal dimatikan ... Restart
manual setelah that JOB besar selesai") and EXEC-PG-RESTART-CRON: the decisions of scripts/restart_postgres.py --cron.
No Railway, database or Telegram call is made here: every outside call is replaced."""
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
import restart_postgres as rp  # noqa: E402


def utc(h, m):
    return datetime(2026, 11, 4, h, m, tzinfo=timezone.utc)


@pytest.mark.parametrize('now, manual, kind', [
    (utc(2, 15), False, 'scheduled'),          # its own tick
    (utc(13, 54), False, 'scheduled'),         # 9 minutes late, still that tick
    (utc(13, 56), False, 'manual-railway'),    # 11 minutes after :45: a Run Now
    (utc(5, 15), True, 'manual-telegram'),     # the button wins over a tick
])
def test_run_kind(now, manual, kind):
    assert rp.run_kind(now, manual, rp.EVICT_SCHEDULE) == kind


def test_the_schedule_is_every_30_minutes_off_the_other_crons_ticks():
    fires = [m for m in range(60) if rp.cron_matches(rp.EVICT_SCHEDULE, utc(3, m))]
    assert fires == [15, 45]


def test_the_schedule_is_one_value_in_railway_ts_and_railway_json():
    """The cronSchedule Railway starts the service on is EVICT_SCHEDULE in both config files (one rule)."""
    ts = (ROOT / '.railway/railway.ts').read_text()
    block = ts[ts.index('const postgresMemoryCron = service('):]
    block = block[:block.index('});')]
    assert f'cronSchedule: "{rp.EVICT_SCHEDULE}"' in block
    cfg = json.loads((ROOT / 'apps/postgres-memory-cron/railway.json').read_text())
    assert cfg['deploy']['cronSchedule'] == rp.EVICT_SCHEDULE


def test_the_broker_round_rule_is_the_publisher_s():
    """A Stockbit round is working by the same rule in the publisher and here (ERRORS M413)."""
    sys.path.insert(0, str(ROOT / 'apps/terminal-publisher'))
    pub = pytest.importorskip('publisher')
    assert (rp.ROUND_RUNNING_HOURS, rp.ROUND_STALE_MINUTES) == (pub.ROUND_RUNNING_HOURS, pub.ROUND_STALE_MINUTES)
    assert 'Monitoring_Stockbit_Update' in pub.ROUNDS_RUNNING_SQL and 'Monitoring_Stockbit_Update' in rp.ACTIVITY_SQL


def test_own_cron_is_left_out_of_the_cron_guard():
    crons = {'postgres-memory-cron': rp.EVICT_SCHEDULE, 'terminal-publisher': '0,30 0,1,12 * * *'}
    assert rp.crons_due(crons, utc(13, 45), 45, skip='postgres-memory-cron') == []
    assert rp.crons_due(crons, utc(13, 15), 45, skip='postgres-memory-cron')     # 12:30 publisher within 45 min
    assert rp.in_b6(utc(13, 10)) and not rp.in_b6(utc(13, 45))


# --- whose cron counts (ERRORS M1177) ---------------------------------------------------------------------------------
HOURLY = {'asset-publisher': '35 * * * *', 'asset-price-cron': '10,50 0 * * *'}
OURS = {'terminal-publisher': '0,30 0,1,12 * * *', 'idx-price-cron': '0 10 * * *', 'ai-data-coverage': '30 0,10 * * *'}
SECRET = 'postgresql://someone:NEVER-PRINTED@postgres-assets.railway.internal:5432/railway'


@pytest.fixture
def project(monkeypatch):
    """Railway's settings replaced: `vars` a service's variables by name, `asked` the services whose variables were read."""
    state = {'asked': [], 'vars': {
        'asset-publisher': {'DATABASE_URL': SECRET, 'ASSET_PUBLISH_MODE': 'daily'},
        'asset-price-cron': {'DATABASE_URL': SECRET},
        'terminal-publisher': {'SOURCE_DSN': 'postgresql://reader:NEVER-PRINTED@postgres.railway.internal:5432/railway'},
        'idx-price-cron': {'PGHOST': 'postgres.railway.internal', 'PGPASSWORD': 'NEVER-PRINTED'},
        'ai-data-coverage': {'DATABASE_URL': 'postgresql://x:NEVER-PRINTED@some.proxy.rlwy.net:40042/railway'}}}
    monkeypatch.setenv('DATABASE_URL', 'postgresql://postgres:NEVER-PRINTED@postgres.railway.internal:5432/railway')

    def gql(query, variables):
        if 'tcpProxies' in query:
            return {'tcpProxies': [{'domain': 'some.proxy.rlwy.net', 'proxyPort': 40042}]}
        state['asked'].append(variables['s'])
        found = state['vars'][variables['s']]
        if isinstance(found, BaseException):
            raise found
        return {'variables': found}
    monkeypatch.setattr(rp, 'gql', gql)
    state['services'] = {'Postgres': 'pg', **{n: n for n in state['vars']}}
    return state


def test_a_cron_counts_when_its_service_holds_this_database_s_address(project):
    """However the variable is named, by the private host or the public proxy; a database whose name begins alike is another."""
    here = rp.works_here(project['services'])
    assert {n: here(n) for n in project['vars']} == {'asset-publisher': False, 'asset-price-cron': False, **{n: True for n in OURS}}
    assert here('asset-publisher') is False and len(project['asked']) == len(project['vars']), 'each service is read once'


@pytest.mark.parametrize('found', [None, {}, SystemExit('Railway refused: not allowed'), KeyError('variables')])
def test_a_service_that_cannot_be_read_counts_as_before(project, found, capsys):
    project['vars']['asset-publisher'] = found
    assert rp.works_here(project['services'])('asset-publisher') is True
    assert rp.works_here(project['services'])('a service Railway does not list') is True
    assert 'NEVER-PRINTED' not in capsys.readouterr().out


def test_an_hourly_job_of_another_database_leaves_the_cleaning_and_the_button_free(guard, project, capsys):
    """M1177: with asset-publisher at :35 of every hour no minute of the day was 45 minutes from a cron."""
    args = [rp.argparse.Namespace(min_gb=0.5, margin=45, self_service=rp.SERVICE, evict=e) for e in (True, False)]
    for a in args:
        out, _ = rp.checks(a, project['services'], dict(HOURLY))
        assert out['reasons'] == [] and any('asset-publisher' in x for x in out['crons_elsewhere'])
    out, _ = rp.checks(args[0], project['services'], {**HOURLY, 'idx-price-cron': '* * * * *'})
    assert out['reasons'] == ['cron_due'] and 'idx-price-cron' in out['refusals'][0] and 'asset-publisher' not in out['refusals'][0]
    assert 'NEVER-PRINTED' not in json.dumps(out) + capsys.readouterr().out


def test_the_day_has_free_ticks_with_the_real_crons_and_none_with_an_hourly_one_of_this_database(project):
    crons = {**HOURLY, **OURS, rp.SERVICE: rp.EVICT_SCHEDULE}
    here = rp.works_here(project['services'])
    assert rp.stuck(crons, utc(2, 15), 45, rp.SERVICE, here) is False
    assert rp.stuck({**crons, 'idx-price-cron': '35 * * * *'}, utc(2, 15), 45, rp.SERVICE, here) is True


@pytest.mark.parametrize('at, free, told', [((2, 16), False, 1), ((2, 16), True, 0), ((2, 46), False, 0), ((5, 16), False, 0)])
def test_a_day_without_a_free_tick_is_told_once(cron, monkeypatch, at, free, told):
    """M1177: the cleaning was shut for 30 hours and only its log said so."""
    class Now(datetime):
        @classmethod
        def now(cls, tz=None):
            return utc(*at)
    monkeypatch.setattr(rp, 'datetime', Now)
    monkeypatch.setattr(rp, 'stuck', lambda *a: not free)
    cron['checks'] = [guards(reasons=['cron_due'])]
    assert rp.cron_main() == 0 and cron['evicted'] == 0
    assert [e for e, _ in cron['sent']] == ['refused'] * told


@pytest.mark.parametrize('at, hours, told', [((2, 16), 30, 1), ((2, 16), 3, 0), ((5, 16), 30, 0)])
def test_a_lock_held_for_life_is_told_once_a_day(cron, monkeypatch, at, hours, told):
    """M1592: an always-on service held a lock and every cleaning was refused for a day; only the log said so."""
    class Now(datetime):
        @classmethod
        def now(cls, tz=None):
            return utc(*at)
    monkeypatch.setattr(rp, 'datetime', Now)
    monkeypatch.setattr(rp, 'stuck', lambda *a: False)
    since = (utc(*at) - timedelta(hours=hours)).strftime('%Y-%m-%d %H:%M:%S.447014+00')              # as Postgres writes it
    cron['checks'] = [dict(guards(reasons=['job_running']), holders=[['', 'a_service_login', 'idle', since, None]])]
    assert rp.cron_main() == 0 and cron['evicted'] == 0
    assert [(e, d['reasons']) for e, d in cron['sent']] == [('refused', ['job_running'])] * told


def test_the_guard_and_the_function_leave_out_the_same_locks():
    """M1592: two readers of one rule; the newest migration of the function holds the guard's words."""
    newest = [p for p in sorted((ROOT / 'database/migrations').glob('*.sql')) if 'FUNCTION public.evict_file_cache()' in p.read_text() and 'AS $fn$' in p.read_text()][-1]
    assert ' '.join(rp.JOB_LOCK.split()) in ' '.join(newest.read_text().split())
    assert rp.JOB_LOCK in rp.ACTIVITY_SQL and rp.JOB_LOCK in rp.HOLDERS_SQL


# --- the guards (M443): what is working is read from the database ------------------------------------------------------
def act(**kw):
    base = {'readable': True, 'active_statements': 0, 'open_transaction': 0, 'job_running': 0, 'broker_round': 0,
            'autovacuum': 0}
    return dict(base, **kw)


@pytest.fixture
def guard(monkeypatch):
    state = {'activity': act(), 'runs': (0, 0), 'memory': 1.9, 'crons': {}}
    monkeypatch.setattr(rp, 'memory_gb', lambda services, since_minutes=30: {'ts': 1, 'value': state['memory']})
    monkeypatch.setattr(rp, 'activity', lambda: state['activity'])
    monkeypatch.setattr(rp, 'holders', lambda: [['run_job declared', 'postgres', 'idle', 't0', None]])
    monkeypatch.setattr(rp, 'user_runs', lambda: state['runs'])
    monkeypatch.setattr(rp, 'in_b6', lambda now: None)
    return state


def reasons(args, crons=None):
    out, _ = rp.checks(args, {'Postgres': 'pg'}, crons or {})
    return out['reasons']


@pytest.mark.parametrize('field, code', [
    ('active_statements', 'active_statements'), ('open_transaction', 'open_transaction'),
    ('job_running', 'job_running'), ('broker_round', 'broker_round')])
def test_work_that_pauses_between_statements_blocks_a_restart(guard, field, code):
    """M443: a job between two statements is idle, but it holds a lock, a transaction or a RUNNING row."""
    guard['activity'] = act(**{field: 1})
    args = rp.argparse.Namespace(min_gb=0.5, margin=45, self_service=rp.SERVICE, evict=False)
    assert code in reasons(args) and code in rp.SOFT


def test_unreadable_activity_refuses_and_is_never_waited_for(guard):
    """pgweb sees only its own session: a job would look idle, so nothing may act on that reading."""
    guard['activity'] = act(readable=False)
    args = rp.argparse.Namespace(min_gb=0.5, margin=45, self_service=rp.SERVICE, evict=False)
    assert reasons(args) == ['activity_unreadable'] and 'activity_unreadable' in rp.HARD
    guard['activity'] = None
    assert reasons(args) == ['activity_unreadable']


def test_autovacuum_stops_an_eviction_only(guard):
    guard['activity'] = act(autovacuum=1)
    restart = rp.argparse.Namespace(min_gb=0.5, margin=45, self_service=rp.SERVICE, evict=False)
    evict = rp.argparse.Namespace(min_gb=0.5, margin=45, self_service=rp.SERVICE, evict=True)
    assert reasons(restart) == [] and reasons(evict) == ['autovacuum']


def test_a_hand_restart_from_pgweb_is_refused_even_with_force(guard, monkeypatch, capsys):
    guard['activity'] = act(readable=False)
    monkeypatch.setattr(rp, 'services_by_name', lambda: {'Postgres': 'pg'})
    monkeypatch.setattr(rp, 'cron_schedules', lambda services: {})
    monkeypatch.setattr(rp, 'restart', lambda services: pytest.fail('restarted'))
    args = rp.argparse.Namespace(apply=True, force=True, cron=False, evict_now=False, memory=False, min_gb=0.8,
                                 margin=45)
    assert rp.run(args) == 3
    assert json.loads(capsys.readouterr().out.splitlines()[0])['verdict'] == 'REFUSED'


# --- the cron ----------------------------------------------------------------------------------------------------------
@pytest.fixture
def cron(monkeypatch):
    """A cron run with every outside call replaced; returns the notifications and what was done."""
    state = {'sent': [], 'restarted': False, 'evicted': 0, 'checks': [], 'kind': 'scheduled', 'auto': True,
             'evict': {'evicted': True, 'ms': 1400}}

    def fake_checks(args, services=None, crons=None):
        out = state['checks'].pop(0) if len(state['checks']) > 1 else state['checks'][0]
        return dict(out, refusals=[f'r:{c}' for c in out['reasons']]), {'Postgres': 'pg'}

    def fake_evict():
        state['evicted'] += 1
        if isinstance(state['evict'], Exception):
            raise state['evict']
        return state['evict']

    monkeypatch.setattr(rp, 'checks', fake_checks)
    monkeypatch.setattr(rp, 'services_by_name', lambda: {'Postgres': 'pg'})
    monkeypatch.setattr(rp, 'cron_schedules', lambda services: {})
    monkeypatch.setattr(rp, 'run_kind', lambda now, manual, own: state['kind'])
    monkeypatch.setattr(rp, 'telegram_manual', lambda: False)
    monkeypatch.setattr(rp, 'auto_on', lambda: state['auto'])
    monkeypatch.setattr(rp, 'notify', lambda kind, run_id, event, details: state['sent'].append((event, details)))
    monkeypatch.setattr(rp, 'memory_gb', lambda services, since_minutes=30: {'ts': 9e12, 'value': 0.24})
    monkeypatch.setattr(rp, 'evict', fake_evict)
    monkeypatch.setattr(rp.time, 'sleep', lambda s: None)

    def fake_restart(services):
        state['restarted'] = True
        return {'deployment': 'd', 'start_before': 'a', 'start_after': 'b', 'seconds': 14, 'edge_bff_ready': 200}
    monkeypatch.setattr(rp, 'restart', fake_restart)
    monkeypatch.setenv('PG_RESTART_MODE', 'apply')
    return state


def guards(memory=1.9, reasons=()):
    return {'postgres_memory_gb': memory, 'reasons': list(reasons)}


def events(state):
    return [e for e, _ in state['sent']]


def test_a_scheduled_tick_with_cache_evicts_and_reports(cron):
    cron['checks'] = [guards()]
    assert rp.cron_main() == 0
    assert cron['evicted'] == 1 and not cron['restarted'] and events(cron) == ['evicted']
    sent = cron['sent'][0][1]
    assert sent['action'] == 'evict' and sent['memory_gb'] == 1.9 and sent['memory_after_gb'] == 0.24
    assert sent['ms'] == 1400


def test_the_scheduled_restart_is_gone(cron):
    """The user 2026-12-12: "restart terjadwal dimatikan": a scheduled run never restarts, whatever the memory."""
    cron['checks'] = [guards(memory=3.9)]
    rp.cron_main()
    assert not cron['restarted']


def test_a_scheduled_tick_with_low_memory_or_auto_off_is_quiet(cron):
    cron['checks'] = [guards(memory=0.3, reasons=['memory_low'])]
    assert rp.cron_main() == 0 and cron['evicted'] == 0 and events(cron) == []
    cron['checks'], cron['auto'] = [guards()], False
    assert rp.cron_main() == 0 and cron['evicted'] == 0 and events(cron) == []


@pytest.mark.parametrize('code', ['b6_window', 'cron_due', 'job_running', 'open_transaction', 'broker_round',
                                  'active_statements', 'autovacuum', 'user_runs', 'activity_unreadable'])
def test_a_scheduled_tick_never_waits_and_says_nothing_when_a_guard_stops_it(cron, code):
    cron['checks'] = [guards(reasons=[code]), guards()]
    assert rp.cron_main() == 0
    assert cron['evicted'] == 0 and events(cron) == []


def test_the_function_s_own_refusal_is_quiet_on_a_tick_and_reported_on_run_now(cron):
    cron['evict'] = {'evicted': False, 'reason': 'job', 'count': 1}
    cron['checks'] = [guards()]
    rp.cron_main()
    assert events(cron) == []
    cron['kind'] = 'manual-railway'
    rp.cron_main()
    assert events(cron) == ['refused'] and cron['sent'][0][1]['reasons'] == ['job_running']


def test_a_run_now_evicts_whatever_the_memory_and_the_switch(cron):
    cron['kind'], cron['auto'] = 'manual-railway', False
    cron['checks'] = [guards(memory=0.3, reasons=['memory_low'])]
    assert rp.cron_main() == 0
    assert cron['evicted'] == 1 and events(cron) == ['evicted']


def test_a_run_now_waits_for_a_job_then_evicts(cron):
    cron['kind'] = 'manual-railway'
    cron['checks'] = [guards(reasons=['job_running']), guards(reasons=['autovacuum']), guards()]
    assert rp.cron_main() == 0
    assert cron['evicted'] == 1 and cron['sent'][0][1]['waited_minutes'] == 10


def test_a_run_now_inside_b6_is_refused_at_once(cron):
    cron['kind'] = 'manual-railway'
    cron['checks'] = [guards(reasons=['b6_window'])]
    assert rp.cron_main() == 0
    assert cron['evicted'] == 0 and events(cron) == ['refused'] and cron['sent'][0][1]['waited_minutes'] == 0


# --- an eviction's own margin (ERRORS M1804) ----------------------------------------------------------------------------
CHAIN = {'idx-price-cron': '0 10 * * *', 'idx-intraday-cron': '30 10 * * 1-5', 'terminal-publisher': '0,30 0,1,12 * * *',
         'fixed-income-price-us-cron': '0 23 * * *', 'fixed-income-price-us-recovery-cron': '0 0 * * *'}


@pytest.mark.parametrize('at, evicts', [
    ((10, 19), True),       # 17:19 WIB, between the price and the intraday cron: 1.96 GB stood there on 29 December
    ((23, 18), True),       # 06:18 WIB, after the US bonds, 42 minutes before the next one
    ((9, 49), True),        # 11 minutes before the price cron
    ((9, 51), False),       # 9 minutes before it: it would read everything again
    ((10, 25), False),      # 5 minutes before the intraday cron
    ((0, 19), False),       # 07:19 WIB: the B6 window holds for an eviction too
])
def test_an_eviction_looks_only_at_what_is_about_to_start_a_restart_at_both_sides(cron, monkeypatch, at, evicts):
    seen = []
    monkeypatch.setattr(rp, 'checks', lambda args, services=None, crons=None: seen.append(args) or (guards(), services))
    for kind in ('scheduled', 'manual-railway', 'manual-telegram'):
        cron['kind'] = kind
        rp.cron_main()
    tick, run_now, button = seen

    def reasons(args):
        due = rp.crons_due(CHAIN, utc(*at), args.margin, args.self_service, args.behind)
        return bool(due) or bool(rp.in_b6(utc(*at)))
    assert reasons(tick) is reasons(run_now) is (not evicts)
    assert reasons(button) is True, 'a restart keeps its 45 minutes either side'


def test_the_work_guards_of_an_eviction_are_as_before(guard, project):
    """The margin is what changed: a job at work still stops an eviction, whatever the clock says."""
    args = rp.argparse.Namespace(min_gb=0.5, margin=rp.EVICT_AHEAD_MINUTES, behind=0, self_service=rp.SERVICE, evict=True)
    for field in ('active_statements', 'open_transaction', 'job_running', 'broker_round', 'autovacuum'):
        guard['activity'] = act(**{field: 1})
        assert rp.checks(args, project['services'], {})[0]['reasons'] == [field]


# --- the other databases (EVICT_URL_<NAME>) ------------------------------------------------------------------------------
@pytest.fixture
def others(cron, project, monkeypatch):
    """The cron with two more databases; `gb` each one's memory, `calls` the addresses evicted, `at` the clock."""
    state = dict(cron=cron, gb={'Postgres': 0.24, 'Postgres-Assets': 1.4, 'My.Next DB': 0.9}, calls=[], at=utc(5, 16), answer={})
    services = {**project['services'], 'Postgres-Assets': 'pa', 'My.Next DB': 'nd'}

    class Now(datetime):
        @classmethod
        def now(cls, tz=None):
            return state['at']

    def evict(url=None):
        state['calls'].append(url)
        answer = state['answer'].get(url, {'evicted': True, 'ms': 1300})
        if isinstance(answer, BaseException):
            raise answer
        return answer
    monkeypatch.setattr(rp, 'datetime', Now)
    monkeypatch.setattr(rp, 'evict', evict)
    monkeypatch.setattr(rp, 'services_by_name', lambda: services)
    monkeypatch.setattr(rp, 'cron_schedules', lambda s: {**HOURLY, **OURS})
    monkeypatch.setattr(rp, 'memory_gb', lambda s, since_minutes=30, name='Postgres': {'ts': 9e12, 'value': state['gb'][name]})
    monkeypatch.setenv('EVICT_URL_POSTGRES_ASSETS', SECRET)
    monkeypatch.setenv('EVICT_URL_MY_NEXT_DB', NEXT)
    cron['checks'] = [guards(memory=0.24, reasons=['memory_low'])]
    return state


NEXT = 'postgresql://x:NEVER-PRINTED@next.railway.internal:5432/railway'


def lines(capsys):
    text = capsys.readouterr().out
    assert 'NEVER-PRINTED' not in text and 'railway.internal' not in text
    return {x.get('database'): x for x in (json.loads(l[len('PG_RESTART '):]) for l in text.splitlines() if l.startswith('PG_RESTART '))}


def test_every_database_given_is_cleaned_though_the_first_has_nothing_to_free(others, capsys):
    assert rp.cron_main() == 0
    assert sorted(others['calls']) == sorted([SECRET, NEXT]) and others['cron']['sent'] == []
    said = lines(capsys)
    assert said[None]['reason'] == 'memory_low' and said['Postgres-Assets']['action'] == said['My.Next DB']['action'] == 'evicted'


def test_each_database_has_its_own_crons_and_its_own_threshold(others, capsys):
    others['at'], others['gb']['My.Next DB'] = utc(5, 26), 0.4            # 9 minutes before asset-publisher, which works on the assets alone
    assert rp.cron_main() == 0 and others['calls'] == []
    said = lines(capsys)
    assert said['Postgres-Assets']['reasons'] == ['cron_due'] and said['My.Next DB']['reasons'] == ['memory_low']
    others['at'], others['gb']['My.Next DB'] = utc(9, 51), 0.9            # 9 minutes before idx-price-cron, which works on the first alone
    assert rp.cron_main() == 0 and len(others['calls']) == 2


def test_the_window_the_switch_check_mode_and_the_button_hold_for_the_others_too(others, monkeypatch, capsys):
    others['at'] = utc(0, 50)
    assert rp.cron_main() == 0 and lines(capsys)['My.Next DB']['reasons'] == ['b6_window']
    others['at'] = utc(5, 16)
    others['cron']['auto'] = False
    assert rp.cron_main() == 0
    others['cron']['auto'], others['cron']['kind'] = True, 'manual-telegram'
    others['cron']['checks'] = [guards()]
    assert rp.cron_main() == 0 and others['cron']['restarted'] is True
    others['cron']['kind'] = 'scheduled'
    monkeypatch.setenv('PG_RESTART_MODE', 'check')
    assert rp.cron_main() == 0 and lines(capsys)['Postgres-Assets']['action'] == 'check'
    assert others['calls'] == []


@pytest.mark.parametrize('answer, code, action', [
    ({'evicted': False, 'reason': 'job', 'count': 1}, 0, 'skipped'),      # the loader or the publisher of that database at work
    (RuntimeError('connection to postgres-assets.railway.internal failed: NEVER-PRINTED'), 1, 'failed'),
    (SystemExit('Railway refused'), 1, 'failed')])
def test_one_database_s_refusal_or_failure_stops_neither_the_first_nor_the_next(others, capsys, answer, code, action):
    others['answer'][SECRET] = answer
    others['cron']['checks'] = [guards()]
    assert rp.cron_main() == code
    assert others['calls'][0] is None and set(others['calls']) == {None, SECRET, NEXT}
    assert events(others['cron']) == ['evicted'], 'the first one is reported as ever'
    assert lines(capsys)['Postgres-Assets']['action'] == action


def test_an_address_without_its_service_is_told_and_not_used(others, monkeypatch, capsys):
    monkeypatch.setenv('EVICT_URL_GONE', NEXT)
    assert rp.cron_main() == 1 and len(others['calls']) == 2
    assert lines(capsys)['EVICT_URL_GONE']['error'] == 'LookupError'


def test_a_failed_eviction_is_reported_and_exits_1(cron):
    cron['evict'] = RuntimeError('connection refused')
    cron['checks'] = [guards()]
    assert rp.cron_main() == 1
    assert events(cron) == ['failed'] and cron['sent'][0][1]['reasons'] == ['evict_failed']


def test_the_button_restarts_after_the_job_ends(cron):
    """The user 2026-12-12: "Restart manual setelah that JOB besar selesai": the button waits for running work."""
    cron['kind'] = 'manual-telegram'
    cron['checks'] = [guards(memory=0.2, reasons=['memory_low', 'job_running']), guards(reasons=['broker_round']),
                      guards(memory=0.2, reasons=['memory_low'])]
    assert rp.cron_main() == 0
    assert cron['restarted'] and cron['evicted'] == 0 and events(cron) == ['manual', 'started', 'success']
    assert cron['sent'][1][1]['waited_minutes'] == 10 and cron['sent'][1][1]['action'] == 'restart'


def test_the_button_refuses_when_the_job_outlasts_the_wait(cron, monkeypatch):
    monkeypatch.setenv('PG_RESTART_WAIT_MINUTES', '10')
    cron['kind'] = 'manual-telegram'
    cron['checks'] = [guards(reasons=['open_transaction'])]
    assert rp.cron_main() == 0
    assert not cron['restarted'] and events(cron) == ['manual', 'refused']
    assert cron['sent'][1][1]['reasons'] == ['open_transaction']


def test_the_button_never_restarts_in_b6(cron):
    cron['kind'] = 'manual-telegram'
    cron['checks'] = [guards(reasons=['b6_window'])]
    rp.cron_main()
    assert not cron['restarted'] and events(cron) == ['manual', 'refused']


def test_check_mode_never_acts_and_a_tick_speaks_only_when_it_would(cron, monkeypatch):
    monkeypatch.setenv('PG_RESTART_MODE', 'check')
    cron['checks'] = [guards()]
    rp.cron_main()
    assert cron['evicted'] == 0 and events(cron) == ['check'] and cron['sent'][0][1]['would_restart'] is True
    cron['sent'], cron['checks'] = [], [guards(reasons=['job_running'])]
    rp.cron_main()
    assert events(cron) == []
    cron['kind'], cron['checks'] = 'manual-telegram', [guards()]
    rp.cron_main()
    assert not cron['restarted'] and events(cron) == ['manual', 'check']


def test_a_failed_restart_is_reported_and_exits_1(cron, monkeypatch):
    cron['kind'], cron['checks'] = 'manual-telegram', [guards()]
    monkeypatch.setattr(rp, 'restart', lambda services: (_ for _ in ()).throw(SystemExit('not back')))
    assert rp.cron_main() == 1
    assert events(cron) == ['manual', 'started', 'failed'] and cron['sent'][2][1]['reasons'] == ['postgres_not_back']


def test_every_report_passes_the_monitor_shape(cron, monkeypatch):
    """What the cron sends is what telegram-monitor accepts (the two files must agree), for every event and reason."""
    sys.path.insert(0, str(ROOT / 'apps/telegram-monitor'))
    tm = pytest.importorskip('telegram_monitor')
    runs = [('manual-telegram', [guards(reasons=['job_running']), guards()], 'apply', None),
            ('manual-telegram', [guards(reasons=['open_transaction'])], 'apply', None),
            ('scheduled', [guards()], 'apply', None),
            ('manual-railway', [guards(reasons=['autovacuum'])], 'apply', None),
            ('manual-railway', [guards()], 'apply', RuntimeError('x')),
            ('manual-railway', [guards()], 'check', None)]
    seen = []
    for kind, checks, mode, error in runs:
        cron['kind'], cron['checks'], cron['sent'] = kind, checks, []
        cron['evict'] = error or {'evicted': True, 'ms': 1400}
        monkeypatch.setenv('PG_RESTART_MODE', mode)
        monkeypatch.setenv('PG_RESTART_WAIT_MINUTES', '5')
        monkeypatch.setenv('PG_EVICT_WAIT_MINUTES', '5')
        rp.cron_main()
        for event, details in cron['sent']:
            seen.append(event)
            full = dict(details, kind=kind, event=event)
            msg = tm.build_postgres_restart_message(
                tm.parse_postgres_restart(f'pg-restart-{kind}-20261104T0300-{event}', full))
            assert msg and 'None' not in msg
    assert {'manual', 'started', 'success', 'refused', 'evicted', 'failed', 'check'} <= set(seen)


def test_every_reason_the_cron_can_send_has_words_in_the_monitor():
    sys.path.insert(0, str(ROOT / 'apps/telegram-monitor'))
    tm = pytest.importorskip('telegram_monitor')
    codes = set(rp.HARD) | set(rp.SOFT) | set(rp.EVICT_ONLY) | {'memory_low', 'auto_off', 'evict_failed',
                                                                 'postgres_not_back', 'edge_not_ready'}
    assert codes <= set(tm.POSTGRES_RESTART_REASONS)


# ERRORS M433: the Railway credential is the first one Railway accepts; none working is one NOT_RUN line, never a
# traceback after a job's success line.
class _Answer:
    def __init__(self, body):
        self.body = body

    def read(self):
        return rp.json.dumps(self.body).encode()


@pytest.fixture
def railway(monkeypatch):
    """Railway replaced: `accept` names the credential values it accepts; `seen` the (header, value) pairs sent."""
    state = {'accept': set(), 'seen': [], 'errors': None}
    for name, _ in rp.CREDENTIALS:
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setitem(rp._auth, 'name', None)

    def urlopen(req, timeout):
        sent = {k.lower(): v for k, v in req.header_items()}
        value = sent.get('project-access-token') or sent.get('authorization')
        state['seen'].append(value)
        if value not in state['accept']:
            raise rp.urllib.error.HTTPError(req.full_url, 401, 'Unauthorized', {}, None)
        if state['errors']:
            return _Answer({'data': None, 'errors': [{'message': state['errors']}]})
        return _Answer({'data': {'ok': True}})
    monkeypatch.setattr(rp.urllib.request, 'urlopen', urlopen)
    return state


def test_a_refused_project_token_falls_back_to_the_session_credential(railway, monkeypatch):
    monkeypatch.setenv('RAILWAY_TOKEN', 'stale-project-token')
    monkeypatch.setenv('RAILWAY_API_TOKEN', 'session-token')
    railway['accept'] = {'Bearer session-token'}
    assert rp.gql('query{ok}', {}) == {'ok': True}
    assert railway['seen'] == ['stale-project-token', 'Bearer session-token']
    assert rp._auth['name'] == 'RAILWAY_API_TOKEN'
    railway['seen'].clear()
    rp.gql('query{ok}', {})                                   # the one that worked is tried first afterwards
    assert railway['seen'] == ['Bearer session-token']


def test_the_cron_token_comes_first_and_is_sent_as_a_project_token(railway, monkeypatch):
    monkeypatch.setenv('RAILWAY_RESTART_TOKEN', 'cron-token')
    monkeypatch.setenv('RAILWAY_API_TOKEN', 'session-token')
    railway['accept'] = {'cron-token', 'Bearer session-token'}
    rp.gql('query{ok}', {})
    assert railway['seen'] == ['cron-token'] and rp._auth['name'] == 'RAILWAY_RESTART_TOKEN'


def test_an_error_that_is_not_about_the_credential_is_not_retried(railway, monkeypatch):
    monkeypatch.setenv('RAILWAY_TOKEN', 'project-token')
    monkeypatch.setenv('RAILWAY_API_TOKEN', 'session-token')
    railway['accept'] = {'project-token', 'Bearer session-token'}
    railway['errors'] = 'Deployment not found'
    with pytest.raises(SystemExit, match='Railway refused: Deployment not found'):
        rp.gql('query{ok}', {})
    assert railway['seen'] == ['project-token']


def test_no_working_credential_is_one_not_run_line(railway, monkeypatch, capsys):
    monkeypatch.setenv('RAILWAY_TOKEN', 'stale-project-token')
    monkeypatch.setattr(rp.sys, 'argv', ['restart_postgres.py', '--apply'])
    assert rp.main() == 4
    lines = capsys.readouterr().out.strip().splitlines()
    assert len(lines) == 1 and lines[0].startswith('POSTGRES_RESTART NOT_RUN: ')
    assert 'RAILWAY_TOKEN' in lines[0] and 'stale-project-token' not in lines[0]   # names only, never a value


def project_of(*services):
    """A Railway project answer: (name, environment, healthcheck, Railway domains, custom domains) per service."""
    return {'project': {'services': {'edges': [
        {'node': {'name': name, 'serviceInstances': {'edges': [{'node': {
            'environmentId': env, 'healthcheckPath': health,
            'domains': {'serviceDomains': [{'domain': d} for d in railway],
                        'customDomains': [{'domain': d} for d in custom]}}}]}}}
        for name, env, health, railway, custom in services]}}}


def test_every_public_website_is_waited_for_after_a_restart(monkeypatch):
    """ERRORS M513 S7: the restart waits for each website's /ready, the live site's too, derived from the project
    (a /ready healthcheck and a public domain); private services and other environments are left out."""
    monkeypatch.delenv('EDGE_BFF_URL', raising=False)
    answer = project_of(('edge-bff', rp.ENV, '/ready', ['edge-bff-dev.up.railway.app'], []),
                        ('edge-bff-live', rp.ENV, '/ready', [], ['app.edgefinance.id']),
                        ('terminal-api', rp.ENV, '/ready', [], []),                      # private
                        ('pgweb', rp.ENV, None, ['pgweb-dev.up.railway.app'], []),        # no /ready
                        ('edge-bff', 'another-environment', '/ready', ['elsewhere.example'], []))
    monkeypatch.setattr(rp, 'gql', lambda query, variables: answer)
    assert rp.site_ready_urls() == {'edge-bff': 'https://edge-bff-dev.up.railway.app/ready',
                                    'edge-bff-live': 'https://app.edgefinance.id/ready'}
    monkeypatch.setenv('EDGE_BFF_URL', 'https://one.example/ready')
    assert rp.site_ready_urls() == {'edge-bff': 'https://one.example/ready'}


def test_the_restart_succeeds_only_when_every_website_answers():
    assert rp.worst_ready({'edge-bff': 200, 'edge-bff-live': 200}) == 200
    assert rp.worst_ready({'edge-bff': 200, 'edge-bff-live': 503}) == 503
    assert rp.worst_ready({'edge-bff': 200, 'edge-bff-live': None}) is None
    assert rp.worst_ready({}) is None                       # no website found is not a success


def test_a_restart_with_one_website_down_reports_a_failure(cron, monkeypatch):
    def down(services):
        cron['restarted'] = True
        ready = {'edge-bff': 200, 'edge-bff-live': 503}
        return {'deployment': 'd', 'start_before': 'a', 'start_after': 'b', 'seconds': 14, 'sites_ready': ready,
                'edge_bff_ready': rp.worst_ready(ready)}
    monkeypatch.setattr(rp, 'restart', down)
    cron['kind'], cron['checks'] = 'manual-telegram', [guards()]      # a restart is only the button's (EXEC-PG-EVICT)
    assert rp.cron_main() == 1
    assert cron['restarted'] and events(cron) == ['manual', 'started', 'failed']
    assert cron['sent'][-1][1]['edge_ready'] == 503 and cron['sent'][-1][1]['reasons'] == ['edge_not_ready']


def test_a_railway_read_failing_after_the_restart_never_says_postgres_did_not_come_back(monkeypatch):
    """The live checker after the switch-on (F4): the websites are listed before the restart; when Railway cannot be
    read, the restart still reports that Postgres came back, and the websites as unconfirmed (EDGE not ready), never
    postgres_not_back or an exception."""
    starts = iter(['a', 'b'])
    monkeypatch.setattr(rp, 'postgres_start', lambda: next(starts))
    monkeypatch.setattr(rp.time, 'sleep', lambda s: None)
    calls = []

    def gql(query, variables):
        calls.append('restart' if 'deploymentRestart' in query else 'sites' if 'serviceInstances' in query else 'other')
        if 'deployments(' in query:
            return {'deployments': {'edges': [{'node': {'id': 'dep1', 'status': 'SUCCESS'}}]}}
        if 'deploymentRestart' in query:
            return {'deploymentRestart': True}
        raise OSError('Railway cannot be read')        # the website list
    monkeypatch.setattr(rp, 'gql', gql)
    monkeypatch.delenv('EDGE_BFF_URL', raising=False)
    result = rp.restart({'Postgres': 'pg'})
    assert result['start_after'] == 'b' and result['sites_ready'] == {} and result['edge_bff_ready'] is None
    # the list was asked for before the restart
    assert calls.index('sites') < calls.index('restart')


def test_the_websites_are_read_once_before_the_restart(monkeypatch):
    starts = iter(['a', 'b'])
    order = []
    monkeypatch.setattr(rp, 'postgres_start', lambda: next(starts))
    monkeypatch.setattr(rp.time, 'sleep', lambda s: None)
    monkeypatch.setattr(rp, 'site_ready_urls', lambda: order.append('list') or {'edge-bff': 'https://beta/ready',
                                                                                 'edge-bff-live': 'https://live/ready'})
    monkeypatch.setattr(rp, 'ready_status', lambda url: order.append(url) or 200)

    def gql(query, variables):
        if 'deploymentRestart' in query:
            order.append('restart')
            return {'deploymentRestart': True}
        return {'deployments': {'edges': [{'node': {'id': 'dep1', 'status': 'SUCCESS'}}]}}
    monkeypatch.setattr(rp, 'gql', gql)
    result = rp.restart({'Postgres': 'pg'})
    assert order == ['list', 'restart', 'https://beta/ready', 'https://live/ready']
    assert result['edge_bff_ready'] == 200 and result['sites_ready'] == {'edge-bff': 200, 'edge-bff-live': 200}


def test_a_service_of_another_environment_is_left_out(monkeypatch):
    """ERRORS M584: a service with no instance in this environment (one created in staging only) is not asked for a cron
    schedule here; asking it is refused by Railway and stopped every restart."""
    other = 'f' * 8 + '-0000-0000-0000-' + 'f' * 12
    answer = {'project': {'services': {'edges': [
        {'node': {'id': 'a', 'name': 'terminal-publisher', 'serviceInstances': {'edges': [{'node': {'environmentId': rp.ENV}}]}}},
        {'node': {'id': 'b', 'name': 'market-brief-staging-poc', 'serviceInstances': {'edges': [{'node': {'environmentId': other}}]}}},
        {'node': {'id': 'c', 'name': 'DB2', 'serviceInstances': None}}]}}}
    monkeypatch.setattr(rp, 'gql', lambda q, v: answer)
    assert rp.services_by_name() == {'terminal-publisher': 'a'}
