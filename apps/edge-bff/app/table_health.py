"""The new Screener's daily calculation, watched (EXEC-SCREENER-SIMPLE; the check round of 2026-12-26, ERRORS M1257: a publication
that could not be read, or round after round that failed, left the old table in use and nobody was told).

The service screener-table (apps/screener-table) calculates every figure once per publication, three or four times a day. Its open
GET /health says whether it is well (`ok`), and if not why: the publication not to be read for 15 minutes, a newer one waiting for 45,
three rounds failed in a row (its server.ts BLIND_MS, BEHIND_MS, ROUNDS). The beta's edge-bff reads it every WATCH_SECONDS and tells
telegram-monitor (source Screener_Table_Health, edge-bff's own secret, the way of alert_health.py, whose sending this uses):

  failing   `ok` is false in WELL_READINGS readings in a row
  down      /health not read DOWN_READINGS times in a row (the service away, a crash loop, a wrong address)
  normal    well again after a warning

A condition is told once when it starts and again after REPEAT_SECONDS while it lasts; one "normal" follows. The state is in memory only:
after a restart of edge-bff a condition that still holds is told once more. The message carries the site, a time, a day and numbers:
no key, no address, no words of the service."""
from __future__ import annotations

import math
import re
from dataclasses import dataclass
from datetime import datetime

import httpx

from . import alert_health
from .config import BETA

TELEGRAM_SOURCE = 'Screener_Table_Health'    # telegram-monitor SCREENER_TABLE_SOURCE
EVENTS = ('failing', 'down', 'normal')       # telegram-monitor SCREENER_TABLE_EVENTS
WATCH_SECONDS = 300.0
WELL_READINGS = 2
DOWN_READINGS = 3
REPEAT_SECONDS = 6 * 3600.0
TABLE = re.compile(r'^(\d{4}-\d{2}-\d{2})-[0-9a-f]{12}$')


@dataclass(frozen=True)
class Reading:
    ok: bool
    table_day: str | None = None             # the day of the prices of the table in use
    failures: int = 0                        # rounds failed in a row
    behind: int = 0                          # minutes a newer publication has been waiting
    unread: int = 0                          # minutes since the publication could last be read


def reading_of(body, now):
    """The service's /health answer read, or None when it is not that answer."""
    if not isinstance(body, dict) or not isinstance(body.get('ok'), bool):
        return None
    whole = alert_health._whole
    table = TABLE.match(body.get('table') or '')
    checked = alert_health._moment(body.get('checked_at'))
    return Reading(ok=body['ok'], table_day=table.group(1) if table else None, failures=whole(body.get('failures')) or 0,
                   behind=(whole(body.get('behind_s')) or 0) // 60,
                   unread=max(0, int(now - checked.timestamp()) // 60) if checked else 0)


class Watch(alert_health.Watch):
    source, label, every = TELEGRAM_SOURCE, 'table_health', WATCH_SECONDS

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.unwell = 0

    @property
    def ready(self):
        s = self.settings
        return bool(s.site == BETA and s.screener_table_url and s.telegram_notify_url and s.telegram_support_secret)

    async def read(self):
        try:
            answer = await self.client('worker').get(self.settings.screener_table_url + '/health')
            answer.raise_for_status()
            return reading_of(answer.json(), self.clock())
        except (httpx.HTTPError, ValueError):
            return None

    def due(self, kind, now):
        """A condition is told when it starts, and again while it lasts."""
        if now - self.warned_at.get(kind, -math.inf) < REPEAT_SECONDS:
            return False
        self.alarms.add(kind)
        self.warned_at[kind] = now
        return True

    def observe(self, r, now):
        self.unwell = 0 if r.ok else self.unwell + 1
        if self.unwell >= WELL_READINGS and self.due('failing', now):
            return [('failing', self.details('failing', r, now))]
        if self.alarms and r.ok:
            self.alarms.clear()
            self.warned_at.clear()
            return [('normal', self.details('normal', r, now))]
        return []

    def down(self, now):
        if self.unreadable < DOWN_READINGS or not self.due('down', now):
            return None
        return self.details('down', Reading(ok=False), now, self.unreadable * WATCH_SECONDS * 1000)

    def details(self, event, r, now, minutes_ms=None):
        """The fixed shape telegram-monitor accepts (parse_screener_table_health)."""
        return {'event': event, 'site': self.settings.site,
                'at': datetime.fromtimestamp(now, alert_health.JAKARTA).strftime(alert_health.STAMP), 'table_day': r.table_day,
                'failures': r.failures, 'behind_minutes': r.behind, 'unread_minutes': r.unread,
                'minutes': None if minutes_ms is None else max(1, round(minutes_ms / 60000))}

    def execution_id(self, details):
        stamp = details['at'].replace(':', '').replace(' ', '-')
        return f"screener-table-{details['site']}-{details['event']}-{stamp}"
