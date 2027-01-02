"""The new Screener's daily calculation, watched (EXEC-SCREENER-SIMPLE; the check round of 2026-12-26, ERRORS M1257: a publication
that could not be read, or round after round that failed, left the old table in use and nobody was told).

The service screener-table (apps/screener-table) calculates every figure once per publication, three or four times a day. Its open
GET /health says whether it is well (`ok`), and if not why: the publication not to be read for 15 minutes, a newer one waiting for 45,
three rounds failed in a row (its server.ts BLIND_MS, BEHIND_MS, ROUNDS). The beta's edge-bff looks every WATCH_SECONDS and tells
telegram-monitor (source Screener_Table_Health, edge-bff's own secret, the way of alert_health.py, whose sending this uses):

  failing   `ok` is false in WELL_READINGS readings in a row
  down      /health not read DOWN_READINGS times in a row (the service away, a crash loop, a wrong address)
  late      after LATE_HOUR (20:00 WIB) of a day the market traded, the table in use still has the prices of a day before (UD1016,
            ERRORS M1659: prices that stopped coming raised no alarm). That the market traded is read from the live prices
            (live_prices.py `market_day`: the day of the index's newest bar), so a holiday is no alarm and no calendar is kept here.
            An evening this did not read (edge-bff was away) is made good at the next reading (ERRORS M1675)
  old       the prices are OLD_DAYS days old or more and the live ones say of no newer day: both sources silent, or a long holiday,
            which cannot be told apart here. Told once, and says so (ERRORS M1675)
  normal    well again after a warning

A service that says it rests (`rests`: it is well and nothing of a publication is to come) may be put to sleep by Railway, and a reading
would wake it (EXEC UD1183, the user 2027-01-02). It is read again when there is a newer publication, until it rests on that one, and once
in the hour from LATE_HOUR, so an engine that no longer wakes is found in the evening, not by the first who asks. Everything else is read
every time as before: one that is not well, does not answer, has a warning out, or never says it rests (a build before 2027-01-02). At the
start of this process the engine of its own site is taken to rest on a publication older than HANDED_SECONDS, which the process before read
to its end: a deploy of edge-bff wakes nothing. The other site's engine is read at once, for it does not sleep yet.

The live site has an engine of its own since the beta reads a copy (screener-table and screener-table-beta): `watches` gives a reader
for each, both on the beta's edge-bff. One of them tells `late`: both take the same publication, and an engine that alone stays
behind is `failing`.

A condition is told once when it starts and again after REPEAT_SECONDS while it lasts (`late` once a day); one "normal" follows. The state is in memory only:
after a restart of edge-bff a condition that still holds is told once more. The message carries the site, a time, a day and numbers:
no key, no address, no words of the service."""
from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass
from datetime import datetime

import httpx

from . import alert_health, wake
from .config import BETA, LIVE
from .pattern_parts import moment
from .pattern_table import HANDED_SECONDS

TELEGRAM_SOURCE = 'Screener_Table_Health'    # telegram-monitor SCREENER_TABLE_SOURCE
EVENTS = ('failing', 'down', 'late', 'old', 'normal')       # telegram-monitor SCREENER_TABLE_EVENTS
MISSING = ('sums', 'prices', 'files')        # what /health may say is not there (screener-table src/server.ts `missing`); telegram-monitor SCREENER_TABLE_MISSING
WATCH_SECONDS = 300.0
WELL_READINGS = 2
DOWN_READINGS = 3
REPEAT_SECONDS = 6 * 3600.0
OLD_DAYS = 7                                 # longer than a weekend with holidays beside it
LATE_HOUR = 20                               # WIB: the day's prices are published before 18:30, and once more by 19:30
COPY = '-beta.railway.internal'              # the name of an engine's copy that the beta alone reads (LIVE_PROMOTION.md section 1b)
TABLE = re.compile(r'^(\d{4}-\d{2}-\d{2})-[0-9a-f]{12}$')


@dataclass(frozen=True)
class Reading:
    ok: bool
    table_day: str | None = None             # the day of the prices of the table in use
    failures: int = 0                        # rounds failed in a row
    behind: int = 0                          # minutes a newer publication has been waiting
    unread: int = 0                          # minutes since the publication could last be read
    missing: tuple = ()                      # of MISSING
    rests: bool = False                      # well, and nothing of a publication is to come
    published: str | None = None             # the newest publication it took


def reading_of(body, now):
    """The service's /health answer read, or None when it is not that answer."""
    if not isinstance(body, dict) or not isinstance(body.get('ok'), bool):
        return None
    whole = alert_health._whole
    table = TABLE.match(body.get('table') or '')
    checked = alert_health._moment(body.get('checked_at'))
    return Reading(ok=body['ok'], table_day=table.group(1) if table else None, failures=whole(body.get('failures')) or 0,
                   behind=(whole(body.get('behind_s')) or 0) // 60,
                   unread=max(0, int(now - checked.timestamp()) // 60) if checked else 0,
                   missing=tuple(m for m in MISSING if m in (body.get('missing') if isinstance(body.get('missing'), list) else [])),
                   rests=body['ok'] and body.get('rests') is True, published=body.get('published_at') if isinstance(body.get('published_at'), str) else None)


class Watch(alert_health.Watch):
    source, label, every = TELEGRAM_SOURCE, 'table_health', WATCH_SECONDS

    def __init__(self, settings, *args, site=None, url=None, traded=None, **kwargs):
        super().__init__(settings, *args, **kwargs)
        self.site, self.url = site or settings.site, url or settings.screener_table_url
        self.market = traded                     # reads the last day the market traded (async); None: this reader does not tell `late`
        self.traded = None                       # that day, as last read
        self.unwell = 0
        self.late_day = None                     # the day whose prices were told to be missing
        self.old_day = None                      # the day of the prices that were told to be old
        self.looked = None                       # the day on which the market day was read in the morning
        self.published = None                    # reads when the newest publication was finished (async), without asking the engine; None: it is read every time
        self.rests = self.site == settings.site  # what the last reading said; before the first one, see the module docstring
        self.read_of = None                      # the publication on which it was read to rest
        self.evening = None                      # the day whose evening reading is done
        self.unsure = False                      # the market day could not be read just now: the evening's reading is made again

    @property
    def ready(self):
        s = self.settings
        return bool(s.site == BETA and self.url and s.telegram_notify_url and s.telegram_support_secret)

    def client(self, which):
        if which == 'worker' and which not in self.http and self.worker_transport is None:
            # an engine asleep is woken by the reading, and no connection is kept to it: closing one would wake it again (app/wake.py)
            self.worker_transport = wake.async_transport('screener-table', idle_close_s=wake.IDLE_CLOSE_S)
        return super().client(which)

    async def read(self):
        now = self.clock()
        try:
            answer = await self.client('worker').get(self.url + '/health')
            answer.raise_for_status()
            r = reading_of(answer.json(), now)
        except (httpx.HTTPError, ValueError):
            r = None
        self.rests = bool(r and r.rests)
        if self.rests:
            self.read_of = r.published
            self.evening = not self.unsure and self.evening_of(now) or self.evening
        return r

    @staticmethod
    def evening_of(now):
        """The day, in the hour its prices are looked for."""
        at = datetime.fromtimestamp(now, alert_health.JAKARTA)
        return at.date() if at.hour == LATE_HOUR else None

    async def may_sleep(self, now):
        """Whether the engine is left alone at this look: it rests, and there is neither a newer publication nor the evening's reading."""
        if self.published is None or not self.rests:
            return False
        at = await self.published()
        if self.read_of is None and at is not None and (finished := moment(at)) and now - finished.timestamp() > HANDED_SECONDS:
            self.read_of = at
        return at in (None, self.read_of) and self.evening_of(now) in (None, self.evening)

    async def tick(self):
        if await self.may_sleep(self.clock()):
            await self.flush()                   # a message that was not accepted is still sent again
        else:
            await super().tick()

    def due(self, kind, now):
        """A condition is told when it starts, and again while it lasts."""
        if now - self.warned_at.get(kind, -math.inf) < REPEAT_SECONDS:
            return False
        self.alarms.add(kind)
        self.warned_at[kind] = now
        return True

    async def look(self, now):
        """In the evening, whether the market traded today; once earlier in the day, for the evening before. Live prices that cannot be read say nothing here: the alert worker's watcher tells that."""
        at = datetime.fromtimestamp(now, alert_health.JAKARTA)
        if self.market is None or (self.looked if at.hour < LATE_HOUR else self.traded) == at.date():
            return
        self.looked, self.unsure = at.date(), False
        try:
            self.traded = await self.market()
        except Exception as e:                       # noqa: BLE001 - its class only
            self.unsure = True
            alert_health.logger.warning(json.dumps({'event': self.label + '_market_unreadable', 'error': type(e).__name__}))

    def missing(self, r, now):
        """The day whose prices should be here and are not, told once for each day; None otherwise."""
        at, traded = datetime.fromtimestamp(now, alert_health.JAKARTA), self.traded
        if traded is None or traded > at.date() or traded == at.date() and at.hour < LATE_HOUR or not r.table_day or r.table_day >= traded.isoformat() or self.late_day == traded:
            return None
        return traded

    def aged(self, r, now):
        """Whether the prices are old and nothing says of a newer day, told once for the day they are of."""
        at = datetime.fromtimestamp(now, alert_health.JAKARTA)
        return bool(self.market and r.ok and r.table_day and not (self.traded and self.traded.isoformat() > r.table_day) and at.hour >= LATE_HOUR and self.old_day != r.table_day and (at.date() - datetime.fromisoformat(r.table_day).date()).days >= OLD_DAYS)

    def observe(self, r, now):
        self.unwell = 0 if r.ok else self.unwell + 1
        if self.unwell >= WELL_READINGS and self.due('failing', now):
            return [('failing', self.details('failing', r, now))]
        day = self.missing(r, now)
        if day:
            self.late_day = day
            self.alarms.add('late')
            return [('late', self.details('late', r, now))]
        if self.aged(r, now):
            self.old_day = r.table_day
            return [('old', self.details('old', r, now))]
        if self.alarms and r.ok and not ('late' in self.alarms and (r.table_day or '') < self.late_day.isoformat()):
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
        return {**({'missing': list(r.missing)} if r.missing else {}), 'event': event, 'site': self.site,
                'at': datetime.fromtimestamp(now, alert_health.JAKARTA).strftime(alert_health.STAMP), 'table_day': r.table_day,
                'failures': r.failures, 'behind_minutes': r.behind, 'unread_minutes': r.unread,
                'minutes': None if minutes_ms is None else max(1, round(minutes_ms / 60000))}

    def execution_id(self, details):
        stamp = details['at'].replace(':', '').replace(' ', '-')
        return f"screener-table-{details['site']}-{details['event']}-{stamp}"


def watches(settings):
    """The readers of this site: of the engine it asks, and of the live site's where the beta asks a copy. The live engine's name is the copy's
    without its ending, so no variable says it a second time; its /health is open and takes no key."""
    out = [Watch(settings)]
    if settings.site == BETA and COPY in settings.screener_table_url:
        out.append(Watch(settings, site=LIVE, url=settings.screener_table_url.replace(COPY, '.railway.internal')))
    return out
