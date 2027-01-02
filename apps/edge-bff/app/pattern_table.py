"""Pattern Scan's rows handed to the Screener's service (EXEC-SCREENER-SIMPLE UD929; the user 2026-12-27: "result dari pattern scan
diturunkan dalam bentuk table. Nah, table itu dibuat visible ke AI").

Pattern Scan keeps every finished scan in PostgreSQL (app/pattern_scan.py). The service screener-table answers the new Screener and the AI
Screener from a table of its own and reads no database, so edge-bff gives it the newest Strict scan of each timeframe: PUT /v1/patterns
(apps/screener-table/CONTRACT.md), a row of a pattern cut to what a condition and its answer need. The service keeps them on its disk.

The newest stored scans are compared with what the service says it holds (GET /v1/patterns: the version of each timeframe); only what
differs is read and sent, so a scan that ends, a service made anew and one that was away are the same case. Nothing is scanned here. Every
site that serves Pattern Scan runs it: the stored scans are one table for both, so the second site to look finds the service already holding
them.

The service is asked only when there is something new (EXEC UD1183, the user 2027-01-02: workers that are seldom used sleep): a scan that
was not handed over, or a publication it was not told of. It stops looking for publications by itself when nobody asks it anything and is put
to sleep by Railway; that call wakes it, and it calculates its table before anyone asks. Whether there is something new is looked at every
EVERY_SECONDS in PostgreSQL and in terminal-api's memory, neither of which wakes it. What is older than HANDED_SECONDS when this process
starts was handed over by the one before: a deploy of edge-bff, some ten a day, wakes nothing. Should that one have failed, the next scan or
publication makes it good, for what the service holds is then compared whole."""
import asyncio
import json
import logging
from datetime import datetime, timedelta, timezone

import psycopg

from . import aside
from .pattern_parts import DRAWN, KEPT, TIMEFRAMES, moment, shape_of, short_rows     # noqa: F401 - read by app/ai_screener.py and the tests
from .pattern_scan import ANSWER_BYTES, NotStored
from .screener import WorkerUnavailable

logger = logging.getLogger('edge_bff.pattern_table')
EVERY_SECONDS = 120
PROFILE = 'strict'                                  # the page's first profile, and the scheduled scans'
TIMEOUT = 20
HANDED_SECONDS = 3600                               # a round takes some ten minutes at most, a deploy of edge-bff three


def version_of(row):
    """What names a stored scan: its data and its row (the same data scanned by a newer engine is another scan)."""
    return f"{row['data_version']}:{row['result_id']}"


class PatternTable:
    """`service`: the screener-table client (Screener2.service); `results`: Pattern Scan's store (PatternScan.results); `published`: reads
    when the newest publication was finished, without asking the service (None: the service is asked every time)."""

    def __init__(self, service, results, every=EVERY_SECONDS, published=None):
        self.service, self.results, self.every, self.published = service, results, every, published
        self.given = None                            # (the publication, the scans' versions) the service was last asked with
        self.stopping = asyncio.Event()

    def stop(self):
        self.stopping.set()

    async def once(self):
        """What the service does not hold yet, sent; the timeframes sent. The service's names of them: "daily" for 1D."""
        rows = [await asyncio.to_thread(self.results.newest, tf, PROFILE) for tf in TIMEFRAMES]
        now = (await self.published() if self.published else None, tuple(version_of(r) if r else None for r in rows))
        if self.published and self.nothing_new(now, rows):
            return []
        answer = await self.service.call('GET', '/v1/patterns', timeout=TIMEOUT)
        held = answer.data.get('patterns') if answer.status == 200 and isinstance(answer.data, dict) else None
        if not isinstance(held, dict):
            return []                                # an older service, or one that refuses: nothing to hand over
        body, gone = {}, False
        for tf, row in zip(TIMEFRAMES, rows):
            if row is None or held.get('daily' if tf == '1D' else tf) == version_of(row):
                continue
            gz = await asyncio.to_thread(self.results.result, row['result_id'])
            if gz is None:
                gone = True                          # replaced meanwhile: the next look finds the newer one
                continue
            got, _ = await aside.run('rows', {'answer_bytes': ANSWER_BYTES}, [gz])
            body[tf] = {'version': version_of(row), 'as_of': row['as_of'], 'finished_at': row['finished_at'].isoformat().replace('+00:00', 'Z'),
                        'rows': got['rows']}
        if not body:
            self.given = self.given if gone else now
            return []
        sent = await self.service.call('PUT', '/v1/patterns', body=body, timeout=TIMEOUT)
        event = {'event': 'pattern_table_sent' if sent.status == 200 else 'pattern_table_refused', 'status': sent.status, 'rows': {tf: len(x['rows']) for tf, x in body.items()}}
        (logger.info if sent.status == 200 else logger.error)(json.dumps(event))
        if sent.status != 200:
            return []
        self.given = self.given if gone else now
        return list(body)

    def nothing_new(self, now, rows):
        """Whether the service was asked with this very publication and these scans before, by this process or the one before it."""
        at, scans = now
        if at is None:
            return True                              # terminal-api was not read yet: nothing is known to be new, and the service reads the same
        if self.given is None:
            old = datetime.now(timezone.utc) - timedelta(seconds=HANDED_SECONDS)
            if all(t is not None and t < old for t in [moment(at), *(r['finished_at'] for r in rows if r)]):
                self.given = now
        return self.given == now

    async def run(self):
        while not self.stopping.is_set():
            try:
                await self.once()
            except (WorkerUnavailable, NotStored):
                pass                                 # said by its own caller's log; asked again
            except (psycopg.Error, ValueError) as e:
                logger.warning(json.dumps({'event': 'pattern_table_failed', 'error': type(e).__name__}))
            try:
                await asyncio.wait_for(self.stopping.wait(), timeout=self.every)
            except asyncio.TimeoutError:
                pass
