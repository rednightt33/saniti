"""EXEC-ALERT-LINE-GAP step 7 (the user, 2026-12-18: "waktu putaran di /health worker dan peringatan Telegram bila
melewati anggaran"; the open part ERRORS D2-02: nobody read the worker's live_source): the alert worker's health, watched.

The alert worker (apps/alert-worker) reads every alert every ALERT_EVAL_SECONDS (15). Its open GET /health says how long
the last reading took (last_cycle.ms), the budget (cycle_budget_ms, ALERT_CYCLE_BUDGET_MS, 5000), how many readings in a
row were over it (slow_cycles) and whether the live price source (Redis) fails now (live_source.failing). One edge-bff
reads it: the beta's (Watch.ready; the worker serves both sites, so a second reader would send every message twice).
Every WATCH_SECONDS (60) it reads /health and decides:

  slow    slow_cycles >= SLOW_READINGS (3): the worker over its budget three readings in a row
  live    live_source.failing in every reading of this watcher for LIVE_FAILING_SECONDS (300)
  stalled (check round r2 L-02) a reading running for STALL_SECONDS (120), or none finished for STALL_SECONDS while the
          worker answers: no alert is read meanwhile (the worker stops itself after ALERT_CYCLE_HARD_MS, 10 minutes)
  down    (r2 L-03) /health not read DOWN_READINGS (3) times in a row: the worker is away (down, a crash loop, a wrong URL)
  stale   (r2 L-04; ERRORS M1547) the market trades today (the newest live bar the worker read is today's) and for
          STALE_SECONDS (2700) of its continuous hours (STALE_WINDOWS, no break inside them) not one price of the whole
          exchange changed: the price feed stopped writing while Redis answers. What counts is the price worker's own
          count of written changes (idx:worker:heartbeat `changes`, `feed`), read at every reading. Never the age of a
          bar: a daily or hourly bar is over 45 minutes old by its nature, a quiet stock's 5-minute bar too; nor the
          worker's last_frame_ms, which TradingView's own pings move while no price comes
  files   (r2 L-05) files_source.failing in every reading for FILES_FAILING_SECONDS (300): the published files
  blind   (the audit of 2026-12-30, ERRORS M1747) alerts not read as they should be for BLIND_SECONDS (600) for a reason that is the
          system's and not the alert's (BLIND_WHY: no prices, prices that stopped, files away, an error; stocks and coins): `alerts` of them
  restarts (M1747) the worker began anew RESTARTS (3) times within RESTART_SECONDS (1800): it answers between two falls, so it is never
          "down", and reads little or nothing; `alerts` is the count of starts
  normal  all clear after a warning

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
not sent: the exchange loop's own log names it too (alert_exchange_failed); since check round r2 L-03 it is sent as "down"
once it lasts DOWN_READINGS readings.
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
EVENTS = ('slow', 'live', 'stalled', 'down', 'stale', 'files', 'blind', 'restarts', 'normal')   # telegram-monitor ALERT_HEALTH_EVENTS
WARNINGS = EVENTS[:-1]
WATCH_SECONDS = 60.0
SLOW_READINGS = 3
LIVE_FAILING_SECONDS = 300.0
FILES_FAILING_SECONDS = 300.0
STALL_SECONDS = 120.0
DOWN_READINGS = 3
BLIND_SECONDS = 600.0
BLIND_WHY = {'live_down', 'live_stopped', 'live_gap', 'no_data', 'files_down', 'failed', 'contract_stopped'}
RESTARTS, RESTART_SECONDS = 3, 1800.0
STALE_SECONDS = 2700.0
# the IDX's continuous trading hours with no break inside, every weekday (session 1 09:00-12:00, Friday to 11:30; session 2
# 13:30-15:50, Friday from 14:00), less a quarter hour for the feed's own ~10 minutes delay at the start
STALE_WINDOWS = (((9, 15), (11, 30)), ((14, 0), (15, 45)))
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
    running_ms: int | None = None              # r2 L-02: the reading running now, ms
    last_at: datetime | None = None            # when the last reading finished
    newest_bar_at: datetime | None = None      # r2 L-04: the open of the newest live bar the worker read; its day alone is used
    files_failing: bool = False                # r2 L-05
    blind: tuple = ()                          # M1747: (alerts, since) of each reason of BLIND_WHY
    started_at: datetime | None = None
    knows_running: bool = False                # the worker sends cycle_running_ms (a build with r2): its last_at is read


def reading_of(body):
    """The worker's /health answer (apps/alert-worker/src/server.ts) read, or None when it is not that answer."""
    if not isinstance(body, dict) or body.get('ok') is not True:
        return None
    last = body.get('last_cycle') if isinstance(body.get('last_cycle'), dict) else {}
    source = body.get('live_source') if isinstance(body.get('live_source'), dict) else {}
    budget = _whole(body.get('cycle_budget_ms'))
    files = body.get('files_source') if isinstance(body.get('files_source'), dict) else {}
    dark = body.get('blind') if isinstance(body.get('blind'), dict) else {}
    return Reading(slow_cycles=_whole(body.get('slow_cycles')),
                   budget_ms=budget if budget is not None and BUDGET_MS[0] <= budget <= BUDGET_MS[1] else None,
                   last_ms=_whole(last.get('ms')), alerts=_whole(last.get('alerts')),
                   live_failing=source.get('failing') is True, live_ok_at=_moment(source.get('ok_at')),
                   running_ms=_whole(body.get('cycle_running_ms')), last_at=_moment(body.get('last_cycle_at')),
                   newest_bar_at=_moment(source.get('newest_bar_at')), files_failing=files.get('failing') is True,
                   blind=tuple((_whole(x.get('alerts')) or 0, _moment(x.get('since'))) for k, x in dark.items() if k in BLIND_WHY and isinstance(x, dict)),
                   started_at=_moment(body.get('started_at')), knows_running='cycle_running_ms' in body)


class Watch:
    """The reader of the alert worker's /health and the Telegram sender (module docstring). table_health.py watches another service
    with the same sending: its source, the name of its log lines and how often it reads are its own."""
    source, label, every = TELEGRAM_SOURCE, 'alert_health', WATCH_SECONDS

    def __init__(self, settings, worker_transport=None, telegram_transport=None, clock=time.time, feed=None):
        self.settings, self.clock = settings, clock
        # how many price changes the price worker has written (live_prices.LiveHub.written); None: this site reads no live prices
        self.feed = feed
        self.written = None          # that count at the last reading
        self.moved_at = None         # the clock when it last differed (the first reading at the latest); None: not known
        self.worker_transport, self.telegram_transport = worker_transport, telegram_transport
        self.http = {}
        self.alarms = set()          # the kinds warned and not yet followed by a "normal"
        self.warned_at = {}          # kind -> the clock of its last warning
        self.live_seen = None        # the clock of this watcher's first reading of live_source.failing in a row
        self.files_seen = None       # the same for files_source.failing (r2 L-05)
        self.starts = []             # the clock at which each start of the worker was first seen, newest last (M1747)
        self.start = None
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

    @staticmethod
    def stalled_ms(r, now):
        """r2 L-02: how long no reading has finished: the one running now, or the time since the last one ended while none
        runs (the loop stopped); None while neither is long (or nothing has been read since the start)."""
        if r.running_ms is not None and r.running_ms >= STALL_SECONDS * 1000:
            return r.running_ms
        if r.knows_running and r.running_ms is None and r.last_at is not None and (now - r.last_at.timestamp()) >= STALL_SECONDS:
            return int((now - r.last_at.timestamp()) * 1000)
        return None

    async def look(self, now):
        """The price worker's count read. A worker that is gone writes no heartbeat (None): its prices do not move either. Redis
        that cannot be read says nothing of the prices ("live" tells that): the wait starts again when it answers."""
        if self.feed is None:
            return
        try:
            written = await self.feed()
        except Exception as e:                       # noqa: BLE001 - its class only
            if self.moved_at is not None:
                logger.warning(json.dumps({'event': self.label + '_feed_unreadable', 'error': type(e).__name__}))
            self.moved_at = None
            return
        if self.moved_at is None or written is not None and written != self.written:
            self.moved_at = now
        self.written = written if written is not None else self.written

    def stale_ms(self, r, now):
        """r2 L-04, ERRORS M1547: how long no price has changed inside the running window of STALE_WINDOWS, on a day the market
        trades (a holiday has no bar of today)."""
        if self.moved_at is None or r.newest_bar_at is None:
            return None
        at = datetime.fromtimestamp(now, JAKARTA)
        opened = next((o for o, c in STALE_WINDOWS if o <= (at.hour, at.minute) <= c), None) if at.isoweekday() <= 5 else None
        if opened is None or r.newest_bar_at.astimezone(JAKARTA).date() != at.date():
            return None
        quiet = now - max(self.moved_at, at.replace(hour=opened[0], minute=opened[1], second=0, microsecond=0).timestamp())
        return int(quiet * 1000) if quiet >= STALE_SECONDS else None

    def observe(self, r, now):
        """The messages one reading calls for, as (event, details); the state moves with them."""
        self.live_seen = (self.live_seen if self.live_seen is not None else now) if r.live_failing else None
        self.files_seen = (self.files_seen if self.files_seen is not None else now) if r.files_failing else None
        stalled, stale = self.stalled_ms(r, now), self.stale_ms(r, now)
        dark = [(n, now - t.timestamp()) for n, t in r.blind if n and t is not None and now - t.timestamp() >= BLIND_SECONDS]
        if r.started_at is not None and r.started_at != self.start:
            self.starts += [now] if self.start is not None else []           # the first one seen is no fall
            self.start = r.started_at
        self.starts = [t for t in self.starts if now - t < RESTART_SECONDS]
        # slow with the facts its message shows: the budget, and the last reading over it with its count of alerts
        on = {'slow': (r.slow_cycles is not None and r.slow_cycles >= SLOW_READINGS and r.budget_ms is not None
                       and r.last_ms is not None and r.last_ms > r.budget_ms and r.alerts is not None),
              'live': self.live_seen is not None and now - self.live_seen >= LIVE_FAILING_SECONDS,
              'stalled': stalled is not None, 'stale': stale is not None,
              'files': self.files_seen is not None and now - self.files_seen >= FILES_FAILING_SECONDS,
              'blind': bool(dark), 'restarts': len(self.starts) >= RESTARTS}
        minutes = {'stalled': stalled, 'stale': stale,
                   'files': None if self.files_seen is None else int((now - self.files_seen) * 1000),
                   'blind': int(max(s for _, s in dark) * 1000) if dark else None, 'restarts': int(RESTART_SECONDS * 1000)}
        count = {'blind': sum(n for n, _ in dark), 'restarts': len(self.starts)}
        out = []
        for kind in ('slow', 'live', 'stalled', 'stale', 'files', 'blind', 'restarts'):
            if on[kind] and kind not in self.alarms and now - self.warned_at.get(kind, -math.inf) >= REPEAT_SECONDS:
                self.alarms.add(kind)
                self.warned_at[kind] = now
                out.append((kind, {**self.details(kind, r, now, minutes.get(kind)), **({'alerts': count[kind]} if kind in count else {})}))
        # slow is clear when the last reading was within the budget; a worker that has not finished one since its start
        # says nothing yet; a worker that does not count (a build before step 7) has no slow condition to clear; "down" is
        # clear with any reading
        slow_clear = r.slow_cycles is None or (r.slow_cycles == 0 and r.last_ms is not None)
        if self.alarms and slow_clear and not r.live_failing and not r.files_failing and stalled is None and stale is None and not dark and not on['restarts']:
            self.alarms.clear()
            out.append(('normal', self.details('normal', r, now)))
        return out

    def down(self, now):
        """r2 L-03: the message of a worker not read DOWN_READINGS times in a row, once per REPEAT_SECONDS."""
        if (self.unreadable < DOWN_READINGS or 'down' in self.alarms
                or now - self.warned_at.get('down', -math.inf) < REPEAT_SECONDS):
            return None
        self.alarms.add('down')
        self.warned_at['down'] = now
        none = Reading(slow_cycles=None, budget_ms=None, last_ms=None, alerts=None, live_failing=False, live_ok_at=None)
        return self.details('down', none, now, int(self.unreadable * WATCH_SECONDS * 1000))

    def details(self, event, r, now, minutes_ms=None):
        """The fixed shape telegram-monitor accepts (parse_alert_worker_health): the site, the time (WIB) and numbers;
        `minutes` how long the condition of a stalled, down, stale or files warning has lasted (r2), else None."""
        at = datetime.fromtimestamp(now, JAKARTA)
        since = None
        if r.live_failing and r.live_ok_at is not None and r.live_ok_at.timestamp() <= now:
            since = r.live_ok_at.astimezone(JAKARTA).strftime(STAMP)
        return {'event': event, 'site': self.settings.site, 'at': at.strftime(STAMP),
                'slow_cycles': r.slow_cycles or 0, 'budget_ms': r.budget_ms, 'last_ms': r.last_ms, 'alerts': r.alerts,
                'live_failing': r.live_failing, 'live_since': since,
                'minutes': None if minutes_ms is None else max(1, round(minutes_ms / 60000))}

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
                json={'source_table': self.source, 'execution_id': item['execution_id'], 'details': item['details']})
        except httpx.HTTPError as e:
            logger.warning(json.dumps({'event': self.label + '_telegram_failed', 'kind': item['details']['event'],
                                       'error': type(e).__name__, 'try': item['tries'] + 1}))
            return 'retry'
        if answer.status_code == 200:
            return 'sent'
        logger.warning(json.dumps({'event': self.label + '_telegram_failed', 'kind': item['details']['event'],
                                   'status': answer.status_code, 'try': item['tries'] + 1}))
        return 'refused' if 400 <= answer.status_code < 500 else 'retry'

    async def flush(self):
        """Every message not accepted yet, in order; each at most TELEGRAM_ATTEMPTS times."""
        keep = []
        for item in self.outbox:
            outcome = await self.post(item)
            if outcome == 'sent':
                logger.info(json.dumps({'event': self.label + '_told', 'kind': item['details']['event'],
                                        'execution_id': item['execution_id']}))
                continue
            item['tries'] += 1
            if outcome == 'retry' and item['tries'] < TELEGRAM_ATTEMPTS:
                keep.append(item)
            else:
                logger.error(json.dumps({'event': self.label + '_telegram_dropped', 'kind': item['details']['event'],
                                         'tries': item['tries'], 'refused': outcome == 'refused'}))
        self.outbox = keep

    async def tick(self):
        """One reading: /health, the decision, then every message not accepted yet."""
        now = self.clock()
        await self.look(now)
        r = await self.read()
        if r is None:
            self.unreadable += 1
            if self.unreadable == 1 or self.unreadable % LOG_EVERY == 0:
                logger.warning(json.dumps({'event': self.label + '_unreadable', 'readings': self.unreadable}))
            details = self.down(now)                  # r2 L-03: told once it lasts DOWN_READINGS readings
            if details:
                logger.warning(json.dumps({'event': self.label + '_down', 'minutes': details['minutes']}))
                self.outbox.append({'execution_id': self.execution_id(details), 'details': details, 'tries': 0})
        else:
            if self.unreadable:
                logger.info(json.dumps({'event': self.label + '_readable', 'after_readings': self.unreadable}))
                self.unreadable = 0
            for event, details in self.observe(r, now):
                logger.log(logging.INFO if event == 'normal' else logging.WARNING, json.dumps(
                    {'event': f'{self.label}_{event}', **{k: v for k, v in details.items() if k not in ('event', 'site', 'at')}}))
                self.outbox.append({'execution_id': self.execution_id(details), 'details': details, 'tries': 0})
        await self.flush()

    async def run(self):
        while not self.stopping.is_set():
            try:
                await self.tick()
            except Exception as e:                   # noqa: BLE001 - its class only; the watch goes on
                logger.warning(json.dumps({'event': self.label + '_failed', 'error': type(e).__name__}))
            try:
                await asyncio.wait_for(self.stopping.wait(), timeout=self.every)
            except asyncio.TimeoutError:
                pass
