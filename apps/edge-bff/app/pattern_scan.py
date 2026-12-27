"""EXEC-CHART-PATTERNS F3, CP55 B, CP56, CP57 (the user 2026-12-17; verification/pattern_scan/CONTRACT.md sections 3-5): the
Pattern Scan page's data. The private pattern-worker (apps/pattern-worker; PATTERN_WORKER_URL, PATTERN_WORKER_KEY) runs
the chart pattern engine on the published bars; edge-bff computes no pattern. It keeps every finished scan in PostgreSQL
(edge_bff.pattern_scan_results, migration 20261217_020: per timeframe and profile, the data version, when it finished,
the result's gzip bytes and counts; the newest two of each kept), answers the page from them while they are of the newest
data, runs the scheduled scans EDGE issues itself (11:00 and 15:00 WIB), and writes the port's event of every finished
scan (edge_bff.pattern_scan_events), sent signed to a consumer when one is configured.

Only a Screen (POST /scan) and the scheduled scans reach the worker (EXEC-CHART-PATTERNS PS-R12, the user 2026-12-18:
"visiting the pattern scan page harusnya tidak membangunkan worker. hanya melakukan klik screen now (1) yang akan
membangunkan dan menjalankan screen"): opening the page (GET /stored) reads PostgreSQL only, and a Screen of data already
scanned is answered from storage without the worker (CP72 (c), option 1). A worker that sleeps (Railway Serverless) is
started by the Screen's own call: the client's wake transport (app/wake.py async_transport) answers a refused connection
by probing the worker's /health until it answers and sending the call once more; the worker then answers 503
SCREENER_NOT_READY while it loads, which a Screen answers 202 and asks again on the next poll.

  POST /api/pattern-scan/v1/scan          {timeframes: 1 to 4 of "1D", "4h", "1h", "15m" (TIMEFRAMES), profile: "strict" | "loose"}
       -> 200 {state: "done", key, result} at once when every timeframe's stored result is of the newest data (CP56 (a)),
          else the timeframes that are not are scanned by the worker (one worker scan per timeframe, each stored when it
          ends): 202 {state: "running", key, progress, timeframes}; CSRF (a write). A page that goes before the end loses
          nothing: this process asks the worker on and stores what it finishes (PatternScan.finish)
  GET  /api/pattern-scan/v1/scan/{key}    the same shapes for the key a POST gave (polled while 202); 404 NOT_FOUND for a
                                          key this process does not hold (a restart): the page posts again
  GET  /api/pattern-scan/v1/stored?timeframes=1D,4h&profile=strict
                                          the stored results as they are, newest of each timeframe (the page reads them
                                          when it opens): 200 {state: "done", key, result, stored: {tf: {data_version,
                                          finished_at, fresh}}}; 200 {state: "none", stored: {}} when none is stored (not a
                                          404: the page reads it when it opens, and a browser logs every 404 as an error)
  GET  /api/pattern-scan/v1/candles?profile=strict&4h=BBCA,TLKM&1D=BBCA
                                          the candles the chart's first view needs, of the stocks asked by timeframe (at most
                                          CANDLE_TICKERS in all) that have a pattern in the newest stored result: 200 {profile,
                                          versions: {tf: data_version}, candles: {tf: {ticker: pack}}}
                                          (shared/candle-pack.ts CandlePack), from memory; a stock without a pack is left
                                          out, and the page reads its published files as below. One request for every
                                          timeframe, its address short enough to travel with the click that opens the page (shared/opening-ask.ts, PAGE_LOAD_ARCHITECTURE.md section 3a)
The candles (CP241, the user 2026-12-26: "saya mau prosesnya instan kalau bisa"): the pattern-worker hands over each scanned
stock's candles with its rows. They follow the road of every price a page shows (PAGE_PERFORMANCE.md section 7.2: prepared
before they are asked for, and no request of a person reads a price from the database): a finished scan's packs are held in
this process (KeptCandles) and stored beside the newest result (edge_bff.pattern_scan_candles, migration 20261226_010) only so
that a restart or the other site can fill its memory again, beside its requests: after a start, and at the loop's tick when a
newer result is stored. The route answers from memory alone; what is not held yet is left out and the page reads that stock's
published files. Its prices are the publication's, so it gives a principal no more than terminal-api would (candles_of_plan):
a stock, a timeframe or a history the plan limits is left out, and the page then reads that stock through terminal-api, which
cuts or refuses it by the plan. The answer names each timeframe's data version, so candles of another scan than the one a page
shows are not drawn.
A stock's whole history comes from its published files through terminal-api (EXEC-CHART-PATTERNS CP70 B, the user
2026-12-18: "B"), once it stays chosen.

Freshness (CP56): a timeframe's data version is the first 32 hex of sha256("<tf>|<price file sha256>|<intraday-{tf} file
sha256, empty for 1D>") over the publication's xsection index (data_version below; the worker's patterns.ts dataVersion,
the same rule), read from terminal-api's GET /state with the site owner's headers (terminal_access.headers), kept
STATE_SECONDS. So the page's answer and the scheduled scans never wake the worker when nothing changed.

The scheduled scans (PS-R13, the user 2026-12-18: "Scan juga bukan dilakukan per jam, tapi dilakukan setiap jam 11 dan
setiap jam 3 Ini adalah jadwalnya. Di luar jadwal itu, maka kembali ke poin 1"; CP72 (a) Monday to Friday, (b)
"seluruh": every timeframe, Strict and Loose; PatternScanLoop): every TICK_SECONDS the loop sends the port's pending
events, and at each time of SCHEDULE_WIB on the exchange's days it runs the slot's scan once: it reads /state and, for each
timeframe the publication serves and each profile (Strict first, then Loose), whose newest result is not of its data
version and engine (fresh), claims (timeframe, profile, data version) in the results table (a unique key: two edge-bff,
the beta and the live site, share the database, so a data version is scanned once; a claim older than
CLAIM_STALE_MINUTES may be taken again) and asks the worker; a result that is fresh is marked for the slot (its
claimed_at). Outside the schedule only a Screen scans. A slot missed (edge-bff restarting at that minute) is run when the
loop starts: the due slot is the latest time of SCHEDULE_WIB that has passed today (a slot of an earlier day never is),
and a (timeframe, profile) counts as run for it when a row of it was claimed or marked at or after the slot (a finished
result, or a claim younger than CLAIM_STALE_MINUTES), read from the table, so a restart or a second instance never runs
a slot that ran again (data that came after it waits for the next slot). The loop runs only where the tab is served to someone
(principal.beta_only: at the lab stage of catalog/releases.json that is the beta alone; released since EXEC-LIVE-PARITY stage 3), with the worker
configured, EDGE_WORKER_ENABLED and EDGE_PATTERN_SCAN_LOOP_ENABLED.

The port (CP57; the consumer is EXEC-TERMINAL-ALERTS, apps/edge-bff/alerts/CONTRACT.md): every stored scan writes one
event row: the scan's identity (id, timeframe, profile, data version, as_of, published_at, engine, where its result is
stored) and the patterns new since the previous stored scan of the same timeframe and profile (newly forming: first seen
after the previous scan's newest bar and not confirmed; newly confirmed: confirmed after it), each with ticker, timeframe,
type, direction, stage, breakout, target, invalidation and the bar keys. With PATTERN_SCAN_EVENT_URL and
PATTERN_SCAN_EVENT_KEY set, the loop POSTs it there signed: x-edge-event-id, x-edge-event-timestamp and
x-edge-event-signature "v1=" + hex HMAC-SHA256(key, "<id>.<timestamp>." + body), the scheme of the Resend webhook edge-bff
verifies (mailer.py), retried with a backoff until a 2xx; unset, the event is stored only. Which patterns a person wants
stays with the consumer.

Access: the tab pattern_scan (pattern_scan.view): a lab tab answers 404 NOT_FOUND on the live site, 403 to a plan without
it on the beta, and opens for the admin's '*'. Every refusal is {"error": {code, field?, message, details?}} naming where
the problem is and how to fix it (AGENTS.md "Gates and evidence" (d)): edge-bff's own checks (422 INVALID_INPUT by field,
400 TIMEFRAME_UNAVAILABLE for a timeframe the publication does not serve), the worker's refusals of the contract relayed
at their status (not its 503 SCREENER_NOT_READY: a scan answers 202 instead and asks again on the next poll), its 504
TIMEOUT, anything else from it 503 PATTERN_SCAN_UNAVAILABLE; without a worker 503 PATTERN_SCAN_DISABLED (the stored
results stay readable)."""
import asyncio
from collections import OrderedDict
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import gzip
import hashlib
import hmac
import json
import logging
import re
import secrets
import time
import zlib
from pathlib import Path
from urllib.parse import urlsplit

import httpx
import psycopg
from fastapi import Depends, Request, Response
from fastapi.responses import JSONResponse
from psycopg.types.json import Jsonb

from . import shell_files, terminal_access
from .backtest import CONTROL_TIMEOUT, accepts_gzip, dumps, error_of, loads
from .config import LIVE
from .principal import Principal, beta_only
from .screener import ScreenerWorker, WorkerNotReady, WorkerTimeout, WorkerUnavailable, inflate, inflated

logger = logging.getLogger('edge_bff.pattern_scan')

VIEW = 'pattern_scan.view'
# CONTRACT.md section 2: the timeframes of a scan, in one fixed order (the daily, then the intraday from the longest; the
# page orders its own display). 15m: EXEC-CHART-PATTERNS PS-R3, CP63 (the user 2026-12-18: "15"; the scheduled scans scan it too)
TIMEFRAMES = ('1D', '4h', '1h', '15m')
DAILY = '1D'                                        # the timeframe read from the price file; every other one has an intraday-{tf} file
PROFILES = ('strict', 'loose')                      # also the scheduled scans' order: Strict first (CP72 (b): both)
# PS-R13, CP72 (a) (the user 2026-12-18: "setiap jam 11 dan setiap jam 3", "yes"): the scheduled scans, WIB, Monday to
# Friday; a change of the times is the user's. 20:30 (the user 2026-12-27, "Mulai bangun", told that the AI Screener needs one more
# in the evening; EXEC UD929): after the publisher's evening runs of 19:00 and 19:30, so the patterns are of the prices' own day
SCHEDULE_WIB = ('11:00', '15:00', '20:30')
# the `source` the scheduled scans store (results and events): the table's CHECK (migration 20261217_020) names it so, from
# CP56's hourly scan the schedule replaced; a Screen stores 'screen'
SCHEDULED_SOURCE = 'hourly'
KEY = re.compile(r'[0-9a-f]{16,64}')                # a scan key (32 hex); hexadecimal only
WORKER_KEY_HEADER = 'x-pattern-worker-key'          # the worker's server.ts KEY_HEADER
# The worker's refusals edge-bff passes on, each at its status (CONTRACT.md section 2). Any other 4xx, a 5xx or an answer
# that is not JSON is outside its API: 503 PATTERN_SCAN_UNAVAILABLE.
RELAYED = {'INVALID_INPUT': 422, 'TIMEFRAME_UNAVAILABLE': 400, 'NOT_FOUND': 404, 'DATA_UNAVAILABLE': 424,
           'DATA_INTEGRITY': 424, 'REQUEST_TOO_LARGE': 413}
# Not derivable: the Retry-After of a SCREENER_NOT_READY that names no wait (the worker loads its publication in seconds
# to a minute)
RETRY_SECONDS = 10
STATE_SECONDS = 60          # terminal-api's /state read again at most this often (terminal-api re-reads state.json each 60 s)
TICK_SECONDS = 60           # the loop: the port's deliveries every tick, and whether a slot of SCHEDULE_WIB is due
SCAN_DEADLINE_SECONDS = 1200  # a scheduled scan of one timeframe (the worker's 1h or 15m scan: about 4.5 minutes of one core)
POLL_SECONDS = 5            # a scheduled scan asks the worker for its progress this often; a page silent this long is taken over (finish)
FINISH_TRIES = 6            # failed answers in a row after which a timeframe of a screen left by its page is given up (half a minute; said in the log)
BEHIND_SECONDS = 120        # a screen waits this long for a worker that still holds an older publication than terminal-api names, then takes its answer
SLOT_AGAIN_SECONDS = 300    # a slot whose scan could not run, or left a timeframe failed, is tried again after this long
SLOT_TRIES = 3              # and with failed timeframes at most this many times (terminal-api unreadable: until the next slot)
CLAIM_STALE_MINUTES = 30    # a claim no result followed: another instance may take it again
KEEP_RESULTS = 2            # the newest and the one before it, per timeframe and profile (the "new since" comparison)
SESSIONS_KEEP = 256         # the page's scans held in this process (a restart forgets them: the page posts again)
MERGED_KEEP = 8             # merged answers kept packed (the page's open reads the same one)
EVENT_NEW_MAX = 2000        # new patterns one event carries at most (the rest counted in `truncated`)
DELIVER_PER_TICK = 20
DELIVER_TIMEOUT = 15
WIB = timezone(timedelta(hours=7))
# CP212 (the user 2026-12-25: "Ya, perbaiki"; ERRORS M1338): the chart pattern engine this build was made with, written from
# the engine's files by scripts/build_chart_patterns_identity.mjs (the pattern-worker's own rule, its version.ts); the image
# copies catalog/ beside app/. So a changed engine is known from the deploy, not only from its first scan
IDENTITY_FILE = Path(__file__).resolve().parent.parent / 'catalog' / 'chart_patterns.json'
ENGINE_SWAP_MINUTES = 15    # a deploy replaces edge-bff and the pattern-worker one after the other, within minutes
EVENT_KIND = 'pattern_scan.finished'
MESSAGES = {
    'PATTERN_SCAN_DISABLED': 'Pattern Scan is switched off on this environment (no pattern-worker is configured).',
    'PATTERN_SCAN_UNAVAILABLE': 'The pattern scan service cannot be reached; retry shortly.',
    'NOT_FOUND': 'This scan is no longer held (a new publication or a restart); press Screen again.',
    'NOT_STORED': 'No scan of these timeframes is stored yet; press Screen to scan them.',
}


class PatternScanError(Exception):
    """An answer in the contract's error shape with its HTTP status (and headers: Retry-After)."""
    def __init__(self, status, error, headers=None):
        self.status, self.error, self.headers = status, error, headers
        super().__init__(error.get('code'))


class NotStored(Exception):
    """The results table is not there yet (the migration not applied): nothing stored, nothing claimed."""


def failure(code, status, field=None, message=None, details=None, headers=None):
    error = {'code': code, **({'field': field} if field else {}), 'message': message or MESSAGES[code],
             **({'details': details} if details else {})}
    return PatternScanError(status, error, headers)


def invalid(field, message):
    return failure('INVALID_INPUT', 422, field, message)


def built_engine(path=IDENTITY_FILE):
    """The engine identity of this build ('' when the file cannot be read, logged: the engine is then learnt from a scan
    alone, as before CP212)."""
    try:
        engine = json.loads(path.read_text(encoding='utf-8'))['engine']
        if isinstance(engine, str) and re.fullmatch(r'cp-[0-9a-f]{16}', engine):
            return engine
    except (OSError, ValueError, KeyError, TypeError):
        pass
    logger.warning(json.dumps({'event': 'pattern_scan_identity_unreadable', 'file': path.name}))
    return ''


def engine_now(last, built, started):
    """The engine a stored result must be of to count as fresh (CP60 B, CP212). `last`: the newest finished scan of any
    timeframe and profile {engine, finished_at} or None; `built`: this build's engine; `started`: when this process began.
    The build's engine, until the worker itself has said otherwise: a scan that ended later than ENGINE_SWAP_MINUTES after
    this process began tells what the worker runs now. That is another engine only when the two are deployed apart (the live
    site on older code beside the shared worker, a worker rolled back alone), and without this rule such a site would scan
    again at every Screen."""
    if not last:
        return built
    if not built or last['finished_at'] >= started + timedelta(minutes=ENGINE_SWAP_MINUTES):
        return last['engine']
    return built


def scan_body(raw):
    """{timeframes, profile} of a scan request, in the page's order; 422 INVALID_INPUT naming the field otherwise."""
    try:
        body = loads(raw or b'null')
    except ValueError:
        raise invalid('body', 'The body is not JSON (no NaN or Infinity, no unpaired surrogate).')
    if not isinstance(body, dict):
        raise invalid('body', 'The body is a JSON object {"timeframes": [...], "profile": "strict" | "loose"}.')
    extra = sorted(set(body) - {'timeframes', 'profile'})
    if extra:
        raise invalid(extra[0], f'{extra[0]} is not a field of a pattern scan (timeframes, profile).')
    return {'timeframes': checked_timeframes(body.get('timeframes')), 'profile': checked_profile(body.get('profile'))}


def checked_timeframes(tfs):
    if (not isinstance(tfs, list) or not 1 <= len(tfs) <= len(TIMEFRAMES) or any(t not in TIMEFRAMES for t in tfs)
            or len(set(tfs)) != len(tfs)):
        raise invalid('timeframes', f'timeframes is a list of 1 to {len(TIMEFRAMES)} different timeframes of {", ".join(TIMEFRAMES)} '
                                    '(right: ["1D", "4h"]; wrong: ["1D", "1D"] or ["1d"]).')
    return [t for t in TIMEFRAMES if t in tfs]


def checked_profile(profile):
    if profile not in PROFILES:
        raise invalid('profile', 'profile is strict or loose.')
    return profile


def checked_candles(params):
    """{timeframe: tickers} of a /candles request's parameters: one a timeframe (4h=BBCA,TLKM), CANDLE_TICKERS in all."""
    asked = {}
    for name, value in params:
        if name == 'profile':
            continue
        if name not in TIMEFRAMES or name in asked:
            raise invalid(name[:40], f'the stocks are named by timeframe, each once: {", ".join(TIMEFRAMES)} (right: 4h=BBCA,TLKM&1D=BBCA; '
                                     'wrong: tickers=BBCA or 4H=BBCA).')
        asked[name] = list(dict.fromkeys(value.split(',')))
        if any(not CANDLE_TICKER.fullmatch(t) for t in asked[name]):
            raise invalid(name, f'{name} is stock codes with a comma between them (right: {name}=BBCA,TLKM; wrong: {name}=bbca or an empty list).')
    if not 1 <= sum(len(x) for x in asked.values()) <= CANDLE_TICKERS:
        raise invalid('timeframes', f'ask 1 to {CANDLE_TICKERS} stocks in all, by timeframe (right: 4h=BBCA,TLKM&1D=BBCA).')
    return asked


# ---- the data versions (CP56) ---------------------------------------------------------------------------------------

def data_version(tf, price_sha, intraday_sha):
    """The worker's patterns.ts dataVersion: sha256("<tf>|<price sha256>|<intraday sha256 or ''>"), 32 hex."""
    return hashlib.sha256(f'{tf}|{price_sha}|{intraday_sha or ""}'.encode()).hexdigest()[:32]


def data_versions(state):
    """{tf: data version} of every timeframe a publication state (terminal-api GET /state) serves: 1D with its price
    file, the intraday ones of TIMEFRAMES (4h, 1h, 15m) with their intraday-{tf} files; {} without a price file."""
    index = state.get('xsection') if isinstance(state, dict) else None
    index = index if isinstance(index, dict) else {}
    price = (index.get('price') or {}).get('sha256') if isinstance(index.get('price'), dict) else None
    if not isinstance(price, str) or not price:
        return {}
    out = {DAILY: data_version(DAILY, price, None)}
    for tf in (t for t in TIMEFRAMES if t != DAILY):
        e = index.get(f'intraday-{tf}')
        if isinstance(e, dict) and isinstance(e.get('sha256'), str) and e['sha256']:
            out[tf] = data_version(tf, price, e['sha256'])
    return out


def moment(text):
    """An ISO time (state.json finished_at, a result's published_at) as an aware datetime, or None."""
    if not isinstance(text, str):
        return None
    try:
        m = datetime.fromisoformat(text.replace('Z', '+00:00'))
    except ValueError:
        return None
    return m if m.tzinfo else m.replace(tzinfo=timezone.utc)


def due_slot(now):
    """The time of SCHEDULE_WIB a scheduled scan is due for at `now` (aware, WIB): the latest one that has passed today, on
    an exchange day (Monday to Friday, WIB); None before the first one and on a weekend. A slot of an earlier day is never
    due: its data is the next slot's, and outside the schedule only a Screen scans (PS-R13)."""
    local = now.astimezone(WIB)
    if local.weekday() >= 5:
        return None
    times = [local.replace(hour=int(h), minute=int(m), second=0, microsecond=0)
             for h, m in (t.split(':') for t in SCHEDULE_WIB)]
    passed = [t for t in times if t <= local]
    return max(passed) if passed else None


# ---- the port's new patterns (CP57) ---------------------------------------------------------------------------------

NEW_FIELDS = ('ticker', 'tf', 'id', 'type', 'dir', 'stage', 'textbook', 'close', 'breakout', 'target', 'invalidation',
              't_start', 't_seen', 't_complete', 't_confirmed')


def new_patterns(rows, as_of, previous_as_of):
    """The patterns of a scan new since the previous scan of the same timeframe and profile, whose newest bar was
    previous_as_of: newly confirmed (confirmed after it, still confirmed or already at its target) and newly forming
    (first seen after it, not confirmed, forming or awaiting its breakout). The engine is causal, so a pattern first seen
    or confirmed after that bar was not so in the previous scan. Without a previous scan, those of the newest bar
    (as_of). Bar keys compare as text (YYYY-MM-DD, YYYY-MM-DD HH:MM)."""
    def after(k):
        return isinstance(k, str) and (k > previous_as_of if previous_as_of else k >= (as_of or ''))
    out = []
    for r in rows:
        if not isinstance(r, dict):
            continue
        if r.get('t_confirmed') is not None:
            change = 'confirmed' if after(r['t_confirmed']) and r.get('stage') in ('confirmed', 'reached') else None
        else:
            change = 'forming' if r.get('stage') in ('forming', 'awaiting') and after(r.get('t_seen')) else None
        if change:
            out.append({'change': change, **{k: r.get(k) for k in NEW_FIELDS}})
    return out


def merged_result(profile, results):
    """One result of several timeframes' results (each the worker's one-timeframe result), in the page's order."""
    results = sorted(results, key=lambda r: TIMEFRAMES.index(next(iter(r['timeframes']))))
    engines = sorted({r.get('engine') for r in results if r.get('engine')})
    published = sorted((r.get('published_at') for r in results if r.get('published_at')), key=lambda x: moment(x) or datetime.min.replace(tzinfo=timezone.utc))
    return {'profile': profile, 'engine': engines[0] if len(engines) == 1 else ','.join(engines),
            'published_at': published[-1] if published else None,
            'timeframes': {tf: meta for r in results for tf, meta in r['timeframes'].items()},
            'patterns': [p for r in results for p in r.get('patterns', [])]}


def candles_of_plan(p, tf, tickers):
    """The stocks of `tickers` whose packed candles this principal may read (terminal_access.capabilities, the object
    terminal-api cuts by): none of a dataset the plan does not hold or with a history window, only the plan's stocks."""
    caps = terminal_access.capabilities(p)
    if caps['admin']:
        return tickers
    holds = caps['datasets'] == terminal_access.EVERYTHING or ('price' if tf == DAILY else 'intraday') in caps['datasets']
    if not holds or caps['history_days'] is not None:
        return []
    return tickers if caps['tickers'] == terminal_access.EVERYTHING else [t for t in tickers if t in caps['tickers']]


def packs_of(candles, tf):
    """[(ticker, zlib of its JSON)] of a worker result's `candles` {tf: {ticker: pack}} (CP241); what is not of that form is left
    out (a worker before the change sends none), and so is a pack over CANDLE_BYTES: the chart then reads the published files."""
    packs = candles.get(tf) if isinstance(candles, dict) else None
    out = []
    for ticker, pack in (packs.items() if isinstance(packs, dict) else ()):
        if isinstance(pack, dict) and CANDLE_TICKER.fullmatch(str(ticker)):
            data = zlib.compress(json.dumps(pack, separators=(',', ':'), allow_nan=False).encode(), 6)
            if len(data) <= CANDLE_BYTES:
                out.append((ticker, data))
    return out


class KeptCandles:
    """The packed candles of the newest result of each timeframe and profile, in memory (CP241; about 2 KB a stock, 6 to 8 MB with
    every timeframe and both profiles). Requests read it and nothing else; it is filled beside them: by a scan that ends in
    this process (put), after a start and at the loop's tick when a newer result is stored (refresh)."""

    def __init__(self, results):
        self.results, self.held, self.task, self.asked_at = results, {}, None, -1e18

    def put(self, tf, profile, result_id, version, packs):
        self.held[(tf, profile)] = (result_id, version, packs)
        logger.info(json.dumps({'event': 'pattern_scan_candles_held', 'timeframe': tf, 'profile': profile, 'result_id': result_id,
                                'stocks': len(packs), 'bytes': sum(map(len, packs.values()))}))

    async def refresh(self):
        """The newest stored results' candles that are not held yet, read once; nothing raises."""
        try:
            held = {k: v[0] for k, v in self.held.items()}
            for tf, profile, result_id, version, packs in await asyncio.to_thread(self.results.candles_newer, held):
                # the table says which result is the newest (by its publication, not by its id: a claim's row is older than its
                # result); what a scan put here while the table was read stays
                if self.held.get((tf, profile), (None,))[0] == held.get((tf, profile)):
                    self.put(tf, profile, result_id, version, packs)
        except (NotStored, psycopg.Error) as e:
            logger.warning(json.dumps({'event': 'pattern_scan_candles_unreadable', 'error': type(e).__name__}))

    def soon(self):
        """A request found a timeframe not held (the first seconds after a start): the table is read beside it, never for it."""
        if (self.task is None or self.task.done()) and time.monotonic() - self.asked_at > CANDLES_AGAIN:
            self.asked_at, self.task = time.monotonic(), asyncio.get_running_loop().create_task(self.refresh())

    def pack(self, tf, profile, result_id, ticker):
        """One stock's packed candles of one stored result, or None: not kept, or of another result than the one asked about."""
        held = self.held.get((tf, profile))
        if held is None or str(held[0]) != str(result_id):
            self.soon()
            return None
        return loads(zlib.decompress(held[2][ticker])) if ticker in held[2] else None

    def body(self, profile, asked):
        """The JSON bytes of /candles for {timeframe: tickers}, from memory."""
        tfs = {tf: self.held[(tf, profile)] for tf in asked if (tf, profile) in self.held}
        packs = ','.join(f'{json.dumps(tf)}:{{{",".join(f"{json.dumps(t)}:{zlib.decompress(held[2][t]).decode()}" for t in asked[tf] if t in held[2])}}}'
                         for tf, held in tfs.items())
        return (f'{{"profile":{json.dumps(profile)},"versions":{json.dumps({tf: held[1] for tf, held in tfs.items()}, separators=(",", ":"))},'
                f'"candles":{{{packs}}}}}').encode()


def result_of(raw):
    """The one-timeframe result of a worker answer's JSON bytes ({state: done, key, result}), checked enough to store:
    one timeframe with its data version and as_of; ValueError otherwise."""
    answer = loads(raw)
    result = answer.get('result') if isinstance(answer, dict) else None
    tfs = result.get('timeframes') if isinstance(result, dict) else None
    if not isinstance(tfs, dict) or len(tfs) != 1 or next(iter(tfs)) not in TIMEFRAMES:
        raise ValueError('a stored result names one timeframe')
    meta = next(iter(tfs.values()))
    if not isinstance(meta, dict) or not re.fullmatch(r'[0-9a-f]{32}', str(meta.get('data_version'))) or not isinstance(meta.get('as_of'), str):
        raise ValueError('a stored result names its data version and its newest bar')
    if not isinstance(result.get('patterns'), list) or result.get('profile') not in PROFILES:
        raise ValueError('a stored result has its patterns and profile')
    return result


# ---- the store (migration 20261217_020) -----------------------------------------------------------------------------

FIRST_READ = '/api/pattern-scan/v1/stored?timeframes=15m%2C1h%2C4h%2C1D&profile=strict'
CANDLE_TICKERS = 60                       # stocks one GET /candles may ask: the rows in view and the next ones
# One timeframe's answer at most, as sent and inflated: every pattern of every stock (about 1 KB each) and, since CP241, each stock's
# candles. Measured 2026-12-26: 1D of Loose, 10,340 patterns and 831 stocks' candles, about 18 MB inflated, over the 16 MB of the
# Screener's answers (ERRORS M1430); four times what the largest needs, the Leaderboard's bound for its worker.
ANSWER_BYTES = 64 * 1024 * 1024
CANDLE_BYTES = 65536                      # one stock's pack as kept (zlib; the table's check): a larger one is not kept
CANDLES_AGAIN = 30                        # seconds between two readings of the table that requests ask for
CANDLE_TICKER = re.compile(r'[A-Z0-9][A-Z0-9.-]{0,19}')
RESULT_FIELDS = 'result_id, timeframe, profile, data_version, source, site, finished_at, engine, published_at, as_of, stocks, scanned, patterns, bytes'


def lane_of(url, site):
    """What marks the results of a worker of one site's own ('beta:' for pattern-worker-beta, a copy a new engine is tried on), '' for the shared
    pattern-worker, whose results every site reads. Without it the copy's scan, the newest stored one, would be the live site's page (EXEC-LIVE-PARITY
    stage 4: what is tried on the beta is not felt on the live site)."""
    return f'{site}:' if (urlsplit(url or '').hostname or '').split('.')[0] == f'pattern-worker-{site}' else ''


# a stored row belongs to the lane its engine is marked with
IN_LANE = "(CASE WHEN position(':' in engine) > 0 THEN split_part(engine, ':', 1) || ':' ELSE '' END) = %s"


class PatternStore:
    """edge_bff.pattern_scan_results and pattern_scan_events; shared by every site that asks the same worker (the results are the publication's).
    `lane`: lane_of; it stands before the engine's name in the table and never leaves this class."""

    def __init__(self, store, site, lane=''):
        self.store, self.site, self.lane = store, site, lane

    def bare(self, row):
        return row and {**row, 'engine': row['engine'][len(self.lane):]}

    @contextmanager
    def connect(self):
        try:
            with self.store.connect() as c:
                yield c
        except psycopg.errors.UndefinedTable as e:
            raise NotStored() from e

    def newest(self, tf, profile, offset=0):
        """The newest stored result of a timeframe and profile (the one before it with offset 1), without its bytes."""
        with self.connect() as c:
            return self.bare(c.execute(f'''SELECT {RESULT_FIELDS} FROM edge_bff.pattern_scan_results WHERE timeframe=%s AND profile=%s
                AND {IN_LANE} AND state='done' ORDER BY published_at DESC, result_id DESC OFFSET %s LIMIT 1''', (tf, profile, self.lane, offset)).fetchone())

    def result(self, result_id):
        """The gzip bytes of a stored result, or None when it is gone (only the newest two are kept)."""
        with self.connect() as c:
            row = c.execute("SELECT result FROM edge_bff.pattern_scan_results WHERE result_id=%s AND state='done'", (result_id,)).fetchone()
        return bytes(row['result']) if row else None

    def candles_newer(self, held):
        """[(timeframe, profile, result_id, data_version, {ticker: pack})] of the newest stored results whose id is not the one in
        `held` ({(timeframe, profile): result_id}); [] before the table's migration (CP241). Never called by a request that a
        person waits for (KeptCandles.refresh)."""
        try:
            with self.connect() as c:
                rows = c.execute(f"""SELECT DISTINCT ON (timeframe, profile) timeframe, profile, result_id, data_version
                    FROM edge_bff.pattern_scan_results WHERE state='done' AND {IN_LANE}
                    ORDER BY timeframe, profile, published_at DESC, result_id DESC""", (self.lane,)).fetchall()
                return [(x['timeframe'], x['profile'], x['result_id'], x['data_version'], {k['ticker']: bytes(k['pack']) for k in c.execute(
                    'SELECT ticker, pack FROM edge_bff.pattern_scan_candles WHERE result_id=%s', (x['result_id'],)).fetchall()})
                    for x in rows if held.get((x['timeframe'], x['profile'])) != x['result_id']]
        except NotStored:
            return []

    def last_engine(self):
        """CP60 B: {engine, finished_at} of the newest finished scan of any timeframe and profile, the engine the worker
        reported last (None before any)."""
        with self.connect() as c:
            return self.bare(c.execute(f"""SELECT engine, finished_at FROM edge_bff.pattern_scan_results WHERE state='done' AND {IN_LANE}
                ORDER BY finished_at DESC, result_id DESC LIMIT 1""", (self.lane,)).fetchone())

    def handled(self, slot):
        """PS-R13, the missed-run rule: {(timeframe, profile)} that a scheduled scan (or a Screen) has handled since the slot
        began, by any instance: a finished result claimed or marked at or after it, or a claim of it younger than
        CLAIM_STALE_MINUTES (a scan another instance is running). A claim older than that is a scan that stopped (its
        instance restarted): not handled, so the slot's scan takes it over."""
        with self.connect() as c:
            rows = c.execute(f'''SELECT DISTINCT timeframe, profile FROM edge_bff.pattern_scan_results WHERE claimed_at >= %s AND {IN_LANE}
                AND (state = 'done' OR claimed_at >= now() - make_interval(mins => %s))''', (slot, self.lane, CLAIM_STALE_MINUTES)).fetchall()
        return {(r['timeframe'], r['profile']) for r in rows}

    def mark(self, result_id):
        """PS-R13: a finished result a scheduled scan found fresh, marked for the slot (its claimed_at: on a finished row, when
        a scheduled scan last claimed or found it), so a restart within the slot does not scan its timeframe again."""
        with self.connect() as c:
            c.execute("UPDATE edge_bff.pattern_scan_results SET claimed_at = now() WHERE result_id = %s AND state = 'done'", (result_id,))

    def claim(self, tf, profile, version, source, engine=None):
        """A scheduled scan's claim of (timeframe, profile, data version): the new row's id, or the id of a claim no result
        followed for CLAIM_STALE_MINUTES; None while another instance holds it or the result of this version (and of
        `engine`, when known) is stored. Taken under the lock save() holds for the same timeframe and profile, and the
        stored result read inside it: an instance that found no result, then lost the race to another that stored one
        (its claim's row became the result, so the claim's key was free again), does not scan the same version twice
        (CI run 50462112904, the scheduled test's two instances: ERRORS M962)."""
        with self.connect() as c:
            c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))', (f'pattern_scan:{tf}:{profile}',))
            row = c.execute(f'''INSERT INTO edge_bff.pattern_scan_results (timeframe, profile, data_version, state, source, site, engine)
                SELECT %s, %s, %s, 'running', %s, %s, %s
                WHERE NOT EXISTS (SELECT 1 FROM edge_bff.pattern_scan_results WHERE timeframe=%s AND profile=%s
                    AND data_version=%s AND state='done' AND {IN_LANE} AND (%s = '' OR engine=%s))
                ON CONFLICT (timeframe, profile, data_version, engine) DO UPDATE SET claimed_at=now(), source=EXCLUDED.source, site=EXCLUDED.site
                WHERE edge_bff.pattern_scan_results.state='running'
                  AND edge_bff.pattern_scan_results.claimed_at < now() - make_interval(mins => %s)
                RETURNING result_id''', (tf, profile, version, source, self.site, self.lane, tf, profile, version, self.lane, engine or '',
                                          self.lane + (engine or ''), CLAIM_STALE_MINUTES)).fetchone()
        return row['result_id'] if row else None

    def release(self, result_id):
        """A claim given up (the scan failed): the next slot (or a restart within this one) may claim it again."""
        with self.connect() as c:
            c.execute("DELETE FROM edge_bff.pattern_scan_results WHERE result_id=%s AND state='running'", (result_id,))

    def save(self, result, gz, source, previous, new, truncated, candles=()):
        """One finished scan stored with its port event, in one transaction: (result_id, event_id; 0 for a site's own copy of the
        worker, whose scans are no one else's news), or (the stored
        result's id, None) when this data version is stored already (another site or the Screen stored it first), or
        (None, None) for a publication older than the newest stored one (never replaces it). A running claim of the same
        version becomes this result. Then only the newest KEEP_RESULTS of the timeframe and profile stay, and claims a day
        old go. `candles` ([(ticker, pack)], CP241) are kept with this result in place of the ones before; the page and
        the port never wait for them (no table, no candles)."""
        tf, meta = next(iter(result['timeframes'].items()))
        profile, version = result['profile'], meta['data_version']
        published = moment(result.get('published_at')) or datetime.now(timezone.utc)
        with self.connect() as c:
            # one writer per timeframe and profile at a time (a lock of this transaction), so the newest and the event's
            # "previous" are read once and agree
            c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))', (f'pattern_scan:{tf}:{profile}',))
            top = c.execute(f'''SELECT result_id, published_at FROM edge_bff.pattern_scan_results WHERE timeframe=%s AND profile=%s
                AND {IN_LANE} AND state='done' ORDER BY published_at DESC, result_id DESC LIMIT 1''', (tf, profile, self.lane)).fetchone()
            if top and top['published_at'] > published:
                return None, None
            engine = (self.lane + (str(result.get('engine') or '') or 'unknown'))[:64]
            # CP60 B: one finished row per data version and engine; a claim of this version (no engine yet) becomes the result
            kept = c.execute('''SELECT result_id FROM edge_bff.pattern_scan_results WHERE timeframe=%s AND profile=%s
                AND data_version=%s AND engine=%s AND state='done' LIMIT 1''', (tf, profile, version, engine)).fetchone()
            if kept:
                return kept['result_id'], None
            values = (source, self.site, engine, published, meta['as_of'][:16], int(meta.get('stocks') or 0),
                      int(meta.get('scanned') or 0), len(result['patterns']), len(gz), gz)
            row = c.execute(f'''UPDATE edge_bff.pattern_scan_results SET state='done', source=%s, site=%s, finished_at=now(), engine=%s,
                    published_at=%s, as_of=%s, stocks=%s, scanned=%s, patterns=%s, bytes=%s, result=%s
                WHERE result_id=(SELECT result_id FROM edge_bff.pattern_scan_results WHERE timeframe=%s AND profile=%s
                    AND data_version=%s AND engine=%s AND state='running' LIMIT 1)
                RETURNING {RESULT_FIELDS}''', (*values, tf, profile, version, self.lane)).fetchone()
            if row is None:
                row = c.execute(f'''INSERT INTO edge_bff.pattern_scan_results (timeframe, profile, data_version, state, source, site,
                        finished_at, engine, published_at, as_of, stocks, scanned, patterns, bytes, result)
                    VALUES (%s, %s, %s, 'done', %s, %s, now(), %s, %s, %s, %s, %s, %s, %s, %s)
                    RETURNING {RESULT_FIELDS}''', (tf, profile, version, *values)).fetchone()
            # `previous` is the stored scan the new patterns were taken against (finished read it before this lock): the event
            # names that one, also when another result was stored meanwhile
            event = event_of(row, previous, new, truncated)
            ev = {'event_id': 0} if self.lane else c.execute('''INSERT INTO edge_bff.pattern_scan_events (result_id, previous_result_id, timeframe, profile, data_version,
                    as_of, published_at, source, site, new_count, event) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING event_id''', (row['result_id'], previous['result_id'] if previous else None, tf, profile, version,
                                        row['as_of'], published, source, self.site, len(new), Jsonb(event))).fetchone()
            c.execute(f'''DELETE FROM edge_bff.pattern_scan_results WHERE timeframe=%s AND profile=%s AND state='done' AND {IN_LANE}
                AND result_id NOT IN (SELECT result_id FROM edge_bff.pattern_scan_results WHERE timeframe=%s AND profile=%s
                    AND state='done' AND {IN_LANE} ORDER BY published_at DESC, result_id DESC LIMIT %s)''',
                      (tf, profile, self.lane, tf, profile, self.lane, KEEP_RESULTS))
            c.execute("DELETE FROM edge_bff.pattern_scan_results WHERE state='running' AND claimed_at < now() - interval '1 day'")
            kept_candles = c.execute("SELECT to_regclass('edge_bff.pattern_scan_candles') IS NOT NULL AS made").fetchone()['made']
            if not self.lane:                                # what a copy that is gone left behind goes a week after its last scan
                left = [r['result_id'] for r in c.execute('''DELETE FROM edge_bff.pattern_scan_results WHERE position(':' in engine) > 0
                    AND state='done' AND finished_at < now() - interval '7 days' RETURNING result_id''').fetchall()]
                if left and kept_candles:
                    c.execute('DELETE FROM edge_bff.pattern_scan_candles WHERE result_id = ANY(%s)', (left,))
            if kept_candles:
                c.execute(f'''DELETE FROM edge_bff.pattern_scan_candles WHERE result_id IN (SELECT result_id FROM edge_bff.pattern_scan_results
                    WHERE timeframe=%s AND profile=%s AND {IN_LANE})''', (tf, profile, self.lane))
                if candles:
                    with c.cursor() as cur, cur.copy('COPY edge_bff.pattern_scan_candles (result_id, ticker, pack) FROM STDIN') as copy:
                        for ticker, pack in candles:
                            copy.write_row((row['result_id'], ticker, pack))
        return row['result_id'], ev['event_id']

    # the port's reading side: the consumer (EXEC-TERMINAL-ALERTS) reads the events in order, by id
    def events(self, after=0, limit=100):
        """The port's events after an event id, oldest first ([{event_id, created_at, ..., event}])."""
        with self.connect() as c:
            return c.execute('''SELECT event_id, created_at, result_id, previous_result_id, timeframe, profile, data_version, as_of,
                published_at, source, site, new_count, event, delivered_at FROM edge_bff.pattern_scan_events WHERE event_id > %s
                ORDER BY event_id LIMIT %s''', (after, max(1, min(limit, 1000)))).fetchall()

    def take_event(self):
        """One event due for sending, claimed for DELIVER_TIMEOUT + 60 s (another instance skips it), or None."""
        with self.connect() as c:
            return c.execute('''UPDATE edge_bff.pattern_scan_events SET attempts=attempts+1,
                    next_attempt_at=now() + make_interval(secs => %s)
                WHERE event_id = (SELECT event_id FROM edge_bff.pattern_scan_events WHERE delivered_at IS NULL
                    AND (next_attempt_at IS NULL OR next_attempt_at <= now()) ORDER BY event_id LIMIT 1 FOR UPDATE SKIP LOCKED)
                RETURNING event_id, created_at, attempts, event''', (DELIVER_TIMEOUT + 60,)).fetchone()

    def sent(self, event_id, ok, error=None, attempts=1):
        """The outcome of one sending: delivered, or the next try after a backoff (1, 2, 4 ... minutes, at most an hour)."""
        with self.connect() as c:
            if ok:
                c.execute('UPDATE edge_bff.pattern_scan_events SET delivered_at=now(), last_error=NULL WHERE event_id=%s', (event_id,))
            else:
                c.execute('''UPDATE edge_bff.pattern_scan_events SET last_error=%s,
                    next_attempt_at=now() + make_interval(mins => %s) WHERE event_id=%s''',
                          ((error or 'failed')[:200], min(60, 2 ** max(0, attempts - 1)), event_id))


def event_of(row, previous, new, truncated):
    """The port's event of a stored result (CONTRACT.md section 5), without its id (the row's), as sent and stored."""
    rid = row['result_id']
    return {
        'schema_version': 1, 'kind': EVENT_KIND,
        'scan': {'id': f'ps_{rid}', 'result_id': rid, 'timeframe': row['timeframe'], 'profile': row['profile'],
                 'data_version': row['data_version'], 'as_of': row['as_of'],
                 'published_at': row['published_at'].isoformat().replace('+00:00', 'Z') if row['published_at'] else None,
                 'engine': row['engine'], 'finished_at': row['finished_at'].isoformat().replace('+00:00', 'Z'),
                 'source': row['source'], 'site': row['site'], 'stocks': row['stocks'], 'scanned': row['scanned'],
                 'patterns': row['patterns'],
                 'result': {'table': 'edge_bff.pattern_scan_results', 'result_id': rid,
                            'route': f'/api/pattern-scan/v1/stored?timeframes={row["timeframe"]}&profile={row["profile"]}'}},
        'previous': ({'id': f'ps_{previous["result_id"]}', 'result_id': previous['result_id'],
                      'data_version': previous['data_version'], 'as_of': previous['as_of']} if previous else None),
        'new': new, 'new_count': len(new) + truncated, 'truncated': truncated,
    }


def signature(key, event_id, stamp, body):
    """x-edge-event-signature: "v1=" + hex HMAC-SHA256(PATTERN_SCAN_EVENT_KEY, "<id>.<timestamp>." + body)."""
    return 'v1=' + hmac.new(key.encode(), f'{event_id}.{stamp}.'.encode() + body, hashlib.sha256).hexdigest()


# ---- the routes' and the loop's work --------------------------------------------------------------------------------

class PatternScan:
    """Pattern Scan of one edge-bff app: the worker (off while PATTERN_WORKER_URL is empty), the stored results, the page's
    scans in this process, the loop of the scheduled scans."""

    def __init__(self, settings, store, worker=None):
        self.settings = settings
        self.results = PatternStore(store, settings.site, lane_of(settings.pattern_worker_url, settings.site))
        self.built, self.started = built_engine(), datetime.now(timezone.utc)      # CP212: engine_now
        self.worker = worker or (ScreenerWorker(settings, url=settings.pattern_worker_url, key=settings.pattern_worker_key,
                                                key_header=WORKER_KEY_HEADER, service='pattern-worker', answer_bytes=ANSWER_BYTES)
                                 if settings.pattern_worker_url else None)
        self.owner = None                          # the site owner's principal, read in a thread (routes sets it)
        self.state_at, self.state = -1e18, None    # terminal-api's /state, kept STATE_SECONDS
        self.state_lock = None
        self.sessions = OrderedDict()              # the page's scans: key -> {profile, tfs, parts, lock, asked_at}
        self.finishing = {}                        # what is scanned -> the task that ends it if its page goes (finish)
        self.packed = OrderedDict()                # merged answers: identity -> (gzip, etag)
        self.candles = KeptCandles(self.results)   # CP241: what /candles answers from
        self.http = None                           # terminal-api and the port's consumer, made on first use
        self.loop = None

    async def aclose(self):
        tasks = list(self.finishing.values())
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        if self.worker:
            await self.worker.aclose()
        if self.http is not None:
            await self.http.aclose()

    def client(self):
        if self.http is None:
            self.http = httpx.AsyncClient(timeout=CONTROL_TIMEOUT, follow_redirects=False, trust_env=False)
        return self.http

    # -- the newest data versions, from terminal-api (never the worker) --
    async def read_state(self):
        """terminal-api's GET /state with the site owner's headers (terminal_access.headers; the owner holds '*', so the
        xsection index is in it); None when it cannot be read."""
        if not self.settings.terminal_url or self.owner is None:
            return None
        try:
            p = await asyncio.to_thread(self.owner)
            r = await self.client().get(f'{self.settings.terminal_url}/api/terminal/v1/state', headers=terminal_access.headers(self.settings, p))
            data = r.json() if r.status_code == 200 else None
        except (httpx.HTTPError, ValueError, terminal_access.Refusal) as e:
            logger.warning(json.dumps({'event': 'pattern_scan_state_unreadable', 'error': type(e).__name__}))
            return None
        if not isinstance(data, dict):
            logger.warning(json.dumps({'event': 'pattern_scan_state_unreadable', 'status': r.status_code}))
            return None
        return data

    async def newest(self, fresh=False):
        """(the publication's finished_at, {tf: data version}) of the publication terminal-api names now, kept
        STATE_SECONDS (fresh: read again); None when it cannot be read."""
        if self.state_lock is None:
            self.state_lock = asyncio.Lock()
        async with self.state_lock:
            if fresh or time.monotonic() - self.state_at > STATE_SECONDS:
                state = await self.read_state()
                if state is not None:
                    versions = data_versions(state)
                    self.state = (state.get('finished_at'), versions) if versions else None
                    self.state_at = time.monotonic()
                elif fresh or self.state is None:
                    self.state = None
            return self.state

    # -- the worker --
    async def ask(self, method, path, body=None):
        """One worker call; its 2xx answer, or its refusal as the contract names it (module docstring)."""
        if not self.worker:
            raise failure('PATTERN_SCAN_DISABLED', 503)
        try:
            answer = await self.worker.call(method, path, body, CONTROL_TIMEOUT, relay=True)
        except WorkerTimeout as e:
            raise PatternScanError(504, e.error)
        except WorkerNotReady:
            raise
        except WorkerUnavailable:
            raise failure('PATTERN_SCAN_UNAVAILABLE', 503)
        if 200 <= answer.status < 300:
            return answer
        found = error_of(answer.data)
        if found and RELAYED.get(found['code']) == answer.status:
            raise PatternScanError(answer.status, found)
        code = found['code'] if found and re.fullmatch(r'[A-Z0-9_]{1,40}', found['code']) else None
        logger.warning(json.dumps({'event': 'pattern_scan_worker_answer_outside_api', 'path': path.split('?')[0],
                                   'status': answer.status, 'code': code}))
        raise failure('PATTERN_SCAN_UNAVAILABLE', 503)

    @staticmethod
    def behind(result, tf, newest):
        """Whether a worker's result is of an older publication than the one terminal-api names (`newest`, as newest() gives it;
        None: not known): the worker is still loading it, and is asked again."""
        early = datetime.min.replace(tzinfo=timezone.utc)
        return newest is not None and result['timeframes'][tf]['data_version'] != newest[1].get(tf) \
            and (moment(result.get('published_at')) or early) < (moment(newest[0]) or early)

    async def read(self, answer):
        """The one-timeframe result of a worker's 200 (result_of)."""
        try:
            raw = answer.raw if answer.raw is not None else await inflated(answer.gz, ANSWER_BYTES)
            return await asyncio.to_thread(result_of, raw)
        except ValueError as e:
            # a finished scan that cannot be read is lost to the page: said with its size, never silently (ERRORS M1430)
            logger.error(json.dumps({'event': 'pattern_scan_answer_unreadable', 'reason': str(e)[:160], 'gzip_bytes': len(answer.gz or b''), 'allowed': ANSWER_BYTES}))
            raise failure('PATTERN_SCAN_UNAVAILABLE', 503)

    async def finished(self, result, source):
        """A worker's result (read) stored with its event: the result and the stored row's id (None when it could not be
        stored: the page is answered from the result in memory)."""
        tf, meta = next(iter(result['timeframes'].items()))
        candles = await asyncio.to_thread(packs_of, result.pop('candles', None), tf)        # kept beside the result, never in it
        try:
            previous = await asyncio.to_thread(self.results.newest, tf, result['profile'])
            if previous and previous['data_version'] == meta['data_version'] and previous['engine'] == result.get('engine'):
                self.candles.soon()
                return result, previous['result_id']             # stored already (another site, another screen)
            new = new_patterns(result['patterns'], meta['as_of'], previous['as_of'] if previous else None)
            truncated = max(0, len(new) - EVENT_NEW_MAX)
            gz = await asyncio.to_thread(gzip.compress, dumps(result), 6)
            rid, event = await asyncio.to_thread(self.results.save, result, gz, source, previous, new[:EVENT_NEW_MAX], truncated, candles)
        except (NotStored, psycopg.Error) as e:
            logger.warning(json.dumps({'event': 'pattern_scan_not_stored', 'timeframe': tf, 'error': type(e).__name__}))
            return result, None
        if event is not None:
            self.candles.put(tf, result['profile'], rid, meta['data_version'], dict(candles))
        else:
            self.candles.soon()                                          # another site stored it first
        logger.info(json.dumps({'event': 'pattern_scan_stored', 'timeframe': tf, 'profile': result['profile'], 'source': source,
                                'data_version': meta['data_version'], 'as_of': meta['as_of'], 'result_id': rid, 'event_id': event,
                                'patterns': len(result['patterns']), 'new': len(new), 'candles': len(candles), 'site': self.settings.site}))
        return result, rid

    # -- the page's scans --
    def hold(self, key, session):
        self.sessions[key] = session
        self.sessions.move_to_end(key)
        while len(self.sessions) > SESSIONS_KEEP:
            self.sessions.popitem(last=False)

    @staticmethod
    def ended(session):
        return all(p['kind'] in ('stored', 'inline') for p in session['parts'].values())

    async def step(self, session):
        """Every part of a page's scan that is not finished asked once more of the worker (part_step), one caller at a time: its
        page's poll or finish. A part that fails keeps no other from being asked, stored and answered: its failures in a row are
        counted on it (`lost`), and the first failure is raised only when no part is going on."""
        async with session.setdefault('lock', asyncio.Lock()):
            session['asked_at'], going, failed = time.monotonic(), 0, None
            for tf, part in list(session['parts'].items()):
                if part['kind'] in ('stored', 'inline'):
                    continue
                if part.get('not_before', 0) <= time.monotonic():
                    try:
                        await self.part_step(session, tf, part)
                    except Exception as e:               # noqa: BLE001 - raised below when nothing else goes on, else counted
                        session['parts'][tf] = {**part, 'lost': part.get('lost', 0) + 1, 'error': e}
                        failed = failed or e
                        continue
                going += 1
            if failed and not going:
                raise failed

    async def part_step(self, session, tf, part):
        """One timeframe: a worker key polled, a pending one posted (the worker was loading); a finished one stored. A key the
        worker no longer holds is posted again."""
        try:
            if part['kind'] == 'worker':
                try:
                    answer = await self.ask('GET', f'/v1/patterns/{part["key"]}')
                except PatternScanError as e:
                    if e.status != 404:
                        raise
                    answer = await self.ask('POST', '/v1/patterns', {'timeframes': [tf], 'profile': session['profile']})
            else:
                answer = await self.ask('POST', '/v1/patterns', {'timeframes': [tf], 'profile': session['profile']})
        except WorkerNotReady as e:
            session['parts'][tf] = {'kind': 'pending', 'retry': e.retry_after}
            return
        if answer.status == 202 and isinstance(answer.data, dict) and KEY.fullmatch(str(answer.data.get('key'))):
            session['parts'][tf] = {'kind': 'worker', 'key': answer.data['key'], 'progress': float(answer.data.get('progress') or 0)}
        elif answer.status == 200:
            result = await self.read(answer)
            if self.behind(result, tf, session.get('newest')) and time.monotonic() - session['begun'] < BEHIND_SECONDS:
                session['parts'][tf] = {'kind': 'pending', 'retry': POLL_SECONDS, 'not_before': time.monotonic() + POLL_SECONDS}
                return
            result, rid = await self.finished(result, 'screen')
            session['parts'][tf] = {'kind': 'stored', 'id': rid} if rid else {'kind': 'inline', 'result': result}
        else:
            raise failure('PATTERN_SCAN_UNAVAILABLE', 503)

    def finish_soon(self, session, versions):
        """One task for what this scan reads (profile, timeframes and their data): a second screen of the same adds none."""
        work = (session['profile'], tuple((tf, versions.get(tf)) for tf in session['tfs']))
        if self.ended(session) or work in self.finishing:
            return
        task = self.finishing[work] = asyncio.get_running_loop().create_task(self.finish(session))
        task.add_done_callback(lambda _: self.finishing.pop(work, None))

    async def finish(self, session):
        """A person's screen brought to its end without its page (CP250, the user 2026-12-26: a screen stays stored when the page is
        closed). While the page asks, nothing is done here; once it has been silent for POLL_SECONDS (a tab closed, a computer asleep)
        the worker is asked from here, which also keeps it awake, and each finished timeframe is stored as for the page."""
        end, lost = time.monotonic() + SCAN_DEADLINE_SECONDS, {}
        open_parts = lambda: {tf: p for tf, p in session['parts'].items() if p['kind'] not in ('stored', 'inline')}       # noqa: E731
        while any(lost.get(tf, 0) < FINISH_TRIES for tf in open_parts()) and time.monotonic() < end:
            await asyncio.sleep(POLL_SECONDS)
            if time.monotonic() - session['asked_at'] < POLL_SECONDS:
                continue
            try:
                await self.step(session)
            except Exception:                            # noqa: BLE001 - counted on its part (step), and said below when it does not pass
                pass
            for tf, p in open_parts().items():
                lost[tf] = lost.get(tf, 0) + 1 if p.get('lost') else 0
        left = open_parts()
        if left:
            logger.warning(json.dumps({'event': 'pattern_scan_left_unfinished', 'profile': session['profile'], 'timeframes': list(left),
                                       'error': next((type(p['error']).__name__ for p in left.values() if p.get('error')), None)}))

    async def answer(self, request, key, session):
        """200 with the merged result once every part is finished, else 202 with the share scanned."""
        parts = session['parts']
        if self.ended(session):
            gz, etag = await self.merged(session['profile'], parts, key)
            return self.packed_response(request, gz, etag)
        shares = {tf: 1.0 if p['kind'] in ('stored', 'inline') else round(min(p.get('progress', 0.0), 0.999), 3) for tf, p in parts.items()}
        return JSONResponse(status_code=202, content={'state': 'running', 'key': key, 'progress': round(min(sum(shares.values()) / len(shares), 0.999), 3),
                                                      'timeframes': shares},      # CP246: 1 = that timeframe is finished and stored
                            headers={'Cache-Control': 'private, no-store'})

    async def merged(self, profile, parts, key, extra=None):
        """The gzip bytes and ETag of {state: done, key, result} over the finished parts (stored rows read by id)."""
        ident = json.dumps([profile, key, [[tf, p.get('id') if p['kind'] == 'stored' else id(p['result'])] for tf, p in parts.items()], extra],
                           sort_keys=True)
        if ident in self.packed:
            self.packed.move_to_end(ident)
            return self.packed[ident]
        results = []
        for tf, p in parts.items():
            if p['kind'] == 'inline':
                results.append(p['result'])
                continue
            gz = await asyncio.to_thread(self.results.result, p['id'])
            if gz is None:                                   # replaced meanwhile (only two are kept): scan it again
                raise failure('NOT_FOUND', 404, 'key')
            results.append(await asyncio.to_thread(lambda b: loads(inflate(b, ANSWER_BYTES)), gz))
        body = {'state': 'done', 'key': key, 'result': merged_result(profile, results), **(extra or {})}
        raw = await asyncio.to_thread(dumps, body)
        out = (await asyncio.to_thread(gzip.compress, raw, 6), '"' + hashlib.sha256(raw).hexdigest() + '"')
        self.packed[ident] = out
        while len(self.packed) > MERGED_KEEP:
            self.packed.popitem(last=False)
        return out

    @staticmethod
    def packed_response(request, gz, etag):
        headers = {'Vary': 'Accept-Encoding', 'Cache-Control': 'private, no-store', 'ETag': etag}
        if accepts_gzip(request):
            return Response(gz, media_type='application/json', headers={**headers, 'Content-Encoding': 'gzip'})
        return Response(gzip.decompress(gz), media_type='application/json', headers=headers)

    async def current_engine(self):
        """CP60 B, CP212: the engine a stored result must be of (engine_now; '' when the table cannot be read)."""
        try:
            return engine_now(await asyncio.to_thread(self.results.last_engine), self.built, self.started)
        except (NotStored, psycopg.Error):
            return ''

    @staticmethod
    def fresh(row, version, engine):
        """A stored row of the newest data and of the engine that makes results now (CP60 B, CP212: engine_now)."""
        return row is not None and row['data_version'] == version and (not engine or row['engine'] == engine)

    async def stored_parts(self, tfs, profile):
        """{tf: the newest stored row} of the timeframes that have one ({} without the table)."""
        out = {}
        try:
            for tf in tfs:
                row = await asyncio.to_thread(self.results.newest, tf, profile)
                if row:
                    out[tf] = row
        except (NotStored, psycopg.Error) as e:
            logger.warning(json.dumps({'event': 'pattern_scan_store_unreadable', 'error': type(e).__name__}))
        return out

    async def start_scan(self, request, tfs, profile):
        """POST /scan (module docstring)."""
        newest = await self.newest()
        if newest is not None:
            missing = [tf for tf in tfs if tf not in newest[1]]
            if missing:
                served = [tf for tf in TIMEFRAMES if tf in newest[1]]
                raise failure('TIMEFRAME_UNAVAILABLE', 400, 'timeframes',
                              f'This publication does not serve the {", ".join(missing)} bars; choose among {", ".join(served)}.',
                              {'timeframes': missing, 'served': served})
        stored, engine = await self.stored_parts(tfs, profile), await self.current_engine()
        parts = {tf: {'kind': 'stored', 'id': stored[tf]['result_id']} if newest is not None
                 and self.fresh(stored.get(tf), newest[1].get(tf), engine) else {'kind': 'pending'} for tf in tfs}
        if all(p['kind'] == 'stored' for p in parts.values()):
            key = hashlib.sha256(json.dumps([profile, [[tf, p['id']] for tf, p in parts.items()]]).encode()).hexdigest()[:32]
        else:
            if not self.worker:
                raise failure('PATTERN_SCAN_DISABLED', 503)
            key = secrets.token_hex(16)
        session = {'profile': profile, 'tfs': tfs, 'parts': parts, 'newest': newest, 'begun': time.monotonic()}
        await self.step(session)
        self.hold(key, session)
        self.finish_soon(session, newest[1] if newest is not None else {})
        return await self.answer(request, key, session)

    async def poll(self, request, key):
        """GET /scan/{key} (module docstring)."""
        session = self.sessions.get(key)
        if session is None:
            raise failure('NOT_FOUND', 404, 'key', 'This server holds no scan with this key (a restart); press Screen again.')
        self.sessions.move_to_end(key)
        await self.step(session)
        return await self.answer(request, key, session)

    async def stored(self, request, tfs, profile):
        """GET /stored (module docstring): the newest stored result of each timeframe, whatever its data."""
        rows = await self.stored_parts(tfs, profile)
        if not rows:
            return JSONResponse({'state': 'none', 'key': None, 'stored': {}, 'message': MESSAGES['NOT_STORED']},
                                headers={'Cache-Control': 'private, no-store'})
        newest, engine = await self.newest(), await self.current_engine()
        facts = {tf: {'data_version': r['data_version'], 'finished_at': r['finished_at'].isoformat().replace('+00:00', 'Z'),
                      'fresh': None if newest is None else self.fresh(r, newest[1].get(tf), engine)} for tf, r in rows.items()}
        parts = {tf: {'kind': 'stored', 'id': r['result_id']} for tf, r in rows.items()}
        key = hashlib.sha256(json.dumps([profile, [[tf, p['id']] for tf, p in parts.items()]]).encode()).hexdigest()[:32]
        gz, etag = await self.merged(profile, parts, key, {'stored': facts})
        self.hold(key, {'profile': profile, 'tfs': list(rows), 'parts': parts})
        return self.packed_response(request, gz, etag)

    # -- the scheduled scans (PS-R13; CP56 (b)) --
    def served(self):
        """Whether this site serves the tab to someone (the beta always; the live site once the tab is released)."""
        return self.settings.site != LIVE or not beta_only(VIEW)

    def start_loop(self):
        """The loop, or None: without a worker, where the tab is not served, or switched off."""
        if not self.worker or not self.served() or not self.settings.pattern_scan_loop_enabled:
            return None
        self.loop = PatternScanLoop(self)
        return self.loop

    async def scan_to_end(self, tf, profile, version, finished_at):
        """One timeframe's scan of one profile at the worker to its end (a scheduled scan): POST, then its key polled; a
        worker still loading is asked again after its wait; an answer of an older publication than terminal-api names (the
        worker refreshing) is asked again. (the stored row's id or None when it could not be stored, the data version
        scanned)."""
        end, key = time.monotonic() + SCAN_DEADLINE_SECONDS, None
        while time.monotonic() < end:
            try:
                answer = await (self.ask('GET', f'/v1/patterns/{key}') if key else
                                self.ask('POST', '/v1/patterns', {'timeframes': [tf], 'profile': profile}))
            except WorkerNotReady as e:
                key = None
                await asyncio.sleep(min(e.retry_after or RETRY_SECONDS, 60))
                continue
            except PatternScanError as e:
                if e.status != 404:
                    raise
                key = None
                continue
            if answer.status == 202:
                key = answer.data.get('key') if isinstance(answer.data, dict) else None
                await asyncio.sleep(POLL_SECONDS)
                continue
            result = await self.read(answer)
            if self.behind(result, tf, (finished_at, {tf: version})):
                key = None
                await asyncio.sleep(POLL_SECONDS)
                continue
            _, rid = await self.finished(result, SCHEDULED_SOURCE)
            return rid, result['timeframes'][tf]['data_version']
        raise TimeoutError(f'the {tf} {profile} scan did not end within {SCAN_DEADLINE_SECONDS} s')

    async def scheduled(self, now=None, again=True):
        """PS-R13: the scan of the slot due at `now` (due_slot), a dict of what it did (logged): for each profile, Strict
        first then Loose (CP72 (b)), the timeframes the publication serves whose newest result is not of the newest data
        and engine, claimed and scanned together; a fresh one marked for the slot. A (timeframe, profile) handled since the
        slot began (PatternStore.handled: by another instance, or before this process restarted) is left as it is, so a
        missed slot is run once at start and a slot is never run twice. CP60 B, CP212: a result of another engine than the one
        that makes results now (engine_now) is scanned again, and when a scan of this run reports an engine this build does
        not know the run looks once more (again: the results it handled are of the old engine)."""
        now = now or datetime.now(WIB)
        slot = due_slot(now)
        if slot is None:
            return {'skipped': 'not_an_exchange_day' if now.astimezone(WIB).weekday() >= 5 else 'outside_schedule'}
        out = {'slot': slot.strftime('%Y-%m-%d %H:%M')}
        try:
            handled = await asyncio.to_thread(self.results.handled, slot) if again else set()
        except NotStored:
            return {**out, 'skipped': 'no_table'}
        newest = await self.newest(fresh=True)
        if newest is None:
            return {**out, 'skipped': 'state_unreadable'}
        finished_at, versions = newest
        first = await self.current_engine()
        out.update(scanned=[], failed=[])
        already, refused = [], []
        for profile in PROFILES:
            engine = await self.current_engine()             # a Strict scan of this run may have reported a new one
            todo = []
            for tf in TIMEFRAMES:
                version = versions.get(tf)
                if not version or tf in refused:
                    continue
                if (tf, profile) in handled:
                    already.append(f'{tf}/{profile}')
                    continue
                try:
                    row = await asyncio.to_thread(self.results.newest, tf, profile)
                    if self.fresh(row, version, engine):
                        await asyncio.to_thread(self.results.mark, row['result_id'])
                        continue
                    claim = await asyncio.to_thread(self.results.claim, tf, profile, version, SCHEDULED_SOURCE, engine)
                except NotStored:
                    return {**out, 'skipped': 'no_table'}
                except psycopg.errors.CheckViolation:
                    # a timeframe the table does not take yet (15m before migration 20261218_020): the others go on
                    logger.warning(json.dumps({'event': 'pattern_scan_timeframe_not_storable', 'timeframe': tf}))
                    refused.append(tf)
                    continue
                if claim is not None:
                    todo.append((tf, version, claim))
            done = await asyncio.gather(*(self.scan_to_end(tf, profile, v, finished_at) for tf, v, _ in todo), return_exceptions=True)
            for (tf, version, claim), got in zip(todo, done):
                if isinstance(got, BaseException):
                    out['failed'].append({'timeframe': tf, 'profile': profile, 'error': type(got).__name__})
                else:
                    out['scanned'].append(f'{tf}/{profile}')
                # a failed scan's claim, or the claim of a version the worker had already passed (it answered a newer one,
                # stored under its own version): given back, so it never waits for CLAIM_STALE_MINUTES
                if isinstance(got, BaseException) or got[1] != version:
                    try:
                        await asyncio.to_thread(self.results.release, claim)
                    except (NotStored, psycopg.Error):
                        pass
        if already:
            out['already'] = already
        if refused:
            out['not_storable'] = refused
        if again and out['scanned'] and await self.current_engine() != first:
            more = await self.scheduled(now, again=False)
            out['scanned'] += more.get('scanned', [])
            out['failed'] += more.get('failed', [])
        return out

    # -- the port (CP57) --
    async def deliver(self):
        """The events due, sent signed to PATTERN_SCAN_EVENT_URL (nothing while it is unset); the number delivered."""
        url, key = self.settings.pattern_scan_event_url, self.settings.pattern_scan_event_key
        if not url or not key:
            return 0
        sent = 0
        for _ in range(DELIVER_PER_TICK):
            try:
                ev = await asyncio.to_thread(self.results.take_event)
            except NotStored:
                return sent
            if ev is None:
                break
            body = dumps({'event_id': ev['event_id'], 'created_at': ev['created_at'].isoformat().replace('+00:00', 'Z'), **ev['event']})
            stamp = str(int(time.time()))
            ok, error = False, None
            try:
                r = await self.client().post(url, content=body, timeout=DELIVER_TIMEOUT, headers={
                    'content-type': 'application/json', 'x-edge-event-id': str(ev['event_id']), 'x-edge-event-timestamp': stamp,
                    'x-edge-event-signature': signature(key, ev['event_id'], stamp, body)})
                ok, error = 200 <= r.status_code < 300, f'status {r.status_code}'
            except httpx.HTTPError as e:
                error = type(e).__name__
            await asyncio.to_thread(self.results.sent, ev['event_id'], ok, None if ok else error, ev['attempts'])
            logger.info(json.dumps({'event': 'pattern_scan_event_sent' if ok else 'pattern_scan_event_failed',
                                    'event_id': ev['event_id'], 'attempts': ev['attempts'], **({} if ok else {'error': error})}))
            sent += ok
        return sent

    # -- the routes --
    def routes(self, app, auth):
        # the guard refuses a page-sent terminal header; these routes read terminal-api's /state only for the data
        # versions, with the owner's headers, and answer from the worker and the store (relays=False, ERRORS M852)
        reader = terminal_access.guard(auth.need(VIEW), relays=False)
        writer = terminal_access.guard(auth.need(VIEW, write=True), relays=False)
        self.owner = lambda: auth.owner_principal(auth.configured_owner())

        @app.exception_handler(PatternScanError)
        async def pattern_scan_error(_, exc):
            return JSONResponse(status_code=exc.status, content={'error': exc.error}, headers=exc.headers)

        @app.post('/api/pattern-scan/v1/scan')
        async def pattern_scan_start(request: Request, p: Principal = Depends(writer)):
            """A scan of the market on the timeframes asked: the stored results while they are of the newest data, else
            the worker's scans of the others (shared by every caller), each stored when it ends."""
            body = scan_body(await request.body())
            return await self.start_scan(request, body['timeframes'], body['profile'])

        @app.get('/api/pattern-scan/v1/scan/{key}')
        async def pattern_scan_read(key: str, request: Request, p: Principal = Depends(reader)):
            """The scan a POST gave its key for: 202 with the share scanned while it runs, 200 with the result."""
            if not KEY.fullmatch(key):
                raise invalid('key', 'key is the hexadecimal key a scan answer gave; post the scan again for a new one.')
            return await self.poll(request, key)

        @app.get('/api/pattern-scan/v1/stored')
        async def pattern_scan_stored(request: Request, timeframes: str | None = None, profile: str | None = None,
                                      p: Principal = Depends(reader)):
            """The stored results of the timeframes asked (the newest of each), as they are: the page's first request. It
            reads PostgreSQL (and terminal-api's /state for their freshness) only, never the worker: opening the page
            wakes nothing (PS-R12); only a Screen does."""
            tfs = checked_timeframes(timeframes.split(',') if isinstance(timeframes, str) and timeframes else None)
            return await self.stored(request, tfs, checked_profile(profile))

        @app.get('/api/pattern-scan/v1/candles')
        async def pattern_scan_candles(request: Request, profile: str | None = None, p: Principal = Depends(reader)):
            """The candles of the rows drawn (CP241): the packs of the stocks asked, by timeframe, from memory only."""
            prof, asked = checked_profile(profile), checked_candles(request.query_params.multi_items())
            if any((tf, prof) not in self.candles.held for tf in asked):
                self.candles.soon()
            allowed = {tf: mine for tf, tickers in asked.items() if (mine := candles_of_plan(p, tf, tickers))}
            body = await asyncio.to_thread(self.candles.body, prof, allowed)
            gz = await asyncio.to_thread(gzip.compress, body, 5)
            return self.packed_response(request, gz, '"' + hashlib.sha256(body).hexdigest() + '"')

        # the page's first read, at the address its script gives it (pattern_scan/src/app.ts boot): its frame's document names it
        # (PAGE_LOAD_ARCHITECTURE.md sections 3 and 7)
        shell_files.first_read(app, 'pattern_scan', FIRST_READ)


class PatternScanLoop:
    """Every TICK_SECONDS the port's pending events, and at each slot of SCHEDULE_WIB the slot's scan (PatternScan.scheduled),
    run in a task of its own so the port's tick goes on while it runs. `slot` is the slot this process has started (None
    at start: the slot due then is run once, and the scan itself leaves what was handled since the slot began, read from
    the table, as it is: the missed-run rule). A slot that could not run (terminal-api unreadable) or left a timeframe failed is
    tried again (`again_at`), for the same reason without scanning anything twice. `clock` is the time in WIB (tests set it)."""

    def __init__(self, scans, clock=None):
        self.scans = scans
        self.stopping = asyncio.Event()
        self.slot, self.tries, self.again_at = None, 0, None
        self.task = None
        self.clock = clock or (lambda: datetime.now(WIB))

    def stop(self):
        self.stopping.set()

    async def once(self):
        await self.scans.candles.refresh()            # after a start, and when the other site stored a newer result (CP241)
        try:
            await self.scans.deliver()
        except Exception as e:                       # noqa: BLE001 - logged by its class; the loop goes on
            logger.warning(json.dumps({'event': 'pattern_scan_deliver_failed', 'error': type(e).__name__}))
        now = self.clock()
        slot = due_slot(now)
        again = self.again_at is not None and time.monotonic() >= self.again_at
        if slot is not None and (slot != self.slot or again) and (self.task is None or self.task.done()):
            self.tries = 1 if slot != self.slot else self.tries + 1
            self.slot, self.again_at = slot, None
            self.task = asyncio.get_running_loop().create_task(self.run_slot(now))
        return self.task

    async def run_slot(self, now):
        try:
            done = await self.scans.scheduled(now)
            again = done.get('skipped') == 'state_unreadable' or (bool(done.get('failed')) and self.tries < SLOT_TRIES)
            logger.info(json.dumps({'event': 'pattern_scan_scheduled', 'site': self.scans.settings.site, **done, **({'again': True} if again else {})}))
        except Exception as e:                       # noqa: BLE001 - logged by its class; tried again
            again = self.tries < SLOT_TRIES
            logger.warning(json.dumps({'event': 'pattern_scan_scheduled_failed', 'error': type(e).__name__}))
        self.again_at = time.monotonic() + SLOT_AGAIN_SECONDS if again else None

    async def run(self):
        try:
            while not self.stopping.is_set():
                await self.once()
                try:
                    await asyncio.wait_for(self.stopping.wait(), timeout=TICK_SECONDS)
                except asyncio.TimeoutError:
                    pass
        finally:
            if self.task is not None and not self.task.done():     # a slot's scan stops with the loop (a shutdown)
                self.task.cancel()
                await asyncio.gather(self.task, return_exceptions=True)
