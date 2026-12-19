"""EXEC-ALERT-LINE-GAP step 7 (the user, 2026-12-18: "waktu putaran di /health worker dan peringatan Telegram bila
melewati anggaran"; ERRORS D2-02: nobody read the worker's live_source): app/alert_health.py.

What the beta's edge-bff tells Telegram of the alert worker's /health: one warning on the third reading in a row over the
budget, one when the live price source has failed for five minutes, one "normal" when both clear after a warning, at most
one warning per kind per hour, a message telegram-monitor did not accept posted again with the same id. What never
happens: a message from the live site, a message without telegram-monitor's shape, a key, an address or an alert in it."""
import asyncio
import dataclasses
import importlib.util
import json
import logging
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient

from app import alert_health as H
from app import alerts as A
from app.main import create_app
from conftest import FakeOrc

NOTIFY = 'http://telegram-monitor.invalid/notify'
SECRET = 's' * 40
WORKER = 'http://alert-worker.invalid:8080'
T0 = datetime(2026, 12, 18, 3, 14, tzinfo=timezone.utc).timestamp()          # 10:14:00 WIB


def settings_of(site='beta', **change):
    base = dict(site=site, alert_worker_url=WORKER, telegram_notify_url=NOTIFY, telegram_support_secret=SECRET)
    return SimpleNamespace(**{**base, **change})


def health(ms=3300, slow=0, failing=False, ok_at='2026-12-18T03:14:00.000Z', alerts=10000, budget=5000, **change):
    """The worker's /health (apps/alert-worker/src/server.ts) as it answers since step 7."""
    body = {'ok': True, 'live': True,
            'live_source': {'ok_at': ok_at, 'failed_at': '2026-12-18T03:14:30.000Z' if failing else None, 'failing': failing},
            'sites': {'beta': {'alerts': alerts, 'unreadable': 0, 'pending': 0}, 'live': {'alerts': 0, 'unreadable': 0, 'pending': 0}},
            'last_cycle': None if ms is None else {'alerts': alerts, 'pairs': 812, 'read': 3, 'firings': 0, 'failed': 0, 'ms': ms},
            'last_cycle_at': '2026-12-18T03:14:00.000Z', 'cycle_budget_ms': budget, 'slow_cycles': slow,
            'slow_since': '2026-12-18T03:13:00.000Z' if slow else None}
    body.update(change)
    return body


class Worker:
    """The alert worker's /health as a fake: it answers `body` with `status` (an exception class: the connection fails)."""

    def __init__(self):
        self.status, self.body, self.seen = 200, health(), []

    def __call__(self, request):
        self.seen.append({'url': str(request.url), 'key': request.headers.get('x-alert-worker-key')})
        if isinstance(self.status, type):
            raise self.status('down', request=request)
        return httpx.Response(self.status, json=self.body)

    def transport(self):
        return httpx.MockTransport(self)


class Telegram:
    """telegram-monitor's /notify as a fake: each post it is sent, answered with the next of `statuses` (then 200)."""

    def __init__(self, *statuses):
        self.statuses, self.seen = list(statuses), []

    def __call__(self, request):
        self.seen.append({'url': str(request.url), 'secret': request.headers.get('x-notify-secret'),
                          'body': json.loads(request.content)})
        status = self.statuses.pop(0) if self.statuses else 200
        if isinstance(status, type):
            raise status('down', request=request)
        return httpx.Response(status, json={'status': 'sent' if status == 200 else 'x'})

    def transport(self):
        return httpx.MockTransport(self)

    def events(self):
        return [s['body']['details']['event'] for s in self.seen]


def watch_of(worker, telegram, settings=None):
    clock = {'t': T0}
    w = H.Watch(settings or settings_of(), worker_transport=worker.transport(), telegram_transport=telegram.transport(),
                clock=lambda: clock['t'])
    return w, clock


def drive(w, clock, worker, steps, every=60):
    """Each step a /health body (None: the worker cannot be read), one tick each, `every` seconds apart."""
    async def run():
        for body in steps:
            if body is None:
                worker.status = httpx.ConnectError
            else:
                worker.status, worker.body = 200, body
            await w.tick()
            clock['t'] += every
        await w.aclose()
    asyncio.run(run())


def reading(**k):
    return H.reading_of(health(**k))


# ---- the decision ------------------------------------------------------------------------------------------------------

def test_a_slow_worker_is_told_on_its_third_reading_in_a_row_and_normal_once_when_back():
    worker, telegram = Worker(), Telegram()
    w, clock = watch_of(worker, telegram)
    drive(w, clock, worker, [health(ms=6200, slow=1), health(ms=26000, slow=2), health(ms=6234, slow=3),
                             health(ms=7000, slow=4), health(ms=7000, slow=5), health(ms=3400, slow=0), health(ms=3300)])
    assert telegram.events() == ['slow', 'normal']
    slow, normal = (s['body'] for s in telegram.seen)
    assert telegram.seen[0]['url'] == NOTIFY and telegram.seen[0]['secret'] == SECRET
    assert slow == {'source_table': 'Alert_Worker_Health', 'execution_id': 'alert-worker-beta-slow-2026-12-18-101600',
                    'details': {'event': 'slow', 'site': 'beta', 'at': '2026-12-18 10:16:00', 'slow_cycles': 3,
                                'budget_ms': 5000, 'last_ms': 6234, 'alerts': 10000, 'live_failing': False,
                                'live_since': None, 'minutes': None}}
    assert normal['execution_id'] == 'alert-worker-beta-normal-2026-12-18-101900'
    assert normal['details'] == {'event': 'normal', 'site': 'beta', 'at': '2026-12-18 10:19:00', 'slow_cycles': 0,
                                 'budget_ms': 5000, 'last_ms': 3400, 'alerts': 10000, 'live_failing': False,
                                 'live_since': None, 'minutes': None}
    assert all(s['key'] is None for s in worker.seen)                     # /health is open: the key never travels
    assert all(s['url'] == WORKER + '/health' for s in worker.seen)


def test_two_slow_readings_are_not_a_warning():
    w = H.Watch(settings_of())
    for k, slow in enumerate((1, 2, 0, 1, 2, 0)):
        assert w.observe(reading(ms=6000 if slow else 3000, slow=slow), T0 + 60 * k) == []


def test_at_most_one_warning_per_kind_per_hour_and_a_lasting_one_is_not_repeated():
    w = H.Watch(settings_of())
    told = lambda r, t: [e for e, _ in w.observe(r, t)]
    assert told(reading(ms=6000, slow=3), T0) == ['slow']
    assert told(reading(ms=3000), T0 + 60) == ['normal']
    for k in range(2, 60):                                                 # back within the hour: not told again
        assert told(reading(ms=6000, slow=3 + k), T0 + 60 * k) == []
    assert told(reading(ms=6000, slow=99), T0 + 3600) == ['slow']          # the hour passed and it still holds
    for k in range(61, 200):                                               # it lasts: never repeated
        assert told(reading(ms=6000, slow=99 + k), T0 + 60 * k) == []
    assert told(reading(ms=3000), T0 + 60 * 200) == ['normal']


def test_the_live_source_failing_five_minutes_is_told_with_its_last_answer():
    worker, telegram = Worker(), Telegram()
    w, clock = watch_of(worker, telegram)
    failing = dict(failing=True, ok_at='2026-12-18T03:13:30.000Z')         # it last answered at 10:13:30 WIB
    drive(w, clock, worker, [health(**failing)] * 5)                       # 10:14 .. 10:18: four minutes seen
    assert telegram.seen == []
    drive(w, clock, worker, [health(**failing), health(**failing), health(ms=3300, slow=1, failing=False),
                             health(ms=3300, slow=0)])
    assert telegram.events() == ['live', 'normal']                         # normal waits until both are clear
    live = telegram.seen[0]['body']
    assert live['execution_id'] == 'alert-worker-beta-live-2026-12-18-101900'
    assert live['details'] == {'event': 'live', 'site': 'beta', 'at': '2026-12-18 10:19:00', 'slow_cycles': 0,
                               'budget_ms': 5000, 'last_ms': 3300, 'alerts': 10000, 'live_failing': True,
                               'live_since': '2026-12-18 10:13:30', 'minutes': None}


def test_a_failing_that_comes_and_goes_is_not_five_minutes():
    w = H.Watch(settings_of())
    for k in range(30):
        assert w.observe(reading(failing=k % 4 != 3), T0 + 60 * k) == []


def test_both_warnings_then_one_normal():
    w = H.Watch(settings_of())
    told = lambda r, t: [e for e, _ in w.observe(r, t)]
    assert told(reading(ms=6000, slow=3, failing=True, ok_at=None), T0) == ['slow']
    assert told(reading(ms=6000, slow=4, failing=True, ok_at=None), T0 + 300) == ['live']
    assert told(reading(ms=3000, slow=0, failing=True, ok_at=None), T0 + 360) == []
    assert told(reading(ms=3000, slow=0), T0 + 420) == ['normal']
    assert told(reading(ms=3000, slow=0), T0 + 480) == []


def test_a_worker_that_restarted_or_predates_the_budget():
    w = H.Watch(settings_of())
    told = lambda r, t: [e for e, _ in w.observe(r, t)]
    assert told(reading(ms=6000, slow=3), T0) == ['slow']
    assert told(reading(ms=None, slow=0), T0 + 60) == []                   # restarted, no reading done yet: not normal
    assert told(reading(ms=3000, slow=0), T0 + 120) == ['normal']
    old = H.reading_of({k: v for k, v in health(failing=True, ok_at=None).items()
                        if k not in ('cycle_budget_ms', 'slow_cycles', 'slow_since')})
    assert (old.slow_cycles, old.budget_ms) == (None, None)               # a build before step 7: no slow check
    w2 = H.Watch(settings_of())
    assert [e for e, _ in w2.observe(old, T0)] == []
    events = w2.observe(old, T0 + 300)
    assert [e for e, _ in events] == ['live'] and events[0][1]['budget_ms'] is None and events[0][1]['live_since'] is None
    back = H.reading_of({k: v for k, v in health().items() if k not in ('cycle_budget_ms', 'slow_cycles', 'slow_since')})
    assert [e for e, _ in w2.observe(back, T0 + 360)] == ['normal']


def test_what_is_not_the_workers_answer_reads_as_nothing():
    for body in (None, [], 'ok', {'ok': False}, {}):
        assert H.reading_of(body) is None
    r = H.reading_of(health(slow=True, budget='5000', live_source={'failing': 'yes', 'ok_at': 'yesterday'},
                            last_cycle={'ms': -1, 'alerts': 1.5}))
    assert (r.slow_cycles, r.budget_ms, r.last_ms, r.alerts, r.live_failing, r.live_ok_at) == (None,) * 4 + (False, None)


# ---- the delivery -------------------------------------------------------------------------------------------------------

def test_a_message_not_accepted_is_posted_again_with_the_same_id_and_a_refusal_is_not():
    worker, telegram = Worker(), Telegram(500, httpx.ConnectError, 202)
    w, clock = watch_of(worker, telegram)
    drive(w, clock, worker, [health(ms=6000, slow=3)] + [health(ms=6000, slow=4 + k) for k in range(4)])
    assert [s['body']['execution_id'] for s in telegram.seen] == ['alert-worker-beta-slow-2026-12-18-101400'] * 4
    assert w.outbox == []                                                   # the 4th post was answered 200
    worker, telegram = Worker(), Telegram(*[503] * 10)
    w, clock = watch_of(worker, telegram)
    drive(w, clock, worker, [health(ms=6000, slow=3 + k) for k in range(8)])
    assert len(telegram.seen) == H.TELEGRAM_ATTEMPTS and w.outbox == []     # at most five posts, then dropped
    worker, telegram = Worker(), Telegram(400)
    w, clock = watch_of(worker, telegram)
    drive(w, clock, worker, [health(ms=6000, slow=3 + k) for k in range(3)])
    assert len(telegram.seen) == 1 and w.outbox == []                       # a refused shape is never posted again


def test_an_unreadable_worker_is_logged_once_and_told_as_down_on_its_third_reading(caplog):
    # check round r2 L-03: a worker away was only logged; it is told ("down") once it lasts DOWN_READINGS readings, and a
    # "normal" follows when it answers again
    worker, telegram = Worker(), Telegram()
    w, clock = watch_of(worker, telegram)
    with caplog.at_level(logging.INFO, logger='edge_bff.alert_health'):
        drive(w, clock, worker, [None] * 2 + [health()])
    assert telegram.seen == []                                              # two readings: not yet
    with caplog.at_level(logging.INFO, logger='edge_bff.alert_health'):
        drive(w, clock, worker, [None] * 5 + [health()])
    assert telegram.events() == ['down', 'normal']
    assert telegram.seen[0]['body']['details']['minutes'] == 3
    lines = [json.loads(r.getMessage()) for r in caplog.records if r.name == 'edge_bff.alert_health']
    assert [x['event'] for x in lines][:2] == ['alert_health_unreadable', 'alert_health_readable']
    assert 'alert_health_down' in [x['event'] for x in lines]
    assert SECRET not in caplog.text


def test_r2_a_stalled_reading_a_stopped_loop_a_stale_feed_and_unreadable_files_are_told():
    # check round r2 L-02, L-04, L-05: a reading running two minutes (a hang), none finished for two minutes while the worker
    # answers (the loop stopped), the newest live bar of today 45 minutes old in the continuous hours, the files failing 5 min
    at = lambda t: datetime.fromtimestamp(t, timezone.utc).isoformat().replace('+00:00', 'Z')
    w = H.Watch(settings_of())
    out = w.observe(H.reading_of(health(cycle_running_ms=121_000, last_cycle_at=at(T0 - 130))), T0)
    assert [e for e, _ in out] == ['stalled'] and out[0][1]['minutes'] == 2
    out = w.observe(H.reading_of(health(cycle_running_ms=None, last_cycle_at=at(T0 + 55))), T0 + 60)
    assert [e for e, _ in out] == ['normal']
    w = H.Watch(settings_of())
    assert [e for e, _ in w.observe(H.reading_of(health(cycle_running_ms=None, last_cycle_at=at(T0 - 200))), T0)] == ['stalled']
    # a worker before r2 (no cycle_running_ms) is never read as stopped by its last reading's age
    assert H.Watch(settings_of()).observe(H.reading_of(health(last_cycle_at=at(T0 - 3600))), T0) == []
    # stale: 10:14 WIB on a Friday is inside 09:15-11:30; a bar of today 46 minutes old; not one of yesterday (a holiday)
    src = lambda newest: {'ok_at': at(T0), 'failed_at': None, 'failing': False, 'newest_bar_at': newest}
    w = H.Watch(settings_of())
    assert [e for e, _ in w.observe(H.reading_of(health(live_source=src(at(T0 - 46 * 60)))), T0)] == ['stale']
    assert H.Watch(settings_of()).observe(H.reading_of(health(live_source=src(at(T0 - 30 * 60)))), T0) == []
    assert H.Watch(settings_of()).observe(H.reading_of(health(live_source=src(at(T0 - 86400)))), T0) == []
    lunch = T0 + 2.5 * 3600                                                  # 12:44 WIB: the break, no warning
    assert H.Watch(settings_of()).observe(H.reading_of(health(live_source=src(at(lunch - 60 * 60)))), lunch) == []
    # files failing in every reading for five minutes
    w = H.Watch(settings_of())
    files = {'ok_at': None, 'failed_at': at(T0), 'failing': True, 'down_until': None}
    sent = [e for k in range(6) for e, _ in w.observe(H.reading_of(health(files_source=files)), T0 + 60 * k)]
    assert sent == ['files']


def test_only_the_beta_with_the_worker_and_telegram_watches():
    assert H.Watch(settings_of()).ready
    assert not H.Watch(settings_of(site='live')).ready                     # one reader: the live site never
    for change in ({'alert_worker_url': ''}, {'telegram_notify_url': ''}, {'telegram_support_secret': ''}):
        assert not H.Watch(settings_of(**change)).ready, change


def test_the_beta_starts_the_watch_with_its_loops_and_the_live_site_does_not(settings, store, monkeypatch):
    monkeypatch.setattr(A.WorkerClient, 'exchange', lambda self, site, alerts, version, acks: {})   # no real worker
    on = dataclasses.replace(settings, worker_enabled=True, alert_worker_url=WORKER, alert_worker_key='k' * 40,
                             telegram_notify_url=NOTIFY, telegram_support_secret=SECRET)
    for site, told in ((on, 1), (dataclasses.replace(on, site='live', multiuser=True, code_secret='c' * 40,
                                                     mfa_key='m' * 40, orc_url='', orc_key=''), 0)):
        worker, telegram = Worker(), Telegram()
        worker.body = health(ms=6000, slow=3)
        app = create_app(site, store, FakeOrc())
        app.state.alert_watch.worker_transport = worker.transport()
        app.state.alert_watch.telegram_transport = telegram.transport()
        with TestClient(app):
            end = time.monotonic() + 10
            while time.monotonic() < end and len(telegram.seen) < told:
                time.sleep(0.02)
            if not told:
                time.sleep(0.5)                                             # time for a watch that must not run to show
        assert len(telegram.seen) == told, site.site
        assert len(worker.seen) == told, site.site                          # the live site never reads it


# ---- one shape on both sides ----------------------------------------------------------------------------------------

def test_telegram_monitor_accepts_every_message_the_watch_sends():
    """The two services hold one shape (telegram-monitor parse_alert_worker_health, edge-bff Watch.details), one source
    name and one list of events; the monitor's secret rule opens this source to edge-bff's secret only."""
    path = Path(__file__).resolve().parents[2] / 'telegram-monitor' / 'telegram_monitor.py'
    spec = importlib.util.spec_from_file_location('telegram_monitor_alert_health_contract', path)
    monitor = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = monitor                     # its dataclasses read their own module while they are made
    spec.loader.exec_module(monitor)
    assert monitor.ALERT_HEALTH_SOURCE == H.TELEGRAM_SOURCE and monitor.ALERT_HEALTH_EVENTS == H.EVENTS
    assert monitor.ALERT_HEALTH_BUDGET_MS == H.BUDGET_MS
    sent = []
    for site in ('beta', 'live'):
        cases = [
            [reading(ms=6234, slow=3)],
            [reading(failing=True, ok_at='2026-12-18T03:13:30.000Z')] * 6,
            [reading(failing=True, ok_at='2026-12-17T09:00:00.000Z', ms=None, slow=0, alerts=0)] * 6,   # since yesterday
            [reading(failing=True, ok_at=None, ms=27000, slow=1)] * 6 + [reading(ms=3000)],
            [reading(ms=900000, slow=10_000, alerts=10_000_000, budget=300_000)] + [reading(ms=None, budget=100)]
            + [reading(ms=120, budget=100)],
            # check round r2: stalled, stale, files (down is sent by tick, below)
            [H.reading_of(health(cycle_running_ms=200_000))],
            [H.reading_of(health(live_source={'ok_at': None, 'failed_at': None, 'failing': False,
                                               'newest_bar_at': datetime.fromtimestamp(T0 - 3000, timezone.utc).isoformat()}))],
            [H.reading_of(health(files_source={'ok_at': None, 'failed_at': None, 'failing': True}))] * 6,
        ]
        for steps in cases:
            w = H.Watch(settings_of(site=site))
            for k, r in enumerate(steps):
                sent += w.observe(r, T0 + 60 * k)
    w = H.Watch(settings_of())
    w.unreadable = H.DOWN_READINGS
    sent.append(('down', w.down(T0)))
    assert {e for e, _ in sent} == set(H.EVENTS)
    for event, details in sent:
        execution_id = H.Watch.execution_id(details)
        health_ = monitor.parse_alert_worker_health(execution_id, details)
        text = monitor.build_alert_worker_health_message(health_)
        assert text and 'None' not in text and SECRET not in text
        assert monitor.EXECUTION_ID_PATTERN.fullmatch(execution_id)
    opens = monitor.secret_opens(SECRET, 'n' * 40, SECRET)
    assert opens(monitor.ALERT_HEALTH_SOURCE) and monitor.ALERT_HEALTH_SOURCE in monitor.SUPPORTED_SOURCES
    assert not monitor.secret_opens('n' * 40, 'n' * 40, SECRET)(monitor.ALERT_HEALTH_SOURCE)
