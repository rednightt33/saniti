#!/usr/bin/env python3
"""EXEC-INDEX-GROUP-HISTORY (PLAN.md INDEX-GROUP-HISTORY, user decisions 2026-11-15): the *_INDEX feature rows of the
entities of Feature_Index_Entity other than IHSG: 32 Stockbit indexes and 11 IDX sector indexes (Feature 01-06) and 33
KONGLO groups (Feature 02, 03, 05, 06; no price). IHSG keeps scripts/backfill_index_features.py unchanged.

The formulas are the IHSG ones: the same cloned functions and SQL (backfill_index_features stage2, stage6,
stage_prices) and the same independent checks (validate2, validate3, validate6). Only the input differs: an entity's
broker rows are the sum of its member stocks of that day.

- Members by date (decision 3A and the user's example "tercatat tanggal 28 -> mulai tanggal 29"): a symbol belongs to an
  entity on day d when valid_from <= d < valid_to, from the history tables' pit_valid_from/pit_valid_to (the recorded WIB
  date + 1). A Stockbit list (STOCK_LIST) uses Stock_List_Member_History; its first recorded members also hold before
  that record (the list's earliest pit_valid_from becomes -infinity). A sector (UNIVERSE_SECTOR) uses
  IDX_Stock_Universe_History, Security Type 'stock', Sector = the entity's sector; each stock's first known row also
  holds before it (a stock that entered the universe later still counts in its sector in the past, as 3A asks); a later
  row with another sector moves it from that row's date.
- One read of IDX_Broker_Summary per month for all entities: per date, entity, broker, board and investor type, the
  same sums, gap and frequency coverage as the IHSG read (backfill_index_features.stage_raw). Kept twice:
  `hist6`, summed over brokers, from the first broker date (Feature 06's cumulative nets start there, decision D1 A),
  and `bulk5_all`, by broker, for the warmup window only (Feature 02/03/05: the WARMUP_SESSIONS market sessions before
  the first row written). Entities are read by broker in batches of --batch entities (temporary table size); the first
  batch's read also fills hist6 for every entity.
- Checks before anything is written: the universe members' sums equal Feature 05's stock rows (by broker in the window,
  by board and investor type before it); hist6 equals bulk5_all summed over brokers in the window; no member period
  overlaps; at least 312 sessions of the entity before its first row.
- Feature 06: a first fill computes the whole history from hist6 (refresh_feature_06 with no start, as the full IHSG
  run); a later run continues from the stored rows (their cumulative nets are the anchors, as the IHSG incremental run).
- Written: only dates >= the entity's from date: rows_from (2024-01-02) for a first fill, else the day after its newest
  stored Feature 03 row; prices (Feature 01/04) are staged from the first price bar and written from the same date.

Default is a dry run (nothing public is written). --apply writes each entity with backfill_index_features.apply_chunks
(per year, idempotent, read back).

EXEC-STOCKBIT-DAILY-SPEED B3 (UD580, UD581; migration 20261215_030_index_stage.sql). INDEX_STAGE_MODE
(backfill_index_features.stage_mode) decides: OFF (default) the path above, unchanged; SHADOW that path writes, then
shadow_entities runs what follows as a dry run and compares it with the rows just written (reported, never raised);
ON what follows writes. A continuing entity on the new path:
- Warmup from storage (plan_warm, backfill_index_features.resolve_warm): when every market date of its warmup is in
  index_stage.staged_date with the stamp broker_summary_date_quality.checked_at has now, the broker rows before its
  from date are its stored Feature_05_..._INDEX rows and the collapsed rows are index_stage.collapsed; raw rows are read
  from the from date only (stage_stored). A warmup date whose stamp changed moves the from date back to it. A warmup
  that is not covered is read from raw in the batches below, as before, and that run records the dates it staged
  (record_stage, persist_stage): no backfill. INDEX_FULL=1 (--full) keeps every entity on the raw path.
- Member history (member_changes): a member period recorded after a date was staged, that covers the date for a symbol
  with raw rows on it, makes the entity a first fill again (every row from rows_from recomputed, stored rows the new
  computation does not hold removed).
- Entities with a stored warmup run on INDEX_ENTITY_CONNECTIONS connections (default 2), one entity per connection at a
  time, each with its own session tables and its advisory lock; a failure stops the entities not started yet and fails
  the run when the running ones have ended. Each connection has the session's work_mem (64 MB per sort or hash), so
  three of them may use three times what one does.
- The independent checks sample the dates from the accepted sample on (UD581)."""
from __future__ import annotations

import argparse
import os
import sys
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'scripts')]
import backfill_index_features as b  # noqa: E402

MIN_SESSIONS = 312  # the longest window (Feature 02 311 + today, Feature 06 252 + 60)
F05 = '"Feature_05_Foreign_Domestic_Broker_Detail"'
STAGED = ('bulk5', 'index_market_calendar', 'feature_02_v2_daily_base', 'calc1', 'calc2', 'calc3', 'calc4', 'calc5',
          'calc6', 'strict5', 'frequency_daily', 'frequency_masks', 'index_prices', 'collapsed6')
DETAIL_COLS = ('trade_date', 'ticker', 'broker', 'market_board', 'investor_type', 'buy_value', 'sell_value',
               'net_value', 'buy_lots', 'sell_lots', 'net_lots', 'buy_freq', 'sell_freq', 'source_balance_gap',
               'calculated_at') + b.COVER

emit = b.emit
SESSION = ("SET statement_timeout='30min'", "SET lock_timeout='10s'", "SET work_mem='64MB'",
           'SET max_parallel_workers_per_gather=0')


# UD580's second part: a member-history re-stage removes the stored rows it no longer produces, after archiving them in
# migration_archive.index_feature_rows (apply_chunks replace=; the user 2026-12-15: "Ok hapus otomatis", "dan arsip").
# SHADOW only reports how many stored rows it would remove. With False such an entity is refused instead (run raises
# after the others are written).
ALLOW_REPLACE = True


class NeedsRaw(Exception):
    """An entity planned with a stored warmup that must be staged from raw after all (the reason is the message)."""


def load_entities(db, tickers=None):
    """Feature_Index_Entity rows this script computes (every member source but ALL_SOURCE_SYMBOLS, IHSG's)."""
    rows = db.execute('''SELECT ticker, entity_kind, member_source, list_key, sector, has_price, rows_from
        FROM public."Feature_Index_Entity" WHERE member_source <> 'ALL_SOURCE_SYMBOLS'
        AND (%s::text[] IS NULL OR ticker = ANY(%s::text[])) ORDER BY ticker''', (tickers, tickers)).fetchall()
    found = {r['ticker'] for r in rows}
    unknown = sorted(set(tickers or ()) - found)
    if unknown:
        raise ValueError(f'not entities of Feature_Index_Entity this script computes (IHSG has its own): {unknown}')
    for r in rows:
        if r['rows_from'] is None:
            raise ValueError(f'{r["ticker"]}: rows_from is empty')
        if r['has_price'] and not db.execute('SELECT public.is_universe_index(%s) AS ok', (r['ticker'],)).fetchone()['ok']:
            raise ValueError(f'{r["ticker"]}: has_price but not an index of IDX_Stock_Universe')
    return rows


def stage_members(db, tickers):
    """entity_member(ticker, symbol, valid_from, valid_to): the member periods, half open; see the module text."""
    db.execute('DROP TABLE IF EXISTS entity_member')
    db.execute('''CREATE TEMP TABLE entity_member ON COMMIT PRESERVE ROWS AS
      WITH lists AS (
        SELECT h.list_key, h."Ticker" AS symbol, h.pit_valid_from AS f, coalesce(h.pit_valid_to, 'infinity'::date) AS t
        FROM public."Stock_List_Member_History" h
        WHERE h.list_key IN (SELECT list_key FROM public."Feature_Index_Entity" WHERE ticker = ANY(%(t)s::text[]))
          AND (h.pit_valid_to IS NULL OR h.pit_valid_from < h.pit_valid_to)),
      list_first AS (SELECT list_key, min(f) AS first FROM lists GROUP BY list_key),
      universe AS (
        SELECT h."Ticker" AS symbol, h."Sector" AS sector, h."Security Type" AS kind, h.pit_valid_from AS f,
               coalesce(h.pit_valid_to, 'infinity'::date) AS t
        FROM public."IDX_Stock_Universe_History" h
        WHERE h.pit_valid_to IS NULL OR h.pit_valid_from < h.pit_valid_to),
      stock_first AS (SELECT symbol, min(f) AS first FROM universe GROUP BY symbol)
      SELECT e.ticker, l.symbol, CASE WHEN l.f = lf.first THEN '-infinity'::date ELSE l.f END AS valid_from, l.t AS valid_to
      FROM public."Feature_Index_Entity" e JOIN lists l ON l.list_key = e.list_key JOIN list_first lf ON lf.list_key = e.list_key
      WHERE e.member_source = 'STOCK_LIST' AND e.ticker = ANY(%(t)s::text[])
      UNION ALL
      SELECT e.ticker, u.symbol, CASE WHEN u.f = sf.first THEN '-infinity'::date ELSE u.f END, u.t
      FROM public."Feature_Index_Entity" e JOIN universe u ON u.sector = e.sector AND u.kind = 'stock'
      JOIN stock_first sf ON sf.symbol = u.symbol
      WHERE e.member_source = 'UNIVERSE_SECTOR' AND e.ticker = ANY(%(t)s::text[])''', {'t': tickers})
    db.execute('CREATE INDEX ON entity_member (symbol)')
    db.execute('ANALYZE entity_member')
    overlap = db.execute('''SELECT a.ticker, a.symbol FROM entity_member a JOIN entity_member b ON a.ticker = b.ticker
        AND a.symbol = b.symbol AND a.ctid < b.ctid AND a.valid_from < b.valid_to AND b.valid_from < a.valid_to LIMIT 5''').fetchall()
    if overlap:
        raise RuntimeError(f'overlapping member periods (a stock would be counted twice): {overlap}')
    counts = {r['ticker']: r for r in db.execute('''SELECT ticker, count(DISTINCT symbol) AS symbols,
        count(*) FILTER (WHERE valid_from > '-infinity' OR valid_to < 'infinity') AS dated_periods
        FROM entity_member GROUP BY ticker''')}
    empty = sorted(set(tickers) - set(counts))
    if empty:
        raise RuntimeError(f'entities without members: {empty}')
    emit('members_staged', entities=len(counts), periods=sum(r['symbols'] for r in counts.values()),
         dated_periods={t: r['dated_periods'] for t, r in counts.items() if r['dated_periods']})
    return counts


def create_read_tables(db):
    db.execute('DROP TABLE IF EXISTS bulk5_all, bulk5_universe_all, hist6, hist_universe')
    db.execute(f'CREATE TEMP TABLE bulk5_all (LIKE public.{F05} INCLUDING DEFAULTS) ON COMMIT PRESERVE ROWS')
    db.execute('ALTER TABLE bulk5_all ' + ','.join(f'ADD COLUMN {c} bigint NOT NULL DEFAULT 0' for c in b.COVER))
    db.execute('CREATE TEMP TABLE hist6 (LIKE bulk5_all INCLUDING DEFAULTS) ON COMMIT PRESERVE ROWS')
    db.execute('ALTER TABLE hist6 ADD COLUMN strict_buy_freq bigint, ADD COLUMN strict_sell_freq bigint')
    db.execute('''CREATE TEMP TABLE bulk5_universe_all (ticker text, trade_date date, broker text, investor_type text,
        market_board text, bv numeric, sv numeric, bl numeric, sl numeric, gap boolean) ON COMMIT PRESERVE ROWS''')
    db.execute('''CREATE TEMP TABLE hist_universe (ticker text, trade_date date, investor_type text, market_board text,
        bv numeric, sv numeric, bl numeric, sl numeric, gap boolean) ON COMMIT PRESERVE ROWS''')


READ = '''WITH r AS MATERIALIZED (
    SELECT "Date", "Symbol", "Broker", "Investor Type", "Market Board", "Buy Value", "Sell Value", "Buy Lots",
           "Sell Lots", buy_freq, sell_freq, SUM("Buy Value") OVER w <> SUM("Sell Value") OVER w AS gap,
           "Symbol" IN (SELECT u."Ticker" FROM public."IDX_Stock_Universe" u WHERE u."Security Type" <> 'index') AS in_universe
    FROM public."IDX_Broker_Summary"
    WHERE "Date" >= %(lo)s AND "Date" < %(hi)s
      AND "Symbol" IN (SELECT symbol FROM entity_member WHERE ticker = ANY(%(read)s::text[]))
    WINDOW w AS (PARTITION BY "Date", "Symbol", "Market Board")),
 j AS MATERIALIZED (
    SELECT r.*, m.ticker FROM r JOIN entity_member m ON m.symbol = r."Symbol" AND r."Date" >= m.valid_from
      AND r."Date" < m.valid_to WHERE m.ticker = ANY(%(read)s::text[])),
 d AS MATERIALIZED (
    SELECT "Date" AS trade_date, ticker, "Broker"::text AS broker, "Market Board"::text AS market_board,
           "Investor Type"::text AS investor_type, SUM("Buy Value") AS bv, SUM("Sell Value") AS sv,
           SUM("Buy Value" - "Sell Value") AS nv, SUM("Buy Lots") AS bl, SUM("Sell Lots") AS sl,
           SUM("Buy Lots" - "Sell Lots") AS nl, SUM(buy_freq)::bigint AS bf, SUM(sell_freq)::bigint AS sf,
           bool_or(gap) AS gap, COUNT(*) AS n, COUNT(buy_freq) AS nb, COUNT(sell_freq) AS ns
    FROM j GROUP BY 1, 2, 3, 4, 5),
 detail AS (
    INSERT INTO bulk5_all (trade_date, ticker, broker, market_board, investor_type, buy_value, sell_value, net_value,
           buy_lots, sell_lots, net_lots, buy_freq, sell_freq, source_balance_gap, calculated_at, frequency_source_rows,
           buy_freq_known_rows, sell_freq_known_rows, buy_freq_missing_rows, sell_freq_missing_rows)
    SELECT trade_date, ticker, broker, market_board, investor_type, bv, sv, nv, bl, sl, nl, bf, sf, gap,
           statement_timestamp(), n, nb, ns, n - nb, n - ns
    FROM d WHERE ticker = ANY(%(detail)s::text[]) RETURNING 1),
 detail_universe AS (
    INSERT INTO bulk5_universe_all SELECT ticker, "Date", "Broker", "Investor Type", "Market Board", SUM("Buy Value"),
           SUM("Sell Value"), SUM("Buy Lots"), SUM("Sell Lots"), bool_or(gap)
    FROM j WHERE in_universe AND ticker = ANY(%(detail)s::text[]) GROUP BY 1, 2, 3, 4, 5 RETURNING 1),
 collapsed_universe AS (
    INSERT INTO hist_universe SELECT ticker, "Date", "Investor Type", "Market Board", SUM("Buy Value"), SUM("Sell Value"),
           SUM("Buy Lots"), SUM("Sell Lots"), bool_or(gap)
    FROM j WHERE in_universe AND ticker = ANY(%(collapse)s::text[]) GROUP BY 1, 2, 3, 4 RETURNING 1)
INSERT INTO hist6 (trade_date, ticker, broker, market_board, investor_type, buy_value, sell_value, net_value, buy_lots,
       sell_lots, net_lots, buy_freq, sell_freq, source_balance_gap, calculated_at, frequency_source_rows,
       buy_freq_known_rows, sell_freq_known_rows, buy_freq_missing_rows, sell_freq_missing_rows, strict_buy_freq,
       strict_sell_freq)
SELECT trade_date, ticker, '*', market_board, investor_type, SUM(bv), SUM(sv), SUM(nv), SUM(bl), SUM(sl), SUM(nl),
       SUM(bf)::bigint, SUM(sf)::bigint, bool_or(gap), statement_timestamp(), SUM(n), SUM(nb), SUM(ns), SUM(n - nb),
       SUM(n - ns), SUM(CASE WHEN nb = n THEN bf END)::bigint, SUM(CASE WHEN ns = n THEN sf END)::bigint
FROM d WHERE ticker = ANY(%(collapse)s::text[]) GROUP BY trade_date, ticker, market_board, investor_type'''

# Feature 05 (stock) of the universe members of the entities, by broker / by board and investor type: the cross-check
CHECK_DETAIL = f'''WITH a AS (
    SELECT m.ticker, f.trade_date, f.broker, f.investor_type, f.market_board, SUM(f.buy_value) AS bv,
           SUM(f.sell_value) AS sv, SUM(f.buy_lots) AS bl, SUM(f.sell_lots) AS sl, bool_or(f.source_balance_gap) AS gap
    FROM public.{F05} f JOIN entity_member m ON m.symbol = f.ticker AND f.trade_date >= m.valid_from
      AND f.trade_date < m.valid_to AND m.ticker = ANY(%(t)s::text[])
    WHERE f.trade_date >= %(lo)s AND f.trade_date < %(hi)s
      AND f.ticker IN (SELECT u."Ticker" FROM public."IDX_Stock_Universe" u WHERE u."Security Type" <> 'index')
    GROUP BY 1, 2, 3, 4, 5),
 c AS (SELECT * FROM bulk5_universe_all WHERE trade_date >= %(lo)s AND trade_date < %(hi)s)
SELECT count(*) AS n FROM ((SELECT * FROM a EXCEPT SELECT * FROM c) UNION ALL (SELECT * FROM c EXCEPT SELECT * FROM a)) x'''
CHECK_COLLAPSED = f'''WITH a AS (
    SELECT m.ticker, f.trade_date, f.investor_type, f.market_board, SUM(f.buy_value) AS bv, SUM(f.sell_value) AS sv,
           SUM(f.buy_lots) AS bl, SUM(f.sell_lots) AS sl, bool_or(f.source_balance_gap) AS gap
    FROM public.{F05} f JOIN entity_member m ON m.symbol = f.ticker AND f.trade_date >= m.valid_from
      AND f.trade_date < m.valid_to AND m.ticker = ANY(%(t)s::text[])
    WHERE f.trade_date >= %(lo)s AND f.trade_date < %(hi)s
      AND f.ticker IN (SELECT u."Ticker" FROM public."IDX_Stock_Universe" u WHERE u."Security Type" <> 'index')
    GROUP BY 1, 2, 3, 4),
 c AS (SELECT * FROM hist_universe WHERE trade_date >= %(lo)s AND trade_date < %(hi)s AND ticker = ANY(%(t)s::text[]))
SELECT count(*) AS n FROM ((SELECT * FROM a EXCEPT SELECT * FROM c) UNION ALL (SELECT * FROM c EXCEPT SELECT * FROM a)) x'''


def read_months(db, first, last, detail, collapse, window_first):
    """One pass over IDX_Broker_Summary [first, last]: collapsed rows (hist6) for `collapse` entities every month, broker
    rows (bulk5_all) for `detail` entities from window_first. Each month is cross-checked before the next."""
    read = sorted(set(detail) | set(collapse))
    for lo, hi in b.month_ranges(first, last):
        started = time.monotonic()
        months_detail = detail if hi > window_first else []
        if not months_detail and not collapse:
            continue
        args = {'lo': lo, 'hi': hi, 'read': sorted(set(months_detail) | set(collapse)), 'detail': months_detail,
                'collapse': list(collapse)}
        db.execute(READ, args)
        bad = 0
        if months_detail:
            bad += db.execute(CHECK_DETAIL, {'t': months_detail, 'lo': lo, 'hi': hi}).fetchone()['n']
        if collapse:
            bad += db.execute(CHECK_COLLAPSED, {'t': list(collapse), 'lo': lo, 'hi': hi}).fetchone()['n']
        if bad:
            raise RuntimeError(f'members raw/Feature 05 mismatch {lo}: {bad} keys (entities {read})')
        emit('raw_month_staged', start=lo, detail_entities=len(months_detail), collapsed_entities=len(collapse),
             seconds=round(time.monotonic() - started, 2))
    db.execute('CREATE INDEX IF NOT EXISTS bulk5_all_ticker ON bulk5_all (ticker, trade_date)')
    db.execute('CREATE INDEX IF NOT EXISTS hist6_ticker ON hist6 (ticker, trade_date)')
    db.execute('ANALYZE bulk5_all')
    db.execute('ANALYZE hist6')


def drop_staged(db):
    for name in STAGED:
        db.execute(sql.SQL('DROP TABLE IF EXISTS pg_temp.{}').format(sql.Identifier(name)))


F06_INDEX = '"Feature_06_Foreign_Domestic_INDEX"'


def continuation_start(db, ticker, from_date):
    """The MIN_SESSIONS-th session of the entity before from_date (hist6): Feature 06 of a continuing entity is staged
    from it, so refresh_feature_06's own range start (312 sessions before from_date) is exactly this date."""
    r = db.execute('''SELECT count(*) AS n, min(d) AS s0 FROM (SELECT DISTINCT trade_date AS d FROM hist6
        WHERE ticker = %s AND trade_date < %s ORDER BY d DESC LIMIT %s) x''', (ticker, from_date, MIN_SESSIONS)).fetchone()
    if r['n'] < MIN_SESSIONS:
        raise RuntimeError(f'{ticker}: {r["n"]} sessions before {from_date}, {MIN_SESSIONS} needed')
    return r['s0']


SEED_ANCHOR = f'''INSERT INTO calc6 (trade_date, ticker, market_board, foreign_buy_1d, foreign_sell_1d, foreign_net_1d,
      domestic_buy_1d, domestic_sell_1d, domestic_net_1d, foreign_cumulative_net, domestic_cumulative_net,
      source_balance_gap)
    WITH last AS (SELECT DISTINCT ON (market_board) market_board, foreign_cumulative_net AS c_f,
           domestic_cumulative_net AS c_d FROM public.{F06_INDEX} WHERE ticker = %(t)s AND trade_date < %(f)s
           ORDER BY market_board, trade_date DESC),
         win AS (SELECT market_board, SUM(net_value) FILTER (WHERE investor_type = 'Foreign') AS n_f,
           SUM(net_value) FILTER (WHERE investor_type = 'Domestic') AS n_d FROM collapsed6
           WHERE trade_date >= %(s0)s AND trade_date < %(f)s GROUP BY market_board)
    SELECT %(s0)s::date - 1, %(t)s, l.market_board, 0, 0, 0, 0, 0, 0, l.c_f - coalesce(w.n_f, 0),
           l.c_d - coalesce(w.n_d, 0), false
    FROM last l LEFT JOIN win w USING (market_board)'''


def seed_anchors(db, ticker, s0, from_date):
    """Feature 06 of a continuing entity: its stored rows start at rows_from, so the anchor refresh_feature_06 reads
    (the last row before its range start) is derived: per board the stored cumulative net of the last row before
    from_date minus the daily nets from s0 to from_date (exact numeric), as a row the day before s0 that is never
    written. The stored rows from s0 are copied too (the accepted sample compares them)."""
    db.execute(SEED_ANCHOR, {'t': ticker, 'f': from_date, 's0': s0})
    temp = {r['attname'] for r in db.execute("""SELECT attname FROM pg_attribute WHERE attrelid = 'pg_temp.calc6'::regclass
        AND attnum > 0 AND NOT attisdropped""")}
    common = sql.SQL(',').join(sql.Identifier(c) for c in b.cols(db, 'Feature_06_Foreign_Domestic_INDEX') if c in temp)
    db.execute(sql.SQL('INSERT INTO calc6 ({}) SELECT {} FROM public.{} WHERE ticker=%s AND trade_date>=%s AND trade_date<%s').format(
        common, common, sql.Identifier('Feature_06_Foreign_Domestic_INDEX')), (ticker, s0, from_date))


def stage_entity(db, e, window_first, from_date, mode, broker_first, history_first, warm_from=None):
    """The per-entity session tables in the names the IHSG stages read, then the features and their checks.
    broker_first: the first broker date; history_first: where hist6 starts in this run. warm_from (UD580): the rows of
    bulk5_all and hist6 before it are stored rows (Feature_05_..._INDEX without coverage counts, index_stage.collapsed),
    from it on they were read from raw in this run."""
    ticker = e['ticker']
    drop_staged(db)
    db.execute(f'CREATE TEMP TABLE bulk5 (LIKE public.{F05} INCLUDING ALL) ON COMMIT PRESERVE ROWS')
    db.execute('ALTER TABLE bulk5 ' + ','.join(f'ADD COLUMN {c} bigint NOT NULL DEFAULT 0' for c in b.COVER))
    names = sql.SQL(',').join(map(sql.Identifier, DETAIL_COLS))
    db.execute(sql.SQL('INSERT INTO bulk5 ({}) SELECT {} FROM bulk5_all WHERE ticker=%s AND trade_date>=%s').format(
        names, names), (ticker, window_first))
    db.execute('ANALYZE bulk5')
    db.execute('''CREATE TEMP TABLE index_market_calendar ON COMMIT PRESERVE ROWS AS
        SELECT DISTINCT trade_date AS date FROM bulk5''')
    db.execute('CREATE UNIQUE INDEX ON index_market_calendar(date)')
    before = db.execute('SELECT count(*) AS n FROM index_market_calendar WHERE date < %s', (from_date,)).fetchone()['n']
    if before < MIN_SESSIONS:
        raise RuntimeError(f'{ticker}: {before} sessions before {from_date} in the window, {MIN_SESSIONS} needed')
    consistent = db.execute('''WITH d AS (SELECT trade_date, market_board, investor_type, SUM(buy_value) bv, SUM(sell_value) sv,
          SUM(net_value) nv, SUM(buy_lots) bl, SUM(sell_lots) sl, SUM(net_lots) nl, SUM(buy_freq) bf, SUM(sell_freq) sf,
          bool_or(source_balance_gap) g, SUM(frequency_source_rows) n, SUM(buy_freq_known_rows) nb, SUM(sell_freq_known_rows) ns,
          SUM(CASE WHEN buy_freq_known_rows = frequency_source_rows THEN buy_freq END) xb,
          SUM(CASE WHEN sell_freq_known_rows = frequency_source_rows THEN sell_freq END) xs
          FROM bulk5 WHERE trade_date >= %s GROUP BY 1, 2, 3),
        c AS (SELECT trade_date, market_board, investor_type, buy_value, sell_value, net_value, buy_lots, sell_lots, net_lots,
          buy_freq::numeric, sell_freq::numeric, source_balance_gap, frequency_source_rows::numeric, buy_freq_known_rows::numeric,
          sell_freq_known_rows::numeric, strict_buy_freq::numeric, strict_sell_freq::numeric FROM hist6
          WHERE ticker = %s AND trade_date >= %s)
        SELECT count(*) AS n FROM ((SELECT * FROM d EXCEPT SELECT * FROM c) UNION ALL (SELECT * FROM c EXCEPT SELECT * FROM d)) x''',
                            (warm_from or window_first, ticker, warm_from or window_first)).fetchone()['n']
    if consistent:
        raise RuntimeError(f'{ticker}: broker rows and collapsed rows differ on {consistent} keys in the window')
    if warm_from is not None:
        # the stored warmup: the stored broker rows summed over brokers must be the stored collapsed rows (the coverage
        # counts are only in the collapsed rows)
        differing = b.warmup_differences(db, ticker, 'hist6', window_first, warm_from)
        if differing:
            raise RuntimeError(f'{ticker}: stored broker rows and index_stage.collapsed differ on {len(differing)} '
                               f'warmup dates (first {differing[0]}); INDEX_FULL=1 stages from raw')
    b.create_stages(db)
    # Feature 06 from the collapsed rows: the whole history (first fill), or from continuation_start with derived
    # anchors (continuation). A continuing entity with a board traded in the window but never stored (its cumulative
    # before rows_from is not in the stored rows) is recomputed from the first broker date instead.
    anchored = s0 = None
    if mode == 'continue':
        s0 = continuation_start(db, ticker, from_date)
        missing = [r['market_board'] for r in db.execute(f'''SELECT DISTINCT market_board FROM hist6 WHERE ticker = %s
            AND trade_date >= %s AND market_board NOT IN (SELECT DISTINCT market_board FROM public.{F06_INDEX}
            WHERE ticker = %s AND trade_date < %s)''', (ticker, s0, ticker, from_date))]
        if missing and warm_from is not None:
            raise NeedsRaw(f'boards traded in the window without a stored Feature 06 row: {missing}')
        if missing:
            emit('feature6_full_history', ticker=ticker, boards_without_stored_rows=missing)
            if history_first > broker_first:
                read_months(db, broker_first, history_first - timedelta(days=1), [], [ticker], history_first)
            s0 = None
        else:
            anchored = from_date
    db.execute('CREATE TEMP TABLE collapsed6 ON COMMIT PRESERVE ROWS AS SELECT * FROM hist6 WHERE ticker=%s AND trade_date>=%s',
               (ticker, s0 or broker_first))
    db.execute('ANALYZE collapsed6')
    if anchored:
        seed_anchors(db, ticker, s0, from_date)
    started = time.monotonic()
    # Feature 02/03 from the accepted sample (the last stored session before the from date) or, for a first fill, the
    # from date; the independent checks sample from there (UD581)
    sample = db.execute('SELECT max(date) AS d FROM index_market_calendar WHERE date<%s', (from_date,)).fetchone()['d']
    start = (sample if mode == 'continue' else from_date) if b.NEW_PATH else None  # off: every staged date, as before
    b.stage2(db, ticker, whole=True, start=start)
    f2 = round(time.monotonic() - started, 1)
    freq = b.stage6(db, ticker, anchored, s0, collapsed='collapsed6', seed=False)
    price_rows = len(b.stage_prices(db, ticker)) if e['has_price'] else 0
    b.validate2(db, start)
    b.validate3(db, start)
    b.validate6(db, freq, anchored, s0)
    if mode == 'continue':
        b.compare_sample(db, ticker, sample, {1, 2, 3, 4, 5, 6} if e['has_price'] else {2, 3, 5, 6})
    if not b.NEW_PATH:
        pass
    elif warm_from is not None:
        b.record_stage(db, ticker, 'hist6', warm_from, from_date)
    elif mode == 'continue':
        skip = b.stored_broker_differences(db, ticker, max(window_first, e['rows_from']), from_date)  # nothing is stored before rows_from
        if skip:
            emit('stored_rows_differ_from_raw', ticker=ticker, dates=len(skip), first=skip[0], last=skip[-1])
        b.record_stage(db, ticker, 'hist6', max(window_first, e['rows_from']), from_date, skip)
    else:
        b.record_stage(db, ticker, 'hist6', from_date, from_date)
    staged = {f: db.execute(sql.SQL('SELECT count(*) AS n FROM {} WHERE {}>=%s').format(
        sql.Identifier('calc' + str(f)), sql.Identifier('date' if f in (1, 2, 3) else 'trade_date')), (from_date,)).fetchone()['n']
        for f in features_of(e)}
    emit('entity_validated', ticker=ticker, mode=mode, from_date=from_date, window_first=window_first,
         sessions_before=before, price_rows=price_rows, rows_to_write=staged, f02_seconds=f2,
         seconds=round(time.monotonic() - started, 1))
    return staged


def features_of(e):
    return (1, 2, 3, 4, 5, 6) if e['has_price'] else (2, 3, 5, 6)


def market_window_start(db, before, sessions=b.WARMUP_SESSIONS):
    """The sessions-th broker date before `before` (IDX_Broker_Summary, the market calendar), one index probe per date;
    None with fewer dates."""
    r = db.execute('''WITH RECURSIVE s(d, n) AS (
          SELECT max("Date"), 1 FROM public."IDX_Broker_Summary" WHERE "Date" < %s
          UNION ALL
          SELECT (SELECT max("Date") FROM public."IDX_Broker_Summary" WHERE "Date" < s.d), n + 1 FROM s
          WHERE s.d IS NOT NULL AND n < %s)
        SELECT count(d) AS n, min(d) AS w FROM s''', (before, sessions)).fetchone()
    return r['w'] if r['n'] == sessions else None


def market_window(db, before, sessions=b.WARMUP_SESSIONS):
    """The sessions broker dates before `before` in order (market_window_start's dates), or None with fewer."""
    rows = [r['d'] for r in db.execute('''WITH RECURSIVE s(d, n) AS (
          SELECT max("Date"), 1 FROM public."IDX_Broker_Summary" WHERE "Date" < %s
          UNION ALL
          SELECT (SELECT max("Date") FROM public."IDX_Broker_Summary" WHERE "Date" < s.d), n + 1 FROM s
          WHERE s.d IS NOT NULL AND n < %s)
        SELECT d FROM s WHERE d IS NOT NULL ORDER BY d''', (before, sessions))]
    return rows if len(rows) == sessions else None


# UD580: member periods of one entity recorded (or closed) after some date of the entity was staged, that change who is
# a member on a date before the from date for a symbol with raw rows on that date. The periods are stage_members' (a
# list's first members and a stock's first universe row also hold before their record). A new period changes
# [its start, its end); a closed one changes the dates from its end. A date staged after the record already has it.
MEMBER_CHANGED = '''WITH base AS (SELECT min(member_mark) AS m FROM index_stage.staged_date WHERE ticker = %(t)s),
  lists AS (
    SELECT h."Ticker" AS symbol, h.pit_valid_from AS f, coalesce(h.pit_valid_to, 'infinity'::date) AS t,
           h.recorded_from, h.recorded_to,
           h.pit_valid_from = min(h.pit_valid_from) FILTER (WHERE h.pit_valid_to IS NULL OR h.pit_valid_from < h.pit_valid_to)
             OVER (PARTITION BY h.list_key) AS first
    FROM public."Stock_List_Member_History" h JOIN public."Feature_Index_Entity" e ON e.list_key = h.list_key
    WHERE e.ticker = %(t)s AND e.member_source = 'STOCK_LIST'),
  universe AS (
    SELECT h."Ticker" AS symbol, h."Sector" AS sector, h."Security Type" AS kind, h.pit_valid_from AS f,
           coalesce(h.pit_valid_to, 'infinity'::date) AS t, h.recorded_from, h.recorded_to,
           h.pit_valid_from = min(h.pit_valid_from) FILTER (WHERE h.pit_valid_to IS NULL OR h.pit_valid_from < h.pit_valid_to)
             OVER (PARTITION BY h."Ticker") AS first
    FROM public."IDX_Stock_Universe_History" h),
  periods AS (
    SELECT symbol, CASE WHEN first THEN '-infinity'::date ELSE f END AS f, t, recorded_from, recorded_to FROM lists
    UNION ALL
    SELECT u.symbol, CASE WHEN u.first THEN '-infinity'::date ELSE u.f END, u.t, u.recorded_from, u.recorded_to
    FROM universe u JOIN public."Feature_Index_Entity" e ON e.sector = u.sector AND u.kind = 'stock'
    WHERE e.ticker = %(t)s AND e.member_source = 'UNIVERSE_SECTOR'),
  changed AS (
    SELECT p.symbol, p.f AS lo, p.t AS hi, p.recorded_from AS at, 'recorded' AS what FROM periods p, base
    WHERE p.recorded_from > base.m
    UNION ALL
    SELECT p.symbol, p.t, 'infinity'::date, p.recorded_to, 'closed' FROM periods p, base
    WHERE p.recorded_to > base.m AND NOT p.recorded_from > base.m)
SELECT c.symbol, c.what, c.at, x.d AS date FROM changed c CROSS JOIN LATERAL (
    SELECT r."Date" AS d FROM public."IDX_Broker_Summary" r
    LEFT JOIN index_stage.staged_date s ON s.ticker = %(t)s AND s.trade_date = r."Date"
    WHERE r."Symbol" = c.symbol AND r."Date" >= c.lo AND r."Date" < least(c.hi, %(f)s::date)
      AND (s.member_mark IS NULL OR s.member_mark < c.at)
    ORDER BY r."Date" LIMIT 1) x
ORDER BY x.d LIMIT 5'''


def member_changes(db, ticker, from_date):
    """Rows of MEMBER_CHANGED for one entity (at most five examples); empty when its member history before from_date is
    what its stored rows were computed with."""
    return db.execute(MEMBER_CHANGED, {'t': ticker, 'f': from_date}).fetchall()


def plan_warm(db, e):
    """Where a continuing entity takes its warmup from (UD580); sets warm, reason, window_first and may move from_date
    back (a warmup date changed in raw) or turn the entity into a first fill (its member history changed)."""
    e.update(warm='raw', reason='first fill', replace=False, window_first=None)
    if e['mode'] != 'continue':
        return e
    changed = member_changes(db, e['ticker'], e['from_date'])
    if changed:
        e.update(mode='first', from_date=e['rows_from'], replace=True,
                 reason='member history changed after its dates were staged: ' + ', '.join(
                     f"{c['symbol']} {c['what']} {c['at']:%Y-%m-%d} (raw rows on {c['date']})" for c in changed))
        return e
    staged, now = b.stage_state(db, e['ticker'])
    r = b.resolve_warm(e['from_date'], lambda f: market_window(db, f), staged, now, floor=e['rows_from'])
    window = market_window(db, r['from_date']) if r['warm'] == 'stored' else None
    e.update(warm=r['warm'], reason=r['reason'], from_date=r['from_date'], moved=r['moved'],
             window_first=window[0] if window else None)
    return e


def plan(db, ents, until=None, since=None):
    """Per entity its mode and first date written; the common warmup window and the broker range. since: recompute a
    continuing entity from that date (raw rows of older dates changed), never before its rows_from."""
    bounds = db.execute('SELECT MIN("Date") AS first, MAX("Date") AS last FROM public."IDX_Broker_Summary"').fetchone()
    last = min(bounds['last'], until) if until else bounds['last']
    for e in ents:
        # the least advanced of its feature tables: a run stopped between two tables (a restart, a failure) leaves one
        # behind, and the next run recomputes from there (writes are idempotent upserts); a table without any row of
        # the entity means a first fill
        ends = []
        for f in features_of(e):
            dc = 'date' if f in (1, 2, 3) else 'trade_date'
            ends.append(db.execute(sql.SQL('SELECT max({}) AS d FROM public.{} WHERE ticker=%s').format(
                sql.Identifier(dc), sql.Identifier(b.BASE[f] + '_INDEX')), (e['ticker'],)).fetchone()['d'])
        newest = None if None in ends else min(ends)
        e['newest'] = newest
        e['mode'] = 'continue' if newest else 'first'
        nxt = newest + timedelta(days=1) if newest else None
        e['from_date'] = max(min(since, nxt) if since else nxt, e['rows_from']) if newest else e['rows_from']
    start = min(e['from_date'] for e in ents)
    window_first = market_window_start(db, start)
    if window_first is None:
        raise RuntimeError(f'fewer than {b.WARMUP_SESSIONS} broker dates before {start}')
    todo = [e for e in ents if e['from_date'] <= last]
    return {'first': bounds['first'], 'last': last, 'window_first': window_first, 'entities': todo,
            'up_to_date': [e['ticker'] for e in ents if e['from_date'] > last]}


def plan_warmups(db, ents, full=False):
    """plan_warm for every entity, also those with nothing new (a changed warmup date or member history gives them
    work); with INDEX_FULL=1 (full) or without index_stage every entity stays on the raw path, as before UD580."""
    staging = not full and b.has_stage(db)
    for e in ents:
        e.update(warm='raw', reason='INDEX_FULL=1' if full else 'index_stage is not installed' if b.NEW_PATH else 'INDEX_STAGE_MODE is not ON', replace=False)
        if staging:
            plan_warm(db, e)
    return ents


def open_connection():
    """A worker's own session, with the settings the round gives the main one (work_mem 64 MB each)."""
    c = psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, autocommit=True,
                        application_name='index-entities-worker')
    for setting in SESSION:
        c.execute(setting)
    return c


def lock(db, ticker, wait=0.0):
    """The entity's advisory lock on this session. wait: seconds to keep trying (the main session takes an entity back
    from a worker whose session may still be closing)."""
    deadline = time.monotonic() + wait
    while not db.execute('SELECT pg_try_advisory_lock(hashtextextended(%s,0)) AS ok', ('index-bulk:' + ticker,)).fetchone()['ok']:
        if time.monotonic() >= deadline:
            raise RuntimeError(f'Another INDEX writer is active for {ticker}')
        time.sleep(0.2)


def unlock(db, ticker):
    db.execute('SELECT pg_advisory_unlock(hashtextextended(%s,0))', ('index-bulk:' + ticker,))


def stage_stored(e, p, apply, snapshot, connect, check=None):
    """One entity with a stored warmup, on its own connection: its lock, its session tables, the stored rows of
    [window_first, from date), raw rows from the from date, the features and checks, then the writes."""
    ticker, from_date, window_first = e['ticker'], e['from_date'], e['window_first']
    with connect() as w:
        lock(w, ticker)
        try:
            return stage_stored_locked(w, e, p, apply, snapshot, check)
        finally:
            if not w.closed and not w.broken:
                unlock(w, ticker)


def stage_stored_locked(w, e, p, apply, snapshot, check=None):
    """stage_stored's work on the worker's session, which holds the entity's lock."""
    ticker, from_date, window_first = e['ticker'], e['from_date'], e['window_first']
    with w.transaction():
        w.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
        b.snapshot_stamps(w)
        # the plan again in the snapshot the rows are read in: a write since the plan sends the entity to the raw path
        again = plan_warm(w, dict(e, mode='continue'))
        if (again['warm'], again['from_date'], again['window_first']) != ('stored', from_date, window_first):
            raise NeedsRaw('the plan changed before staging: ' + again['reason'])
        stage_members(w, [ticker])
        create_read_tables(w)
        names = sql.SQL(',').join(map(sql.Identifier, b.cols(w, b.BASE[5])))
        brokers = w.execute(sql.SQL('INSERT INTO bulk5_all ({}) SELECT {} FROM public.{} WHERE ticker=%s AND trade_date>=%s AND trade_date<%s').format(
            names, names, sql.Identifier(b.BASE[5] + '_INDEX')), (ticker, window_first, from_date)).rowcount
        collapsed = b.load_collapsed(w, 'hist6', ticker, window_first, from_date)
        emit('warmup_from_stored_rows', ticker=ticker, first=window_first, before=from_date, broker_rows=brokers,
             collapsed_rows=collapsed)
        read_months(w, from_date, p['last'], [ticker], [ticker], window_first)
        staged = stage_entity(w, e, window_first, from_date, 'continue', p['first'], window_first, warm_from=from_date)
    if check is not None:  # SHADOW: the dry run's rows against the public rows, on this session
        return check(w, e)
    if apply:
        b.apply_chunks(w, ticker, snapshot, from_date=from_date, features=features_of(e), all_features=True, catalog=False)
    return staged if apply else {}


def run_stored(group, p, apply, snapshot, connections, connect, check=None, results=None):
    """The entities with a stored warmup over `connections` sessions. Returns (written, entities for the raw path); an
    error stops the entities not started yet and is raised when the running ones have ended. check, results (SHADOW):
    each entity's comparison goes into results and an error is recorded there with its entity instead of raised."""
    written, needs_raw, errors, stop = ({} if results is None else results), [], [], threading.Event()

    def one(e):
        if stop.is_set():
            return
        try:
            written[e['ticker']] = stage_stored(e, p, apply, snapshot, connect, check)
        except NeedsRaw as reason:
            emit('stored_warmup_refused', ticker=e['ticker'], reason=str(reason))
            e.update(warm='raw', reason=str(reason))
            needs_raw.append(e)
        except Exception as exc:  # noqa: BLE001 - reported with its entity, raised below
            if check is not None:
                written[e['ticker']] = {'error': f'{type(exc).__name__}: {exc}'}
                emit('entity_shadow_failed', ticker=e['ticker'], error=f'{type(exc).__name__}: {exc}'[:500])
                return
            stop.set()
            errors.append((e['ticker'], exc))
            emit('entity_failed', ticker=e['ticker'], error=f'{type(exc).__name__}: {exc}'[:500])

    with ThreadPoolExecutor(max_workers=max(1, min(connections, len(group)))) as pool:
        list(pool.map(one, group))
    if errors:
        ticker, exc = errors[0]
        raise RuntimeError(f'{len(errors)} of {len(group)} entities failed (first {ticker}: {exc})') from exc
    return written, needs_raw


def raw_groups(raw):
    """The entities staged from raw, in groups that share one read (run_raw reads the same months for all it is given):
    the continuing ones first, then the first fills. A first fill reads from the first broker date (Feature 06's
    cumulative nets) and, by broker, from its rows_from; in one group with it every continuing entity was read that far
    back too, and the round of 2026-12-27 read 2016-2026 for 76 entities because one had a new member (ERRORS M1468)."""
    todo = sorted(raw, key=lambda e: e['ticker'])
    groups = [[e for e in todo if e['mode'] != 'first'], [e for e in todo if e['mode'] == 'first']]
    return [g for g in groups if g]


def run_raw(db, todo, p, apply, batch, snapshot, check=None, results=None):
    """Entities staged from raw, on the main connection: one read of IDX_Broker_Summary per month for a batch (the first
    batch's read also collapses every entity), as before UD580. Records what it staged in index_stage. check, results
    (SHADOW): a dry run whose rows are compared per entity; an entity's error is recorded in results, not raised."""
    window_first = market_window_start(db, min(e['from_date'] for e in todo))
    if window_first is None:
        raise RuntimeError(f'fewer than {b.WARMUP_SESSIONS} broker dates before {min(e["from_date"] for e in todo)}')
    stage_members(db, [e['ticker'] for e in todo])
    first_fill = [e['ticker'] for e in todo if e['mode'] == 'first']
    history_first = p['first'] if first_fill else window_first
    written = {} if results is None else results
    batches = [todo[i:i + batch] for i in range(0, len(todo), batch)]
    for k, group in enumerate(batches):
        with db.transaction():
            db.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
            create_read_tables(db) if k == 0 else db.execute('TRUNCATE bulk5_all, bulk5_universe_all')
            if k == 0 and b.has_stage(db):
                b.snapshot_stamps(db)  # the stamps of the snapshot hist6 is read in (later batches must agree with it)
            names = [e['ticker'] for e in group]
            # the first batch's pass reads every month and fills hist6 for all entities; later batches read the window
            read_months(db, history_first if k == 0 else window_first, p['last'], names,
                        [e['ticker'] for e in todo] if k == 0 else [], window_first)
        for e in group:
            if check is not None:
                try:
                    with db.transaction():
                        db.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
                        stage_entity(db, e, window_first, e['from_date'], e['mode'], p['first'], history_first)
                    written[e['ticker']] = check(db, e)
                except Exception as exc:  # noqa: BLE001 - SHADOW: recorded with its entity
                    written[e['ticker']] = {'error': f'{type(exc).__name__}: {exc}'}
                    emit('entity_shadow_failed', ticker=e['ticker'], error=f'{type(exc).__name__}: {exc}'[:500])
                continue
            with db.transaction():
                db.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
                staged = stage_entity(db, e, window_first, e['from_date'], e['mode'], p['first'], history_first)
            if apply:
                b.apply_chunks(db, e['ticker'], snapshot, from_date=e['from_date'], features=features_of(e),
                               all_features=True, catalog=False, replace=ALLOW_REPLACE and e.get('replace', False))
            written[e['ticker']] = staged if apply else {}
    return written, window_first


def shadow_entities(db, plans, p, batch, connections, connect):
    """INDEX_STAGE_MODE=SHADOW, after the old path wrote the entities of `plans` (each with the mode and from date it
    was written with): the new path as a dry run for the same entities, each compared with the public rows
    (backfill_index_features.shadow_check). Entities whose warmup is stored run on the worker sessions, the others in
    the raw batches on this one. Nothing public is written; an error is recorded with its entity, never raised."""
    started, results = time.monotonic(), {}
    try:
        b.set_new_path(True)
        ents = [dict(e) for e in plans]
        plan_warmups(db, ents, False)

        def check(session, e):
            return b.shadow_check(session, e['ticker'], e['from_date'], features_of(e), all_features=True, warm=e['warm'],
                                  moved=bool(e.get('moved')), replace=e.get('replace', False))

        stored = [e for e in ents if e['warm'] == 'stored']
        raw = [e for e in ents if e['warm'] != 'stored']
        if stored:
            for e in stored:  # each worker takes the entity's lock on its own session
                unlock(db, e['ticker'])
            done, back = run_stored(stored, p, False, None, connections, connect, check=check, results=results)
            for e in stored:
                lock(db, e['ticker'], wait=15)
            raw += back
        for group in raw_groups(raw):
            run_raw(db, group, p, False, batch, None, check=check, results=results)
    except Exception as exc:  # noqa: BLE001 - the public rows are the old path's: reported, not raised
        for e in plans:
            results.setdefault(e['ticker'], {'error': f'{type(exc).__name__}: {exc}'})
    finally:
        b.set_new_path(False)
    report = b.shadow_summary(results, time.monotonic() - started)
    emit('index_shadow', **report)
    return report


def run(db, tickers=None, apply=False, batch=10, until=None, since=None, snapshot=None, connections=None, connect=None,
        full=None, mode=None):
    """connections: sessions for the entities with a stored warmup (INDEX_ENTITY_CONNECTIONS, default 2); connect: how a
    worker opens its session (open_connection); full: every entity from raw (INDEX_FULL=1); mode: INDEX_STAGE_MODE
    (backfill_index_features: OFF the path before B3, SHADOW that path and then the new one as a compared dry run, ON
    the new path)."""
    snapshot = snapshot or uuid.uuid4()
    mode = b.stage_mode(mode)
    full = os.environ.get('INDEX_FULL') == '1' if full is None else full
    connections = connections or int(os.environ.get('INDEX_ENTITY_CONNECTIONS', '2'))
    connect = connect or open_connection
    b.set_new_path(mode == 'ON')
    ents = load_entities(db, tickers)
    for e in ents:
        lock(db, e['ticker'])
    p = plan(db, ents, until, since)
    plan_warmups(db, ents, full)
    todo = [e for e in ents if e['from_date'] <= p['last']]
    # with ALLOW_REPLACE off an entity whose re-stage would remove stored rows is not written
    refused = [e for e in todo if e.get('replace') and not ALLOW_REPLACE]
    todo = [e for e in todo if e not in refused]
    emit('plan', broker_first=p['first'], last=p['last'], window_first=p['window_first'], entities=len(todo),
         up_to_date=[e['ticker'] for e in ents if e['from_date'] > p['last']],
         modes={e['ticker']: [e['mode'], e['from_date']] for e in todo}, apply=apply,
         warm={e['ticker']: [e['warm'], e['reason']] for e in todo}, connections=connections, stage_mode=mode,
         refused={e['ticker']: e['reason'] for e in refused})
    result = {'entities': len(todo), 'written': {}, 'stage_mode': mode}
    if todo:
        plans = [dict(e) for e in todo]  # as planned, before the run: what SHADOW repeats
        stored = [e for e in todo if e['warm'] == 'stored']
        raw = [e for e in todo if e['warm'] != 'stored']
        written, window_first, back = {}, p['window_first'], []
        if stored:
            for e in stored:  # each worker takes the entity's lock on its own session
                unlock(db, e['ticker'])
            done, back = run_stored(stored, p, apply, snapshot, connections, connect)
            written.update(done)
            for e in back:
                lock(db, e['ticker'], wait=15)
            raw += back
            if not raw:
                window_first = min(e['window_first'] for e in stored)
        for group in raw_groups(raw):
            done, first = run_raw(db, group, p, apply, batch, snapshot)
            window_first = min(window_first, first)
            written.update(done)
        emit('complete', committed=apply, entities=len(todo), snapshot_id=snapshot, stored_warmup=len(stored) - len(back),
             raw=len(raw))
        result.update(written=written, window_first=window_first, last=p['last'], warm={e['ticker']: e['warm'] for e in todo})
        if mode == 'SHADOW' and apply:
            result['shadow'] = shadow_entities(db, plans, p, batch, connections, connect)
    if refused:
        raise RuntimeError('member history changed for ' + ', '.join(e['ticker'] for e in refused) + ': the full re-stage '
                           "would remove stored rows, which ALLOW_REPLACE does not permit (UD580); the other entities were "
                           'written. ' + '; '.join(f"{e['ticker']}: {e['reason']}" for e in refused)[:600])
    return result


def main():
    a = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    a.add_argument('--tickers', help='comma separated; default every entity but IHSG')
    a.add_argument('--batch', type=int, default=10, help='entities read by broker at a time (temporary table size)')
    a.add_argument('--until', type=date.fromisoformat, help='last broker date read (default the newest)')
    a.add_argument('--since', type=date.fromisoformat, help='recompute continuing entities from this date')
    a.add_argument('--apply', action='store_true', help='write; default a dry run')
    a.add_argument('--connections', type=int, help='sessions for entities with a stored warmup (default INDEX_ENTITY_CONNECTIONS or 2)')
    a.add_argument('--full', action='store_true', help='every entity from raw rows (as INDEX_FULL=1)')
    args = a.parse_args()
    tickers = [t.strip().upper() for t in args.tickers.split(',')] if args.tickers else None
    with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, autocommit=True,
                         application_name='index-entities-backfill') as db:
        for setting in SESSION:
            db.execute(setting)
        run(db, tickers, args.apply, args.batch, args.until, args.since, connections=args.connections,
            full=True if args.full else None)  # INDEX_STAGE_MODE decides the path (default OFF)


if __name__ == '__main__':
    main()
