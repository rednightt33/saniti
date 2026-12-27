"""IDX_Broker_Summary loader of the stockbit-updater service (EXEC-STOCKBIT-UPDATER).

The fetch, validation and per-date upload are the user's importer (import_full_broker_summary.py, the loader that
filled 2026-09-01..10-23, FULL_BROKER_IMPORT.md), unchanged in what they check:
- EXEC-STOCKBIT-ACTIVITY (the user's go 2026-12-13, ERRORS M1066): read broker-first, /order-trade/broker/activity, every
  broker x Domestic/Foreign x Regular/Nego/Tunai per date (activity_fetch.py), because Stockbit now answers the
  ticker-first /marketdetectors/{symbol} about 2 times per 30 seconds per account and the rest "200" with no data; the
  same rows (2026-11-09: 22,733 of 22,733 equal, VERIFY), the same row checks, an unanswered filter stops the date;
- every symbol of a date must finish before the date is staged; one transaction per date; the staged rows and the
  table are compared both ways on all 15 columns; a row Stockbit stopped returning stops the date (never deleted);
- negative gross values, fractional frequency, identity mismatch and 401/403 stop the run.

What changed to run on Railway instead of the user's PC:
- dates are derived from the data: daily price dates newer than the newest Broker Summary date, plus recent price
  dates that have no Broker Summary row at all (a gap), never a date the price table does not hold yet;
- the symbol list is derived from the database (four-letter symbols of IDX_Stock_Universe, of recent prices and of
  recent Broker Summary rows), not from SQLite files on the PC;
- EXEC-UNIVERSE-BROKER L1 (user go 2026-11-05, option b): the codes that are not four letters (warrants, structured
  warrants, rights) traded on a date are loaded with the stocks, from the same broker-first answers (before
  EXEC-STOCKBIT-ACTIVITY they were found broker-first and fetched ticker-first, cross-checked). The loader owns every
  symbol of a date it loads. BROKER_LONG_CODES=false returns to four-letter symbols only;
- ERRORS M1465 (2026-12-27): a code that joins the universe after its dates were loaded (a new listing, a stock trading
  again) gets its rows by itself: a loaded date on which a universe code has volume and no row is read again and only the
  rows of those codes are added (`holes`, `fill_day`); the rows the date already holds are never touched;
- raw responses and the fetch checkpoint live on the service volume and are pruned after RAW_RETENTION_DAYS (K3);
- VERIFY mode fetches one stored date and compares it with the table without writing.
"""
from __future__ import annotations

import gzip
import hashlib
import json
import os
import re
import shutil
import sqlite3
import threading
import time
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

from psycopg import sql

import activity_fetch
import stockbit_ihsg_daily as source

COLS = ['Date', 'Symbol', 'Broker', 'Investor Type', 'Market Board', 'Buy Value', 'Sell Value', 'Net Value',
        'Buy Lots', 'Sell Lots', 'Net Lots', 'Avg Buy', 'Avg Sell', 'buy_freq', 'sell_freq']
KEYS = COLS[:5]
FOUR = '^[A-Z]{4}$'
FOUR_RE = re.compile(FOUR)
LONG_CODES = os.environ.get('BROKER_LONG_CODES', 'true').strip().lower() not in ('0', 'false', 'no', 'off')
GAP_LOOKBACK_DAYS = 30
HOLE_LOOKBACK_DAYS = 90    # calendar days back in which a loaded date is looked at for a universe code without rows (M1465)
# EXEC-STOCKBIT-ACTIVITY: broker-first asks in flight (4 at a time was throttled on 117 of 672 filters, 2 on none)
ACTIVITY_WORKERS = int(os.environ.get('BROKER_ACTIVITY_WORKERS', '2'))
# VERIFY: an average whose last digits differ (two float computations of one quotient; 191 rows of 2026-11-09) is equal
AVG_TOLERANCE = Decimal('1e-12')
MIN_SYMBOLS, MIN_ACTIVE = 500, 100
STOP = threading.Event()


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


class BrokerImport:
    def __init__(self, pg, token: str, state_dir: Path, workers: int, emit, raw_retention_days: int):
        self.pg, self.emit, self.workers = pg, emit, workers
        self.state = state_dir
        self.raw = state_dir / 'raw'
        self.raw.mkdir(parents=True, exist_ok=True)
        # RAW_RETENTION_DAYS=0 (user 2026-11-09: "data yang mentah Stockbit kita nggak perlu simpen juga nggak apa-apa"):
        # no raw response is written and the kept ones are removed; the checkpoint, the before copies and the issue
        # files stay on the volume
        self.keep_raw = raw_retention_days > 0
        self.prune_raw(raw_retention_days)
        self.cache = sqlite3.connect(state_dir / 'checkpoint.sqlite', check_same_thread=False)
        self.cache.execute('PRAGMA journal_mode=WAL')
        self.cache.execute('CREATE TABLE IF NOT EXISTS fetched (day text, symbol text, manifest text, payload text, '
                           'updated_at text, PRIMARY KEY(day, symbol, manifest))')
        self.cache.commit()
        self.lock = threading.Lock()
        self.fetch = source.StockbitFetcher(token, 45, .25, 1000)
        self._brokers: list[str] | None = None

    def prune_raw(self, days: int) -> None:
        cutoff = time.time() - days * 86400
        removed = 0
        for d in self.raw.iterdir():
            if d.is_dir() and d.stat().st_mtime < cutoff:
                shutil.rmtree(d)
                removed += 1
        self.emit('raw_pruned', directories=removed, retention_days=days)

    # ---------------------------------------------------------------- what to load, derived from the data
    def check_target(self) -> None:
        actual = [r[0] for r in self.pg.execute("""SELECT column_name FROM information_schema.columns
            WHERE table_schema='public' AND table_name='IDX_Broker_Summary' ORDER BY ordinal_position""").fetchall()]
        if actual != COLS:
            raise ValueError('IDX_Broker_Summary differs from the verified 15-column template')
        pk = self.pg.execute("""SELECT pg_get_constraintdef(oid) FROM pg_constraint
            WHERE conrelid='public."IDX_Broker_Summary"'::regclass AND contype='p'""").fetchone()
        if not pk or pk[0] != 'PRIMARY KEY ("Date", "Symbol", "Broker", "Investor Type", "Market Board")':
            raise ValueError('IDX_Broker_Summary primary key not verified')

    # ERRORS M753 (2026-12-13): the price dates looked at start at the newest broker date when it is older than
    # GAP_LOOKBACK_DAYS, so a gap longer than the window is loaded whole (before: only the last 30 calendar days, and the
    # round of 2026-12-13 skipped 10-12 Nov 2026 without a word); the window still bounds the search for holes before it.
    FROM_SQL = f"""least((SELECT max("Date") FROM public."IDX_Broker_Summary"), current_date - {GAP_LOOKBACK_DAYS})"""

    def pending_dates(self) -> list[str]:
        rows = self.pg.execute(f"""
            WITH newest AS (SELECT max("Date") AS d FROM public."IDX_Broker_Summary"),
                 prices AS (SELECT DISTINCT date FROM public."Price_Stock_Indonesia_IDX"
                            WHERE lower(timeframe) IN ('daily','1d','d') AND date >= {self.FROM_SQL})
            SELECT p.date::text FROM prices p, newest n
            WHERE p.date > n.d OR NOT EXISTS (SELECT 1 FROM public."IDX_Broker_Summary" b WHERE b."Date" = p.date)
            ORDER BY 1""").fetchall()
        return [r[0] for r in rows]

    def holes(self) -> list[tuple[str, list[str]]]:
        """(date, codes): the stocks and funds of the universe with volume on a loaded date and no broker row on it (ERRORS
        M1465). A code whose rows Stockbit does not hold is asked once for a list of symbols: the date then comes from the
        checkpoint. The rows of the other codes are not read again into the table (a split since then would mix two bases,
        ERRORS M450)."""
        return [(r[0], list(r[1])) for r in self.pg.execute(f"""
            SELECT p.date::text, array_agg(p.ticker ORDER BY p.ticker) FROM public."Price_Stock_Indonesia_IDX" p
            JOIN public."IDX_Stock_Universe" u ON u."Ticker" = p.ticker AND u."Security Type" <> 'index'
            WHERE lower(p.timeframe) IN ('daily','1d','d') AND p.date >= current_date - {HOLE_LOOKBACK_DAYS}
              AND p.volume > 0 AND p.ticker ~ '{FOUR}'
              AND EXISTS (SELECT 1 FROM public."IDX_Broker_Summary" b WHERE b."Date" = p.date)
              AND NOT EXISTS (SELECT 1 FROM public."IDX_Broker_Summary" b WHERE b."Date" = p.date AND b."Symbol" = p.ticker)
            GROUP BY 1 ORDER BY 1""").fetchall()]

    def symbols(self) -> list[str]:
        rows = self.pg.execute(f"""
            SELECT "Ticker" FROM public."IDX_Stock_Universe" WHERE "Ticker" ~ '{FOUR}'
            UNION SELECT ticker FROM public."Price_Stock_Indonesia_IDX"
                  WHERE date >= {self.FROM_SQL} AND ticker ~ '{FOUR}'
            UNION SELECT "Symbol" FROM public."IDX_Broker_Summary"
                  WHERE "Date" >= (SELECT max("Date") FROM public."IDX_Broker_Summary") - {GAP_LOOKBACK_DAYS}
                    AND "Symbol" ~ '{FOUR}'""").fetchall()
        symbols = sorted({r[0] for r in rows})
        if len(symbols) < MIN_SYMBOLS:
            raise ValueError(f'Unexpectedly small symbol universe: {len(symbols)}')
        return symbols

    @staticmethod
    def restore(payload: dict) -> list[tuple]:
        rows = []
        for r in payload['rows']:
            r = list(r)
            for i in range(5, 13):
                if r[i] is not None:
                    r[i] = Decimal(r[i])
            rows.append(tuple(r))
        return rows

    # ---------------------------------------------------------------- the fetch, broker-first (EXEC-STOCKBIT-ACTIVITY)
    def fetch_date(self, day: str, symbols: list[str]) -> tuple[list[str], list[dict]]:
        """The round's symbols plus, with BROKER_LONG_CODES, the codes not four letters traded on `day`, one payload each
        ({rows, issues, filters, checked_at}), from every broker's activity (activity_fetch.ActivityDay). A date fetched
        whole before (the same symbols) is read from the checkpoint."""
        manifest = hashlib.sha256(json.dumps(symbols).encode()).hexdigest()
        done = self.cache.execute('SELECT payload FROM fetched WHERE day=? AND symbol=? AND manifest=?',
                                  (day, '__date__', manifest)).fetchone()
        if done:
            day_symbols = json.loads(done[0])
            cached = {s: json.loads(p) for s, p in self.cache.execute(
                'SELECT symbol, payload FROM fetched WHERE day=? AND manifest=?', (day, manifest))}
            if all(s in cached for s in day_symbols):
                self.emit('date_started', date=day, expected_symbols=len(day_symbols), cached_symbols=len(day_symbols))
                return day_symbols, [cached[s] for s in day_symbols]
        self.emit('date_started', date=day, expected_symbols=len(symbols), cached_symbols=0)
        reader = activity_fetch.ActivityDay(lambda path: self.fetch.get_json(path)[0], workers=ACTIVITY_WORKERS,
                                            waits=activity_fetch.WAITS, emit=self.emit)
        if self._brokers is None:
            self._brokers = reader.brokers()
        try:
            day_symbols, payloads, stats = reader.fetch_date(day, symbols, long_codes=LONG_CODES, brokers=self._brokers)
        except BaseException:
            STOP.set()
            raise
        if stats['dropped_symbols']:
            self.emit('symbols_outside_round', date=day, symbols=stats['dropped_symbols'][:50],
                      count=len(stats['dropped_symbols']))
        with self.lock:
            for s, payload in zip(day_symbols, payloads):
                self.cache.execute('INSERT OR REPLACE INTO fetched VALUES (?,?,?,?,?)',
                                   (day, s, manifest, json.dumps(payload, default=str), now()))
            self.cache.execute('INSERT OR REPLACE INTO fetched VALUES (?,?,?,?,?)',
                               (day, '__date__', manifest, json.dumps(day_symbols), now()))
            self.cache.commit()
        payloads = [json.loads(json.dumps(p, default=str)) for p in payloads]
        return day_symbols, payloads

    # ---------------------------------------------------------------- the user's upload, unchanged in its checks
    def upload_day(self, day: str, symbols: list[str], payloads: list[dict], manifest: str) -> dict:
        rows = [r for p in payloads for r in self.restore(p)]
        if not rows:
            raise ValueError(f'No activity for observed trading date {day}')
        if len({tuple(r[:5]) for r in rows}) != len(rows):
            raise ValueError('Duplicate source primary key')
        if len({r[1] for r in rows}) < MIN_ACTIVE:
            raise ValueError('Unexpectedly small active symbol coverage')
        issues = [{'symbol': s, **i} for s, p in zip(symbols, payloads) for i in p['issues']]
        (self.state / f'issues_{day}.json').write_text(json.dumps(issues, default=str))
        cols = sql.SQL(',').join(map(sql.Identifier, COLS))
        keys = sql.SQL(',').join(map(sql.Identifier, KEYS))
        updates = sql.SQL(',').join(sql.SQL('{}=EXCLUDED.{}').format(sql.Identifier(c), sql.Identifier(c))
                                    for c in COLS[5:])
        target_values = sql.SQL(',').join(sql.SQL('t.{}').format(sql.Identifier(c)) for c in COLS[5:])
        incoming = sql.SQL(',').join(sql.SQL('EXCLUDED.{}').format(sql.Identifier(c)) for c in COLS[5:])
        with self.pg.transaction():
            self.pg.execute("SET LOCAL lock_timeout='20s'")
            self.pg.execute("SET LOCAL statement_timeout='5min'")
            self.pg.execute('CREATE TEMP TABLE stage_full_broker (LIKE public."IDX_Broker_Summary" INCLUDING DEFAULTS) '
                            'ON COMMIT DROP')
            with self.pg.cursor() as cur:
                with cur.copy(sql.SQL('COPY stage_full_broker ({}) FROM STDIN').format(cols)) as copy:
                    for row in rows:
                        copy.write_row(row)
            existing = self.pg.execute(sql.SQL('''SELECT {} FROM public."IDX_Broker_Summary"
                WHERE "Date"=%s AND ("Symbol" ~ '^[A-Z]{{4}}$' OR %s) ''').format(cols), (day, LONG_CODES)).fetchall()
            if existing:
                before = self.state / f'before_{day}.json.gz'
                if not before.exists():
                    with gzip.open(before, 'wt', encoding='utf-8') as f:
                        json.dump(existing, f, default=str)
            result = self.pg.execute(sql.SQL('''INSERT INTO public."IDX_Broker_Summary" AS t ({}) SELECT {}
                FROM stage_full_broker ON CONFLICT ({}) DO UPDATE SET {} WHERE ({}) IS DISTINCT FROM ({})''').format(
                cols, cols, keys, updates, target_values, incoming))
            different = self.pg.execute(sql.SQL('''SELECT count(*) FROM ((SELECT {} FROM stage_full_broker
                EXCEPT SELECT {} FROM public."IDX_Broker_Summary" WHERE "Date"=%s) UNION ALL
                (SELECT {} FROM public."IDX_Broker_Summary" WHERE "Date"=%s AND ("Symbol" ~ '^[A-Z]{{4}}$' OR %s)
                EXCEPT SELECT {} FROM stage_full_broker)) x''').format(cols, cols, cols, cols), (day, day, LONG_CODES)).fetchone()[0]
            if different:
                raise ValueError(f'Full date source/target mismatch: {different}; rolled back')
            self.pg.execute('''INSERT INTO public.stockbit_full_broker_import_status
                (trade_date, manifest_hash, state, expected_symbols, completed_symbols, row_count, anomaly_symbols,
                 heartbeat_at, completed_at)
                VALUES (%s,%s,'completed',%s,%s,%s,%s,now(),now()) ON CONFLICT (trade_date) DO UPDATE SET
                manifest_hash=excluded.manifest_hash, state='completed', expected_symbols=excluded.expected_symbols,
                completed_symbols=excluded.completed_symbols, row_count=excluded.row_count,
                anomaly_symbols=excluded.anomaly_symbols, heartbeat_at=now(), completed_at=now(), error_message=NULL''',
                (day, manifest, len(payloads), len(payloads), len(rows), len({i['symbol'] for i in issues})))
        saved = self.pg.execute('SELECT count(*) FROM public."IDX_Broker_Summary" WHERE "Date"=%s AND ("Symbol" ~ %s OR %s)',
                                (day, FOUR, LONG_CODES)).fetchone()[0]
        if saved != len(rows):
            raise ValueError('Post-commit row count changed')
        summary = dict(date=day, rows=len(rows), changed_rows=result.rowcount, active_symbols=len({r[1] for r in rows}),
                       long_codes=len({r[1] for r in rows if not FOUR_RE.match(r[1])}),
                       anomaly_symbols=len({i['symbol'] for i in issues}))
        self.emit('date_committed', **summary)
        return summary

    def fill_day(self, day: str, codes: list[str], day_symbols: list[str], payloads: list[dict]) -> dict:
        """The rows of `codes` alone, added to a loaded date in one transaction (`holes`, ERRORS M1465): nothing the date
        holds is changed, and the rows added are read back equal on the 15 columns."""
        wanted = set(codes)
        rows = [r for s, p in zip(day_symbols, payloads) if s in wanted for r in self.restore(p)]
        if len({tuple(r[:5]) for r in rows}) != len(rows):
            raise ValueError('Duplicate source primary key')
        found = sorted({r[1] for r in rows})
        if rows:
            cols = sql.SQL(',').join(map(sql.Identifier, COLS))
            with self.pg.transaction():
                self.pg.execute("SET LOCAL lock_timeout='20s'")
                self.pg.execute("SET LOCAL statement_timeout='5min'")
                self.pg.execute('CREATE TEMP TABLE stage_fill_broker (LIKE public."IDX_Broker_Summary" INCLUDING DEFAULTS) '
                                'ON COMMIT DROP')
                with self.pg.cursor() as cur:
                    with cur.copy(sql.SQL('COPY stage_fill_broker ({}) FROM STDIN').format(cols)) as copy:
                        for row in rows:
                            copy.write_row(row)
                # a plain INSERT: a row that is there after all stops the date (primary key) and nothing is written
                self.pg.execute(sql.SQL('INSERT INTO public."IDX_Broker_Summary" ({}) SELECT {} FROM stage_fill_broker').format(cols, cols))
                different = self.pg.execute(sql.SQL('''SELECT count(*) FROM ((SELECT {c} FROM stage_fill_broker
                    EXCEPT SELECT {c} FROM public."IDX_Broker_Summary" WHERE "Date"=%s) UNION ALL
                    (SELECT {c} FROM public."IDX_Broker_Summary" WHERE "Date"=%s AND "Symbol" = ANY(%s)
                    EXCEPT SELECT {c} FROM stage_fill_broker)) x''').format(c=cols), (day, day, found)).fetchone()[0]
                if different:
                    raise ValueError(f'Filled rows source/target mismatch: {different}; rolled back')
                self.pg.execute('''UPDATE public.stockbit_full_broker_import_status SET row_count = row_count + %s,
                    expected_symbols = expected_symbols + %s, completed_symbols = completed_symbols + %s, heartbeat_at = now()
                    WHERE trade_date = %s AND state = 'completed' ''', (len(rows), len(found), len(found), day))
        summary = dict(date=day, codes=found, rows=len(rows), without_rows=sorted(wanted - set(found)))
        self.emit('date_filled', **summary)
        return summary

    def compare_day(self, day: str, payloads: list[dict]) -> dict:
        """VERIFY: the freshly fetched rows against the stored rows of the date (four-letter only with BROKER_LONG_CODES off),
        both ways, no write."""
        fetched = {tuple(r[:5]): r for p in payloads for r in self.restore(p)}
        cols = sql.SQL(',').join(map(sql.Identifier, COLS))
        stored = {}
        for r in self.pg.execute(sql.SQL('''SELECT {} FROM public."IDX_Broker_Summary"
                WHERE "Date"=%s AND ("Symbol" ~ '^[A-Z]{{4}}$' OR %s) ''').format(cols), (day, LONG_CODES)).fetchall():
            r = list(r)
            r[0] = str(r[0])
            for i in range(5, 15):
                if r[i] is not None:
                    r[i] = Decimal(str(r[i])) if i < 13 else int(r[i])
            stored[tuple(r[:5])] = tuple(r)
        norm = {k: tuple(str(v[0]) if i == 0 else v[i] for i in range(15)) for k, v in fetched.items()}
        missing = stored.keys() - norm.keys()
        extra = norm.keys() - stored.keys()
        def same(a, b, i):
            if i in (11, 12) and a is not None and b is not None:
                return abs(a - b) <= abs(b) * AVG_TOLERANCE
            return a == b
        different = [k for k in norm.keys() & stored.keys() if not all(same(norm[k][i], stored[k][i], i) for i in range(15))]
        result = dict(date=day, fetched_rows=len(norm), stored_rows=len(stored), missing_in_fetch=len(missing),
                      new_in_fetch=len(extra), different=len(different),
                      examples=[{'key': list(k), 'columns': [COLS[i] for i in range(15) if not same(norm[k][i], stored[k][i], i)]}
                                for k in sorted(different)[:3]])
        self.emit('verify_compare', **result)
        return result

    # ---------------------------------------------------------------- one round
    def run(self, verify_date: str | None = None) -> dict:
        self.check_target()
        symbols = self.symbols()
        if verify_date:
            day_symbols, payloads = self.fetch_date(verify_date, symbols)
            return {'mode': 'VERIFY', 'symbols': len(day_symbols), 'verify': self.compare_day(verify_date, payloads)}
        if not self.pg.execute("SELECT pg_try_advisory_lock(hashtext('stockbit-full-broker-summary-import'))").fetchone()[0]:
            raise RuntimeError('Another full broker-summary importer is active')
        dates = self.pending_dates()
        holes = [(day, codes) for day, codes in self.holes() if day not in dates]
        self.emit('broker_plan', dates=dates, symbols=len(symbols), holes=dict(holes))
        loaded = []
        for day in dates:
            manifest = hashlib.sha256(json.dumps(symbols).encode()).hexdigest()
            self.pg.execute('''INSERT INTO public.stockbit_full_broker_import_status (trade_date, manifest_hash, state,
                expected_symbols) VALUES (%s,%s,'fetching',%s) ON CONFLICT (trade_date) DO UPDATE SET
                manifest_hash=excluded.manifest_hash, state='fetching', expected_symbols=excluded.expected_symbols,
                heartbeat_at=now(), error_message=NULL''', (day, manifest, len(symbols)))
            try:
                day_symbols, payloads = self.fetch_date(day, symbols)
                manifest = hashlib.sha256(json.dumps(day_symbols).encode()).hexdigest()
                loaded.append(self.upload_day(day, day_symbols, payloads, manifest))
            except BaseException as exc:
                self.pg.execute('''UPDATE public.stockbit_full_broker_import_status SET state='failed',
                    error_message=%s, heartbeat_at=now() WHERE trade_date=%s''', (str(exc)[:2000], day))
                raise
        filled = [self.fill_day(day, codes, *self.fetch_date(day, symbols)) for day, codes in holes]
        self.pg.execute("SELECT pg_advisory_unlock(hashtext('stockbit-full-broker-summary-import'))")
        return {'mode': 'APPLY', 'symbols': len(symbols), 'dates': dates, 'loaded': loaded, 'filled': filled,
                'rows': sum(x['rows'] for x in loaded) + sum(x['rows'] for x in filled)}
