"""EXEC-ALERT-LINE-GAP step 7 (the user, 2026-12-18: "waktu putaran di /health worker dan peringatan Telegram bila
melewati anggaran"; the open part ERRORS D2-02: nobody read the worker's live_source): the alert worker's health, watched.

The alert worker (apps/alert-worker) reads every alert every ALERT_EVAL_SECONDS (15). Its open GET /health says how long
the last reading took (last_cycle.ms), the budget (cycle_budget_ms, ALERT_CYCLE_BUDGET_MS, 5000), how many readings in a
row were over it (slow_cycles) and whether the live price source (Redis) fails now (live_source.failing). One edge-bff
reads it: the beta's (Watch.ready; the worker serves both sites, so a second reader would send every message twice).
Every WATCH_SECONDS (60) it reads /health and decides:

  slow    slow_cycles >= SLOW_READINGS (3): the worker over its budget three readings in a row
  live    live_source.failing in every reading of this watcher for LIVE_FAILING_SECONDS (300)
  normal  both clear after a warning: slow_cycles 0 with a reading done, and live_source.failing false

A warning is sent once when its condition starts, and at most once per kind per REPEAT_SECONDS (3600): a condition that
clears and comes back within the hour is told again only when the hour has passed and it still holds; a condition that
lasts is not repeated. One "normal" follows the warnings when both clear. A message is posted to telegram-monitor (source
Alert_Worker_Health, edge-bff's own secret TELEGRAM_SUPPORT_SECRET, the support summaries' way); one not answered 200 is
posted again at the next reading with the same id (telegram-monitor's log sends one message per id), at most
TELEGRAM_ATTEMPTS times; a 4xx is a refusal of the shape and is not posted again.

The state lives in memory only (no table): a restart of edge-bff forgets which warnings were sent, so a condition that
still holds is told once more after the readings it needs, and a "normal" for a warning sent before the restart is not
sent. The message carries the site, a time and numbers only (telegram-monitor's parse_alert_worker_health checks the
shape): no key, no address, no alert, no user. A worker that cannot be read is logged (the first time and every 30th),
not sent: the exchange loop's own log names it too (alert_exchange_failed).
"""
from __future__ import annotations

import asyncio
import json
import logging
import math
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import httpx

from . import logs, wake
from .config import BETA

logger = logging.getLogger('edge_bff.alert_health')
# the rule of app/backtest.py: uvicorn sets up only its own loggers, so an INFO line here needs its own handler
if not logger.hasHandlers():
    _handler = logs.handler()                # Railway's level on each JSON line (app/logs.py, live checker F3)
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)

TELEGRAM_SOURCE = 'Alert_Worker_Health'      # telegram-monitor ALERT_HEALTH_SOURCE
EVENTS = ('slow', 'live', 'normal')          # telegram-monitor ALERT_HEALTH_EVENTS
WATCH_SECONDS = 60.0
SLOW_READINGS = 3
LIVE_FAILING_SECONDS = 300.0
REPEAT_SECONDS = 3600.0
TELEGRAM_ATTEMPTS = 5
HEALTH_TIMEOUT_SECONDS = 10.0
LOG_EVERY = 30                               # an unreadable worker is logged the first time and every 30th reading
JAKARTA = timezone(timedelta(hours=7))       # WIB: no daylight saving
STAMP = '%Y-%m-%d %H:%M:%S'
BUDGET_MS = (100, 300_000)                   # apps/alert-worker/src/config.ts ALERT_CYCLE_BUDGET_MS bounds


def _whole(value):
    """A whole number of 0 or more as the worker sends it, else None (a bool is not a number here)."""
    return value if isinstance(value, int) and not isinstance(value, bool) and value >= 0 else None


def _moment(value):
    """An ISO time of the worker (Date.toISOString) as a UTC datetime, else None."""
    if not isinstance(value, str):
        return None
    try:
        at = datetime.fromisoformat(value.replace('Z', '+00:00'))
    except ValueError:
        return None
    return at if at.tzinfo is not None else None


@dataclass(frozen=True)
class Reading:
    """What the watcher reads of one /health answer. A field the worker does not send (a build before step 7 has no
    cycle_budget_ms or slow_cycles) is None: the check that needs it waits."""
    slow_cycles: int | None
    budget_ms: int | None
    last_ms: int | None
    alerts: int | None
    live_failing: bool
    live_ok_at: datetime | None


def reading_of(body):
    """The worker's /health answer (apps/alert-worker/src/server.ts) read, or None when it is not that answer."""
    if not isinstance(body, dict) or body.get('ok') is not True:
        return None
    last = body.get('last_cycle') if isinstance(body.get('last_cycle'), dict) else {}
    source = body.get('live_source') if isinstance(body.get('live_source'), dict) else {}
    budget = _whole(body.get('cycle_budget_ms'))
    return Reading(slow_cycles=_whole(body.get('slow_cycles')),
                   budget_ms=budget if budget is not None and BUDGET_MS[0] <= budget <= BUDGET_MS[1] else None,
                   last_ms=_whole(last.get('ms')), alerts=_whole(last.get('alerts')),
                   live_failing=source.get('failing') is True, live_ok_at=_moment(source.get('ok_at')))


class Watch:
    """The reader of the alert worker's /health and the Telegram sender (module docstring)."""

    def __init__(self, settings, worker_transport=None, telegram_transport=None, clock=time.time):
        self.settings, self.clock = settings, clock
        self.worker_transport, self.telegram_transport = worker_transport, telegram_transport
        self.http = {}
        self.alarms = set()          # the kinds warned and not yet followed by a "normal"
        self.warned_at = {}          # kind -> the clock of its last warning
        self.live_seen = None        # the clock of this watcher's first reading of live_source.failing in a row
        self.outbox = []             # [{'execution_id', 'details', 'tries'}] not accepted by telegram-monitor yet
        self.unreadable = 0
        self.stopping = asyncio.Event()

    @property
    def ready(self):
        """The beta's edge-bff with the worker and telegram-monitor configured (the variables it already holds)."""
        s = self.settings
        return bool(s.site == BETA and s.alert_worker_url and s.telegram_notify_url and s.telegram_support_secret)

    def stop(self):
        self.stopping.set()

    async def aclose(self):
        for client in self.http.values():
            await client.aclose()
        self.http = {}

    def client(self, which):
        if which not in self.http:
            transport = (self.worker_transport if which == 'worker'
                         else self.telegram_transport or wake.async_transport('telegram-monitor'))
            self.http[which] = httpx.AsyncClient(timeout=httpx.Timeout(HEALTH_TIMEOUT_SECONDS), transport=transport)
        return self.http[which]

    # ---- the decision (no I/O) ---------------------------------------------------------------------------------------

    def observe(self, r, now):
        """The messages one reading calls for, as (event, details); the state moves with them."""
        if r.live_failing:
            if self.live_seen is None:
                self.live_seen = now
        else:
            self.live_seen = None
        # slow with the facts its message shows: the budget, and the last reading over it with its count of alerts
        on = {'slow': (r.slow_cycles is not None and r.slow_cycles >= SLOW_READINGS and r.budget_ms is not None
                       and r.last_ms is not None and r.last_ms > r.budget_ms and r.alerts is not None),
              'live': self.live_seen is not None and now - self.live_seen >= LIVE_FAILING_SECONDS}
        out = []
        for kind in ('slow', 'live'):
            if on[kind] and kind not in self.alarms and now - self.warned_at.get(kind, -math.inf) >= REPEAT_SECONDS:
                self.alarms.add(kind)
                self.warned_at[kind] = now
                out.append((kind, self.details(kind, r, now)))
        # slow is clear when the last reading was within the budget; a worker that has not finished one since its start
        # says nothing yet; a worker that does not count (a build before step 7) has no slow condition to clear
        slow_clear = r.slow_cycles is None or (r.slow_cycles == 0 and r.last_ms is not None)
        if self.alarms and slow_clear and not r.live_failing:
            self.alarms.clear()
            out.append(('normal', self.details('normal', r, now)))
        return out

    def details(self, event, r, now):
        """The fixed shape telegram-monitor accepts (parse_alert_worker_health): the site, the time (WIB) and numbers."""
        at = datetime.fromtimestamp(now, JAKARTA)
        since = None
        if r.live_failing and r.live_ok_at is not None and r.live_ok_at.timestamp() <= now:
            since = r.live_ok_at.astimezone(JAKARTA).strftime(STAMP)
        return {'event': event, 'site': self.settings.site, 'at': at.strftime(STAMP),
                'slow_cycles': r.slow_cycles or 0, 'budget_ms': r.budget_ms, 'last_ms': r.last_ms, 'alerts': r.alerts,
                'live_failing': r.live_failing, 'live_since': since}

    @staticmethod
    def execution_id(details):
        """One id per message: the site, the event and its time (telegram-monitor sends one message per id)."""
        stamp = details['at'].replace('-', '').replace(':', '').replace(' ', '')
        return f"alert-worker-{details['site']}-{details['event']}-{details['at'][:10]}-{stamp[8:]}"

    # ---- the I/O -----------------------------------------------------------------------------------------------------

    async def read(self):
        """The worker's /health read, or None (it is open: no key is sent)."""
        try:
            answer = await self.client('worker').get(self.settings.alert_worker_url + '/health')
            answer.raise_for_status()
            return reading_of(answer.json())
        except (httpx.HTTPError, ValueError):
            return None

    async def post(self, item):
        """One message to telegram-monitor: 'sent' (200), 'refused' (4xx: the shape or the secret; not posted again) or
        'retry'. Never raises."""
        s = self.settings
        try:
            answer = await self.client('telegram').post(
                s.telegram_notify_url, headers={'X-Notify-Secret': s.telegram_support_secret},
                json={'source_table': TELEGRAM_SOURCE, 'execution_id': item['execution_id'], 'details': item['details']})
        except httpx.HTTPError as e:
            logger.warning(json.dumps({'event': 'alert_health_telegram_failed', 'kind': item['details']['event'],
                                       'error': type(e).__name__, 'try': item['tries'] + 1}))
            return 'retry'
        if answer.status_code == 200:
            return 'sent'
        logger.warning(json.dumps({'event': 'alert_health_telegram_failed', 'kind': item['details']['event'],
                                   'status': answer.status_code, 'try': item['tries'] + 1}))
        return 'refused' if 400 <= answer.status_code < 500 else 'retry'

    async def flush(self):
        """Every message not accepted yet, in order; each at most TELEGRAM_ATTEMPTS times."""
        keep = []
        for item in self.outbox:
            outcome = await self.post(item)
            if outcome == 'sent':
                logger.info(json.dumps({'event': 'alert_health_told', 'kind': item['details']['event'],
                                        'execution_id': item['execution_id']}))
                continue
            item['tries'] += 1
            if outcome == 'retry' and item['tries'] < TELEGRAM_ATTEMPTS:
                keep.append(item)
            else:
                logger.error(json.dumps({'event': 'alert_health_telegram_dropped', 'kind': item['details']['event'],
                                         'tries': item['tries'], 'refused': outcome == 'refused'}))
        self.outbox = keep

    async def tick(self):
        """One reading: /health, the decision, then every message not accepted yet."""
        now = self.clock()
        r = await self.read()
        if r is None:
            self.unreadable += 1
            if self.unreadable == 1 or self.unreadable % LOG_EVERY == 0:
                logger.warning(json.dumps({'event': 'alert_health_unreadable', 'readings': self.unreadable}))
        else:
            if self.unreadable:
                logger.info(json.dumps({'event': 'alert_health_readable', 'after_readings': self.unreadable}))
                self.unreadable = 0
            for event, details in self.observe(r, now):
                logger.log(logging.INFO if event == 'normal' else logging.WARNING, json.dumps(
                    {'event': 'alert_health_' + event, **{k: details[k] for k in (
                        'slow_cycles', 'budget_ms', 'last_ms', 'alerts', 'live_failing', 'live_since')}}))
                self.outbox.append({'execution_id': self.execution_id(details), 'details': details, 'tries': 0})
        await self.flush()

    async def run(self):
        while not self.stopping.is_set():
            try:
                await self.tick()
            except Exception as e:                   # noqa: BLE001 - its class only; the watch goes on
                logger.warning(json.dumps({'event': 'alert_health_failed', 'error': type(e).__name__}))
            try:
                await asyncio.wait_for(self.stopping.wait(), timeout=WATCH_SECONDS)
            except asyncio.TimeoutError:
                pass
