"""EXEC-TERMINAL-API: publish display files for the subscriber terminal (verification/terminal_api/DESIGN.md 2.2-2.3).

Reads the market tables through terminal_publisher_login (read-only) and writes gzip JSON files to the private bucket
terminal-display. Browsers download them through presigned URLs issued by terminal-api.

Modes (TERMINAL_PUBLISH_MODE, or the first argument):
  daily         price: every ticker-year whose source stamp changed; broker: the ticker-years of trading dates newer
                than the published data_through, or rewritten by a broker round finished since the last run (ERRORS M1473).
                Reference files are refreshed. Run after the price cron. Every mode
                that publishes deletes, TERMINAL_DELETE_AFTER_SECONDS (600) after its state.json, the files its
                publication stopped naming (delete_replaced). The scheduled run at TERMINAL_SWEEP_WIB (07:30) then runs
                the full cleanup (collect_garbage, ERRORS M250, M301), the safety net for what a crashed or stopped run
                left.
  cleanup       the full cleanup alone (no database, no publication).
  backfill      every ticker-year of the window (initial load or a schema change).
  broker-range  TERMINAL_FROM, TERMINAL_TO [, TERMINAL_TICKERS=A,B]: republish broker files after a manual
                refresh_feature_05 of that range (the same arguments).
  An index (IHSG) reads its broker rows from Feature_05_..._INDEX (EXEC-IHSG-FLOW, BROKER_TABLES); daily follows that
  table's own date (state.json broker_index_through), and the first daily run without it publishes every index year.
  events        only the event files of tickers whose idx_event_annotation rows changed.
  logos         every ticker's logo (EXEC-TERMINAL-LOGO); `daily` also refreshes them when the index is > 7 days old.
  packs         every ticker's packs (EXEC-TERMINAL-SPEED); the other modes keep the packs of the tickers they touch.
  intraday      every ticker's intraday files (EXEC-INTRADAY-FEATURES C1; initial load, TERMINAL_TICKERS to limit it);
                `daily` and `backfill` publish them too: daily only the series of intraday_publish_change rows written
                since its last run (C7.4 A), backfill every series. intraday and backfill also rebuild every
                `intraday-{tf}` xsection file (EXEC-MULTI-TIMEFRAME F1), daily the ones whose data changed
                (intraday_xsection_plan). Their first build reads about 200,000 pages of the four intraday partitions
                (1.6 GB, about 5.3 M rows): a large read (AGENTS.md, Postgres memory after large updates).
  fixed_income  every bond's files (EXEC-FI-TERMINAL; initial load): `daily` publishes the bond years whose stamp changed
                and `backfill` every year, as for the prices.
  broker-days   every broker day file of the window (EXEC-SCREENER-FLOW-CANDLES P4: the first fill, a repair;
                publish_broker_days): every broker date from broker_pnl.SESSIONS_FROM (2025-01-02, EXEC-BROKER-PNL BP-SVC).
                A large read (about 440 dates and 10.8 M rows at the end of 2026): run scripts/restart_postgres.py after it
                (AGENTS.md, Postgres memory after large updates).
  radar         EXEC-RADAR R5: rebuild the Radar files (radar.py) whatever their stamp; daily and backfill rebuild them when
                the stamp changed (verification/radar/FILES.md).
  overview      EXEC-OVERVIEW: rebuild every Market Overview file (overview.py) whatever its stamp, counting the stocks
                above EMA50/EMA200 of every series date again (a large read of Feature 04); daily and backfill rebuild
                them when the stamp changed, carrying what did not change (OVERVIEW_FORMULAS.md).
  watchlist     EXEC-WATCHLIST: rebuild the Watchlist's daily file (watchlist.py) whatever its stamp; daily and backfill
                rebuild it when its content changed (WATCHLIST_FORMULAS.md). One date of each source: not a large read.
  corp_actions  EXEC-CORP-ACTION: rebuild the Corporate Actions file (corp_actions.py) whatever its stamp; daily, backfill and
                events rebuild it when its stamp (its content) changed (CORP_ACTION_FORMULAS.md).
  sector        EXEC-SECTOR-ANALYSIS: rebuild every Sector Analysis file (sector.py) whatever its stamp, reading every
                series date's stock closes and counting every stock's sessions in status back over Feature 04 (a large
                read); daily and backfill rebuild them when the stamp changed, carrying what did not change
                (SECTOR_FORMULAS.md).
  broker_pnl    EXEC-BROKER-PNL: refresh the Feature_09_Broker_* tables (public.refresh_feature_09 with the run's broker
                basis decisions, run_basis) and rebuild every Broker P&L file (broker_pnl.py) whatever its stamp; daily and
                backfill do it when the stamp's main part changed (the broker date, a round, the window's prices, the basis;
                BROKER_PNL_FORMULAS.md), and rebuild broker_pnl-returns alone when only newer closes did (UD129). The
                refresh reads the newest YTD/6M window of Feature 05: a large read (AGENTS.md, Postgres memory).
  leaderboard   EXEC-LEADERBOARD: rebuild every Leaderboard file (leaderboard.py) whatever its stamp; daily and backfill
                rebuild them when the stamp changed. Either reads every non-regular date of its window again (312 broker
                dates of Feature 05, no carry, option B) through the partial index of migration 20261207_001 (an
                index-only scan of about 81,000 rows a year); without that index, 20 dates per statement through the
                trade_date index (about 6.7 M rows; LEADERBOARD_FORMULAS.md).
  edge_algo     FUTURE_PLAN EDGE-ALGO-FLOW (edge_algo.py): the full build of refresh_edge_algo for every common stock (or
                TERMINAL_TICKERS) in batches of edge_algo.FULL_BATCH, each its own transaction, then every stock's EDGE algo
                file. A large job (about 47 M Feature 05 rows read; AGENTS.md "Postgres memory after large updates": run it
                as a declared job, the cache drop after). daily refreshes the new sessions (and a stock whose price history
                or corporate actions changed from the changed date), broker-range the range's stocks from TERMINAL_FROM,
                backfill writes every built stock's file again; nothing before migration 20261215_100 is applied.
  trade_flow    EXEC-TRADE-FLOW-IND (trade_flow.py): every stock's trade flow files (dataset `trade_flow`, one a year, from
                public."IDX_Stock_Flow_Daily") and the Screener's `tradeflow` and `tradeflow-long` files, whatever their stamp (the first fill,
                a repair: about 0.9 M rows, 7,000 files); daily writes the ticker-years whose stamp changed, backfill
                every one. Nothing is published before migration 20261224_100 is applied and the publisher's role can
                read the table (state.json `trade_flow_through` stays null: the indicators that read it say so).
  verify        compare every published file with SQL (row count, sums, first and last date); prints mismatches.
The cross-sectional files (below) are rebuilt by the modes in XSECTION_REBUILT_BY: daily, backfill and packs rebuild
`price` and `actions`, events rebuilds `actions`; every other mode carries the previous index entries forward. The broker
day files (`broker-YYYY-MM-DD`, EXEC-SCREENER-FLOW-CANDLES P4) are maintained by BROKER_DAYS_MAINTAINED_BY (daily: the new
dates, the dates of a finished broker round, and on the sweep run the dates whose stamp changed; backfill and
broker-days: every window date); every other mode carries their entries forward unchanged. The intraday files
(`intraday-{tf}`, EXEC-MULTI-TIMEFRAME F1) are rebuilt by INTRADAY_XSECTION_REBUILT_BY (backfill and intraday: every
timeframe; daily: a timeframe without a file, whose object is missing, whose series this run republishes or whose stamp
changed); every other mode carries their entries and state.json `intraday` forward.

Start (EXEC-PUBLISH-FLOW, user go 2026-11-05: "kalau cron selesai, dia trigger ke publisher"): a loader that finished
writing changed data notifies telegram-monitor after its commit; telegram-monitor records public.terminal_publish_signal
and presses Run Now on this service. A daily run takes RUN_LOCK (one run at a time), waits while a loader still writes
(WRITE_LOCK, a RUNNING broker round), and runs once more when a newer signal arrived during it. The scheduled run is the
07:30 WIB safety run; it writes nothing that is already published (only changed stamps are written, under content keys).

Schedule (T7, user 2026-10-26; EXEC-PUBLISH-FLOW S4: 07:30 only once the trigger is proven live):
TERMINAL_RUN_TIMES_WIB and the service's Railway cronSchedule =
cron_for(those times) ("0,30 0,1,12 * * *": the run times and, CHECK_AFTER_MINUTES later, the check times). A tick that
is not a run time does not publish (should_run): it checks that the last run time's publication came out
(check_publication) and exits. A Railway service with a cronSchedule does not run when deployed: for a manual run clear
the cronSchedule, upload a NEW deployment (`railway up`; a `railway redeploy` keeps the old deployment's cron and does
not run, ERRORS M229) and set the cronSchedule back after the run.

Alerts (EXEC-PUBLISHER-SPEED, user go 2026-10-29; ERRORS M303): through telegram-monitor's /notify (source
Terminal_Publisher_Health), one message per kind and run time: a run that fails (`failed`), a run still going after
TERMINAL_RUN_ALERT_MINUTES (`slow`), a run that published without an xsection or reference file (`partial`), and a run
time whose publication a check tick does not find (`missing`; the same message id as `failed`, so one of the two).

Speed (EXEC-PUBLISHER-SPEED, ERRORS M301): the bucket is in `sin` and the publisher in `sfo` with the database; a bucket
request takes about 0.55 s, so the manifests are read and every object is put by TERMINAL_BUCKET_THREADS threads
(Uploads), with a barrier (Uploads.wait) before the manifests and before state.json. Database statements stay on one
connection, in order.
Price and broker are published from their first stored year (broker: T8, user 2026-10-26).

Objects (all under v1/; <sha> is the sha256 of the object's gzip bytes, ERRORS M250):
  price/{ticker}/{year}.<sha>.json.gz    columns d,o,h,l,c,v (v null for an index without volume)
  broker/{ticker}/{year}.<sha>.json.gz   columns d,b,i,m,bv,sv,bl,sl,bf,sf (bf, sf: buy and sell transactions,
                                   EXEC-TERMINAL-FLOW-IND); gap = [[date, board], ...] (ERRORS M157)
  events/{ticker}/all.<sha>.json.gz      corporate actions and insider transactions of idx_event_annotation, all dates
                                   (one file per ticker, file id "all"); republished when the ticker's rows change.
                                   EXEC-BACKTEST-REVAMP P9: a ticker with price-affecting actions also carries
                                   `basis` (broker_basis: per action its broker basis factor and status, and a broker
                                   step row where the lots change basis before the ex date, check C1207 B01; read by the
                                   Backtest worker; the Terminal reads `columns` only), republished when a decision
                                   changes; the daily run reports the recent actions that need attention to
                                   telegram-monitor (Broker_Basis_Report, notify_basis; UPDATE_TABLE.md part C)
  manifest/{ticker}.json           per dataset: data_through and, per year, key, sha256, bytes, rows, first, last, stamp
  algo/{ticker}/recent|older.<sha>.json.gz   FUTURE_PLAN EDGE-ALGO-FLOW (edge_algo.py): the stock's EDGE algo picks,
                                   members and sessions in two parts (recent: from 1 January of the year before the newest
                                   session; older: before it), named in the manifest's `algo` {rule, through, from, status,
                                   parts}; terminal-api answers them to POST /bundle {"algo": true}
  ref/tickers.json.gz, ref/brokers.json.gz (code, name, type, classification), state.json
  logo/{ticker}.png|svg            the ticker's logo: Stockbit's PNG, else TradingView's SVG (scanner `logoid`)
  ref/logos.json.gz                columns ticker, file, sha256, source, fetched_at (tickers without a logo are absent)
  ref/{name}.<sha16>.json.gz       EXEC-MU-RUNTIME T5 (user chose option A, 2026-10-28): the same bytes as each fixed-key
                                   reference file above, under a content key in the xsection form; state.json `refs` =
                                   {name: {key, sha256, bytes, rows}} is their index (index_refs). The fixed keys are
                                   still written, unchanged, for the readers that open them by name
  pack/{ticker}/price.<sha>.json.gz      every price year in one file (the chart's only download)
  pack/{ticker}/broker-archive.<sha>.json.gz   broker rows of every year before the last two (the last two stay yearly)
  intraday/{ticker}/{tf}-archive.<sha>.json.gz, intraday/{ticker}/{tf}-<period>.<sha>.json.gz
                                   EXEC-INTRADAY-FEATURES C1 (user 2026-11-01): the bars of price_stock_idx_intraday per
                                   ticker and timeframe, columns t (bar open, epoch seconds UTC),o,h,l,c,v; the current
                                   period (a month or a year, intraday_period) and one archive of every bar before it. On
                                   an ordinary day only the current period is written again. Listed in the manifest's
                                   `intraday` {tf: {files: {archive, current}, first, last, rows, bars_per_year,
                                   timezone, utc_offset_seconds, period, current}}
  yield/{bond}/{year}.<sha>.json.gz, price/{bond}/{year}.<sha>.json.gz, pack/{bond}/yield|price.<sha>.json.gz
                                   EXEC-FI-TERMINAL (user 2026-11-01): a government bond's yield and price rows of
                                   Price_Fixed_Income, columns d,o,h,l,c,v (v null), each on its own dates; its manifest
                                   says kind fixed_income and the instrument (name, country, units per metric)
  ref/fixed_income.json.gz         every bond: ticker, name, country, units and first/last date per metric
  xsection/{name}.<sha16>.json.gz  cross-sectional files for the screener-worker (EXEC-SCREENER, P1 a, user
                                   2026-10-28): `price` (every published ticker's final daily rows from its first year,
                                   one columnar file; each ticker's slice equals its price pack) and `actions` (the
                                   corporate actions on their ex dates: share-count changes and cash dividends). <sha16>
                                   is the first 16 hex of the sha256 (the form terminal-api accepts); state.json
                                   `xsection` = {name: {key, sha256, bytes, rows, as_of}} is their manifest.
                                   `broker-YYYY-MM-DD` (EXEC-SCREENER-FLOW-CANDLES P4, user 2026-11-07): the stock rows of
                                   Feature 05 on one trade date, one file per broker date from BROKER_DAYS_FROM (EXEC-
                                   BROKER-PNL BP-SVC: the broker-pnl-worker reads them all, the screener-worker the newest
                                   BROKER_DAY_SESSIONS; verification/screener/P4_BROKER_DAYS.md); state.json
                                   `broker_days_checked_at`, `broker_files_checked_at`, `broker_day_stamps`, `intraday_off` and `daily_off` are the publisher's own (terminal-api
                                   does not serve them).
                                   `intraday-{tf}` (EXEC-MULTI-TIMEFRAME F1, user go 2026-12-07; UD176 A): one per intraday
                                   timeframe with bars per year, the newest INTRADAY_XSECTION_BARS bars of every published
                                   ticker, columns t,ts,o,h,l,c,v, with `tickers` [{t, first, last, rows, last_session,
                                   daily_last_session, lagging}] and `sessions` {incomplete, before_depth}
                                   (intraday_xsection_doc); state.json `intraday` = {tf: {through, bars_per_year}} names
                                   the published ones (terminal-api serves it on /state); `intraday_xsection_stamps` is
                                   the publisher's own
  radar/{name}.<sha16>.json.gz     EXEC-RADAR R5 (user go 2026-11-14): the Radar's files (radar.py: radar-meta,
                                   radar-days, radar-board-YYYY-MM-DD, radar-f-<filter>), indexed in state.json `radar`
                                   (radar_entries; terminal-api serves the index to the EDGE gateway only, never on /state)
  overview/{name}.<sha16>.json.gz  EXEC-OVERVIEW (user go 2026-11-15): the Market Overview's files (overview.py:
                                   overview-meta, overview-series, overview-day-YYYY-MM-DD), indexed in state.json
                                   `overview`; `overview_carry` (publisher-private) holds what the next run reuses
  watchlist/{name}.<sha16>.json.gz EXEC-WATCHLIST (user go 2026-11-16): the Watchlist's daily file (watchlist.py:
                                   watchlist-stocks), indexed in state.json `watchlist`
  corp_actions/{name}.<sha16>.json.gz  EXEC-CORP-ACTION (user go 2026-11-30): the Corporate Actions files (corp_actions.py:
                                   corp_actions-events, its parts -recent and -older), indexed in state.json `corp_actions`
  sector/{name}.<sha16>.json.gz    EXEC-SECTOR-ANALYSIS (user go 2026-11-26): the Sector Analysis files (sector.py:
                                   sector-meta, sector-series, sector-day-YYYY-MM-DD, sector-stocks-<index>), indexed in
                                   state.json `sector`; `sector_carry` (publisher-private) holds what the next run reuses
  broker_pnl/{name}.<sha16>.json.gz  EXEC-BROKER-PNL (user go 2026-12-05): the Broker P&L files (broker_pnl.py: -meta,
                                   -stocks-<period>, -sides-<period>, -returns), indexed in state.json `broker_pnl`;
                                   `broker_pnl_carry` holds the basis rows read per events file and the stamp's main part
  leaderboard/{name}.<sha16>.json.gz  EXEC-LEADERBOARD (user go 2026-12-07): the Leaderboard files (leaderboard.py:
                                   leaderboard-day, leaderboard-investor, leaderboard-nonreg, leaderboard-nonreg-recent),
                                   indexed in state.json `leaderboard`;
                                   `leaderboard_carry` holds the basis rows read per events file and the stamp's main part
  volatile/volatile-levels.<sha16>.json.gz  UD664 (user go 2026-12-26): the bars of EDGE Volatile's Market temperature
                                   (volatile.py), computed from the rows of the `price` xsection file in the runs that build
                                   it (daily, backfill, packs), indexed in state.json `volatile`; read by edge-bff alone
EXEC-TERMINAL-SPEED (user 2026-10-26): a ticker is five objects for the page instead of 21 (ERRORS M240: the bucket's
cost is per object, ~0.8 s each, HTTP/1.1); the packs are listed in manifest `packs` with their sha256.
Data files are written before the manifest that names them, and the xsection and content-keyed reference files before
the state.json that indexes them, so a reader never sees a manifest or an index pointing at a file that is not there
yet. A changed data file, pack, xsection or content-keyed reference file is a new object (its key carries its sha256)
and an object is never written again with other bytes, so the bytes a manifest or index that terminal-api still serves
names stay readable during a run (ERRORS M250, user 2026-10-27; content_key, store). Files written before content keys
keep their fixed key until their bytes change. After its state.json a run waits until no reader can still use the
previous publication's files, then deletes the ones its publication stopped naming (delete_replaced, by name, without
a listing); once a day the full cleanup (collect_garbage) takes what a crashed or stopped run left. Manifests, the fixed-key
reference files, logos and state.json keep fixed keys: readers open them by name and they are never deleted. A failed xsection or content-keyed reference
file keeps its previous index entry, the rest of the run (the Terminal's and the Backtest's files, state.json) goes
on, and the run exits 3. The universe and the changes are derived from the database at run time; no ticker list is
coded.
"""
import datetime as dt
import gzip
import hashlib
import json
import math
import os
import re
import statistics
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from zoneinfo import ZoneInfo

import psycopg

import edge_algo
import overview
import watchlist
import radar
import sector
import corp_actions
import broker_pnl
import leaderboard
import price_scale
import trade_flow
import volatile

SCHEMA_VERSION = 1
PREFIX = 'v1'
PRICE_SQL = ('SELECT date::text, open::float8, high::float8, low::float8, close::float8, volume::float8 '
             'FROM public."Price_Stock_Indonesia_IDX" '
             "WHERE ticker = %s AND timeframe = 'Daily' AND is_final AND date BETWEEN %s AND %s ORDER BY date")
# EXEC-TERMINAL-FLOW-IND (user go 2026-10-30): buy_freq and sell_freq (transactions; NULL only for symbols that are not
# four letters, which are not published: DATABASE_CHANGELOG 2026-10-22, sample check 2026-10-30) after source_balance_gap
# EXEC-IHSG-FLOW (user go 2026-11-03): an index's broker rows are the market aggregate of its own table, the same
# columns (Feature_05_..._INDEX: every declared source symbol summed per broker, investor type and board; filled when
# the INDEX tables are refreshed, UPDATE_TABLE.md, not by the daily routing). A stock reads Feature 05 as before.
BROKER_TABLES = {'stock': 'Feature_05_Foreign_Domestic_Broker_Detail',
                 'index': 'Feature_05_Foreign_Domestic_Broker_Detail_INDEX'}


def broker_sql(typ='stock'):
    return ('SELECT trade_date::text, broker, investor_type, market_board, buy_value::float8, sell_value::float8, '
            'buy_lots::float8, sell_lots::float8, source_balance_gap, buy_freq, sell_freq '
            f'FROM public."{BROKER_TABLES[typ]}" '
            'WHERE ticker = %s AND trade_date BETWEEN %s AND %s '
            'ORDER BY trade_date, broker, investor_type, market_board')


BROKER_SQL = broker_sql('stock')
PRICE_STAMPS_SQL = ('SELECT ticker, extract(year FROM date)::int, count(*), max(date)::text, '
                    "coalesce(max(ingestion_time)::text, ''), sum(close)::text "
                    'FROM public."Price_Stock_Indonesia_IDX" '
                    "WHERE timeframe = 'Daily' AND is_final AND date >= %s GROUP BY 1, 2")
EVENTS_SQL = ('SELECT annotation_date::text, annotation_date_role, event_family, event_type, action, holder_name, '
              'holder_role, broker_code, instrument_code, shares_change::float8, pct_after::float8, '
              'pct_change::float8, pct_quality_flag, price::float8, is_estimated_price, value_idr::float8, data_origin, '
              # corporate-action terms live only in source_payload (ERRORS M223); EXEC-CORP-ACTION (UD89 "C sajalah untuk
              # terminal", 2026-11-30): no figure is derived from a close any more, so the closes are not read
              'e.source_payload '
              'FROM public.idx_event_annotation e '
              'WHERE e.ticker = %s ORDER BY e.annotation_date, e.event_key')
EVENT_COLUMNS = ['d', 'role', 'family', 'type', 'action', 'holder', 'holder_role', 'broker', 'instrument',
                 'shares_change', 'pct_after', 'pct_change', 'pct_flag', 'price', 'price_estimated', 'value', 'origin',
                 'title', 'detail']
# EXEC-TERMINAL-T7-T10 T9: bumping the events format re-stamps every ticker, so the next run republishes all files
# (3: EXEC-BACKTEST-REVAMP P9, the basis block)
# (4: EXEC-PRICE-DISTORTION, re-check 2026-11-25: the basis `price` side by price_check_side from the closes either side
# of the ex date, so every events file is measured again and republished with it, the older actions included; a
# large update, AGENTS.md "Postgres memory after large updates")
# (5: EXEC-CORP-ACTION, the user 2026-11-30, UD89 "C sajalah untuk terminal" (ERRORS M583): the event detail drops its three
# rows derived from a stored close (a dividend's yield, a split's price after, a tender's premium), which divided an
# amount of the action's own day by a split-adjusted close; every events file is published again once, a large update)
EVENTS_FORMAT = 5
# EXEC-EVENTS-STAMP (the user 2026-11-26: "ok untuk celah 4 masukan exec", "Jalankan mitigasi 4 sekarang"): the stamp
# also carries a digest of every column an events file or a broker basis reads, so a row whose content changes without
# a new row, date or load time (an edit made outside the Stockbit round's full refresh) republishes its ticker's file and
# measures its basis again; the load metadata (ingestion_time, source_fetched_at) is left out of the digest. Measured on
# dev 2026-11-26: 124,380 rows, 1.26 s (the stamp without it 0.10 s)
EVENT_STAMPS_SQL = ('SELECT ticker, count(*), max(annotation_date)::text, max(ingestion_time)::text, '
                    "md5(string_agg(md5(ROW(event_key, annotation_date, annotation_date_role, event_family, event_type, "
                    'action, holder_name, holder_role, broker_code, instrument_code, shares_change, pct_after, pct_change, '
                    'pct_quality_flag, price, is_estimated_price, value_idr, data_origin, cum_date, ex_date, ratio_old, '
                    "ratio_new, amount_per_share, currency, source_payload)::text), '' ORDER BY event_key)) "
                    'FROM public.idx_event_annotation GROUP BY ticker')

# EXEC-BACKTEST-REVAMP P9 (option A; user 2026-11-16 "A dulu", then "opsi A"; ERRORS M450, M458 item 2): the broker
# basis of each price-affecting corporate action, in the events file as a block of its own (`basis`; the Terminal reads
# only `columns`, so it is unaffected). The published prices carry an action's adjustment once TradingView's history of
# the ticker is (re)loaded after it; the broker lots (Feature 05, from Stockbit) carry splits and bonus shares but not
# rights issues (verification/backtest/basis: 98 of 107 rights issues below the market show the jump of their terms).
# Per action, measured on the Regular board's broker VWAP against the close of the sessions within BASIS_WINDOW_DAYS of
# the ex date (the same rows the broker files hold):
#   terms       the jump of VWAP / close across the ex date equals the action's terms factor (BASIS_TOLERANCE) and is
#               nearer to it than to 1: the prices carry the action, the broker lots do not; the Backtest multiplies the
#               lots before it by `factor`
#   same        the jump is 1 (within BASIS_TOLERANCE, and nearer to 1 than to the terms factor): both sources on one
#               basis (factor 1). Stage C2 (lens 1 F7): before, an action whose terms factor was within BASIS_TOLERANCE
#               of 1 was never `terms` (45 rights issues and 6 bonus shares of 3.6-5 % carry their jump), so the broker
#               prices before it stayed up to 4 % off; the nearer reading now decides
#   pending     the window after the ex date is not complete yet (factor 1 until then)
#   unresolved  too few broker sessions, a jump that matches neither, or an action without an ex date (Stage C2, lens 1
#               F8: keyed on its annotation date, never measured; factor 1; the Backtest masks across it)
# Stage C2, user 2026-11-16 "A" (ERRORS M459 items 1, 9): an action is decided once, when its window of
# BASIS_WINDOW_DAYS after the ex date is complete (`decided`, ex + BASIS_WINDOW_DAYS); before that it is pending. Its status
# reads the sessions of its own window only: a rights issue's terms in the VWAP form (the traded price of the last session
# before ex), never the price factors of later actions, so a later action never changes an earlier decision. The exact
# factor (the published close through the later actions' factors, terms_factor `later`) is only the scale of the lots
# before ex, part of the adjusted history (K4 a). The Backtest treats an action as undecided on every bar before
# `decided`, whatever this file says, so no value on day t reads a decision made after t.
# `price` says whether the published close carries the action (adjusted: smooth across the ex date) or not (raw: the
# close jumps by the terms factor, the history was not reloaded, ERRORS D22); null when the factor is too small to tell.
# (the price-affecting types are PRICE_ACTION_TYPES, defined with the xsection actions below)
BASIS_WINDOW_DAYS, BASIS_MIN_SESSIONS, BASIS_TOLERANCE, BASIS_PRICE_MIN = 21, 3, 0.04, 0.10
# an action this recent is measured again on every daily run (its sessions after the ex date are still arriving) and
# reported while it needs attention (unresolved, or a close not reloaded; a pending one waits for its window)
BASIS_RECENT_DAYS = 60
# ERRORS M668 (user 2026-12-11: "60 bar, gabung saja dengan pesan telegram Basis harga lawan data broker"): the open price
# breaks idx-price-cron finds (its stored daily closes against TradingView's last 60 bars), listed in the same report
SCALE_BREAK_SQL = ("SELECT ticker, ratio, old_through, first_seen FROM public.price_scale_break "
                   "WHERE timeframe = 'D' AND resolved_on IS NULL ORDER BY ticker")
BASIS_SOURCE, BASIS_REPORT_MAX = 'Broker_Basis_Report', 30          # telegram-monitor's source; items per message
# Check C1207 (finding C1207-B01, 2026-12-07; ERRORS M450, the re-downloaded range): the session on which the broker lots
# change basis is read from the data, not assumed to be the ex date. Stockbit restates splits and bonus shares in every
# row it serves after the action, so a broker range downloaded again after the action is on the new basis while the rows
# before it stay on the old one: PBSA (split 1:2, ex 2026-10-14) has its Regular VWAP / close at 1.97-2.03 on every
# session to 2026-08-31 and 0.98-1.01 from 2026-09-01, 30 sessions before the ex date, so the window of the ex date saw
# one basis (`same`) and the rows before 2026-09-01 were never put on the price basis (the Leaderboard's Nego premium
# +107 %, Broker P&L's costs and lots, the Backtest's broker prices). broker_step finds the step for an action whose
# factor a single session shows (|log factor| at least log(1 + BASIS_PRICE_MIN)) among the types Stockbit restates
# (BASIS_STEP_TYPES; a rights issue is never restated): the session that best splits the sessions from the previous
# action's ex date (at most BASIS_STEP_DAYS before the ex date) through `decided` into the old basis before it and the
# new basis from it, measured as the window rule measures an ex date. A step found before the ex date becomes a row of
# its own, keyed on that session (`ex` the step, status terms, the action's factor and `decided`, `step_of` the action's
# ex date), and the action's own row reads `same` (one basis across its ex date): every reader of the basis applies a
# terms row's factor to the dates before its `ex`, so each puts the lots before the step on the price basis without a
# change, and a reader that matches the rows with the actions by (ex, type) never meets the step row (its `ex` is no ex
# date; action_basis_column and verify leave it out by `step_of`). Measured on dev 2026-12-07 over every split, reverse
# split and bonus share since 2021 (ratios 500 days back): PBSA 2026-10-14 is the only one with a step away from its ex
# date (verification/broker_basis_step/README.md).
BASIS_STEP_TYPES = ('STOCK_SPLIT', 'REVERSE_SPLIT', 'BONUS_SHARE', 'STOCK_DIVIDEND')
BASIS_STEP_DAYS, BASIS_STEP_SHARE = 730, 0.8
BASIS_COLUMNS = ['ex', 'type', 'factor', 'status', 'price', 'terms', 'observed', 'pre', 'post', 'decided', 'step_of']
BASIS_TICKERS_SQL = ("SELECT ticker, max(coalesce(ex_date, annotation_date))::text FROM public.idx_event_annotation "
                     "WHERE event_family = 'CORPORATE_ACTION' AND event_type = ANY(%s) GROUP BY ticker")
BASIS_ACTIONS_SQL = ('SELECT coalesce(ex_date, annotation_date)::text, event_type, ratio_old::float8, ratio_new::float8, '
                     'amount_per_share::float8, ex_date IS NULL FROM public.idx_event_annotation WHERE ticker = %s '
                     "AND event_family = 'CORPORATE_ACTION' AND event_type = ANY(%s) "
                     'ORDER BY coalesce(ex_date, annotation_date), event_key')
# EXEC-PRICE-DISTORTION (re-check 2026-11-25, finding C): the published closes either side of an ex date, however far
# apart (a suspension), as the Screener's pricecheck.ts reads them: the last final daily close before it and the first on
# or after it (two primary-key walks)
BASIS_SIDES_SQL = ('SELECT (SELECT close::float8 FROM public."Price_Stock_Indonesia_IDX" WHERE ticker = %s AND timeframe = \'Daily\' '
                   'AND is_final AND date < %s ORDER BY date DESC LIMIT 1), (SELECT close::float8 FROM public."Price_Stock_Indonesia_IDX" '
                   'WHERE ticker = %s AND timeframe = \'Daily\' AND is_final AND date >= %s ORDER BY date LIMIT 1)')
# EXEC-BROKER-PNL: the tickers with a price action whose ex date (annotation date without one) is in a range
BASIS_SINCE_SQL = ("SELECT DISTINCT ticker FROM public.idx_event_annotation WHERE event_family = 'CORPORATE_ACTION' "
                   'AND event_type = ANY(%s) AND coalesce(ex_date, annotation_date) BETWEEN %s AND %s')
# The Regular board's broker VWAP and the final daily bar of each broker session of one ticker from lo to hi (parameters
# ticker, lo, hi). Check C1207 (B01): the range is read through the primary key (ticker, trade_date, ...) by a row
# comparison; the plain `ticker = %s AND trade_date BETWEEN` form was planned on the trade_date index with the ticker as a
# filter, which reads every stock's rows of each date (dev 2026-12-07: estimated cost 62,800 for PBSA's 42 days; the row
# form BBRI over two years: 43,719 rows, 3,338 buffers, 36 ms). Same sums and division as before.
BASIS_DAYS_SQL = ('SELECT b.d::text, (b.v / nullif(100 * b.l, 0))::float8, p.high::float8, p.low::float8, p.close::float8 '
                  'FROM (VALUES (%s::text, %s::date, %s::date)) AS k(t, lo, hi) '
                  'CROSS JOIN LATERAL (SELECT f.trade_date AS d, sum(f.buy_value) + sum(f.sell_value) AS v, '
                  'sum(f.buy_lots) + sum(f.sell_lots) AS l FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS f '
                  "WHERE (f.ticker, f.trade_date) BETWEEN (k.t, k.lo) AND (k.t, k.hi) AND f.ticker = k.t AND f.market_board = 'Regular' "
                  'GROUP BY f.trade_date) AS b '
                  'JOIN public."Price_Stock_Indonesia_IDX" AS p '
                  "ON p.ticker = k.t AND p.timeframe = 'Daily' AND p.is_final AND p.date = b.d ORDER BY 1")


def terms_factor(typ, old, new, price, cum_close=None, later=1.0, cum_vwap=None):
    """The factor an action's terms give to the ratio of a broker price before it to the published (adjusted) close:
    split and reverse split new/old; bonus share and stock dividend (old + new)/old; rights issue P/TERP with TERP =
    (old P + new X)/(old + new), X the exercise price. The published close of the last session before the ex date is
    TERP on the scale of the prices after every later action, so with `later` (the product of the later actions' price
    factors) the factor is exact: f = ((old + new) A - new X)/(old A), A = cum_close x later (COCO 2026-07-09: 1.7429,
    and no session off its range after it; verification/backtest/basis). When `later` is unknown (None), P is the broker
    VWAP of that session (`cum_vwap`, the traded price, within about 1-3 %). None when a term is missing or not positive."""
    pos = lambda x: isinstance(x, (int, float)) and math.isfinite(x) and x > 0
    if not (pos(old) and pos(new)):
        return None
    if typ in ('STOCK_SPLIT', 'REVERSE_SPLIT'):
        return new / old
    if typ in ('BONUS_SHARE', 'STOCK_DIVIDEND'):
        return (old + new) / old
    if typ != 'RIGHT_ISSUE' or not pos(price):
        return None
    if later is not None and pos(cum_close):
        a = cum_close * later
        f = ((old + new) * a - new * price) / (old * a)
        return f if pos(f) else None
    return cum_vwap * (old + new) / (old * cum_vwap + new * price) if pos(cum_vwap) else None


def price_check_factor(typ, old, new, after, exercise):
    """The action's factor (the price before over the theoretical price after), the Screener's pricecheck.ts termsFactor:
    split and reverse split new/old; bonus share and stock dividend (old + new)/old; a rights issue P/TERP with TERP the
    close of its ex-date session (`after`) and P solved from TERP = (old P + new X)/(old + new), so the factor is the same
    whether the history before is adjusted or not. None when a term is missing."""
    pos = lambda x: isinstance(x, (int, float)) and math.isfinite(x) and x > 0
    if not (pos(old) and pos(new)):
        return None
    if typ in ('STOCK_SPLIT', 'REVERSE_SPLIT'):
        return new / old
    if typ in ('BONUS_SHARE', 'STOCK_DIVIDEND'):
        return (old + new) / old
    if typ != 'RIGHT_ISSUE' or not (pos(after) and pos(exercise)):
        return None
    before = (after * (old + new) - new * exercise) / old
    return before / after if pos(before) else None


def price_check_side(typ, old, new, exercise, before, on_ex):
    """EXEC-PRICE-DISTORTION check 2 (pricecheck.ts verdictOf, the same cases in tests/test_price_check.py): 'raw' when
    the jump from the close before the ex date to the ex date's close is nearer the action's factor than 1 (log terms),
    'adjusted' when nearer 1, None when the action's effect is under BASIS_PRICE_MIN (cannot be told from a session's own
    move) or a term or a close is missing."""
    f = price_check_factor(typ, old, new, on_ex, exercise)
    num = lambda x: isinstance(x, (int, float)) and math.isfinite(x) and x > 0
    if f is None or abs(f - 1) < BASIS_PRICE_MIN or not (num(before) and num(on_ex)):
        return None
    # a rights issue priced above the market (factor below 1) moves no price, raw or adjusted: nobody takes it up, so the
    # session tells nothing (re-check 2026-11-25, finding A: read as adjusted, its factor was carried to the older actions)
    if typ == 'RIGHT_ISSUE' and f < 1:
        return None
    jump = before / on_ex
    return 'raw' if abs(math.log(jump) - math.log(f)) < abs(math.log(jump)) else 'adjusted'


def step_search_from(ex, previous):
    """The first date broker_step reads for an action dated `ex` whose previous price action of the ticker is dated
    `previous` (None: none): that date (the sessions from it on are on its new basis), at most BASIS_STEP_DAYS before ex."""
    floor = (dt.date.fromisoformat(ex) - dt.timedelta(days=BASIS_STEP_DAYS)).isoformat()
    return max(floor, previous) if previous else floor


def broker_step(span, ex, factor):
    """Check C1207 (B01): the session the broker lots change basis on for an action of `factor` (its lot factor, the terms
    of a split, reverse split or bonus share) dated `ex`, from its sessions `span` [(date, vwap, close)] in date order
    (step_search_from through `decided`). Each session's VWAP / close is read against the level of the sessions from the
    ex date (their median, the basis of every row traded after the action: 1 unless a later action's lots are not
    restated) on the old basis (level x factor) or the new one (the level); the step is the session that splits them
    with the least total log distance, the sessions before it read on the old basis and the rest on the new one. A step
    counts when it is before the ex date's first session, at least BASIS_STEP_SHARE of the sessions on each side of it
    (to the ex date) are nearer their own side, and the window rule of the ex date holds at it: BASIS_MIN_SESSIONS
    sessions within BASIS_WINDOW_DAYS on each side and the jump of their medians within BASIS_TOLERANCE of `factor` and
    nearer to it than to 1. -> (the step's date, the observed jump, sessions before, sessions from) or
    None (no step before the ex date: the window rule of the ex date decides alone). A factor under BASIS_PRICE_MIN is
    not read session by session (its jump is within a session's own spread)."""
    num = lambda x: isinstance(x, (int, float)) and math.isfinite(x) and x > 0
    if not num(factor) or abs(math.log(factor)) < math.log1p(BASIS_PRICE_MIN):
        return None
    span = [(d, v, c) for d, v, c in span if num(v) and num(c)]
    at = next((i for i, x in enumerate(span) if x[0] >= ex), len(span))
    after = [v / c for _, v, c in span[at:]]
    if at < BASIS_MIN_SESSIONS or len(after) < BASIS_MIN_SESSIONS:
        return None
    level, lf = math.log(statistics.median(after)), math.log(factor)
    old = [abs(math.log(v / c) - level - lf) for _, v, c in span]
    new = [abs(math.log(v / c) - level) for _, v, c in span]
    # the cost of a step at k (sessions before k old, from k new), k from 0 (none old) to `at` (the ex date): the least
    cost = sum(new)
    best, k = cost, 0
    for i in range(at):
        cost += old[i] - new[i]
        if cost < best:
            best, k = cost, i + 1
    if not 0 < k < at:
        return None
    if (sum(old[i] < new[i] for i in range(k)) < BASIS_STEP_SHARE * k
            or sum(new[i] <= old[i] for i in range(k, at)) < BASIS_STEP_SHARE * (at - k)):
        return None
    step = dt.date.fromisoformat(span[k][0])
    lo = (step - dt.timedelta(days=BASIS_WINDOW_DAYS)).isoformat()
    hi = (step + dt.timedelta(days=BASIS_WINDOW_DAYS)).isoformat()
    pre = [v / c for d, v, c in span[:k] if d >= lo]
    post = [v / c for d, v, c in span[k:] if d <= hi]
    if len(pre) < BASIS_MIN_SESSIONS or len(post) < BASIS_MIN_SESSIONS:
        return None
    observed = statistics.median(pre) / statistics.median(post)
    to_terms = abs(math.log(observed / factor))
    if not (to_terms <= math.log1p(BASIS_TOLERANCE) and to_terms < abs(math.log(observed))):
        return None
    return span[k][0], observed, len(pre), len(post)


def broker_basis(actions, days, through, sides=None):
    """The basis rows (BASIS_COLUMNS) of a ticker's price actions [(ex, type, old, new, price[, no_ex])] (no_ex: the
    action has no ex date and `ex` is its annotation date: unresolved, not measured) from its sessions
    [(date, vwap, high, low, close)] around them (for an action of BASIS_STEP_TYPES from step_search_from on);
    `through` is the last broker date. An action after `through` has no
    broker row it could restate and is left out. The actions are measured newest first, so each rights issue's terms
    factor reads the price factors of the actions after it (terms_factor `later`): an action's price factor is its factor
    when the prices carry it (terms, or same with an adjusted close), 1 when the close was not reloaded (raw), unknown
    otherwise (the older rights issues then take the VWAP form). Check C1207 (B01): a decided action of BASIS_STEP_TYPES
    whose broker lots change basis on a session before its ex date (broker_step) gets a second row keyed on that session
    (status terms, the action's factor and decided date, `step_of` its ex date) and its own row reads `same`."""
    if not through:
        return []
    end = dt.date.fromisoformat(through)
    num = lambda x: isinstance(x, (int, float)) and math.isfinite(x) and x > 0
    rnd = lambda x: None if x is None else float(f'{x:.10g}')
    out, later = [], 1.0
    dated = sorted(a[0] for a in actions)
    for ex, typ, old, new, price, *rest in sorted((a for a in actions if a[0] <= through), key=lambda a: a[0], reverse=True):
        decided = (dt.date.fromisoformat(ex) + dt.timedelta(days=BASIS_WINDOW_DAYS)).isoformat()
        if rest and rest[0]:
            out.append([ex, typ, 1.0, 'unresolved', None, None, None, 0, 0, decided, None])
            later = None                                    # its price factor is unknown: older ones take the VWAP form
            continue
        lo = (dt.date.fromisoformat(ex) - dt.timedelta(days=BASIS_WINDOW_DAYS)).isoformat()
        near = [(d, v, c) for d, v, h, l, c in days if lo <= d <= decided and num(v) and num(c)]
        pre, post = [x for x in near if x[0] < ex], [x for x in near if x[0] >= ex]
        # the decision's terms: its own window only (a rights issue in the VWAP form); the scale's: exact with `later`
        own = terms_factor(typ, old, new, price, None, None, pre[-1][1] if pre else None)
        terms = terms_factor(typ, old, new, price, pre[-1][2] if pre else None, later, pre[-1][1] if pre else None) or own
        status, observed, side = 'unresolved', None, None
        if decided > end.isoformat():
            status = 'pending'                              # the window is not complete: decided once it is (user "A")
        elif len(pre) >= BASIS_MIN_SESSIONS and len(post) >= BASIS_MIN_SESSIONS:
            observed = statistics.median(v / c for _, v, c in pre) / statistics.median(v / c for _, v, c in post)
            to_terms = abs(math.log(observed / own)) if own is not None else math.inf
            if to_terms <= math.log1p(BASIS_TOLERANCE) and to_terms < abs(math.log(observed)):
                status = 'terms'
            elif abs(observed - 1) <= BASIS_TOLERANCE:
                status = 'same'
        # EXEC-PRICE-DISTORTION (ERRORS M560, user 2026-11-24): the close's side from the sessions either side of the ex
        # date, from the ex date on (the 15-session medians read a later fall as the action: VKTR, AHAP, BUVA)
        # the closes either side from the price table when given (`sides`: ex -> (before, on ex), BASIS_SIDES_SQL; the
        # sessions the Screener reads, a suspension included), else the broker-joined sessions of the window
        if sides is not None and ex in sides:
            side = price_check_side(typ, old, new, price, *sides[ex])
        elif pre and post:
            side = price_check_side(typ, old, new, price, pre[-1][2], post[0][2])
        # Check C1207 (B01): the broker lots may change basis on a session before the ex date (a range downloaded again
        # after the action); the sessions from the previous action's ex date on are read, through `decided` only
        step = None
        if status != 'pending' and typ in BASIS_STEP_TYPES:
            first = step_search_from(ex, next((d for d in reversed(dated) if d < ex), None))
            step = broker_step([(d, v, c) for d, v, h, l, c in days if first <= d <= decided], ex, own)
        if step:
            # one basis across the ex date: the sessions before it from the step on against the sessions from it
            pre = [x for x in pre if x[0] >= step[0]]
            observed = (statistics.median(v / c for _, v, c in pre) / statistics.median(v / c for _, v, c in post)
                        if pre and post else None)
            status = 'same'
            out.append([step[0], typ, rnd(terms), 'terms', None, rnd(terms), rnd(step[1]), step[2], step[3], decided, ex])
        factor = terms if status == 'terms' else 1.0
        # the price factor of this action, for the older ones' scale
        carried = terms if status == 'terms' or (status == 'same' and side == 'adjusted') else 1.0 if side == 'raw' else None
        later = None if later is None or carried is None else later * carried
        out.append([ex, typ, rnd(factor), status, side, rnd(terms), rnd(observed), len(pre), len(post), decided, None])
    return sorted(out, key=lambda r: r[0])


def basis_short(rows):
    """The [ex, type, factor, status] form of broker basis rows (BASIS_COLUMNS) that run_basis carries and
    published_basis returns, with `step_of` as a fifth element on a broker step row (check C1207 B01); rows already in
    that form are kept as they are."""
    return [list(r[:4]) + ([of] if (of := basis_step_of(r)) else []) for r in rows]


def basis_step_of(row):
    """A basis row's `step_of` in either form (BASIS_COLUMNS, or basis_short's): the ex date of the action whose broker
    step it is, None on an action's own row (and on every row of a block written before the column)."""
    return row[10] if len(row) > 10 else row[4] if len(row) == 5 else None


def basis_digest(rows):
    """The basis rows' part of the events stamp: a change of a decision (ex, type, factor, status, price) republishes the
    events file. Stage C2 (lens 2 F7): the measured numbers (terms, observed, pre, post) are not in it, so the file is not
    republished each day while sessions after a recent ex date arrive, and a run's data_version stays the same."""
    return hashlib.sha256(json.dumps([r[:5] for r in rows], separators=(',', ':')).encode()).hexdigest()[:16]


def basis_block(rows):
    return {'columns': BASIS_COLUMNS, **columnar(rows, BASIS_COLUMNS),
            'means': {'factor': 'multiply the broker lots of every date before ex by this factor (rupiah unchanged) to put '
                                'broker prices on the basis of the published prices',
                      'status': 'terms (the prices carry the action, the lots do not), same (one basis), pending (its window '
                                'after ex is not complete yet), unresolved (neither: masked across ex)',
                      'decided': 'the date the decision holds from (ex + window_days); a reader treats the action as '
                                 'undecided on every date before it',
                      'price': 'adjusted (the close carries the action) or raw (not reloaded after it); null: too small to tell',
                      'terms': 'the factor of the terms', 'observed': 'median VWAP/close before ex over after',
                      'pre': 'sessions before ex measured', 'post': 'sessions from ex measured',
                      'step_of': 'null on an action\'s own row. On a broker step row, the ex date of the action whose '
                                 'broker lots change basis on another session than its ex date (a range downloaded again '
                                 'after it): `ex` is then that session (the first on the new basis), the row is terms with '
                                 'the action\'s factor and decided date, and the action\'s own row reads same'},
            'rule': {'window_days': BASIS_WINDOW_DAYS, 'min_sessions': BASIS_MIN_SESSIONS, 'tolerance': BASIS_TOLERANCE,
                     'price_min': BASIS_PRICE_MIN, 'step_days': BASIS_STEP_DAYS, 'step_share': BASIS_STEP_SHARE}}
# EXEC-TERMINAL-FRESH (user 2026-10-27): final daily price sessions that have no broker data yet
BEHIND_SQL = ('SELECT count(DISTINCT date) FROM public."Price_Stock_Indonesia_IDX" '
              "WHERE timeframe = 'Daily' AND is_final AND date > %s")
# ---- EXEC-INTRADAY-FEATURES C1 (user 2026-11-01): intraday bars (migration 20261101_001) --------------------------
# the timeframes are those the quality table holds, each with the one bars-per-year definition Feature 01 also uses
INTRADAY_TIMEFRAMES_SQL = ('SELECT timeframe, public.intraday_bars_per_year(timeframe) FROM '
                           '(SELECT DISTINCT timeframe FROM public.price_stock_idx_intraday_quality) t ORDER BY 1')
MARKET_TZ_SQL = 'SELECT timezone_name FROM public."Equity_Market_Schedule" WHERE market_code = %s'
MARKET_CODE = 'IDX'
# one primary-key walk per series (ticker, timeframe, bar_time)
INTRADAY_LAST_SQL = 'SELECT max(bar_time) FROM public.price_stock_idx_intraday WHERE ticker = %s AND timeframe = %s'
INTRADAY_SQL = ('SELECT extract(epoch FROM bar_time)::bigint, open::float8, high::float8, low::float8, close::float8, '
                'volume::float8 FROM public.price_stock_idx_intraday WHERE ticker = %s AND timeframe = %s '
                'AND bar_time >= %s AND bar_time < %s ORDER BY bar_time')
INTRADAY_VERIFY_SQL = ('SELECT count(*), min(extract(epoch FROM bar_time))::bigint, max(extract(epoch FROM bar_time))::bigint, '
                       'coalesce(sum(close), 0)::float8 FROM public.price_stock_idx_intraday WHERE ticker = %s '
                       'AND timeframe = %s AND bar_time >= %s AND bar_time < %s')
# C7.4 A: the series the loader wrote since the last run (changed_from: their first written bar)
# ERRORS M1661 (UD1018, the user 2026-12-29: "4 OK"): with the snapshot the last run read with (PostgreSQL's own word for which
# transactions had ended by then), a record at or before the newest one it saw comes back only when its transaction had not. The row's
# transaction number has 32 bits; the snapshot's have 64, so it is put on the same count. Without a snapshot every record of
# INTRADAY_CHANGE_OVERLAP comes back, as before. A restored database counts anew: what is written after it is newer by its time.
INTRADAY_CHANGES_SQL = ('SELECT ticker, timeframe, changed_from, changed_at FROM public.intraday_publish_change, '
                        '(SELECT pg_snapshot_xmax(pg_current_snapshot())::text::bigint AS n) now '
                        'WHERE changed_at > %(seen)s OR (changed_at > %(from)s AND (%(snapshot)s::text IS NULL OR NOT '
                        'pg_visible_in_snapshot((now.n - ((now.n - intraday_publish_change.xmin::text::bigint) & 4294967295))::text::xid8, '
                        '%(snapshot)s::text::pg_snapshot)))')
# ERRORS M1675: the record keeps the first changed bar of PUBLISH_MERGE_DAYS and is written every trading day, so it never moves forward
# (893 of 907 series of 15 minutes pointed at months before, 2026-12-29): every load day the archive of each series, its whole history,
# was read and encoded again, and so was the scale check over it. Of a series that was published with a snapshot, the first bar whose row
# that snapshot could not see is where it really changed; from the recorded bar on alone, for nothing before it was written.
INTRADAY_FIRST_SQL = ('SELECT q.ticker, q.timeframe, (SELECT min(i.bar_time) FROM public.price_stock_idx_intraday i '
                      'WHERE i.ticker = q.ticker AND i.timeframe = q.timeframe AND i.bar_time >= q.since AND NOT '
                      'pg_visible_in_snapshot((now.n - ((now.n - i.xmin::text::bigint) & 4294967295))::text::xid8, now.snapshot)) '
                      'FROM unnest(%(tickers)s::text[], %(timeframes)s::text[], %(since)s::timestamptz[]) q(ticker, timeframe, since), '
                      '(SELECT pg_snapshot_xmax(pg_current_snapshot())::text::bigint AS n, %(snapshot)s::text::pg_snapshot AS snapshot) now')
DB_NOW_SQL = 'SELECT statement_timestamp(), pg_current_snapshot()::text'
# ERRORS M1477 (UD669, the user 2026-12-27: "Pasang semua saran"): TradingView adjusts the intraday bars of a session or two
# beside a split or rights issue once too often or too few, so a session stands on another scale than its daily candle.
# Every daily run compares the sessions of the series written since the last run, and those still listed, with the daily
# candle: the last close, the high and the low within INTRADAY_SCALE_OFF (75 stock-days of 1.2 million were further off).
# `kind` scale: a bar stands outside the day's low and high; bars: every bar lies inside them and the close differs, so
# bars of the session are missing (30 of the 75).
# What is off is listed in the daily report until it is right (UPDATE_TABLE.md part C, step 2b).
INTRADAY_SCALE_OFF, INTRADAY_SCALE_DAYS = 0.03, 30       # a run that republishes every series compares this many days
INTRADAY_SCALE_SQL = '''
SELECT q.ticker, q.timeframe, s.day::text, p.close::float8 / s.c, p.low::float8 / s.l, p.high::float8 / s.h
  FROM unnest(%(tickers)s::text[], %(timeframes)s::text[], %(since)s::timestamptz[]) q(ticker, timeframe, since)
 CROSS JOIN LATERAL (
       SELECT i.session_date AS day, (array_agg(i.close ORDER BY i.bar_time DESC))[1]::float8 AS c, max(i.high)::float8 AS h, min(i.low)::float8 AS l
         FROM public.price_stock_idx_intraday i
        WHERE i.ticker = q.ticker AND i.timeframe = q.timeframe AND i.bar_time >= q.since
        GROUP BY i.session_date) s
  JOIN public."Price_Stock_Indonesia_IDX" p ON p.ticker = q.ticker AND p.date = s.day AND p.timeframe = 'Daily' AND p.is_final
 WHERE s.c > 0 AND s.l > 0 AND s.h > 0 AND p.close > 0
   AND (abs(p.close::float8 / s.c - 1) > %(off)s OR p.low::float8 / s.l > 1 + %(off)s OR s.h > p.high::float8 * (1 + %(off)s))
 ORDER BY 3 DESC, 1, 2'''
INTRADAY_COLUMNS = ['t', 'o', 'h', 'l', 'c', 'v']
# how far before the newest change record of the last run a loader statement is looked for that committed after that run read
# the table (it carries an earlier changed_at): INTRADAY_CHANGES_SQL
INTRADAY_CHANGE_OVERLAP = dt.timedelta(hours=6)
# the loader keeps the earliest changed bar for PUBLISH_MERGE_DAYS (14, intraday_update.py); a daily run whose last
# intraday run is older than this republishes every series instead of trusting the record
INTRADAY_FULL_AFTER_DAYS = 7
# the current period is a month when a year of the timeframe's bars would pass INTRADAY_CURRENT_MAX_BYTES, else a year:
# 5m (16,017 bars a year) and 15m (5,652) by month, 1h (1,766) and 4h (504) by year (bars_per_year on dev 2026-11-01).
# INTRADAY_BYTES_PER_BAR: gzip bytes per stock bar measured 7-13 on BBCA and PBSA (EXEC-INTRADAY-FEATURES, 2026-10-31)
INTRADAY_BYTES_PER_BAR = 12
INTRADAY_CURRENT_MAX_BYTES = 50_000
EPOCH = dt.datetime(1970, 1, 1, tzinfo=dt.timezone.utc)
END_OF_TIME = dt.datetime(9999, 1, 1, tzinfo=dt.timezone.utc)
BROKERS_SQL = ('SELECT broker_code, broker_name, broker_type, broker_classification FROM public."IDX_Broker_Profile" '
               'ORDER BY 1')
# EXEC-UNIVERSE-BROKER S1.4 (user go 2026-11-05): every security of the universe is published, whatever its type
# (stock, fund = ETF, index). Only an index reads the INDEX broker table (data_kind). instrument (Type Specs) is
# TradingView's type detail (common, etf): the page's label and a backtest grouping.
UNIVERSE_SQL = ('SELECT "Ticker", "Company Name", "Security Type", "Sector", "Industry", "Type Specs" '
                'FROM public."IDX_Stock_Universe" ORDER BY 1')
# EXEC-SCREENER-STOCK-LISTS (user 2026-11-09): the Stockbit indices and stock groups (KONGLO) of Stock_List with their
# current members (Stock_List_Member: the last complete stockbit-updater round; a member that left is deleted, its
# history kept in Stock_List_Member_History, which this file does not read). A list before its first round has no
# member (an empty array). Ordered by kind, then the list's own order, members by ticker, so equal tables give equal bytes.
# The definition is the English one (Stock_List.definition_en, migration 20261109_002; user 2026-11-09 "1. Inggris": the
# Screener page is English) read through to_jsonb, so the statement also runs before that migration (then the
# Indonesian definition stands in).
STOCK_LISTS_SQL = ('SELECT l.list_key, l.list_kind, l.code, l.name, '
                   "coalesce(to_jsonb(l) ->> 'definition_en', l.definition) AS definition, l.last_seen_at, "
                   'coalesce(array_agg(m."Ticker" ORDER BY m."Ticker") FILTER (WHERE m."Ticker" IS NOT NULL), '
                   "'{}'::text[]) AS members "
                   'FROM public."Stock_List" l LEFT JOIN public."Stock_List_Member" m ON m.list_key = l.list_key '
                   'WHERE l.is_enabled GROUP BY l.list_key ORDER BY l.list_kind, l.sort_order, l.list_key')
STOCK_LIST_COLUMNS = ['list_key', 'kind', 'code', 'name', 'definition', 'as_of', 'members']


def data_kind(security_type):
    """The publisher's data kind: 'index' for an index (IHSG), 'stock' for every other security (stock, fund...)."""
    return 'index' if security_type == 'index' else 'stock'

# ---- EXEC-FI-TERMINAL (user go 2026-11-01: "Samakan logicnya dengan price IDX") ----------------------------------------
# The government bonds of Universe_Fixed_income, each with two datasets on their own dates: `yield` (metric
# yield_to_maturity) and `price` (metric price; the US bills' "price" is a discount quote, value_unit PCTDY). Like the IDX
# prices: one file per bond, dataset and year, re-written only when its source stamp (rows, last date, last ingestion,
# sum of closes) changes, so an ordinary day writes the current year; a pack per dataset (every year) for the chart.
FI_DATASETS = {'yield': 'yield_to_maturity', 'price': 'price'}            # dataset -> metric_type
FI_JOIN = ('FROM public."Price_Fixed_Income" p JOIN public."Universe_Fixed_income" u '
           'ON u.tradingview_symbol = p.tradingview_symbol AND u.metric_type = p.metric_type '
           "WHERE p.\"Timeframe\" = '1D' AND p.is_final")
FI_UNIVERSE_SQL = ('SELECT ticker, min(instrument_name), min(country), '
                   "max(value_unit) FILTER (WHERE metric_type = 'yield_to_maturity'), "
                   "max(value_unit) FILTER (WHERE metric_type = 'price') "
                   'FROM public."Universe_Fixed_income" GROUP BY ticker ORDER BY ticker')
FI_STAMPS_SQL = ('SELECT u.ticker, p.metric_type, extract(year FROM p.date)::int, count(*), max(p.date)::text, '
                 "coalesce(max(p.ingestion_time)::text, ''), sum(p.close)::text " + FI_JOIN + ' GROUP BY 1, 2, 3')
FI_SQL = ('SELECT p.date::text, p.open::float8, p.high::float8, p.low::float8, p.close::float8, NULL::float8 ' + FI_JOIN +
          ' AND u.ticker = %s AND p.metric_type = %s AND p.date BETWEEN %s AND %s ORDER BY p.date')
FI_VERIFY_SQL = ('SELECT count(*), min(p.date)::text, max(p.date)::text, sum(p.close)::float8 ' + FI_JOIN +
                 ' AND u.ticker = %s AND p.metric_type = %s AND p.date BETWEEN %s AND %s')
FI_COLUMNS = ['ticker', 'name', 'country', 'yield_unit', 'price_unit', 'yield_first', 'yield_last', 'price_first',
              'price_last']

# ---- EXEC-SCREENER (P1 a, user 2026-10-28): cross-sectional files -------------------------------------------------
# PRICE_SQL without the ticker filter and the ORDER BY: one sequential scan of the final daily rows instead of one
# index walk per ticker; the rows are grouped and ordered here. Bounded by the published years, as the price packs are.
# EXPLAIN (ANALYZE, BUFFERS) on dev 2026-10-28: Seq Scan, 1,331,548 rows, 49,339 buffers, 5.3 s; with ORDER BY ticker,
# date it was 7.4 s and an external merge sort spilled 86 MB to disk (work_mem 4 MB), so the order is set here.
XSECTION_PRICE_SQL = ('SELECT ticker, date::text, open::float8, high::float8, low::float8, close::float8, '
                      'volume::float8 FROM public."Price_Stock_Indonesia_IDX" '
                      "WHERE timeframe = 'Daily' AND is_final AND date BETWEEN %s AND %s")
# verify: the same rows, counted per ticker
XSECTION_PRICE_CHECK_SQL = ('SELECT ticker, count(*), min(date)::text, max(date)::text, sum(close)::float8 '
                            'FROM public."Price_Stock_Indonesia_IDX" '
                            "WHERE timeframe = 'Daily' AND is_final AND date BETWEEN %s AND %s GROUP BY ticker")
# The share-count changes of apps/edge-bff/backtest/src/core/datafile.ts PRICE_ACTION_TYPES (tests keep the two lists
# equal) and cash dividends, on their ex dates (role EX_DATE; annotation_date = ex_date on every such row). The term
# columns come from the payload through idx_event_annotation_terms_map (migration 20261026_002).
PRICE_ACTION_TYPES = ('STOCK_SPLIT', 'REVERSE_SPLIT', 'BONUS_SHARE', 'RIGHT_ISSUE', 'STOCK_DIVIDEND')
ACTION_TYPES = PRICE_ACTION_TYPES + ('DIVIDEND',)
XSECTION_ACTIONS_SQL = ('SELECT ticker, annotation_date::text, event_type, ratio_old::float8, ratio_new::float8, '
                        'amount_per_share::float8, currency, event_key FROM public.idx_event_annotation '
                        "WHERE event_family = 'CORPORATE_ACTION' AND annotation_date_role = 'EX_DATE' "
                        'AND event_type = ANY(%s) AND annotation_date >= %s')
ACTION_COLUMNS = ['t', 'd', 'type', 'ratio_old', 'ratio_new', 'amount_per_share', 'currency']
# EXEC-PRICE-DISTORTION D-5 (user 2026-11-24, Flow cells marked too; review R1: the Screener reads no events file, so the
# broker lot basis travels in the actions file): the additive column `basis`, after ACTION_COLUMNS (readers name the
# columns they read; R2: the screener-worker marks every such action of a file without it). action_basis_column fills it;
# verify checks it against its rule, the other columns against SQL as before.
ACTION_BASIS_COLUMN = 'basis'
# Check C1207 (B01): the additive column `basis_step` after it, the session a price action's broker lots change basis on
# when that is not its ex date (broker_basis's step row, publisher.py broker_step) and it is in the Screener's broker
# window; action_step_column fills it, the Screener marks a Flow value that reads the lots across it as it does across an
# ex date (universe.ts flowBasisDates)
ACTION_STEP_COLUMN = 'basis_step'
XSECTION_ACTION_COLUMNS = ACTION_COLUMNS + [ACTION_BASIS_COLUMN, ACTION_STEP_COLUMN]
# broker_basis's statuses, worst first: an action listed twice (two event keys) takes the worst of its rows' statuses
ACTION_BASIS_STATUSES = ('unresolved', 'pending', 'terms', 'same')
PRICE_XSECTION_COLUMNS = ['t', 'd', 'o', 'h', 'l', 'c', 'v']
# which modes rebuild which file (report 6.5); every other index entry is carried forward as it is (the broker day files
# have their own rule: BROKER_DAYS_MAINTAINED_BY; the intraday files theirs: INTRADAY_XSECTION_REBUILT_BY)
XSECTION_REBUILT_BY = {'price': ('daily', 'backfill', 'packs'),
                       'actions': ('daily', 'backfill', 'packs', 'events'),
                       'mcap': ('daily', 'backfill', 'packs'),
                       # EXEC-TRADE-FLOW-IND: every stock's trade flow of the Screener's window (trade_flow.py)
                       trade_flow.XSECTION: ('daily', 'backfill', 'packs', 'trade_flow'),
                       trade_flow.LONG: ('daily', 'backfill', 'packs', 'trade_flow')}
# EXEC-MCAP M5-4 (the user 2026-12-14: MC1 "1A", MC7 "pakai batas prototipe", "Bangun sektor dan screener dulu"): the
# `mcap` xsection file, each stock's market cap at the newest final market date (public.stock_market_cap, migration
# 20261214_004: the newest row of the 20 market sessions that holds one) and its newest free float. The Screener screens
# at that date only (DataStatus evaluation_date = price_through), so no history is needed. A publication before that
# migration has no such function: the file is not built and the Screener shows market cap as needing data.
MCAP_XSECTION_COLUMNS = ['t', 'market_cap', 'free_float_pct']
MCAP_READY_SQL = "SELECT to_regprocedure('public.stock_market_cap(date)') IS NOT NULL"
MCAP_THROUGH_SQL = ("SELECT max(p.date)::text FROM public.\"Price_Stock_Indonesia_IDX\" AS p WHERE p.ticker = "
                    "(SELECT e.ticker FROM public.\"Feature_Index_Entity\" AS e WHERE e.entity_kind = 'MARKET') "
                    "AND p.timeframe = 'Daily' AND p.is_final")
MCAP_XSECTION_SQL = ('SELECT c.ticker, c.market_cap, f.free_float_pct::float8 FROM public.stock_market_cap(%(d)s) AS c '
                     'LEFT JOIN LATERAL (SELECT p.free_float_pct FROM public."Price_Stock_Indonesia_IDX" AS p '
                     "WHERE p.ticker = c.ticker AND p.timeframe = 'Daily' AND p.is_final AND p.date <= %(d)s "
                     'AND p.free_float_pct IS NOT NULL ORDER BY p.date DESC LIMIT 1) AS f ON true ORDER BY c.ticker')


class XsectionSkipped(Exception):
    """A cross-sectional file whose source is not in this database yet: not built, its entry not written."""

# ---- EXEC-MULTI-TIMEFRAME F1 (user go 2026-12-07 "A - jalankan"; UD176 A, UD175 B): intraday cross-sectional files -----
# One file per intraday timeframe the database has (INTRADAY_TIMEFRAMES_SQL with bars per year, as the per-ticker intraday
# files), `intraday-{tf}`: the newest INTRADAY_XSECTION_BARS bars of every published ticker (the `kind` filter of the
# `price` file), for the Screener's intraday screens. The name is terminal-api's XSECTION_NAME and its timeframe the
# /bundle `timeframe` pattern.
INTRADAY_XSECTION_NAME = re.compile(r'intraday-([0-9]{1,3}[mh])')
# UD176 A, the window: the Screener's longest default lookback (252 bars) plus its longest `within` (130) plus the
# warm-up of an exponential average over that length, with margin (the Screener's intraday screens, a later phase, are
# to check that their needs fit; the file carries the value as `window_bars`).
# A window, not the whole history: on dev 2026-12-07 the tables hold 5m 5.1 M, 15m 4.6 M, 1h 4.5 M and 4h 2.2 M rows,
# and 5m grows about 13 M rows a year.
INTRADAY_XSECTION_BARS = 1500
# the version of the file's form: a change rebuilds every timeframe's file once (it is part of the stamp)
INTRADAY_XSECTION_FORMAT = 1
# daily rebuilds a timeframe's file when its stamp or its series changed (intraday_xsection_plan); backfill and intraday
# (the manual full modes) rebuild every one; every other mode carries the entries, `intraday` and the stamps forward
INTRADAY_XSECTION_REBUILT_BY = ('daily', 'backfill', 'intraday')
INTRADAY_XSECTION_COLUMNS = ['t', 'ts', 'o', 'h', 'l', 'c', 'v']
# the session statuses of price_stock_idx_intraday_quality that are not a failure: the quality function's own baseline
# counts COMPLETE and UNCHECKED as sessions whose check did not fail (migration 20261031_003, ERRORS M315);
# BEFORE_DEPTH (before the source's depth for the timeframe, only part of the stocks can have bars) is listed apart
INTRADAY_PASS_STATUSES = ('COMPLETE', 'UNCHECKED')
INTRADAY_BEFORE_DEPTH = 'BEFORE_DEPTH'
# The newest N bars of each ticker: one backward walk of the timeframe partition's primary key (ticker, timeframe,
# bar_time) per ticker, no other index (Part A 24). The rows are grouped and ordered here, as for the `price` file: an
# ORDER BY over 1.3 M rows sorts on disk with work_mem 4 MB. EXPLAIN (ANALYZE, BUFFERS) on dev 2026-12-07, the 951
# tickers of IDX_Stock_Universe (no bar for 43 of its indexes), cold: 5m 1,347,896 rows, 49,294 buffers, 3.0 s; 15m
# 1,344,429 rows, 54,279 buffers, 14.2 s; 1h 1,332,210 rows, 49,270 buffers, 15.7 s (1.2 s warm); 4h 1,287,910 rows,
# 48,444 buffers, 5.5 s: Nested Loop over Index Scan Backward using price_stock_idx_intraday_<tf>_pkey, 951 index
# searches, the partition pruned at plan time.
INTRADAY_XSECTION_SQL = ('SELECT u.t, extract(epoch FROM b.bar_time)::bigint, b.open::float8, b.high::float8, '
                         'b.low::float8, b.close::float8, b.volume::float8 FROM unnest(%s::text[]) AS u(t) '
                         'CROSS JOIN LATERAL (SELECT bar_time, open, high, low, close, volume '
                         'FROM public.price_stock_idx_intraday WHERE ticker = u.t AND timeframe = %s '
                         'ORDER BY bar_time DESC LIMIT %s) b')
# verify: the same window, counted per ticker
INTRADAY_XSECTION_CHECK_SQL = ('SELECT u.t, count(*), min(extract(epoch FROM b.bar_time))::bigint, '
                               'max(extract(epoch FROM b.bar_time))::bigint, sum(b.close)::float8 '
                               'FROM unnest(%s::text[]) AS u(t) CROSS JOIN LATERAL (SELECT bar_time, close '
                               'FROM public.price_stock_idx_intraday WHERE ticker = u.t AND timeframe = %s '
                               'ORDER BY bar_time DESC LIMIT %s) b GROUP BY u.t')
# The newest session each ticker traded in the daily table (final, volume > 0; an index has no volume, so its newest
# final row), the ground truth a lagging intraday series is measured against (ERRORS M315 lesson): one walk of
# Price_Stock_Indonesia_IDX_final_idx (ticker, date DESC) per ticker. Dev 2026-12-07: 951 tickers, 3,950 buffers, 0.6 s.
DAILY_LAST_TRADED_SQL = ('SELECT u.t, (SELECT p.date FROM public."Price_Stock_Indonesia_IDX" p WHERE p.ticker = u.t '
                         "AND p.timeframe = 'Daily' AND p.is_final AND (p.volume > 0 OR (u.idx AND p.volume IS NULL)) "
                         'ORDER BY p.date DESC LIMIT 1)::text FROM unnest(%s::text[], %s::boolean[]) AS u(t, idx)')
# the sessions of a timeframe inside a file's span whose quality status is not a pass status (the table's primary key)
INTRADAY_SESSIONS_SQL = ('SELECT session_date::text, status FROM public.price_stock_idx_intraday_quality '
                         'WHERE timeframe = %s AND session_date BETWEEN %s AND %s AND status <> ALL(%s) ORDER BY 1')
# part of each timeframe's stamp: the loader rewrites a timeframe's quality rows after every write of its bars
# (remark_intraday_sessions, apps/idx-price-cron/intraday_update.py), so a write moves max(checked_at); 6,680 rows
INTRADAY_QUALITY_STAMP_SQL = ('SELECT timeframe, count(*), max(checked_at)::text '
                              'FROM public.price_stock_idx_intraday_quality GROUP BY timeframe')

# ---- EXEC-SCREENER-FLOW-CANDLES P4 (user 2026-11-07, under EXEC-BROKER-DELTA): broker data for the Screener ---------------
# One xsection file per Feature 05 trade date, `broker-YYYY-MM-DD` (user 2026-11-07: "hari baru = satu file baru, tanggal
# berubah = file tanggal itu diganti"; K1: the 60 newest sessions). verification/screener/P4_BROKER_DAYS.md is the contract
# with apps/screener-worker and apps/broker-pnl-worker; P4 computes no indicator.
# K1: the Screener's window, the newest 60 broker dates (the screener-worker reads those of the index, broker.ts
# brokerWindow; the actions file's basis column covers them)
BROKER_DAY_SESSIONS = 60
# the trade flow files and how many sessions each holds
TRADE_FLOW_FILES = {trade_flow.XSECTION: BROKER_DAY_SESSIONS, trade_flow.LONG: trade_flow.LONG_SESSIONS}
# EXEC-BROKER-PNL BP-SVC (the user 2026-12-05: "Jalankan servis opsi C"): the files cover every broker date from the
# Broker P&L's first session (broker_pnl.SESSIONS_FROM, CONTRACT 1B), so the broker-pnl-worker reads any Custom range from
# files; the screener-worker still reads only the newest BROKER_DAY_SESSIONS of them
BROKER_DAYS_FROM = broker_pnl.SESSIONS_FROM
# a daily run builds at most this many dates that have no file yet, newest first (the first fill of BROKER_DAYS_FROM's
# window, about 380 dates, spreads over the runs: no daily run reads more than the old window's first fill, 60 dates of
# about 24,500 rows); the mode broker-days builds every date at once (a large read: restart Postgres after it)
BROKER_DAYS_NEW_PER_RUN = BROKER_DAY_SESSIONS
# the sweep run compares the stamps of the newest BROKER_DAY_SESSIONS dates and of one slice of this many older dates,
# in turn (every older date about once in a week of sessions): a stamp read of every date since 2025-01-02 would read
# ten million rows each day
BROKER_DAY_SWEEP_SLICE = BROKER_DAY_SESSIONS
# daily and backfill maintain the files and the manual mode broker-days (the first fill, a repair) rebuilds every window
# date; backfill rebuilds every window date too, as it republishes every other file (an unchanged one is not put again,
# store). Every other mode carries the entries forward unchanged.
BROKER_DAYS_MAINTAINED_BY = ('daily', 'backfill', 'broker-days')
BROKER_DAYS_REBUILT_BY = ('backfill', 'broker-days')
BROKER_DAY_NAME = re.compile(r'broker-(\d{4}-\d{2}-\d{2})')
DATE = re.compile(r'\d{4}-\d{2}-\d{2}')
BROKER_DAY_COLUMNS = ['b', 'i', 'm', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf']
BROKER_DAY_INVESTOR_TYPES = ['Domestic', 'Foreign']          # the table's CHECK (investor_type)
BROKER_DAY_BOARDS = ['Regular', 'Nego', 'Tunai']             # the table's CHECK (market_board)
F05 = BROKER_TABLES['stock']
# the window: every distinct trade date from BROKER_DAYS_FROM, by an index skip scan on
# Feature_05_Foreign_Domestic_Broker_Detail_trade_date_idx (each step one min(trade_date) above the previous date, a
# forward probe of the index, as feature_09_sessions); never a SELECT DISTINCT over the table
BROKER_DAYS_WINDOW_SQL = ('WITH RECURSIVE d(trade_date) AS ('
                          f'SELECT min(trade_date) FROM public."{F05}" WHERE trade_date >= %s::date '
                          'UNION ALL '
                          f'SELECT (SELECT min(f.trade_date) FROM public."{F05}" f WHERE f.trade_date > d.trade_date) '
                          'FROM d WHERE d.trade_date IS NOT NULL) '
                          'SELECT trade_date::text FROM d WHERE trade_date IS NOT NULL ORDER BY 1')
# one date's stock rows (about 24,500, K6) through the trade_date index; ordered here, in code point order (the database
# collation need not be)
BROKER_DAY_SQL = ('SELECT ticker, broker, investor_type, market_board, buy_value::float8, sell_value::float8, '
                  'buy_lots::float8, sell_lots::float8, source_balance_gap, buy_freq, sell_freq '
                  f'FROM public."{F05}" WHERE trade_date = %s AND ticker = ANY(%s)')
# the per-date stamp of the stock rows: their count, the exact (numeric) sums of buy and sell value, and the sum of one
# 64-bit hash per row over every column the file carries (QA unit B, QA2 D1, 2026-11-07: with the sums only, a change of
# lots, transaction counts, the gap flag or a swap of investor type or board was invisible to the sweep). The sum does
# not depend on row order, so no sort; the hash of each row is its key and values as text (numeric text is exact).
BROKER_DAY_ROW_HASH = ("hashtextextended(concat_ws('|', ticker, broker, investor_type, market_board, buy_value::text, "
                       "sell_value::text, buy_lots::text, sell_lots::text, coalesce(buy_freq::text, ''), "
                       "coalesce(sell_freq::text, ''), source_balance_gap::text), 0)")
BROKER_DAY_STAMPS_SQL = ('SELECT trade_date::text, count(*), sum(buy_value)::text, sum(sell_value)::text, '
                         f'sum({BROKER_DAY_ROW_HASH})::text '
                         f'FROM public."{F05}" WHERE trade_date = ANY(%s::date[]) AND ticker = ANY(%s) GROUP BY 1')
# the broker rounds that finished since the last check, with the dates refresh.py refreshed in Feature 05
# (apps/stockbit-updater/refresh.py refresh_broker_features: features.changed_dates, 'YYYY-MM-DD' strings)
BROKER_ROUNDS_SQL = ("SELECT finished_at, features->'changed_dates' FROM public.\"Monitoring_Stockbit_Update\" "
                     "WHERE mode = 'APPLY' AND status = 'SUCCESS' "
                     "AND finished_at > coalesce(%s::timestamptz, '-infinity'::timestamptz) ORDER BY finished_at")


# the ticker-years with a broker row newer than a date, or on one of the listed dates (changed_broker_years)
BROKER_YEARS_SQL = ('SELECT DISTINCT ticker, extract(year FROM trade_date)::int FROM public."{table}" '
                    'WHERE trade_date > %s OR trade_date = ANY(%s::date[])')


def iso_or_none(value):
    """`value` when it is an ISO time as state.json holds one, else None."""
    try:
        dt.datetime.fromisoformat(value)
    except (TypeError, ValueError):
        return None
    return value


def indexed_key(family):
    """The key (without v1/) of a file a state.json index names instead of a manifest: `<family>/<name>.<first 16 hex
    of its sha256>.json.gz` (content_key with ticker None), the form terminal-api's xsection_index accepts."""
    return re.compile(rf'{family}/([a-z0-9][a-z0-9_-]{{0,31}})\.([0-9a-f]{{16}})\.json\.gz')


XSECTION_KEY = indexed_key('xsection')
# EXEC-MU-RUNTIME T5: the reference files under content keys; their fixed keys (ref_key) never match: `.json.gz`
# follows the name directly
REF_KEY = indexed_key('ref')
SHA256 = re.compile(r'[0-9a-f]{64}')
# The reference files the publisher writes under fixed keys, the ones terminal-api main.py REF_FILES serves (a test keeps
# the two equal). Each is also stored under its content key and listed in state.json `refs` (index_refs).
REF_NAMES = ('tickers', 'brokers', 'logos', 'fixed_income', 'stock_lists')


def ref_key(name):
    """The fixed key of a reference file: `ref/tickers.json.gz`; readers open it by name."""
    return f'ref/{name}.json.gz'


# EXEC-TERMINAL-LOGO (user 2026-10-26): logo sources in order; a ticker none of them has gets a monogram on the page
STOCKBIT_LOGO = 'https://assets.stockbit.com/logos/companies/{ticker}.png'
TRADINGVIEW_SCAN = 'https://scanner.tradingview.com/indonesia/scan'
TRADINGVIEW_LOGO = 'https://s3-symbol-logos.tradingview.com/{logoid}--big.svg'
LOGO_MAX_AGE_DAYS = 7
LOGO_MAX_BYTES = 200_000
# ERRORS M250: how long after the last finished run (state.json) collect_garbage waits before it deletes. It must exceed
# terminal-api's manifest cache check (manifest_cache_seconds, 60 s), the presigned URL lifetime (terminal.quota
# url_ttl_seconds, 120 s) and a download started on such a URL; scheduled runs are about 12 hours apart.
GC_GRACE_SECONDS = 3600
# collect_garbage's bucket listing gives up after this long, and the run publishes without cleaning (listing the dev
# bucket took more than 6 minutes on 2026-10-27; a listing that never ends must not hold the publication).
GC_LIST_SECONDS = 900
# ERRORS M263 (M253 on PR #41's branch): a bucket request the provider cancels or drops (RequestCanceled at 00:32 UTC
# 2026-10-28 and 00:36 UTC 2026-10-27) ended the whole run. Bucket requests that fail in passing are asked again after 2, 4
# and 8 s; what is passing is `transient` (since ERRORS M1160 every failed answer HTTP does not call final, no longer a
# list of codes). Any other error still ends the run.
BUCKET_RETRY_DELAYS = (2, 4, 8)
# EXEC-PUBLISHER-SPEED (user go 2026-10-29, ERRORS M301): the bucket requests of a run go through this many threads
# (TERMINAL_BUCKET_THREADS). Measured read-only from a US host to the bucket in `sin` on 2026-10-29: one GET 0.54 s;
# 64 GETs took 5.8 s with 8 threads, 2.95 s with 16 and 2.1 s with 32 (verification/terminal_api/PUBLISHER_SPEED.md).
BUCKET_THREADS = 16
# A bucket answer that does not start within BUCKET_READ_SECONDS is a ReadTimeoutError, asked again by `retried`
# (botocore's default was 60 s with 5 attempts: one hung listing page held the cleanup for about 6 minutes, twice, in
# the run of 2026-10-29). The timeout is per socket operation, not per request, so a large upload is not cut.
BUCKET_CONNECT_SECONDS, BUCKET_READ_SECONDS, BUCKET_ATTEMPTS = 10, 30, 3
# ERRORS M301: the bucket carried out part of a 1,000-key multi-object delete but did not answer it within
# BUCKET_READ_SECONDS, three times (runs of 2026-10-30). Bucket.delete sends DELETE_BATCH_KEYS keys a request,
# DELETE_THREADS requests at a time; the first measured run on dev checks the size (EXEC-PRICE-GAP-0917).
DELETE_BATCH_KEYS, DELETE_THREADS = 50, 4
# check_publication: a tick this many minutes after a run time checks that run time's publication (cron_for)
CHECK_AFTER_MINUTES = 30
# a daily run still going after this many minutes sends the `slow` alert once (TERMINAL_RUN_ALERT_MINUTES)
RUN_ALERT_MINUTES = 30
HEALTH_SOURCE = 'Terminal_Publisher_Health'
# the step a failed put belongs to, by its key's first part (a failed run's alert names it)
PUT_STEPS = {'price': 'files', 'yield': 'files', 'broker': 'files', 'events': 'files', 'trade_flow': 'trade_flow', 'pack': 'packs', 'intraday': 'intraday', 'xsection': 'xsection',
             'manifest': 'manifests', 'logo': 'refs', 'ref': 'refs', 'radar': 'radar', 'overview': 'overview',
             'watchlist': 'watchlist', 'sector': 'sector', 'corp_actions': 'corp_actions', 'broker_pnl': 'broker_pnl',
             'leaderboard': 'leaderboard', 'algo': 'edge_algo', 'volatile': 'volatile'}
# cleanup_baseline gives up after this long and the run publishes without a cleanup (one hung listing page must not
# hold the publication; the two listings take about 2 s on dev)
BASELINE_SECONDS = 60
# EXEC-PUBLISHER-SPEED (user 2026-10-29: "Ok setuju", on deleting the replaced files after the switch): after
# state.json the run waits this long, then deletes the objects its publication stopped naming (TERMINAL_DELETE_AFTER_
# SECONDS). A reader may still use the previous publication's files for terminal-api's manifest cache (60 s) plus a
# presigned URL's lifetime (url_ttl_seconds, 120 s) plus its download: the wait is never set below MIN_DELETE_AFTER.
DELETE_AFTER_SECONDS = 600
MIN_DELETE_AFTER_SECONDS = 300
# the full cleanup (collect_garbage, the safety net for what a crashed or stopped run left) runs in one daily run a
# day, the one at TERMINAL_SWEEP_WIB, and is given up after SWEEP_SECONDS
SWEEP_WIB = '07:30'
SWEEP_SECONDS = 300
# EXEC-PUBLISH-FLOW (user go 2026-11-05: "publisher harus dijalankan setelah proses pengisian table selesai"): a daily run
# is started by the loaders' completion signal (telegram-monitor presses Run Now; public.terminal_publish_signal) and
# by the 07:30 WIB safety run. One run at a time (RUN_LOCK); it waits while a loader still writes: a loader holds
# pg_advisory_lock_shared(hashtext(WRITE_LOCK)) while it writes (price, fixed income, intraday), and a broker round is
# RUNNING in Monitoring_Stockbit_Update. A round stamps its row's updated_at every minute while its process lives
# (apps/stockbit-updater, ERRORS M413): a RUNNING row not stamped for ROUND_STALE_MINUTES, or older than
# ROUND_RUNNING_HOURS, is a round whose process died (Postgres killed, deployment removed) and is ignored.
# A run that waited LOADER_WAIT_MINUTES gives up with the `waiting` alert: the loader still writing signals again when
# it ends. A signal that arrives during a run makes it run once more (up to RERUNS times): nothing is written twice,
# the publisher only writes what changed (stamps) under content keys.
WRITE_LOCK = 'terminal_publish_write'
RUN_LOCK = 'terminal_publish_run'

# ERRORS M662 (EXEC-WAKE-FIXES, the user 2026-12-13: "(b) coba ulang ±3 menit di setiap pengirim"): telegram-monitor
# sleeps when idle and a request can be lost while it wakes; the waits between tries cover about 3 minutes (179 s), the
# same in every sender (scripts/tests/test_notify_retry.py). telegram-monitor keeps each execution_id once, so a try
# that reached it before its answer was lost is not sent twice.
NOTIFY_RETRY_DELAYS = (2, 4, 8, 15, 30, 60, 60)
LOADER_WAIT_MINUTES = 45
LOADER_POLL_SECONDS = 30
ROUND_RUNNING_HOURS = 6
ROUND_STALE_MINUTES = 10
ROUNDS_RUNNING_SQL = ('SELECT count(*) FROM public."Monitoring_Stockbit_Update" WHERE status = %s '
                      'AND started_at > now() - make_interval(hours => %s) '
                      'AND updated_at > now() - make_interval(mins => %s)')
RERUNS = 3
SIGNAL_TABLE = 'public.terminal_publish_signal'
# keys per listing page (the server's default is 1,000); every listing logs one line per prefix (`listed`), and a
# page slower than SLOW_PAGE_SECONDS its own line, so a listing that hangs shows where (ERRORS M301)
LIST_PAGE_KEYS = 200
SLOW_PAGE_SECONDS = 5


def fetch(url, data=None, timeout=30):
    req = urllib.request.Request(url, data=data, headers={'User-Agent': 'Mozilla/5.0 (terminal-publisher)',
                                                          **({'Content-Type': 'application/json'} if data else {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.headers.get('Content-Type', ''), r.read(LOGO_MAX_BYTES + 1)


def logo_image(ticker, logoid, get=fetch):
    """(body, extension, source) of the first source that answers with an image, or None."""
    tries = [('stockbit', STOCKBIT_LOGO.format(ticker=ticker), 'png', b'\x89PNG')]
    if logoid:
        tries.append(('tradingview', TRADINGVIEW_LOGO.format(logoid=logoid), 'svg', b'<svg'))
    for source, url, ext, magic in tries:
        try:
            ctype, body = get(url)
        except (urllib.error.URLError, TimeoutError, OSError):
            continue
        if magic in body[:400] and 0 < len(body) <= LOGO_MAX_BYTES:
            return body, ext, source
    return None


def tradingview_logoids(get=fetch):
    try:
        _, body = get(TRADINGVIEW_SCAN, json.dumps({'columns': ['name', 'logoid'], 'range': [0, 5000]}).encode(), 60)
        return {row['d'][0]: row['d'][1] for row in json.loads(body)['data'] if row['d'][1]}
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError):
        return {}


LOG_LOCK = threading.Lock()


def log(event, **kw):
    """One JSON line; the bucket threads log too (bucket_retry), so a line is written whole under a lock."""
    line = json.dumps({'event': event, **kw}, default=str)
    with LOG_LOCK:
        print(line, flush=True)


def raised_message(e):
    """ERRORS M590: the sentence of a refusal our own SQL wrote (a PL/pgSQL RAISE EXCEPTION, psycopg's RaiseException),
    which names the cause (a refresh function's checks) and holds no connection detail, so it may be logged; None for
    any other error, which stays its class only (a driver error may carry connection details)."""
    if not isinstance(e, psycopg.errors.RaiseException):
        return None
    said = getattr(getattr(e, 'diag', None), 'message_primary', None) or (str(e).splitlines() or [''])[0]
    return said[:400] or None


def wait(seconds):
    """time.sleep, named so tests replace it (delete_replaced's wait)."""
    time.sleep(seconds)


def bucket_threads():
    """TERMINAL_BUCKET_THREADS, at least 1 (1: one request at a time, as before EXEC-PUBLISHER-SPEED)."""
    return max(1, int(os.environ.get('TERMINAL_BUCKET_THREADS') or BUCKET_THREADS))


def window(today=None, years=None):
    """First and last calendar year published: the current year and the `years` full years before it."""
    today = today or dt.date.today()
    years = int(years if years is not None else os.environ.get('TERMINAL_YEARS', '5'))
    return today.year - years, today.year


def columnar(rows, names):
    return {n: [r[i] for r in rows] for i, n in enumerate(names)}


def encode(doc):
    raw = json.dumps(doc, separators=(',', ':'), allow_nan=False).encode()
    body = gzip.compress(raw, compresslevel=9, mtime=0)
    return body, hashlib.sha256(body).hexdigest()


def content_key(family, ticker, name, sha):
    """`price/BBCA/2026.<sha256>.json.gz`: the file's name, then the sha256 of its gzip bytes (ERRORS M250). A family
    without tickers (ticker None: xsection, EXEC-SCREENER; ref, EXEC-MU-RUNTIME T5) is
    `xsection/price.<first 16 hex>.json.gz`, the form terminal-api's xsection_index accepts (indexed_key); its
    state.json index entry carries the whole sha256."""
    if ticker is None:
        return f'{family}/{name}.{sha[:16]}.json.gz'
    return f'{family}/{ticker}/{name}.{sha}.json.gz'


def named_keys(manifest):
    """Every object key (without v1/) a manifest names: its dataset files, its packs, its intraday files and its EDGE algo
    parts."""
    entries = [f for ds in (manifest or {}).get('datasets', {}).values() for f in ds.get('files', {}).values()]
    entries += list((manifest or {}).get('packs', {}).values())
    entries += list(((manifest or {}).get('algo') or {}).get('parts', {}).values())
    entries += [f for series in (manifest or {}).get('intraday', {}).values() for f in series.get('files', {}).values()]
    return {e['key'][len(PREFIX) + 1:] for e in entries if str(e.get('key', '')).startswith(f'{PREFIX}/')}


def price_doc(ticker, year, rows):
    return {'schema_version': SCHEMA_VERSION, 'dataset': 'price', 'ticker': ticker, 'year': year,
            'units': {'o': 'IDR per share (index points for an index)', 'v': 'shares'},
            'columns': ['d', 'o', 'h', 'l', 'c', 'v'], **columnar(rows, ['d', 'o', 'h', 'l', 'c', 'v'])}


def fi_doc(ticker, dataset, year, rows, unit):
    """EXEC-FI-TERMINAL: one bond's yield or price rows, in the price files' shape (v is always null: no volume)."""
    return {'schema_version': SCHEMA_VERSION, 'dataset': dataset, 'ticker': ticker, 'year': year,
            'units': {'o': unit or '', 'v': 'none (no volume)'},
            'columns': ['d', 'o', 'h', 'l', 'c', 'v'], **columnar(rows, ['d', 'o', 'h', 'l', 'c', 'v'])}


BROKER_COLUMNS = ['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf']


def freq(v):
    """A transaction count as an integer (Feature 05 stores bigint), or None when the source has none."""
    return None if v is None else int(v)


def broker_doc(ticker, year, rows):
    # EXEC-TERMINAL-FLOW-IND: bf and sf (buy and sell transactions) follow the eight columns the readers already take;
    # every reader takes its columns by name (backtest core datafile.ts cols, terminal worker.ts brokerData), so the
    # added columns change nothing for them
    data = [(*r[:8], freq(r[9]), freq(r[10])) for r in rows]
    gaps = sorted({(r[0], r[3]) for r in rows if r[8]})
    return {'schema_version': SCHEMA_VERSION, 'dataset': 'broker', 'ticker': ticker, 'year': year,
            'units': {'bv': 'IDR', 'sv': 'IDR', 'bl': 'lots (100 shares; odd lots as fractions)', 'sl': 'lots',
                      'bf': 'buy transactions', 'sf': 'sell transactions'},
            'investor_type': 'source investor identity (Foreign/Domestic), not broker domicile',
            'columns': BROKER_COLUMNS, **columnar(data, BROKER_COLUMNS), 'gap': [list(g) for g in gaps]}


def _val(payload, key):
    """A payload value, or None when the source leaves it blank; 0 is Stockbit's "unknown" for numbers."""
    v = payload.get(key)
    if v is None or (isinstance(v, str) and not v.strip()):
        return None
    if isinstance(v, (int, float)) or (isinstance(v, str) and v.strip().replace('.', '', 1).isdigit()):
        n = float(v)
        return None if n == 0 else n
    return v.strip()


def _period(payload, a, b):
    lo, hi = _val(payload, a), _val(payload, b)
    return f'{lo} – {hi}' if lo and hi else None


def _ratio(payload, old, new):
    o, n = _val(payload, old), _val(payload, new)
    return (o, n) if o and n else (None, None)


def _fmt_ratio(o, n):
    return f'{o:g} : {n:g}' if o and n else None


# T9 (user 2026-10-26): the rows each corporate action shows, from its payload keys; a None value shows "Unavailable".
# kind tells the page how to format: idr, date, text, pct, shares. EXEC-CORP-ACTION (UD89 "C", 2026-11-30, ERRORS M583):
# only the source's terms; no row is derived from a close (the Corporate Actions page shows those figures, computed on
# the price traded that day by public.corporate_action_payout()).
def corporate_action(etype, payload):
    p = payload or {}
    v = lambda k: _val(p, k)
    if etype == 'DIVIDEND':
        dps = v('dividend_value')
        cur = (v('dividend_currency') or '').replace('CURRENCY_', '')
        rows = [['Dividend', dps if cur in ('', 'IDR') else None, 'idr_per_share'],
                ['Currency', cur or None, 'text'],
                ['Cum date', v('dividend_cumdate'), 'date'], ['Ex date', v('dividend_exdate'), 'date'],
                ['Record date', v('dividend_recdate'), 'date'], ['Payment', v('dividend_paydate'), 'date']]
        return 'Cash dividend', rows
    if etype in ('STOCK_SPLIT', 'REVERSE_SPLIT'):
        o, n = _ratio(p, 'stocksplit_old', 'stocksplit_new')
        rows = [['Ratio (old : new)', _fmt_ratio(o, n), 'text'],
                ['Cum date', v('stocksplit_cumdate'), 'date'], ['Effective (ex date)', v('stocksplit_exdate'), 'date'],
                ['Record date', v('stocksplit_recdate'), 'date']]
        name = 'Stock split' if etype == 'STOCK_SPLIT' else 'Reverse split'
        return (f'{name} {_fmt_ratio(o, n)}' if o else name), rows
    if etype == 'RIGHT_ISSUE':
        o, n = _ratio(p, 'rightissue_old', 'rightissue_new')
        rows = [['Ratio (old : new)', _fmt_ratio(o, n), 'text'], ['Exercise price', v('rightissue_price'), 'idr'],
                ['Cum date', v('rightissue_cumdate'), 'date'], ['Ex date', v('rightissue_exdate'), 'date'],
                ['Trading period', _period(p, 'rightissue_trading_start', 'rightissue_trading_end'), 'text']]
        return (f'Rights issue {_fmt_ratio(o, n)}' if o else 'Rights issue'), rows
    if etype == 'BONUS_SHARE':
        o, n = _ratio(p, 'stocksplit_old', 'stocksplit_new')
        rows = [['Ratio (held : bonus)', _fmt_ratio(o, n), 'text'], ['Cum date', v('stocksplit_cumdate'), 'date'],
                ['Ex date', v('stocksplit_exdate'), 'date'], ['Distribution', v('stocksplit_paymentdate'), 'date']]
        return (f'Bonus shares {_fmt_ratio(o, n)}' if o else 'Bonus shares'), rows
    if etype == 'RUPS':
        meeting = v('rups_date')
        rows = [['Meeting', f"{meeting} {v('rups_time') or ''}".strip() if meeting else None, 'text'],
                ['Venue', v('rups_venue'), 'text'], ['Agenda', v('rups_iqp_agenda'), 'text'],
                ['Record date', v('rups_eligible_date'), 'date']]
        kind = (v('rups_iqp_type') or '').upper()
        return ('RUPSLB (extraordinary)' if 'LB' in kind else 'RUPST (annual)' if 'T' in kind else 'RUPS'), rows
    if etype == 'TENDER_OFFER':
        rows = [['Offer price', v('tender_price'), 'idr'],
                ['Shares sought', v('tender_shares'), 'shares'], ['Share of capital', v('tender_percentage'), 'pct'],
                ['Period', _period(p, 'tender_start', 'tender_end'), 'text'], ['Payment', v('tender_paydate'), 'date']]
        return 'Tender offer', rows
    if etype == 'WARRANT':
        rows = [['Exercise price', v('wrant_exc_price'), 'idr'],
                ['Exercise period', _period(p, 'wrant_exc_from', 'wrant_exc_end'), 'text'],
                ['Trading period', _period(p, 'wrant_trading_from', 'wrant_trading_end'), 'text'],
                ['Expiry', v('wrant_exc_end'), 'date']]
        return 'Warrant', rows
    return None, None


def event_rows(rows):
    """SQL rows -> file rows: the display columns, then title and detail (corporate actions only)."""
    out = []
    for r in rows:
        base, payload = list(r[:17]), r[17]
        title, detail = corporate_action(r[3], payload) if r[2] == 'CORPORATE_ACTION' else (None, None)
        out.append(base + [title, detail])
    return out


def events_doc(ticker, rows, basis=None):
    return {**({'basis': basis_block(basis)} if basis else {}),'schema_version': SCHEMA_VERSION, 'dataset': 'events', 'ticker': ticker,
            'units': {'shares_change': 'shares', 'pct_after': 'percent of shares', 'pct_change': 'percentage points',
                      'price': 'IDR per share', 'value': 'IDR'},
            'format': EVENTS_FORMAT,
            'means': {'d': 'annotation date; its meaning is in role (EX_DATE, MEETING_DATE, TRANSACTION_DATE, ...)',
                      'detail': 'corporate actions: [[label, value or null, kind], ...]; null = not in the source '
                                '(shown as Unavailable); kind: idr, idr_per_share, date, text, pct, shares',
                      'pct_flag': 'quality of the insider percentages (OK, ROUNDING, INCONSISTENT, ...)',
                      'origin': 'IDX or KSEI for insider rows'},
            'columns': EVENT_COLUMNS, **columnar(rows, EVENT_COLUMNS)}


def stream_rows(conn, sql, params, size=10_000):
    """The rows of a large statement, fetched `size` at a time (libpq 17 chunked rows; one by one with an older libpq),
    so the client library never holds the whole result while it is read."""
    with conn.cursor() as cur:
        yield from cur.stream(sql, params, size=size if psycopg.pq.version() >= 170000 else 1)


def price_pack_doc(ticker, rows):
    """pack/{ticker}/price: every published price year of the ticker in one file (EXEC-TERMINAL-SPEED)."""
    return {**price_doc(ticker, None, rows), 'dataset': 'price-pack'}


def intraday_period(bars_per_year):
    """'month' or 'year': the length of the current period of a timeframe (INTRADAY_CURRENT_MAX_BYTES)."""
    return 'month' if bars_per_year * INTRADAY_BYTES_PER_BAR > INTRADAY_CURRENT_MAX_BYTES else 'year'


def period_start(at, period, tz):
    """The period that holds the instant `at` in the exchange's zone -> (its id '2026-11' or '2026', its start)."""
    local = at.astimezone(tz)
    if period == 'month':
        return f'{local.year:04d}-{local.month:02d}', dt.datetime(local.year, local.month, 1, tzinfo=tz)
    return f'{local.year:04d}', dt.datetime(local.year, 1, 1, tzinfo=tz)


def intraday_doc(ticker, timeframe, part, rows):
    return {'schema_version': SCHEMA_VERSION, 'dataset': 'intraday', 'ticker': ticker, 'timeframe': timeframe,
            'part': part, 'units': {'t': 'bar open time, seconds since 1970-01-01 UTC',
                                    'o': 'IDR per share (index points for an index)', 'v': 'shares'},
            'columns': INTRADAY_COLUMNS, **columnar(rows, INTRADAY_COLUMNS)}


# ---- cross-sectional files (EXEC-SCREENER) --------------------------------------------------------------------------
def xsection_price_doc(columns, tickers):
    """The `price` xsection file: the columns t,d,o,h,l,c,v of every published ticker, ordered by ticker then date, and
    `tickers`, one entry per ticker in file order. A ticker's slice is its price pack's rows (xsection_slices)."""
    return {'schema_version': SCHEMA_VERSION, 'dataset': 'xsection', 'name': 'price',
            'units': {'o': 'IDR per share (index points for an index)', 'v': 'shares'},
            'means': {'t': 'ticker; rows ordered by ticker (code point order), then date',
                      'v': 'null for an index without volume',
                      'tickers': '[{t, pack_sha256, first, last, rows}] in file order: a ticker\'s slice is the rows of '
                                 'its price pack (manifest packs.price), whose sha256 is pack_sha256'},
            'columns': PRICE_XSECTION_COLUMNS, **columns, 'tickers': tickers}


def xsection_slices(doc):
    """A `price` xsection document -> (ticker, rows) per ticker in file order; rows as PRICE_SQL gives them."""
    at, cols = 0, [doc[c] for c in PRICE_XSECTION_COLUMNS[1:]]
    for entry in doc['tickers']:
        n = entry['rows']
        yield entry['t'], list(zip(*(c[at:at + n] for c in cols)))
        at += n


# ---- EXEC-MULTI-TIMEFRAME F1: the intraday cross-sectional files ----------------------------------------------------
def intraday_xsection_name(tf):
    """`intraday-5m` for a timeframe whose name fits INTRADAY_XSECTION_NAME (terminal-api's xsection name and its
    /bundle timeframe pattern), else None (the timeframe gets no file)."""
    name = f'intraday-{tf}'
    return name if isinstance(tf, str) and INTRADAY_XSECTION_NAME.fullmatch(name) else None


def session_of(ts, tz):
    """The exchange session date (YYYY-MM-DD) of a bar opened at `ts` (epoch seconds): its date in the exchange's zone,
    as the loader writes session_date (the bar's Asia/Jakarta trading date; 0 of 10,013 4h bars of BBCA, ASII and IHSG
    differ on dev 2026-12-07)."""
    return dt.datetime.fromtimestamp(ts, tz).date().isoformat()


def intraday_xsection_entry(t, rows, daily, tz):
    """The `tickers` entry of a ticker's rows (ts ascending): {t, first, last, rows, last_session, daily_last_session,
    lagging}. first and last are the epoch seconds of its first and last bar in the file, last_session the session of
    its last bar, daily_last_session `daily`, the newest session it traded in the daily table (DAILY_LAST_TRADED_SQL;
    None when it never traded), and lagging is true when its last intraday session is older than that: a series the
    loader stopped writing (one held after a split, verdict SCALE_CHANGED of apps/idx-price-cron/intraday_update.py),
    one the source stopped giving, or bars not loaded yet for the newest daily session. Derived from the daily table at
    publish time, never from a stored list (ERRORS M315 lesson)."""
    last_session = session_of(rows[-1][0], tz)
    return {'t': t, 'first': rows[0][0], 'last': rows[-1][0], 'rows': len(rows), 'last_session': last_session,
            'daily_last_session': daily, 'lagging': bool(daily and last_session < daily)}


def intraday_xsection_doc(tf, meta, columns, tickers, sessions):
    """EXEC-MULTI-TIMEFRAME F1 (UD176 A): the `intraday-{tf}` file, the newest INTRADAY_XSECTION_BARS bars of every
    published ticker that has bars of the timeframe. `meta`: timezone, utc_offset_seconds (of the newest bar, as the
    per-ticker manifest computes it) and bars_per_year (intraday_bars_per_year at publish time; UD175 B: it shifts, a
    reader records the value it used). Columns t,ts,o,h,l,c,v ordered by ticker (code point order), then ts ascending,
    strictly increasing within a ticker; `tickers` one entry per ticker in file order (intraday_xsection_entry);
    `sessions` the dates inside the file's span whose quality status is a failure (`incomplete`) or BEFORE_DEPTH."""
    return {'schema_version': SCHEMA_VERSION, 'dataset': 'intraday', 'name': intraday_xsection_name(tf), 'timeframe': tf,
            'timezone': meta['timezone'], 'utc_offset_seconds': meta['utc_offset_seconds'],
            'bars_per_year': meta['bars_per_year'], 'window_bars': INTRADAY_XSECTION_BARS,
            'units': {'ts': 'bar open time, seconds since 1970-01-01 UTC', 'o': 'IDR per share (index points for an index)',
                      'v': 'shares'},
            'means': {'t': 'ticker; rows ordered by ticker (code point order), then ts ascending (strictly increasing '
                           'within a ticker)',
                      'ts': 'the bar\'s open time, as the per-ticker intraday files\' t; its session date is its date in '
                            'timezone (utc_offset_seconds east of UTC)',
                      'o': 'the bar as price_stock_idx_intraday holds it: split-adjusted as TradingView gave it at load '
                           'time for a stock, unadjusted for the index; no pre-opening auction since 2024-12-09 (ERRORS '
                           'M315)',
                      'v': 'null when the source has no volume',
                      'window_bars': 'the newest window_bars bars of each ticker (fewer when it has fewer): cumulative '
                                     'indicators start at the window',
                      'bars_per_year': 'public.intraday_bars_per_year at publish time (252 x the mean IHSG bars of the '
                                       'COMPLETE sessions); it shifts as sessions are added (UD175 B)',
                      'tickers': '[{t, first, last, rows, last_session, daily_last_session, lagging}] in file order: '
                                 'first and last the ts of the ticker\'s first and last bar here, last_session the '
                                 'session of its last bar, daily_last_session the newest session it traded in the daily '
                                 'table (final, volume > 0; an index: its newest final row), lagging = last_session < '
                                 'daily_last_session (the intraday series stopped or is behind)',
                      'sessions': 'dates inside the file\'s span (the first bar\'s session to the newest last_session) '
                                  'in price_stock_idx_intraday_quality for this timeframe: incomplete = a status that is '
                                  'not ' + ' or '.join(INTRADAY_PASS_STATUSES) + ' (a check failed), before_depth = '
                                  f'{INTRADAY_BEFORE_DEPTH} (before the source\'s depth: only part of the stocks can '
                                  'have bars)'},
            'columns': INTRADAY_XSECTION_COLUMNS, **columns, 'tickers': tickers, 'sessions': sessions}


def intraday_xsection_slices(doc):
    """An `intraday-{tf}` document -> (ticker, rows) per ticker in file order; rows (ts, o, h, l, c, v)."""
    at, cols = 0, [doc[c] for c in INTRADAY_XSECTION_COLUMNS[1:]]
    for entry in doc['tickers']:
        n = entry['rows']
        yield entry['t'], list(zip(*(c[at:at + n] for c in cols)))
        at += n


def daily_last_traded(conn, kind):
    """{ticker: newest session it traded in the daily table} of the tickers of `kind` ({ticker: 'stock'|'index'}),
    tickers without such a row left out (DAILY_LAST_TRADED_SQL)."""
    tickers = sorted(kind)
    rows = conn.execute(DAILY_LAST_TRADED_SQL, (tickers, [kind[t] == 'index' for t in tickers])).fetchall()
    return {t: d for t, d in rows if d}


def intraday_sessions(conn, tf, lo, hi):
    """The `sessions` block of a timeframe's file over its span [lo, hi] (session dates; {} lists when the span is
    empty)."""
    out = {'incomplete': [], 'before_depth': []}
    if lo and hi:
        for d, status in conn.execute(INTRADAY_SESSIONS_SQL, (tf, lo, hi, list(INTRADAY_PASS_STATUSES))).fetchall():
            out['before_depth' if status == INTRADAY_BEFORE_DEPTH else 'incomplete'].append(d)
    return out


def action_basis_column(rows, first, through, basis_of):
    """EXEC-PRICE-DISTORTION D-5: the `basis` value of each `actions` row (read_actions order): for a price action
    (PRICE_ACTION_TYPES) whose ex date is in the Screener's broker window, from `first` (the oldest of the
    BROKER_DAY_SESSIONS newest broker dates) through `through` (the broker date, basis_through), the status broker_basis
    gives it in `basis_of(ticker)` (the events file's basis rows: terms, same, pending, unresolved), the worst of them
    when it has several rows of the same ex date and type (ACTION_BASIS_STATUSES); None for every other row (cash
    dividends, actions before the window or after the broker date, an action broker_basis has no row for). broker_basis's
    decision rule is not changed: this only copies its status, so the Screener and the events file never disagree."""
    out = []
    for t, d, typ, *_ in rows:
        if typ not in PRICE_ACTION_TYPES or not first or not through or not (first <= d <= through):
            out.append(None)
            continue
        found = {r[3] for r in basis_of(t) if r[0] == d and r[1] == typ and not basis_step_of(r)}   # an action's own rows
        out.append(next((x for x in ACTION_BASIS_STATUSES if x in found), None))
    return out


def action_step_column(rows, first, through, basis_of):
    """Check C1207 (B01): the `basis_step` value of each `actions` row: for a price action whose ex date is in the
    Screener's broker window (first through through, as action_basis_column), the date of its broker step row in
    `basis_of(ticker)` (the row whose step_of is the action's ex date, of its type: the session its broker lots change basis
    on, before the ex date) when that date is in the window too; None for every other row."""
    out = []
    for t, d, typ, *_ in rows:
        if typ not in PRICE_ACTION_TYPES or not first or not through or not (first <= d <= through):
            out.append(None)
            continue
        steps = sorted(r[0] for r in basis_of(t) if basis_step_of(r) == d and r[1] == typ and first <= r[0] <= through)
        out.append(steps[-1] if steps else None)
    return out


def action_basis_problems(doc, events_basis=None):
    """verify's check of the `basis` column of an `actions` file (an older file without it has none to check): one value
    per row, each None or a status of ACTION_BASIS_STATUSES, None on every row that is not a price action; with
    `events_basis` (ticker -> the basis rows its published events file holds, [ex, type, factor, status, ...]) every value
    is also the status action_basis_column takes from them (re-check 2026-11-25, finding V: a wrong but valid status, terms
    read as same, removed the Screener's marks unseen)."""
    if ACTION_BASIS_COLUMN not in doc.get('columns', []):
        return []
    b, types = doc.get(ACTION_BASIS_COLUMN), doc.get('type', [])
    if not isinstance(b, list) or len(b) != len(types):
        return ['the basis column does not hold one value per row']
    bad = [k for k, (x, typ) in enumerate(zip(b, types))
           if x is not None and (x not in ACTION_BASIS_STATUSES or typ not in PRICE_ACTION_TYPES)]
    out = [f'basis of row {k + 1} is {b[k]!r} for a {types[k]}' for k in bad[:5]]
    if events_basis is not None:
        for k, (t, d, typ, x) in enumerate(zip(doc.get('t', []), doc.get('d', []), types, b)):
            if x is None:
                continue
            found = {r[3] for r in events_basis(t) if r[0] == d and r[1] == typ and not basis_step_of(r)}
            want = next((s for s in ACTION_BASIS_STATUSES if s in found), None)
            if want != x:
                out.append(f'basis of row {k + 1} ({t} {d} {typ}) is {x!r}, its events file says {want!r}')
                if len(out) >= 10:
                    break
    # check C1207 (B01): `basis_step`, when the file has it: a date or None, None on every row that is not a price action,
    # and with `events_basis` a step row of that action in its events file
    if ACTION_STEP_COLUMN in doc.get('columns', []):
        st = doc.get(ACTION_STEP_COLUMN)
        if not isinstance(st, list) or len(st) != len(types):
            return out + ['the basis_step column does not hold one value per row']
        for k, (t, d, typ, x) in enumerate(zip(doc.get('t', []), doc.get('d', []), types, st)):
            if x is None:
                continue
            if not (isinstance(x, str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', x) and x < d and typ in PRICE_ACTION_TYPES):
                out.append(f'basis_step of row {k + 1} is {x!r} for a {typ} dated {d}')
            elif events_basis is not None and not any(r[0] == x and r[1] == typ and basis_step_of(r) == d for r in events_basis(t)):
                out.append(f'basis_step of row {k + 1} ({t} {d} {typ}) is {x!r}, its events file has no such step row')
            if len(out) >= 10:
                break
    return out


def block_basis_rows(b):
    """The rows of a published events file's basis block in basis_short's form ([ex, type, factor, status], `step_of` a
    fifth element on a broker step row); None when it is no such block."""
    if not (isinstance(b, dict) and all(isinstance(b.get(c), list) for c in ('ex', 'type', 'factor', 'status'))):
        return None
    of = b.get('step_of') if isinstance(b.get('step_of'), list) and len(b['step_of']) == len(b['ex']) else [None] * len(b['ex'])
    return [list(r[:4]) + ([r[4]] if r[4] else []) for r in zip(b['ex'], b['type'], b['factor'], b['status'], of)]


def events_basis_rows(bucket, ticker):
    """The basis rows the ticker's published events file holds (block_basis_rows; [] without a file or a block)."""
    m = bucket.get_json(f'manifest/{ticker}.json') or {}
    key = m.get('datasets', {}).get('events', {}).get('files', {}).get('all', {}).get('key')
    return block_basis_rows(((key and bucket.get_json(key[len(PREFIX) + 1:])) or {}).get('basis')) or []


def xsection_mcap_doc(rows, as_of):
    """The `mcap` xsection file (EXEC-MCAP M5-4): rows (ticker, market_cap, free_float_pct) as columns."""
    return {'schema_version': SCHEMA_VERSION, 'dataset': 'xsection', 'name': 'mcap', 'as_of': as_of,
            'units': {'market_cap': 'IDR', 'free_float_pct': 'percent'},
            'means': {'market_cap': 'market cap on as_of: public.stock_market_cap (the newest final daily row of the market\'s '
                                    '20 sessions through as_of that holds one; TradingView daily, or quarter/year share '
                                    'counts for history)',
                      'free_float_pct': 'the newest free float (TradingView\'s definition) at or before as_of; null '
                                        'without one'},
            'columns': MCAP_XSECTION_COLUMNS, **columnar(rows, MCAP_XSECTION_COLUMNS)}


def xsection_actions_doc(rows, basis=None, steps=None):
    """The `actions` xsection file: the corporate actions the screener reads on their ex dates (P4 price breaks; cash
    dividends for Phase 2), from the first published price year on, future ex dates included. Readers apply their own
    rules and windows (the price-break rule's ADJUSTED_HISTORY_BOUNDARY lives in the backtest core, engine.ts).
    EXEC-PRICE-DISTORTION D-5: `basis` (action_basis_column) is an additive column after ACTION_COLUMNS, and check C1207
    (B01) `basis_step` (action_step_column) the last; None everywhere when not given."""
    basis = [None] * len(rows) if basis is None else list(basis)
    steps = [None] * len(rows) if steps is None else list(steps)
    if len(basis) != len(rows) or len(steps) != len(rows):
        raise ValueError('xsection_actions_doc: one basis and one basis_step value per row')
    return {'schema_version': SCHEMA_VERSION, 'dataset': 'xsection', 'name': 'actions',
            'units': {'ratio_old': 'shares', 'ratio_new': 'shares', 'amount_per_share': 'currency per share'},
            'means': {'d': 'ex date (idx_event_annotation annotation_date, role EX_DATE)',
                      'type': 'event_type: DIVIDEND is a cash dividend; ' + ', '.join(PRICE_ACTION_TYPES) +
                              ' change the share count (datafile.ts PRICE_ACTION_TYPES)',
                      'ratio_old': 'shares held before a split or reverse split, or that entitle to ratio_new (bonus, '
                                   'rights)',
                      'ratio_new': 'shares after a split or reverse split, or bonus or rights shares received, for '
                                   'ratio_old',
                      'amount_per_share': 'cash dividend per share in currency; for RIGHT_ISSUE the exercise price',
                      'basis': 'the broker lot basis of a price action whose ex date is in the Screener\'s broker window '
                               f'(the oldest of the {BROKER_DAY_SESSIONS} newest broker dates through the broker date), '
                               'the events file\'s basis status: terms (the prices carry the action, the broker lots '
                               'before it do not), same (one basis), pending (its window after ex is not complete yet), '
                               'unresolved (neither); null on every other row (cash dividends, actions outside that '
                               'window); a reader marks a Flow value that reads the lots across a status other than same',
                      'basis_step': 'the session a price action\'s broker lots change basis on when that is not its ex '
                                    'date (a broker range downloaded again after a split or bonus share: the lots before it '
                                    'on the old basis), when it is in the same window; null on every other row; a reader '
                                    'marks a Flow value that reads the lots across it',
                      'null': "not in the source; the source's 0 (Stockbit's unknown) is published as null"},
            'columns': XSECTION_ACTION_COLUMNS, **columnar(rows, ACTION_COLUMNS), ACTION_BASIS_COLUMN: basis,
            ACTION_STEP_COLUMN: steps}


def read_actions(conn, kind, first_year):
    """The rows of the `actions` file in ticker, ex date, type and event key order, and the number of rows whose ticker
    the terminal does not publish (left out, as their event files are)."""
    rows, outside = [], 0
    for t, d, typ, r_old, r_new, amount, currency, event_key in conn.execute(
            XSECTION_ACTIONS_SQL, (list(ACTION_TYPES), f'{first_year}-01-01')).fetchall():
        if t not in kind:
            outside += 1
            continue
        # 0 is the source's "unknown" for a number, as in the events files (_val)
        rows.append((t, d, typ, r_old or None, r_new or None, amount or None, currency, event_key))
    rows.sort(key=lambda r: (r[0], r[1], r[2], r[7]))
    return [r[:7] for r in rows], outside


def whole(v):
    """A number as a broker day file writes it (P4_BROKER_DAYS.md 1): a whole number as an integer (1234, not 1234.0)."""
    return int(v) if isinstance(v, float) and v.is_integer() else v


def day_stamp(rows=0, bv=0, sv=0, h=0):
    """The per-date stamp in state.json broker_day_stamps: rows, the sums of buy and sell value and the sum of the row
    hashes (BROKER_DAY_STAMPS_SQL; a date without stock rows has the zero stamp)."""
    return f'rows={rows};bv={bv};sv={sv};h={h}'


def sweep_dates(window):
    """The dates whose stamps the sweep run compares (EXEC-BROKER-PNL BP-SVC): the newest BROKER_DAY_SESSIONS of the
    window, and of the older ones the slice of BROKER_DAY_SWEEP_SLICE dates whose turn it is (the window's length picks
    it, so each new broker date moves the turn on: every older date is compared once in a round of slices)."""
    newest, older = window[-BROKER_DAY_SESSIONS:], window[:-BROKER_DAY_SESSIONS]
    if not older:
        return list(newest)
    turn = len(window) % math.ceil(len(older) / BROKER_DAY_SWEEP_SLICE)
    return older[turn * BROKER_DAY_SWEEP_SLICE:(turn + 1) * BROKER_DAY_SWEEP_SLICE] + list(newest)


def broker_day_doc(date, rows):
    """EXEC-SCREENER-FLOW-CANDLES P4 (user 2026-11-07; P4_BROKER_DAYS.md section 1): the `broker-YYYY-MM-DD` xsection file
    of one Feature 05 trade date. `rows` are BROKER_DAY_SQL rows (ticker, broker, investor_type, market_board, bv, sv, bl,
    sl, source_balance_gap, bf, sf) in any order; the file holds them ordered by ticker (code point order), broker,
    investor type and board (the primary key order), `tickers` [{t, rows}] in that order, b/i/m as indices into
    `brokers` (this file's codes, sorted), `investor_types` and `boards` (fixed, the table's CHECKs), whole numbers as
    integers, `gap` the [ticker, board] pairs whose source_balance_gap is true (as broker_doc), and `check` the rows and
    the sums of bv and sv (floats) a reader recomputes. An investor type or board outside the CHECKs is a KeyError: the
    date fails and keeps its previous file."""
    rows = sorted(rows, key=lambda r: r[:4])
    brokers = sorted({r[1] for r in rows})
    at_b = {b: n for n, b in enumerate(brokers)}
    at_i = {v: n for n, v in enumerate(BROKER_DAY_INVESTOR_TYPES)}
    at_m = {v: n for n, v in enumerate(BROKER_DAY_BOARDS)}
    tickers = []
    for r in rows:
        if tickers and tickers[-1]['t'] == r[0]:
            tickers[-1]['rows'] += 1
        else:
            tickers.append({'t': r[0], 'rows': 1})
    cols = {'b': [at_b[r[1]] for r in rows], 'i': [at_i[r[2]] for r in rows], 'm': [at_m[r[3]] for r in rows],
            'bv': [whole(r[4]) for r in rows], 'sv': [whole(r[5]) for r in rows], 'bl': [whole(r[6]) for r in rows],
            'sl': [whole(r[7]) for r in rows], 'bf': [freq(r[9]) for r in rows], 'sf': [freq(r[10]) for r in rows]}
    gap = sorted({(r[0], r[3]) for r in rows if r[8]})
    return {'schema_version': SCHEMA_VERSION, 'dataset': 'xsection', 'name': f'broker-{date}', 'date': date,
            'source': F05,
            'units': {'bv': 'IDR', 'sv': 'IDR', 'bl': 'lots (100 shares; odd lots as fractions)', 'sl': 'lots',
                      'bf': 'buy transactions', 'sf': 'sell transactions'},
            'means': {'date': 'the Feature 05 trade date of every row of this file',
                      'rows': 'one row per stock, broker, investor type and board, ordered by ticker (code point order), '
                              'broker, investor type and board (the primary key order); only stocks of the universe',
                      'tickers': '[{t, rows}] in file order: the column arrays hold the rows of every ticker back to back',
                      'b': 'index into brokers (the distinct broker codes of this file, sorted)',
                      'i': 'index into investor_types: the source investor identity (Foreign/Domestic), not broker '
                           'domicile',
                      'm': 'index into boards: the market board of the row',
                      'bv': 'gross buy value', 'sv': 'gross sell value', 'bl': 'lots bought', 'sl': 'lots sold',
                      'bf': 'number of buy transactions; null when the source has none',
                      'sf': 'number of sell transactions; null when the source has none',
                      'numbers': 'a whole number is written as an integer (1234, not 1234.0)',
                      'gap': '[ticker, board] pairs whose total buy value over all brokers differs from the total sell '
                             'value in the source (source_balance_gap, ERRORS M157), sorted',
                      'check': 'rows, and the sums of bv and sv over the file (floats): a reader recomputes them'},
            'brokers': brokers, 'investor_types': list(BROKER_DAY_INVESTOR_TYPES), 'boards': list(BROKER_DAY_BOARDS),
            'tickers': tickers, 'columns': BROKER_DAY_COLUMNS, **cols, 'gap': [list(g) for g in gap],
            'check': {'rows': len(rows), 'bv': math.fsum(r[4] for r in rows), 'sv': math.fsum(r[5] for r in rows)}}


def broker_day_rows(doc):
    """A broker day document -> (its rows (ticker, broker, investor_type, board, bv, sv, bl, sl, bf, sf) in file order,
    its gap pairs), decoded through its own tables; ValueError when its arrays or indices do not fit (verify)."""
    n = len(doc['b'])
    if (doc['columns'] != BROKER_DAY_COLUMNS or any(len(doc[c]) != n for c in BROKER_DAY_COLUMNS)
            or sum(t['rows'] for t in doc['tickers']) != n):
        raise ValueError('the arrays do not fit')
    tables = {'b': doc['brokers'], 'i': doc['investor_types'], 'm': doc['boards']}
    if any(not (isinstance(x, int) and 0 <= x < len(tables[c])) for c in tables for x in doc[c]):
        raise ValueError('an index outside its table')
    tickers = [t['t'] for t in doc['tickers'] for _ in range(t['rows'])]
    rows = [(t, tables['b'][b], tables['i'][i], tables['m'][m], *rest)
            for t, b, i, m, *rest in zip(tickers, *(doc[c] for c in BROKER_DAY_COLUMNS))]
    return rows, [tuple(g) for g in doc['gap']]


def _count(v, least):
    return isinstance(v, int) and not isinstance(v, bool) and v >= least


def index_entries(raw, pattern, dropped):
    """The usable entries of a state.json file index: {name: ({key, sha256, bytes, rows}, the raw entry)} whose key is
    the object of that name of the index's family (`pattern`, indexed_key) named by the first 16 hex of its sha256 (64
    lowercase hex), with whole bytes >= 1 and rows >= 0. Anything else is dropped (logged as `dropped`): neither carried
    forward nor protected from collect_garbage."""
    out = {}
    for name, e in (raw.items() if isinstance(raw, dict) else ()):
        key = e.get('key') if isinstance(e, dict) else None
        m = pattern.fullmatch(key[len(PREFIX) + 1:]) if isinstance(key, str) and key.startswith(f'{PREFIX}/') else None
        sha = e.get('sha256') if m else None
        if (m and m.group(1) == name and isinstance(sha, str) and SHA256.fullmatch(sha) and sha[:16] == m.group(2)
                and _count(e.get('bytes'), 1) and _count(e.get('rows'), 0)):
            out[name] = ({'key': key, 'sha256': sha, 'bytes': e['bytes'], 'rows': e['rows']}, e)
        else:
            log(dropped, name=str(name)[:40])
    return out


def xsection_entries(raw):
    """The usable entries of a state.json `xsection` index: {name: {key, sha256, bytes, rows, as_of}} (index_entries,
    plus `as_of`: a string of at most 64 characters, else None). This is exactly what terminal-api's xsection_index
    serves (a test holds the two equal), so the index collect_garbage protects is the one terminal-api serves."""
    out = {}
    for name, (entry, e) in index_entries(raw, XSECTION_KEY, 'xsection_entry_dropped').items():
        as_of = e.get('as_of')
        out[name] = {**entry, 'as_of': as_of if isinstance(as_of, str) and len(as_of) <= 64 else None}
    return out


def ref_entries(raw):
    """EXEC-MU-RUNTIME T5: the usable entries of a state.json `refs` index: {name: {key, sha256, bytes, rows}}
    (index_entries; key `v1/ref/<name>.<16 hex>.json.gz`). A reference file has no data date of its own, so its entry
    has no `as_of`: the publication's `finished_at` dates it."""
    return {name: entry for name, (entry, _) in index_entries(raw, REF_KEY, 'ref_entry_dropped').items()}


RADAR_KEY = indexed_key('radar')


def page_entries(raw, family):
    """EXEC-RADAR R5, EXEC-OVERVIEW: the usable entries of a page family's state.json index (radar, overview), read as
    the xsection index is (index_entries plus `as_of`); terminal-api's page index keeps exactly these (a test holds the
    two equal)."""
    out = {}
    for name, (entry, e) in index_entries(raw, PAGE_KEYS[family], f'{family}_entry_dropped').items():
        as_of = e.get('as_of')
        out[name] = {**entry, 'as_of': as_of if isinstance(as_of, str) and len(as_of) <= 64 else None}
    return out


def radar_entries(raw):
    return page_entries(raw, 'radar')


def overview_entries(raw):
    return page_entries(raw, 'overview')


def watchlist_entries(raw):
    return page_entries(raw, 'watchlist')


def sector_entries(raw):
    return page_entries(raw, 'sector')


def corp_actions_entries(raw):
    return page_entries(raw, 'corp_actions')


def broker_pnl_entries(raw):
    return page_entries(raw, 'broker_pnl')


def leaderboard_entries(raw):
    return page_entries(raw, 'leaderboard')


def volatile_entries(raw):
    return page_entries(raw, 'volatile')


# The EDGE pages whose files the publisher builds from the database (one mechanism, publish_page): family -> module.
# A module gives MAINTAINED_BY, UNAVAILABLE, available(conn), busy(conn), stamp(conn) and files(conn, names, lists,
# stream, carry, previous, present) -> (files, kept names, carry).
PAGES = {'radar': radar, 'overview': overview, 'watchlist': watchlist, 'sector': sector, 'corp_actions': corp_actions,
         'broker_pnl': broker_pnl, 'leaderboard': leaderboard,   # leaderboard after overview: it reads overview-stocks
         'volatile': volatile}                                   # UD664: no page of its own, an indicator's bars; read from this run's prices
OVERVIEW_KEY = indexed_key('overview')
WATCHLIST_KEY = indexed_key('watchlist')
SECTOR_KEY = indexed_key('sector')             # EXEC-SECTOR-ANALYSIS (user go 2026-11-26)
CORP_ACTIONS_KEY = indexed_key('corp_actions')  # EXEC-CORP-ACTION (user go 2026-11-30)
BROKER_PNL_KEY = indexed_key('broker_pnl')      # EXEC-BROKER-PNL (user go 2026-12-05)
LEADERBOARD_KEY = indexed_key('leaderboard')    # EXEC-LEADERBOARD (user go 2026-12-07)
VOLATILE_KEY = indexed_key('volatile')          # UD664 (user go 2026-12-26)
PAGE_KEYS = {'radar': RADAR_KEY, 'overview': OVERVIEW_KEY, 'watchlist': WATCHLIST_KEY, 'sector': SECTOR_KEY,
             'corp_actions': CORP_ACTIONS_KEY, 'broker_pnl': BROKER_PNL_KEY, 'leaderboard': LEADERBOARD_KEY,
             'volatile': VOLATILE_KEY}


# The families whose objects a state.json index names instead of a manifest: family -> (state.json field, key pattern,
# entries reader). collect_garbage treats every one alike (one mechanism). radar: EXEC-RADAR R5.
INDEXED = {'xsection': ('xsection', XSECTION_KEY, xsection_entries), 'ref': ('refs', REF_KEY, ref_entries),
           'radar': ('radar', RADAR_KEY, radar_entries), 'overview': ('overview', OVERVIEW_KEY, overview_entries),
           'watchlist': ('watchlist', WATCHLIST_KEY, watchlist_entries),
           'sector': ('sector', SECTOR_KEY, sector_entries),
           'corp_actions': ('corp_actions', CORP_ACTIONS_KEY, corp_actions_entries),
           'broker_pnl': ('broker_pnl', BROKER_PNL_KEY, broker_pnl_entries),
           'leaderboard': ('leaderboard', LEADERBOARD_KEY, leaderboard_entries),
           'volatile': ('volatile', VOLATILE_KEY, volatile_entries)}
# the modes that rebuild a page's files are the module's MAINTAINED_BY (radar.py, overview.py); every other mode
# carries its index forward unchanged


# --- the bucket's answers: what is asked again (one text in apps/asset-publisher/publisher.py, apps/terminal-publisher/
# publisher.py and apps/terminal-api/app/bucket.py: scripts/tests/test_bucket_rule.py holds the three equal) ---
# An answer of the bucket that asking again cannot change: the request itself is refused (moved, not allowed, no such
# object, a failed precondition, a range or a method the bucket does not serve). Every other failed answer is asked
# again, and so is a failure of the transport (ERRORS M263, M1155): which codes are passing is the provider's own matter
# and changes (RequestCanceled is in none of botocore's lists); a passing answer taken as final ends a run or a request,
# and a final answer asked again costs the delays once.
FINAL_STATUS = frozenset({301, 302, 303, 304, 307, 308, 401, 403, 404, 405, 410, 412, 416, 501})
# the transport's families by the name of a class in the error's ancestry: botocore's own transient classes
# (botocore.retries.standard) and a body cut short. By name, so a new member of a family is covered and reading the rule
# needs no botocore.
TRANSPORT = frozenset({'HTTPClientError', 'ConnectionError', 'IncompleteReadError'})


def answer_of(error):
    """(code, HTTP status) of a failed answer of the bucket; None when the error is not an answer of the bucket."""
    response = getattr(error, 'response', None)
    if not isinstance(response, dict):
        return None
    code = str((response.get('Error') or {}).get('Code') or '')
    status = (response.get('ResponseMetadata') or {}).get('HTTPStatusCode')
    if not isinstance(status, int):
        status = int(code) if code.isdigit() else None      # a HEAD's answer names its status as its code
    return code, status


def transient(error):
    """Whether asking the bucket again may mend it: any failed answer HTTP does not call final, and the transport."""
    answer = answer_of(error)
    if answer is not None:
        return answer[1] not in FINAL_STATUS
    return any(c.__name__ in TRANSPORT for c in type(error).__mro__)
# --- end of the rule ---


def retried(call, sleep=None, what=None):
    """call() again after each of BUCKET_RETRY_DELAYS while it fails transiently (ERRORS M263). `what` names the
    request in the log line (a listing: its prefix and page)."""
    for delay in BUCKET_RETRY_DELAYS:
        try:
            return call()
        except Exception as e:  # noqa: BLE001 - classified below; anything else is raised as it is
            if not transient(e):
                raise
            code, status = answer_of(e) or ('', None)               # no key, no text of the answer
            log('bucket_retry', error=type(e).__name__, code=code, status=status, wait_seconds=delay, **({'request': what} if what else {}))
            (sleep or time.sleep)(delay)
    return call()


class Bucket:
    def __init__(self):
        import boto3
        from botocore.config import Config
        self.name = os.environ['TERMINAL_BUCKET_NAME']
        self.s3 = boto3.client(
            's3', endpoint_url=os.environ['TERMINAL_BUCKET_ENDPOINT'], region_name=os.environ['TERMINAL_BUCKET_REGION'],
            aws_access_key_id=os.environ['TERMINAL_BUCKET_ACCESS_KEY_ID'],
            aws_secret_access_key=os.environ['TERMINAL_BUCKET_SECRET_ACCESS_KEY'],
            config=Config(s3={'addressing_style': 'virtual'}, signature_version='s3v4',
                          retries={'max_attempts': BUCKET_ATTEMPTS}, connect_timeout=BUCKET_CONNECT_SECONDS,
                          read_timeout=BUCKET_READ_SECONDS, max_pool_connections=max(10, 2 * bucket_threads())))

    def put(self, key, body, content_type):
        retried(lambda: self.s3.put_object(
            Bucket=self.name, Key=f'{PREFIX}/{key}', Body=body, ContentType=content_type,
            CacheControl='private, max-age=0' if key.endswith('.json') else 'private, max-age=31536000'))

    def list(self, deadline=None, prefix=''):
        """Every object under v1/{prefix}: {key without v1/: (last modified, bytes)}; TimeoutError past `deadline`
        (time.monotonic()). LIST_PAGE_KEYS keys a page; one `listed` log line per listing, and a `list_page_slow` line
        for a page slower than SLOW_PAGE_SECONDS (ERRORS M301: the cleanup's listing hung from the publisher)."""
        out, token, pages, started, slowest = {}, None, 0, time.monotonic(), 0.0
        while True:
            if deadline is not None and time.monotonic() > deadline:
                raise TimeoutError('bucket listing took too long')
            kw = {'Bucket': self.name, 'Prefix': f'{PREFIX}/{prefix}', 'MaxKeys': LIST_PAGE_KEYS,
                  **({'ContinuationToken': token} if token else {})}
            asked = time.monotonic()
            page = retried(lambda: self.s3.list_objects_v2(**kw), what=f'list {prefix or "/"} page {pages}')
            took = time.monotonic() - asked
            slowest = max(slowest, took)
            if took > SLOW_PAGE_SECONDS:
                log('list_page_slow', prefix=prefix, page=pages, keys=len(page.get('Contents', [])), seconds=round(took, 1))
            pages += 1
            for o in page.get('Contents', []):
                out[o['Key'][len(PREFIX) + 1:]] = (o['LastModified'], o['Size'])
            token = page.get('NextContinuationToken') if page.get('IsTruncated') else None
            if not token:
                log('listed', prefix=prefix, pages=pages, keys=len(out), seconds=round(time.monotonic() - started, 1),
                    slowest_page_seconds=round(slowest, 1))
                return out

    def delete(self, keys):
        """Delete keys (without the prefix) in batches of DELETE_BATCH_KEYS, DELETE_THREADS batches at a time (ERRORS
        M301: one 1,000-key request did not answer within BUCKET_READ_SECONDS, three times). A batch is asked again on
        a transient error (deleting a key already gone is harmless) and logged with its size and seconds. Returns the
        keys the bucket did not delete: the ones it reported, and every key of a batch that still failed."""
        batches = [keys[i:i + DELETE_BATCH_KEYS] for i in range(0, len(keys), DELETE_BATCH_KEYS)]

        def one(n, batch):
            asked = time.monotonic()
            try:
                answer = retried(lambda: self.s3.delete_objects(Bucket=self.name, Delete={
                    'Objects': [{'Key': f'{PREFIX}/{k}'} for k in batch], 'Quiet': True}), what=f'delete batch {n}')
            except Exception as e:  # noqa: BLE001 - the batch stays for the next cleanup; the class only, no detail
                log('delete_batch_failed', batch=n, keys=len(batch), first=batch[0], error=type(e).__name__,
                    seconds=round(time.monotonic() - asked, 1))
                return list(batch)
            failed = [e['Key'][len(PREFIX) + 1:] for e in answer.get('Errors', [])]
            log('delete_batch', batch=n, keys=len(batch), first=batch[0], last=batch[-1], not_deleted=len(failed),
                seconds=round(time.monotonic() - asked, 1))
            return failed

        if not batches:
            return []
        with ThreadPoolExecutor(max_workers=min(DELETE_THREADS, len(batches))) as pool:
            return [k for failed in pool.map(lambda nb: one(*nb), enumerate(batches)) for k in failed]

    def get_raw(self, key):
        try:
            return retried(lambda: self.s3.get_object(Bucket=self.name, Key=f'{PREFIX}/{key}')['Body'].read())
        except self.s3.exceptions.NoSuchKey:
            return None

    def get_json(self, key):
        body = self.get_raw(key)
        if body is None:
            return None
        return json.loads(gzip.decompress(body) if key.endswith('.gz') else body)


class Uploads:
    """EXEC-PUBLISHER-SPEED (user go 2026-10-29, ERRORS M301): the run's bucket puts, `threads` at a time. One at a time
    they were most of the 55-minute run of 2026-10-29 (about 2,500 puts at about 0.55 s each, sfo to sin). The run keeps
    building files (database statements stay on its one connection, in order) while earlier puts are in flight; at most
    4 x threads puts wait, so a backfill's memory stays bounded. `wait` is the barrier between the steps whose order
    readers rely on (data files and packs, then manifests, then state.json): it returns once every put asked so far is
    in the bucket and raises the first failure, so the run stops before a manifest or state.json can name an object that
    was not written. After a failure no new put is asked. threads 1: every put at once, in order, as before."""

    def __init__(self, bucket, threads):
        self.bucket, self.threads = bucket, threads
        self.pool, self.futures, self.error, self.error_key = None, [], None, None
        self.slots = threading.BoundedSemaphore(4 * threads)

    def put(self, key, body, content_type):
        if self.error is not None:
            raise self.error
        if self.threads <= 1:
            try:
                self.bucket.put(key, body, content_type)
            except Exception as e:
                self.error, self.error_key = e, key
                raise
            return
        if self.pool is None:
            self.pool = ThreadPoolExecutor(self.threads, thread_name_prefix='put')
        self.slots.acquire()
        try:
            future = self.pool.submit(self.bucket.put, key, body, content_type)
        except BaseException:
            self.slots.release()
            raise
        future.key = key
        future.add_done_callback(self._done)
        self.futures.append(future)

    def _done(self, future):
        self.slots.release()
        if not future.cancelled():
            self._failed(future.exception(), future.key)

    def _failed(self, error, key):
        if error is not None and self.error is None:
            self.error, self.error_key = error, key

    def wait(self):
        futures, self.futures = self.futures, []
        for future in futures:
            if not future.cancelled():
                # the exception future.exception() returns, not only the one _done records: Future.set_exception wakes
                # this wait before it runs the done callbacks, so a barrier relying on _done alone could let a failed
                # put through (review 2026-10-29)
                self._failed(future.exception(), future.key)
        if self.error is not None:
            raise self.error

    def close(self):
        """End the pool (a failed run: the puts not started are dropped); a later run starts a new one."""
        if self.pool is not None:
            self.pool.shutdown(wait=True, cancel_futures=True)
        self.pool, self.futures, self.error, self.error_key = None, [], None, None
        self.slots = threading.BoundedSemaphore(4 * self.threads)


class Publisher:
    def __init__(self, conn, bucket, today=None, get=None, clock=None, threads=None, delete_after=None):
        self.conn, self.bucket = conn, bucket
        self.get = get or fetch                                  # HTTP for the logo sources (tests pass a fake)
        self.clock = clock or (lambda: dt.datetime.now(dt.timezone.utc))   # collect_garbage's grace (tests pass a fake)
        # first_year/last_year: the broker window (TERMINAL_YEARS). Price is small (~2 KB per ticker-year) and is
        # published from its first stored year, so browser indicators start where Feature 04 does (user 2026-10-25).
        self.first_year, self.last_year = window(today)
        self.price_first_year = None
        self.broker_first_year = None
        self.manifests = {}
        self.changed = set()                                      # (dataset, ticker, year) written or removed this run
        self.written = 0
        self.broker_behind = None                          # final price sessions after the broker data (run())
        # EXEC-BACKTEST-REVAMP P9: the broker basis of the tickers measured this run, the broker date it is measured
        # through (run()), and the daily report's actions that need attention
        self.basis_cache, self.basis_through, self.basis_report, self.basis_breaks = {}, None, [], []
        self.intraday_off = []                              # the sessions off the daily scale (intraday_scale)
        self.daily_off = []                                 # the daily candles adjusted twice (daily_scale)
        self.bytes = 0
        self.xsection = {}                                  # the index written into state.json (run())
        self.xsection_failed = []                           # xsection files whose rebuild failed (their entry kept)
        # EXEC-SCREENER-FLOW-CANDLES P4: state.json's publisher-private broker day fields (publish_broker_days)
        self.broker_days_checked_at = None                  # the newest broker round finished_at taken into account
        self.broker_files_checked_at = None                 # the same for the per-ticker files (changed_broker_years)
        self.broker_day_stamps = {}                         # date -> day_stamp of the dates built or checked
        self.broker_days_failed = []                        # dates whose file failed (entry kept), or ['plan']
        self.ref_written = {}                               # name -> the bytes put under its fixed key this run
        self.refs = {}                                      # the `refs` index written into state.json (index_refs)
        self.refs_failed = []                               # reference files whose content copy failed (entry kept)
        # EXEC-RADAR R5, EXEC-OVERVIEW: per page family, the index written into state.json, what it was built from,
        # the step that failed (the previous index is kept) and what the next run may reuse (publish_page)
        self.pages = {f: {'index': {}, 'stamp': None, 'failed': None, 'carry': None} for f in PAGES}
        self.threads = threads or bucket_threads()          # EXEC-PUBLISHER-SPEED: bucket requests in parallel
        self.delete_after = max(MIN_DELETE_AFTER_SECONDS, int(delete_after or os.environ.get('TERMINAL_DELETE_AFTER_SECONDS')
                                                              or DELETE_AFTER_SECONDS))
        self.uploads = Uploads(bucket, self.threads)
        self.stage = 'start'                                # the step the run is in (alerts, the done line's phases)
        self.phases = {}                                    # step -> seconds (the done line)
        self.previous_finished = None                       # state.json finished_at when the run started (alerts)
        self.loaded_named = {}                              # ticker -> the keys its manifest named when it was read
        self.saved = set()                                  # the tickers whose manifest this run put (replaced_keys)
        self.replaced = None                                # the keys this run's publication stopped naming (run())
        self.finished_at = None                             # this run's state.json finished_at (still_current)
        self.intraday_seen = None                           # the newest change record this run published (state.json)
        self.intraday_snapshot = None                       # what had been committed when it read them (state.json)
        self.market_tz = None                               # the exchange's zone (intraday periods and offsets)
        # EXEC-MULTI-TIMEFRAME F1: state.json `intraday` ({tf: {through, bars_per_year}} of the published intraday-{tf}
        # files, served on terminal-api /state) and the publisher-private `intraday_xsection_stamps` ({tf: stamp})
        self.intraday_state, self.intraday_stamps = {}, {}
        self.edge_algo_failed = []                          # FUTURE_PLAN EDGE-ALGO-FLOW: ['edge_algo'] when its step failed
        self.trade_flow_failed = []                         # EXEC-TRADE-FLOW-IND: ['trade_flow'] when its step failed
        self.heat = None                                    # UD664: volatile.Heat, filled while the `price` file is built
        self.trade_stamp, self.trade_unchanged = None, False   # the digest of the table's stamps; equal to the last run's
        self.trade_first_year = None                        # the first year of the trade flow table, once read

    def step(self, name):
        """Enter step `name`; the time since the previous step is booked on that one (the done line's phases)."""
        now = time.monotonic()
        if getattr(self, '_step_at', None) is not None:
            self.phases[self.stage] = round(self.phases.get(self.stage, 0) + now - self._step_at, 1)
        self.stage, self._step_at = name, now

    # ---- manifests -------------------------------------------------------------------------------------------
    def manifest(self, ticker):
        if ticker not in self.manifests:
            self.keep_manifest(ticker, self.bucket.get_json(f'manifest/{ticker}.json'))
        return self.manifests[ticker]

    def keep_manifest(self, ticker, m):
        """A manifest as read from the bucket, and the keys it names then (loaded_named: what this run may find replaced,
        delete_replaced); a ticker without one starts empty."""
        self.manifests[ticker] = m or {'schema_version': SCHEMA_VERSION, 'ticker': ticker, 'datasets': {}}
        self.loaded_named[ticker] = named_keys(m)

    def load_manifests(self, tickers):
        """The manifests of `tickers` not read yet, `threads` at a time (EXEC-PUBLISHER-SPEED: one at a time, the 845 of
        2026-10-29 took 8.7 minutes, \"the slow part of planning\"). A ticker without one starts empty, as in `manifest`;
        a failed read ends the run, as before."""
        todo = [t for t in dict.fromkeys(tickers) if t not in self.manifests]
        if not todo:
            return
        read = lambda t: self.bucket.get_json(f'manifest/{t}.json')
        if self.threads <= 1:
            found = map(read, todo)
        else:
            with ThreadPoolExecutor(self.threads, thread_name_prefix='get') as ex:
                found = list(ex.map(read, todo))
        for t, m in zip(todo, found):
            self.keep_manifest(t, m)

    def unsaved(self):
        """The tickers whose manifest names other files than the bucket's does (read, then edited in memory). What must be
        saved is derived here, from the manifests themselves: a step that fails after it changed some of them returns no
        list, and its new files were then named nowhere while the replaced ones were deleted (ERRORS M1416)."""
        return {t for t, m in self.manifests.items() if named_keys(m) != self.loaded_named.get(t, set())} - self.saved

    def save_manifest(self, ticker, data_through):
        m = self.manifest(ticker)
        m['window'] = {'first_year': self.first_year, 'last_year': self.last_year,
                       'price_first_year': self.price_first_year, 'broker_first_year': self.broker_first_year}
        for dataset, through in data_through.items():
            ds = m['datasets'].setdefault(dataset, {'files': {}})
            first = self.dataset_first_year(dataset)
            ds['data_through'] = through
            ds['first_year'] = first
            ds['files'] = {y: f for y, f in ds['files'].items() if not y.isdigit() or int(y) >= first}
        m['generated_at'] = dt.datetime.now(dt.timezone.utc).isoformat()
        self.uploads.put(f'manifest/{ticker}.json', json.dumps(m, separators=(',', ':')).encode(), 'application/json')
        self.saved.add(ticker)

    # ---- one file --------------------------------------------------------------------------------------------
    def store(self, entry, family, ticker, name, body, sha, present=None, counted=True, now=False):
        """Upload a data file, pack, xsection or reference file under its content key unless its manifest entry
        (xsection, ref: its state.json index entry) already names these bytes. -> (key with v1/, uploaded). An object
        is never written with other bytes (ERRORS M250). `present` (xsection, ref: the keys a listing of the bucket
        holds) also puts an object its entry names but the bucket lacks again, with the same bytes, and does not put a
        key the bucket already holds. `counted` False keeps the upload out of files_written (reference files, which
        were never counted there). `now` puts at once instead of through `uploads` (the xsection and reference files: a
        failed put is that file's failure, caught where it is built, not the run's at the next barrier)."""
        named = entry.get('key') if entry.get('sha256') == sha else None
        if named and (present is None or named[len(PREFIX) + 1:] in present):
            return named, False
        key = content_key(family, ticker, name, sha)
        if present is not None and key in present:
            return f'{PREFIX}/{key}', False
        (self.bucket if now else self.uploads).put(key, body, 'application/gzip')   # uploads: by the next wait
        if counted:
            self.written += 1
            self.bytes += len(body)
        return f'{PREFIX}/{key}', True

    def publish(self, dataset, ticker, year, stamp=None):
        if dataset == 'events':
            rows = event_rows(self.conn.execute(EVENTS_SQL, (ticker,)).fetchall())
            basis = self.basis_of(ticker)
        else:
            lo, hi = f'{year}-01-01', f'{year}-12-31'
            rows = self.conn.execute(PRICE_SQL if dataset == 'price' else trade_flow.ROWS_SQL if dataset == trade_flow.DATASET
                                     else broker_sql(self.kind_of(ticker)), (ticker, lo, hi)).fetchall()
        datasets = self.manifest(ticker)['datasets']
        files = datasets.setdefault(dataset, {'files': {}})['files']
        if not rows:
            if files.pop(str(year), None):
                self.changed.add((dataset, ticker, year))
            if not files and set(datasets[dataset]) == {'files'}:
                del datasets[dataset]             # EXEC-IHSG-FLOW: no empty dataset for a ticker without rows (an index)
            return None
        doc = (price_doc(ticker, year, rows) if dataset == 'price' else broker_doc(ticker, year, rows)
               if dataset == 'broker' else trade_flow.doc(SCHEMA_VERSION, ticker, year, rows) if dataset == trade_flow.DATASET
               else events_doc(ticker, rows, basis))
        body, sha = encode(doc)
        key, uploaded = self.store(files.get(str(year), {}), dataset, ticker, year, body, sha)
        if uploaded:
            self.changed.add((dataset, ticker, year))
        files[str(year)] = {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': len(rows),
                            'first': rows[0][0], 'last': rows[-1][0],
                            'stamp': stamp or f'rows={len(rows)};last={rows[-1][0]}'}
        return rows[-1][0]

    # ---- packs (EXEC-TERMINAL-SPEED) ---------------------------------------------------------------------------
    def put_pack(self, ticker, name, doc, rows, extra=None, encoded=None):
        packs = self.manifest(ticker).setdefault('packs', {})
        if not rows:
            if packs.pop(name, None):
                self.changed.add(('pack', ticker, name))
            return
        body, sha = encoded or encode(doc)
        key, uploaded = self.store(packs.get(name, {}), 'pack', ticker, name, body, sha)
        if uploaded:
            self.changed.add(('pack', ticker, name))
        packs[name] = {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': len(rows),
                       'first': rows[0][0], 'last': rows[-1][0], **(extra or {})}

    def publish_packs(self, ticker, typ, force=False):
        """The price pack (every year) when a price year changed or it is missing; the broker archive (every year before
        the last two) when an archived year changed, it is missing, or the year rolled over."""
        packs = self.manifest(ticker).get('packs', {})
        mine = {(d, y) for d, t, y in self.changed if t == ticker}
        if force or 'price' not in packs or any(d == 'price' for d, _ in mine):
            rows = self.conn.execute(PRICE_SQL, (ticker, f'{self.price_first_year}-01-01', f'{self.last_year}-12-31')).fetchall()
            self.put_pack(ticker, 'price', price_pack_doc(ticker, rows), rows)
        if typ not in BROKER_TABLES:
            return
        hi = self.last_year - 2                                   # the last two years stay yearly files
        span = [self.broker_first_year, hi]
        current = packs.get('broker-archive', {})
        if force or not current or current.get('years') != span or any(d == 'broker' and isinstance(y, int) and y <= hi for d, y in mine):
            rows = self.conn.execute(broker_sql(typ), (ticker, f'{self.broker_first_year}-01-01', f'{hi}-12-31')).fetchall() if hi >= self.broker_first_year else []
            doc = {**broker_doc(ticker, None, rows), 'dataset': 'broker-archive', 'years': span}
            self.put_pack(ticker, 'broker-archive', doc, rows, {'years': span})

    # ---- intraday files (EXEC-INTRADAY-FEATURES C1, user 2026-11-01) ------------------------------------------------
    def intraday_plan(self, mode, kind, state, only=None):
        """-> (series to publish [(ticker, timeframe, first changed bar or None for the whole series)], timeframes
        {tf: {bars_per_year, period}}, the change time this run publishes up to). backfill and intraday: every series
        (intraday: `only` tickers, which publishes nothing up to a time). daily: the series of intraday_publish_change
        rows written since the last run saw one, and of those committed since it looked (self.intraday_snapshot, kept in
        state.json as intraday_change_snapshot, says what it could see); every series when the last run is older than
        INTRADAY_FULL_AFTER_DAYS or never ran. Other modes: none."""
        previous = state.get('intraday_change_seen')
        previous = dt.datetime.fromisoformat(previous) if previous else None
        if mode not in ('daily', 'backfill', 'intraday'):
            return [], {}, previous
        timeframes, unknown = {}, []
        for tf, per_year in self.conn.execute(INTRADAY_TIMEFRAMES_SQL).fetchall():
            if per_year:
                timeframes[tf] = {'bars_per_year': int(per_year), 'period': intraday_period(int(per_year))}
            else:
                unknown.append(tf)                       # no COMPLETE session yet: no bars per year, not published
        zone = self.conn.execute(MARKET_TZ_SQL, (MARKET_CODE,)).fetchone()
        self.market_tz = ZoneInfo(zone[0]) if zone else None
        if not timeframes or self.market_tz is None:
            log('intraday_skipped', reason='no timeframe with bars per year' if self.market_tz else 'no market time zone',
                without_bars_per_year=unknown)
            return [], {}, previous
        now, snapshot = self.conn.execute(DB_NOW_SQL).fetchone()          # before the records and the bars: what commits after it is read again
        full = mode in ('backfill', 'intraday') or previous is None or now - previous > dt.timedelta(days=INTRADAY_FULL_AFTER_DAYS)
        if full:
            tickers = [t for t in (only or kind) if t in kind] if mode == 'intraday' else list(kind)
            todo = [(t, tf, None) for t in tickers for tf in timeframes]
            seen = previous if (mode == 'intraday' and only) else now
            self.intraday_snapshot = state.get('intraday_change_snapshot') if (mode == 'intraday' and only) else snapshot
        else:
            rows = self.conn.execute(INTRADAY_CHANGES_SQL, {'seen': previous, 'from': previous - INTRADAY_CHANGE_OVERLAP,
                                                            'snapshot': state.get('intraday_change_snapshot')}).fetchall()
            self.intraday_snapshot = snapshot
            todo = self.first_changed(sorted((t, tf, changed) for t, tf, changed, _ in rows if t in kind and tf in timeframes), state.get('intraday_change_snapshot'))
            seen = max([previous] + [at for *_, at in rows])
        log('planning', step='intraday', series=len(todo), full=full, timeframes=timeframes,
            without_bars_per_year=unknown, seen_before=previous.isoformat() if previous else None)
        return todo, timeframes, seen

    def first_changed(self, todo, snapshot):
        """The series with the bar each really changed from since the last run (INTRADAY_FIRST_SQL); as recorded where that run left no
        snapshot, where no bar is found, or when it cannot be asked."""
        if not snapshot or not todo:
            return todo
        try:
            first = {(t, tf): at for t, tf, at in self.conn.execute(INTRADAY_FIRST_SQL, {
                'tickers': [t for t, *_ in todo], 'timeframes': [tf for _, tf, _ in todo], 'since': [at for *_, at in todo],
                'snapshot': snapshot}).fetchall()}
        except psycopg.Error as e:
            log('intraday_first_skipped', error=type(e).__name__)
            return todo
        out = [(t, tf, first.get((t, tf)) or at) for t, tf, at in todo]
        log('intraday_first', series=len(out), moved=sum(a[2] != b[2] for a, b in zip(out, todo)))
        return out

    def daily_scale(self, changed, listed):
        """ERRORS M1502: the daily candles that carry an action twice, of the stocks whose price files change this run (`changed`:
        their ticker-years) and of `listed`, the last run's result (price_scale.py). A check that cannot run keeps what was listed."""
        since = {}
        for ticker, year in [*changed, *((x['ticker'], int(x['date'][:4])) for x in listed)]:
            since[ticker] = min(price_scale.first_day(year), since.get(ticker, '9999'))
        try:
            if not since or not self.conn.execute(trade_flow.PROBE_SQL).fetchone()[0]:
                return listed if since else []
            found = price_scale.check(lambda sql, params: self.conn.execute(sql, params).fetchall(), since)
        except psycopg.Error as e:
            log('daily_scale_skipped', error=type(e).__name__)
            return listed
        log('daily_scale', stocks=len(since), off=len(found))
        return found

    def intraday_scale(self, series, listed):
        """ERRORS M1477: the sessions of `series` (intraday_plan's, from their first changed bar on) and of `listed` (the
        last run's result) whose bars do not stand on the daily candle's scale, newest first: [{ticker, date, timeframes,
        kind, ratio (daily / intraday)}]. A check that cannot run keeps what was listed."""
        now, since = dt.datetime.now(dt.timezone.utc), {}
        def first(ticker, tf, at):
            at = at.astimezone(self.market_tz).replace(hour=0, minute=0, second=0, microsecond=0)     # whole sessions only
            since[ticker, tf] = min(at, since.get((ticker, tf), at))
        for ticker, tf, changed in series:
            first(ticker, tf, changed or now - dt.timedelta(days=INTRADAY_SCALE_DAYS))
        for x in listed:
            for tf in x['timeframes']:
                first(x['ticker'], tf, dt.datetime.fromisoformat(x['date']).replace(tzinfo=self.market_tz))
        if not since:
            return []
        try:
            rows = self.conn.execute(INTRADAY_SCALE_SQL, {'tickers': [k[0] for k in since], 'timeframes': [k[1] for k in since],
                                                          'since': list(since.values()), 'off': INTRADAY_SCALE_OFF}).fetchall()
        except psycopg.Error as e:
            log('intraday_scale_skipped', error=type(e).__name__)
            return listed
        out = {}
        for ticker, tf, day, close, low, high in rows:
            outside = [r for r in (low, 1 / high) if r > 1 + INTRADAY_SCALE_OFF]
            kind = 'scale' if outside else 'bars'
            far = close if not outside or abs(math.log(close)) >= math.log(max(outside)) else low if low > 1 / high else high
            x = out.setdefault((ticker, day), {'ticker': ticker, 'date': day, 'timeframes': [], 'kind': kind, 'ratio': round(far, 6)})
            x['timeframes'].append(tf)
            if (kind == 'scale', abs(math.log(far))) > (x['kind'] == 'scale', abs(math.log(x['ratio']))):
                x.update(kind=kind, ratio=round(far, 6))
        log('intraday_scale', series=len(since), off=len(out), scale=sum(x['kind'] == 'scale' for x in out.values()))
        return list(out.values())

    def publish_intraday(self, ticker, tf, meta, changed_from):
        """One series: its current period file and, when needed, its archive (every bar before the current period):
        the whole series (changed_from None), a change before the current period, a new period, or no archive yet.
        -> True when the manifest's entry changed."""
        m = self.manifest(ticker)
        series = m.setdefault('intraday', {})
        was = json.dumps(series.get(tf), sort_keys=True)
        last = self.conn.execute(INTRADAY_LAST_SQL, (ticker, tf)).fetchone()[0]
        if last is None:
            gone = series.pop(tf, None) is not None
            if not series:
                m.pop('intraday', None)
            if gone:
                self.changed.add(('intraday', ticker, tf))
            return gone
        cur_id, cur_start = period_start(last, meta['period'], self.market_tz)
        files = dict((series.get(tf) or {}).get('files', {}))
        iso = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).isoformat()

        def put(part, name, lo, hi, previous):
            rows = self.conn.execute(INTRADAY_SQL, (ticker, tf, lo, hi)).fetchall()
            if not rows:
                if files.pop(part, None) is not None:
                    self.changed.add(('intraday', ticker, tf))
                return
            body, sha = encode(intraday_doc(ticker, tf, name, rows))
            key, uploaded = self.store(previous, 'intraday', ticker, f'{tf}-{name}', body, sha)
            if uploaded:
                self.changed.add(('intraday', ticker, tf))
            files[part] = {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': len(rows),
                           'first': iso(rows[0][0]), 'last': iso(rows[-1][0]), 'from': lo.isoformat(),
                           'to': None if hi == END_OF_TIME else hi.isoformat()}

        put('current', cur_id, cur_start, END_OF_TIME, files.get('current', {}))
        archive = files.get('archive')
        if (changed_from is None or archive is None or archive.get('to') != cur_start.isoformat()
                or changed_from < cur_start):
            put('archive', 'archive', EPOCH, cur_start, archive or {})
        if not files:
            series.pop(tf, None)
        else:
            parts = [files[p] for p in ('archive', 'current') if p in files]
            series[tf] = {'files': files, 'period': meta['period'], 'current': cur_id,
                          'bars_per_year': meta['bars_per_year'], 'timezone': str(self.market_tz),
                          'utc_offset_seconds': int(last.astimezone(self.market_tz).utcoffset().total_seconds()),
                          'first': parts[0]['first'], 'last': parts[-1]['last'], 'rows': sum(p['rows'] for p in parts)}
        if not series:
            m.pop('intraday', None)
        return json.dumps(series.get(tf), sort_keys=True) != was

    # ---- cross-sectional files (EXEC-SCREENER, P1 a, user 2026-10-28; report 6.5) ------------------------------------
    def xsection_price(self, kind, touched):
        """The `price` file from one statement. Each ticker's slice is encoded as its price pack and compared with the
        manifest's pack sha256: a pack that differs (the table changed after the pack was built this run, or an older
        pack the stamps missed) is republished from the slice, and the ticker's manifest is saved with the others, so
        every slice equals its published pack. -> (document, rows, as_of, log fields)."""
        lo, hi = f'{self.price_first_year}-01-01', f'{self.last_year}-12-31'
        # per ticker one list per column, and one object per distinct date and price (volumes are nearly all distinct):
        # 1.32 M local rows peaked at 355 MB this way, 597 MB as row tuples, with the same bytes. 0 is kept as read.
        by, shared = {}, {}
        heat, self.heat = volatile.Heat(), None              # UD664: this run's bars of EDGE Volatile, from the same rows
        one = lambda x: shared.setdefault(x, x) if x else x
        for t, d, o, h, l, c, v in stream_rows(self.conn, XSECTION_PRICE_SQL, (lo, hi)):
            if t not in kind:
                continue
            cols = by.get(t)
            if cols is None:
                cols = by[t] = ([], [], [], [], [], [])
            cols[0].append(one(d)); cols[1].append(one(o)); cols[2].append(one(h))
            cols[3].append(one(l)); cols[4].append(one(c)); cols[5].append(v)
        shared.clear()
        columns = {c: [] for c in PRICE_XSECTION_COLUMNS}
        tickers, repaired = [], []
        for t in sorted(by):
            rows = sorted(zip(*by.pop(t)), key=lambda r: r[0])                     # PRICE_SQL's row order and shape
            body, sha = encode(price_pack_doc(t, rows))
            if self.manifest(t).get('packs', {}).get('price', {}).get('sha256') != sha:
                self.put_pack(t, 'price', None, rows, encoded=(body, sha))
                touched.add(t)
                repaired.append(t)
            if kind.get(t) == 'stock':
                heat.add(t, rows)
            columns['t'].extend([t] * len(rows))
            for i, c in enumerate(PRICE_XSECTION_COLUMNS[1:]):
                columns[c].extend([r[i] for r in rows])
            tickers.append({'t': t, 'pack_sha256': sha, 'first': rows[0][0], 'last': rows[-1][0], 'rows': len(rows)})
        as_of = max((e['last'] for e in tickers), default=None)
        self.heat = heat
        return (xsection_price_doc(columns, tickers), len(columns['t']), as_of,
                {'tickers': len(tickers), 'packs_republished': len(repaired), 'republished': repaired[:20]})

    def xsection_tradeflow(self, name, kind, previous=None, present=None):
        """EXEC-TRADE-FLOW-IND: the `tradeflow` file (trade_flow.xsection_doc), or `tradeflow-long` (UD948): the newest
        dates of the trade flow table, as many as TRADE_FLOW_FILES says, for the stocks the publication holds; as_of its newest date. XsectionSkipped before migration
        20261224_100 or while the table is empty."""
        if not trade_flow.available(self.conn):
            raise XsectionSkipped(trade_flow.UNAVAILABLE)
        # a daily run on a table whose stamps are the last run's keeps the file it indexed (its object still listed):
        # nothing is read or encoded again
        e = (previous or {}).get(name)
        if self.trade_unchanged and e and (present is None or e['key'][len(PREFIX) + 1:] in present):
            raise XsectionSkipped('unchanged since the last run')
        dates = [r[0] for r in self.conn.execute(trade_flow.XSECTION_DATES_SQL, (TRADE_FLOW_FILES[name],)).fetchall()]
        if not dates:
            raise XsectionSkipped('the trade flow table has no row')
        rows = [r for r in self.conn.execute(trade_flow.XSECTION_SQL, (dates[-1],)).fetchall() if kind.get(r[0]) == 'stock']
        doc = trade_flow.xsection_doc(SCHEMA_VERSION, rows, dates[0].isoformat(), len(dates), name)
        return doc, len(rows), dates[0].isoformat(), {'sessions': len(dates), 'tickers': len({r[0] for r in rows})}

    def xsection_mcap(self, kind):
        """EXEC-MCAP M5-4: the `mcap` file (xsection_mcap_doc) of the stocks the publication holds; as_of the newest final
        market date. XsectionSkipped before migration 20261214_004 (no stock_market_cap)."""
        if not self.conn.execute(MCAP_READY_SQL).fetchone()[0]:
            raise XsectionSkipped('stock_market_cap(date) is not in the database (migration 20261214_004)')
        d = self.conn.execute(MCAP_THROUGH_SQL).fetchone()[0]
        rows = [r for r in self.conn.execute(MCAP_XSECTION_SQL, {'d': d}).fetchall() if kind.get(r[0]) == 'stock']
        doc = xsection_mcap_doc(rows, d)
        return doc, len(rows), d, {'with_free_float': sum(1 for r in rows if r[2] is not None)}

    def xsection_actions(self, kind, events_through, previous=None):
        """The `actions` file; as_of is the newest ingestion_time of idx_event_annotation (the events data_through).
        EXEC-PRICE-DISTORTION D-5: its `basis` column (action_basis_column) over the broker window from its oldest date,
        read from the previous index's broker day entries (the Screener's window as published; a run that adds a newer
        date only narrows it, and an older date it adds reads as unknown there, which the Screener marks) or, without
        any, from broker_days_window; each ticker's statuses from published_basis. The log names the window and how many
        tickers this file had to measure itself (basis_of)."""
        rows, outside = read_actions(self.conn, kind, self.price_first_year)
        # the Screener's window: the newest BROKER_DAY_SESSIONS of the indexed broker days (the files reach back to
        # BROKER_DAYS_FROM for the Broker P&L; the screener-worker reads only these, broker.ts brokerWindow)
        days = sorted(m.group(1) for n in (previous or {}) if (m := BROKER_DAY_NAME.fullmatch(n)))[-BROKER_DAY_SESSIONS:]
        first = days[0] if days else ((self.broker_days_window()[-BROKER_DAY_SESSIONS:] or [None])[0] if self.basis_through else None)
        before, read, held = set(self.basis_cache), [], {}
        of = lambda t: held[t] if t in held else held.setdefault(t, self.published_basis(t, read))   # noqa: E731
        basis = action_basis_column(rows, first, self.basis_through, of)
        steps = action_step_column(rows, first, self.basis_through, of)
        return xsection_actions_doc(rows, basis, steps), len(rows), events_through, {
            'outside_universe': outside, 'basis_window': [first, self.basis_through], 'basis_rows': sum(b is not None for b in basis),
            'basis_steps': sum(x is not None for x in steps),
            'basis_from_events_file': len(read), 'basis_measured_here': len(set(self.basis_cache) - before)}

    def published_basis(self, ticker, read=None):
        """The broker basis rows the ticker's events file holds after this run, as [ex, type, factor, status] (`step_of` a
        fifth element on a broker step row, block_basis_rows; the full rows when measured this run): this run's
        measurement when it made one (basis_cache: the events files it published, changed_events), else the basis block
        of the events file the manifest names (Stage C2, user 2026-11-16 "A": an action is decided once and an old one is
        not measured again on its own), else measured now (basis_of: a ticker whose events file has no basis block yet).
        `read` collects the tickers taken from their events file."""
        if ticker in self.basis_cache:
            return self.basis_cache[ticker]
        key = self.manifest(ticker)['datasets'].get('events', {}).get('files', {}).get('all', {}).get('key')
        rows = block_basis_rows(((key and self.bucket.get_json(key[len(PREFIX) + 1:])) or {}).get('basis'))
        if rows is not None:
            if read is not None:
                read.append(ticker)
            return rows
        return self.basis_of(ticker)

    def publish_xsection(self, name, kind, through, touched, previous, present, intraday=None):
        """Build one xsection file and store it under its content key (`store`, as every data file and pack: an object
        is never written with other bytes, ERRORS M250). `intraday`: (timeframe, its meta, daily_last) for an
        intraday-{tf} file (EXEC-MULTI-TIMEFRAME F1). -> its index entry."""
        started = time.monotonic()
        if intraday is not None:
            doc, rows, as_of, info = self.xsection_intraday(*intraday, kind)
        elif name == 'price':
            doc, rows, as_of, info = self.xsection_price(kind, touched)
        elif name == 'mcap':
            doc, rows, as_of, info = self.xsection_mcap(kind)
        elif name in TRADE_FLOW_FILES:
            doc, rows, as_of, info = self.xsection_tradeflow(name, kind, previous, present)
        else:
            doc, rows, as_of, info = self.xsection_actions(kind, through['events'], previous)
        body, sha = encode(doc)
        del doc
        key, uploaded = self.store(previous.get(name, {}), 'xsection', None, name, body, sha, present, now=True)
        log('xsection', name=name, key=key, rows=rows, bytes=len(body), uploaded=uploaded, as_of=as_of,
            seconds=round(time.monotonic() - started, 1), **info)
        return {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': rows, 'as_of': as_of}

    # ---- intraday cross-sectional files (EXEC-MULTI-TIMEFRAME F1, user go 2026-12-07) ----------------------------------
    def xsection_intraday(self, tf, meta, daily_last, kind):
        """The `intraday-{tf}` file from one statement (INTRADAY_XSECTION_SQL), streamed and grouped per ticker as the
        `price` file is: per ticker one list per column, one object per distinct bar time and price (volumes are nearly
        all distinct). -> (document, rows, as_of = the newest session with bars, log fields). A ticker whose bar times
        are not strictly increasing is a ValueError (the file fails and keeps its entry)."""
        tz = self.market_tz
        by, shared = {}, {}
        one = lambda x: shared.setdefault(x, x) if x else x
        for t, ts, o, h, l, c, v in stream_rows(self.conn, INTRADAY_XSECTION_SQL, (sorted(kind), tf, INTRADAY_XSECTION_BARS)):
            if t not in kind:
                continue
            cols = by.get(t)
            if cols is None:
                cols = by[t] = ([], [], [], [], [], [])
            cols[0].append(one(ts)); cols[1].append(one(o)); cols[2].append(one(h))
            cols[3].append(one(l)); cols[4].append(one(c)); cols[5].append(v)
        shared.clear()
        columns = {c: [] for c in INTRADAY_XSECTION_COLUMNS}
        tickers = []
        for t in sorted(by):
            rows = sorted(zip(*by.pop(t)), key=lambda r: r[0])
            if any(b[0] <= a[0] for a, b in zip(rows, rows[1:])):
                raise ValueError(f'{t}: bar times not strictly increasing')
            tickers.append(intraday_xsection_entry(t, rows, daily_last.get(t), tz))
            columns['t'].extend([t] * len(rows))
            for i, c in enumerate(INTRADAY_XSECTION_COLUMNS[1:]):
                columns[c].extend([r[i] for r in rows])
        lo = min((session_of(e['first'], tz) for e in tickers), default=None)
        hi = max((e['last_session'] for e in tickers), default=None)
        newest = max((e['last'] for e in tickers), default=None)
        at = dt.datetime.fromtimestamp(newest, tz) if newest is not None else dt.datetime.now(tz)
        sessions = intraday_sessions(self.conn, tf, lo, hi)
        doc = intraday_xsection_doc(tf, {'timezone': str(tz), 'utc_offset_seconds': int(at.utcoffset().total_seconds()),
                                         'bars_per_year': meta['bars_per_year']}, columns, tickers, sessions)
        lagging = [e['t'] for e in tickers if e['lagging']]
        # the securities that traded in the daily table but have no bar of the timeframe (not in the file); an index
        # without intraday bars (the loader holds IHSG only) is left out of the count
        have = {e['t'] for e in tickers}
        without = [t for t in sorted(kind) if kind[t] != 'index' and t not in have and daily_last.get(t)]
        return doc, len(columns['t']), hi, {
            'timeframe': tf, 'tickers': len(tickers), 'span': [lo, hi], 'bars_per_year': meta['bars_per_year'],
            'lagging': len(lagging), 'lagging_first': lagging[:20], 'without_bars': len(without),
            'without_bars_first': without[:20], 'incomplete_sessions': len(sessions['incomplete']),
            'before_depth_sessions': len(sessions['before_depth'])}

    def intraday_xsection_plan(self, mode, kind, timeframes, series, previous, present, stamps_before):
        """Which intraday-{tf} files this run rebuilds -> ({tf: reason}, {tf: stamp}, daily_last). The stamp of a
        timeframe (read before its bars, so a change in between rebuilds it on the next run) is a digest of the file's
        form (INTRADAY_XSECTION_FORMAT, the window, the zone), its bars per year, its quality rows (count and newest
        checked_at: the loader rewrites them after every write of the timeframe's bars) and every ticker's newest daily
        session (DAILY_LAST_TRADED_SQL, which the `lagging` flags read). backfill and intraday rebuild every file
        (`all`); daily a file that has no entry (`new`), whose object the bucket's listing lacks (`missing`), whose
        timeframe this run's intraday plan republishes series of (`changed`: intraday_publish_change rows since the last
        run, or every series; the per-ticker files and this file move together) or whose stamp differs from state.json
        intraday_xsection_stamps (`stamp`). Equal data gives equal bytes, so a rebuild without a change puts nothing."""
        quality = {tf: [n, at] for tf, n, at in self.conn.execute(INTRADAY_QUALITY_STAMP_SQL).fetchall()}
        daily_last = daily_last_traded(self.conn, kind)
        daily = hashlib.sha256(json.dumps([[t, kind[t], daily_last.get(t)] for t in sorted(kind)],
                                          separators=(',', ':')).encode()).hexdigest()[:16]
        changed = {tf for _, tf, _ in series}
        todo, stamps = {}, {}
        for tf, meta in sorted(timeframes.items()):
            name = intraday_xsection_name(tf)
            if name is None:
                log('intraday_xsection_skipped', timeframe=str(tf)[:16], reason='not a timeframe name terminal-api serves')
                continue
            stamps[tf] = hashlib.sha256(json.dumps(
                [INTRADAY_XSECTION_FORMAT, INTRADAY_XSECTION_BARS, str(self.market_tz), meta['bars_per_year'],
                 quality.get(tf), daily], separators=(',', ':')).encode()).hexdigest()[:16]
            e = previous.get(name)
            reason = ('all' if mode != 'daily' else 'new' if e is None
                      else 'missing' if present is not None and e['key'][len(PREFIX) + 1:] not in present
                      else 'changed' if tf in changed else 'stamp' if stamps_before.get(tf) != stamps[tf] else None)
            if reason:
                todo[tf] = reason
        log('planning', step='intraday_xsection', rebuild=todo, timeframes=sorted(timeframes),
            daily_tickers=len(daily_last))
        return todo, stamps, daily_last

    def publish_intraday_xsections(self, mode, kind, timeframes, series, state, previous, present, touched):
        """EXEC-MULTI-TIMEFRAME F1: the intraday-{tf} entries of self.xsection, state.json `intraday` ({tf: {through,
        bars_per_year}}, one per published file) and `intraday_xsection_stamps`. Every mode starts from what state.json
        holds (the `intraday` entries of files still indexed); the modes of INTRADAY_XSECTION_REBUILT_BY with
        timeframes (intraday_plan: those with bars per year, and the exchange's zone) drop the files of a timeframe the
        database no longer has and rebuild the ones intraday_xsection_plan names, each put at once before state.json. A
        file that fails keeps its previous entry and `intraday` entry, is listed in xsection_failed (the run exits 3)
        and loses its stamp, so the next daily run builds it again."""
        raw = state.get('intraday') if isinstance(state.get('intraday'), dict) else {}
        stamps = state.get('intraday_xsection_stamps') if isinstance(state.get('intraday_xsection_stamps'), dict) else {}
        self.intraday_state = {tf: {'through': e.get('through'), 'bars_per_year': e.get('bars_per_year'),
                                    'window_bars': e.get('window_bars')}
                               for tf, e in raw.items() if isinstance(e, dict) and intraday_xsection_name(tf) in self.xsection}
        self.intraday_stamps = {tf: s for tf, s in stamps.items() if tf in self.intraday_state}
        if mode not in INTRADAY_XSECTION_REBUILT_BY or not timeframes:
            return
        for name in [n for n in self.xsection if INTRADAY_XSECTION_NAME.fullmatch(n)]:
            tf = INTRADAY_XSECTION_NAME.fullmatch(name).group(1)
            if tf not in timeframes:
                self.xsection.pop(name)
                self.intraday_state.pop(tf, None)
                self.intraday_stamps.pop(tf, None)
                log('intraday_xsection_dropped', name=name, reason='the timeframe has no bars per year in the database')
        try:
            todo, new_stamps, daily_last = self.intraday_xsection_plan(mode, kind, timeframes, series, previous, present,
                                                                       self.intraday_stamps)
        except Exception as e:  # noqa: BLE001 - the class only: a driver error may carry connection details
            self.xsection_failed.append('intraday')
            log('xsection_failed', name='intraday', step='plan', error=type(e).__name__)
            return
        for tf, reason in todo.items():
            name = intraday_xsection_name(tf)
            try:
                entry = self.publish_xsection(name, kind, None, touched, previous, present,
                                              intraday=(tf, timeframes[tf], daily_last))
            except Exception as e:  # noqa: BLE001 - the class only: a driver error may carry connection details
                self.xsection_failed.append(name)
                self.intraday_stamps[tf] = None
                log('xsection_failed', name=name, reason=reason, error=type(e).__name__,
                    kept=self.xsection.get(name, {}).get('key'))
                continue
            self.xsection[name] = entry
            # EXEC-MULTI-TIMEFRAME F3: window_bars too, the bars per ticker the file holds (the Screener's catalog names it)
            self.intraday_state[tf] = {'through': entry['as_of'], 'bars_per_year': timeframes[tf]['bars_per_year'],
                                       'window_bars': INTRADAY_XSECTION_BARS}
            self.intraday_stamps[tf] = new_stamps[tf]

    # ---- broker day files (EXEC-SCREENER-FLOW-CANDLES P4, user 2026-11-07; P4_BROKER_DAYS.md section 2) ---------------
    def broker_days_window(self):
        """Every Feature 05 trade date from BROKER_DAYS_FROM, oldest first (BROKER_DAYS_WINDOW_SQL: an index skip scan,
        one forward probe of the trade_date index per date)."""
        return [d for (d,) in self.conn.execute(BROKER_DAYS_WINDOW_SQL, (BROKER_DAYS_FROM,)).fetchall()]

    def broker_rounds(self, since):
        """The finished broker rounds (Monitoring_Stockbit_Update: mode APPLY, status SUCCESS) whose finished_at is after
        `since` (state.json broker_days_checked_at; every one without it), oldest first -> [(finished_at, the
        'YYYY-MM-DD' dates of features.changed_dates)]; anything else in the list is left out."""
        out = []
        for at, dates in self.conn.execute(BROKER_ROUNDS_SQL, (since,)).fetchall():
            listed = dates if isinstance(dates, list) else []
            out.append((at, sorted({d for d in listed if isinstance(d, str) and DATE.fullmatch(d)})))
        return out

    def changed_broker_years(self, kind, state, through, years):
        """The broker ticker-years a daily run writes again, stocks and indexes alike: those with a trade date newer than
        the published one, and those of the dates a broker round finished since the last run rewrote (ERRORS M1473). A
        round may rewrite older dates only (a code added later, ERRORS M1465; a date loaded again), and an index's rows
        follow its members': by the newest date alone their files kept the figures from before the round. Every ticker of
        such a date is read again and content_key decides: a file with the same content is not put.
        Sets broker_files_checked_at to the newest round read here (state.json; without one, every finished round).
        EXEC-IHSG-FLOW: an index's broker table moves on its own date (state.json broker_index_through); the first daily
        run without it publishes every year of every index."""
        rounds = self.broker_rounds(iso_or_none(state.get('broker_files_checked_at')))
        redone = sorted({d for _, dates in rounds for d in dates})
        if rounds:
            self.broker_files_checked_at = max(at for at, _ in rounds).isoformat()
        out = []
        for typ, newest, since in (('stock', through['broker'], state.get('broker_through')),
                                   ('index', through['broker_index'], state.get('broker_index_through'))):
            if not newest:
                continue
            if not since:                                       # the stocks' first files are a backfill's
                out += [('broker', t, y, None) for t, k in kind.items() if k == typ == 'index' for y in years]
                continue
            if newest <= since and not redone:
                continue
            found = self.conn.execute(BROKER_YEARS_SQL.format(table=BROKER_TABLES[typ]), (since, redone)).fetchall()
            out += [('broker', t, y, None) for t, y in sorted(found) if kind.get(t) == typ and y >= self.broker_first_year]
        log('planning', step='broker years', files=len(out), rounds=len(rounds), dates_written_again=len(redone))
        return out

    def broker_day_stamps_of(self, dates, stocks):
        """{date: day_stamp} of the stock rows of `dates` (one BROKER_DAY_STAMPS_SQL statement; none for no date)."""
        if not dates:
            return {}
        found = {d: day_stamp(n, bv, sv, h) for d, n, bv, sv, h in
                 self.conn.execute(BROKER_DAY_STAMPS_SQL, (list(dates), stocks)).fetchall()}
        return {d: found.get(d, day_stamp()) for d in dates}

    def publish_broker_days(self, mode, kind, state, previous, present, sweep):
        """EXEC-SCREENER-FLOW-CANDLES P4 (user 2026-11-07: "hari baru = satu file baru, tanggal berubah = file tanggal itu
        diganti", one active copy per stock-date; K1 window 60 sessions): the `broker-YYYY-MM-DD` entries of
        self.xsection, one per date of the window (broker_days_window), each the stock rows (kind 'stock') of that date.

        In daily a date is (re)built when (P4_BROKER_DAYS.md section 2):
          new      it is in the window and has no index entry (a new date, or the first fill); or its entry's object is
                   not in the bucket's xsection listing (`missing`: put again, the same bytes, as store does);
          round    a finished broker round lists it (broker_rounds after state.json broker_days_checked_at);
          stamp    on the sweep run only (`sweep`, 07:30 WIB), its stamp (day_stamp of the stock rows) differs from
                   state.json broker_day_stamps[date]: the safety net for a Feature 05 change outside a round. Only that
                   run aggregates stamps, of the newest BROKER_DAY_SESSIONS dates and one slice of the older ones in
                   turn (sweep_dates).
        EXEC-BROKER-PNL BP-SVC: the window is every broker date from BROKER_DAYS_FROM; a daily run builds at most
        BROKER_DAYS_NEW_PER_RUN `new` dates, newest first, and the others wait for the next runs (logged `waiting`).
        backfill and broker-days rebuild every window date (`all`). A built file whose sha256 equals its entry is not put
        again (store; put at once, as the other xsection files, before state.json). An entry outside the window is
        dropped; delete_replaced deletes its object after the usual wait. A date that fails keeps its previous entry and
        stamp and logs broker_day_failed (the class only); the run goes on. broker_days_checked_at becomes the newest
        round finished_at taken into account: it stops before the first round that listed a failed date, so the next run
        reads that round again. The stamp of a date is read before its rows: a change in between makes the next sweep
        rebuild it. Every other mode carries the entries, the stamps and the check time forward unchanged. One
        `broker_days` log line per run."""
        started = time.monotonic()
        self.broker_days_failed = []
        entries = {n: e for n, e in previous.items() if BROKER_DAY_NAME.fullmatch(n)}
        raw = state.get('broker_day_stamps')
        stamps_before = ({d: s for d, s in raw.items() if isinstance(d, str) and DATE.fullmatch(d) and isinstance(s, str)}
                         if isinstance(raw, dict) else {})
        checked_at = iso_or_none(state.get('broker_days_checked_at'))   # None: every finished round is read
        self.broker_day_stamps, self.broker_days_checked_at = stamps_before, checked_at
        if mode not in BROKER_DAYS_MAINTAINED_BY:
            log('broker_days', mode=mode, maintained=False, carried=len(entries))
            return
        stocks = sorted(t for t, k in kind.items() if k == 'stock')
        full, check = mode in BROKER_DAYS_REBUILT_BY, mode == 'daily' and sweep
        try:
            window = self.broker_days_window()
            rounds = self.broker_rounds(checked_at)
            reasons = {}
            for d in window:
                e = entries.get(f'broker-{d}')
                if full:
                    reasons[d] = 'all'
                elif e is None:
                    reasons[d] = 'new'
                elif present is not None and e['key'][len(PREFIX) + 1:] not in present:
                    reasons[d] = 'missing'
            in_window = set(window)
            for _, dates in rounds:
                for d in dates:
                    if d in in_window:
                        reasons.setdefault(d, 'round')
            # EXEC-BROKER-PNL BP-SVC: a daily run builds the BROKER_DAYS_NEW_PER_RUN newest dates without a file; the
            # older ones wait for the next runs (the first fill back to BROKER_DAYS_FROM)
            waiting = sorted((d for d, r in reasons.items() if r == 'new'), reverse=True)[BROKER_DAYS_NEW_PER_RUN:] if mode == 'daily' else []
            for d in waiting:
                del reasons[d]
            checked = sweep_dates(window) if check else []
            stamps = self.broker_day_stamps_of(window if full else sorted(set(reasons) | set(checked)), stocks)
            for d in checked:
                if d not in reasons and stamps_before.get(d) != stamps[d]:
                    reasons[d] = 'stamp'
        except Exception as e:  # noqa: BLE001 - the class only; every entry, stamp and the check time are kept
            self.broker_days_failed = ['plan']
            log('broker_days_failed', step='plan', error=type(e).__name__, kept=len(entries))
            return
        built, uploaded, failed, put_bytes = [], [], [], 0
        for d in sorted(reasons, reverse=True):                 # newest first, as the worker loads them
            name = f'broker-{d}'
            try:
                rows = self.conn.execute(BROKER_DAY_SQL, (d, stocks)).fetchall()
                body, sha = encode(broker_day_doc(d, rows))
                key, put = self.store(entries.get(name, {}), 'xsection', None, name, body, sha, present, counted=False,
                                      now=True)
                self.xsection[name] = {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': len(rows), 'as_of': d}
                built.append(d)
                if put:
                    uploaded.append(d)
                    put_bytes += len(body)
            except Exception as e:  # noqa: BLE001 - the class only: a driver error may carry connection details
                failed.append(d)
                log('broker_day_failed', date=d, reason=reasons[d], error=type(e).__name__,
                    kept=entries.get(name, {}).get('key'))
        dropped = sorted(n for n in entries if BROKER_DAY_NAME.fullmatch(n).group(1) not in in_window)
        for n in dropped:
            self.xsection.pop(n, None)
        self.broker_day_stamps = dict(sorted({**{d: s for d, s in stamps_before.items() if d in in_window},
                                              **{d: stamps[d] for d in built}}.items()))
        for at, dates in rounds:
            if set(failed) & set(dates):
                break
            checked_at = at.isoformat()
        self.broker_days_checked_at, self.broker_days_failed = checked_at, sorted(failed)
        by_reason = {}
        for d in sorted(reasons):
            by_reason.setdefault(reasons[d], []).append(d)
        log('broker_days', mode=mode, first=window[0] if window else None, last=window[-1] if window else None,
            sessions=len(window), built=sorted(built), uploaded=sorted(uploaded),
            carried=sum(1 for d in window if f'broker-{d}' in entries and d not in built), dropped=dropped,
            failed=sorted(failed), bytes=put_bytes,
            window_bytes=sum(self.xsection[f'broker-{d}']['bytes'] for d in window if f'broker-{d}' in self.xsection),
            seconds=round(time.monotonic() - started, 1), reasons=by_reason, rounds=len(rounds), stamps_checked=len(checked),
            waiting=len(waiting), checked_at=checked_at)

    def publish_page(self, family, mode, state, previous, universe):
        """EXEC-RADAR R5 (user go 2026-11-14), EXEC-OVERVIEW (user go 2026-11-15): a page family's files (PAGES: radar.py,
        overview.py) under content keys `<family>/<name>.<16 hex>.json.gz`, indexed in state.json `<family>`. In the
        module's MAINTAINED_BY modes they are rebuilt when its stamp differs from state.json `<family>_stamp` or in the
        manual mode of the family's name (which also drops what a run may carry); otherwise, or before the module's
        tables exist, the previous index is carried forward. The module may keep a previous entry (kept) and gives what
        the next run may reuse (state.json `<family>_carry`). A failure keeps the previous index and logs the class
        only; the run goes on (the Terminal's publication does not depend on a page)."""
        mod, page = PAGES[family], self.pages[family]
        page.update(index=dict(previous), stamp=state.get(f'{family}_stamp'), failed=None,
                    carry=state.get(f'{family}_carry'))
        if mode not in mod.MAINTAINED_BY:
            return
        started = time.monotonic()
        try:
            if not mod.available(self.conn):
                log(family, built=False, reason=mod.UNAVAILABLE)
                return
            reason = mod.busy(self.conn)
            if reason:                                # QA 2026-11-14: never publish half-filled tables
                log(family, built=False, reason=reason, kept=len(previous))
                return
            # EXEC-BROKER-PNL: a module that reads the broker basis gets the decisions this run holds (measured in the
            # plan step, changed_events), in its stamp and its files; the events files they came from are carried
            kw, basis_carry = {}, None
            if getattr(mod, 'USES_BASIS', False):
                basis, basis_carry = self.run_basis(mod.BASIS_SINCE, None if mode == family else (page['carry'] or {}).get('basis'))
                kw = {'basis': basis}
            # EXEC-LEADERBOARD: a module that reads another page's file (READS_PAGES: the Leaderboard's z-score reads
            # overview-stocks) gets that family's index entry as this run left it (built earlier in PAGES order, or
            # carried) and a reader of its decoded file
            if getattr(mod, 'READS_PAGES', ()):
                reads = set(mod.READS_PAGES)
                kw['page_entry'] = lambda f, n: self.pages[f]['index'].get(n) if f in reads else None
                kw['page_read'] = lambda f, n: (self.bucket.get_json(self.pages[f]['index'][n]['key'][len(PREFIX) + 1:])
                                                if f in reads else None)
            # UD664: a module computed from the prices this run read for its `price` file (Heat, filled there)
            if getattr(mod, 'USES_PRICES', False):
                if self.heat is None or not self.heat.enough():
                    log(family, built=False, reason=mod.UNAVAILABLE, kept=len(previous))
                    return
                kw['heat'] = self.heat
            now = mod.stamp(self.conn, **kw)
            # QA 2026-11-14: the index is carried only when it is whole: every entry of state.json was usable and every
            # object it names is in the bucket (else it is rebuilt, as an xsection file is put again)
            present = self.present_keys(family, previous)
            whole = (len(previous) == len(state.get(family) or {})
                     and all(e['key'][len(PREFIX) + 1:] in present for e in previous.values()))
            if mode != family and now == state.get(f'{family}_stamp') and previous and whole:
                log(family, built=False, reason='unchanged', files=len(previous))
                return
            names = {t: n for t, n, *_ in universe}
            lists_doc = self.stock_lists_doc()
            if lists_doc is None:                         # QA 2026-11-14: never publish a meta without the lists
                raise RuntimeError('stock lists unavailable')
            lists = list(zip(*(lists_doc.get(c, []) for c in ('list_key', 'kind', 'code', 'name', 'members'))))
            files, kept, carry = mod.files(self.conn, names, lists,
                                           stream=lambda sql, params: list(stream_rows(self.conn, sql, params)),
                                           carry=None if mode == family else page['carry'], previous=previous,
                                           present=present, read=lambda name: self.bucket.get_json(previous[name]['key'][len(PREFIX) + 1:]),
                                           **kw)
            if basis_carry is not None:
                carry = {**(carry or {}), 'basis': basis_carry}
        except Exception as e:  # noqa: BLE001 - the class only: a driver error may carry connection details
            page['failed'] = 'build'
            said = raised_message(e)                      # our own SQL's refusal names its cause (ERRORS M590)
            log(f'{family}_failed', step='build', error=type(e).__name__, kept=len(previous), **({'message': said} if said else {}))
            return
        if not files and not kept:                        # QA 2026-11-14: no data date (a table emptied by a repair):
            if previous:                                  # keep what is published rather than wipe it
                page['failed'] = 'empty'
                log(f'{family}_failed', step='empty', error='NoDataDates', kept=len(previous))
            else:
                log(family, built=False, reason='no data date')
            return
        try:
            index = {name: previous[name] for name in kept if name in previous}
            for name, doc, rows, as_of in files:
                body, sha = encode(doc)
                key, _ = self.store(previous.get(name, {}), family, None, name, body, sha, present, now=True)
                index[name] = {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': rows, 'as_of': as_of}
        except Exception as e:  # noqa: BLE001 - the class only
            page['failed'] = 'put'
            log(f'{family}_failed', step='put', error=type(e).__name__, kept=len(previous))
            return
        page.update(index=index, stamp=now, carry=carry)
        # a module may add its own counts to the line (corp_actions.log_fields: the figures per status)
        extra = mod.log_fields(files) if hasattr(mod, 'log_fields') else {}
        log(family, built=True, files=len(index), written=len(files), kept=len(kept),
            mb=round(sum(e['bytes'] for e in index.values()) / 1e6, 2), seconds=round(time.monotonic() - started, 1),
            **extra)

    radar = property(lambda self: self.pages['radar']['index'])
    radar_stamp = property(lambda self: self.pages['radar']['stamp'])
    radar_failed = property(lambda self: self.pages['radar']['failed'])
    overview = property(lambda self: self.pages['overview']['index'])
    overview_failed = property(lambda self: self.pages['overview']['failed'])
    watchlist = property(lambda self: self.pages['watchlist']['index'])
    watchlist_failed = property(lambda self: self.pages['watchlist']['failed'])
    sector = property(lambda self: self.pages['sector']['index'])
    sector_failed = property(lambda self: self.pages['sector']['failed'])
    corp_actions = property(lambda self: self.pages['corp_actions']['index'])
    corp_actions_failed = property(lambda self: self.pages['corp_actions']['failed'])
    broker_pnl = property(lambda self: self.pages['broker_pnl']['index'])
    broker_pnl_failed = property(lambda self: self.pages['broker_pnl']['failed'])
    leaderboard = property(lambda self: self.pages['leaderboard']['index'])
    leaderboard_failed = property(lambda self: self.pages['leaderboard']['failed'])
    volatile = property(lambda self: self.pages['volatile']['index'])
    volatile_failed = property(lambda self: self.pages['volatile']['failed'])

    def present_keys(self, family, previous):
        """The keys under `<family>/` of an indexed family (xsection, ref; one listing of that prefix; no cleanup runs
        during the run, it comes after state.json), or, when the bucket cannot list them, the keys of the previous index (`store` then trusts the
        index, as it trusts a manifest)."""
        try:
            return set(self.bucket.list(prefix=f'{family}/'))
        except Exception as e:  # noqa: BLE001 - the files are still written and indexed; the class only
            log(f'{family}_list_failed', error=type(e).__name__)
            return {x['key'][len(PREFIX) + 1:] for x in previous.values()}

    # ---- reference files and universe ------------------------------------------------------------------------
    def universe(self):
        return self.conn.execute(UNIVERSE_SQL).fetchall()

    def publish_refs(self, universe):
        # every column after ticker, name and type is a classification the backtest offers as a portfolio filter
        # (backtest CONTRACT.md, decision PF6; user 2026-10-27); readers take columns by name, so one can be added.
        # Values are stored as the table has them: 'Undefined' (no classification) is the readers' to set apart.
        names = ['ticker', 'name', 'type', 'sector', 'industry', 'instrument']
        tickers = {'schema_version': SCHEMA_VERSION, 'columns': names, **columnar(universe, names)}
        # EXEC-TERMINAL-FLOW-IND (user 2026-10-30): the observed usage profile (Institutional-heavy, Retail-heavy, Mixed,
        # Niche; DATABASE_CATALOG) for the Institutional vs Retail Net indicator; readers take columns by name
        brokers = self.conn.execute(BROKERS_SQL).fetchall()
        brokers_doc = {'schema_version': SCHEMA_VERSION, 'columns': ['code', 'name', 'type', 'classification'],
                       'type_means': 'broker domicile (label only; the Foreign figures use investor type)',
                       'classification_means': 'observed usage profile of IDX_Broker_Profile (current, applied to every date)',
                       **columnar(brokers, ['code', 'name', 'type', 'classification'])}
        docs = [('tickers', tickers), ('brokers', brokers_doc)]
        lists_doc = self.stock_lists_doc()
        if lists_doc is not None:
            docs.append(('stock_lists', lists_doc))
        for name, doc in docs:
            body, _ = encode(doc)
            self.bucket.put(ref_key(name), body, 'application/gzip')
            self.ref_written[name] = body                       # its content-keyed copy: index_refs

    def stock_lists_doc(self):
        """EXEC-SCREENER-STOCK-LISTS (user 2026-11-09): the reference file `stock_lists`, one row per enabled Stock_List
        (list_key, kind INDEX or KONGLO, code, name, definition, as_of = the last complete round that loaded it, members =
        its current tickers), for the Screener's index and group filters. Read-only and small (66 lists, about 4,200
        members; 5.9 ms on dev, verification/screener/stock_lists/inspect.log). A failure (the tables missing on an
        older database) leaves this file out of the run, logged: index_refs keeps the previous entry, the other
        reference files are written as usual."""
        try:
            rows = self.conn.execute(STOCK_LISTS_SQL).fetchall()
        except Exception as e:  # noqa: BLE001 - the class only; the other reference files do not depend on it
            log('stock_lists_failed', error=type(e).__name__)
            return None
        out = [(r[0], r[1], r[2], r[3], r[4], r[5].isoformat() if r[5] is not None else None, list(r[6] or [])) for r in rows]
        return {'schema_version': SCHEMA_VERSION, 'columns': STOCK_LIST_COLUMNS,
                'kind_means': {'INDEX': 'a Stockbit Indeks list', 'KONGLO': 'a Stockbit stock group (konglomerasi)'},
                'members_means': 'current members (the last complete stockbit-updater round, as_of); history not included',
                **columnar(out, STOCK_LIST_COLUMNS)}

    def index_refs(self, previous):
        """EXEC-MU-RUNTIME T5 (user chose option A, 2026-10-28): every reference file of REF_NAMES also under its content
        key `ref/<name>.<first 16 hex of sha256>.json.gz`, the exact bytes of its fixed-key copy: those put this run, or
        the fixed-key object as it stands (the logos, refreshed weekly). Stored through `store` as the xsection files
        are, against one listing of `ref/` (no cleanup runs during the run; a key the bucket holds is not put again; an
        indexed object it lacks is put again with the same bytes). Called after the fixed-key copies and before
        state.json, which carries the result as `refs`; collect_garbage deletes, in a later daily run, the content-keyed
        reference objects that index no longer names. A reference file that was never published (no logo run yet) has
        no entry; one whose copy fails keeps its previous entry (refs_failed: the run exits 3). -> the `refs` index."""
        present = self.present_keys('ref', previous)
        out, uploaded = {}, []
        for name in REF_NAMES:
            try:
                body = self.ref_written.get(name)
                if body is None:
                    body = self.bucket.get_raw(ref_key(name))
                if body is None:
                    continue
                doc = json.loads(gzip.decompress(body))
                rows = len(doc[doc['columns'][0]])                  # every reference file is columnar
                sha = hashlib.sha256(body).hexdigest()
                key, put = self.store(previous.get(name, {}), 'ref', None, name, body, sha, present, counted=False, now=True)
                out[name] = {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': rows}
                if put:
                    uploaded.append(name)
            except Exception as e:  # noqa: BLE001 - the class only; the fixed-key copy stands, the previous entry stays
                self.refs_failed.append(name)
                if name in previous:
                    out[name] = previous[name]
                log('ref_failed', name=name, error=type(e).__name__, kept=previous.get(name, {}).get('key'))
        log('refs', names=sorted(out), uploaded=uploaded, failed=self.refs_failed)
        return out

    def logos_stale(self, now=None):
        index = self.bucket.get_json(ref_key('logos'))
        if not index or not index.get('generated_at'):
            return True
        age = (now or dt.datetime.now(dt.timezone.utc)) - dt.datetime.fromisoformat(index['generated_at'])
        return age > dt.timedelta(days=LOGO_MAX_AGE_DAYS)

    def publish_logos(self, universe):
        """Every ticker's logo; an image is uploaded only when its sha256 changed."""
        get = self.get
        old = self.bucket.get_json(ref_key('logos')) or {}
        known = dict(zip(old.get('ticker', []), zip(old.get('file', []), old.get('sha256', []))))
        logoids = tradingview_logoids(get)
        tickers = [t for t, *_ in universe]
        with ThreadPoolExecutor(8) as ex:
            found = list(ex.map(lambda t: (t, logo_image(t, logoids.get(t), get)), tickers))
        now = dt.datetime.now(dt.timezone.utc).isoformat()
        rows, uploaded, sources = [], 0, {}
        for ticker, hit in found:
            if not hit:
                continue
            body, ext, source = hit
            sha, name = hashlib.sha256(body).hexdigest(), f'{ticker}.{ext}'
            if known.get(ticker) != (name, sha):
                self.uploads.put(f'logo/{name}', body, 'image/png' if ext == 'png' else 'image/svg+xml')
                uploaded += 1
            rows.append((ticker, name, sha, source, now))
            sources[source] = sources.get(source, 0) + 1
        doc = {'schema_version': SCHEMA_VERSION, 'columns': ['ticker', 'file', 'sha256', 'source', 'fetched_at'],
               **columnar(rows, ['ticker', 'file', 'sha256', 'source', 'fetched_at']), 'generated_at': now}
        body, _ = encode(doc)
        self.uploads.wait()                                         # the images before the index that names them
        self.bucket.put(ref_key('logos'), body, 'application/gzip')
        self.ref_written['logos'] = body                            # its content-keyed copy: index_refs
        log('logos', tickers=len(tickers), with_logo=len(rows), uploaded=uploaded, sources=sources,
            tradingview_logoids=len(logoids), without=[t for t, hit in found if not hit][:40])

    def dataset_first_year(self, dataset):
        return {'price': self.price_first_year, 'broker': self.broker_first_year,
                trade_flow.DATASET: self.trade_first_year}.get(dataset) or self.first_year

    def resolve_price_first_year(self):
        """Price and broker are published from their first stored year (price: user 2026-10-25; broker: T8, user
        2026-10-26 "data broker feel free untuk dipindahkan ke storage"); derived from the data, no year is coded."""
        first = self.conn.execute('SELECT min(date)::text FROM public."Price_Stock_Indonesia_IDX" '
                                  "WHERE timeframe = 'Daily' AND is_final").fetchone()[0]
        self.price_first_year = min(int(first[:4]), self.first_year) if first else self.first_year
        first = self.conn.execute('SELECT min(trade_date)::text FROM '
                                  'public."Feature_05_Foreign_Domestic_Broker_Detail"').fetchone()[0]
        self.broker_first_year = min(int(first[:4]), self.first_year) if first else self.first_year

    def data_through(self):
        price = self.conn.execute('SELECT max(date)::text FROM public."Price_Stock_Indonesia_IDX" '
                                  "WHERE timeframe = 'Daily' AND is_final").fetchone()[0]
        broker = self.conn.execute('SELECT max(trade_date)::text FROM '
                                   'public."Feature_05_Foreign_Domestic_Broker_Detail"').fetchone()[0]
        events = self.conn.execute('SELECT max(ingestion_time)::text FROM public.idx_event_annotation').fetchone()[0]
        broker_index = self.conn.execute('SELECT max(trade_date)::text FROM '
                                         f'public."{BROKER_TABLES["index"]}"').fetchone()[0]
        # EXEC-TRADE-FLOW-IND: the trade flow table's newest date (None before its migration); its first year is the first
        # year its files are kept from (dataset_first_year)
        trade, trade_first = self.trade_flow_through()
        self.trade_first_year = int(trade_first[:4]) if trade_first else None
        return {'price': price, 'broker': broker, 'events': events, 'broker_index': broker_index, 'trade_flow': trade}

    def kind_of(self, ticker):
        """stock or index (the run's universe); a ticker outside it reads as a stock, as before EXEC-IHSG-FLOW."""
        return (getattr(self, 'kinds', None) or {}).get(ticker, 'stock')

    # ---- modes -----------------------------------------------------------------------------------------------
    def run(self, mode, start_from=None, end_to=None, only=None, sweep=None):
        """One run of `mode`. The bucket requests go through `uploads` (EXEC-PUBLISHER-SPEED); its pool ends with the run,
        and a failed run drops the puts it had not started (the objects already put are content-keyed and harmless: no
        manifest or index names them, and the cleanup takes them once they are older than a finished run)."""
        try:
            self._run(mode, start_from, end_to, only, mode == 'daily' if sweep is None else sweep)
        except BaseException:
            # the step whose put failed, rather than the barrier that found it (the alert names it); and the in-memory
            # manifests and changes, which name objects that may never have been written, are dropped, so a later run
            # on this object reads the manifests from the bucket again (review 2026-10-29)
            if self.uploads.error_key:
                self.stage = PUT_STEPS.get(self.uploads.error_key.split('/', 1)[0], self.stage)
            self.manifests, self.changed, self.loaded_named, self.saved = {}, set(), {}, set()
            raise
        finally:
            self.uploads.close()

    def _run(self, mode, start_from=None, end_to=None, only=None, sweep=False):
        started = time.monotonic()
        self.step('plan')
        universe = self.universe()
        kind = {t: data_kind(typ) for t, _, typ, *_ in universe}
        self.kinds = kind
        # EXEC-FI-TERMINAL: the bonds, in the modes that publish them (daily: the changed years; backfill and
        # fixed_income: every year); their manifests are read with the stocks' (the cleanup's baseline names them)
        # (every mode rewrites the bond list, as it rewrites the ticker and broker lists)
        fi_all = self.fi_universe()
        fi_stamps = self.fi_stamps() if fi_all else {}
        fi = fi_all if mode in ('daily', 'backfill', 'fixed_income') else []
        through = self.data_through()
        self.basis_through = through['broker']                 # P9: the broker basis is measured through this date
        self.resolve_price_first_year()
        state = self.bucket.get_json('state.json') or {}
        self.previous_finished = state.get('finished_at')
        self.broker_files_checked_at = state.get('broker_files_checked_at')    # changed_broker_years moves it on
        previous = xsection_entries(state.get('xsection'))        # the index terminal-api serves (EXEC-SCREENER)
        previous_refs = ref_entries(state.get('refs'))            # EXEC-MU-RUNTIME T5
        previous_pages = {f: page_entries(state.get(f), f) for f in PAGES}     # EXEC-RADAR R5, EXEC-OVERVIEW
        # the full cleanup after state.json needs what the bucket held before this run wrote anything (collect_garbage)
        before = self.cleanup_baseline() if sweep else None
        if mode in ('daily', 'backfill', 'packs', 'events', 'intraday', 'fixed_income', 'edge_algo'):   # the modes that read every manifest
            loaded = time.monotonic()
            self.load_manifests([*kind, *(t for t, *_ in fi)])
            log('planning', step='manifests read', tickers=len(kind), seconds=round(time.monotonic() - loaded, 1),
                threads=self.threads)
        if before is not None:
            before['named'] = {t: named_keys(m) for t, m in self.manifests.items()}
            before['indexes'] = {'xsection': previous, 'ref': previous_refs, **previous_pages}
        todo = []  # (dataset, ticker, year, stamp)
        years = range(self.broker_first_year, self.last_year + 1)
        if mode == 'backfill':
            done = self.broker_rounds(None)                       # every file is written: the rounds so far are in them
            self.broker_files_checked_at = done[-1][0].isoformat() if done else self.broker_files_checked_at
            todo = [('price', t, y, None) for t in kind for y in range(self.price_first_year, self.last_year + 1)]
            todo += [('broker', t, y, None) for t, typ in kind.items() if typ in BROKER_TABLES for y in years]
            todo += self.changed_events(kind, force=True)
        elif mode == 'daily':
            todo = self.changed_prices(kind)
            # Stage C2 (lens 1 F11, lens 2 F5): a price year before the last one changed is a reloaded history (UPDATE_TABLE
            # part C); the last year changes with every new candle, and an action that recent is measured as recent
            todo += self.changed_events(kind, prices={t for d, t, y, _ in todo if d == 'price' and y is not None and y < self.last_year})
            todo += self.changed_broker_years(kind, state, through, years)
        elif mode == 'events':
            todo = self.changed_events(kind)
        elif mode in ('logos', 'packs', 'intraday', 'fixed_income', 'broker-days', 'edge_algo', 'trade_flow', *PAGES):
            todo = []
        elif mode == 'broker-range':
            tickers = only or [t for t, typ in kind.items() if typ in BROKER_TABLES]
            lo, hi = int(start_from[:4]), int(end_to[:4])
            todo = [('broker', t, y, None) for t in tickers if kind.get(t) in BROKER_TABLES
                    for y in range(max(lo, self.broker_first_year), hi + 1)]
            # P9: republished broker rows may change a ticker's broker basis
            todo += self.changed_events(kind, only=set(tickers))
        else:
            raise SystemExit(f'unknown mode {mode}')
        fi_todo = self.changed_fixed_income(fi, fi_stamps, force=mode in ('backfill', 'fixed_income')) if fi else []
        if mode == 'daily':                                  # P9.4: the actions whose broker basis needs attention
            self.basis_report = self.basis_attention()
            self.basis_breaks = self.scale_breaks()
            log('broker_basis', measured=len(self.basis_cache), attention=len(self.basis_report),
                price_breaks=len(self.basis_breaks),
                **{k: sum(1 for x in self.basis_report if x['status'] == k) for k in ('pending', 'unresolved')},
                raw_price=sum(1 for x in self.basis_report if x['price'] == 'raw'))
        self.daily_off = state.get('daily_off') or []
        if mode == 'daily':
            self.daily_off = self.daily_scale([(t, y) for d, t, y, _ in todo if d == 'price' and kind.get(t) == 'stock'], self.daily_off)
        log('plan', mode=mode, files=len(todo), fi_files=len(fi_todo), window=[self.first_year, self.last_year],
            price_first_year=self.price_first_year, broker_first_year=self.broker_first_year, data_through=through)
        self.step('files')
        touched = set()
        for n, (dataset, ticker, year, stamp) in enumerate(todo, 1):
            self.publish(dataset, ticker, year, stamp)
            touched.add(ticker)
            if n % 500 == 0:
                log('progress', done=n, of=len(todo), written=self.written, mb=round(self.bytes / 1e6, 1))
        units = {t: {'yield': yu, 'price': pu} for t, _, _, yu, pu in fi}
        fi_touched = set()
        for dataset, ticker, year, stamp in fi_todo:
            self.publish_fi(dataset, ticker, year, stamp, units[ticker][dataset])
            fi_touched.add(ticker)
        # packs: every ticker in mode packs (or a ticker without them yet), else the tickers whose files changed
        self.step('packs')
        for ticker in sorted(fi_touched):
            self.publish_fi_packs(ticker, units[ticker], force=mode in ('backfill', 'fixed_income'))
        pack_tickers = list(kind) if mode in ('packs', 'backfill') else sorted({t for _, t, _ in self.changed if t in kind})
        for n, ticker in enumerate(pack_tickers, 1):
            self.publish_packs(ticker, kind.get(ticker), force=mode == 'backfill')
            touched.add(ticker)
            if n % 200 == 0:
                log('progress', step='packs', done=n, of=len(pack_tickers), written=self.written, mb=round(self.bytes / 1e6, 1))
        # EXEC-INTRADAY-FEATURES C1: the intraday files after the packs, before the manifests that name them
        self.step('intraday')
        series, timeframes, self.intraday_seen = self.intraday_plan(mode, kind, state, only)
        changed_series = 0
        for n, (ticker, tf, changed_from) in enumerate(series, 1):
            if self.publish_intraday(ticker, tf, timeframes[tf], changed_from):
                touched.add(ticker)
                changed_series += 1
            if n % 500 == 0:
                log('progress', step='intraday', done=n, of=len(series), written=self.written, mb=round(self.bytes / 1e6, 1))
        if series:
            log('intraday', series=len(series), changed=changed_series, written=self.written, mb=round(self.bytes / 1e6, 1))
        self.intraday_off = state.get('intraday_off') or []
        if mode == 'daily' and timeframes:
            self.intraday_off = self.intraday_scale(series, self.intraday_off)
        # FUTURE_PLAN EDGE-ALGO-FLOW: after the broker files (the broker data is in), before the manifests that name them
        self.step('edge_algo')
        touched |= self.publish_edge_algo(mode, kind, todo, through, start_from, only)
        # EXEC-TRADE-FLOW-IND: the stocks' trade flow years, before the manifests that name them
        self.step('trade_flow')
        touched |= self.publish_trade_flow(mode, kind, through, only, state)
        # EXEC-SCREENER: the xsection files after the files and packs (a pack the price file finds stale is republished
        # here, so its manifest is saved below) and before state.json, which indexes them. A file whose rebuild fails
        # keeps its previous entry; the Terminal's and the Backtest's publication goes on.
        self.step('xsection')
        self.xsection, self.xsection_failed = dict(previous), []
        rebuilt = [name for name, modes in XSECTION_REBUILT_BY.items() if mode in modes]
        # a key the bucket holds is not put again; an indexed object the listing lacks (deleted by hand) is put again,
        # the same bytes. The cleanup runs after state.json, so no object this listing names is deleted during the run.
        # One listing serves the broker day files and the intraday files too (EXEC-SCREENER-FLOW-CANDLES P4,
        # EXEC-MULTI-TIMEFRAME F1).
        intraday_files = mode in INTRADAY_XSECTION_REBUILT_BY and bool(timeframes)
        present = (self.present_keys('xsection', previous) if rebuilt or intraday_files or mode in BROKER_DAYS_MAINTAINED_BY
                   else None)
        for name in rebuilt:
            try:
                self.xsection[name] = self.publish_xsection(name, kind, through, touched, previous, present)
            except XsectionSkipped as e:
                log('xsection_skipped', name=name, reason=str(e))
            except Exception as e:  # noqa: BLE001 - the class only: a driver error may carry connection details
                self.xsection_failed.append(name)
                log('xsection_failed', name=name, error=type(e).__name__, kept=self.xsection.get(name, {}).get('key'))
        # EXEC-MULTI-TIMEFRAME F1: the intraday-{tf} files, one timeframe at a time (each about 1.3 M rows), put at once
        self.publish_intraday_xsections(mode, kind, timeframes, series, state, previous, present, touched)
        # EXEC-SCREENER-FLOW-CANDLES P4: the broker day files, put at once (a failed date keeps its entry), before state.json
        self.publish_broker_days(mode, kind, state, previous, present, sweep)
        # EXEC-RADAR R5, EXEC-OVERVIEW: each page's files, put at once; a failure keeps its previous index (the rest is
        # published)
        for family in PAGES:
            self.step(family)
            self.publish_page(family, mode, state, previous_pages[family], universe)
        # barrier: every data file, pack and xsection file is in the bucket before a manifest names it
        self.uploads.wait()
        self.step('manifests')
        # ERRORS M1416: with the tickers a failed step had already changed (its files are in the bucket, one by one whole)
        touched |= self.unsaved() - fi_touched
        for ticker in sorted(touched):
            datasets = {'price': through['price']}
            if kind.get(ticker) == 'stock':
                datasets['broker'] = through['broker']
            elif kind.get(ticker) == 'index' and self.manifest(ticker)['datasets'].get('broker', {}).get('files'):
                datasets['broker'] = through['broker_index']        # EXEC-IHSG-FLOW: the INDEX table's own date
            if self.manifest(ticker)['datasets'].get('events', {}).get('files'):
                datasets['events'] = through['events']
            if self.manifest(ticker)['datasets'].get(trade_flow.DATASET, {}).get('files'):
                # EXEC-TRADE-FLOW-IND: the table's newest date; a run that did not bring its files to it (a failed step, a
                # mode without the step) keeps the date this manifest already says (ERRORS M1416)
                brought = mode in trade_flow.MAINTAINED_BY and not self.trade_flow_failed
                datasets[trade_flow.DATASET] = (through.get('trade_flow') if brought
                                                else self.manifest(ticker)['datasets'][trade_flow.DATASET].get('data_through'))
            self.save_manifest(ticker, datasets)
        meta = {row[0]: row for row in fi}
        for ticker in sorted(fi_touched):
            self.save_fi_manifest(ticker, meta[ticker], fi_stamps)
        self.uploads.wait()
        self.step('refs')
        self.publish_refs(universe)
        self.publish_fi_ref(fi_all, fi_stamps)                 # the bond list (empty when the table has none)
        if mode == 'logos' or (mode == 'daily' and self.logos_stale()):
            self.publish_logos(universe)
        # EXEC-MU-RUNTIME T5: the reference files' content-keyed copies, after their fixed-key copies and before the
        # state.json that indexes them (every mode: the ticker and broker lists are rewritten by every run)
        self.refs = self.index_refs(previous_refs)
        # barrier: every manifest and content-keyed reference copy is in the bucket before state.json
        self.uploads.wait()
        self.step('state')
        broker_through = through['broker'] if mode in ('backfill', 'daily') else state.get('broker_through')
        # EXEC-IHSG-FLOW: the index broker table's date, apart from broker_through (the stocks' Feature 05 date that
        # terminal-api /state and the backtest's catalog.flow.data_through read, CONTRACT.md); not served by terminal-api
        broker_index_through = (through['broker_index'] if mode in ('backfill', 'daily', 'broker-range')
                                else state.get('broker_index_through'))
        self.broker_behind = self.conn.execute(BEHIND_SQL, (through['broker'],)).fetchone()[0] if through['broker'] else None
        self.finished_at = dt.datetime.now(dt.timezone.utc).isoformat()
        self.bucket.put('state.json', json.dumps({
            'schema_version': SCHEMA_VERSION, 'price_through': through['price'], 'broker_through': broker_through,
            'broker_index_through': broker_index_through,
            # EXEC-TRADE-FLOW-IND: the trade flow table's newest date as this run read it (None before the table exists);
            # a mode that does not maintain the files, and a run whose step failed (ERRORS M1416), keep the date of the run
            # that last published them
            'trade_flow_through': (through.get('trade_flow') if mode in trade_flow.MAINTAINED_BY and not self.trade_flow_failed
                                   else state.get('trade_flow_through')),
            # publisher-private: the stamps' digest the indexed `tradeflow` file was built from (kept as it was when the
            # file failed or was not built by this run, so the next daily run builds it)
            'trade_flow_stamp': (self.trade_stamp if self.trade_stamp and all(n in self.xsection and n not in self.xsection_failed
                                                                                         for n in TRADE_FLOW_FILES) else state.get('trade_flow_stamp')),
            'broker_behind_sessions': self.broker_behind,
            'window': [self.first_year, self.last_year], 'price_first_year': self.price_first_year,
            'broker_first_year': self.broker_first_year, 'last_mode': mode, 'xsection': self.xsection,
            'refs': self.refs,
            # EXEC-RADAR R5, EXEC-OVERVIEW: each page's index (terminal-api serves it to the EDGE gateway only, never
            # on /state), its stamp and what the next run may reuse (publisher-private)
            **{k: v for f, page in self.pages.items()
               for k, v in ((f, page['index']), (f'{f}_stamp', page['stamp']), (f'{f}_carry', page['carry']))},
            'intraday_change_seen': self.intraday_seen.isoformat() if self.intraday_seen else state.get('intraday_change_seen'),
            'intraday_change_snapshot': self.intraday_snapshot or state.get('intraday_change_snapshot'),        # publisher-private
            # EXEC-MULTI-TIMEFRAME F1: per published intraday-{tf} file its newest session with bars and the bars per
            # year it carries (terminal-api /state serves it); its stamps are publisher-private
            'intraday': self.intraday_state, 'intraday_xsection_stamps': self.intraday_stamps,
            # EXEC-SCREENER-FLOW-CANDLES P4: publisher-private (terminal-api STATE_FIELDS does not serve them)
            'broker_days_checked_at': self.broker_days_checked_at, 'broker_day_stamps': self.broker_day_stamps,
            'broker_files_checked_at': self.broker_files_checked_at, 'intraday_off': self.intraday_off,
            'daily_off': self.daily_off,
            'finished_at': self.finished_at}).encode(), 'application/json')
        self.step('cleanup')
        log('done', mode=mode, files_planned=len(todo), files_written=self.written, mb=round(self.bytes / 1e6, 2),
            tickers=len(touched), fixed_income=len(fi_touched), seconds=round(time.monotonic() - started, 1),
            broker_behind_sessions=self.broker_behind,
            xsection=sorted(self.xsection), xsection_failed=self.xsection_failed,
            broker_days_failed=self.broker_days_failed, refs=sorted(self.refs),
            refs_failed=self.refs_failed, **{f: len(p['index']) for f, p in self.pages.items()},
            **{f'{f}_failed': p['failed'] for f, p in self.pages.items()}, phases=self.phases,
            threads=self.threads)
        # EXEC-PUBLISHER-SPEED (user 2026-10-29, "Ok setuju"): the objects this publication stopped naming go once no
        # reader can still use them, by name, without a listing of the bucket (delete_replaced)
        indexes = {'xsection': self.xsection, 'ref': self.refs, **{f: p['index'] for f, p in self.pages.items()}}
        self.delete_replaced({'xsection': previous, 'ref': previous_refs, **previous_pages}, indexes)
        if sweep:
            # ERRORS M301: the full cleanup, the safety net for what a crashed or stopped run left, once a day; after
            # the publication, never in front of it, given up after SWEEP_SECONDS; a failure only logs
            if before is not None:
                self.bounded(SWEEP_SECONDS, 'sweep', lambda: self.sweep(indexes, before))
            else:
                log('gc_skipped', reason='no listing of the bucket before this run')

    # ---- trade flow (EXEC-TRADE-FLOW-IND, trade_flow.py) -----------------------------------------------------------------
    def trade_flow_through(self):
        """-> (newest date, first date) of the trade flow table as text, or (None, None) before the migration is applied,
        while the login may not read it, or while it is empty. Never raises: the publication goes on without it."""
        try:
            if not trade_flow.available(self.conn):
                return None, None
            return tuple(self.conn.execute(trade_flow.THROUGH_SQL).fetchone())
        except Exception as e:  # noqa: BLE001 - the class only: a driver error may carry connection details
            log('trade_flow_unreadable', error=type(e).__name__)
            return None, None

    def publish_trade_flow(self, mode, kind, through, only=None, state=None):
        """The trade flow years of every stock whose source stamp differs from its manifest (every year in the modes
        backfill and trade_flow), and the removal of a year the table no longer holds. -> the tickers whose manifest
        changed. A failure is logged and the run goes on (trade_flow_failed: a partial publication, exit 3)."""
        if mode not in trade_flow.MAINTAINED_BY:
            return set()
        try:
            if not through.get('trade_flow'):
                log('trade_flow_unavailable', reason=trade_flow.UNAVAILABLE)
                return set()
            started, force = time.monotonic(), mode in ('backfill', 'trade_flow')
            stocks = {t for t, typ in kind.items() if typ == 'stock' and (not only or t in only)}
            stamps = {}
            for ticker, year, n, last, ingested, total in self.conn.execute(trade_flow.STAMPS_SQL).fetchall():
                if ticker in stocks and year >= self.dataset_first_year(trade_flow.DATASET):
                    stamps[(ticker, year)] = trade_flow.stamp(n, last, ingested, total)
            # the digest of every stamp: the Screener's file is built from the same rows, so a daily run whose digest is
            # the one state.json holds builds nothing again (xsection_tradeflow); kept in state.json only once that file
            # is in the index of this run (run: 'trade_flow_stamp')
            self.trade_stamp = hashlib.sha256(json.dumps([BROKER_DAY_SESSIONS, *sorted((t, y, s) for (t, y), s in stamps.items())],
                                                         separators=(',', ':')).encode()).hexdigest()[:16]
            self.trade_unchanged = mode == 'daily' and only is None and (state or {}).get('trade_flow_stamp') == self.trade_stamp
            touched, written = set(), 0
            for (ticker, year), stamp in sorted(stamps.items()):
                current = self.manifest(ticker)['datasets'].get(trade_flow.DATASET, {}).get('files', {}).get(str(year), {})
                if force or current.get('stamp') != stamp:
                    self.publish(trade_flow.DATASET, ticker, year, stamp)
                    touched.add(ticker)
                    written += 1
            # a year the manifest names and the table no longer holds (rows deleted) is taken out, as an empty price year is
            for ticker in sorted(stocks):
                for year in list(self.manifest(ticker)['datasets'].get(trade_flow.DATASET, {}).get('files', {})):
                    if (ticker, int(year)) not in stamps:
                        self.publish(trade_flow.DATASET, ticker, int(year))
                        touched.add(ticker)
            log('trade_flow', mode=mode, ticker_years=len(stamps), published=written, tickers=len(touched),
                through=through['trade_flow'], seconds=round(time.monotonic() - started, 1))
            return touched
        except Exception as e:  # noqa: BLE001 - the class only: a driver error may carry connection details
            self.trade_flow_failed = ['trade_flow']
            log('trade_flow_failed', error=type(e).__name__)
            return set()                                    # what it changed before is saved from the manifests (unsaved)

    # ---- EDGE algo (FUTURE_PLAN EDGE-ALGO-FLOW, edge_algo.py) ----------------------------------------------------------
    def publish_edge_algo(self, mode, kind, todo, through, start_from=None, only=None):
        """refresh_edge_algo, then the EDGE algo file of every stock whose rows changed, and of a built stock whose
        manifest names no file of the current rule (the first run after the build). -> the tickers whose manifest
        changed. A failure is logged and the run goes on (edge_algo_failed: a partial publication, exit 3)."""
        if mode not in edge_algo.MAINTAINED_BY or not through.get('broker'):
            return set()
        stocks = {t for t, typ in kind.items() if typ == 'stock'}
        try:
            if not edge_algo.available(self.conn):
                log('edge_algo_unavailable', reason=edge_algo.UNAVAILABLE)
                return set()
            refreshed, started = [], time.monotonic()
            if mode == 'edge_algo':
                names = only or [r[0] for r in self.conn.execute(edge_algo.UNIVERSE_SQL).fetchall()]
                for k in range(0, len(names), edge_algo.FULL_BATCH):
                    refreshed += edge_algo.refresh(self.conn, through['broker'], 'full', tickers=names[k:k + edge_algo.FULL_BATCH])
                    log('progress', step='edge_algo', done=min(k + edge_algo.FULL_BATCH, len(names)), of=len(names),
                        seconds=round(time.monotonic() - started, 1))
            elif mode in ('daily', 'broker-range'):
                recompute = (edge_algo.recompute_plan(todo, self.last_year)
                             if mode == 'daily' else {t: start_from for t in (only or sorted(stocks))} if start_from else {})
                refreshed = edge_algo.refresh(self.conn, through['broker'], 'daily', recompute or None)
            built = {r[0] for r in self.conn.execute(edge_algo.BUILT_SQL, (edge_algo.RULE,)).fetchall()} & stocks
            changed = {r[0]: r[1] for r in refreshed if r[2]}
            names = sorted(built if mode in ('backfill', 'edge_algo') else
                           (set(changed) | {t for t in built if (self.manifest(t).get('algo') or {}).get('rule') != edge_algo.RULE}) & built)
            log('edge_algo', mode=mode, refreshed=len(refreshed), sessions=sum(r[2] for r in refreshed),
                picks=sum(r[3] for r in refreshed), not_built=sum(1 for r in refreshed if r[4] == 'not_built'),
                not_available=sum(1 for r in refreshed if r[4] in ('short_history', 'few_members')), files=len(names),
                seconds=round(time.monotonic() - started, 1))
            touched = set()
            for n, ticker in enumerate(names, 1):
                if self.publish_algo(ticker, changed.get(ticker, edge_algo.FIRST) if mode in ('daily', 'broker-range') else edge_algo.FIRST):
                    touched.add(ticker)
                if n % 200 == 0:
                    log('progress', step='edge_algo files', done=n, of=len(names), written=self.written)
            return touched
        except Exception as e:  # noqa: BLE001 - the class only: a driver error may carry connection details
            self.edge_algo_failed = ['edge_algo']
            log('edge_algo_failed', error=type(e).__name__)
            return set()                                    # what it changed before is saved from the manifests (unsaved)

    def publish_algo(self, ticker, changed_from=edge_algo.FIRST):
        """The stock's two EDGE algo parts (edge_algo.parts) and its manifest entry; the older part is read again only when
        the change reaches before the recent part's first day, the year rolled over, or the manifest has none of it.
        -> True when the manifest entry changed."""
        m = self.manifest(ticker)
        entry = m.get('algo') or {}
        last_cut = entry.get('from')
        keep_older = (entry.get('rule') == edge_algo.RULE and 'older' in entry.get('parts', {}) and entry.get('older_digest')
                      and changed_from is not None and last_cut and changed_from >= last_cut)
        got = edge_algo.read(self.conn, ticker, older=True)
        if got is None:
            if m.pop('algo', None) is not None:
                self.changed.add(('algo', ticker, None))
                return True
            return False
        through, cut, status, recent, older = got
        if keep_older and cut == last_cut:
            new_doc, old_doc = edge_algo.parts(ticker, recent, ([], [], []), through, status, cut)
            new_doc['part']['older'] = {'digest': entry['older_digest'], 'rows': entry['parts']['older'].get('rows', 0)}
            old_doc = None
        else:
            new_doc, old_doc = edge_algo.parts(ticker, recent, older, through, status, cut)
        parts = dict(entry.get('parts') or {}) if entry.get('rule') == edge_algo.RULE else {}
        for name, doc in (('recent', new_doc), ('older', old_doc)):
            if doc is None:
                continue
            body, sha = encode(doc)
            key, uploaded = self.store(parts.get(name, {}), edge_algo.FAMILY, ticker, name, body, sha)
            if uploaded:
                self.changed.add(('algo', ticker, name))
            days = doc['days']['d']
            parts[name] = {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': len(days),
                           'first': days[0] if days else None, 'last': days[-1] if days else None}
        new_entry = {'rule': edge_algo.RULE, 'through': through, 'from': cut, 'status': status, 'parts': parts,
                     'older_digest': new_doc['part']['older']['digest']}
        if new_entry == entry:
            return False
        m['algo'] = new_entry
        return True

    def replaced_keys(self, previous_indexes, indexes):
        """The objects this run's publication stopped naming: keys a manifest named when this run read it and no longer
        names, and keys the previous state.json index named and the new one does not. A key the new publication names
        (any manifest this run holds, either index) is never one of them, and neither is a key of a manifest this run
        changed and did not put: the bucket's one still names it (ERRORS M1416)."""
        index_keys = lambda entries: {e['key'][len(PREFIX) + 1:] for e in (entries or {}).values()}
        gone = set()
        for ticker, was in self.loaded_named.items():
            if ticker in self.manifests and ticker in self.saved:   # one this run no longer holds, or did not put, replaced nothing
                gone |= was - named_keys(self.manifests[ticker])
        for family, entries in previous_indexes.items():
            gone |= index_keys(entries) - index_keys(indexes.get(family))
        named_now = set().union(*(named_keys(m) for m in self.manifests.values())) if self.manifests else set()
        named_now |= set().union(*(was for t, was in self.loaded_named.items() if t in self.manifests and t not in self.saved))
        named_now |= set().union(*(index_keys(e) for e in indexes.values()))
        return gone - named_now

    def delete_replaced(self, previous_indexes, indexes):
        """EXEC-PUBLISHER-SPEED (user 2026-10-29: "ketika file di storage sudah fully updated, maka langsung di-switch
        ... dan proses penghapusan file lama langsung dijalankan"; "Ok setuju" on a 10-minute wait): after state.json,
        wait `delete_after` seconds, then delete the keys this publication stopped naming (replaced_keys). A reader of
        the previous publication holds its files for at most terminal-api's manifest cache (60 s), a URL's lifetime
        (120 s) and a download; the wait is never below MIN_DELETE_AFTER_SECONDS. A run stopped during the wait deletes
        nothing (the sweep takes those later), and so does a run whose state.json another run replaced during the wait:
        that run's manifests may name one of these keys again (content that returned), so the sweep, which reads them,
        decides instead. A failure only logs; the publication is out."""
        self.replaced = sorted(self.replaced_keys(previous_indexes, indexes))
        if not self.replaced:
            log('replaced', objects=0); return
        log('replaced_wait', objects=len(self.replaced), seconds=self.delete_after)
        wait(self.delete_after)
        try:
            if not self.still_current():
                log('replaced_skipped', reason='a newer publication came out during the wait', objects=len(self.replaced))
                return
            started = time.monotonic()
            failed = self.bucket.delete(self.replaced)
            log('replaced', objects=len(self.replaced), deleted=len(self.replaced) - len(failed), not_deleted=len(failed),
                waited=self.delete_after, seconds=round(time.monotonic() - started, 1))
        except Exception as e:  # noqa: BLE001 - the publication is out; the sweep takes what stays; the class only
            log('replaced_failed', error=type(e).__name__)

    def still_current(self):
        """True while the bucket's state.json is still this run's publication (another run may publish after it)."""
        return (self.bucket.get_json('state.json') or {}).get('finished_at') == self.finished_at

    def sweep(self, indexes, before):
        """The daily full cleanup after this run's publication (collect_garbage with its baseline), unless another run
        published since: this run's baseline and indexes no longer describe the bucket (the next sweep runs instead)."""
        try:
            if not self.still_current():
                log('gc_skipped', reason='a newer publication came out after this run'); return
        except Exception as e:  # noqa: BLE001 - the class only; the publication is out
            log('gc_failed', step='sweep', error=type(e).__name__); return
        self.collect_garbage(indexes, before)

    def bounded(self, seconds, step, work):
        """work() in a thread joined for at most `seconds`; past that it is logged as gc_failed (step, TimeoutError) and
        left to the end of the process (one hung listing page can take minutes of retries)."""
        worker = threading.Thread(target=work, daemon=True)
        worker.start()
        worker.join(seconds)
        if worker.is_alive():
            log('gc_failed', step=step, error='TimeoutError', seconds=seconds)

    def cleanup_baseline(self):
        """What the bucket held before this run wrote anything, for the cleanup after its state.json (collect_garbage):
        the time of the last finished run (state.json LastModified) and of every manifest, from two listings (a prefix
        each; about 2 s on dev). None, logged as gc_failed, when the bucket cannot list them: the cleanup is skipped and
        the run publishes."""
        found = {}

        def read():
            try:
                deadline = time.monotonic() + BASELINE_SECONDS
                finished = (self.bucket.list(deadline, prefix='state.json').get('state.json') or (None,))[0]
                found['baseline'] = {'finished': finished, 'manifests': {
                    key[len('manifest/'):-len('.json')]: at for key, (at, _) in self.bucket.list(deadline, prefix='manifest/').items()
                    if key.endswith('.json') and key.count('/') == 1}}
            except Exception as e:  # noqa: BLE001 - the cleanup never stops a publication; the class only, no detail
                found['error'] = type(e).__name__
        # in a thread joined for at most BASELINE_SECONDS: the listing's own deadline is checked only between pages,
        # and one hung page can take minutes of retries (review 2026-10-29); a listing still going is left to finish
        # on its own (read-only, its result unused)
        worker = threading.Thread(target=read, daemon=True)
        worker.start()
        worker.join(BASELINE_SECONDS)
        if 'baseline' in found:
            return found['baseline']
        log('gc_failed', step='baseline', error=found.get('error', 'TimeoutError'))
        return None

    def collect_garbage(self, indexes=None, before=None):
        """ERRORS M250 (user 2026-10-27, option A of 3): delete the data files and packs no manifest names any more, and
        the files of an indexed family (INDEXED: xsection, EXEC-SCREENER; ref, EXEC-MU-RUNTIME T5) their state.json
        index no longer names (that index is their manifest), once no reader can still use them.

        Since EXEC-PUBLISHER-SPEED (user 2026-10-29, "Ok setuju") each run deletes what it replaced by name
        (delete_replaced), and this full cleanup is the daily safety net for what a crashed or stopped run left: the
        daily run at TERMINAL_SWEEP_WIB (sweep_due) calls it after its own state.json and delete_replaced (ERRORS M301:
        before, it ran in front of the first write and one slow listing delayed the publication 19 minutes), and the
        `cleanup` mode calls it alone. Its listing goes per folder (the manifests and state.json, then each family) with
        LIST_PAGE_KEYS keys a page and a log line per folder. A run calls it with `before`, what the bucket held when
        the run started (cleanup_baseline, plus `named`: each manifest's keys as read then, and `indexes`: that
        state.json's index entries), and `indexes`, the entries this run wrote. An object a reader of either publication
        can hold is kept: the rule below protects what the previous manifests and indexes name as well as the new ones,
        and its times are those of the previous state.json. So it deletes what the old cleanup deleted at the start of
        this same run, at its end instead (minus an object this run names again, which the old one deleted and then put
        again). The grace is measured at the end: a manual run that starts within the hour after the last one and ends
        after it may delete, still never sooner than GC_GRACE_SECONDS after that run. Without `before` (a call outside a run) the bucket's
        state.json and manifests are both "previous" and "new": the rule of the old cleanup.

        An object is deleted only when all of these hold:
          - its key is <family>/<ticker>/<file>, the family being one that the manifests name (derived from them, so a
            new dataset is covered), and the ticker has a manifest that names at least one file but not this one (with
            `before`: neither its manifest as read at the start nor the one this run holds names it); or its key is an
            object of an indexed family (its pattern: `xsection/<name>.<16 hex>.json.gz`, `ref/<name>.<16 hex>.json.gz`;
            nothing else under xsection/ or ref/, so the fixed-key reference files never match) and that family's
            state.json index names at least one file but not this one (with `before`: neither the previous nor the new
            index names it; terminal-api presigns only what an index names; a previous state.json without an index of
            the family, from a publisher before its writer or a rollback to one, deletes none of that family);
          - that manifest and the object were written no later than the last finished run's state.json (with `before`:
            the one this run started from): a manifest written after it comes from a run that did not finish, and
            terminal-api may still serve the one before it; an object written after it may belong to such a run, or to
            this one;
          - that run ended at least GC_GRACE_SECONDS ago.
        A listing longer than GC_LIST_SECONDS is abandoned and nothing is deleted.
        Manifests, the fixed-key reference files, logos and state.json are never deleted. A failure is logged; the run
        goes on."""
        try:
            started = time.monotonic()
            deadline = started + GC_LIST_SECONDS
            # per prefix (ERRORS M301): the manifests and state.json first, then, below, each family's folder in parallel
            listing = {**self.bucket.list(deadline, prefix='manifest/'), **self.bucket.list(deadline, prefix='state.json')}
            finished = before['finished'] if before is not None else (listing.get('state.json') or (None,))[0]
            if finished is None:
                log('gc_skipped', reason='no finished run (state.json)'); return 0
            age = (self.clock() - finished).total_seconds()
            if age < GC_GRACE_SECONDS:
                log('gc_skipped', reason='the last run finished too recently', seconds=round(age), grace=GC_GRACE_SECONDS)
                return 0
            named, skipped = {}, 0
            listed = {k[len('manifest/'):-len('.json')] for k in listing if k.startswith('manifest/') and k.endswith('.json')}
            if before is None:
                self.load_manifests(sorted(listed))                # in parallel; a call outside a run reads them all
            for key, (at, _) in list(listing.items()):
                if not (key.startswith('manifest/') and key.endswith('.json')):
                    continue
                ticker = key[len('manifest/'):-len('.json')]
                if before is None:
                    keys = named_keys(self.manifests.get(ticker))
                elif (was := before['manifests'].get(ticker)) is None or was > finished:
                    keys = set()                                  # new in this run, or written by a run that did not finish
                elif ticker in before['named']:
                    keys = before['named'][ticker] | named_keys(self.manifests.get(ticker))
                else:                                             # not read at the start: this run did not write it
                    keys = named_keys(self.bucket.get_json(key)) if at == was else set()
                if not keys or (before is None and at > finished):
                    skipped += 1                                  # unread, empty, or written by a run that did not finish
                    continue
                named[ticker] = keys
            families = {k.split('/', 1)[0] for keys in named.values() for k in keys}
            prefixes = sorted(families | set(INDEXED))
            with ThreadPoolExecutor(max(1, min(8, len(prefixes))), thread_name_prefix='list') as ex:
                for part in ex.map(lambda family: self.bucket.list(deadline, prefix=f'{family}/'), prefixes):
                    listing.update(part)
            if indexes is None:
                state = self.bucket.get_json('state.json') or {}
                indexes = {family: read(state.get(field)) for family, (field, _, read) in INDEXED.items()}
            keys_of = lambda entries: {e['key'][len(PREFIX) + 1:] for e in (entries or {}).values()}
            indexed = {family: keys_of(indexes.get(family)) for family in INDEXED}
            if before is not None:                                # what either publication names; none if the old named none
                indexed = {family: (keys_of(before['indexes'].get(family)) | indexed[family])
                           if keys_of(before['indexes'].get(family)) else set() for family in INDEXED}
            doomed, freed, newer = [], 0, 0
            for key, (at, size) in listing.items():
                parts = key.split('/')
                if parts[0] in INDEXED and INDEXED[parts[0]][1].fullmatch(key):
                    if not indexed[parts[0]] or key in indexed[parts[0]]:
                        continue
                elif len(parts) != 3 or parts[0] not in families or parts[1] not in named or key in named[parts[1]]:
                    continue
                if at > finished:
                    newer += 1
                    continue
                doomed.append(key)
                freed += size
            failed = self.bucket.delete(sorted(doomed)) if doomed else []
            log('gc', deleted=len(doomed) - len(failed), not_deleted=len(failed), mb=round(freed / 1e6, 1),
                kept_newer_than_last_run=newer, tickers_skipped=skipped, families=sorted(families),
                xsection_named=len(indexed['xsection']), refs_named=len(indexed['ref']), objects_listed=len(listing),
                last_run_finished=finished, after_publication=before is not None,
                seconds=round(time.monotonic() - started, 1))
            return len(doomed) - len(failed)
        except Exception as e:  # noqa: BLE001 - the cleanup never stops a publication; the class only, no detail
            log('gc_failed', error=type(e).__name__)
            return 0

    def basis_of(self, ticker):
        """The ticker's broker basis rows (broker_basis), measured once per run."""
        if ticker not in self.basis_cache:
            actions = self.conn.execute(BASIS_ACTIONS_SQL, (ticker, list(PRICE_ACTION_TYPES))).fetchall()
            days, dated = {}, sorted(a[0] for a in actions)
            for ex, typ, *rest in actions:
                if self.basis_through and ex <= self.basis_through:
                    d = dt.date.fromisoformat(ex)
                    lo, hi = (d - dt.timedelta(days=BASIS_WINDOW_DAYS)).isoformat(), (d + dt.timedelta(days=BASIS_WINDOW_DAYS)).isoformat()
                    # check C1207 (B01): a decided split or bonus share is read back to its step search's first date
                    if typ in BASIS_STEP_TYPES and hi <= self.basis_through and not (len(rest) > 3 and rest[3]):
                        lo = min(lo, step_search_from(ex, next((x for x in reversed(dated) if x < ex), None)))
                    for row in self.conn.execute(BASIS_DAYS_SQL, (ticker, lo, hi)).fetchall():
                        days[row[0]] = row
            sides = {ex: tuple(self.conn.execute(BASIS_SIDES_SQL, (ticker, ex, ticker, ex)).fetchone())
                     for ex, *_ in actions if self.basis_through and ex <= self.basis_through}
            self.basis_cache[ticker] = broker_basis(actions, [days[d] for d in sorted(days)], self.basis_through, sides)
        return self.basis_cache[ticker]

    def run_basis(self, since, carried=None):
        """EXEC-BROKER-PNL (verification/broker_pnl/CONTRACT.md section 3): every broker basis decision this run holds for
        the price actions with an ex date from `since` through the broker date, [[ticker, ex, type, factor, status,
        decided], ...] in (ticker, ex, type) order, an action listed twice with its worst status (ACTION_BASIS_STATUSES, as
        action_basis_column), decided = ex + BASIS_WINDOW_DAYS (a broker step row's: its action's ex date, `step_of`, +
        BASIS_WINDOW_DAYS; None while pending); and the carry {ticker: {key, rows}}
        for the next run. A ticker's rows are this run's measurement (basis_cache), else the carried rows while its
        manifest still names the same events file (no bucket read), else its events file's block (published_basis)."""
        if not self.basis_through:
            return [], {}
        found = self.conn.execute(BASIS_SINCE_SQL, (list(PRICE_ACTION_TYPES), since, self.basis_through)).fetchall()
        rows, carry = {}, {}
        for t in sorted({r[0] for r in found if self.kind_of(r[0]) == 'stock'}):
            key = self.manifest(t)['datasets'].get('events', {}).get('files', {}).get('all', {}).get('key')
            held = (carried or {}).get(t) or {}
            if t in self.basis_cache:
                got = basis_short(self.basis_cache[t])
            elif key and held.get('key') == key and isinstance(held.get('rows'), list):
                got = held['rows']
            else:
                got = basis_short(self.published_basis(t))
            carry[t] = {'key': key, 'rows': got}
            for ex, typ, factor, status, *of in got:
                if not (since <= ex <= self.basis_through) or status not in ACTION_BASIS_STATUSES:
                    continue
                k = (t, ex, typ)
                if k in rows and ACTION_BASIS_STATUSES.index(rows[k][4]) <= ACTION_BASIS_STATUSES.index(status):
                    continue
                # a broker step row (check C1207 B01) holds from its action's decided date
                decided = (dt.date.fromisoformat(of[0] if of and of[0] else ex) + dt.timedelta(days=BASIS_WINDOW_DAYS)).isoformat()
                rows[k] = [t, ex, typ, float(factor) if status == 'terms' else 1.0, status,
                           None if status == 'pending' else decided]
        return [rows[k] for k in sorted(rows)], carry

    def changed_events(self, kind, force=False, prices=(), only=None):
        """Tickers whose event rows changed (count, last date, last ingestion, the digest of their content:
        EXEC-EVENTS-STAMP) or whose broker basis changed, or every
        ticker with events (force); `only`: those tickers alone. The basis (P9) is measured again where its inputs may
        have changed: the ticker's events, a price year before the last one published this run (`prices`, a history
        reloaded after an action; the last year changes with every candle), an action within BASIS_RECENT_DAYS of the broker date (its sessions after the ex date are still
        arriving), a ticker of `only` (a broker range republished), or a stamp without one; elsewhere the published basis
        part of the stamp is kept."""
        out, prices = [], set(prices)
        latest = dict(self.conn.execute(BASIS_TICKERS_SQL, (list(PRICE_ACTION_TYPES),)).fetchall())
        recent = ((dt.date.fromisoformat(self.basis_through) - dt.timedelta(days=BASIS_RECENT_DAYS)).isoformat()
                  if self.basis_through else None)
        for ticker, count, last, ingested, content in self.conn.execute(EVENT_STAMPS_SQL).fetchall():
            if ticker not in kind or (only is not None and ticker not in only):
                continue  # delisted tickers are not served by the terminal
            base = f'format={EVENTS_FORMAT};rows={count};last={last};ing={ingested};content={(content or "")[:16]}'
            current = self.manifest(ticker)['datasets'].get('events', {}).get('files', {}).get('all', {})
            old = current.get('stamp') or ''
            old_base, _, old_basis = old.partition(';basis=')
            stamp = base
            if ticker in latest:
                again = (force or old_base != base or not old_basis or ticker in prices or only is not None
                         or (recent is not None and latest[ticker] >= recent))
                stamp += ';basis=' + (basis_digest(self.basis_of(ticker)) if again else old_basis)
            if force or old != stamp:
                out.append(('events', ticker, 'all', stamp))
        log('planning', step='event stamps read', changed=len(out), basis_measured=len(self.basis_cache))
        return out

    def basis_attention(self):
        """The daily report (P9.4): the actions within BASIS_RECENT_DAYS of the broker date measured this run whose basis
        needs attention (unresolved, or a close not reloaded after the action), oldest first. Stage C2 (user "A"): a
        pending action is not listed; every new action is pending for its window, which is no fault."""
        if not self.basis_through:
            return []
        recent = (dt.date.fromisoformat(self.basis_through) - dt.timedelta(days=BASIS_RECENT_DAYS)).isoformat()
        items = [{'ticker': t, 'ex': r[0], 'type': r[1], 'status': r[3], 'price': r[4]}
                 for t, rows in self.basis_cache.items() for r in rows
                 if r[0] >= recent and (r[3] == 'unresolved' or r[4] == 'raw')]
        return sorted(items, key=lambda x: (x['ex'], x['ticker']))

    def scale_breaks(self):
        """ERRORS M668: the open price breaks idx-price-cron found (price_scale_break), oldest ticker first, each with the
        price action dated after its old part when basis_cache knows one (its earliest), for the daily report. [] when the
        table cannot be read (a database before migration 20261211_100)."""
        try:
            rows = self.conn.execute(SCALE_BREAK_SQL).fetchall()
        except psycopg.Error as e:
            log('scale_breaks_skipped', error=type(e).__name__)
            return []
        iso = lambda d: d if isinstance(d, str) else d.isoformat()
        out = []
        for ticker, ratio, through, since in rows:
            through = iso(through)
            action = min((r for r in self.basis_cache.get(ticker, []) if r[0] > through and r[10] is None),
                         key=lambda r: r[0], default=None)
            out.append({'ticker': ticker, 'ratio': round(float(ratio), 6), 'through': through, 'since': iso(since),
                        'ex': action[0] if action else None, 'type': action[1] if action else None})
        return out

    def changed_prices(self, kind):
        """Price ticker-years whose source stamp (rows, last date, last ingestion, sum of closes) differs from the
        manifest; a correction of an old candle changes the stamp of its year."""
        out = []
        rows = self.conn.execute(PRICE_STAMPS_SQL, (f'{self.price_first_year}-01-01',)).fetchall()
        log('planning', step='price stamps read', ticker_years=len(rows))
        for ticker, year, count, last, ingested, total in rows:
            if ticker not in kind:
                continue
            stamp = f'rows={count};last={last};ing={ingested};sum={total}'
            current = self.manifest(ticker)['datasets'].get('price', {}).get('files', {}).get(str(year), {})
            if current.get('stamp') != stamp:
                out.append(('price', ticker, year, stamp))
        return out

    # ---- fixed income (EXEC-FI-TERMINAL, user go 2026-11-01) ---------------------------------------------------------
    def fi_universe(self):
        """-> [(ticker, name, country, yield unit, price unit)] of Universe_Fixed_income."""
        return self.conn.execute(FI_UNIVERSE_SQL).fetchall()

    def fi_stamps(self):
        """-> {(dataset, ticker, year): (stamp, rows, last date)} of the final daily bond rows."""
        out = {}
        metric = {m: d for d, m in FI_DATASETS.items()}
        for ticker, metric_type, year, count, last, ingested, total in self.conn.execute(FI_STAMPS_SQL).fetchall():
            if metric_type in metric:
                out[(metric[metric_type], ticker, int(year))] = (f'rows={count};last={last};ing={ingested};sum={total}',
                                                                 int(count), last)
        return out

    def changed_fixed_income(self, fi, stamps, force=False):
        """The bond years whose stamp differs from the manifest (every year with `force`), and the years a manifest
        names that the table no longer has (published again: an empty year is removed). -> [(dataset, ticker, year,
        stamp)]"""
        out = []
        for ticker, *_ in fi:
            files_of = lambda d: self.manifest(ticker)['datasets'].get(d, {}).get('files', {})
            for (dataset, t, year), (stamp, _, _) in sorted(stamps.items()):
                if t == ticker and (force or files_of(dataset).get(str(year), {}).get('stamp') != stamp):
                    out.append((dataset, ticker, year, stamp))
            for dataset in FI_DATASETS:
                out += [(dataset, ticker, int(y), None) for y in files_of(dataset)
                        if y.isdigit() and (dataset, ticker, int(y)) not in stamps]
        return out

    def publish_fi(self, dataset, ticker, year, stamp, unit):
        """One bond-year file of `dataset` (the yield or price rows of that year), as `publish` writes a price year."""
        rows = self.conn.execute(FI_SQL, (ticker, FI_DATASETS[dataset], f'{year}-01-01', f'{year}-12-31')).fetchall()
        files = self.manifest(ticker)['datasets'].setdefault(dataset, {'files': {}})['files']
        if not rows:
            if files.pop(str(year), None):
                self.changed.add((dataset, ticker, year))
            return None
        body, sha = encode(fi_doc(ticker, dataset, year, rows, unit))
        key, uploaded = self.store(files.get(str(year), {}), dataset, ticker, year, body, sha)
        if uploaded:
            self.changed.add((dataset, ticker, year))
        files[str(year)] = {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': len(rows),
                            'first': rows[0][0], 'last': rows[-1][0], 'stamp': stamp or f'rows={len(rows)};last={rows[-1][0]}'}
        return rows[-1][0]

    def publish_fi_packs(self, ticker, units, force=False):
        """A bond's pack per dataset (every year in one file), when a year of it changed or it is missing."""
        packs = self.manifest(ticker).get('packs', {})
        mine = {d for d, t, _ in self.changed if t == ticker}
        for dataset, metric in FI_DATASETS.items():
            if force or dataset not in packs or dataset in mine:
                rows = self.conn.execute(FI_SQL, (ticker, metric, '1900-01-01', '9999-12-31')).fetchall()
                doc = {**fi_doc(ticker, dataset, None, rows, units.get(dataset)), 'dataset': f'{dataset}-pack'}
                self.put_pack(ticker, dataset, doc, rows)

    def save_fi_manifest(self, ticker, meta, stamps):
        """A bond's manifest: its datasets with their own first year and last date (save_manifest would drop the years
        before the stocks' first price year), and `instrument` (name, country, units) for the page."""
        m = self.manifest(ticker)
        m['kind'] = 'fixed_income'
        _, name, country, yield_unit, price_unit = meta
        m['instrument'] = {'name': name, 'country': country, 'units': {'yield': yield_unit, 'price': price_unit}}
        for dataset in FI_DATASETS:
            ds = m['datasets'].setdefault(dataset, {'files': {}})
            mine = [(y, v) for (d, t, y), v in stamps.items() if d == dataset and t == ticker]
            ds['first_year'] = min((y for y, _ in mine), default=None)
            ds['data_through'] = max((v[2] for _, v in mine), default=None)
        m['generated_at'] = dt.datetime.now(dt.timezone.utc).isoformat()
        self.uploads.put(f'manifest/{ticker}.json', json.dumps(m, separators=(',', ':')).encode(), 'application/json')
        self.saved.add(ticker)

    def publish_fi_ref(self, fi, stamps):
        """ref/fixed_income: every bond with its name, country, units and the first and last date of each dataset."""
        span = {}
        for (dataset, ticker, _), (_, _, last) in stamps.items():
            span.setdefault((dataset, ticker), []).append(last)
        firsts = {}
        for (dataset, ticker, year) in stamps:
            firsts[(dataset, ticker)] = min(firsts.get((dataset, ticker), year), year)
        rows = []
        for ticker, name, country, yield_unit, price_unit in fi:
            first = lambda d: self.manifest(ticker)['datasets'].get(d, {}).get('files', {}).get(str(firsts.get((d, ticker))), {}).get('first')
            last = lambda d: max(span.get((d, ticker), []), default=None)
            rows.append((ticker, name, country, yield_unit, price_unit, first('yield'), last('yield'), first('price'), last('price')))
        doc = {'schema_version': SCHEMA_VERSION, 'columns': FI_COLUMNS,
               'means': 'government bonds: yield (percent) and price on their own dates; a US bill price is a discount quote',
               **columnar(rows, FI_COLUMNS)}
        body, _ = encode(doc)
        self.bucket.put(ref_key('fixed_income'), body, 'application/gzip')
        self.ref_written['fixed_income'] = body


def broker_verify_sql(typ='stock'):
    # each side and each column on its own: a sum of both sides passes a file whose sides are swapped (ERRORS M1416, C4-F4)
    return ('SELECT count(*), min(trade_date)::text, max(trade_date)::text, '
            + ', '.join(f'coalesce(sum({c}), 0)::float8' for c in ('buy_value', 'sell_value', 'buy_lots', 'sell_lots', 'buy_freq', 'sell_freq')) + ' '
            f'FROM public."{BROKER_TABLES[typ]}" WHERE ticker=%s AND trade_date BETWEEN %s AND %s')


BROKER_VERIFY_SQL = broker_verify_sql('stock')


def verify(conn, bucket, only=None):
    """Every published file against SQL: rows, first/last date and column sums (`only`: those tickers, without the
    cross-sectional and reference files)."""
    first_year, last_year = window()
    universe = conn.execute(UNIVERSE_SQL).fetchall()
    checked = bad = 0
    pack_sha = {}                                           # ticker -> its price pack's sha256 (verify_xsection)
    flow_years = {}                                         # stock -> the trade flow years its manifest names
    for ticker, _, typ, *_ in universe:
        if only and ticker not in only:
            continue
        m = bucket.get_json(f'manifest/{ticker}.json')
        if not m:
            log('verify_missing_manifest', ticker=ticker)
            bad += 1
            continue
        pack_sha[ticker] = m.get('packs', {}).get('price', {}).get('sha256')
        for dataset, ds in m['datasets'].items():
            for year, f in ds['files'].items():
                body = bucket.get_raw(f['key'][len(PREFIX) + 1:])
                if body is None or hashlib.sha256(body).hexdigest() != f['sha256']:
                    bad += 1
                    log('verify_bad_object', ticker=ticker, dataset=dataset, year=year)
                    continue
                doc = json.loads(gzip.decompress(body))
                lo, hi = f'{year}-01-01', f'{year}-12-31'
                if dataset == 'events':
                    sql_row = conn.execute(
                        'SELECT count(*), min(annotation_date)::text, max(annotation_date)::text, '
                        'coalesce(sum(value_idr), 0)::float8 FROM public.idx_event_annotation WHERE ticker=%s',
                        (ticker,)).fetchone()
                    got = (len(doc['d']), doc['d'][0], doc['d'][-1], sum(v or 0 for v in doc['value']))
                elif dataset == trade_flow.DATASET:
                    # EXEC-TRADE-FLOW-IND: rows, first and last date, and each column's sum
                    sql_row = conn.execute(trade_flow.VERIFY_SQL, (ticker, lo, hi)).fetchone()
                    got = trade_flow.sums(doc)
                elif dataset == 'price':
                    sql_row = conn.execute(
                        'SELECT count(*), min(date)::text, max(date)::text, sum(close)::float8 FROM '
                        'public."Price_Stock_Indonesia_IDX" WHERE ticker=%s AND timeframe=\'Daily\' AND is_final '
                        'AND date BETWEEN %s AND %s', (ticker, lo, hi)).fetchone()
                    got = (len(doc['d']), doc['d'][0], doc['d'][-1], sum(doc['c']))
                else:
                    # EXEC-TERMINAL-FLOW-IND: the transaction counts too (a file without bf/sf counts as missing them)
                    sql_row = conn.execute(broker_verify_sql(data_kind(typ)), (ticker, lo, hi)).fetchone()
                    got = trade_flow.sums({c: doc.get(c, []) for c in trade_flow.COLUMNS})
                same = got[:3] == tuple(sql_row[:3]) and len(got) == len(sql_row) \
                    and all(abs(g - s) <= max(0.5, abs(s) * 1e-9) for g, s in zip(got[3:], sql_row[3:]))
                checked += 1
                if not same:
                    bad += 1
                    log('verify_mismatch', ticker=ticker, dataset=dataset, year=year, file=got, sql=sql_row)
        i_checked, i_bad = verify_intraday(conn, bucket, ticker, m)
        checked, bad = checked + i_checked, bad + i_bad
        flow_years[ticker] = {int(y) for y in m['datasets'].get(trade_flow.DATASET, {}).get('files', {})} if typ == 'stock' else None
    bad += verify_trade_flow_table(conn, flow_years)
    f_checked, f_bad = verify_fixed_income(conn, bucket, only)
    checked, bad = checked + f_checked, bad + f_bad
    if only:
        log('verify_done', files=checked, mismatches=bad, tickers=sorted(only))
        return bad
    x_checked, x_bad = verify_xsection(conn, bucket, {t: typ for t, _, typ, *_ in universe}, pack_sha)
    r_checked, r_bad = verify_refs(bucket)
    b_checked, b_bad = verify_broker_pnl(conn, bucket)
    checked, bad = checked + x_checked + r_checked + b_checked, bad + x_bad + r_bad + b_bad
    log('verify_done', files=checked, mismatches=bad, window=[first_year, last_year])
    return bad


def verify_trade_flow_table(conn, years):
    """The other direction of verify's trade flow check: a year of a checked stock that the table holds and no file does
    (ERRORS M1416, C4-F4: a stock with rows and no file was not reported). -> how many are missing."""
    if not trade_flow.available(conn):
        return 0
    first, missing = window()[0], 0
    for ticker, year, *_ in conn.execute(trade_flow.STAMPS_SQL).fetchall():
        if years.get(ticker) is not None and year >= first and year not in years[ticker]:
            missing += 1
            log('verify_missing_file', ticker=ticker, dataset=trade_flow.DATASET, year=year)
    return missing


def verify_fixed_income(conn, bucket, only=None):
    """EXEC-FI-TERMINAL: each bond's files and packs against SQL (rows, first and last date, sum of closes)."""
    checked = bad = 0
    for ticker, *_ in conn.execute(FI_UNIVERSE_SQL).fetchall():
        if only and ticker not in only:
            continue
        m = bucket.get_json(f'manifest/{ticker}.json')
        if not m or m.get('kind') != 'fixed_income':
            log('verify_missing_manifest', ticker=ticker, kind='fixed_income')
            bad += 1
            continue
        parts = [(d, y, f, f'{y}-01-01', f'{y}-12-31') for d, ds in m['datasets'].items() for y, f in ds['files'].items()]
        parts += [(d, 'pack', m.get('packs', {}).get(d), '1900-01-01', '9999-12-31') for d in FI_DATASETS]
        for dataset, year, f, lo, hi in parts:
            body = bucket.get_raw(f['key'][len(PREFIX) + 1:]) if f else None
            if body is None or hashlib.sha256(body).hexdigest() != f['sha256']:
                bad += 1
                log('verify_bad_object', ticker=ticker, dataset=dataset, year=year)
                continue
            doc = json.loads(gzip.decompress(body))
            sql_row = conn.execute(FI_VERIFY_SQL, (ticker, FI_DATASETS[dataset], lo, hi)).fetchone()
            got = (len(doc['d']), doc['d'][0], doc['d'][-1], sum(doc['c']))
            checked += 1
            if got[:3] != tuple(sql_row[:3]) or abs(got[3] - sql_row[3]) > max(1e-6, abs(sql_row[3]) * 1e-9):
                bad += 1
                log('verify_mismatch', ticker=ticker, dataset=dataset, year=year, file=got, sql=sql_row)
    return checked, bad


def verify_intraday(conn, bucket, ticker, m):
    """EXEC-INTRADAY-FEATURES C1: each intraday file of a manifest: its bytes as named, and its rows, first and last bar
    and sum of closes equal to SQL over the file's bounds (from, to). -> (files checked, mismatches)."""
    checked = bad = 0
    for tf, series in sorted(m.get('intraday', {}).items()):
        for part, f in sorted(series.get('files', {}).items()):
            checked += 1
            body = bucket.get_raw(f['key'][len(PREFIX) + 1:])
            if body is None or hashlib.sha256(body).hexdigest() != f['sha256']:
                bad += 1
                log('verify_bad_object', ticker=ticker, dataset='intraday', timeframe=tf, part=part)
                continue
            doc = json.loads(gzip.decompress(body))
            lo = dt.datetime.fromisoformat(f['from']) if f.get('from') else EPOCH
            hi = dt.datetime.fromisoformat(f['to']) if f.get('to') else END_OF_TIME
            n, first, last, total = conn.execute(INTRADAY_VERIFY_SQL, (ticker, tf, lo, hi)).fetchone()
            got = (len(doc['t']), doc['t'][0] if doc['t'] else None, doc['t'][-1] if doc['t'] else None, sum(doc['c']))
            if got[:3] != (n, first, last) or abs(got[3] - total) > max(1.0, abs(total) * 1e-9) or len(doc['t']) != f['rows']:
                bad += 1
                log('verify_mismatch', ticker=ticker, dataset='intraday', timeframe=tf, part=part, file=got,
                    sql=(n, first, last, total))
    return checked, bad


def verify_broker_pnl(conn, bucket):
    """EXEC-BROKER-PNL: the files of state.json's `broker_pnl` index against the Feature_09_Broker_* tables. Each file:
    its bytes and sha256 as indexed, its rows as indexed; a stocks or sides file: its row count and the sum of its
    net_value equal the table's rows of its period on its as-of date (rupiah rounded per row, so within 1 per row); the
    meta: the tables' as-of date; the returns (UD129): what the prices give now. A refresh or a price newer than the
    publication (its files not yet published) shows as a mismatch until the run publishes. -> (checked, mismatches)."""
    checked = bad = 0
    tables = {'stocks': broker_pnl.STOCK, 'sides': broker_pnl.POSITION}
    for name, e in sorted(broker_pnl_entries((bucket.get_json('state.json') or {}).get('broker_pnl')).items()):
        body = bucket.get_raw(e['key'][len(PREFIX) + 1:])
        checked += 1
        problems = []
        if body is None or len(body) != e['bytes'] or hashlib.sha256(body).hexdigest() != e['sha256']:
            problems.append('not the indexed bytes')
        else:
            doc = json.loads(gzip.decompress(body))
            kind = name.split('-')[1]
            if kind == 'meta':
                as_of = conn.execute(broker_pnl.AS_OF_SQL).fetchone()[0]
                if doc.get('as_of') != as_of or len(doc.get('stocks', [])) != e['rows']:
                    problems.append(f'meta as of {doc.get("as_of")}, the tables {as_of}')
            elif kind == 'returns':
                now = (broker_pnl.returns_read(conn, doc.get('broker_through'))[1] or (None, {}))[1]
                if [now.get('prices_through'), now.get('rows'), e['rows']] != [doc['prices_through'], doc['rows'], len(doc['rows'])]:
                    problems.append(f'returns to {doc.get("prices_through")}, the prices now to {now.get("prices_through")}')
            else:
                col = doc['columns'].index('net_value')
                n, total = conn.execute(f'SELECT count(*), coalesce(sum(net_value), 0)::float8 FROM {tables[kind]} '
                                        'WHERE as_of = %s AND period_key = %s', (doc['as_of'], doc['period'])).fetchone()
                got = sum(r[col] for r in doc['rows'])
                if len(doc['rows']) != e['rows'] or len(doc['rows']) != n or abs(got - total) > max(1.0, n * 0.5 + 1e-9 * abs(total)):
                    problems.append(f'{len(doc["rows"])} rows summing to {got}, the table {n} rows summing to {total}')
        if problems:
            bad += 1
            log('verify_mismatch', dataset='broker_pnl', name=name, key=e['key'], problems=problems)
    return checked, bad


def verify_refs(bucket):
    """EXEC-MU-RUNTIME T5: the files of state.json's `refs` index. Each: present, its bytes and sha256 as indexed, its
    rows as indexed, and byte for byte its fixed-key copy (both are written in the same run, before state.json; a
    verify during a run can see the fixed copy of the next publication). -> (files checked, mismatches)."""
    checked = bad = 0
    for name, e in sorted(ref_entries((bucket.get_json('state.json') or {}).get('refs')).items()):
        body = bucket.get_raw(e['key'][len(PREFIX) + 1:])
        checked += 1
        problems = []
        if body is None or len(body) != e['bytes'] or hashlib.sha256(body).hexdigest() != e['sha256']:
            problems.append('not the indexed bytes')
        else:
            try:
                doc = json.loads(gzip.decompress(body))
                rows = len(doc[doc['columns'][0]])
            except (OSError, ValueError, KeyError, IndexError, TypeError):
                rows = None
            if rows != e['rows']:
                problems.append('rows differ from the index' if rows is not None else 'not a columnar file')
            if bucket.get_raw(ref_key(name)) != body:
                problems.append('differs from the fixed-key copy')
        if problems:
            bad += 1
            log('verify_mismatch', dataset='ref', name=name, key=e['key'], problems=problems)
    return checked, bad


def verify_xsection(conn, bucket, kind, pack_sha):
    """EXEC-SCREENER: the files of state.json's xsection index. Each: present, its bytes and sha256 as indexed, its rows
    as indexed. price: every ticker's slice encodes to its published price pack (manifest `packs`) and has the rows,
    first and last date and sum of closes of SQL, and no published ticker with rows is missing; actions: the rows SQL
    gives now; a broker day file (EXEC-SCREENER-FLOW-CANDLES P4): broker_day_problems. -> (files checked, mismatches)."""
    state = bucket.get_json('state.json') or {}
    stocks = sorted(t for t, typ in kind.items() if data_kind(typ) == 'stock')
    checked = bad = 0
    for name, e in sorted(xsection_entries(state.get('xsection')).items()):
        body = bucket.get_raw(e['key'][len(PREFIX) + 1:])
        checked += 1
        if body is None or len(body) != e['bytes'] or hashlib.sha256(body).hexdigest() != e['sha256']:
            bad += 1
            log('verify_bad_object', dataset='xsection', name=name, key=e['key'])
            continue
        doc = json.loads(gzip.decompress(body))
        problems = [] if len(doc[doc['columns'][0]]) == e['rows'] else ['rows differ from the index']
        if name == 'price':
            lo, hi = f"{state['price_first_year']}-01-01", f"{state['window'][1]}-12-31"
            sql = {t: (n, a, b, s) for t, n, a, b, s in conn.execute(XSECTION_PRICE_CHECK_SQL, (lo, hi)).fetchall()
                   if t in kind}
            seen = set()
            for (t, rows), entry in zip(xsection_slices(doc), doc['tickers']):
                seen.add(t)
                sha = encode(price_pack_doc(t, rows))[1]
                if not (sha == entry['pack_sha256'] == pack_sha.get(t)):
                    problems.append(f'{t}: the slice is not its price pack')
                n, a, b, s = sql.get(t, (0, None, None, 0.0))
                got = (len(rows), rows[0][0] if rows else None, rows[-1][0] if rows else None, sum(r[4] for r in rows))
                if got[:3] != (n, a, b) or abs(got[3] - s) > max(1.0, abs(s) * 1e-9):
                    problems.append(f'{t}: rows {got} but SQL {(n, a, b, s)}')
            problems += [f'{t}: in SQL, not in the file' for t in sorted(set(sql) - seen)]
        elif name == 'actions':
            rows, _ = read_actions(conn, kind, state['price_first_year'])
            if columnar(rows, ACTION_COLUMNS) != {c: doc[c] for c in ACTION_COLUMNS}:
                problems.append('the rows differ from SQL')
            problems += action_basis_problems(doc, lambda t: events_basis_rows(bucket, t))   # EXEC-PRICE-DISTORTION D-5
        elif name in TRADE_FLOW_FILES:
            # EXEC-TRADE-FLOW-IND: the file's rows are the rows SQL gives now for its sessions and the published stocks
            dates = [r[0] for r in conn.execute(trade_flow.XSECTION_DATES_SQL, (doc.get('sessions') or TRADE_FLOW_FILES[name],)).fetchall()]
            rows = [r for r in conn.execute(trade_flow.XSECTION_SQL, (dates[-1],)).fetchall() if r[0] in stocks] if dates else []
            want = trade_flow.xsection_doc(SCHEMA_VERSION, rows, dates[0].isoformat() if dates else None, len(dates), name)
            if {c: doc.get(c) for c in trade_flow.XSECTION_COLUMNS} != {c: want[c] for c in trade_flow.XSECTION_COLUMNS}:
                problems.append('the rows differ from SQL')
        elif BROKER_DAY_NAME.fullmatch(name):
            problems += broker_day_problems(conn, name, doc, stocks)
        elif INTRADAY_XSECTION_NAME.fullmatch(name):
            problems += intraday_xsection_problems(conn, name, doc, {t: data_kind(typ) for t, typ in kind.items()}, state)
        if problems:
            bad += 1
            log('verify_mismatch', dataset='xsection', name=name, problems=problems[:20], count=len(problems))
    return checked, bad


def intraday_xsection_problems(conn, name, doc, kind, state):
    """EXEC-MULTI-TIMEFRAME F1: one intraday-{tf} file against SQL now: its header (name, timeframe, window, columns,
    the zone of the exchange, the bars per year state.json `intraday` names for it); per ticker its bar times strictly
    increasing, its entry equal to its rows, and its rows, first and last bar and sum of closes those of the newest
    INTRADAY_XSECTION_BARS bars SQL gives (INTRADAY_XSECTION_CHECK_SQL), its daily_last_session and lagging those of
    the daily table; no ticker of `kind` ({ticker: 'stock'|'index'}) with bars missing; and `sessions` the quality rows of
    its span. Bars or daily sessions loaded after the publication show as a mismatch until a run publishes them (as for
    the `price` file). -> the problems found."""
    tf = INTRADAY_XSECTION_NAME.fullmatch(name).group(1)
    problems = []
    zone = conn.execute(MARKET_TZ_SQL, (MARKET_CODE,)).fetchone()
    header = {'dataset': 'intraday', 'name': name, 'timeframe': tf, 'window_bars': INTRADAY_XSECTION_BARS,
              'columns': INTRADAY_XSECTION_COLUMNS, 'timezone': zone[0] if zone else None,
              'bars_per_year': ((state.get('intraday') or {}).get(tf) or {}).get('bars_per_year')}
    problems += [f'{k} is {doc.get(k)!r}, expected {v!r}' for k, v in header.items() if doc.get(k) != v]
    try:
        tz = ZoneInfo(doc['timezone'])
        slices = list(intraday_xsection_slices(doc))
    except (KeyError, IndexError, TypeError, ValueError):
        return problems + ['not an intraday cross-sectional file']
    if sum(e['rows'] for e in doc['tickers']) != len(doc['t']) or any(len(doc[c]) != len(doc['t']) for c in INTRADAY_XSECTION_COLUMNS):
        problems.append('the column arrays do not fit the tickers')
    sql = {t: (n, a, b, s) for t, n, a, b, s in
           conn.execute(INTRADAY_XSECTION_CHECK_SQL, (sorted(kind), tf, INTRADAY_XSECTION_BARS)).fetchall() if t in kind}
    daily = daily_last_traded(conn, kind)
    seen = set()
    for (t, rows), e in zip(slices, doc['tickers']):
        seen.add(t)
        ts = [r[0] for r in rows]
        if any(b <= a for a, b in zip(ts, ts[1:])):
            problems.append(f'{t}: bar times not strictly increasing')
            continue
        if not rows or e != intraday_xsection_entry(t, rows, daily.get(t), tz):
            problems.append(f'{t}: entry {e} differs from its rows and the daily table')
            continue
        n, a, b, s = sql.get(t, (0, None, None, 0.0))
        got = (len(rows), ts[0], ts[-1], sum(r[4] for r in rows))
        if got[:3] != (n, a, b) or abs(got[3] - s) > max(1.0, abs(s) * 1e-9):
            problems.append(f'{t}: rows {got} but SQL {(n, a, b, s)}')
    if [e['t'] for e in doc['tickers']] != sorted(seen) or len(seen) != len(doc['tickers']):
        problems.append('the tickers are not in code point order, once each')
    problems += [f'{t}: in SQL, not in the file' for t in sorted(set(sql) - seen)]
    lo = min((session_of(e['first'], tz) for e in doc['tickers']), default=None)
    hi = max((e['last_session'] for e in doc['tickers']), default=None)
    if doc.get('sessions') != intraday_sessions(conn, tf, lo, hi):
        problems.append('sessions differ from price_stock_idx_intraday_quality')
    return problems


def broker_day_problems(conn, name, doc, stocks):
    """EXEC-SCREENER-FLOW-CANDLES P4: one broker day file against SQL: its name and date are the index name's, its decoded
    rows (broker_day_rows) and gap pairs are the stock rows Feature 05 holds for that date now (BROKER_DAY_SQL, in the
    file's order), and its check is the rows and sums of those rows. -> the problems found."""
    date = BROKER_DAY_NAME.fullmatch(name).group(1)
    problems = [] if (doc.get('name'), doc.get('date')) == (name, date) else ['name or date differ from the index']
    try:
        got, gap = broker_day_rows(doc)
    except (KeyError, IndexError, TypeError, ValueError):
        return problems + ['not a broker day file']
    sql = sorted(conn.execute(BROKER_DAY_SQL, (date, stocks)).fetchall(), key=lambda r: r[:4])
    want = [(*r[:8], freq(r[9]), freq(r[10])) for r in sql]
    if got != want:
        diff = next((n for n, (a, b) in enumerate(zip(got, want)) if a != b), min(len(got), len(want)))
        problems.append(f'rows {len(got)} but SQL {len(want)}; first difference at row {diff}')
    if gap != sorted({(r[0], r[3]) for r in sql if r[8]}):
        problems.append('gap differs from SQL')
    check = doc.get('check') or {}
    sums = (math.fsum(r[4] for r in got), math.fsum(r[5] for r in got))
    if check.get('rows') != len(got) or any(not isinstance(check.get(c), (int, float)) or
                                            abs(check[c] - s) > max(1e-6, abs(s) * 1e-9) for c, s in zip(('bv', 'sv'), sums)):
        problems.append('check differs from the rows')
    return problems


WIB = dt.timezone(dt.timedelta(hours=7))


def run_times(value):
    """'07:30,19:00' -> [(7, 30), (19, 0)] in WIB."""
    out = []
    for part in (value or '').split(','):
        if part.strip():
            h, m = part.strip().split(':')
            out.append((int(h), int(m)))
    return out


def check_times(times):
    """The WIB times CHECK_AFTER_MINUTES after each run time: a tick there checks that run time's publication."""
    return [((h * 60 + m + CHECK_AFTER_MINUTES) // 60 % 24, (m + CHECK_AFTER_MINUTES) % 60) for h, m in times]


def cron_parts(times):
    """The UTC minutes and hours of the cron: those of the run times and of their check times."""
    utc = [((h - 7) % 24, m) for h, m in list(times) + check_times(times)]
    return sorted({m for _, m in utc}), sorted({h for h, _ in utc})


def cron_for(times):
    """The one Railway cronSchedule (UTC) that fires at every listed WIB time and every check time: the product of their
    UTC minutes and hours; ticks that are not a run time do not publish (should_run) and check (check_publication)."""
    minutes, hours = cron_parts(times)
    return f"{','.join(map(str, minutes))} {','.join(map(str, hours))} * * *"


def near_time(times, now=None, slack_minutes=20):
    """True when `now` (WIB) is at most slack_minutes after one of the listed WIB times."""
    now = (now or dt.datetime.now(dt.timezone.utc)).astimezone(WIB)
    mins = now.hour * 60 + now.minute
    return any(0 <= (mins - (h * 60 + m)) % 1440 <= slack_minutes for h, m in times)


def sweep_due(mode, manual, now):
    """The full cleanup (collect_garbage) runs in one run a day: the scheduled daily run at TERMINAL_SWEEP_WIB (default
    19:00), never a manual one (EXEC-PUBLISHER-SPEED, user 2026-10-29 "Ok setuju"; the other runs delete what they
    replaced, delete_replaced)."""
    return mode == 'daily' and not manual and near_time(run_times(os.environ.get('TERMINAL_SWEEP_WIB') or SWEEP_WIB), now)


def post_notify(payload, event):
    """POST `payload` to telegram-monitor's /notify (TELEGRAM_NOTIFY_URL, TELEGRAM_NOTIFY_SECRET); tried again after
    each of NOTIFY_RETRY_DELAYS (ERRORS M662). The URL and the secret are never printed; a failure is logged and the
    caller goes on."""
    url, secret = os.environ.get('TELEGRAM_NOTIFY_URL', '').strip(), os.environ.get('TELEGRAM_NOTIFY_SECRET', '').strip()
    if not url or not secret:
        log(f'{event}_skipped', reason='not_configured'); return
    body = json.dumps(payload).encode()
    for attempt in range(1, len(NOTIFY_RETRY_DELAYS) + 2):
        try:
            req = urllib.request.Request(url, data=body, method='POST',
                                         headers={'Content-Type': 'application/json', 'X-Notify-Secret': secret})
            with urllib.request.urlopen(req, timeout=20) as resp:
                log(event, status=json.loads(resp.read() or b'{}').get('status'), attempt=attempt); return
        except Exception as e:                                   # the URL and secret are never printed
            log(f'{event}_failed', attempt=attempt, error=type(e).__name__)
            if attempt > len(NOTIFY_RETRY_DELAYS):
                return
            time.sleep(NOTIFY_RETRY_DELAYS[attempt - 1])


def notify_broker_behind(run_day):
    """EXEC-TERMINAL-FRESH (user 2026-10-27: "peringatan Telegram kalau broker masih tertinggal setelah putaran 19:00
    WIB"): ask telegram-monitor once per day; it reads the gap from the tables itself and sends only when one exists."""
    post_notify({'source_table': 'Terminal_Broker_Freshness', 'execution_id': f'terminal-{run_day}'}, 'broker_behind_notify')


def notify_basis(run_day, items, breaks=(), intraday=(), daily=()):
    """EXEC-BACKTEST-REVAMP P9.4 (user 2026-11-16, option A: "laporan harian (log dan Telegram)"): ask telegram-monitor
    (source Broker_Basis_Report) once per day to list the recent corporate actions whose broker basis needs attention:
    pending (too few sessions after the ex date yet), unresolved, or a published close not reloaded after the action
    (ERRORS D22: the price history needs its pull again). Facts only: tickers, dates and enumerations, at most
    BASIS_REPORT_MAX items with the total. Stage C2 (lens 2 F7): the id carries a digest of the list, so a later run the
    same day sends a changed list and the same list once."""
    more = {**({'intraday': list(intraday)} if intraday else {}), **({'daily': list(daily)} if daily else {})}
    listed = {'items': items, 'breaks': list(breaks), **more} if breaks or more else items
    digest = hashlib.sha256(json.dumps(listed, separators=(',', ':'), sort_keys=True).encode()).hexdigest()[:8]
    details = {'date': run_day, 'total': len(items), 'items': items[:BASIS_REPORT_MAX]}
    if breaks:                       # ERRORS M668: the open price breaks (price_scale_break), in the same message
        details.update(breaks=list(breaks)[:BASIS_REPORT_MAX], breaks_total=len(breaks))
    if daily:                        # ERRORS M1502: the daily candles adjusted twice, in the same message
        details.update(daily=list(daily)[:BASIS_REPORT_MAX], daily_total=len(daily))
    if intraday:                     # ERRORS M1477: the intraday sessions off the daily scale, in the same message
        details.update(intraday=list(intraday)[:BASIS_REPORT_MAX], intraday_total=len(intraday))
    post_notify({'source_table': BASIS_SOURCE, 'execution_id': f'broker-basis-{run_day}-{digest}', 'details': details},
                'basis_notify')


def notify_publication(status, run_time, manual=False, **details):
    """EXEC-PUBLISHER-SPEED (user go 2026-10-29, ERRORS M303): ask telegram-monitor (source Terminal_Publisher_Health) to
    send one alert. `run_time`: the WIB run time the run belongs to (a manual run: its start). One message id per run
    time for `failed` and `missing` (a failed run is not reported again as missing), one each for `slow` and `partial`.
    `details` are the run's own facts (stage, error class, minutes, last_published, files), never free text: the
    monitor refuses anything else."""
    stamp = run_time.astimezone(WIB)
    execution_id = 'terminal-publish-' + ('manual-' if manual else '') + stamp.strftime('%Y-%m-%d-%H%M')
    if status not in ('failed', 'missing'):
        execution_id += f'-{status}'
    post_notify({'source_table': HEALTH_SOURCE, 'execution_id': execution_id,
                 'details': {'status': status, 'run_time': stamp.strftime('%Y-%m-%d %H:%M'), 'manual': manual,
                             **{k: v for k, v in details.items() if v is not None}}}, 'publication_notify')


def run_slot(times, now, slack_minutes=20):
    """(run time, manual) of a run started at `now`: the listed WIB run time it belongs to, or its own start (minute)
    for a manual run."""
    wib = now.astimezone(WIB).replace(second=0, microsecond=0)
    for h, m in times:
        slot = wib.replace(hour=h, minute=m)
        if slot > wib:
            slot -= dt.timedelta(days=1)
        if (wib - slot) <= dt.timedelta(minutes=slack_minutes):
            return slot, False
    return wib, True


def last_run_time(times, now):
    """The latest listed WIB run time at or before `now`."""
    wib = now.astimezone(WIB)
    slots = []
    for h, m in times:
        slot = wib.replace(hour=h, minute=m, second=0, microsecond=0)
        slots.append(slot if slot <= wib else slot - dt.timedelta(days=1))
    return max(slots)


def check_publication(times, now=None, bucket=None):
    """ERRORS M303: on a tick that is not a run time, the publication of the last run time must be out: state.json
    finished_at at or after that run time. Otherwise the `missing` alert (once per run time: the same message id as a
    `failed` alert, so a run that reported its own failure is not reported again). A run still going when a tick
    comes is reported as missing too: it has not published. A bucket that cannot be read is logged only."""
    now = now or dt.datetime.now(dt.timezone.utc)
    slot = last_run_time(times, now)
    try:
        finished = ((bucket or Bucket()).get_json('state.json') or {}).get('finished_at')
    except Exception as e:  # noqa: BLE001 - the class only
        log('check_failed', error=type(e).__name__); return
    published = bool(finished) and dt.datetime.fromisoformat(finished) >= slot
    log('check', run_time=slot.strftime('%Y-%m-%d %H:%M WIB'), published=published, last_published=finished)
    if not published:
        notify_publication('missing', slot, last_published=finished)


class Watchdog:
    """ERRORS M303: calls `alert` once when the run is still going after `minutes` (a run that hangs reports itself;
    Railway does not start a cron tick while the run is going, so a check tick cannot)."""

    def __init__(self, minutes, alert):
        self.done = threading.Event()
        threading.Thread(target=lambda: self.done.wait(minutes * 60) or alert(), daemon=True).start()

    def stop(self):
        self.done.set()


def slow_alert(pub, slot, manual, minutes):
    """The Watchdog's alert: `slow`, with the step the run is in, unless the run is already in its cleanup (its
    state.json is out, so the publication is not late; review 2026-10-29)."""
    if pub.stage == 'cleanup':
        log('slow_alert_skipped', reason='published; the cleanup is still going', minutes=minutes)
        return
    notify_publication('slow', slot, manual, stage=pub.stage, minutes=minutes, last_published=pub.previous_finished)


def should_run(times, now=None, slack_minutes=20):
    """T7 (user 2026-10-26: "jadwal publisher ... jam 19.00 dan jam 7.30"): a run near a cron tick that is not a listed
    time does not publish (main checks the last publication instead); a run near a listed time, or away from every tick
    (a deploy or manual run), goes ahead."""
    if not times:
        return True
    now = (now or dt.datetime.now(dt.timezone.utc)).astimezone(WIB)
    mins = now.hour * 60 + now.minute
    near = lambda h, m: 0 <= (mins - (h * 60 + m)) % 1440 <= slack_minutes
    if any(near(h, m) for h, m in times):
        return True
    minutes, hours = cron_parts(times)
    ticks = {((uh + 7) % 24, um) for uh in hours for um in minutes}
    return not any(near(h, m) for h, m in ticks)


def loaders_writing(conn):
    """EXEC-PUBLISH-FLOW: who still writes the tables a publication reads. A loader holds the shared WRITE_LOCK while it
    writes, so the exclusive try fails ('loader'); a broker round RUNNING within ROUND_RUNNING_HOURS whose heartbeat is
    younger than ROUND_STALE_MINUTES ('broker_round', ERRORS M413)."""
    busy = []
    if conn.execute('SELECT pg_try_advisory_lock(hashtext(%s))', (WRITE_LOCK,)).fetchone()[0]:
        conn.execute('SELECT pg_advisory_unlock(hashtext(%s))', (WRITE_LOCK,))
    else:
        busy.append('loader')
    rounds = conn.execute(ROUNDS_RUNNING_SQL, ('RUNNING', ROUND_RUNNING_HOURS, ROUND_STALE_MINUTES)).fetchone()[0]
    if rounds:
        busy.append('broker_round')
    return busy


def wait_for_loaders(conn, minutes, sleep=time.sleep, clock=time.monotonic):
    """Wait while a loader writes; [] when none does, else what still wrote when `minutes` ran out."""
    deadline = clock() + minutes * 60
    while True:
        busy = loaders_writing(conn)
        if not busy:
            return []
        if clock() >= deadline:
            return busy
        log('waiting_for_loaders', busy=busy)
        sleep(LOADER_POLL_SECONDS)


def newest_signal(conn):
    """The time of the newest loader signal (None without one)."""
    return conn.execute(f'SELECT max(created_at) FROM {SIGNAL_TABLE}').fetchone()[0]


def stale_alert_due(now):
    """The broker-behind warning (EXEC-TERMINAL-FRESH) is due from TERMINAL_STALE_ALERT_FROM_WIB (17:00, the price
    cron's time) to midnight WIB: with publication started by the loaders there is no fixed 19:00 run any more, and
    telegram-monitor keeps it to one message a day (execution id terminal-YYYY-MM-DD)."""
    (h, m), = run_times(os.environ.get('TERMINAL_STALE_ALERT_FROM_WIB') or '17:00')
    local = now.astimezone(WIB)
    return local.hour * 60 + local.minute >= h * 60 + m


def partial_files(pub):
    """The files a partial publication names: failed xsection and content-keyed reference files, and each page family
    (radar, overview) whose build or put failed (its previous index was kept)."""
    return sorted(pub.xsection_failed + pub.refs_failed + [f for f, p in pub.pages.items() if p['failed']]
                  + getattr(pub, 'edge_algo_failed', []) + getattr(pub, 'trade_flow_failed', []))


def main(argv):
    mode = (argv[1] if len(argv) > 1 else os.environ.get('TERMINAL_PUBLISH_MODE', 'daily')).strip()
    times = run_times(os.environ.get('TERMINAL_RUN_TIMES_WIB'))
    if mode == 'daily' and not should_run(times):
        log('skipped', reason='cron tick is not a listed run time', run_times_wib=os.environ.get('TERMINAL_RUN_TIMES_WIB'),
            cron=cron_for(times))
        check_publication(times)
        return 0
    if mode == 'cleanup':
        # the full cleanup alone (a manual run, M229), no publication and no database: collect_garbage's rule outside a
        # run, against the bucket's state.json and manifests as they are
        Publisher(None, Bucket()).collect_garbage()
        return 0
    started = dt.datetime.now(dt.timezone.utc)
    slot, manual = run_slot(times, started)
    sweep = sweep_due(mode, manual, started)
    pub, watchdog = None, None
    try:
        with psycopg.connect(os.environ['TERMINAL_PUBLISHER_DATABASE_URL'], autocommit=True) as conn:
            bucket = Bucket()
            only = [t.strip().upper() for t in os.environ.get('TERMINAL_TICKERS', '').split(',') if t.strip()] or None
            if mode == 'verify':
                return 1 if verify(conn, bucket, only) else 0
            if mode == 'daily':
                if not conn.execute('SELECT pg_try_advisory_lock(hashtext(%s))', (RUN_LOCK,)).fetchone()[0]:
                    log('skipped', reason='another publisher run holds the lock')
                    return 0
                wait = int(os.environ.get('TERMINAL_LOADER_WAIT_MINUTES') or LOADER_WAIT_MINUTES)
                busy = wait_for_loaders(conn, wait)
                if busy:
                    log('gave_up_waiting', busy=busy, minutes=wait)
                    notify_publication('waiting', slot, manual, stage='loaders', minutes=wait)
                    return 0
            pub = Publisher(conn, bucket)
            if mode == 'daily':
                minutes = int(os.environ.get('TERMINAL_RUN_ALERT_MINUTES') or RUN_ALERT_MINUTES)
                watchdog = Watchdog(minutes, lambda: slow_alert(pub, slot, manual, minutes))
            for attempt in range(RERUNS if mode == 'daily' else 1):
                began = dt.datetime.now(dt.timezone.utc)
                if attempt:
                    pub = Publisher(conn, bucket)
                pub.run(mode, os.environ.get('TERMINAL_FROM'), os.environ.get('TERMINAL_TO'), only,
                        sweep=sweep and not attempt)
                if mode != 'daily':
                    break
                newer = newest_signal(conn)
                if newer is None or newer < began:
                    break
                log('run_again', reason='a loader signalled during the run', signal_at=newer.isoformat(), attempt=attempt + 1)
                if wait_for_loaders(conn, int(os.environ.get('TERMINAL_LOADER_WAIT_MINUTES') or LOADER_WAIT_MINUTES)):
                    break
    except Exception as e:  # noqa: BLE001 - reported, then raised (driver errors: the class only, as before)
        stage = pub.stage if pub else 'connect'
        log('failed', error=type(e).__name__, stage=stage)
        if mode != 'verify':
            notify_publication('failed', slot, manual, stage=stage, error=type(e).__name__,
                               last_published=pub.previous_finished if pub else None)
        if isinstance(e, psycopg.Error):
            return 2                                     # driver errors may include connection details
        raise
    finally:
        if watchdog:
            watchdog.stop()
    # a run from 17:00 WIB (stale_alert_due) warns when broker data lags the prices
    if mode == 'daily' and (pub.broker_behind or 0) >= 1 and stale_alert_due(started):
        notify_broker_behind(started.astimezone(WIB).date().isoformat())
    # P9.4: the recent actions whose broker basis needs attention, once a day (telegram-monitor keeps one per date)
    # a session listed for its daily candle is not listed for its intraday bars too: they are the right ones
    wrong = {(x['ticker'], x['date']) for x in pub.daily_off}
    intraday = [x for x in pub.intraday_off if (x['ticker'], x['date']) not in wrong]
    if mode == 'daily' and (pub.basis_report or pub.basis_breaks or intraday or wrong):
        notify_basis(started.astimezone(WIB).date().isoformat(), pub.basis_report, pub.basis_breaks, intraday, pub.daily_off)
    # EXEC-SCREENER: a failed xsection file fails the run visibly once everything else is published (exit 3); so does a
    # reference file whose content-keyed copy failed (EXEC-MU-RUNTIME T5; its fixed-key copy was written)
    # EXEC-RADAR R5 (QA 2026-11-14), EXEC-OVERVIEW: a page build or put that failed is a partial publication too (file
    # named by its family)
    partial = partial_files(pub)
    if partial:
        notify_publication('partial', slot, manual, files=partial)
        return 3
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main(sys.argv))
    except psycopg.Error as e:
        # Driver errors may include connection details; print the class only.
        log('failed', error=type(e).__name__)
        sys.exit(2)
