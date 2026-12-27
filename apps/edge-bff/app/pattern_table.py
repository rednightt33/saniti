"""Pattern Scan's rows handed to the Screener's service (EXEC-SCREENER-SIMPLE UD929; the user 2026-12-27: "result dari pattern scan
diturunkan dalam bentuk table. Nah, table itu dibuat visible ke AI").

Pattern Scan keeps every finished scan in PostgreSQL (app/pattern_scan.py). The service screener-table answers the new Screener and the AI
Screener from a table of its own and reads no database, so edge-bff gives it the newest Strict scan of each timeframe: PUT /v1/patterns
(apps/screener-table/CONTRACT.md), a row of a pattern cut to what a condition and its answer need. The service keeps them on its disk.

Every EVERY_SECONDS the newest stored scans are compared with what the service says it holds (GET /v1/patterns: the version of each
timeframe); only what differs is read and sent, so a scan that ends, a service made anew and one that was away are the same case. Nothing
is scanned here and no worker is woken. Every site that serves Pattern Scan runs it: the stored scans are one table for both, so the second
site to look finds the service already holding them."""
import asyncio
import json
import logging

import psycopg

from .backtest import loads
from .pattern_scan import ANSWER_BYTES, TIMEFRAMES, NotStored
from .screener import WorkerUnavailable, inflate

logger = logging.getLogger('edge_bff.pattern_table')
EVERY_SECONDS = 120
PROFILE = 'strict'                                  # the page's first profile, and the scheduled scans'
TIMEOUT = 20
# the stages a condition can ask for (apps/screener-table/src/patterns.ts); a pattern that ended another way is no longer one to find
KEPT = ('forming', 'awaiting', 'confirmed', 'reached')
# the lines Pattern Scan's own chart draws (pattern_scan/src/model.ts DRAWN_LINES; tests/test_ai_screener.py compares them)
DRAWN = ('pole', 'upper', 'lower', 'neckline')


def shape_of(row):
    """What a pattern looks like on the chart (UD957): [its first bar, the bar it broke out on or None, [[role, bar, price, bar, price], ...]]."""
    at = lambda p: [p.get('t'), p.get('price')]  # noqa: E731
    return [row.get('t_start'), row.get('t_confirmed'), [[x['role'], *at(x.get('a') or {}), *at(x.get('b') or {})] for x in row.get('lines') or []
                                                         if isinstance(x, dict) and x.get('role') in DRAWN]]


def short_rows(result):
    """A stored result's patterns as the service takes them: [ticker, type, stage, breakout, target, to_breakout, age_bars, shape]."""
    return [[r.get('ticker'), r.get('type'), r.get('stage'), r.get('breakout'), r.get('target'), r.get('to_breakout'), r.get('age_bars'), shape_of(r)]
            for r in result.get('patterns') or [] if isinstance(r, dict) and r.get('stage') in KEPT]


def version_of(row):
    """What names a stored scan: its data and its row (the same data scanned by a newer engine is another scan)."""
    return f"{row['data_version']}:{row['result_id']}"


class PatternTable:
    """`service`: the screener-table client (Screener2.service); `results`: Pattern Scan's store (PatternScan.results)."""

    def __init__(self, service, results, every=EVERY_SECONDS):
        self.service, self.results, self.every = service, results, every
        self.stopping = asyncio.Event()

    def stop(self):
        self.stopping.set()

    async def once(self):
        """What the service does not hold yet, sent; the timeframes sent. The service's names of them: "daily" for 1D."""
        answer = await self.service.call('GET', '/v1/patterns', timeout=TIMEOUT)
        held = answer.data.get('patterns') if answer.status == 200 and isinstance(answer.data, dict) else None
        if not isinstance(held, dict):
            return []                                # an older service, or one that refuses: nothing to hand over
        rows = [await asyncio.to_thread(self.results.newest, tf, PROFILE) for tf in TIMEFRAMES]
        body = {}
        for tf, row in zip(TIMEFRAMES, rows):
            if row is None or held.get('daily' if tf == '1D' else tf) == version_of(row):
                continue
            gz = await asyncio.to_thread(self.results.result, row['result_id'])
            if gz is None:
                continue                             # replaced meanwhile: the next look finds the newer one
            result = await asyncio.to_thread(lambda b: loads(inflate(b, ANSWER_BYTES)), gz)
            body[tf] = {'version': version_of(row), 'as_of': row['as_of'], 'finished_at': row['finished_at'].isoformat().replace('+00:00', 'Z'),
                        'rows': short_rows(result)}
        if not body:
            return []
        sent = await self.service.call('PUT', '/v1/patterns', body=body, timeout=TIMEOUT)
        event = {'event': 'pattern_table_sent' if sent.status == 200 else 'pattern_table_refused', 'status': sent.status, 'rows': {tf: len(x['rows']) for tf, x in body.items()}}
        (logger.info if sent.status == 200 else logger.error)(json.dumps(event))
        return list(body) if sent.status == 200 else []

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
