#!/usr/bin/env python3
"""Event-driven Telegram notifications for completed Railway data jobs."""

from __future__ import annotations

import hmac
import json
import math
import os
import re
import socket
import unicodedata
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Callable
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

import psycopg
from psycopg.types.json import Jsonb


MONITORING_TABLE = 'public."Monitoring_Price_ALL"'
LOG_TABLE = 'public."Telegram_Notification_Log"'
PRICE_MONITORING_SOURCES = {"Monitoring_Price_ALL", "Monitoring_Fixed_Income"}
STOCKBIT_SOURCE = "Monitoring_Stockbit_Update"
# EXEC-TERMINAL-FRESH (user 2026-10-27): terminal-publisher asks after its evening run; the numbers are read here from
# the tables themselves, not taken from the request
FRESHNESS_SOURCE = "Terminal_Broker_Freshness"
# EXEC-PUBLISHER-SPEED (user go 2026-10-29, ERRORS M303): terminal-publisher reports a failed, slow, partial or missing
# publication. These facts exist only in the publisher (its run, the bucket's state.json), so they come with the request,
# from the service holding TELEGRAM_NOTIFY_SECRET, and are accepted only in the fixed shapes parse_publisher_health
# checks: enumerations, timestamps, numbers and file names, never free text.
HEALTH_SOURCE = "Terminal_Publisher_Health"
# EXEC-FI-DATE B (user go 2026-11-01, ERRORS M324): the weekly fixed-income consensus check
# (apps/fixed-income-price-cron/consensus_check.py) reports what only it measured, fresh source pulls, in a fixed shape
# that parse_consensus_report checks: counts, series codes, dates and an error class, never free text.
CONSENSUS_SOURCE = "Fixed_Income_Consensus_Check"
# EXEC-M334-ALERT (user go 2026-11-02: "OK A, Jalankan"; ERRORS M334): the three audit archive queues (market-audit-store,
# market-python-sandbox, market-sql-governor, each app/queue_alarm.py) report a queue stuck past the limit, items that
# stopped retrying, and the recovery. Only they see their queues, so the facts come with the request, accepted only in
# the fixed shapes parse_audit_queue checks: an enumeration, counts, minutes and an error class, never free text.
AUDIT_QUEUE_SOURCE = "Audit_Queue_Health"
# EXEC-PG-RESTART-CRON (user go 2026-11-03: "Go langkah 1–9, tafsiran toggle benar, setuju"): postgres-memory-cron
# (scripts/restart_postgres.py --cron) reports a manual request, a restart started, succeeded, failed or refused, and a
# check run. Only it knows these facts, so they come with the request, accepted only in the fixed shapes
# parse_postgres_restart checks: enumerations, numbers, times and reason codes, never free text.
POSTGRES_RESTART_SOURCE = "Postgres_Restart"
# EXEC-PUBLISH-FLOW (user go 2026-11-05: "kalau cron selesai, dia trigger ke publisher"): a loader's completion notice
# (sent after its commit) records one row in public.terminal_publish_signal and presses Run Now on terminal-publisher.
# The loaders that already notify (price DAILY/RECOVERY, fixed income, broker round) are read from their monitoring
# rows; a loader without a monitoring notice on a clean run (idx-intraday-cron) sends Terminal_Publish_Request.
PUBLISH_REQUEST_SOURCE = "Terminal_Publish_Request"
# EXEC-BACKTEST-REVAMP P9.4 (user 2026-11-16, option A: "laporan harian (log dan Telegram)"): terminal-publisher reports,
# once a day, the recent corporate actions whose broker basis needs attention (the broker prices against the published
# prices; ERRORS M450, M458 item 2, D22). Only the publisher measures it, so the facts come with the request, accepted only
# in the fixed shape parse_broker_basis checks: tickers, dates, counts and enumerations, never free text.
BASIS_SOURCE = "Broker_Basis_Report"
# Phase 4, the contact-support panel (the user, 2026-11-22: "Ada yang submit maka langsung ke admin dan telegram"):
# edge-bff reports each support message after its commit (apps/edge-bff/app/support.py, telegram_details). It is the one
# source that carries words a person typed (the subject), so it has its own secret, TELEGRAM_SUPPORT_SECRET, which opens
# this source only and which only edge-bff holds (TELEGRAM_NOTIFY_SECRET opens every other source and not this one), and
# it is accepted only in the fixed shape parse_edge_support checks: the ticket's number, enumerations, a username, a plan
# key, a count, the admin page's link, and the subject (one line of 1-120 characters without a hidden or control
# character; sent as plain text, as every message here). The description, the images and the addresses never come here:
# they are in the admins' email and on the admin page.
SUPPORT_SOURCE = "EDGE_Support"
# EXEC-SYNC-15DES (the user, 2026-12-15: a registration should tell the admin, each one and a daily summary): edge-bff
# reports each notice about an account after its commit (apps/edge-bff/app/notices.py, telegram_details). It is opened
# by edge-bff's own secret, as EDGE_Support (EDGE_BFF_SOURCES), and accepted only in the fixed shape parse_edge_account
# checks: the notice's number, enumerations, a username, a date and counts. A name, an address or a phone never comes
# here: they are in the admins' email.
ACCOUNT_SOURCE = "EDGE_Account"
# EXEC-ALERT-LINE-GAP step 7 (the user, 2026-12-18: "waktu putaran di /health worker dan peringatan Telegram bila melewati
# anggaran"; ERRORS D2-02: nobody read the worker's live_source): edge-bff's watcher of the alert worker's /health
# (apps/edge-bff/app/alert_health.py, the beta's only, so one message per event) reports the worker over its time budget
# three readings in a row, the live price source unreadable for five minutes, and the return to normal. It is opened by
# edge-bff's own secret, as EDGE_Support (EDGE_BFF_SOURCES), and accepted only in the fixed shape
# parse_alert_worker_health checks: an enumeration, the site, a time and numbers, never free text.
ALERT_HEALTH_SOURCE = "Alert_Worker_Health"
# EXEC-SCREENER-SIMPLE (ERRORS M1257: a calculation that failed or could not read its data told nobody): edge-bff's watcher of
# screener-table's /health (apps/edge-bff/app/table_health.py, the beta's only), opened by edge-bff's own secret and accepted
# only in the fixed shape parse_screener_table_health checks: an enumeration, the site, a time, a day and numbers.
SCREENER_TABLE_SOURCE = "Screener_Table_Health"
# the sources TELEGRAM_SUPPORT_SECRET opens (the secret only edge-bff holds); TELEGRAM_NOTIFY_SECRET opens every other
EDGE_BFF_SOURCES = frozenset({SUPPORT_SOURCE, ACCOUNT_SOURCE, ALERT_HEALTH_SOURCE, SCREENER_TABLE_SOURCE})
# EXEC-IDX-REDIS-PILOT tahap 1, 1.6 (user 2026-12-10: "Setuju, D-1 A, D-2 sesuai saran, lanjut tahap 1"; the plan: "candle
# tutup di Redis dibandingkan dengan price_stock_idx_intraday dan Price_Stock_Indonesia_IDX; selisih dilaporkan ke
# Telegram"): idx-redis-worker's daily check after the crons and the publisher. Only the worker reads Redis, so the
# counts come with the request, accepted only in the fixed shape parse_redis_check checks: dates, counts per timeframe,
# tickers, enumerations and an error class, never free text.
REDIS_CHECK_SOURCE = "IDX_Redis_Check"
# EXEC-IDX-REDIS-PILOT tahap 2 ("worker diam > 60 s di jam bursa"): idx-redis-worker's watch, a notice when its feed falls
# silent in a session of the exchange and when it comes back (idx_redis_worker.silence_event)
REDIS_WATCH_SOURCE = "IDX_Redis_Watch"
PUBLISH_SIGNAL_TABLE = "public.terminal_publish_signal"
# The daily report of asset-price-cron (EXEC-ASSET-DOOR F3): crypto candles in Postgres-Assets. It never starts the IDX publisher.
ASSET_DAILY_SOURCE = "Asset_Price_Daily"
ASSET_LIVE_SOURCE = "Asset_Redis_Live"      # EXEC-ASSET-DOOR F4: asset-redis-worker, only when something is wrong
ASSET_DERIVATIVES_SOURCE = "Asset_Derivatives_Live"      # EXEC-ASSET-DERIVATIVES: asset-derivative-feed, and asset-redis-worker when it is gone
ASSET_PUBLISH_SOURCE = "Asset_Publish"      # EXEC-CRYPTO-PAGES (UD706): asset-publisher, only when its hourly run fails, is late, or runs again
PUBLISH_TRIGGER_SOURCES = PRICE_MONITORING_SOURCES | {STOCKBIT_SOURCE, PUBLISH_REQUEST_SOURCE}
RAILWAY_API_URL = "https://backboard.railway.com/graphql/v2"
RUN_NOW_MUTATION = """
mutation RunCronNow($input: DeploymentInstanceExecutionCreateInput!) {
  deploymentInstanceExecutionCreate(input: $input)
}
"""
SUPPORTED_SOURCES = PRICE_MONITORING_SOURCES | {"Monitoring_Feature04", STOCKBIT_SOURCE, FRESHNESS_SOURCE, HEALTH_SOURCE,
                                                CONSENSUS_SOURCE, AUDIT_QUEUE_SOURCE, POSTGRES_RESTART_SOURCE,
                                                PUBLISH_REQUEST_SOURCE, BASIS_SOURCE, SUPPORT_SOURCE,
                                                REDIS_CHECK_SOURCE, ACCOUNT_SOURCE, REDIS_WATCH_SOURCE,
                                                ALERT_HEALTH_SOURCE, SCREENER_TABLE_SOURCE,
                                                ASSET_DAILY_SOURCE, ASSET_LIVE_SOURCE, ASSET_PUBLISH_SOURCE, ASSET_DERIVATIVES_SOURCE}
MAX_REQUEST_BYTES = 16_384
MAX_TELEGRAM_TEXT = 4_000
JAKARTA_TZ = ZoneInfo("Asia/Jakarta")
EXECUTION_ID_PATTERN = re.compile(r"^[A-Za-z0-9._:-]{1,200}$")
STATUS_PRIORITY = {
    "FAILED": 5,
    "NEEDS_REVIEW": 4,
    "PARTIAL": 3,
    "SKIPPED": 2,
    "SUCCESS": 1,
}
STATUS_EMOJI = {
    "SUCCESS": "✅",
    "PARTIAL": "⚠️",
    "FAILED": "❌",
    "NEEDS_REVIEW": "❌",
    "SKIPPED": "⏭️",
}


@dataclass(frozen=True)
class MonitoringSummary:
    execution_id: str
    exchange: str
    run_type: str
    trigger_source: str
    update_for_date: date
    expected_symbols: int
    queried_symbols: int
    updated_symbols: int
    missing_symbols: int
    missing_tickers: tuple[str, ...]
    status: str
    started_at: datetime
    finished_at: datetime
    duration_seconds: float
    last_error: str | None
    no_trade_tickers: tuple[str, ...] = ()        # EXEC-UNIVERSE-BROKER P2: answered, no bar: no trade, not missing
    price_gaps: tuple[str, ...] = ()              # earlier no-trade pairs the broker summary shows traded (Regular)
    # EXEC-MCAP M2: market cap and free float counts of the run (None before the step existed or without a price write)
    market_cap_symbols: int | None = None
    free_float_symbols: int | None = None
    market_cap_lost: tuple[str, ...] = ()         # had a market cap on the previous stored session, none now


@dataclass(frozen=True)
class Feature04Summary:
    execution_id: str
    delivery_key: str
    market_key: str
    run_type: str
    trigger_source: str
    update_for_date: date | None
    eligible_tickers: int
    completed_tickers: int
    failed_tickers: int
    blocked_tickers: int
    failed_details: tuple[str, ...]
    status: str
    started_at: datetime
    finished_at: datetime
    duration_seconds: float
    last_error: str | None
    retry_ack_message_id: int | None = None


def env_flag(name: str, default: bool = True) -> bool:
    value = os.environ.get(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def aggregate_status(statuses: list[str]) -> str:
    if not statuses:
        return "FAILED"
    return max(statuses, key=lambda item: STATUS_PRIORITY.get(item, 99))


def fetch_monitoring_summary(
    connection: psycopg.Connection, execution_id: str
) -> MonitoringSummary | None:
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT exchange, run_type, trigger_source, update_for_date,
                   expected_symbols, queried_symbols, updated_symbols,
                   missing_symbols, missing_symbol_list, status,
                   run_time, finished_at, last_error, no_trade_symbol_list, no_trade_contradicted,
                   market_cap_symbols, free_float_symbols, market_cap_lost_list
            FROM {MONITORING_TABLE}
            WHERE execution_id = %s
            ORDER BY exchange, asset_type, timeframe
            """,
            (execution_id,),
        )
        rows = cursor.fetchall()

    if not rows:
        return None

    missing_tickers = sorted(
        {
            str(ticker).strip().upper()
            for row in rows
            for ticker in (row[8] or [])
            if str(ticker).strip()
        }
    )
    no_trade = sorted({str(t).strip().upper() for row in rows for t in (row[13] or []) if str(t).strip()})
    gaps = sorted({f"{g.get('ticker')} {g.get('date')}" for row in rows for g in (row[14] or []) if isinstance(g, dict)})
    started_at = min(row[10] for row in rows if row[10] is not None)
    finished_at = max((row[11] or datetime.now(timezone.utc)) for row in rows)
    errors = [str(row[12]).strip() for row in rows if row[12]]
    caps = [row[15] for row in rows if row[15] is not None]
    floats = [row[16] for row in rows if row[16] is not None]
    lost = sorted({str(t).strip().upper() for row in rows for t in (row[17] or []) if str(t).strip()})

    return MonitoringSummary(
        execution_id=execution_id,
        exchange="/".join(sorted({str(row[0]) for row in rows})),
        run_type=str(rows[0][1]),
        trigger_source=str(rows[0][2]),
        update_for_date=rows[0][3],
        expected_symbols=sum(int(row[4]) for row in rows),
        queried_symbols=sum(int(row[5]) for row in rows),
        updated_symbols=sum(int(row[6]) for row in rows),
        missing_symbols=sum(int(row[7]) for row in rows),
        missing_tickers=tuple(missing_tickers),
        status=aggregate_status([str(row[9]) for row in rows]),
        started_at=started_at,
        finished_at=finished_at,
        duration_seconds=max(0.0, (finished_at - started_at).total_seconds()),
        last_error=errors[0] if errors else None,
        no_trade_tickers=tuple(no_trade),
        price_gaps=tuple(gaps),
        market_cap_symbols=sum(caps) if caps else None,
        free_float_symbols=sum(floats) if floats else None,
        market_cap_lost=tuple(lost),
    )


def fetch_fixed_income_summary(
    connection: psycopg.Connection, execution_id: str
) -> MonitoringSummary | None:
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT run_type,trigger_source,target_date,expected_series,queried_series,
                   updated_series,missing_series,missing_series_list,status,
                   started_at,finished_at,last_error,market_code
            FROM public."Monitoring_Fixed_Income" WHERE execution_id=%s::uuid
            """,
            (execution_id,),
        )
        row = cursor.fetchone()
    if row is None:
        return None
    missing = tuple(sorted(
        f"{item.get('ticker', '?')}/{item.get('metric_type', '?')}"
        for item in (row[7] or []) if isinstance(item, dict)
    ))
    return MonitoringSummary(
        execution_id=execution_id,
        exchange=f"FIXED INCOME/{row[12] or 'LEGACY'}",
        run_type=str(row[0]),
        trigger_source=str(row[1]), update_for_date=row[2], expected_symbols=int(row[3]),
        queried_symbols=int(row[4]), updated_symbols=int(row[5]), missing_symbols=int(row[6]),
        missing_tickers=missing, status=str(row[8]), started_at=row[9], finished_at=row[10],
        duration_seconds=max(0.0, (row[10] - row[9]).total_seconds()), last_error=row[11],
    )


@dataclass(frozen=True)
class StockbitUpdateSummary:
    execution_id: str
    mode: str
    status: str
    started_at: datetime
    finished_at: datetime
    token_expires_at: datetime | None
    broker_dates: tuple[str, ...]
    broker_rows: int | None
    features: dict
    index_result: dict
    events: dict
    verify: dict
    last_error: str | None
    # EXEC-LOADER-M217: the round's broker dates that broker_summary_date_quality marks INCOMPLETE, with their remark
    incomplete: tuple[tuple[str, str], ...] = ()
    # EXEC-STOCK-CATALOG: the stock list step's result (stock_lists.run); a FAILED step is a warning of the round
    stock_lists: dict = field(default_factory=dict)
    # the broker step's own result: `filled` (codes that joined after their dates were loaded, ERRORS M1465) and
    # `trade_flow` (EXEC-STOCKBIT-FLOW F4; a failure is a warning of the round)
    broker: dict = field(default_factory=dict)


def fetch_stockbit_update_summary(
    connection: psycopg.Connection, execution_id: str
) -> StockbitUpdateSummary | None:
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT mode,status,started_at,finished_at,token_expires_at,broker_dates,broker_rows,
                      features,index_result,events,broker,last_error,stock_lists
               FROM public."Monitoring_Stockbit_Update" WHERE execution_id=%s::uuid""",
            (execution_id,),
        )
        row = cursor.fetchone()
        incomplete: tuple[tuple[str, str], ...] = ()
        if row is not None and row[5]:
            cursor.execute("SELECT to_regclass('public.broker_summary_date_quality') IS NOT NULL")
            if cursor.fetchone()[0]:
                cursor.execute(
                    """SELECT trade_date::text, remark FROM public.broker_summary_date_quality
                       WHERE trade_date = ANY(%s::date[]) AND status = 'INCOMPLETE' ORDER BY trade_date""",
                    (list(row[5]),),
                )
                incomplete = tuple((str(d), str(r or "")) for d, r in cursor.fetchall())
    if row is None or row[3] is None:
        return None
    return StockbitUpdateSummary(
        execution_id=execution_id, mode=str(row[0]), status=str(row[1]), started_at=row[2], finished_at=row[3],
        token_expires_at=row[4], broker_dates=tuple(row[5] or ()), broker_rows=row[6], features=row[7] or {},
        index_result=row[8] or {}, events=row[9] or {}, verify=(row[10] or {}).get("verify") or {},
        last_error=row[11], incomplete=incomplete, stock_lists=row[12] or {}, broker=row[10] or {},
    )


@dataclass(frozen=True)
class BrokerFreshnessSummary:
    execution_id: str
    broker_through: date | None
    price_through: date | None
    behind_sessions: int


@dataclass(frozen=True)
class PublisherHealth:
    execution_id: str
    status: str
    run_time: datetime
    manual: bool
    stage: str | None
    error: str | None
    minutes: int | None
    last_published: datetime | None
    files: tuple[str, ...]


HEALTH_ID = re.compile(r"^terminal-publish-(manual-)?\d{4}-\d{2}-\d{2}-\d{4}(-slow|-partial|-waiting)?$")
HEALTH_STAGES = {
    "connect": "koneksi database", "start": "persiapan", "plan": "perencanaan", "files": "menulis file data",
    "packs": "menulis paket harga", "intraday": "menulis harga intraday", "xsection": "file Screener", "radar": "file Radar", "overview": "file Overview", "watchlist": "file Watchlist", "sector": "file Sector Analysis", "corp_actions": "file Corporate Actions", "broker_pnl": "file Broker P&L",
    "leaderboard": "file Leaderboard", "volatile": "batang EDGE Volatile", "edge_algo": "EDGE algo (anggota dan file per saham)",
    "trade_flow": "file trade flow per saham",
    "manifests": "menulis daftar isi",
    "refs": "file referensi", "state": "menulis state.json", "cleanup": "bersih-bersih",
    "loaders": "menunggu cron data selesai menulis",
}
HEALTH_FILES = {
    "price": "harga lintas-saham (Screener)", "actions": "aksi korporasi lintas-saham (Screener)",
    "tradeflow": "trade flow lintas-saham (Screener)", "tradeflow-long": "trade flow lintas-saham, 160 hari (Screener)", "trade_flow": "file trade flow per saham",
    "tickers": "daftar saham", "brokers": "daftar broker", "logos": "daftar logo",
}
ERROR_CLASS = re.compile(r"^[A-Za-z_][A-Za-z0-9_.]{0,80}$")
FILE_NAME = re.compile(r"^[a-z][a-z0-9_-]{0,31}$")


def parse_publisher_health(execution_id: str, details: object) -> PublisherHealth:
    """The publisher's alert, checked field by field; anything else is a ValueError (400)."""
    if not HEALTH_ID.fullmatch(execution_id) or not isinstance(details, dict):
        raise ValueError("invalid publisher alert")
    status = details.get("status")
    suffix = {"slow": "-slow", "partial": "-partial", "waiting": "-waiting"}.get(status, "")
    if status not in ("failed", "missing", "slow", "partial", "waiting") or not execution_id.endswith(suffix) or (
            not suffix and execution_id.endswith(("-slow", "-partial", "-waiting"))):
        raise ValueError("invalid publisher alert status")
    manual = details.get("manual", False)
    if not isinstance(manual, bool) or manual != ("-manual-" in execution_id):
        raise ValueError("invalid publisher alert run")
    try:
        run_time = datetime.strptime(str(details.get("run_time")), "%Y-%m-%d %H:%M").replace(tzinfo=JAKARTA_TZ)
        last = details.get("last_published")
        last_published = datetime.fromisoformat(last) if last is not None else None
    except (TypeError, ValueError):
        raise ValueError("invalid publisher alert time") from None
    if last is not None and (len(last) > 40 or last_published.tzinfo is None):
        raise ValueError("invalid publisher alert time")
    stage, error, minutes = details.get("stage"), details.get("error"), details.get("minutes")
    files = details.get("files", [])
    if (stage is not None and stage not in HEALTH_STAGES) or (error is not None and not (isinstance(error, str) and ERROR_CLASS.fullmatch(error))):
        raise ValueError("invalid publisher alert detail")
    if minutes is not None and (isinstance(minutes, bool) or not isinstance(minutes, int) or not 0 <= minutes <= 10_000):
        raise ValueError("invalid publisher alert detail")
    if not isinstance(files, list) or len(files) > 10 or not all(isinstance(f, str) and FILE_NAME.fullmatch(f) for f in files):
        raise ValueError("invalid publisher alert detail")
    unknown = set(details) - {"status", "run_time", "manual", "stage", "error", "minutes", "last_published", "files"}
    if unknown:
        raise ValueError("invalid publisher alert detail")
    return PublisherHealth(execution_id, status, run_time, manual, stage, error, minutes, last_published, tuple(files))


def build_publisher_message(health: PublisherHealth) -> str:
    when = lambda d: d.astimezone(JAKARTA_TZ).strftime("%a %d %b %Y %H:%M WIB") if d else "-"
    run = f"{'run di luar jadwal (dipicu cron data atau manual)' if health.manual else 'publikasi'} {when(health.run_time)}"
    stage = HEALTH_STAGES.get(health.stage or "", "-")
    last = when(health.last_published)
    if health.status == "failed":
        return (f"❌ Terminal publisher: {run} gagal\n"
                f"Tahap: {stage} • galat: {health.error or '-'}\n"
                f"Terminal, Backtest dan Screener tetap memakai publikasi {last}.\n"
                "Lihat log terminal-publisher di Railway.")
    if health.status == "missing":
        return (f"❌ Terminal publisher: {run} belum terbit\n"
                f"Publikasi terakhir: {last}; Terminal, Backtest dan Screener memakai publikasi itu.\n"
                "Lihat terminal-publisher di Railway: run gagal, terhenti, atau tidak berjalan.")
    if health.status == "waiting":
        return (f"⏳ Terminal publisher: {run} menunggu cron data selesai lebih dari {health.minutes} menit\n"
                "Belum ada yang diterbitkan. Cron yang masih menulis akan memicu publikasi lagi begitu selesai; "
                f"Terminal, Backtest dan Screener tetap memakai publikasi {last}.")
    if health.status == "slow":
        return (f"⏳ Terminal publisher: {run} masih berjalan setelah {health.minutes} menit\n"
                f"Tahap: {stage}. Sampai selesai, Terminal, Backtest dan Screener memakai publikasi {last}.")
    files = ", ".join(HEALTH_FILES.get(f, f) for f in health.files) or "-"
    return (f"⚠️ Terminal publisher: {run} terbit tanpa file {files}\n"
            "File itu tetap versi sebelumnya; lihat log terminal-publisher di Railway.")


CONSENSUS_ID = re.compile(r"^fi-consensus-(manual-)?([A-Z]{2,8})-\d{4}-\d{2}-\d{2}-\d{4}$")
CONSENSUS_KINDS = {
    "revised": "nilai beda dari sumber",
    "missing": "tanggal tidak ada di database",
    "extra": "tanggal tidak ada di sumber",
    "unstable": "sumber berubah-ubah antar tarikan",
}
SERIES_CODE = re.compile(r"^[A-Z0-9]{2,16}/[a-z_]{1,32}$")


@dataclass(frozen=True)
class ConsensusReport:
    execution_id: str
    manual: bool
    market: str
    run_time: datetime
    pulls: int
    minutes: int
    series: int | None
    counts: dict
    items: tuple
    more_items: int
    failed: tuple
    error: str | None


def parse_consensus_report(execution_id: str, details: object) -> ConsensusReport:
    """The weekly consensus check's report, checked field by field; anything else is a ValueError (400)."""
    match = CONSENSUS_ID.fullmatch(execution_id)
    if not match or not isinstance(details, dict) or details.get("market") != match.group(2):
        raise ValueError("invalid consensus report")
    whole = lambda v, top: not isinstance(v, bool) and isinstance(v, int) and 0 <= v <= top
    try:
        run_time = datetime.strptime(str(details.get("run_time")), "%Y-%m-%d %H:%M").replace(tzinfo=JAKARTA_TZ)
    except ValueError:
        raise ValueError("invalid consensus report time") from None
    error = details.get("error")
    if error is not None and not (isinstance(error, str) and ERROR_CLASS.fullmatch(error)):
        raise ValueError("invalid consensus report detail")
    if not whole(details.get("pulls"), 10) or not whole(details.get("minutes"), 10_000):
        raise ValueError("invalid consensus report detail")
    counts, items, failed, series, more = {}, [], [], None, 0
    if error is None:
        series, more = details.get("series"), details.get("more_items", 0)
        counts = {kind: details.get(kind) for kind in CONSENSUS_KINDS}
        if not whole(series, 10_000) or not whole(more, 10_000) or not all(whole(v, 1_000_000) for v in counts.values()):
            raise ValueError("invalid consensus report detail")
        raw_items, failed = details.get("items", []), details.get("failed_series", [])
        if not isinstance(raw_items, list) or len(raw_items) > 25 or not isinstance(failed, list) or len(failed) > 20:
            raise ValueError("invalid consensus report detail")
        for item in raw_items:
            try:
                ok = (isinstance(item, dict) and set(item) == {"series", "kind", "count", "first", "last"}
                      and SERIES_CODE.fullmatch(str(item["series"])) and item["kind"] in CONSENSUS_KINDS
                      and whole(item["count"], 1_000_000))
                first, last = date.fromisoformat(str(item["first"])), date.fromisoformat(str(item["last"]))
            except (TypeError, ValueError):
                ok = False
            if not ok:
                raise ValueError("invalid consensus report item")
            items.append((item["series"], item["kind"], item["count"], first, last))
        if not all(isinstance(name, str) and SERIES_CODE.fullmatch(name) for name in failed):
            raise ValueError("invalid consensus report detail")
    allowed = {"market", "run_time", "pulls", "minutes", "error", "series", "more_items", "items", "failed_series",
               *CONSENSUS_KINDS}
    if set(details) - allowed:
        raise ValueError("invalid consensus report detail")
    return ConsensusReport(execution_id, bool(match.group(1)), match.group(2), run_time, details["pulls"],
                           details["minutes"], series, counts, tuple(items), more, tuple(failed), error)


def build_consensus_message(report: ConsensusReport) -> str:
    when = report.run_time.strftime("%a %d %b %Y %H:%M WIB")
    name = lambda code: code.replace("/yield_to_maturity", " yield").replace("/", " ")
    day = lambda d: d.strftime("%d %b %Y")
    head = f"Cek konsensus fixed income {'(manual)' if report.manual else 'mingguan'} — {report.market}, {when}"
    if report.error:
        return (f"❌ {head}\nGagal: {report.error}. Tidak ada data yang ditulis.\n"
                "Lihat log layanan fixed income recovery di Railway.")
    action = sum(report.counts[k] for k in ("revised", "missing", "extra"))
    lines = [f"{'⚠️' if action or report.failed else '✅'} {head}",
             f"{report.series} seri dibandingkan dengan {report.pulls} tarikan ulang TradingView ({report.minutes} menit). "
             "Tidak ada data yang ditulis."]
    if action:
        lines.append("Perlu keputusan: " + ", ".join(
            f"{report.counts[k]} {CONSENSUS_KINDS[k]}" for k in ("revised", "missing", "extra") if report.counts[k]))
    if report.counts.get("unstable"):
        lines.append(f"Info: {report.counts['unstable']} tanggal {CONSENSUS_KINDS['unstable']}; data tersimpan dibiarkan.")
    if not action and not report.counts.get("unstable") and not report.failed:
        lines.append("Semua seri sama dengan sumber.")
    for series, kind, count, first, last in report.items:
        span = day(first) if first == last else f"{day(first)} – {day(last)}"
        lines.append(f"• {name(series)}: {count} {CONSENSUS_KINDS[kind]} ({span})")
    if report.more_items:
        lines.append(f"… dan {report.more_items} baris lain di log.")
    if report.failed:
        lines.append("Gagal ditarik: " + ", ".join(name(code) for code in report.failed))
    if action:
        lines.append("Koreksi hanya dengan persetujuan Anda (ERRORS M324).")
    return "\n".join(lines)[:MAX_TELEGRAM_TEXT]


REDIS_CHECK_ID = re.compile(r"^idx-redis-check-(manual-)?(\d{4}-\d{2}-\d{2})(-\d{4})?$")
REDIS_CHECK_TIMEFRAMES = ("5m", "15m", "1h", "4h", "D")
REDIS_CHECK_KINDS = {
    "differing": "beda nilai",
    "missing_in_redis": "tidak ada di Redis",
    "missing_in_postgres": "tidak ada di database",
    "not_closed": "belum ditutup di Redis",
}
REDIS_CHECK_TOTALS = ("tickers", "postgres_bars", "redis_closed", "matching", *REDIS_CHECK_KINDS)
REDIS_CHECK_TICKER = re.compile(r"^[A-Z0-9][A-Z0-9._-]{0,19}$")
HOUR_MINUTE = re.compile(r"^(?:[01]\d|2[0-3]):[0-5]\d$")


@dataclass(frozen=True)
class RedisCheckReport:
    execution_id: str
    manual: bool
    session_date: date
    run_time: datetime
    error: str | None
    timeframes: dict
    items: tuple
    more_items: int


def parse_redis_check(execution_id: str, details: object) -> RedisCheckReport:
    """idx-redis-worker's daily check, checked field by field; anything else is a ValueError (400)."""
    match = REDIS_CHECK_ID.fullmatch(execution_id)
    if (not match or bool(match.group(1)) != bool(match.group(3)) or not isinstance(details, dict)
            or set(details) != {"session_date", "run_time", "error", "timeframes", "items", "more_items"}
            or details["session_date"] != match.group(2)):
        raise ValueError("invalid redis check report")
    whole = lambda v, top: not isinstance(v, bool) and isinstance(v, int) and 0 <= v <= top
    try:
        session = date.fromisoformat(match.group(2))
        run_time = datetime.strptime(str(details["run_time"]), "%Y-%m-%d %H:%M").replace(tzinfo=JAKARTA_TZ)
    except ValueError:
        raise ValueError("invalid redis check report time") from None
    error, timeframes, raw_items = details["error"], details["timeframes"], details["items"]
    if error is not None and not (isinstance(error, str) and ERROR_CLASS.fullmatch(error)):
        raise ValueError("invalid redis check report detail")
    if (not isinstance(timeframes, dict) or not isinstance(raw_items, list) or len(raw_items) > 25
            or not whole(details["more_items"], 100_000)
            or (error is None and set(timeframes) != set(REDIS_CHECK_TIMEFRAMES))
            or (error is not None and (timeframes or raw_items))):
        raise ValueError("invalid redis check report detail")
    for totals in timeframes.values():
        if (not isinstance(totals, dict) or set(totals) != set(REDIS_CHECK_TOTALS)
                or not all(whole(totals[k], 10_000_000) for k in REDIS_CHECK_TOTALS)):
            raise ValueError("invalid redis check report detail")
    items = []
    for item in raw_items:
        if not (isinstance(item, dict) and set(item) == {"ticker", "tf", "kind", "count", "first"}
                and isinstance(item["ticker"], str) and REDIS_CHECK_TICKER.fullmatch(item["ticker"])
                and item["tf"] in REDIS_CHECK_TIMEFRAMES and item["kind"] in REDIS_CHECK_KINDS
                and whole(item["count"], 100_000) and isinstance(item["first"], str)
                and HOUR_MINUTE.fullmatch(item["first"])):
            raise ValueError("invalid redis check report item")
        items.append((item["ticker"], item["tf"], item["kind"], item["count"], item["first"]))
    return RedisCheckReport(execution_id, bool(match.group(1)), session, run_time, error,
                            {tf: dict(timeframes[tf]) for tf in REDIS_CHECK_TIMEFRAMES if tf in timeframes},
                            tuple(items), details["more_items"])


REDIS_WATCH_ID = re.compile(r"^idx-redis-watch-(silent|resumed)-(\d{4}-\d{2}-\d{2})-(\d{4})$")
CLOCK = re.compile(r"^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$")


@dataclass(frozen=True)
class RedisWatchNotice:
    execution_id: str
    event: str
    at: datetime
    last_frame: str
    silent_s: int
    sockets_open: int
    sockets_planned: int
    reconnects: int


def parse_redis_watch(execution_id: str, details: object) -> RedisWatchNotice:
    """idx-redis-worker's watch notice (idx_redis_worker.watch_details), checked field by field; else a ValueError (400)."""
    match = REDIS_WATCH_ID.fullmatch(execution_id)
    keys = {"event", "at", "last_frame", "silent_s", "sockets_open", "sockets_planned", "reconnects"}
    if not match or not isinstance(details, dict) or set(details) != keys or details["event"] != match.group(1):
        raise ValueError("invalid redis watch notice")
    whole = lambda v, top: not isinstance(v, bool) and isinstance(v, int) and 0 <= v <= top
    try:
        at = datetime.strptime(str(details["at"]), "%Y-%m-%d %H:%M:%S").replace(tzinfo=JAKARTA_TZ)
    except ValueError:
        raise ValueError("invalid redis watch notice time") from None
    if (at.date().isoformat() != match.group(2) or at.strftime("%H%M") != match.group(3)
            or not (isinstance(details["last_frame"], str) and CLOCK.fullmatch(details["last_frame"]))
            or not whole(details["silent_s"], 7 * 86400) or not whole(details["sockets_open"], 10_000)
            or not whole(details["sockets_planned"], 10_000) or not whole(details["reconnects"], 10_000_000)):
        raise ValueError("invalid redis watch notice detail")
    return RedisWatchNotice(execution_id, details["event"], at, details["last_frame"], details["silent_s"],
                            details["sockets_open"], details["sockets_planned"], details["reconnects"])


def build_redis_watch_message(notice: RedisWatchNotice) -> str:
    when = notice.at.strftime("%a %d %b %Y %H:%M:%S")
    sockets = f"{notice.sockets_open} dari {notice.sockets_planned} koneksi TradingView terbuka, {notice.reconnects} sambung ulang"
    if notice.event == "silent":
        minutes = max(1, round(notice.silent_s / 60))
        return (f"⚠️ Harga tertunda 10 menit (Redis) berhenti di jam bursa — {when} WIB\n"
                f"Tidak ada data dari TradingView sejak {notice.last_frame} WIB (sekitar {minutes} menit). {sockets}.\n"
                "Grafik Terminal tetap menampilkan harga tersimpan; badge harga hari ini berhenti. "
                "Lihat log layanan idx-redis-worker di Railway.")
    return (f"✅ Harga tertunda 10 menit (Redis) mengalir lagi — {when} WIB\n"
            f"Data terakhir {notice.last_frame} WIB. {sockets}.")


def build_redis_check_message(report: RedisCheckReport) -> str:
    head = (f"Cek harga live (Redis) lawan database{' (manual)' if report.manual else ''} — sesi "
            f"{report.session_date.strftime('%a %d %b %Y')}, dicek {report.run_time.strftime('%H:%M')} WIB")
    where = "Lihat log layanan idx-redis-worker di Railway."
    if report.error:
        return f"❌ {head}\nPengecekan gagal: {report.error}. Harga live di Terminal tidak terpengaruh.\n{where}"
    problems = sum(t[kind] for t in report.timeframes.values() for kind in REDIS_CHECK_KINDS)
    lines = [f"{'⚠️' if problems else '✅'} {head}",
             "Candle yang sudah tutup di Redis dibandingkan dengan candle tersimpan (Redis tidak pernah menulis ke "
             "database)."]
    for tf, t in report.timeframes.items():
        found = ", ".join(f"{t[kind]} {label}" for kind, label in REDIS_CHECK_KINDS.items() if t[kind])
        lines.append(f"{tf}: {t['matching']} dari {t['postgres_bars']} candle tersimpan cocok, {t['tickers']} ticker"
                     + (f"; {found}" if found else ""))
    if not problems:
        lines.append("Semua candle tutup sama dengan database.")
    for ticker, tf, kind, count, first in report.items:
        lines.append(f"• {ticker} {tf}: {count} candle {REDIS_CHECK_KINDS[kind]}, mulai {first} WIB")
    if report.more_items:
        lines.append(f"… dan {report.more_items} baris lain di log.")
    if problems:
        lines.append(f"{where} Cek satu ticker: idx_redis_worker.py --compare TICKER --tf 15m --date "
                     f"{report.session_date.isoformat()}")
    return "\n".join(lines)[:MAX_TELEGRAM_TEXT]


AUDIT_QUEUE_ID = re.compile(r"^audit-queue-(audit-store|sandbox|sql-governor)-(stuck|gaveup|recovered)-\d{4}-\d{2}-\d{2}$")
AUDIT_QUEUES = {
    "audit-store": ("jejak setiap jawaban EDGE AI", "market-audit-store"),
    "sandbox": ("kode dan hasil analisis Python EDGE AI", "market-python-sandbox"),
    "sql-governor": ("data yang diambil EDGE AI dari database", "market-sql-governor"),
}


@dataclass(frozen=True)
class AuditQueueHealth:
    execution_id: str
    service: str
    status: str
    waiting: int | None
    oldest_minutes: int | None
    gave_up: int
    error: str | None
    limit_minutes: int


def parse_audit_queue(execution_id: str, details: object) -> AuditQueueHealth:
    """An audit queue's alarm, checked field by field; anything else is a ValueError (400)."""
    match = AUDIT_QUEUE_ID.fullmatch(execution_id)
    if not match or not isinstance(details, dict) or set(details) - {"service", "status", "waiting", "oldest_minutes",
                                                                      "gave_up", "error", "limit_minutes"}:
        raise ValueError("invalid audit queue alarm")
    service, status = details.get("service"), details.get("status")
    if service != match.group(1) or status not in ("stuck", "gave_up", "recovered") or status.replace("_", "") != match.group(2):
        raise ValueError("invalid audit queue alarm")
    whole = lambda v, top: not isinstance(v, bool) and isinstance(v, int) and 0 <= v <= top
    waiting, oldest, gave_up = details.get("waiting"), details.get("oldest_minutes"), details.get("gave_up", 0)
    error, limit = details.get("error"), details.get("limit_minutes")
    if ((waiting is not None and not whole(waiting, 10_000_000)) or (oldest is not None and not whole(oldest, 10_000_000))
            or not whole(gave_up, 10_000_000) or not whole(limit, 10_080)
            or (error is not None and not (isinstance(error, str) and ERROR_CLASS.fullmatch(error)))):
        raise ValueError("invalid audit queue alarm detail")
    if (status == "stuck" and oldest is None) or (status == "gave_up" and gave_up < 1):
        raise ValueError("invalid audit queue alarm detail")
    return AuditQueueHealth(execution_id, service, status, waiting, oldest, gave_up, error, limit)


def build_audit_queue_message(alarm: AuditQueueHealth) -> str:
    what, service = AUDIT_QUEUES[alarm.service]
    age = lambda m: f"{m // 60} jam {m % 60} menit" if m >= 60 else f"{m} menit"
    waiting = "jumlahnya tidak terbaca" if alarm.waiting is None else f"{alarm.waiting} item"
    if alarm.status == "stuck":
        return (f"❌ Arsip audit macet: {what}\n"
                f"{waiting} menunggu; yang tertua sudah {age(alarm.oldest_minutes)} "
                f"(batas {age(alarm.limit_minutes)}). Galat terakhir: {alarm.error or '-'}.\n"
                "Arsipnya belum hilang dan terus dicoba ulang. Cek log "
                f"{service} di Railway. Bila sebuah kunci baru diganti, deploy ulang semua pemakainya (ERRORS M334).")
    if alarm.status == "gave_up":
        return (f"⚠️ Arsip audit: {alarm.gave_up} item berhenti dicoba ({what})\n"
                f"Galat: {alarm.error or '-'}. Arsip item itu tidak tersimpan; rinciannya di log {service} "
                "dan di run audit-nya. Pesan ini paling banyak sekali sehari.")
    return (f"✅ Arsip audit pulih: {what}\n"
            f"Item yang tertahan lebih dari {age(alarm.limit_minutes)} sudah tersimpan; "
            f"{'tidak ada' if not alarm.waiting else waiting} yang masih menunggu.")


POSTGRES_RESTART_ID = re.compile(
    r"^pg-restart-(scheduled|manual-telegram|manual-railway)-\d{8}T\d{4}-"
    r"(manual|started|success|failed|refused|check|evicted)$")
# EXEC-PG-EVICT (UD206, ERRORS M660, M443; user go 2026-12-12): the cron drops the page cache every 30 minutes without a
# restart (action "evict"); a restart is only the Telegram button's and waits for running jobs. A report without
# `action` (the cron before that change) is a restart.
POSTGRES_RESTART_KINDS = {
    "scheduled": "terjadwal",
    "manual-telegram": "manual dari tombol Telegram",
    "manual-railway": "manual dari Railway (Run Now)",
}
POSTGRES_RESTART_REASONS = {
    "cron_due": "ada cron lain dalam 45 menit",
    "b6_window": "di dalam jendela B6 (07.00-08.45 dan 19.00-20.20 WIB)",
    "active_statements": "ada query yang sedang berjalan",
    "user_runs": "ada pertanyaan user yang sedang berjalan di EDGE",
    "runs_unreadable": "pertanyaan user yang berjalan tidak bisa dibaca",
    "open_transaction": "ada transaksi database yang masih terbuka (job sedang di tengah pekerjaan)",
    "job_running": "ada job yang sedang berjalan (publisher, loader, backtest, atau job panjang)",
    "broker_round": "ronde broker Stockbit sedang berjalan",
    "activity_unreadable": "aktivitas database tidak bisa dibaca, jadi job yang berjalan tidak terlihat",
    "autovacuum": "autovacuum Postgres sedang berjalan (akan mengisi cache lagi)",
    "memory_low": "memori rendah, tidak ada yang perlu dibersihkan",
    "auto_off": "pembersihan otomatis sedang OFF",
    "evict_failed": "perintah buang cache gagal",
    "postgres_not_back": "Postgres tidak hidup kembali dalam 10 menit",
    "edge_not_ready": "EDGE belum siap sesudah restart",
}
POSTGRES_RESTART_FIELDS = {"kind", "event", "mode", "auto", "times_wib", "memory_gb", "waited_minutes", "would_restart",
                           "reasons", "seconds", "edge_ready", "memory_after_gb", "action", "ms"}
TIMES_WIB = re.compile(r"^([01]\d|2[0-3]):[0-5]\d(,([01]\d|2[0-3]):[0-5]\d){0,7}$")


@dataclass(frozen=True)
class PostgresRestart:
    execution_id: str
    kind: str
    event: str
    mode: str
    auto: bool
    times_wib: str | None
    memory_gb: float | None
    waited_minutes: int
    would_restart: bool | None
    reasons: tuple[str, ...]
    seconds: int | None
    edge_ready: int | None
    memory_after_gb: float | None
    action: str = "restart"
    ms: int | None = None


def parse_postgres_restart(execution_id: str, details: object) -> PostgresRestart:
    """A postgres-memory-cron report, checked field by field; anything else is a ValueError (400)."""
    match = POSTGRES_RESTART_ID.fullmatch(execution_id)
    if not match or not isinstance(details, dict) or set(details) - POSTGRES_RESTART_FIELDS:
        raise ValueError("invalid postgres restart report")
    kind, event = match.group(1), match.group(2)
    if details.get("kind") != kind or details.get("event") != event or details.get("mode") not in ("check", "apply"):
        raise ValueError("invalid postgres restart report")
    whole = lambda v, top: not isinstance(v, bool) and isinstance(v, int) and 0 <= v <= top
    gb = lambda v: v is None or (not isinstance(v, bool) and isinstance(v, (int, float)) and 0 <= v <= 64)
    reasons = details.get("reasons", [])
    auto, would = details.get("auto"), details.get("would_restart")
    seconds, ready, waited = details.get("seconds"), details.get("edge_ready"), details.get("waited_minutes", 0)
    times, action, ms = details.get("times_wib"), details.get("action", "restart"), details.get("ms")
    if (not isinstance(auto, bool) or (times is not None and not TIMES_WIB.fullmatch(str(times)))
            or action not in ("restart", "evict") or (ms is not None and not whole(ms, 3_600_000))
            or not gb(details.get("memory_gb")) or not gb(details.get("memory_after_gb"))
            or not whole(waited, 1440) or (would is not None and not isinstance(would, bool))
            or not isinstance(reasons, list) or any(r not in POSTGRES_RESTART_REASONS for r in reasons)
            or (seconds is not None and not whole(seconds, 3600))
            or (ready is not None and not whole(ready, 599))):
        raise ValueError("invalid postgres restart detail")
    if (event in ("refused", "failed") and not reasons) or (event == "check" and would is None):
        raise ValueError("invalid postgres restart detail")
    if (event == "evicted" and action != "evict") or (action == "evict" and event in ("manual", "started", "success")):
        raise ValueError("invalid postgres restart detail")
    return PostgresRestart(execution_id, kind, event, details["mode"], auto, times,
                           details.get("memory_gb"), waited, would, tuple(reasons), seconds, ready,
                           details.get("memory_after_gb"), action, ms)


def build_postgres_restart_message(report: PostgresRestart) -> str:
    gb = lambda v: "tidak terbaca" if v is None else f"{v:.2f} GB"
    kind = POSTGRES_RESTART_KINDS[report.kind]
    why = "; ".join(POSTGRES_RESTART_REASONS[r] for r in report.reasons)
    if report.times_wib:                             # a report of the cron before EXEC-PG-EVICT
        auto = f"Restart otomatis {'ON' if report.auto else 'OFF'}, jam {report.times_wib.replace(',', ' dan ')} WIB."
    else:
        auto = (f"Buang cache otomatis {'ON' if report.auto else 'OFF'} (tiap 30 menit, menit :15 dan :45), "
                "tanpa restart.")
    wait = f" Sudah menunggu {report.waited_minutes} menit." if report.waited_minutes else ""
    if report.action == "evict":
        if report.event == "evicted":
            took = f" dalam {report.ms / 1000:.1f} detik" if report.ms is not None else ""
            return (f"🧹 Cache Postgres dibuang ({kind}), tanpa restart.\n"
                    f"Memori {gb(report.memory_gb)} → {gb(report.memory_after_gb)}{took}. Database tetap berjalan; "
                    f"data tidak tersentuh.{wait}\n{auto}")
        if report.event == "failed":
            return (f"❌ Buang cache Postgres gagal ({kind}): {why}.\n"
                    "Database tidak di-restart dan tidak tersentuh. Lihat log postgres-memory-cron.")
        if report.event == "refused":
            return (f"⚠️ Cache Postgres tidak dibuang ({kind}): {why}.{wait}\n"
                    "Database tidak disentuh. Pengecekan otomatis berikutnya pada menit :15 atau :45.\n" + auto)
        verdict = "akan dijalankan" if report.would_restart else f"tidak akan dijalankan ({why})"
        return (f"🧪 Uji buang cache Postgres ({kind}, mode check, tanpa tindakan): buang cache {verdict}.\n"
                f"Memori {gb(report.memory_gb)}.{wait}\n{auto}")
    if report.event == "manual":
        return (f"🔔 Permintaan restart Postgres diterima ({kind}).\n"
                f"Memori sekarang {gb(report.memory_gb)}. Pengaman dicek dulu: restart menunggu job yang sedang "
                f"berjalan selesai (paling lama 60 menit); hasilnya menyusul.\n{auto}")
    if report.event == "started":
        return (f"⏳ Restart Postgres dimulai ({kind}).\n"
                f"Memori sebelum restart {gb(report.memory_gb)}. Database mati sekitar 12 detik.{wait}")
    if report.event == "success":
        return (f"✅ Restart Postgres sukses ({kind}).\n"
                f"Database kembali dalam {report.seconds} detik, EDGE siap. Memori {gb(report.memory_gb)} → "
                f"{gb(report.memory_after_gb)}.\n{auto}")
    if report.event == "failed":
        return (f"❌ Restart Postgres bermasalah ({kind}): {why}.\n"
                "Cek Railway (Postgres dan edge-bff) sekarang; lihat log postgres-memory-cron.")
    if report.event == "refused":
        return (f"⚠️ Restart Postgres tidak dijalankan ({kind}): {why}.{wait}\n"
                "Database tidak disentuh. Tekan lagi sesudah job selesai atau di luar jam itu.\n" + auto)
    verdict = "akan dijalankan" if report.would_restart else f"tidak akan dijalankan ({why})"
    return (f"🧪 Uji restart Postgres ({kind}, mode check, tanpa restart): restart {verdict}.\n"
            f"Memori {gb(report.memory_gb)}.{wait}\n{auto}")


# Stage C2 (lens 2 F7): the date and a digest of the items, so a changed list the same day is sent and the same list once
BASIS_ID = re.compile(r"^broker-basis-(\d{4}-\d{2}-\d{2})(?:-[0-9a-f]{8})?$")
BASIS_TICKER = re.compile(r"^[A-Z0-9]{1,12}$")
BASIS_TYPES = {"STOCK_SPLIT": "stock split", "REVERSE_SPLIT": "reverse split", "BONUS_SHARE": "saham bonus",
               "RIGHT_ISSUE": "rights issue", "STOCK_DIVIDEND": "dividen saham"}
BASIS_STATUSES = {"terms", "same", "pending", "unresolved"}
BASIS_MAX_ITEMS = 30
INTRADAY_ORDER = ("5m", "15m", "1h", "4h")


@dataclass(frozen=True)
class BrokerBasisReport:
    execution_id: str
    date: str
    total: int
    items: tuple[tuple[str, str, str, str, str | None], ...]   # ticker, ex date, type, status, price
    # ERRORS M668: the open price breaks (price_scale_break): ticker, ratio, old through, first seen, ex date, type
    breaks: tuple[tuple[str, float, str, str, str | None, str | None], ...] = ()
    breaks_total: int = 0
    # ERRORS M1477: the intraday sessions unlike their daily candle: ticker, date, timeframes, scale or bars, daily / intraday
    intraday: tuple[tuple[str, str, tuple[str, ...], str, float], ...] = ()
    intraday_total: int = 0
    # ERRORS M1502: the daily candles that carry a corporate action twice: ticker, date, the factor the price is multiplied by
    daily: tuple[tuple[str, str, float], ...] = ()
    daily_total: int = 0


def parse_broker_basis(execution_id: str, details: object) -> BrokerBasisReport:
    """terminal-publisher's daily broker basis report, checked field by field; anything else is a ValueError (400)."""
    match = BASIS_ID.fullmatch(execution_id)
    base = {"date", "total", "items"}
    parts = [k for k in ("breaks", "intraday", "daily") if isinstance(details, dict) and k in details]
    if not match or not isinstance(details, dict) or set(details) != base | set(parts) | {f"{k}_total" for k in parts}:
        raise ValueError("invalid broker basis report")
    day, total, items = details["date"], details["total"], details["items"]
    breaks = parse_price_breaks(details) if "breaks" in details else ((), 0)
    intraday = parse_intraday_sessions(details) if "intraday" in details else ((), 0)
    daily = parse_daily_candles(details) if "daily" in details else ((), 0)
    least = 0 if breaks[1] or intraday[1] or daily[1] else 1      # a report of price breaks only lists no action (ERRORS M668)
    if day != match.group(1) or isinstance(total, bool) or not isinstance(total, int) or not least <= total <= 100_000:
        raise ValueError("invalid broker basis report")
    if not isinstance(items, list) or not min(total, 1) <= len(items) <= min(total, BASIS_MAX_ITEMS):
        raise ValueError("invalid broker basis items")
    out = []
    for item in items:
        if not isinstance(item, dict) or set(item) != {"ticker", "ex", "type", "status", "price"}:
            raise ValueError("invalid broker basis item")
        ticker, ex, typ, status, price = (item[k] for k in ("ticker", "ex", "type", "status", "price"))
        try:
            if not (isinstance(ex, str) and len(ex) == 10):
                raise ValueError
            date.fromisoformat(ex)
        except ValueError:
            raise ValueError("invalid broker basis item") from None
        if (not (isinstance(ticker, str) and BASIS_TICKER.fullmatch(ticker)) or typ not in BASIS_TYPES
                or status not in BASIS_STATUSES or price not in ("raw", "adjusted", None)
                or not (status in ("pending", "unresolved") or price == "raw")):
            raise ValueError("invalid broker basis item")
        out.append((ticker, ex, typ, status, price))
    return BrokerBasisReport(execution_id, day, total, tuple(out), *breaks, *intraday, *daily)


def _iso_day(value: object) -> bool:
    if not (isinstance(value, str) and len(value) == 10):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def parse_price_breaks(details: dict) -> tuple[tuple, int]:
    """ERRORS M668: the report's open price breaks, checked field by field: ticker, ratio (a number > 0 and != 1), the
    newest date on the old scale, the date first seen, and the action after them (ex date and type, both or neither)."""
    breaks, count = details["breaks"], details["breaks_total"]
    if isinstance(count, bool) or not isinstance(count, int) or not 1 <= count <= 100_000:
        raise ValueError("invalid price breaks")
    if not isinstance(breaks, list) or not 1 <= len(breaks) <= min(count, BASIS_MAX_ITEMS):
        raise ValueError("invalid price breaks")
    out = []
    for item in breaks:
        if not isinstance(item, dict) or set(item) != {"ticker", "ratio", "through", "since", "ex", "type"}:
            raise ValueError("invalid price break")
        ticker, ratio, through, since, ex, typ = (item[k] for k in ("ticker", "ratio", "through", "since", "ex", "type"))
        if (not (isinstance(ticker, str) and BASIS_TICKER.fullmatch(ticker)) or isinstance(ratio, bool)
                or not isinstance(ratio, (int, float)) or not math.isfinite(ratio) or ratio <= 0 or ratio == 1
                or not _iso_day(through) or not _iso_day(since) or (ex is None) != (typ is None)
                or not (ex is None or (_iso_day(ex) and typ in BASIS_TYPES))):
            raise ValueError("invalid price break")
        out.append((ticker, float(ratio), through, since, ex, typ))
    return tuple(out), count


def parse_intraday_sessions(details: dict) -> tuple[tuple, int]:
    """ERRORS M1477: the intraday sessions unlike their daily candle (another scale, or bars missing), checked field by field."""
    items, count = details["intraday"], details["intraday_total"]
    if (isinstance(count, bool) or not isinstance(count, int) or not 1 <= count <= 100_000
            or not isinstance(items, list) or not 1 <= len(items) <= min(count, BASIS_MAX_ITEMS)):
        raise ValueError("invalid intraday sessions")
    out = []
    for item in items:
        if not isinstance(item, dict) or set(item) != {"ticker", "date", "timeframes", "kind", "ratio"}:
            raise ValueError("invalid intraday session")
        ticker, day, tfs, kind, ratio = (item[k] for k in ("ticker", "date", "timeframes", "kind", "ratio"))
        if (not (isinstance(ticker, str) and BASIS_TICKER.fullmatch(ticker)) or not _iso_day(day)
                or not isinstance(tfs, list) or not tfs or not set(map(str, tfs)) <= set(INTRADAY_ORDER)
                or kind not in ("scale", "bars") or isinstance(ratio, bool)
                or not isinstance(ratio, (int, float)) or not math.isfinite(ratio) or ratio <= 0 or ratio == 1):
            raise ValueError("invalid intraday session")
        out.append((ticker, day, tuple(sorted(tfs, key=INTRADAY_ORDER.index)), kind, float(ratio)))
    return tuple(out), count


def parse_daily_candles(details: dict) -> tuple[tuple, int]:
    """ERRORS M1502: the daily candles adjusted twice, checked field by field."""
    items, count = details["daily"], details["daily_total"]
    if (isinstance(count, bool) or not isinstance(count, int) or not 1 <= count <= 100_000
            or not isinstance(items, list) or not 1 <= len(items) <= min(count, BASIS_MAX_ITEMS)):
        raise ValueError("invalid daily candles")
    out = []
    for item in items:
        if not isinstance(item, dict) or set(item) != {"ticker", "date", "factor"}:
            raise ValueError("invalid daily candle")
        ticker, day, factor = item["ticker"], item["date"], item["factor"]
        if (not (isinstance(ticker, str) and BASIS_TICKER.fullmatch(ticker)) or not _iso_day(day) or isinstance(factor, bool)
                or not isinstance(factor, (int, float)) or not math.isfinite(factor) or factor <= 0 or factor == 1):
            raise ValueError("invalid daily candle")
        out.append((ticker, day, float(factor)))
    return tuple(out), count


def pack_lines(lines: list[str], max_length: int = MAX_TELEGRAM_TEXT) -> list[str]:
    """Lines packed into messages of at most max_length characters, in order (a line longer than that is cut)."""
    out, cur = [], ""
    for line in (x[:max_length] for x in lines):
        if cur and len(cur) + 1 + len(line) > max_length:
            out.append(cur)
            cur = line
        else:
            cur = f"{cur}\n{line}" if cur else line
    return out + ([cur] if cur else [])


def build_broker_basis_messages(report: BrokerBasisReport, max_length: int = MAX_TELEGRAM_TEXT) -> list[str]:
    """Stage C2 (lens 2 F6): the report in as many messages as Telegram's limit needs (30 items reach about 5,500
    characters); the steps line closes the last one."""
    lines = build_broker_basis_message(report).split("\n")
    return pack_lines(lines, max_length)


def build_broker_basis_message(report: BrokerBasisReport) -> str:
    when = lambda d: datetime.strptime(d, "%Y-%m-%d").strftime("%d %b %Y")
    heads = ([f"{report.total} aksi korporasi perlu perhatian"] if report.total else []) + (
        [f"{report.breaks_total} patahan harga"] if report.breaks_total else []) + (
        [f"{report.daily_total} candle harian salah skala"] if report.daily_total else []) + (
        [f"{report.intraday_total} hari candle intraday tidak cocok"] if report.intraday_total else [])
    lines = [f"⚠️ Basis harga lawan data broker ({when(report.date)}): {'; '.join(heads)}"]
    for ticker, ex, typ, status, price in report.items:
        why = []
        if price == "raw":
            why.append("riwayat harga belum ditarik ulang sesudah aksi ini")
        if status == "pending":
            why.append("menunggu cukup hari bursa sesudah tanggal ex (dihitung ulang otomatis)")
        if status == "unresolved":
            why.append("selisih harga broker lawan harga tidak cocok dengan syarat aksi; cek datanya")
        lines.append(f"• {ticker} {BASIS_TYPES[typ]}, ex {when(ex)}: {'; '.join(why)}")
    if report.total > len(report.items):
        lines.append(f"… dan {report.total - len(report.items)} lainnya (log terminal-publisher, event broker_basis).")
    ratio = lambda r: f"{r:.4f}".rstrip("0").rstrip(".").replace(".", ",")
    if report.breaks:                                      # ERRORS M668: idx-price-cron's check against TradingView
        lines.append("Patahan harga: riwayat harga harian tersimpan beda skala dengan TradingView (perlu tarik ulang):")
        for ticker, r, through, since, ex, typ in report.breaks:
            after = f"; sesudah {BASIS_TYPES[typ]} ex {when(ex)}" if ex else ""
            lines.append(f"• {ticker}: harga sampai {when(through)} = TradingView × {ratio(r)}{after}; "
                         f"terlihat sejak {when(since)}")
        if report.breaks_total > len(report.breaks):
            lines.append(f"… dan {report.breaks_total - len(report.breaks)} patahan lainnya (tabel price_scale_break).")
    if report.daily:                                       # ERRORS M1502: terminal-publisher's check against the exchange's lots
        lines.append("Candle harian disesuaikan dua kali oleh TradingView (perbaikan: UPDATE_TABLE.md bagian C, langkah 1b):")
        for ticker, day, factor in report.daily:
            lines.append(f"• {ticker} {when(day)}: harga seharusnya × {ratio(factor)}")
        if report.daily_total > len(report.daily):
            lines.append(f"… dan {report.daily_total - len(report.daily)} candle lainnya (log terminal-publisher, event daily_scale).")
    if report.intraday:                                    # ERRORS M1477: terminal-publisher's check against the daily candle
        lines.append("Candle intraday tidak cocok dengan candle hariannya (beda skala: UPDATE_TABLE.md bagian C, langkah 2b):")
        for ticker, day, tfs, kind, r in report.intraday:
            why = (f"beda skala, harga harian = intraday × {ratio(r)}" if kind == "scale" else
                   f"sebagian candle hilang, penutupan harian = intraday × {ratio(r)}")
            lines.append(f"• {ticker} {when(day)} ({', '.join(tfs)}): {why}")
        if report.intraday_total > len(report.intraday):
            lines.append(f"… dan {report.intraday_total - len(report.intraday)} hari lainnya (log terminal-publisher, event intraday_scale).")
    lines.append("Langkah sesudah aksi korporasi: UPDATE_TABLE.md bagian C. Backtest mengosongkan nilai yang belum cocok.")
    return "\n".join(lines)


SUPPORT_ID = re.compile(r"^support-([1-9][0-9]{0,17})$")
SUPPORT_KINDS = {"bug": "Bug / ada yang tidak berfungsi", "question": "Pertanyaan", "account": "Akun atau masuk",
                 "billing": "Tagihan atau pembayaran", "feature": "Permintaan fitur", "data": "Data terlihat salah"}
SUPPORT_SITES = ("beta", "live")
SUPPORT_SUBJECT_CHARS = 120
SUPPORT_USERNAME = re.compile(r"^[a-z0-9_]{3,30}$")       # edge-bff's username rule (apps/edge-bff/app/accounts.py)
SUPPORT_PLAN = re.compile(r"^[a-z][a-z0-9_]{1,31}$")      # edge_bff.plans.plan_key's check (migration 20261117_003)
SUPPORT_LINK = re.compile(r"^https://[A-Za-z0-9.-]+(?::[0-9]{1,5})?/admin\?ticket=([1-9][0-9]{0,17})$")
SUPPORT_IMAGES = 3
# the hidden and control characters edge-bff refuses in a support text (apps/edge-bff/app/text_rules.py,
# hidden_character): by Unicode category, so a new one is covered without a list; the joiners some scripts and emoji need
# are kept
HIDDEN_CATEGORIES = frozenset({"Cc", "Cf", "Cs", "Zl", "Zp"})
JOINERS = frozenset({"\u200c", "\u200d"})


@dataclass(frozen=True)
class SupportNotice:
    execution_id: str
    ticket_id: int
    site: str
    kind: str
    subject: str
    sender: str
    plan: str
    images: int
    link: str


def has_hidden_character(text: str) -> bool:
    return any(ch not in JOINERS and unicodedata.category(ch) in HIDDEN_CATEGORIES for ch in text)


def parse_edge_support(execution_id: str, details: object) -> SupportNotice:
    """edge-bff's summary of one support message, checked field by field; anything else is a ValueError (400)."""
    match = SUPPORT_ID.fullmatch(execution_id)
    keys = {"ticket_id", "site", "kind", "subject", "sender", "plan", "images", "link"}
    if not match or not isinstance(details, dict) or set(details) != keys:
        raise ValueError("invalid support notice")
    ticket, site, kind, subject, sender, plan, images, link = (details[k] for k in (
        "ticket_id", "site", "kind", "subject", "sender", "plan", "images", "link"))
    if isinstance(ticket, bool) or not isinstance(ticket, int) or str(ticket) != match.group(1):
        raise ValueError("invalid support notice")
    if site not in SUPPORT_SITES or kind not in SUPPORT_KINDS:
        raise ValueError("invalid support notice")
    if (not isinstance(subject, str) or not 1 <= len(subject) <= SUPPORT_SUBJECT_CHARS or subject != subject.strip()
            or has_hidden_character(subject)):
        raise ValueError("invalid support subject")
    if not isinstance(sender, str) or not (sender == "" or SUPPORT_USERNAME.fullmatch(sender)):
        raise ValueError("invalid support sender")
    if not isinstance(plan, str) or not (plan == "" or SUPPORT_PLAN.fullmatch(plan)):
        raise ValueError("invalid support plan")
    if isinstance(images, bool) or not isinstance(images, int) or not 0 <= images <= SUPPORT_IMAGES:
        raise ValueError("invalid support images")
    linked = SUPPORT_LINK.fullmatch(link) if isinstance(link, str) else None
    if not isinstance(link, str) or not (link == "" or (linked and linked.group(1) == match.group(1))):
        raise ValueError("invalid support link")
    return SupportNotice(execution_id, ticket, site, kind, subject, sender, plan, images, link)


def build_support_message(notice: SupportNotice) -> str:
    who = notice.sender or "akun tanpa nama pengguna"
    if notice.plan:
        who += f" (paket {notice.plan})"
    if notice.images:
        who += f" · {notice.images} gambar"
    lines = [f"📮 Pesan support #{notice.ticket_id} (situs {notice.site})",
             f"Jenis: {SUPPORT_KINDS[notice.kind]}",
             f"Judul: {notice.subject}",
             f"Dari: {who}",
             "Isi lengkap" + (" dan gambarnya" if notice.images else "") + " ada di email admin"
             + (" dan di halaman admin:" if notice.link else "; balas email itu untuk menjawab pengirimnya.")]
    if notice.link:
        lines.append(notice.link)
    return "\n".join(lines)


ACCOUNT_ID = re.compile(r"^account-([1-9][0-9]{0,17})$")
ACCOUNT_KINDS = ("registration", "registration_digest")   # apps/edge-bff/app/notices.py KINDS
ACCOUNT_COUNT_MAX = 10_000_000


@dataclass(frozen=True)
class AccountNotice:
    execution_id: str
    notice_id: int
    site: str
    kind: str
    username: str
    date: str
    count: int
    total: int


def parse_edge_account(execution_id: str, details: object) -> AccountNotice:
    """edge-bff's summary of one notice about an account, checked field by field; anything else is a ValueError (400)."""
    match = ACCOUNT_ID.fullmatch(execution_id)
    keys = ("notice_id", "site", "kind", "username", "date", "count", "total")
    if not match or not isinstance(details, dict) or set(details) != set(keys):
        raise ValueError("invalid account notice")
    notice, site, kind, username, date, count, total = (details[k] for k in keys)
    if isinstance(notice, bool) or not isinstance(notice, int) or str(notice) != match.group(1):
        raise ValueError("invalid account notice")
    if site not in SUPPORT_SITES or kind not in ACCOUNT_KINDS:
        raise ValueError("invalid account notice")
    if not isinstance(username, str) or not (username == "" or SUPPORT_USERNAME.fullmatch(username)):
        raise ValueError("invalid account username")
    if kind == "registration_digest" and username:
        raise ValueError("invalid account username")
    if not isinstance(date, str) or not _iso_day(date):
        raise ValueError("invalid account date")
    for value in (count, total):
        if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= ACCOUNT_COUNT_MAX:
            raise ValueError("invalid account count")
    if count < 1 or (kind == "registration" and count != 1):
        raise ValueError("invalid account count")
    return AccountNotice(execution_id, notice, site, kind, username, date, count, total)


def build_account_message(notice: AccountNotice) -> str:
    if notice.kind == "registration":
        lines = [f"🆕 Akun baru terdaftar (situs {notice.site})",
                 f"Nama pengguna: {notice.username or 'belum ada'}",
                 f"Tanggal: {notice.date}",
                 f"Total akun aktif: {notice.total}",
                 "Nama, email dan telepon ada di email admin."]
    else:
        lines = [f"📊 Ringkasan pendaftaran {notice.date} (situs {notice.site})",
                 f"Akun baru hari itu: {notice.count}",
                 f"Total akun aktif: {notice.total}",
                 "Daftarnya ada di email admin."]
    return "\n".join(lines)


ALERT_HEALTH_ID = re.compile(r"^alert-worker-(beta|live)-(slow|live|stalled|down|stale|files|blind|restarts|normal)-(\d{4}-\d{2}-\d{2})-(\d{6})$")
# apps/edge-bff/app/alert_health.py EVENTS; stalled, down, stale and files since check round r2 (L-02 to L-05), blind and restarts since the audit of 2026-12-30 (ERRORS M1747)
ALERT_HEALTH_EVENTS = ("slow", "live", "stalled", "down", "stale", "files", "blind", "restarts", "normal")
ALERT_HEALTH_MINUTES_MAX = 10_000_000
ALERT_HEALTH_BUDGET_MS = (100, 300_000)                     # apps/alert-worker/src/config.ts ALERT_CYCLE_BUDGET_MS bounds
ALERT_HEALTH_COUNT_MAX = 10_000_000
ALERT_HEALTH_MS_MAX = 86_400_000                            # one reading longer than a day is not a reading


@dataclass(frozen=True)
class AlertWorkerHealth:
    execution_id: str
    site: str
    event: str
    at: datetime
    slow_cycles: int
    budget_ms: int | None
    last_ms: int | None
    alerts: int | None
    live_failing: bool
    live_since: datetime | None
    minutes: int | None = None          # how long a stalled, down, stale or files condition has lasted (r2)


def parse_alert_worker_health(execution_id: str, details: object) -> AlertWorkerHealth:
    """edge-bff's report of the alert worker's health (app/alert_health.py telegram_details), checked field by field;
    anything else is a ValueError (400). The id names the site, the event and the time (WIB) the details carry."""
    match = ALERT_HEALTH_ID.fullmatch(execution_id)
    keys = ("event", "site", "at", "slow_cycles", "budget_ms", "last_ms", "alerts", "live_failing", "live_since", "minutes")
    # a sender before check round r2 has no "minutes": read as None
    if isinstance(details, dict) and "minutes" not in details:
        details = {**details, "minutes": None}
    if not match or not isinstance(details, dict) or set(details) != set(keys):
        raise ValueError("invalid alert worker health")
    event, site, at, slow, budget, last, alerts, failing, since, minutes = (details[k] for k in keys)
    if site != match.group(1) or event != match.group(2):
        raise ValueError("invalid alert worker health")

    def moment(value: object) -> datetime:
        if not isinstance(value, str):
            raise ValueError("invalid alert worker health time")
        try:
            return datetime.strptime(value, "%Y-%m-%d %H:%M:%S").replace(tzinfo=JAKARTA_TZ)
        except ValueError:
            raise ValueError("invalid alert worker health time") from None

    when = moment(at)
    if when.date().isoformat() != match.group(3) or when.strftime("%H%M%S") != match.group(4):
        raise ValueError("invalid alert worker health time")
    live_since = None if since is None else moment(since)
    whole = lambda v, top: not isinstance(v, bool) and isinstance(v, int) and 0 <= v <= top
    maybe = lambda v, top: v is None or whole(v, top)
    if (not whole(slow, ALERT_HEALTH_COUNT_MAX) or not isinstance(failing, bool)
            or not (budget is None or (whole(budget, ALERT_HEALTH_BUDGET_MS[1]) and budget >= ALERT_HEALTH_BUDGET_MS[0]))
            or not maybe(last, ALERT_HEALTH_MS_MAX) or not maybe(alerts, ALERT_HEALTH_COUNT_MAX)
            or (live_since is not None and (not failing or live_since > when))
            or not maybe(minutes, ALERT_HEALTH_MINUTES_MAX)):
        raise ValueError("invalid alert worker health detail")
    # each event's own facts: over the budget with a reading to show; the live source failing; both clear
    if ((event == "slow" and not (slow >= 1 and budget is not None and last is not None and last > budget
                                  and alerts is not None))
            or (event == "live" and not failing) or (event == "normal" and (failing or slow != 0))
            or (event in ("blind", "restarts") and not (isinstance(alerts, int) and alerts >= 1))
            or (event in ("stalled", "down", "stale", "files", "blind", "restarts") and not (isinstance(minutes, int) and minutes >= 1))):
        raise ValueError("invalid alert worker health detail")
    return AlertWorkerHealth(execution_id, site, event, when, slow, budget, last, alerts, failing, live_since, minutes)


def _seconds_id(ms: int) -> str:
    """Milliseconds as seconds, Indonesian writing, one decimal at most: 6234 -> '6,2', 5000 -> '5'."""
    text = f"{ms / 1000:.1f}"
    return (text[:-2] if text.endswith(".0") else text).replace(".", ",")


def _count_id(n: int) -> str:
    """A count, Indonesian writing: 10000 -> '10.000'."""
    return f"{n:,}".replace(",", ".")


def build_alert_worker_health_message(health: AlertWorkerHealth) -> str:
    where = f"Dicek oleh EDGE situs {health.site}, {health.at.strftime('%a %d %b %Y %H:%M')} WIB."
    if health.event == "slow":
        return (f"⚠️ Alert worker lambat: {health.slow_cycles} putaran berturut-turut di atas "
                f"{_seconds_id(health.budget_ms)} dtk (terakhir {_seconds_id(health.last_ms)} dtk, "
                f"{_count_id(health.alerts)} alert)\n"
                f"Alert tetap dibaca, tetapi bisa berbunyi terlambat. {where} "
                "Lihat log layanan alert-worker di Railway (alert_cycle_over_budget).")
    if health.event == "live":
        if health.live_since is None:
            head = "⚠️ Sumber harga live tidak terbaca sejak alert worker mulai"
        else:
            clock = health.live_since.strftime("%H:%M" if health.live_since.date() == health.at.date() else "%d %b %H:%M")
            minutes = max(1, round((health.at - health.live_since).total_seconds() / 60))
            span = f"{minutes} menit" if minutes < 120 else f"{round(minutes / 60)} jam"
            head = f"⚠️ Sumber harga live tidak terbaca sejak {clock} WIB (sekitar {span})"
        return (f"{head}\nSampai terbaca lagi, alert hanya membaca bar yang sudah terbit (tanpa bar live dari Redis). "
                f"{where} Lihat log layanan alert-worker (alert_live_unreadable) dan idx-redis-worker di Railway.")
    span = (lambda m: f"{m} menit" if m < 120 else f"{round(m / 60)} jam")(health.minutes or 1)
    if health.event == "stalled":
        return (f"⚠️ Alert worker macet: tidak ada putaran baca yang selesai selama {span}\n"
                "Selama itu tidak ada alert yang dibaca. Bila macet sampai 10 menit, worker berhenti sendiri dan dijalankan "
                f"lagi oleh Railway, lalu bar yang terlewat dibaca menyusul. {where} Lihat log layanan alert-worker di Railway "
                "(alert_cycle_stuck).")
    if health.event == "down":
        return (f"🔴 Alert worker tidak bisa dihubungi sejak sekitar {span}\n"
                f"Selama itu tidak ada alert yang dibaca. {where} Lihat status dan log layanan alert-worker di Railway.")
    if health.event == "stale":
        return (f"⚠️ Harga live berhenti diperbarui: bar live terbaru sudah {span} lalu, di jam bursa\n"
                "Alert harga membaca harga yang tidak bergerak sampai harga live masuk lagi. "
                f"{where} Lihat layanan idx-redis-worker di Railway.")
    if health.event == "files":
        return (f"⚠️ Data terbit (terminal-api) tidak terbaca sejak sekitar {span}\n"
                "Alert membaca data terakhir yang tersimpan; bar dan data broker baru belum masuk. "
                f"{where} Lihat log layanan alert-worker (alert_files_unreadable) dan terminal-api di Railway.")
    if health.event == "blind":
        return (f"⚠️ {_count_id(health.alerts or 0)} alert tidak sedang dibaca sejak sekitar {span}\n"
                "Harganya tidak ada, berhenti, atau datanya tidak terbaca (saham atau koin). Alert itu tidak akan berbunyi sampai pulih. "
                f"{where} Sebab tiap alert ada di /health layanan alert-worker (blind) dan di halaman Alerts.")
    if health.event == "restarts":
        return (f"🔴 Alert worker mati dan menyala lagi {_count_id(health.alerts or 0)} kali dalam {span}\n"
                f"Di antaranya alert hanya terbaca sebentar atau tidak sama sekali. {where} Lihat log dan memori layanan alert-worker di Railway.")
    line = "Sumber harga live tidak bermasalah."
    if health.last_ms is not None:
        inside = ([f"anggaran {_seconds_id(health.budget_ms)} dtk"] if health.budget_ms is not None else []) + (
            [f"{_count_id(health.alerts)} alert"] if health.alerts is not None else [])
        line = (f"Putaran terakhir {_seconds_id(health.last_ms)} dtk" + (f" ({', '.join(inside)})" if inside else "")
                + "; sumber harga live tidak bermasalah.")
    return f"✅ Alert worker normal lagi\n{line} {where}"


SCREENER_TABLE_ID = re.compile(r"^screener-table-(beta|live)-(failing|down|late|old|normal)-(\d{4}-\d{2}-\d{2})-(\d{6})$")
SCREENER_TABLE_EVENTS = ("failing", "down", "late", "old", "normal")       # apps/edge-bff/app/table_health.py EVENTS
# what the service may say is not there (its MISSING), in words, with the lines of its log that say why
SCREENER_TABLE_MISSING = {"sums": ("jumlah beli-jual broker antara dua tanggal tidak ada atau tertinggal", "FLOWS_FAILED, FLOWS_UNREADABLE"),
                          "prices": ("harga harian sejak 2018 tidak ada atau tertinggal, jadi pertanyaan hari lampau dan uji masa lalu belum bisa dijawab", "PRICES_FAILED, PRICES_UNREADABLE"),
                          "files": ("sebagian file data terbit tidak terbaca sesudah dicoba berulang kali, jadi sebagian angka kosong", "file_left_out")}
SCREENER_TABLE_MAX = 10_000_000


@dataclass(frozen=True)
class ScreenerTableHealth:
    execution_id: str
    site: str
    event: str
    at: datetime
    table_day: date | None              # the day of the prices the Screener shows now
    failures: int                       # rounds failed in a row
    behind_minutes: int                 # how long a newer publication has been waiting
    unread_minutes: int                 # since when the publication cannot be read
    minutes: int | None                 # how long the service itself has not answered
    missing: tuple = ()                 # of SCREENER_TABLE_MISSING


def parse_screener_table_health(execution_id: str, details: object) -> ScreenerTableHealth:
    """edge-bff's report of the new Screener's calculation (app/table_health.py details), checked field by field; anything
    else is a ValueError (400). The id names the site, the event and the time (WIB) the details carry."""
    match = SCREENER_TABLE_ID.fullmatch(execution_id)
    keys = ("event", "site", "at", "table_day", "failures", "behind_minutes", "unread_minutes", "minutes")
    missing = details.get("missing", []) if isinstance(details, dict) else None       # sent only where there is something
    if not match or not isinstance(details, dict) or set(details) - {"missing"} != set(keys):
        raise ValueError("invalid screener table health")
    if not isinstance(missing, list) or any(not isinstance(m, str) or m not in SCREENER_TABLE_MISSING for m in missing):
        raise ValueError("invalid screener table health detail")
    event, site, at, day, failures, behind, unread, minutes = (details[k] for k in keys)
    if (site, event) != match.group(1, 2) or not isinstance(at, str) or at != f"{match.group(3)} {match.group(4)[:2]}:{match.group(4)[2:4]}:{match.group(4)[4:]}":
        raise ValueError("invalid screener table health")
    try:
        when = datetime.strptime(at, "%Y-%m-%d %H:%M:%S").replace(tzinfo=JAKARTA_TZ)
        table_day = None if day is None else date.fromisoformat(day)
    except (TypeError, ValueError):
        raise ValueError("invalid screener table health time") from None
    whole = lambda v: not isinstance(v, bool) and isinstance(v, int) and 0 <= v <= SCREENER_TABLE_MAX
    if not (whole(failures) and whole(behind) and whole(unread) and (minutes is None or whole(minutes))) or (event == "down") != (minutes is not None):
        raise ValueError("invalid screener table health detail")
    return ScreenerTableHealth(execution_id, site, event, when, table_day, failures, behind, unread, minutes, tuple(missing))


def build_screener_table_message(health: ScreenerTableHealth) -> str:
    span = lambda m: f"{m} menit" if m < 120 else f"{round(m / 60)} jam"
    engine = "screener-table-beta" if health.site == "beta" else "screener-table"
    where = f"Mesin untuk situs {health.site}, dicek {health.at.strftime('%a %d %b %Y %H:%M')} WIB."
    shown = f"Screener baru sekarang memakai data {health.table_day.strftime('%a %d %b %Y')}." if health.table_day else "Screener baru belum punya data."
    if health.event == "down":
        return (f"🔴 Layanan Screener baru tidak menjawab sejak sekitar {span(health.minutes)}\n"
                f"Selama itu halaman Screener baru tidak bisa dipakai. {where} Lihat status dan log layanan {engine} di Railway.")
    if health.event == "late":
        return (f"⚠️ Harga saham hari ini belum masuk ({health.at.strftime('%a %d %b %Y')})\n"
                f"Bursa buka hari ini, tetapi sampai {health.at.strftime('%H:%M')} WIB harga hari ini belum dipakai. {shown} "
                "Lihat pesan harian harga saham (idx-price-cron) dan status terminal-publisher: salah satunya belum selesai atau gagal. Pesan ini dikirim sekali untuk satu hari.")
    if health.event == "old":
        return (f"⚠️ Harga saham sudah {(health.at.date() - health.table_day).days} hari tidak bertambah\n"
                f"{shown} Harga langsung juga tidak punya hari yang lebih baru. Kalau bursa memang libur panjang, abaikan pesan ini. "
                "Kalau tidak, lihat idx-price-cron, terminal-publisher, dan pembaca harga langsung (Redis). Pesan ini dikirim sekali.")
    if health.event == "normal":
        return f"✅ Hitungan Screener baru normal lagi\n{shown} {where}"
    why = ([f"{health.failures} hitungan gagal berturut-turut"] if health.failures else []) + (
        [f"data terbit yang lebih baru sudah menunggu {span(health.behind_minutes)}"] if health.behind_minutes else []) + (
        [f"data terbit tidak terbaca sejak {span(health.unread_minutes)}"] if health.unread_minutes >= 15 else []) + [SCREENER_TABLE_MISSING[m][0] for m in health.missing]
    logs = ", ".join((["ROUND_FAILED, state_unavailable"] if health.failures or health.behind_minutes or health.unread_minutes >= 15 or not health.missing else []) + [SCREENER_TABLE_MISSING[m][1] for m in health.missing])
    return (f"⚠️ Hitungan Screener baru bermasalah: {'; '.join(why) or 'layanannya melapor tidak sehat'}\n"
            f"{shown} Halaman tetap bisa dipakai dengan data itu, dan layanan mencoba lagi sendiri. {where} "
            f"Lihat log layanan {engine} di Railway ({logs}).")


LOADER_NAME = re.compile(r"^[a-z][a-z0-9-]{0,63}$")


ASSET_DAILY_ID = re.compile(r"^asset-daily-\d{8}T\d{6}$")
ASSET_ID = re.compile(r"^[A-Z0-9_]{1,20}:\S{1,40}$")
ASSET_VENUE = re.compile(r"^[A-Z0-9]{2,20}$")
ASSET_PAIR = re.compile(r"^[A-Z0-9]{2,20}:\S{1,40}$")
ASSET_COUNTS = ("assets", "updated", "new_bars", "revised", "waiting", "seconds")
ASSET_LISTS = ("failed", "holes", "held", "down")
ASSET_MOVES = {"moved": "pindah", "came_back": "tidak jadi pindah: bursa lama kembali berdagang",
               "gap_too_large": "tidak dipindah: harganya berbeda lebih dari 50 %",
               "no_common_day": "tidak dipindah: tidak ada hari yang sama untuk membandingkan harga"}
ASSET_LIST_MAX, ASSET_ASK_MAX = 20, 10


@dataclass(frozen=True)
class AssetDaily:
    execution_id: str
    day: date
    counts: dict
    lists: dict
    moved: tuple
    silent: tuple


def parse_asset_daily(execution_id: str, details: object) -> AssetDaily:
    """asset-price-cron's daily report, checked field by field; anything else is a ValueError (400)."""
    bad = ValueError("invalid asset daily report")
    if (not ASSET_DAILY_ID.fullmatch(execution_id) or not isinstance(details, dict)
            or set(details) != {"day", "moved", "silent", *ASSET_COUNTS, *ASSET_LISTS} or not _iso_day(details["day"])):
        raise bad
    whole = lambda v, top=10 ** 9: not isinstance(v, bool) and isinstance(v, int) and 0 <= v <= top
    number = lambda v: not isinstance(v, bool) and isinstance(v, (int, float)) and 0 <= v < 1e15
    named = lambda v, shape: isinstance(v, str) and bool(shape.fullmatch(v)) and not has_hidden_character(v)
    if not all(whole(details[k]) for k in ASSET_COUNTS):
        raise bad
    for key in ASSET_LISTS:
        v = details[key]
        if (not isinstance(v, dict) or set(v) != {"n", "names"} or not whole(v["n"]) or not isinstance(v["names"], list)
                or len(v["names"]) > min(v["n"], ASSET_LIST_MAX)
                or not all(named(x, ASSET_VENUE if key == "down" else ASSET_ID) for x in v["names"])):
            raise bad
    if not isinstance(details["moved"], list) or not isinstance(details["silent"], list):
        raise bad
    if len(details["moved"]) > ASSET_LIST_MAX or len(details["silent"]) > ASSET_ASK_MAX:
        raise bad
    for m in details["moved"]:
        if (not isinstance(m, dict) or set(m) != {"asset", "from", "to", "result"} or not named(m["asset"], ASSET_ID)
                or not named(m["from"], ASSET_PAIR) or not named(m["to"], ASSET_PAIR) or m["result"] not in ASSET_MOVES):
            raise bad
    for q in details["silent"]:
        if (not isinstance(q, dict) or set(q) != {"id", "asset", "venue", "last", "days", "longest", "active", "total", "candidate"}
                or not all(whole(q[k]) for k in ("id", "days", "longest", "active", "total"))
                or not named(q["asset"], ASSET_ID) or not named(q["venue"], ASSET_VENUE) or not _iso_day(q["last"])):
            raise bad
        c = q["candidate"]
        if c is not None and (not isinstance(c, dict) or set(c) != {"venue", "close", "value", "gap_pct"} or not named(c["venue"], ASSET_VENUE)
                              or not number(c["close"]) or not number(c["value"]) or not (c["gap_pct"] is None or number(c["gap_pct"]))):
            raise bad
    return AssetDaily(execution_id, date.fromisoformat(details["day"]), {k: details[k] for k in ASSET_COUNTS},
                      {k: details[k] for k in ASSET_LISTS}, tuple(details["moved"]), tuple(details["silent"]))


def build_asset_daily_message(r: AssetDaily) -> str:
    number = lambda n: f"{n:,}".replace(",", ".")
    decimal = lambda v: f"{v:.6g}".replace(".", ",")
    short = lambda a: a.split(":", 1)[1]
    names = lambda v: ", ".join(short(x) if ":" in x else x for x in v["names"]) + (f" dan {v['n'] - len(v['names'])} lainnya" if v["n"] > len(v["names"]) else "")
    c, lists = r.counts, r.lists
    trouble = any(lists[k]["n"] for k in ASSET_LISTS)
    lines = [f"{'⚠️' if trouble else '✅'} Harga crypto {r.day.isoformat()} (hari UTC)",
             f"{number(c['updated'])} dari {number(c['assets'])} koin punya data hari itu; {number(c['new_bars'])} candle baru tersimpan "
             f"dalam {max(1, round(c['seconds'] / 60))} menit."]
    if lists["down"]["n"]:
        lines.append(f"Bursa tanpa data untuk sebagian besar koinnya: {names(lists['down'])}. Koin di sana tidak ditanyakan.")
    if lists["failed"]["n"]:
        lines.append(f"Gagal ditarik ({lists['failed']['n']}), dicoba lagi besok dan harinya terisi sendiri: {names(lists['failed'])}.")
    if lists["held"]["n"]:
        lines.append(f"Ditahan ({lists['held']['n']}), skala harga berubah lebih dari 3 kali, tidak ada yang ditulis: {names(lists['held'])}. Perlu dicek.")
    if lists["holes"]["n"]:
        lines.append(f"Ada data yang tidak bisa ditarik lagi dari sumber ({lists['holes']['n']}): {names(lists['holes'])}.")
    for m in r.moved:
        lines.append(f"{short(m['asset'])}: {ASSET_MOVES[m['result']]} ({m['from'].split(':')[0]} → {m['to'].split(':')[0]}).")
    if r.silent:
        lines.append("\nKoin yang tidak diperdagangkan 3 hari penuh atau lebih:")
        for q in r.silent:
            text = (f"• {short(q['asset'])} di {q['venue']}: diam {q['days']} hari, terakhir {q['last']} (sebelumnya paling lama "
                    f"{q['longest']} hari). {q['active']} dari {q['total']} koin di {q['venue']} masih berdagang.")
            k = q["candidate"]
            if k is None:
                text += " Tidak ada bursa pengganti yang aktif, jadi tidak ada yang perlu dipilih."
            else:
                gap = "tidak bisa dibandingkan" if k["gap_pct"] is None else f"beda {decimal(round(k['gap_pct'], 2))} %"
                text += f" Pengganti: {k['venue']}, harga {decimal(k['close'])} ({gap}), transaksi sekitar ${number(round(k['value']))} per hari."
            lines.append(text)
    if c["waiting"]:
        lines.append(f"\n{c['waiting']} koin dari hari sebelumnya masih menunggu keputusan Anda.")
    return "\n".join(lines)


def asset_daily_markup(r: AssetDaily) -> dict | None:
    rows = [[{"text": f"Pindah {q['asset'].split(':', 1)[1]} ke {q['candidate']['venue']}", "callback_data": f"asset:move:{q['id']}"},
             {"text": f"Biarkan {q['asset'].split(':', 1)[1]}", "callback_data": f"asset:keep:{q['id']}"}] for q in r.silent if q["candidate"]]
    return {"inline_keyboard": rows} if rows else None


ASSET_LIVE_ID = re.compile(r"^asset-redis-(silent|resumed|check)-\d{8}T\d{6}$")
ASSET_LIVE_AT = re.compile(r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$")
ASSET_LIVE_COUNTS = ("silent_s", "sockets_open", "sockets_planned", "reconnects")
ASSET_CHECK_KINDS = {"differing": "harga berbeda", "missing_in_redis": "tidak ada di Redis", "missing_in_postgres": "tidak ada di database",
                     "not_closed": "belum ditutup di Redis"}
ASSET_CHECK_COUNTS = (*ASSET_CHECK_KINDS, "volume_only", "bars", "assets")
ASSET_TIMEFRAMES = ("5m", "15m", "30m", "1h", "4h", "1D")


@dataclass(frozen=True)
class AssetLive:
    execution_id: str
    details: dict


def parse_asset_live(execution_id: str, details: object) -> AssetLive:
    """asset-redis-worker's notice (silence, its end, or a daily check that found something), checked field by field."""
    bad = ValueError("invalid asset live report")
    name = ASSET_LIVE_ID.fullmatch(execution_id)
    if not name or not isinstance(details, dict) or details.get("event") != name[1]:
        raise bad
    whole = lambda v: not isinstance(v, bool) and isinstance(v, int) and 0 <= v <= 10 ** 9
    if name[1] != "check":
        if (set(details) != {"event", "at", "venue", *ASSET_LIVE_COUNTS} or not all(whole(details[k]) for k in ASSET_LIVE_COUNTS)
                or not isinstance(details["at"], str) or not ASSET_LIVE_AT.fullmatch(details["at"])
                or not (details["venue"] is None or isinstance(details["venue"], str) and ASSET_VENUE.fullmatch(details["venue"]))):
            raise bad
        return AssetLive(execution_id, details)
    if (set(details) != {"event", "day", "error", "examples", *ASSET_CHECK_COUNTS} or not all(whole(details[k]) for k in ASSET_CHECK_COUNTS)
            or not _iso_day(details["day"]) or not isinstance(details["examples"], list) or len(details["examples"]) > 10
            or not (details["error"] is None or isinstance(details["error"], str) and re.fullmatch(r"[A-Za-z]{1,60}", details["error"]))):
        raise bad
    for x in details["examples"]:
        if (not isinstance(x, dict) or set(x) != {"asset", "tf", "kind"} or not isinstance(x["asset"], str) or not ASSET_ID.fullmatch(x["asset"])
                or has_hidden_character(x["asset"]) or x["tf"] not in ASSET_TIMEFRAMES or x["kind"] not in ASSET_CHECK_KINDS):
            raise bad
    return AssetLive(execution_id, details)


def build_asset_live_message(r: AssetLive) -> str:
    number = lambda n: f"{n:,}".replace(",", ".")
    d = r.details
    if d["event"] == "check":
        if d["error"]:
            return f"⚠️ Cek harga live crypto {d['day']} gagal dijalankan ({d['error']}). Harga live tetap berjalan; dicoba lagi besok."
        lines = [f"⚠️ Harga live crypto {d['day']} (hari UTC) tidak sama dengan database",
                 f"Dari {number(d['bars'])} candle ({number(d['assets'])} koin): " +
                 ", ".join(f"{number(d[k])} {text}" for k, text in ASSET_CHECK_KINDS.items() if d[k]) + "."]
        if d["examples"]:
            lines.append("Contoh: " + ", ".join(f"{x['asset'].split(':', 1)[1]} {x['tf']} ({ASSET_CHECK_KINDS[x['kind']]})" for x in d["examples"]) + ".")
        return "\n".join(lines + ["Database tidak diubah. Perlu dicek."])
    where = f"di {d['venue']}" if d["venue"] else "untuk semua koin"
    length = f"{d['silent_s']} detik" if d["silent_s"] < 120 else f"{round(d['silent_s'] / 60)} menit"
    if d["event"] == "resumed":
        return f"✅ Harga live crypto {where} masuk lagi ({d['at']} WIB), setelah berhenti {length}. Candle yang terlewat diisi otomatis."
    return (f"⚠️ Harga live crypto {where} berhenti masuk ({d['at']} WIB)\nSudah {length} tanpa data baru. Sambungan terbuka: "
            f"{d['sockets_open']} dari {d['sockets_planned']}. Worker terus mencoba; Anda dikabari saat datanya masuk lagi.")


ASSET_DERIVATIVES_ID = re.compile(r"^asset-derivatives-(binance|readings|database|service)-(silent|resumed)-\d{8}T\d{6}$")
# what stopped, and what goes on meanwhile
ASSET_DERIVATIVES_WHAT = {
    "binance": ("Data futures dari Binance (HAKA/HAKI, likuidasi, funding)", "Candle yang terlewat diisi otomatis; HAKA/HAKI-nya baru lengkap dari arsip Binance besok."),
    "readings": ("Open interest dan long/short dari TradingView", "Data dari Binance tetap berjalan; angka yang terlewat diisi otomatis."),
    "database": ("Penyimpanan data futures ke database", "Data ditahan di memori sampai 8 jam dan ditulis begitu database bisa dipakai."),
    "service": ("Layanan data futures (asset-derivative-feed)", "Tidak ada tanda hidup di Redis. Data sampai 5 hari ke belakang diisi otomatis saat layanan jalan lagi."),
}


@dataclass(frozen=True)
class AssetDerivatives:
    execution_id: str
    details: dict


def parse_asset_derivatives(execution_id: str, details: object) -> AssetDerivatives:
    """The live derivatives stopped or came back: one fixed shape, checked field by field."""
    name = ASSET_DERIVATIVES_ID.fullmatch(execution_id)
    if (not name or not isinstance(details, dict) or set(details) != {"event", "what", "at", "silent_s"} or (details["what"], details["event"]) != name.groups()
            or type(details["silent_s"]) is not int or not 0 <= details["silent_s"] <= 10 ** 9 or not isinstance(details["at"], str) or not ASSET_LIVE_AT.fullmatch(details["at"])):
        raise ValueError("invalid asset derivatives report")
    return AssetDerivatives(execution_id, details)


def build_asset_derivatives_message(r: AssetDerivatives) -> str:
    d, (what, meanwhile) = r.details, ASSET_DERIVATIVES_WHAT[r.details["what"]]
    length = f"{d['silent_s']} detik" if d["silent_s"] < 120 else f"{round(d['silent_s'] / 60)} menit"
    if d["event"] == "resumed":
        return f"✅ {what} berjalan lagi ({d['at']} WIB), setelah berhenti {length}."
    return f"⚠️ {what} berhenti ({d['at']} WIB)\nSudah {length} tanpa data baru. {meanwhile} Anda dikabari saat berjalan lagi."


ASSET_PUBLISH_ID = re.compile(r"^asset-publish-(failed|late|recovered|prices_late|prices_back)-\d{8}T\d{6}$")
ASSET_PUBLISH_FIELDS = {"failed": {"event", "since", "error", "runs"}, "late": {"event", "since", "hours"}, "recovered": {"event", "since", "after"},
                        "prices_late": {"event", "day", "there", "of"}, "prices_back": {"event", "day", "there", "of"}}      # UD964: yesterday's daily candles by 09:00 WIB
ASSET_PUBLISH_AFTER = {"failed": "gagal", "late": "tertinggal"}


@dataclass(frozen=True)
class AssetPublish:
    execution_id: str
    details: dict


def parse_asset_publish(execution_id: str, details: object) -> AssetPublish:
    """asset-publisher's notice of its hourly run (EXEC-CRYPTO-PAGES, UD706): it failed, no run ended for hours, or it runs again.
    One fixed shape per event; `since` is a WIB minute, `error` an exception's class name, never its text."""
    bad = ValueError("invalid asset publish report")
    name = ASSET_PUBLISH_ID.fullmatch(execution_id)
    if not name or not isinstance(details, dict) or details.get("event") != name[1] or set(details) != ASSET_PUBLISH_FIELDS[name[1]]:
        raise bad
    whole = lambda v: not isinstance(v, bool) and isinstance(v, int) and 0 <= v <= 10 ** 6
    if name[1].startswith("prices"):
        if not (isinstance(details["day"], str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", details["day"]) and whole(details["there"]) and whole(details["of"]) and details["there"] <= details["of"]):
            raise bad
        date.fromisoformat(details["day"])
        return AssetPublish(execution_id, details)
    if not isinstance(details["since"], str) or not ASSET_LIVE_AT.fullmatch(details["since"]):
        raise bad
    if name[1] == "failed" and not (isinstance(details["error"], str) and re.fullmatch(r"[A-Za-z]{1,60}", details["error"]) and whole(details["runs"]) and details["runs"] >= 1):
        raise bad
    if name[1] == "late" and not (whole(details["hours"]) and details["hours"] >= 1):
        raise bad
    if name[1] == "recovered" and details["after"] not in ASSET_PUBLISH_AFTER:
        raise bad
    return AssetPublish(execution_id, details)


def build_asset_publish_message(r: AssetPublish) -> str:
    d = r.details
    if d["event"] == "failed":
        again = "" if d["runs"] == 1 else f" Sudah {d['runs']} kali berturut-turut."
        return (f"⚠️ Publikasi file crypto gagal ({d['error']})\nGagal sejak {d['since']} WIB.{again} Halaman tetap memakai file terakhir; "
                "job mencoba lagi tiap jam, dan Anda dikabari saat berjalan lagi.")
    if d["event"] == "late":
        return (f"⚠️ Publikasi file crypto tertinggal\nJalan terakhir yang selesai: {d['since']} WIB, {d['hours']} jam lalu (seharusnya tiap jam). "
                "Jalan ini sedang mencoba lagi; Anda dikabari saat selesai.")
    if d["event"].startswith("prices"):
        day, much = f"{date.fromisoformat(d['day']):%d/%m/%Y}", f"{d['there']} dari {d['of']} koin"
        if d["event"] == "prices_back":
            return f"✅ Harga harian koin {day} sudah masuk ({much})."
        return (f"⚠️ Harga harian koin {day} belum masuk\nBaru ada untuk {much}, seharusnya lengkap sebelum 09:00 WIB. Pengambilan harga harian (asset-price-cron) mungkin tidak "
                "berjalan atau berhenti di tengah. Grafik harian berhenti di hari sebelumnya; Anda dikabari saat sudah masuk.")
    return f"✅ Publikasi file crypto berjalan lagi, setelah {ASSET_PUBLISH_AFTER[d['after']]} sejak {d['since']} WIB."


def parse_publish_request(execution_id: str, details: object) -> tuple[str, int]:
    """Terminal_Publish_Request: (loader, changed) in a fixed shape; anything else is a ValueError (400)."""
    if not isinstance(details, dict) or set(details) != {"loader", "changed"}:
        raise ValueError("invalid publish request")
    loader, changed = details.get("loader"), details.get("changed")
    if not (isinstance(loader, str) and LOADER_NAME.fullmatch(loader)) or isinstance(changed, bool) or \
            not isinstance(changed, int) or not 0 <= changed <= 1_000_000_000:
        raise ValueError("invalid publish request detail")
    return loader, changed


def publish_changed(connection: psycopg.Connection, source_table: str, execution_id: str, summary) -> tuple[int, str | None]:
    """How much a finished loader run changed, and its run type, from the facts the monitor already reads: a price run's
    updated symbols, a fixed-income run's changed series (its own column; a recovery that changed nothing is 0), a
    broker round's rows (a round that did not fail counts at least 1: its events may have changed)."""
    if source_table == "Monitoring_Fixed_Income":
        with connection.cursor() as cursor:
            cursor.execute('SELECT changed_series FROM public."Monitoring_Fixed_Income" WHERE execution_id=%s::uuid',
                           (execution_id,))
            row = cursor.fetchone()
        return int((row or [0])[0] or 0), summary.run_type
    if source_table == "Monitoring_Price_ALL":
        return int(summary.updated_symbols or 0), summary.run_type
    if source_table == STOCKBIT_SOURCE:
        if summary.status == "FAILED":
            return 0, None
        return max(1, int(summary.broker_rows or 0)), None
    return 0, None


def press_run_now(token: str, service_instance_id: str, *, opener=urlopen) -> bool:
    """Railway Run Now of terminal-publisher's cron service (the mutation telegram-trigger uses)."""
    payload = json.dumps({"query": RUN_NOW_MUTATION, "variables": {"input": {"serviceInstanceId": service_instance_id}}}).encode()
    request = Request(RAILWAY_API_URL, data=payload, method="POST",
                      headers={"Content-Type": "application/json", "Project-Access-Token": token,
                               "User-Agent": "Saniti-Telegram-Monitor/1.0"})
    with opener(request, timeout=20) as response:
        result = json.loads(response.read().decode("utf-8"))
    if result.get("errors"):
        raise RuntimeError("Railway API refused the Run Now request")
    return bool(result.get("data", {}).get("deploymentInstanceExecutionCreate"))


def fetch_broker_freshness(connection: psycopg.Connection, execution_id: str) -> BrokerFreshnessSummary:
    """The broker data (Feature 05, what the terminal publishes) against the final daily prices: how many price sessions
    have no broker data yet."""
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT b.through, p.through,
                      (SELECT count(DISTINCT date) FROM public."Price_Stock_Indonesia_IDX"
                        WHERE timeframe = 'Daily' AND is_final AND date > b.through)
               FROM (SELECT max(trade_date) AS through FROM public."Feature_05_Foreign_Domestic_Broker_Detail") b,
                    (SELECT max(date) AS through FROM public."Price_Stock_Indonesia_IDX"
                      WHERE timeframe = 'Daily' AND is_final) p"""
        )
        broker, price, behind = cursor.fetchone()
    return BrokerFreshnessSummary(execution_id, broker, price, int(behind or 0))


def build_freshness_message(summary: BrokerFreshnessSummary) -> str:
    day = lambda d: d.strftime("%a %d %b %Y") if d else "-"
    return (f"⚠️ Terminal: data broker tertinggal {summary.behind_sessions} sesi dari harga\n"
            f"Broker sampai {day(summary.broker_through)} • harga sampai {day(summary.price_through)}\n"
            "Flow dan Broker activity menandai sesi itu \"No broker data yet\". Untuk memuat: pasang token Stockbit "
            "baru di service stockbit-updater (UPDATE_TABLE.md bagian 0).")


STOCK_LIST_CHANGES_SHOWN = 8


def stock_list_lines(result: dict) -> list[str]:
    """EXEC-STOCK-CATALOG: the indices and groups of the round (decision D2: a failure is a warning, the round stands)."""
    if not result:
        return []
    if result.get("status") == "FAILED":
        return ["⚠️ Indeks & grup tidak diperbarui (data lama tetap; Broker Summary tidak terpengaruh): "
                + str(result.get("warning") or "-")[:400]]
    lines = [f"Indeks & grup: {result.get('lists')} daftar, {result.get('members')} anggota • "
             f"masuk {result.get('added')}, keluar {result.get('removed')}"]
    changes = result.get("changes") or {}
    first = [v for v in changes.values() if v.get("first_capture")]
    if first:
        lines.append(f"Muatan pertama: {len(first)} daftar")
    moved = [v for v in changes.values() if not v.get("first_capture")]
    for item in moved[:STOCK_LIST_CHANGES_SHOWN]:
        parts = [f"+{t}" for t in item.get("added") or []] + [f"−{t}" for t in item.get("removed") or []]
        lines.append(f"• {item.get('name')}: " + " ".join(parts[:12]) + (" …" if len(parts) > 12 else ""))
    if len(moved) > STOCK_LIST_CHANGES_SHOWN:
        lines.append(f"…dan {len(moved) - STOCK_LIST_CHANGES_SHOWN} daftar lain berubah")
    new = result.get("unlisted_new") or []
    if new:
        names = ", ".join(str(x.get("name") or x.get("list_key")) for x in new[:10])
        lines.append(f"ℹ️ Daftar baru di Stockbit (tidak dimuat): {names}" + (" …" if len(new) > 10 else ""))
    return lines


def broker_fill_lines(filled) -> list[str]:
    """ERRORS M1465: the codes whose missing rows the round added on dates loaded before (broker_import.fill_day)."""
    days: dict[str, int] = {}
    without: set[str] = set()
    for item in filled if isinstance(filled, list) else []:
        for code in item.get("codes") or []:
            days[code] = days.get(code, 0) + 1
        without.update(item.get("without_rows") or [])
    out = []
    if days:
        names = [f"{code} {n} tanggal" for code, n in sorted(days.items())]
        out.append("Dilengkapi untuk saham yang baru masuk daftar: " + ", ".join(names[:15]) + (f" (+{len(names) - 15})" if len(names) > 15 else ""))
    if without:
        out.append("⚠️ Ada volume tetapi tidak ada baris broker di Stockbit: " + ", ".join(sorted(without)[:15]))
    return out


def trade_flow_lines(result) -> list[str]:
    """EXEC-STOCKBIT-FLOW F4: the round's trade flow step (trade_flow_day.run, kept in broker.trade_flow). A failure is a
    warning, the round stands (as the Radar's); the next round asks the date again."""
    if not isinstance(result, dict) or not result or result.get("skipped"):
        return []
    if result.get("error"):
        return ["⚠️ Trade Flow tidak diperbarui (data lama tetap; Broker Summary tidak terpengaruh, diulang di ronde berikut): "
                + str(result["error"])[:400]]
    dates, failed = result.get("dates") or [], result.get("failed") or {}
    out = [f"Trade Flow: {len(dates)} tanggal ditambah (sampai {max(dates)})"] if dates else []
    if failed:
        day = min(failed)
        out.append(f"⚠️ Trade Flow: {len(failed)} tanggal belum masuk (diulang di ronde berikut): {str(failed[day])[:250]}")
    return out


def radar_lines(result) -> list[str]:
    """EXEC-RADAR R2: the Radar step of the round (refresh_radar, kept in features.radar). A failure is a warning, the round
    stands (as the stock lists', decision D2); the next round redoes what the data says is stale."""
    if not isinstance(result, dict) or not result:
        return []
    if result.get("failed"):
        return ["⚠️ Radar tidak diperbarui (hasil lama tetap; Broker Summary tidak terpengaruh, diulang di ronde berikut): "
                + str(result["failed"])[:400]]
    if result.get("skipped"):
        return []
    dates = result.get("dates") or []
    return [f"Radar: {len(dates)} tanggal dihitung ulang" + (f" (dari {result.get('since')})" if dates else "")]


def index_entity_lines(result) -> list[str]:
    """EXEC-INDEX-GROUP-HISTORY stage 8: the indexes, sectors and groups after IHSG (index_result.entities). A failure is
    a warning, the round stands (as the Radar's); the next round continues each one from its newest stored row."""
    if not isinstance(result, dict) or not result:
        return []
    if result.get("failed"):
        return ["⚠️ Indeks, sektor dan grup tidak diperbarui (IHSG sudah; diulang di ronde berikut): "
                + str(result["failed"])[:400]]
    count = result.get("entities") or 0
    return [f"Indeks, sektor dan grup: {count} entitas diperbarui" if count else "Indeks, sektor dan grup: sudah terbaru"]


def change_lines(ca: dict) -> list[str]:
    """EXEC-CORP-ACTION F2 (the user 2026-11-30, decision A): what the round changed in corporate actions that already
    existed (apps/stockbit-event-annotation/job.py changes): the payload keys with the most changed rows, and a warning when
    the terms changed (a date, an amount, a ratio, a price: idx_event_annotation_terms_map decides), because those move
    the figures the pages show. A round before this code sends no such fields and gets no line."""
    keys = ca.get("changed_payload_keys") or {}
    out = []
    if keys:
        top = sorted(keys.items(), key=lambda kv: (-kv[1], kv[0]))[:4]
        out.append("Yang berubah: " + ", ".join(f"{k} {n}" for k, n in top))
    terms = ca.get("changed_terms")
    if terms:
        out.append(f"⚠️ Syarat berubah (tanggal/nominal/rasio/harga): {terms} aksi korporasi")
    return out


def build_stockbit_messages(summary: StockbitUpdateSummary, max_length: int = MAX_TELEGRAM_TEXT) -> list[str]:
    emoji = STATUS_EMOJI.get(summary.status, "ℹ️")
    duration = format_duration(max(0.0, (summary.finished_at - summary.started_at).total_seconds()))
    lines = [f"{emoji} Stockbit update {summary.mode} {summary.status} • {duration}"]
    if summary.mode == "VERIFY" and summary.verify:
        v = summary.verify
        lines.append(f"Verify {v.get('date')}: fetched {v.get('fetched_rows')} • stored {v.get('stored_rows')} • "
                     f"different {v.get('different')} • missing {v.get('missing_in_fetch')} • new {v.get('new_in_fetch')}")
    elif summary.mode == "APPLY":
        dates = ", ".join(summary.broker_dates) if summary.broker_dates else "tidak ada tanggal baru"
        lines.append(f"Broker Summary: {dates} • rows {summary.broker_rows or 0}")
        for day, remark in summary.incomplete:  # EXEC-LOADER-M217: loaded, but remarked by the database
            lines.append(f"⚠️ {day}: {remark}")
        lines += broker_fill_lines(summary.broker.get("filled"))
        lines += trade_flow_lines(summary.broker.get("trade_flow"))
        changed = summary.features.get("changed_dates")
        if changed is not None:
            lines.append(f"Feature 02/03/05/06: {len(changed)} tanggal di-refresh" + (f" (dari {changed[0]})" if changed else ""))
        if summary.features.get("plan_shadow_equal") is False:  # EXEC-INDEX-INCREMENTAL: the bounded plan differs
            other = summary.features.get("plan_shadow_bounded") or {}
            lines.append("⚠️ Rencana refresh terbatas beda dari rencana penuh (penuh dipakai): terbatas "
                         f"{other.get('changed')} / INDEX {other.get('index')}")
        if summary.index_result:
            frm = summary.index_result.get("from_date")
            lines.append("INDEX: " + ("dilewati" if "skipped" in summary.index_result
                                      else f"di-refresh dari {frm}" if frm else "di-refresh"))
            lines += index_entity_lines(summary.index_result.get("entities"))
        ca, ins = summary.events.get("reconcile_corporate_action"), summary.events.get("reconcile_insider")
        if ca and ins:
            lines.append(f"Corporate action: baru {ca.get('new')}, berubah {ca.get('changed')}, hilang {ca.get('removed')} • "
                         f"Insider: baru {ins.get('new')}, berubah {ins.get('changed')}, hilang {ins.get('removed')}")
            lines += change_lines(ca)
        lines += stock_list_lines(summary.stock_lists)
        lines += radar_lines(summary.features.get("radar"))
    if summary.token_expires_at:
        lines.append("Token berlaku sampai " + summary.token_expires_at.astimezone(JAKARTA_TZ).strftime("%d %b %Y %H:%M") + " WIB")
    if summary.last_error:
        lines.append("Error: " + summary.last_error)
    lines.append("Triggered at: " + summary.started_at.astimezone(JAKARTA_TZ).strftime("%d %b %Y %H:%M") + " WIB")
    return ["\n".join(lines)[:max_length]]


def fetch_feature04_summary(
    connection: psycopg.Connection, execution_id: str
) -> Feature04Summary | None:
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT run_type,trigger_source,update_for_date,eligible_tickers,completed_tickers,
                   failed_tickers,blocked_tickers,status,started_at,finished_at,last_error,
                   source_monitor_table,source_execution_id
            FROM public."Monitoring_Feature04" WHERE execution_id=%s
            """,
            (execution_id,),
        )
        row = cursor.fetchone()
        if row is None:
            return None
        cursor.execute(
            """SELECT acknowledgement_message_id
               FROM public."Feature04_Retry_Request" WHERE child_execution_id=%s""",
            (execution_id,),
        )
        retry = cursor.fetchone()
        retry_ack = int(retry[0]) if retry and retry[0] is not None else None

        market_key = "ADHOC"
        if row[11] == "Monitoring_Fixed_Income" and row[12]:
            cursor.execute(
                """SELECT market_code FROM public."Monitoring_Fixed_Income"
                   WHERE execution_id=%s::uuid""",
                (row[12],),
            )
            market = cursor.fetchone()
            market_key = f"{market[0]}_BONDS" if market and market[0] else "BONDS"
        else:
            cursor.execute(
                """SELECT array_agg(DISTINCT asset_type ORDER BY asset_type)
                   FROM public."Monitoring_Feature04_Ticker" WHERE execution_id=%s""",
                (execution_id,),
            )
            asset_types = (cursor.fetchone() or [None])[0] or []
            market_key = "IDX_EQUITY" if asset_types == ["equity"] else (
                "BONDS" if asset_types == ["bonds"] else "ADHOC"
            )

        aggregate = row[1] == "SCHEDULED" and row[2] is not None and market_key != "ADHOC"
        if aggregate:
            if row[11] == "Monitoring_Fixed_Income":
                cursor.execute(
                    """
                    SELECT m.execution_id,m.run_type,m.status,m.started_at,m.finished_at,m.last_error
                    FROM public."Monitoring_Feature04" m
                    JOIN public."Monitoring_Fixed_Income" f
                      ON m.source_monitor_table='Monitoring_Fixed_Income'
                     AND m.source_execution_id=f.execution_id::text
                    WHERE m.trigger_source='SCHEDULED' AND m.update_for_date=%s
                      AND f.market_code=%s
                      AND m.status IN ('SUCCESS','PARTIAL','FAILED','SKIPPED','NEEDS_REVIEW')
                    """,
                    (row[2], market_key.removesuffix("_BONDS")),
                )
            else:
                cursor.execute(
                    """
                    SELECT m.execution_id,m.run_type,m.status,m.started_at,m.finished_at,m.last_error
                    FROM public."Monitoring_Feature04" m
                    WHERE m.trigger_source='SCHEDULED' AND m.update_for_date=%s
                      AND m.source_monitor_table='Monitoring_Price_ALL'
                      AND m.status IN ('SUCCESS','PARTIAL','FAILED','SKIPPED','NEEDS_REVIEW')
                    """,
                    (row[2],),
                )
            executions = cursor.fetchall()
        else:
            executions = [(execution_id,row[0],row[7],row[8],row[9],row[10])]

        execution_ids = [item[0] for item in executions]
        cursor.execute(
            """
            SELECT execution_id,asset_type,ticker,requested_columns,status,last_error_code,
                   required_generation,updated_at
            FROM public."Monitoring_Feature04_Ticker"
            WHERE execution_id=ANY(%s)
            ORDER BY asset_type,ticker,required_generation DESC,updated_at DESC
            """,
            (execution_ids,),
        )
        latest: dict[tuple[str, str], tuple] = {}
        for member in cursor.fetchall():
            latest.setdefault((str(member[1]), str(member[2])), member)

    statuses = [str(member[4]) for member in latest.values()]
    completed = sum(status == "SUCCESS" for status in statuses)
    failed = sum(status == "FAILED" for status in statuses)
    blocked = sum(status == "BLOCKED" for status in statuses)
    if latest:
        status = "SUCCESS" if failed + blocked == 0 else ("PARTIAL" if completed else "FAILED")
    else:
        status = aggregate_status([str(item[2]) for item in executions])
    failures = tuple(
        f"{member[1]}/{member[2]}"
        + (f" [{','.join(member[3])}]" if member[3] else "")
        + (f" ({member[5]})" if member[5] else "")
        for member in latest.values() if member[4] in ("FAILED", "BLOCKED")
    )
    started = min(item[3] for item in executions if item[3] is not None)
    finished = max((item[4] or datetime.now(timezone.utc)) for item in executions)
    run_types = [name for name in ("DAILY", "RECOVERY", "RETRY_TICKER", "RETRY_COLUMN", "ADHOC", "RECONCILIATION")
                 if any(str(item[1]) == name for item in executions)]
    delivery_key = (
        f"scheduled:{market_key}:{row[2].isoformat()}" if aggregate else execution_id
    )
    return Feature04Summary(
        execution_id=execution_id, delivery_key=delivery_key, market_key=market_key,
        run_type="+".join(run_types) or str(row[0]), trigger_source=str(row[1]),
        update_for_date=row[2], eligible_tickers=len(latest), completed_tickers=completed,
        failed_tickers=failed, blocked_tickers=blocked, failed_details=failures,
        status=status, started_at=started, finished_at=finished,
        duration_seconds=max(0.0, (finished-started).total_seconds()),
        last_error=next((str(item[5]) for item in executions if item[5]), None),
        retry_ack_message_id=retry_ack,
    )


def format_duration(seconds: float) -> str:
    total = max(0, round(seconds))
    minutes, remainder = divmod(total, 60)
    hours, minutes = divmod(minutes, 60)
    if hours:
        return f"{hours}h{minutes:02d}m{remainder:02d}s"
    if minutes:
        return f"{minutes}m{remainder:02d}s"
    return f"{remainder}s"


def format_header(summary: MonitoringSummary) -> str:
    emoji = STATUS_EMOJI.get(summary.status, "ℹ️")
    source = summary.run_type
    if summary.trigger_source == "MANUAL":
        source += " MANUAL"
    date_text = summary.update_for_date.strftime("%d %b %Y")
    duration = format_duration(summary.duration_seconds)

    if summary.run_type == "RECOVERY":
        denominator = summary.queried_symbols
        progress = f"{summary.updated_symbols}/{denominator} recovered"
        missing = f"{summary.missing_symbols} still missing"
    else:
        progress = f"{summary.updated_symbols}/{summary.expected_symbols} updated"
        missing = f"{summary.missing_symbols} missing"

    no_trade = f" • {len(summary.no_trade_tickers)} tanpa transaksi" if summary.no_trade_tickers else ""
    header = (
        f"{emoji} {summary.exchange} {source} {summary.status} • {date_text} • "
        f"{progress} • {missing}{no_trade} • {duration}"
    )
    if summary.status == "SKIPPED" and summary.last_error:
        reason = summary.last_error.split(":", 1)[-1].strip()
        header += f" • {reason[:180]}"
    return header


def format_timing(summary: MonitoringSummary) -> str:
    started = summary.started_at.astimezone(JAKARTA_TZ).strftime("%d %b %Y %H:%M")
    finished = summary.finished_at.astimezone(JAKARTA_TZ).strftime("%d %b %Y %H:%M")
    return f"Triggered at: {started} WIB • Finished at: {finished} WIB"


def market_cap_line(summary: MonitoringSummary) -> str:
    """EXEC-MCAP M2: how many rows of the date hold a market cap and a free float, and the stocks that had one on their
    previous session but none now (stocks TradingView never covered are not listed: they are not news)."""
    if summary.market_cap_symbols is None:
        return ""
    line = f"\n\nMarket cap: {summary.market_cap_symbols} saham • free float: {summary.free_float_symbols or 0}"
    if summary.market_cap_lost:
        shown = ", ".join(summary.market_cap_lost[:30])
        more = f" (+{len(summary.market_cap_lost) - 30})" if len(summary.market_cap_lost) > 30 else ""
        line += f"\nMarket cap kosong hari ini (kemarin ada): {shown}{more}"
    return line


def build_messages(
    summary: MonitoringSummary, max_length: int = MAX_TELEGRAM_TEXT
) -> list[str]:
    header = format_header(summary)
    header_with_timing = header + "\n\n" + format_timing(summary)
    if summary.price_gaps:   # P2: a real gap, found after the broker round; shown before the lists
        shown = ", ".join(summary.price_gaps[:20])
        more = f" (+{len(summary.price_gaps) - 20})" if len(summary.price_gaps) > 20 else ""
        header_with_timing += f"\n\nAda transaksi reguler tapi harga tidak ada: {shown}{more}"
    if summary.no_trade_tickers:   # P2: no trade that day, not an error
        shown = ", ".join(summary.no_trade_tickers[:40])
        more = f" (+{len(summary.no_trade_tickers) - 40})" if len(summary.no_trade_tickers) > 40 else ""
        header_with_timing += f"\n\nTanpa transaksi (bukan error): {shown}{more}"
    header_with_timing += market_cap_line(summary)
    if not summary.missing_tickers:
        return [header_with_timing]

    prefixes = ["Missing: ", "Missing (cont.): "]
    messages: list[str] = []
    remaining = list(summary.missing_tickers)
    first = True
    while remaining:
        prefix = prefixes[0] if first else prefixes[1]
        base = header_with_timing + "\n\n" + prefix if first else prefix
        included: list[str] = []
        while remaining:
            candidate = ", ".join(included + [remaining[0]])
            if len(base) + len(candidate) > max_length and included:
                break
            if len(base) + len(candidate) > max_length:
                candidate = remaining[0][: max(1, max_length - len(base))]
                included.append(candidate)
                remaining.pop(0)
                break
            included.append(remaining.pop(0))
        messages.append(base + ", ".join(included))
        first = False
    return messages


def build_feature04_messages(
    summary: Feature04Summary, max_length: int = MAX_TELEGRAM_TEXT
) -> list[str]:
    emoji = STATUS_EMOJI.get(summary.status, "ℹ️")
    date_text = summary.update_for_date.strftime("%d %b %Y") if summary.update_for_date else "ad hoc"
    header = (
        f"{emoji} Feature04 {summary.market_key} {summary.run_type} {summary.status} • {date_text} • FINAL\n"
        f"Eligible: {summary.eligible_tickers} • Success: {summary.completed_tickers} • "
        f"Failed: {summary.failed_tickers} • Blocked: {summary.blocked_tickers} • "
        f"{format_duration(summary.duration_seconds)}"
    )
    timing = (
        f"Triggered at: {summary.started_at.astimezone(JAKARTA_TZ).strftime('%d %b %Y %H:%M')} WIB • "
        f"Finished at: {summary.finished_at.astimezone(JAKARTA_TZ).strftime('%d %b %Y %H:%M')} WIB"
    )
    base = header + "\n\n" + timing
    if summary.failed_details:
        shown = list(summary.failed_details[:10])
        suffix = f"\n…and {len(summary.failed_details)-10} more" if len(summary.failed_details) > 10 else ""
        base += "\n\nFailed:\n" + "\n".join(f"• {item}" for item in shown) + suffix
    return [base[:max_length]]


def feature04_markup(summary: Feature04Summary) -> dict | None:
    if summary.failed_tickers + summary.blocked_tickers == 0:
        return None
    return {"inline_keyboard": [[{
        "text": "📊 View / Retry failures", "callback_data": "f04:status"
    }]]}


def send_telegram_message(
    token: str,
    chat_id: str,
    text: str,
    reply_markup: dict | None = None,
    *,
    opener=urlopen,
) -> int:
    body = {"chat_id": chat_id, "text": text, "disable_web_page_preview": True}
    if reply_markup is not None:
        body["reply_markup"] = reply_markup
    payload = json.dumps(body).encode("utf-8")
    request = Request(
        f"https://api.telegram.org/bot{token}/sendMessage",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with opener(request, timeout=20) as response:
            result = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:500]
        raise RuntimeError(f"Telegram HTTP {exc.code}: {detail}") from exc
    except (URLError, TimeoutError, OSError) as exc:
        raise RuntimeError(f"Telegram connection failed: {exc}") from exc
    if not result.get("ok"):
        raise RuntimeError(f"Telegram rejected message: {result}")
    return int(result["result"]["message_id"])


def edit_telegram_message(
    token: str, chat_id: str, message_id: int, text: str,
    reply_markup: dict | None = None, *, opener=urlopen,
) -> int:
    body = {
        "chat_id": chat_id, "message_id": message_id, "text": text,
        "disable_web_page_preview": True,
    }
    if reply_markup is not None:
        body["reply_markup"] = reply_markup
    request = Request(
        f"https://api.telegram.org/bot{token}/editMessageText",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"}, method="POST",
    )
    try:
        with opener(request, timeout=20) as response:
            result = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:500]
        raise RuntimeError(f"Telegram HTTP {exc.code}: {detail}") from exc
    except (URLError, TimeoutError, OSError) as exc:
        raise RuntimeError(f"Telegram connection failed: {exc}") from exc
    if not result.get("ok"):
        raise RuntimeError(f"Telegram rejected edit: {result}")
    return int(result["result"]["message_id"])


def claim_delivery(
    connection: psycopg.Connection, source_table: str, execution_id: str
) -> tuple[str, int]:
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            INSERT INTO {LOG_TABLE} (
                source_table, source_execution_id, notification_type,
                send_status, attempt_count, updated_at
            )
            VALUES (%s, %s, 'COMPLETED', 'SENDING', 1, CURRENT_TIMESTAMP)
            ON CONFLICT (source_table, source_execution_id, notification_type)
            DO NOTHING
            RETURNING id
            """,
            (source_table, execution_id),
        )
        inserted = cursor.fetchone()
        if inserted:
            connection.commit()
            return "claimed", int(inserted[0])

        cursor.execute(
            f"""
            SELECT id, send_status,
                   updated_at > CURRENT_TIMESTAMP - INTERVAL '10 minutes' AS is_fresh
            FROM {LOG_TABLE}
            WHERE source_table = %s
              AND source_execution_id = %s
              AND notification_type = 'COMPLETED'
            FOR UPDATE
            """,
            (source_table, execution_id),
        )
        log_id, status, is_fresh = cursor.fetchone()
        if status == "SENT":
            connection.commit()
            return "duplicate", int(log_id)
        if status == "SENDING" and is_fresh:
            connection.commit()
            return "in_progress", int(log_id)
        cursor.execute(
            f"""
            UPDATE {LOG_TABLE}
            SET send_status = 'SENDING',
                attempt_count = attempt_count + 1,
                last_error = NULL,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = %s
            """,
            (log_id,),
        )
        connection.commit()
        return "claimed", int(log_id)


def claim_feature04_delivery(
    connection: psycopg.Connection, delivery_key: str
) -> tuple[str, int, int | None]:
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            INSERT INTO {LOG_TABLE}(
                source_table,source_execution_id,notification_type,
                send_status,attempt_count,updated_at
            ) VALUES('Monitoring_Feature04',%s,'COMPLETED','SENDING',1,CURRENT_TIMESTAMP)
            ON CONFLICT(source_table,source_execution_id,notification_type) DO NOTHING
            RETURNING id
            """,
            (delivery_key,),
        )
        inserted = cursor.fetchone()
        if inserted:
            connection.commit()
            return "send", int(inserted[0]), None
        cursor.execute(
            f"""
            SELECT id,send_status,telegram_message_ids,
                   updated_at>CURRENT_TIMESTAMP-INTERVAL '10 minutes' AS is_fresh
            FROM {LOG_TABLE}
            WHERE source_table='Monitoring_Feature04' AND source_execution_id=%s
              AND notification_type='COMPLETED' FOR UPDATE
            """,
            (delivery_key,),
        )
        log_id,status,message_ids,is_fresh = cursor.fetchone()
        if status == "SENDING" and is_fresh:
            connection.commit()
            return "in_progress",int(log_id),None
        target = int(message_ids[-1]) if message_ids else None
        cursor.execute(
            f"""UPDATE {LOG_TABLE} SET send_status='SENDING',attempt_count=attempt_count+1,
                last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=%s""",
            (log_id,),
        )
        connection.commit()
        return ("edit" if target is not None else "send"),int(log_id),target


def mark_sent(
    connection: psycopg.Connection, log_id: int, message_ids: list[int]
) -> None:
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            UPDATE {LOG_TABLE}
            SET send_status = 'SENT', telegram_message_ids = %s,
                sent_at = CURRENT_TIMESTAMP, last_error = NULL,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = %s
            """,
            (Jsonb(message_ids), log_id),
        )
    connection.commit()


def mark_failed(connection: psycopg.Connection, log_id: int, error: str) -> None:
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            UPDATE {LOG_TABLE}
            SET send_status = 'FAILED', last_error = %s,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = %s
            """,
            (error[:4000], log_id),
        )
    connection.commit()


class TelegramMonitor:
    def __init__(
        self,
        database_url: str,
        token: str,
        chat_id: str,
        send_message: Callable[..., int] = send_telegram_message,
        edit_message: Callable[..., int] = edit_telegram_message,
        run_now: Callable[..., bool] = press_run_now,
    ) -> None:
        self.database_url = database_url
        self.token = token
        self.chat_id = chat_id
        self.send_message = send_message
        self.edit_message = edit_message
        self.run_now = run_now

    def request_publication(self, connection: psycopg.Connection, source_table: str, execution_id: str,
                            run_type: str | None, changed: int) -> str:
        """EXEC-PUBLISH-FLOW: one signal per finished loader run that changed data, then Run Now of terminal-publisher.
        A run that changed nothing, a signal already recorded (the loader's notice repeated), or the switch
        PUBLISH_TRIGGER_ENABLED=false starts nothing. Never raises: the loader's own message is not held up by it; a
        Run Now that fails is told on Telegram at once (the data is in the database; the 07:30 WIB safety run publishes
        it otherwise)."""
        if changed <= 0:
            return "not_needed"
        if not env_flag("PUBLISH_TRIGGER_ENABLED"):
            return "disabled"
        try:
            row = connection.execute(
                f"""INSERT INTO {PUBLISH_SIGNAL_TABLE} (source, execution_id, run_type, changed)
                    VALUES (%s, %s, %s, %s) ON CONFLICT (source, execution_id) DO NOTHING RETURNING signal_id""",
                (source_table, execution_id, run_type, changed)).fetchone()
            connection.commit()
            if row is None:
                return "duplicate"
            token = os.environ.get("PUBLISH_RAILWAY_TOKEN", "").strip()
            instance = os.environ.get("TERMINAL_PUBLISHER_SERVICE_INSTANCE_ID", "").strip()
            if not token or not instance:
                status, error = "NOT_CONFIGURED", None
            else:
                try:
                    status, error = ("TRIGGERED" if self.run_now(token, instance) else "FAILED"), None
                except Exception as exc:  # noqa: BLE001 - the class only; the token is never printed
                    status, error = "FAILED", type(exc).__name__
                if status == "FAILED":
                    error = error or "NotAccepted"
            connection.execute(
                f"""UPDATE {PUBLISH_SIGNAL_TABLE} SET trigger_status=%s, trigger_error=%s,
                    triggered_at=CASE WHEN %s = 'TRIGGERED' THEN CURRENT_TIMESTAMP END WHERE signal_id=%s""",
                (status, error, status, row[0]))
            connection.commit()
            print(json.dumps({"event": "publish_signal", "source": source_table, "execution_id": execution_id,
                              "changed": changed, "status": status, "error": error}), flush=True)
            if status == "FAILED":
                self.send_message(self.token, self.chat_id,
                                  "⚠️ Pemicu Terminal publisher gagal\n"
                                  f"Cron data ({source_table}) sudah selesai dan datanya ada di database, tetapi Run Now "
                                  f"publisher ditolak ({error}). Publikasi menyusul pada run pengaman 07:30 WIB, atau "
                                  "jalankan publisher manual.")
            return status.lower()
        except Exception as exc:  # noqa: BLE001 - never let the trigger break the notification
            connection.rollback()
            print(json.dumps({"event": "publish_signal_failed", "source": source_table,
                              "error": f"{type(exc).__name__}"}), flush=True)
            return "error"

    def notify(self, source_table: str, execution_id: str, details: object = None) -> tuple[str, int]:
        if source_table not in SUPPORTED_SOURCES:
            raise ValueError("unsupported source_table")
        if not EXECUTION_ID_PATTERN.fullmatch(execution_id):
            raise ValueError("invalid execution_id")
        health = parse_publisher_health(execution_id, details) if source_table == HEALTH_SOURCE else None
        if source_table == CONSENSUS_SOURCE:
            health = parse_consensus_report(execution_id, details)
        if source_table == AUDIT_QUEUE_SOURCE:
            health = parse_audit_queue(execution_id, details)
        if source_table == POSTGRES_RESTART_SOURCE:
            health = parse_postgres_restart(execution_id, details)
        if source_table == BASIS_SOURCE:
            health = parse_broker_basis(execution_id, details)
        if source_table == SUPPORT_SOURCE:
            health = parse_edge_support(execution_id, details)
        if source_table == ACCOUNT_SOURCE:
            health = parse_edge_account(execution_id, details)
        if source_table == REDIS_CHECK_SOURCE:
            health = parse_redis_check(execution_id, details)
        if source_table == REDIS_WATCH_SOURCE:
            health = parse_redis_watch(execution_id, details)
        if source_table == ALERT_HEALTH_SOURCE:
            health = parse_alert_worker_health(execution_id, details)
        if source_table == SCREENER_TABLE_SOURCE:
            health = parse_screener_table_health(execution_id, details)
        if source_table == ASSET_DAILY_SOURCE:
            health = parse_asset_daily(execution_id, details)
        if source_table == ASSET_LIVE_SOURCE:
            health = parse_asset_live(execution_id, details)
        if source_table == ASSET_DERIVATIVES_SOURCE:
            health = parse_asset_derivatives(execution_id, details)
        if source_table == ASSET_PUBLISH_SOURCE:
            health = parse_asset_publish(execution_id, details)
        if source_table == PUBLISH_REQUEST_SOURCE:
            loader, changed = parse_publish_request(execution_id, details)
            with psycopg.connect(self.database_url) as connection:
                return self.request_publication(connection, source_table, execution_id, None, changed), 0

        with psycopg.connect(self.database_url) as connection:
            if health is not None:
                summary = health
            elif source_table == "Monitoring_Price_ALL":
                summary = fetch_monitoring_summary(connection, execution_id)
            elif source_table == "Monitoring_Fixed_Income":
                summary = fetch_fixed_income_summary(connection, execution_id)
            elif source_table == STOCKBIT_SOURCE:
                summary = fetch_stockbit_update_summary(connection, execution_id)
            elif source_table == FRESHNESS_SOURCE:
                summary = fetch_broker_freshness(connection, execution_id)
                if summary.behind_sessions < 1:
                    return "not_needed", 0                         # nothing behind: nothing sent, nothing logged
            else:
                summary = fetch_feature04_summary(connection, execution_id)
            if summary is None:
                raise KeyError("execution_id not found")
            if source_table in PUBLISH_TRIGGER_SOURCES:
                changed, run_type = publish_changed(connection, source_table, execution_id, summary)
                self.request_publication(connection, source_table, execution_id, run_type, changed)
            if isinstance(summary, Feature04Summary):
                state, log_id, edit_target = claim_feature04_delivery(
                    connection, summary.delivery_key
                )
                if state == "in_progress":
                    return state, log_id
                if summary.retry_ack_message_id is not None:
                    edit_target = summary.retry_ack_message_id or None
                    state = "edit" if edit_target is not None else "send"
            else:
                state, log_id = claim_delivery(connection, source_table, execution_id)
                edit_target = None
            if state not in ("claimed", "send", "edit"):
                if state == "duplicate" and source_table in PRICE_MONITORING_SOURCES:
                    connection.execute(
                        """UPDATE public."Monitoring_Feature04"
                           SET price_notification_sent_at=coalesce(price_notification_sent_at,CURRENT_TIMESTAMP),
                               updated_at=CURRENT_TIMESTAMP
                           WHERE source_monitor_table=%s AND source_execution_id=%s""",
                        (source_table, execution_id),
                    )
                    connection.commit()
                return state, log_id

            message_ids: list[int] = []
            try:
                if isinstance(summary, BrokerFreshnessSummary):
                    message_ids.append(self.send_message(self.token, self.chat_id, build_freshness_message(summary)))
                elif isinstance(summary, PublisherHealth):
                    message_ids.append(self.send_message(self.token, self.chat_id, build_publisher_message(summary)))
                elif isinstance(summary, AuditQueueHealth):
                    message_ids.append(self.send_message(self.token, self.chat_id, build_audit_queue_message(summary)))
                elif isinstance(summary, PostgresRestart):        # every report is sent, a success included
                    message_ids.append(self.send_message(self.token, self.chat_id,
                                                         build_postgres_restart_message(summary)))
                elif isinstance(summary, BrokerBasisReport):     # P9.4: when the list of actions that need attention changes
                    for message in build_broker_basis_messages(summary):
                        message_ids.append(self.send_message(self.token, self.chat_id, message))
                elif isinstance(summary, SupportNotice):         # Phase 4: each support message, once per ticket
                    message_ids.append(self.send_message(self.token, self.chat_id, build_support_message(summary)))
                elif isinstance(summary, AccountNotice):         # EXEC-SYNC-15DES: each notice about an account, once
                    message_ids.append(self.send_message(self.token, self.chat_id, build_account_message(summary)))
                elif isinstance(summary, RedisCheckReport):      # the worker sends a scheduled one only with a finding
                    message_ids.append(self.send_message(self.token, self.chat_id, build_redis_check_message(summary)))
                elif isinstance(summary, RedisWatchNotice):      # each silence and each return, once
                    message_ids.append(self.send_message(self.token, self.chat_id, build_redis_watch_message(summary)))
                elif isinstance(summary, AlertWorkerHealth):     # EXEC-ALERT-LINE-GAP step 7: each warning and return, once
                    message_ids.append(self.send_message(self.token, self.chat_id,
                                                         build_alert_worker_health_message(summary)))
                elif isinstance(summary, ScreenerTableHealth):   # ERRORS M1257: each warning and return, once
                    message_ids.append(self.send_message(self.token, self.chat_id, build_screener_table_message(summary)))
                elif isinstance(summary, AssetDaily):            # UD557: one message every day, a clean one included
                    message_ids.append(self.send_message(self.token, self.chat_id, build_asset_daily_message(summary),
                                                         asset_daily_markup(summary)))
                elif isinstance(summary, AssetDerivatives):      # only a stop and its end
                    message_ids.append(self.send_message(self.token, self.chat_id, build_asset_derivatives_message(summary)))
                elif isinstance(summary, AssetLive):             # only a silence, its end or a check that found something
                    message_ids.append(self.send_message(self.token, self.chat_id, build_asset_live_message(summary)))
                elif isinstance(summary, AssetPublish):          # only a failed or late publication of the asset files, and its end
                    message_ids.append(self.send_message(self.token, self.chat_id, build_asset_publish_message(summary)))
                elif isinstance(summary, ConsensusReport):       # every weekly report is sent, a clean one included
                    message_ids.append(self.send_message(self.token, self.chat_id, build_consensus_message(summary)))
                elif isinstance(summary, StockbitUpdateSummary):
                    # every round is reported, success included (EXEC-STOCKBIT-UPDATER, decision K5)
                    for message in build_stockbit_messages(summary):
                        message_ids.append(self.send_message(self.token, self.chat_id, message))
                elif (summary.status != "SUCCESS" or env_flag("TELEGRAM_NOTIFY_SUCCESS")
                        or (isinstance(summary, Feature04Summary) and state == "edit")):
                    if isinstance(summary, Feature04Summary):
                        message = build_feature04_messages(summary)[0]
                        markup = feature04_markup(summary)
                        if state == "edit" and edit_target is not None:
                            message_ids.append(self.edit_message(
                                self.token,self.chat_id,edit_target,message,markup
                            ))
                        else:
                            message_ids.append(self.send_message(
                                self.token,self.chat_id,message,markup
                            ))
                    else:
                        for message in build_messages(summary):
                            message_ids.append(
                                self.send_message(self.token, self.chat_id, message)
                            )
                mark_sent(connection, log_id, message_ids)
                if source_table in PRICE_MONITORING_SOURCES:
                    connection.execute(
                        """UPDATE public."Monitoring_Feature04"
                           SET price_notification_sent_at=coalesce(price_notification_sent_at,CURRENT_TIMESTAMP),
                               updated_at=CURRENT_TIMESTAMP
                           WHERE source_monitor_table=%s AND source_execution_id=%s""",
                        (source_table, execution_id),
                    )
                    connection.commit()
                return ("edited" if state == "edit" else "sent"), log_id
            except Exception as exc:
                mark_failed(connection, log_id, f"{type(exc).__name__}: {exc}")
                raise


def same_secret(supplied: str, expected: str) -> bool:
    """A constant-time comparison of two secrets as bytes (a header that is not ASCII is a mismatch, never an error)."""
    return bool(supplied) and bool(expected) and hmac.compare_digest(
        supplied.encode("utf-8", "surrogateescape"), expected.encode("utf-8", "surrogateescape"))


def secret_opens(supplied: str, notify_secret: str, support_secret: str) -> Callable[[str], bool] | None:
    """Which sources a request's X-Notify-Secret opens, or None (401): the notify secret every source but edge-bff's
    (EDGE_BFF_SOURCES: EDGE_Support, EDGE_Account, Alert_Worker_Health), the support secret those only (Phase 4,
    EXEC-SYNC-15DES, EXEC-ALERT-LINE-GAP step 7; an unset support secret opens nothing)."""
    if same_secret(supplied, notify_secret):
        return lambda source: source not in EDGE_BFF_SOURCES
    if same_secret(supplied, support_secret):
        return lambda source: source in EDGE_BFF_SOURCES
    return None


class Handler(BaseHTTPRequestHandler):
    server_version = "SanitiTelegramMonitor/1.0"

    def log_message(self, format: str, *args) -> None:
        print(json.dumps({"event": "http", "message": format % args}), flush=True)

    def send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path == "/health":
            self.send_json(200, {"status": "ok"})
        else:
            self.send_json(404, {"error": "not_found"})

    def do_POST(self) -> None:
        if self.path != "/notify":
            self.send_json(404, {"error": "not_found"})
            return
        # each secret opens its own sources (Phase 4): TELEGRAM_NOTIFY_SECRET every source but EDGE_Support,
        # TELEGRAM_SUPPORT_SECRET (edge-bff's) EDGE_Support only; the body is read only after one of them matched
        opens = secret_opens(self.headers.get("X-Notify-Secret", ""), self.server.notify_secret,
                             getattr(self.server, "support_secret", ""))
        if opens is None:
            self.send_json(401, {"error": "unauthorized"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_REQUEST_BYTES:
                raise ValueError("invalid request size")
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("invalid request")
            source_table = str(payload.get("source_table", ""))
            if not opens(source_table):
                self.send_json(403, {"error": "source_not_allowed"})
                return
            state, log_id = self.server.monitor.notify(
                source_table,
                str(payload.get("execution_id", "")),
                payload.get("details"),
            )
            code = 202 if state == "in_progress" else 200
            self.send_json(code, {"status": state, "log_id": log_id})
        except ValueError as exc:
            self.send_json(400, {"error": str(exc)})
        except KeyError as exc:
            self.send_json(404, {"error": str(exc)})
        except Exception as exc:
            print(
                json.dumps(
                    {"event": "notification_failed", "error": f"{type(exc).__name__}: {exc}"}
                ),
                flush=True,
            )
            self.send_json(500, {"error": "notification_failed"})


class RailwayPrivateHTTPServer(ThreadingHTTPServer):
    """Listen on Railway private IPv6 networking, with IPv4 compatibility."""

    address_family = socket.AF_INET6

    def server_bind(self) -> None:
        try:
            self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        except OSError:
            pass
        super().server_bind()


def required_env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise SystemExit(f"{name} is required")
    return value


def main() -> None:
    monitor = TelegramMonitor(
        required_env("DATABASE_URL"),
        required_env("TELEGRAM_BOT_TOKEN"),
        required_env("TELEGRAM_CHAT_ID"),
    )
    server = RailwayPrivateHTTPServer(("::", int(os.environ.get("PORT", "8080"))), Handler)
    server.monitor = monitor
    server.notify_secret = required_env("TELEGRAM_NOTIFY_SECRET")
    # Phase 4, the contact-support panel: edge-bff's own secret for EDGE_Support (unset: that source is closed)
    server.support_secret = os.environ.get("TELEGRAM_SUPPORT_SECRET", "").strip()
    if server.support_secret and server.support_secret == server.notify_secret:
        raise SystemExit("TELEGRAM_SUPPORT_SECRET must differ from TELEGRAM_NOTIFY_SECRET")
    print(json.dumps({"event": "server_started", "port": server.server_port}), flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
