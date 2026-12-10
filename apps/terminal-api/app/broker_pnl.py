"""EXEC-BROKER-PNL P4 (verification/broker_pnl/CONTRACT.md section 5): the Broker P&L page's two queries on the derived
tables of migration 20261206_001, for the EDGE gateway key only (main.py registers the routes):

  POST /broker_pnl/aggregate {period, investor, show, brokers[<= 20], behaviour}: public.feature_09_aggregate, the
       per-stock figures under a broker pick or a behaviour (the stored default filters are the publisher's files), one
       row per stock in the stocks file's columns (STOCK_COLUMNS). Read from the Position and Series rows only. An
       in-process LRU cache keyed by the refresh (as_of, calculated_at) and the request; AGGREGATE_GATE: 4 queries at a
       time, statement_timeout 15 s (dev, job dedea76b: one behaviour over YTD 4.8 s with a cold cache, 1.3 s warm).
  POST /broker_pnl/custom {from, to}: public.feature_09_positions and feature_09_stock_days over a Custom range: the
       per-side rows in the sides file's columns plus daily_net_value (one value per session, 0 on a session the side
       did not trade on net), and per stock the close before the range, the last close and per session its close and
       traded value (the page aggregates them). The beta's lab family only (edge-bff gates it). CUSTOM_GATE: 1 query at
       a time, work_mem CUSTOM_WORK_MEM, statement_timeout 60 s. At most MAX_CUSTOM_SESSIONS sessions, refused with 400
       before any heavy query (dev, job f0630e2c at 64 MB: YTD's 204 sessions 36 s and 76 MB; the whole range's 440
       sessions 149 s and 158 MB, past the timeout). PostgreSQL writes each row's JSON (CUSTOM_SIDES_SQL), so a long
       range's millions of daily values never become Python objects; an answer past MAX_CUSTOM_BYTES is stopped and
       refused with 400 (terminal-api serves the live site too: one Custom answer may not take its memory).

A full gate answers 429 with the wait (retry_after_s), as every quota refusal does.
"""
import datetime as dt
import json
import math
import threading
from collections import OrderedDict
from contextlib import contextmanager
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

PERIODS = ('20D', '1M', '3M', '6M', 'YTD')
BROKER = r'^[A-Z0-9]{2,6}(-[DF])?$'           # a broker code (both of its sides) or a broker-side (YP-D, YP-F)
MAX_BROKERS = 240   # UD162 (the user 2026-12-08): a broker class picks every side of the class, up to 90 of 224
FIRST_DATE = dt.date(2025, 1, 2)              # CONTRACT 1B: the beta reads from 2025-01-02
# UD127 (the user 2026-12-05: "Untuk custom buat 3 bulan saja"): a Custom range holds at most the 3M preset's 63 sessions
# (refresh_feature_09 v_lens); the page reads the same number from the meta file's 3M period (model.ts mainCustomMax)
MAX_CUSTOM_SESSIONS = 63
MAX_CUSTOM_BYTES = 120_000_000                # a Custom answer's JSON at most (edge-bff parses it again)
AGGREGATE_TIMEOUT, CUSTOM_TIMEOUT = '15s', '60s'
CUSTOM_WORK_MEM = '64MB'                      # one Custom query at a time (CUSTOM_GATE): its walk sorts in memory
CACHE_SIZE = 256
CUSTOM_CACHE = 2                              # Custom answers kept (each at most MAX_CUSTOM_BYTES)

# the refresh the rows belong to: every row of a refresh has the same as_of and calculated_at (refresh_feature_09)
VERSION_SQL = 'SELECT x.as_of::text, x.calculated_at::text FROM public."Feature_09_Broker_Stock" AS x LIMIT 1'
# the stocks file's columns (CONTRACT section 3; apps/terminal-publisher/broker_pnl.py STOCK_COLUMNS: the same names
# and decimals, scripts/tests/test_broker_pnl_formulas_doc.py compares them): (name, decimals); investor_key and show_key
# are the request's
STOCK_COLUMNS = (('ticker', None), ('investor_key', None), ('show_key', None), ('corr', 6), ('up_share', 6),
                 ('net_value', 0), ('traded_value', 0), ('price_change', 6), ('last_close', 2), ('n_uw', 0), ('n_pf', 0),
                 ('uw_loss', 0), ('uw_cost', 0), ('pf_gain', 0), ('pf_cost', 0), ('realized', 0), ('nearest_cost', 2),
                 ('loss_d', 0), ('loss_f', 0), ('gain_d', 0), ('gain_f', 0), ('held_lots', 4), ('held_cost', 2),
                 ('unrealized', 0), ('group_net_lots', 4), ('sides', 0))
ASKED = ('investor_key', 'show_key')
AGGREGATE_SQL = ('SELECT a.as_of::text AS as_of, a.period_start::text AS period_start, '
                 + ', '.join(f'a.{n}' for n, _ in STOCK_COLUMNS if n not in ASKED)
                 + ' FROM public.feature_09_aggregate(%s, %s, %s, %s, %s) AS a ORDER BY a.ticker')
# the sides file's columns (CONTRACT section 3; the publisher's SIDE_COLUMNS, the same names and decimals)
SIDE_COLUMNS = (('period_start', None), ('ticker', None), ('broker', None), ('investor_type', None), ('inv_lots', 4),
                ('avg_cost', 6), ('buy_lots', 4), ('buy_value', 0), ('sell_lots', 4), ('sell_value', 0),
                ('realized_value', 0), ('dip_buy', 0), ('dip_sell', 0), ('rally_buy', 0), ('rally_sell', 0),
                ('net_value', 0), ('last_close', 2), ('status', None), ('behaviour', None), ('unrealized_value', 0))
CUSTOM_COLUMNS = tuple(n for n, _ in SIDE_COLUMNS) + ('daily_net_value',)
CUSTOM_STOCK_COLUMNS = ('ticker', 'prev_close', 'last_close', 'close', 'traded_value')


def sql_value(name, digits, alias):
    """One column as PostgreSQL writes it into the JSON: text as it is, a number rounded to its decimals (trailing zeros
    dropped)."""
    col = f'{alias}.{name}'
    if name == 'period_start':
        return f'{col}::text'
    if digits is None:
        return col
    return f'trim_scale(round({col}::numeric, {digits}))'


def dense(index, values, digits, sessions):
    """The JSON text of one value per session from a side's sparse days (index from 0, its values), 0 on the other
    sessions; linear in the days traded."""
    v = f'trim_scale(round(u.v::numeric, {digits}))::text' if digits else 'round(u.v::numeric)::text'
    return (f"coalesce((SELECT '[' || string_agg(repeat('0,', u.i - u.prev - 1) || {v}, ',' ORDER BY u.i) "
            f"|| repeat(',0', {sessions} - 1 - max(u.i)) || ']' FROM (SELECT z.i, z.v, "
            f"coalesce(lag(z.i) OVER (ORDER BY z.i), -1) AS prev FROM unnest({index}, {values}) AS z(i, v)) AS u), "
            f"'[' || repeat('0,', {sessions} - 1) || '0]')")


# a side's row as JSON text: the sides file's columns, then daily_net_value (%(n)s: the range's sessions)
CUSTOM_SIDES_SQL = ('SELECT left(json_build_array('
                    + ', '.join(sql_value(n, d, 'p') for n, d in SIDE_COLUMNS)
                    + ")::text, -1) || ', ' || " + dense('p.day_index', 'p.day_net_value', 0, '%(n)s')
                    + " || ']' AS j FROM public.feature_09_positions(%(lo)s, %(hi)s, NULL) AS p")
# a stock's row as JSON text: ticker, prev_close, last_close, close and traded value per session
CUSTOM_STOCKS_SQL = ("SELECT json_build_array(s.ticker, trim_scale(round(s.prev_close::numeric, 2)), "
                     "trim_scale(round(s.last_close::numeric, 2)), "
                     "(SELECT json_agg(trim_scale(round(x.v::numeric, 2)) ORDER BY x.o) "
                     "FROM unnest(s.daily_close) WITH ORDINALITY AS x(v, o)), "
                     "(SELECT json_agg(round(x.v::numeric) ORDER BY x.o) "
                     "FROM unnest(s.daily_traded_value) WITH ORDINALITY AS x(v, o)))::text AS j "
                     "FROM public.feature_09_stock_days(%(lo)s, %(hi)s, NULL) AS s ORDER BY s.ticker")
SESSIONS_SQL = 'SELECT d::text FROM unnest(public.feature_09_sessions(%s, %s)) AS d ORDER BY 1'


class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid', populate_by_name=True)


class AggregateRequest(Strict):
    period: Literal['20D', '1M', '3M', '6M', 'YTD']
    investor: Literal['all', 'D', 'F'] = 'all'
    show: Literal['all', 'uw', 'pf'] = 'all'
    brokers: list[Annotated[str, Field(pattern=BROKER)]] = Field(default_factory=list, max_length=MAX_BROKERS)
    behaviour: Literal['all', 'dipadd', 'dipsell', 'rallyadd', 'rallysell'] = 'all'

    def key(self):
        return (self.period, self.investor, self.show, tuple(sorted(set(self.brokers))), self.behaviour)


class CustomRequest(Strict):
    date_from: dt.date = Field(alias='from')
    date_to: dt.date = Field(alias='to')

    @model_validator(mode='after')
    def a_range(self):
        if self.date_from > self.date_to:
            raise ValueError('`from` must be on or before `to`')
        if self.date_from < FIRST_DATE:
            raise ValueError(f'a Custom range starts on or after {FIRST_DATE.isoformat()}')
        return self


def num(v, digits):
    if v is None:
        return None
    if isinstance(v, (list, tuple)):
        return [num(x, digits) for x in v]
    f = float(v)
    if not math.isfinite(f):
        return None
    return int(round(f)) if digits == 0 else round(f, digits)


def aggregate_rows(rows, investor, show):
    """{'columns', 'rows'} of feature_09_aggregate's dict rows in the stocks file's columns, each number rounded to its
    decimals; investor_key and show_key are the request's."""
    asked = {'investor_key': investor, 'show_key': show}
    out = [[asked[n] if n in asked else r[n] if d is None else num(r[n], d) for n, d in STOCK_COLUMNS] for r in rows]
    return {'columns': [n for n, _ in STOCK_COLUMNS], 'rows': out}


def custom_body(head, sides, stocks, cached):
    """The Custom answer's JSON bytes: `head` (as_of, calculated_at, from, to, period_start, sessions), columns, the
    sides' JSON rows as PostgreSQL wrote them, stocks, cached."""
    start = json.dumps({**head, 'columns': list(CUSTOM_COLUMNS)}, separators=(',', ':'))[:-1]
    return ''.join((start, ',"rows":[', ','.join(sides), '],"stocks":{"columns":',
                    json.dumps(list(CUSTOM_STOCK_COLUMNS), separators=(',', ':')), ',"rows":[', ','.join(stocks),
                    ']},"cached":', 'true' if cached else 'false', '}')).encode()


class TooLong(Exception):
    """A Custom range of more than MAX_CUSTOM_SESSIONS sessions: `sessions` asked, `first` the earliest `from` that fits
    with the same `to`."""
    def __init__(self, sessions, first):
        super().__init__(sessions, first)
        self.sessions, self.first = sessions, first


class TooLarge(Exception):
    """A Custom answer passed MAX_CUSTOM_BYTES after `sides` broker-sides of `sessions` sessions."""
    def __init__(self, sides, sessions):
        super().__init__(sides, sessions)
        self.sides, self.sessions = sides, sessions


class Busy(Exception):
    """A gate refused: `wait` seconds is when to try again."""
    def __init__(self, wait):
        super().__init__(wait)
        self.wait = wait


class Gate:
    """At most `limit` queries at once; when every slot is taken, up to `queue` callers wait for one, each at most
    `wait` seconds; a caller beyond the queue, or one that waited `wait` seconds, gets Busy(wait)."""
    def __init__(self, limit, queue, wait):
        self.limit, self.queue, self.wait = limit, queue, wait
        self.sem = threading.BoundedSemaphore(limit)
        self.lock = threading.Lock()
        self.waiting = 0

    @contextmanager
    def slot(self):
        if not self.sem.acquire(blocking=False):
            with self.lock:
                if self.waiting >= self.queue:
                    raise Busy(self.wait)
                self.waiting += 1
            try:
                got = self.sem.acquire(timeout=self.wait)
            finally:
                with self.lock:
                    self.waiting -= 1
            if not got:
                raise Busy(self.wait)
        try:
            yield
        finally:
            self.sem.release()


class Cache:
    """An in-process LRU of answers keyed by (as_of, calculated_at, request): a refresh changes the key, so an answer of
    an older refresh is never served for a newer one."""
    def __init__(self, size=CACHE_SIZE):
        self.size, self.items, self.lock = size, OrderedDict(), threading.Lock()
        self.hits = self.misses = 0

    def get(self, key):
        with self.lock:
            if key in self.items:
                self.items.move_to_end(key)
                self.hits += 1
                return self.items[key]
            self.misses += 1
            return None

    def put(self, key, value):
        with self.lock:
            self.items[key] = value
            self.items.move_to_end(key)
            while len(self.items) > self.size:
                self.items.popitem(last=False)


AGGREGATE_GATE = (4, 16, 5)        # (queries at once, callers waiting, seconds a caller waits)
CUSTOM_GATE = (1, 2, 10)
