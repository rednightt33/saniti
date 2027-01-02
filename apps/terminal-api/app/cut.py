"""EXEC-MU-ACCOUNTS Phase 3c (decision D2 = A): the "cut" of one ticker's dataset for an owner whose plan caps the
history at N calendar days: exactly the rows dated after data_through - N days (entitlements.window_after), built here
from the published files read server-side from the bucket, so a capped owner never receives a presigned URL to a
file that holds older rows.

Sources: the dataset's manifest files (`datasets.<name>.files`, a yearly file or the one `all` file) whose `last` date
is after the window start, oldest first; a dataset that lists no file but has a pack (`packs.<name>`) is read from the
pack. Each source's bytes must have the sha256 its manifest entry announces (else CutError: never a cut of other bytes).

A cut keeps the shape every reader of a published file takes (worker.ts priceRows/brokerData/rowsOf read `columns` by
name): `columns` (the union of the sources' columns, in their order; a column a source lacks is null on its rows) with
one array per column, the newest source's scalar and object fields (units, means, ...), `dataset` "<name>-cut", `year`
null and `cut` {history_days, after, through}. The date column is `d`. A source's other row lists are cut by their own
date too (CUT_LISTS: broker `gap` [[date, board], ...]; CUT_BLOCKS: the events file's `basis` block by `ex`); any other
list, a block without its date column, or columns of unequal length is a file this module cannot cut correctly
(CutError), so the dataset is refused rather than served whole.

Bytes: gzip level 9 with mtime 0 of compact JSON (the publisher's encode), so the same sources and N give the same
sha256 every time and the browser's cache (by sha256) keeps working. Built cuts are kept in a bounded in-memory cache
keyed by (ticker, dataset, N, data_through, the sources' sha256s).

EXEC-SYNC-15DES (the user 2026-12-15: a Free account's intraday timeframes): the window is one rule for every series a
plan with a history cap reads, so a ticker's intraday bars are cut by it too (make_intraday_cut). A series differs only in
what it derives from its own manifest entry: its date column and how a value of that column gives the row's day (`t`,
seconds since 1970 UTC, on the exchange's clock by the series' own utc_offset_seconds), its source files (archive, then
the current period) and its last day (the day of its last bar). A series whose entry lacks one of them is refused, never
served whole."""
import datetime as dt
import gzip
import hashlib
import json
import threading
from collections import OrderedDict
from dataclasses import dataclass

from . import closed
from .entitlements import window_after

DATE = 'd'
INTRADAY, BAR_TIME = 'intraday', 't'
CUT_LISTS = {'gap': 0}          # a list of rows whose element at this index is the row's date
CUT_BLOCKS = {'basis': 'ex'}    # a nested columnar block ({columns, <col>: [...]}) cut by this date column
DROP = ('columns', 'year', 'dataset', 'years')
MAX_CACHE_BYTES = 64_000_000
MAX_CACHE_ENTRIES = 2048


class CutError(Exception):
    """The dataset cannot be cut correctly; `reason` says why (for the refusal)."""
    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True)
class Cut:
    """`first` and `last`: the date column's value on the cut's first and last row (None without rows)."""
    body: bytes
    sha256: str
    rows: int
    first: object = None
    last: object = None

    @property
    def bytes(self):
        return len(self.body)


def encode(doc):
    raw = json.dumps(doc, separators=(',', ':'), allow_nan=False).encode()
    body = gzip.compress(raw, compresslevel=9, mtime=0)
    return body, hashlib.sha256(body).hexdigest()


def sources(manifest, dataset, after):
    """The manifest entries the cut of `dataset` reads (oldest first), [] when none holds a row after `after`."""
    ds = (manifest.get('datasets') or {}).get(dataset) or {}
    files = [f for f in (ds.get('files') or {}).values() if isinstance(f, dict)]
    if not files:
        pack = (manifest.get('packs') or {}).get(dataset)
        files = [pack] if isinstance(pack, dict) else []
    keep = [f for f in files if not isinstance(f.get('last'), str) or f['last'][:10] > after.isoformat()]
    return sorted(keep, key=lambda f: str(f.get('first') or ''))


def iso_day(value):
    """The day of a dated row: the date part of its ISO date."""
    return value[:10] if isinstance(value, str) else None


def clock_day(offset):
    """-> the day, on a clock `offset` seconds from UTC, of a bar's open time in seconds since 1970 UTC."""
    def day(value):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            return None
        try:
            return (dt.datetime.fromtimestamp(value, dt.timezone.utc) + dt.timedelta(seconds=offset)).date().isoformat()
        except (OverflowError, OSError, ValueError):
            return None
    return day


def instant(value):
    """A manifest's ISO instant ('2026-11-13T08:55:00+00:00') -> seconds since 1970 UTC, None when it is not one."""
    try:
        at = dt.datetime.fromisoformat(value) if isinstance(value, str) else None
    except ValueError:
        return None
    return None if at is None or at.tzinfo is None else at.timestamp()


def _date_ok(value, after, day=iso_day):
    found = day(value)
    return found is not None and found > after.isoformat()


def _cut_block(block, column, after, where):
    cols = block.get('columns') if isinstance(block, dict) else None
    if not isinstance(cols, list) or column not in cols or any(not isinstance(block.get(c), list) for c in cols):
        raise CutError(f'{where} has no columnar date column {column!r}')
    n = len(block[column])
    if any(len(block[c]) != n for c in cols):
        raise CutError(f'{where}: its columns have unequal lengths')
    keep = [k for k in range(n) if _date_ok(block[column][k], after)]
    return {**{k: v for k, v in block.items() if k not in cols}, **{c: [block[c][k] for k in keep] for c in cols}}


def build(docs, dataset, days, data_through, date=DATE, day=iso_day):
    """The cut document of the source documents `docs` (oldest first): see the module docstring. `date` is the series'
    date column and `day` gives a row's day from its value (the other row lists and blocks are dated by ISO dates)."""
    after = window_after(data_through, days)
    if after is None:
        raise CutError(f'the manifest gives {dataset} no data_through date to count {days} days back from')
    columns, meta, lists, blocks = [], {}, {k: [] for k in CUT_LISTS}, {}
    parts = []
    for n, doc in enumerate(docs):
        where = f'{dataset} source file {n + 1}'
        cols = doc.get('columns') if isinstance(doc, dict) else None
        if not isinstance(cols, list) or date not in cols or any(not isinstance(doc.get(c), list) for c in cols):
            raise CutError(f'{where} has no columnar date column {date!r}')
        size = len(doc[date])
        if any(len(doc[c]) != size for c in cols):
            raise CutError(f'{where}: its columns have unequal lengths')
        for c in cols:
            if c not in columns:
                columns.append(c)
        keep = [k for k in range(size) if _date_ok(doc[date][k], after, day)]
        parts.append((cols, doc, keep))
        for key, value in doc.items():
            if key in cols or key in DROP:
                continue
            if key in CUT_LISTS:
                if not isinstance(value, list) or any(not isinstance(r, list) or not r for r in value):
                    raise CutError(f'{where}: {key!r} is not a list of rows')
                lists[key] += [r for r in value if _date_ok(r[CUT_LISTS[key]], after)]
            elif key in CUT_BLOCKS:
                blocks[key] = _cut_block(value, CUT_BLOCKS[key], after, f'{where} {key!r}')   # the newest file's
            elif isinstance(value, list):
                raise CutError(f'{where}: the list {key!r} has no date rule, so it cannot be cut')
            else:
                meta[key] = value                                  # the newest source's scalar and object fields
    out = {**meta, 'dataset': f'{dataset}-cut', 'year': None,
           'cut': {'history_days': days, 'after': after.isoformat(), 'through': str(data_through)[:10]},
           **{k: v for k, v in blocks.items()}, 'columns': columns}
    for c in columns:
        out[c] = [doc[c][k] if c in cols else None for cols, doc, keep in parts for k in keep]
    for key in CUT_LISTS:
        if any(key in doc for _, doc, _ in parts):
            out[key] = lists[key]
    return out


class CutCache:
    """Built cuts, the least recently used going first above MAX_CACHE_BYTES or MAX_CACHE_ENTRIES."""
    def __init__(self, max_bytes=MAX_CACHE_BYTES, max_entries=MAX_CACHE_ENTRIES):
        self.max_bytes, self.max_entries = max_bytes, max_entries
        self._items, self._size = OrderedDict(), 0
        self._lock = threading.Lock()
        self.builds = 0

    def get_or_build(self, key, make):
        with self._lock:
            hit = self._items.get(key)
            if hit is not None:
                self._items.move_to_end(key)
                return hit
        cut = make()                                               # outside the lock: bucket reads take a while
        with self._lock:
            self.builds += 1
            if key not in self._items:
                self._items[key] = cut
                self._size += cut.bytes
            while self._items and (self._size > self.max_bytes or len(self._items) > self.max_entries):
                _, old = self._items.popitem(last=False)
                self._size -= old.bytes
            return self._items.get(key, cut)


def _cut(read, entries, key, dataset, days, through, cache, date=DATE, day=iso_day, shut=None):
    """The Cut of the source `entries` (oldest first), built once per `key`; `shut`: what is done to the cut document before it is encoded."""
    for f in entries:
        if not isinstance(f.get('key'), str) or not isinstance(f.get('sha256'), str):
            raise CutError(f'a {dataset} manifest entry names no key and sha256')

    def make():
        docs = []
        for f in entries:
            body = read(f['key'])
            if body is None or hashlib.sha256(body).hexdigest() != f['sha256']:
                raise CutError(f'the published {dataset} file {f["key"]} is not the one its manifest announces')
            try:
                docs.append(json.loads(gzip.decompress(body)))
            except (OSError, EOFError, ValueError):
                raise CutError(f'the published {dataset} file {f["key"]} is not gzip JSON') from None
        doc = build(docs, dataset, days, through, date, day)
        if shut is not None:
            doc = shut(doc)
        body, sha = encode(doc)
        rows = doc[date]
        return Cut(body, sha, len(rows), rows[0] if rows else None, rows[-1] if rows else None)
    return cache.get_or_build(key + (tuple(f['sha256'] for f in entries),), make)


def make_cut(read, manifest, ticker, dataset, days, cache, names=None):
    """The Cut of `dataset` of `ticker` for N = `days`, or None when no source holds a row in the window. `read(key)`
    returns a source's gzip bytes from the bucket. `names` (closed.py Names): the brokers' names closed."""
    through = ((manifest.get('datasets') or {}).get(dataset) or {}).get('data_through')
    after = window_after(through, days)
    if after is None:
        raise CutError(f'the manifest gives {dataset} no data_through date to count {days} days back from')
    entries = sources(manifest, dataset, after)
    if not entries:
        return None
    return _cut(read, entries, (ticker, dataset, days, str(through), names.tag if names else ''), dataset, days, through, cache,
                shut=(lambda doc: closed.shut(doc, dataset, names)) if names else None)


def intraday_window(series, days):
    """(the last day NOT served, the day of the series' last bar, the row-day rule) of one intraday series of a manifest
    (`intraday.<timeframe>`); CutError when the entry does not say its clock or its last bar."""
    offset = series.get('utc_offset_seconds') if isinstance(series, dict) else None
    if isinstance(offset, bool) or not isinstance(offset, int):
        raise CutError('the manifest gives the intraday series no utc_offset_seconds to date its bars by')
    day = clock_day(offset)
    through = day(instant(series.get('last')))
    after = window_after(through, days)
    if after is None:
        raise CutError(f'the manifest gives the intraday series no last bar to count {days} days back from')
    return after, through, day


def make_intraday_cut(read, manifest, ticker, timeframe, days, cache):
    """The Cut of the intraday bars of `timeframe` of `ticker` for N = `days` (the bars whose day on the exchange's
    clock is in the window), or None when no bar is; the same rule, bytes and cache as make_cut."""
    series = (manifest.get(INTRADAY) or {}).get(timeframe) or {}
    after, through, day = intraday_window(series, days)
    files = [f for f in (series.get('files') or {}).values() if isinstance(f, dict)]
    last = lambda f: day(instant(f.get('last')))
    entries = sorted((f for f in files if last(f) is None or last(f) > after.isoformat()),
                     key=lambda f: str(f.get('first') or ''))
    if not entries:
        return None
    name = f'{INTRADAY} {timeframe}'
    return _cut(read, entries, (ticker, f'{INTRADAY}:{timeframe}', days, through), name, days, through, cache,
                BAR_TIME, day)
