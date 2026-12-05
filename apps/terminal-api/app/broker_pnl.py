"""EXEC-BROKER-PNL P4 (verification/broker_pnl/CONTRACT.md section 5): the Broker P&L page's two queries on the derived
tables of migration 20261206_001, for the EDGE gateway key only (main.py registers the routes):

  POST /broker_pnl/aggregate {period, investor, show, brokers[<= 20], behaviour}: public.feature_09_aggregate, the
       per-stock figures under a broker pick or a behaviour (the stored default filters are the publisher's files). Read
       from the Position and Series rows only. An in-process LRU cache keyed by the refresh (as_of, calculated_at) and the
       request; AGGREGATE_GATE: 4 queries at a time, statement_timeout 5 s.
  POST /broker_pnl/custom {from, to}: public.feature_09_positions and feature_09_stock_days over a Custom range (the
       per-side rows with their daily net values, and per stock the daily return and traded value; the page aggregates
       them). The beta's lab family only (edge-bff gates it). CUSTOM_GATE: 1 query at a time, statement_timeout 60 s.

A full gate answers 429 with the wait (retry_after_s), as every quota refusal does.
"""
import datetime as dt
import math
import threading
from collections import OrderedDict
from contextlib import contextmanager
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

PERIODS = ('20D', '1M', '3M', '6M', 'YTD')
BROKER = r'^[A-Z0-9]{2,6}(-[DF])?$'           # a broker code (both of its sides) or a broker-side (YP-D, YP-F)
MAX_BROKERS = 20
FIRST_DATE = dt.date(2025, 1, 2)              # CONTRACT 1B: the beta reads from 2025-01-02
MAX_CUSTOM_DAYS = 400                         # a Custom range of at most about a year and a month of calendar days
AGGREGATE_TIMEOUT, CUSTOM_TIMEOUT = '5s', '60s'
CACHE_SIZE = 256

# the refresh the rows belong to: every row of a refresh has the same as_of and calculated_at (refresh_feature_09)
VERSION_SQL = 'SELECT x.as_of::text, x.calculated_at::text FROM public."Feature_09_Broker_Stock" AS x LIMIT 1'
AGGREGATE_COLUMNS = (('t', 'ticker', None), ('sides', 'sides', 0), ('n_uw', 'n_uw', 0), ('n_pf', 'n_pf', 0),
                     ('uw_loss', 'uw_loss', 0), ('uw_cost', 'uw_cost', 0), ('pf_gain', 'pf_gain', 0), ('pf_cost', 'pf_cost', 0),
                     ('realized', 'realized', 0), ('nearest_cost', 'nearest_cost', 2), ('loss_d', 'loss_d', 0),
                     ('loss_f', 'loss_f', 0), ('gain_d', 'gain_d', 0), ('gain_f', 'gain_f', 0), ('held_lots', 'held_lots', 4),
                     ('held_cost', 'held_cost', 0), ('unrealized', 'unrealized', 0), ('group_net_lots', 'group_net_lots', 4),
                     ('net_value', 'net_value', 0), ('traded_value', 'traded_value', 0), ('up_share', 'up_share', 6),
                     ('corr', 'corr', 6), ('price_change', 'price_change', 6), ('last_close', 'last_close', 2))
AGGREGATE_SQL = (f'SELECT a.period_start::text, {", ".join("a." + c for _, c, _ in AGGREGATE_COLUMNS)} '
                 'FROM public.feature_09_aggregate(%s, %s, %s, %s, %s) AS a')
SIDE_COLUMNS = (('t', 'ticker', None), ('b', 'broker', None), ('i', 'investor_type', None), ('inv', 'inv_lots', 4),
                ('avg', 'avg_cost', 2), ('buy_lots', 'buy_lots', 4), ('buy_value', 'buy_value', 0),
                ('sell_lots', 'sell_lots', 4), ('sell_value', 'sell_value', 0), ('realized', 'realized_value', 0),
                ('dip_buy', 'dip_buy', 0), ('dip_sell', 'dip_sell', 0), ('rally_buy', 'rally_buy', 0),
                ('rally_sell', 'rally_sell', 0), ('net_value', 'net_value', 0), ('last_close', 'last_close', 2),
                ('status', 'status', None), ('behaviour', 'behaviour', None), ('unrealized', 'unrealized_value', 0),
                ('day_index', 'day_index', None), ('day_net_value', 'day_net_value', 0))
POSITIONS_SQL = (f'SELECT p.period_start::text, {", ".join("p." + c for _, c, _ in SIDE_COLUMNS)} '
                 'FROM public.feature_09_positions(%s, %s, NULL) AS p')
STOCK_COLUMNS = (('t', 'ticker', None), ('last_close', 'last_close', 2), ('price_change', 'price_change', 6),
                 ('traded_value', 'traded_value', 0), ('daily_return', 'daily_return', 6),
                 ('daily_traded_value', 'daily_traded_value', 0))
STOCK_DAYS_SQL = f'SELECT {", ".join("s." + c for _, c, _ in STOCK_COLUMNS)} FROM public.feature_09_stock_days(%s, %s, NULL) AS s'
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
    date_from: Annotated[dt.date, Field(alias='from')]
    date_to: Annotated[dt.date, Field(alias='to')]

    @model_validator(mode='after')
    def a_range(self):
        if self.date_from > self.date_to:
            raise ValueError('`from` must be on or before `to`')
        if self.date_from < FIRST_DATE:
            raise ValueError(f'a Custom range starts on or after {FIRST_DATE.isoformat()}')
        if (self.date_to - self.date_from).days > MAX_CUSTOM_DAYS:
            raise ValueError(f'a Custom range is at most {MAX_CUSTOM_DAYS} calendar days')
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


def columnar(rows, columns, skip=0):
    """{'columns', 'rows'} of dict rows (the store's dict_row) or tuples, each value rounded by its column's digits."""
    out = []
    for r in rows:
        vals = [r[c] for _, c, _ in columns] if isinstance(r, dict) else list(r)[skip:]
        out.append([v if d is None else num(v, d) for v, (_, _, d) in zip(vals, columns)])
    return {'columns': [n for n, _, _ in columns], 'rows': out}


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
