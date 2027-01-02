"""EDGE alerts (EXEC-TERMINAL-ALERTS A4, go user 2026-12-17: "Go 1A 2A"; apps/edge-bff/alerts/CONTRACT.md).

edge-bff owns the alerts, their log, the plan limits and the notifications; the private alert-worker owns the meaning of
a condition. edge-bff is the worker's client, as it is the backtest worker's: every ALERT_EXCHANGE_SECONDS the loop hands
the worker this site's active alerts (when they changed) and collects their firings, which it applies here (the
trigger, the schedule, the email limits, the log, the outbox, the stream). The worker never reaches PostgreSQL.

Public routes (session; writes with the CSRF header, the /api/v1/terminal/layouts way; every route needs
terminal.alerts, migration 20261217_011):
  GET    /api/v1/alerts?ticker=&status=      {alerts, limits}
  POST   /api/v1/alerts                       create (403 LIMIT_REACHED at the plan's terminal.alerts_max)
  GET    /api/v1/alerts/{id}                  one alert
  PATCH  /api/v1/alerts/{id}                  {status?, name?, message?, timeframe?, conditions?, trigger?, expires_at?,
                                               notify?, revision?}: an edit (the dialog's Save) or a pause / resume; a
                                               change of conditions, timeframe or trigger is read by the worker first
  DELETE /api/v1/alerts/{id}
  POST   /api/v1/alerts/bulk                  {action: pause|resume|delete|telegram_on, ids}
  GET    /api/v1/alerts/telegram              {available, link}; POST .../telegram/link, /test, DELETE .../telegram: the
                                               account's Telegram (app/telegram_alerts.py, EXEC-ALERT-TELEGRAM)
  GET    /api/v1/alerts/log?days=&ticker=     the log, newest first; GET /api/v1/alerts/log.csv the same as CSV
  POST   /api/v1/alerts/log/read              {ids?}: mark read (all when ids is absent)
  GET    /api/v1/alerts/stream                server-sent events of this owner's firings (the shell's toast)
  GET    /api/v1/alerts/settings, PUT ...     notification defaults, schedule, last right panel
Errors: {"error": {code, field?, message, details?}} (the layouts' shape and handler): 422 INVALID_INPUT /
INVALID_CONDITION (the worker's refusal, naming the field and the fix) / LIMIT_EXCEEDED, 403 LIMIT_REACHED /
CAPABILITY_REQUIRED / PLAN_EXPIRED, 404 NOT_FOUND, 409 REVISION_CONFLICT, 503 ALERTS_NOT_READY (the tables or the worker
are not there yet).
"""
import asyncio
import csv
from contextlib import contextmanager
from datetime import date, datetime, time as dtime, timedelta, timezone
import hashlib
import hmac
import io
import json
import logging
import re
import secrets
import time
from urllib.parse import quote

import httpx
import psycopg
from fastapi import Depends, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse, StreamingResponse
from psycopg.types.json import Jsonb

from . import allow, drawing_sets, served
from . import email_texts
from .errors import display_name, plan_cap
from .layouts import LAYOUT_ID, LayoutError, invalid, storable
from .mailer import ON_UNSENT, enqueue
from .principal import Principal
from .telegram_alerts import ON_UNSENT as TELEGRAM_UNSENT, TelegramAlerts, price_places

logger = logging.getLogger('edge_bff.alerts')

CAPABILITY, LIMIT_KEY, EMAIL_KEY = 'terminal.alerts', 'terminal.alerts_max', 'terminal.alert_emails_day'
# UD465 (the user 2026-12-18: "tetap 25 yang basic, maksimal 5 diantaranya jenis baru"): within the alerts held, the line
# alerts the plan allows: an alert on a price's distance from a line (Above By / Below By) or one read on the live bar
# against a Flow line (bars and broker data in one alert, read intraday: EXEC-ALERT-LINE-GAP decision 6)
LINE_KEY = 'terminal.line_alerts_max'
ALERTS_HARD = 1000                     # the code's ceiling of alerts per owner (the admin's '*' reads it; no plan raises it)
LATE_SECONDS = 300                     # a firing applied this long after the worker read it is late (engine.ts LATE_MS)
LOG_ONLY_SECONDS = 3600                # ... and logged only after this long (engine.ts LOG_ONLY_MS, UD330 3A)
FIRING_TRIES = 5                       # a firing that fails this many exchanges in a row is acknowledged as dropped (D-01)
TICKER = re.compile(r'[A-Z0-9]{1,12}')
# EXEC-COIN-ALERTS (the user 2026-12-30: "supaya alert worker juga bisa mendeteksi kripto"): an instrument of the asset door, CLASS:CODE (catalog/instrument_codes.json `asset`; the tables' check: migration 20261230_010)
ASSET = re.compile(r'[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}')
ALERT_ID = re.compile(r'a_[0-9a-f]{20}')
SET_ID = re.compile(r'chart|flow|pane_[0-9a-f]{16}')
# EXEC-ALERT-LAYOUTS L1: a condition's `src`, the chart's indicator each of its sources was read from (edge-bff's alone)
IID = re.compile(r'[0-9a-f]{16}')
SRC_AT = re.compile(r'[a-z_]{1,24}(\.[a-z_]{1,24}){0,5}')
SRC_MAX = 8
SOURCE_KINDS = ('indicator', 'flow', 'contract')      # what `src` may name: the kinds of the window's sources (terminal alertModel.ts sourcePaths; tests/test_alerts.py holds them equal, ERRORS M1780)
TIMEFRAMES = ('5m', '15m', '1h', '4h', '1D', '1W', '1M')
ASSET_TIMEFRAMES = ('5m', '15m', '30m', '1h', '4h', '1D', '1W', '1M')      # those of a coin's chart (apps/alert-worker/src/coins.ts; tests/test_alerts.py)
TRIGGERS = ('once', 'bar', 'bar_close', 'minute')
# the ways an alert reaches the person (`notify`, an event's `sent`): the one list this module reads, the same as the pages'
# (shared/alert-words.ts CHANNELS; tests/test_alerts.py compares them, KNOWN_SLOP KS-24)
CHANNELS = ('toast', 'browser', 'email', 'telegram')
STATUSES = ('active', 'paused', 'triggered', 'expired')
SOUNDS = ('chime', 'bell', 'pop')
LINE_OPS = ('crosses', 'crosses_above', 'crosses_below', 'gt', 'lt')
ZONE_OPS = ('enters', 'exits', 'inside', 'outside')
POSITION_OPS = ('target_hit', 'stop_hit')
CONDITIONS_MAX, CONDITIONS_BYTES, STATE_BYTES = 5, 20000, 20000
NAME_MAX, MESSAGE_MAX, DEPTH = 120, 1000, 12
LOG_DAYS = 90                          # UD335 8A: the log is kept 90 days
CSV_ROWS = 10000                       # the Log's CSV holds the newest rows up to this (the page says it, ERRORS P2-08)
LOG_PAGE = 200
PANEL_KEYS = ('broker', 'watchlist', 'alerts')
WIB = timezone(timedelta(hours=7))
# Mon-Fri, WIB: pre-opening to the close of the session's bars (contract section 6). ERRORS D2-03 (the re-check of
# 2026-12-18): it ended at 16:30, the moment the day's bar closes, so a bar-close firing of 1D (read at 16:30 and after) or
# of the 4h bar of 13:00 (closed 17:00) was always muted; the window now holds the bars of the session closing
MARKET_HOURS = (dtime(8, 45), dtime(17, 15))
# ERRORS D2-04 (the re-check of 2026-12-18): a toast or a browser notification reaches the person only through an EDGE page
# with the alert stream open (UD332 5A); the stream marks its owner here at every poll, and a firing is "sent" to those two
# channels only when one of the owner's pages had it open within PAGE_SEEN_SECONDS (a reconnect's gap included), else
# "no_page". One process's view: a site served by several edge-bff replicas needs this in the database first. After a
# start the alert loop waits PAGE_SEEN_SECONDS before its first exchange, so the tabs that reconnect mark first (r2 D-04).
PAGE_SEEN_SECONDS = 30
_pages_seen = {}
_pages_notify = {}                       # ... and had the browser's leave to show a notification (the stream's ?n=1)


def page_open(owner, now=None):
    t = _pages_seen.get(owner)
    return t is not None and (now or time.monotonic()) - t <= PAGE_SEEN_SECONDS


def seen_page(owner, may_notify):
    _pages_seen[owner] = time.monotonic()
    if may_notify:
        _pages_notify[owner] = _pages_seen[owner]


def may_notify(owner):
    t = _pages_notify.get(owner)
    return t is not None and time.monotonic() - t <= PAGE_SEEN_SECONDS


def page_channels(owner, notify):
    """What a firing's toast and browser notification come to now. A page that is open but may show no notification (never asked, refused,
    a phone's browser) is told apart: it was written down as sent, shown nowhere, and a "once only" alert was spent on it (ERRORS M1774)."""
    if not page_open(owner):
        return {k: 'no_page' for k in ('toast', 'browser') if notify.get(k)}
    return {k: 'sent' if k == 'toast' or may_notify(owner) else 'no_permission' for k in ('toast', 'browser') if notify.get(k)}
STREAM_SECONDS, STREAM_POLL = 240, 3.0


def is_asset(ticker):
    """Whether a code is an instrument of the asset door (CLASS:CODE, a coin): no session, no brokers, its prices live and its clock UTC."""
    return isinstance(ticker, str) and ASSET.fullmatch(ticker) is not None


def is_ticker(ticker):
    """An IDX code or an asset's: every ticker this API takes."""
    return isinstance(ticker, str) and (TICKER.fullmatch(ticker) is not None or is_asset(ticker))


PAIR = re.compile(r'[A-Z0-9]{2,24}')


def code_text(ticker, values=None):
    """What a person reads for a code: a coin's pair where the firing names it (BTCUSDT, as on its chart), else its code without the class (CRYPTO:BTC reads BTC; shared/instrument-code.ts codeText)."""
    return (values or {}).get('pair') or ticker.rsplit(':', 1)[-1]


PLACEHOLDER = re.compile(r'\{\{\s*(ticker|interval|close|value|target|time|name)\s*\}\}')
FIELDS = ('alert_id', 'name', 'message', 'ticker', 'timeframe', 'conditions', 'trigger', 'expires_at', 'notify', 'status',
          'revision', 'created_at', 'updated_at', 'last_fired_at', 'line_alert')
MESSAGES = {
    'INVALID_INPUT': 'The request is not a valid alert.',
    'NOT_FOUND': 'No such alert.',
    'REVISION_CONFLICT': 'This alert changed since it was read (another tab or device saved it): read it again.',
    'ALERTS_NOT_READY': 'Alerts are not available yet on this server. Try again in a few minutes; nothing was changed.',
}


def failure(code, status, field=None, message=None, details=None, headers=None):
    return LayoutError(status, {'code': code, **({'field': field} if field else {}), 'message': message or MESSAGES.get(code, code),
                                **({'details': details} if details else {})}, headers)


def not_ready():
    return failure('ALERTS_NOT_READY', 503, headers={'Retry-After': '30'})


# ---- shapes (the meaning of a condition is the worker's: WorkerClient.validate) --------------------------------------

def _tree(value, field, depth=0):
    if depth > DEPTH:
        raise invalid(field, f'{field} is at most {DEPTH} levels deep')
    if isinstance(value, str):
        storable(field, value)
    elif isinstance(value, dict):
        for k, v in value.items():
            storable(field, k)
            _tree(v, field, depth + 1)
    elif isinstance(value, list):
        for v in value:
            _tree(v, field, depth + 1)
    elif value is not None and not isinstance(value, (bool, int, float)):
        raise invalid(field, f'{field} holds only JSON values')


def _text(body, key, maximum, required):
    v = body.get(key)
    if v is None and not required:
        return ''
    if not isinstance(v, str) or (required and not v.strip()) or len(v) > maximum:
        raise invalid(key, f'{key} is text of {"1" if required else "0"} to {maximum} characters')
    storable(key, v)
    return v.strip() if required else v


def value_at(c, at):
    """what stands at a dotted place of a condition (None when nothing does)"""
    for k in at.split('.'):
        if not isinstance(c, dict) or k not in c:
            return None
        c = c[k]
    return c


OWN_BAND = re.compile(r'_(above|below|out)$')


def checked_src(c, field):
    """EXEC-ALERT-LAYOUTS L1 (UD464 nomor 5, the user 2026-12-19: "alert should stick to value"): `src` names, for sources of
    the condition, the chart's indicator each was read from: `at` the source's place in the condition ("test.signal.lhs",
    "subject"), `iid` the indicator's id on the chart (16 lowercase hexadecimal digits), `layout_id` the layout it is in
    (absent: the chart without a layout). The Terminal gives the alert that indicator's new settings when they change; the
    worker never reads it (the feed leaves it out). `bands` true (UD548, the user 2026-12-24 "Go, bangun sesuai gambar"): the
    condition's Std dev amount and its bars are that indicator's Deviation bands, so they follow the bands' settings too;
    only on the line of a price's distance in Std dev (the transform gap, unit sd), or on a Flow value's test against the STD band
    it is drawn with (EXEC UD1173), which then follows that band and not the Reference line. `says` and `out` (M1775): a futures figure in
    words ("Futures CVD (Per candle) · CVD") and its kind, for the pages whose build does not hold the indicator (a lab item)."""
    src = c.get('src')
    if src is None:
        return
    rule = 'src lists the indicators the sources were read from: [{"at": "test.lhs", "iid": "<16 hex>", "layout_id"?: "lay_<32 hex>", "bands"?: true, "says"?: "its words", "out"?: "value"}], at most 8, each place once'
    if not isinstance(src, list) or not 1 <= len(src) <= SRC_MAX:
        raise invalid(f'{field}.src', rule)
    places = set()
    for i, r in enumerate(src):
        f = f'{field}.src[{i}]'
        if not isinstance(r, dict) or set(r) - {'at', 'iid', 'layout_id', 'bands', 'says', 'out'} or not {'at', 'iid'} <= set(r):
            raise invalid(f, rule)
        if not isinstance(r['at'], str) or not SRC_AT.fullmatch(r['at']) or r['at'].split('.')[0] == 'src' or r['at'] in places:
            raise invalid(f'{f}.at', 'at is the place of an indicator or Flow source in this condition, e.g. "test.lhs" or "subject", each place once')
        got = value_at(c, r['at'])
        if not isinstance(got, dict) or got.get('kind') not in SOURCE_KINDS:
            raise invalid(f'{f}.at', f'at names {r["at"]}, which is not an indicator, Flow or futures source of this condition')
        if not isinstance(r['iid'], str) or not IID.fullmatch(r['iid']):
            raise invalid(f'{f}.iid', 'iid is the indicator\'s id on the chart, 16 lowercase hexadecimal digits')
        if 'layout_id' in r and (not isinstance(r['layout_id'], str) or not LAYOUT_ID.fullmatch(r['layout_id'])):
            raise invalid(f'{f}.layout_id', 'layout_id is the layout the indicator is in, lay_ followed by 32 lowercase hexadecimal digits (absent: no layout)')
        if 'bands' in r:
            m = value_at(c, r['at'][:-3]) if r['at'].endswith('.of') else None
            sd = isinstance(m, dict) and m.get('fn') == 'gap' and isinstance(m.get('args'), dict) and m['args'].get('unit') == 'sd'
            own = got.get('kind') == 'flow' and OWN_BAND.search(str(got.get('output')))
            if r['bands'] is not True or not (sd or own):
                raise invalid(f'{f}.bands', 'bands is true on the line of a price\'s distance in Std dev (the "of" of a gap with unit sd, e.g. "test.metric.of") or on a Flow value against its own band (an output such as "value_out"); leave it out elsewhere')
        if 'says' in r and (not isinstance(r['says'], str) or not 1 <= len(r['says']) <= 200 or not r['says'].isprintable()):
            raise invalid(f'{f}.says', 'says is the figure in words, 1 to 200 characters')
        if 'out' in r and r['out'] not in ('value', 'event', 'state'):
            raise invalid(f'{f}.out', 'out is value, event or state')
        places.add(r['at'])


def for_worker(c):
    """a condition as the worker reads it: without `src`, edge-bff's own (L1)"""
    return {k: v for k, v in c.items() if k != 'src'} if isinstance(c, dict) and 'src' in c else c


def checked_condition(c, field):
    if not isinstance(c, dict) or c.get('kind') not in ('test', 'drawing'):
        raise invalid(f'{field}.kind', 'a condition is {"kind": "test", "test": {...}} or {"kind": "drawing", "subject": ..., "op": ..., "drawing": {...}}')
    if c['kind'] == 'test':
        if set(c) - {'kind', 'test', 'src'} or not isinstance(c.get('test'), dict):
            raise invalid(f'{field}.test', 'a test condition holds kind and test (a test of the shared condition grammar), and src (the indicators its sources were read from)')
        checked_src(c, field)
        return c
    if set(c) - {'kind', 'subject', 'op', 'drawing', 'src'}:
        raise invalid(field, 'a drawing condition holds kind, subject, op and drawing, and src (the indicator its subject was read from)')
    checked_src(c, field)
    if not isinstance(c.get('subject'), dict):
        raise invalid(f'{field}.subject', 'subject is the price field or the series the drawing is compared with, e.g. {"kind": "price", "field": "close"}')
    if c.get('op') not in LINE_OPS + ZONE_OPS + POSITION_OPS:
        raise invalid(f'{field}.op', f'op is one of {", ".join(LINE_OPS + ZONE_OPS + POSITION_OPS)}')
    d = c.get('drawing')
    if not isinstance(d, dict) or set(d) - {'set_id', 'drawing_id', 'level', 'layout_id', 'height'}:
        raise invalid(f'{field}.drawing', 'drawing is {"set_id": "chart" | "flow" | "pane_<16 hex>", "drawing_id": "...", "level"?: number, "layout_id"?: "lay_<32 hex>", "height"?: [k, b]}')
    # ERRORS M2073: where the figure stands in its pane (k times itself plus b), for a line drawn there
    if 'height' in d:
        h = d['height']
        if not str(d.get('set_id')).startswith('pane_') or not isinstance(h, list) or len(h) != 2 or h[0] not in (1, -1) or isinstance(h[0], bool) \
                or isinstance(h[1], bool) or not isinstance(h[1], (int, float)) or not abs(h[1]) <= 1000:
            raise invalid(f'{field}.drawing.height', 'height is where the figure stands in its pane, [k, b]: at k (1 or -1) times itself plus b (at most 1000), on a pane\'s drawing only (right: [-1, 0], what was sold drawn below zero)')
    # RF36 (UD500 A): the layout the drawing is in (absent: the drawings kept without a layout, every alert made before)
    if 'layout_id' in d and (not isinstance(d['layout_id'], str) or not LAYOUT_ID.fullmatch(d['layout_id'])):
        raise invalid(f'{field}.drawing.layout_id', 'layout_id is the layout the drawing is in, lay_ followed by 32 lowercase hexadecimal digits (absent: no layout)')
    if not isinstance(d.get('set_id'), str) or not SET_ID.fullmatch(d['set_id']):
        raise invalid(f'{field}.drawing.set_id', 'set_id is chart, flow, or pane_ followed by 16 lowercase hexadecimal digits')
    if not isinstance(d.get('drawing_id'), str) or not 1 <= len(d['drawing_id']) <= 64:
        raise invalid(f'{field}.drawing.drawing_id', 'drawing_id is the drawing\'s id (1 to 64 characters)')
    if 'level' in d and (isinstance(d['level'], bool) or not isinstance(d['level'], (int, float))):
        raise invalid(f'{field}.drawing.level', 'level is a number (a fib level, e.g. 0.618)')
    return c


def held_items(p, conditions):
    """ERRORS M1415: an alert reads only what the account may use, as a screen and a backtest do (app/allow.py): the
    conditions name an indicator, a Flow indicator or a pattern outside the plan (or at a release stage it does not open),
    and the alert is refused by the field of the first one before the worker reads it. Right: an indicator the Terminal
    offers this account; wrong: one the plan does not include."""
    found = allow.outside(p, conditions, 'conditions')
    if found is None:
        more = served.refusal(p, conditions, 'conditions')     # UD666: a served indicator by its public face only
        if more:
            raise invalid(*more)
        return
    kind, item, at = found
    capability = f'{allow.FAMILIES["screener"][kind]}:{item}'
    raise failure(allow.CAPABILITY_REQUIRED, 403, at, f'{at}: the {allow.KIND_WORDS[kind]} {item} is not included in your plan. '
                  'To keep the alert, use another source, or upgrade the plan.',
                  {'kind': kind, 'id': item, 'capability': capability, 'display_name': display_name(capability)})


def not_sent(p, a):
    """Why nothing of an alert's firing may go to its owner now, None when it may: the plan no longer holds alerts
    (plan_ended), or an item its conditions read (plan_item, ERRORS M1415)."""
    if not p.can(CAPABILITY):
        return 'plan_ended'
    return 'plan_item' if allow.outside(p, a['conditions'], 'conditions') else None


def line_alert_of(got):
    """UD465: whether the worker's reading makes the alert a line alert (the plan's terminal.line_alerts_max counts it):
    it reads a price's distance from a line (line_gap), or both the ticker's bars and broker data (read on the live bar
    against the latest Flow line). The worker owns what a condition reads; this rule, which readings count, is the plan's."""
    return isinstance(got, dict) and (got.get('line_gap') is True or (got.get('reads_flow') is True and got.get('reads_bars') is True))


def normalized_by_worker(got, conditions):
    """The worker's normalized conditions (parameters complete) when it sent one per condition, else the conditions as
    given; each checked again here, so only a condition's own fields are stored (never a drawing's geometry). Where a
    drawing is kept (its layout, RF36) is edge-bff's: the given reference's layout_id stays on the worker's condition."""
    out = got.get('conditions') if isinstance(got, dict) else None
    if not isinstance(out, list) or len(out) != len(conditions) or not all(isinstance(c, dict) for c in out):
        return conditions
    def kept(c, given):
        c = {k: v for k, v in c.items() if k != 'geometry'}
        lay = given.get('drawing', {}).get('layout_id') if given.get('kind') == 'drawing' else None
        if lay is not None and c.get('kind') == 'drawing' and isinstance(c.get('drawing'), dict):
            c = {**c, 'drawing': {**c['drawing'], 'layout_id': lay}}
        if 'src' in given:                      # L1: edge-bff's; checked again against the worker's normalized condition
            c = {**c, 'src': given['src']}
        return c
    return [checked_condition(kept(c, conditions[i]), f'conditions[{i}]') for i, c in enumerate(out)]


def drawing_key(owner, ticker, ref):
    """the set a drawing reference reads: (owner, ticker, set_id, layout_id or None)"""
    return (owner, ticker, ref['set_id'], ref.get('layout_id'))


def drawing_in(sets, c, key, drawing_id):
    """The drawing of a reference as its set holds it now (drawing_sets.resolve, one read per set), None when gone."""
    if key not in sets:
        sets[key] = drawing_sets.resolve(c, *key) or []
    return next((d for d in sets[key] if isinstance(d, dict) and d.get('id') == drawing_id), None)


def checked_notify(n):
    if not isinstance(n, dict) or set(n) - {*CHANNELS, 'sound', 'schedule'}:
        raise invalid('notify', 'notify is {' + ', '.join(f'"{k}": bool' for k in CHANNELS) + ', "sound": null | "chime" | "bell" | "pop", "schedule"?: {...}}')
    out = {}
    for k in CHANNELS:
        if not isinstance(n.get(k, False), bool):
            raise invalid(f'notify.{k}', f'notify.{k} is true or false')
        out[k] = n.get(k, False)
    if n.get('sound') is not None and n['sound'] not in SOUNDS:
        raise invalid('notify.sound', f'notify.sound is null or one of {", ".join(SOUNDS)}')
    out['sound'] = n.get('sound')
    # UD343 (ALERTS_MOCKUP box 8, the user 2026-12-17: "ikuti mockup untuk semua item"): an alert's own schedule; without
    # one, the account's (alert_settings) decides
    if n.get('schedule') is not None:
        out['schedule'] = checked_schedule(n['schedule'], 'notify.schedule')
    return out


def checked_schedule(s, field='schedule'):
    """A notification schedule: 24/7, market_hours (IDX sessions, Monday to Friday) or custom days and hours (WIB)."""
    if not isinstance(s, dict) or s.get('mode') not in ('24/7', 'market_hours', 'custom'):
        raise invalid(f'{field}.mode', f'{field}.mode is 24/7, market_hours or custom')
    if s['mode'] != 'custom':
        return {'mode': s['mode']}
    days = s.get('days')
    if not isinstance(days, list) or not days or any(isinstance(d, bool) or d not in range(1, 8) for d in days):
        raise invalid(f'{field}.days', f'{field}.days lists the days, Monday 1 to Sunday 7')
    for k in ('from', 'to'):
        try:
            dtime.fromisoformat(s.get(k))
        except (TypeError, ValueError):
            raise invalid(f'{field}.{k}', f'{field}.{k} is a time HH:MM (Jakarta time)')
    if dtime.fromisoformat(s['from']) >= dtime.fromisoformat(s['to']):
        raise invalid(f'{field}.to', f'{field}.to comes after {field}.from')
    return {'mode': 'custom', 'days': sorted(set(days)), 'from': s['from'], 'to': s['to']}


def checked_expiry(v, now=None):
    if v is None:
        return None
    try:
        t = datetime.fromisoformat(v) if isinstance(v, str) else None
    except ValueError:
        t = None
    if t is None or t.tzinfo is None:
        raise invalid('expires_at', 'expires_at is null (open-ended) or a time with its offset, e.g. 2026-12-24T23:59:00+07:00')
    if t <= (now or datetime.now(timezone.utc)):
        raise invalid('expires_at', 'expires_at is in the future (pick a later date, or open-ended)')
    return t


def checked_alert(body, now=None):
    """An alert's fields (CONTRACT.md section 2), every one required but message, expires_at and revision."""
    if not isinstance(body, dict):
        raise invalid(None, 'The body is a JSON object.')
    unknown = set(body) - {'name', 'message', 'ticker', 'timeframe', 'conditions', 'trigger', 'expires_at', 'notify', 'revision'}
    if unknown:
        raise invalid(sorted(unknown)[0], 'an alert has name, message, ticker, timeframe, conditions, trigger, expires_at, notify and revision')
    ticker = body.get('ticker')
    asset = is_asset(ticker)
    if not is_ticker(ticker):
        raise invalid('ticker', 'ticker is 1 to 12 capital letters or digits, or a coin with its class (right: "BBRI", "CRYPTO:BTC")')
    frames = ASSET_TIMEFRAMES if asset else TIMEFRAMES
    if body.get('timeframe') not in frames:
        raise invalid('timeframe', f'timeframe is one of {", ".join(frames)}')
    if body.get('trigger') not in TRIGGERS:
        raise invalid('trigger', f'trigger is one of {", ".join(TRIGGERS)}')
    conds = body.get('conditions')
    if not isinstance(conds, list) or not 1 <= len(conds) <= CONDITIONS_MAX:
        raise invalid('conditions', f'conditions is a list of 1 to {CONDITIONS_MAX} conditions, all on the same bar')
    conds = [checked_condition(c, f'conditions[{k}]') for k, c in enumerate(conds)]
    _tree(conds, 'conditions')
    size = len(json.dumps(conds, ensure_ascii=False, separators=(', ', ': ')).encode())
    if size > CONDITIONS_BYTES:
        raise failure('LIMIT_EXCEEDED', 422, 'conditions', f'An alert\'s conditions are at most {CONDITIONS_BYTES:,} bytes.',
                      {'limit': 'conditions_bytes', 'allowed': CONDITIONS_BYTES, 'needed': size})
    return {'name': _text(body, 'name', NAME_MAX, True), 'message': _text(body, 'message', MESSAGE_MAX, False),
            'ticker': ticker, 'timeframe': body['timeframe'], 'conditions': conds, 'trigger': body['trigger'],
            'expires_at': checked_expiry(body.get('expires_at'), now), 'notify': checked_notify(body.get('notify'))}


def checked_revision(v):
    if v is not None and (isinstance(v, bool) or not isinstance(v, int) or v < 1):
        raise invalid('revision', 'revision is the positive whole number the alert was read with')
    return v


def alert_of(row):
    return jsonable_encoder({k: row[k] for k in FIELDS})


# ---- schedule and message ----------------------------------------------------------------------------------------------

def schedule_of(alert, settings):
    """The schedule an alert's notices follow: its own, else the account's. "Market hours" are the exchange's: a coin's market never closes, so on a coin they hold nothing back (EXEC-COIN-ALERTS; the window says it)."""
    own = (alert['notify'] or {}).get('schedule')
    out = {'schedule': own} if own else (settings['settings'] if settings else {})
    return {} if is_asset(alert['ticker']) and (out.get('schedule') or {}).get('mode') == 'market_hours' else out


def in_schedule(settings, moment):
    """Whether a notification may go at `moment` (UTC) by the owner's schedule: 24/7 (default), market_hours (Mon-Fri,
    MARKET_HOURS WIB) or custom {days: [1..7], from: 'HH:MM', to: 'HH:MM'} (WIB; Monday is 1)."""
    s = (settings or {}).get('schedule') or {'mode': '24/7'}
    t = moment.astimezone(WIB)
    # check round r2 D-02: the hours are said in minutes, so a minute is judged whole: the end minute is in (16:30:08 is
    # inside a schedule to 16:30; the day's closing bar is read seconds after 16:30:00)
    m = t.time().replace(second=0, microsecond=0)
    if s.get('mode') == 'market_hours':
        return t.isoweekday() <= 5 and MARKET_HOURS[0] <= m <= MARKET_HOURS[1]
    if s.get('mode') == 'custom':
        days = s.get('days') or [1, 2, 3, 4, 5]
        a, b = (dtime.fromisoformat(s.get('from') or '00:00'), dtime.fromisoformat(s.get('to') or '23:59'))
        return t.isoweekday() in days and a <= m <= b
    return True


def next_open(settings, moment):
    """UD467 (the user 2026-12-19: "A: dikirim saat bursa buka keesokan harinya"; a Custom schedule the same: "Pilihan 1,
    Custom ikut aturan A"): the first moment at or after `moment` (UTC) when the owner's schedule lets a notification go:
    `moment` itself inside it; else the start of its next window (Market hours: the next weekday's MARKET_HOURS start; a
    Custom schedule: its next day's `from`). None when it never opens (no day chosen)."""
    if in_schedule(settings, moment):
        return moment
    s = (settings or {}).get('schedule') or {'mode': '24/7'}
    if s.get('mode') == 'market_hours':
        days, start = [1, 2, 3, 4, 5], MARKET_HOURS[0]
    elif s.get('mode') == 'custom':
        days, start = s.get('days') or [1, 2, 3, 4, 5], dtime.fromisoformat(s.get('from') or '00:00')
    else:
        return moment
    t = moment.astimezone(WIB)
    for k in range(8):
        d = t.date() + timedelta(days=k)
        at = datetime.combine(d, start, WIB)
        if d.isoweekday() in days and at >= t.replace(second=0, microsecond=0):
            return at.astimezone(timezone.utc) if at > moment else moment
    return None


def checked_settings(body):
    if not isinstance(body, dict) or set(body) - {'notify', 'schedule', 'panel'}:
        raise invalid(None, 'settings hold notify, schedule and panel')
    out = {}
    if 'notify' in body:
        out['notify'] = checked_notify(body['notify'])
    if 'schedule' in body:
        out['schedule'] = checked_schedule(body['schedule'])
    if 'panel' in body:
        if body['panel'] is not None and body['panel'] not in PANEL_KEYS:
            raise invalid('panel', f'panel is null or one of {", ".join(PANEL_KEYS)}')
        out['panel'] = body['panel']
    return out


def figure(x):
    """A number as a person reads it in a message or an email, None as it is: grouped digits, two decimals from 1,000 up,
    four from 1, six digits that count below 1 (a coin at 0.0000071 read 0, and a price and its level both 0.0001: ERRORS M1772),
    no zeros at the end, never a power of ten (ERRORS M1106: 125,000,000,000 read 1.25e+11)."""
    if not isinstance(x, (int, float)) or isinstance(x, bool) or x != x or x in (float('inf'), float('-inf')):
        return None if x is None else str(x)
    s = f'{x:,.{price_places(abs(x))}f}'
    s = s.rstrip('0').rstrip('.') if '.' in s else s
    return '0' if s in ('-0', '') else s


def bar_words(key, ticker=''):
    """A bar's key in words: "Wed 30 Dec, 10:30 WIB" (a coin's, whose clock is UTC: "10:30 UTC"), "Wed 30 Dec" for a day or longer."""
    m = BAR_TIME.match(str(key or ''))
    if not m:
        return key
    day = date.fromisoformat(m.group(1)).strftime('%a %d %b')
    return f'{day}, {m.group(2)} {"UTC" if is_asset(ticker) else "WIB"}' if m.group(2) else day


def message_of(alert, values):
    """The alert's message with its placeholders filled (CONTRACT.md 2.5); one without a value reads as a dash."""
    v = values or {}
    name = code_text(alert['ticker'], v)
    fill = {'ticker': name, 'interval': alert['timeframe'], 'name': alert['name'],
            'close': v.get('close'), 'value': v.get('value'), 'target': v.get('target'), 'time': bar_words(v.get('time'), alert['ticker'])}
    def one(m):
        x = fill.get(m.group(1))
        return '—' if x is None else figure(x)
    return PLACEHOLDER.sub(one, alert.get('message') or '') or f'{name}, {alert["timeframe"]} {alert["name"]}'


BAR_TIME = re.compile(r'^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?')


def data_words(timeframe, bar_time, data_date, late, fired_at=None, ticker=''):
    """ERRORS M847 (the design system: every figure says the date of its data; ALERTS_MOCKUP box 10, the Alerts page's Log):
    the data a firing read, in one wording for the shell's toast and browser notification, the email and the Alerts page's
    Log: "Broker data of Tue 16 Dec" for a Flow condition (the broker data's date), "1D bar of Thu 17 Dec" for a daily or
    longer bar, "15m bar of 10:30" (a coin's, whose clock is UTC: "15m bar of 10:30 UTC") for an intraday bar of the day it fired ("15m bar of Tue 09 Dec, 10:15" of another day;
    UD343, the mockup's words), " · late" when the engine was catching up; "" when the firing names neither."""
    late_s = ' · late' if late else ''
    if data_date:
        d = data_date if isinstance(data_date, date) else date.fromisoformat(str(data_date)[:10])
        return f'Broker data of {d.strftime("%a %d %b")}{late_s}'
    if bar_time:
        m = BAR_TIME.match(str(bar_time))
        if not m:
            return f'{timeframe} bar of {bar_time}{late_s}'
        d = date.fromisoformat(m.group(1))
        if not m.group(2) or timeframe in ('1D', '1W', '1M'):
            return f'{timeframe} bar of {d.strftime("%a %d %b")}{late_s}'
        coin = is_asset(ticker)
        today = fired_at.astimezone(timezone.utc if coin else WIB).date() if fired_at else None
        return f'{timeframe} bar of {m.group(2) if d == today else d.strftime("%a %d %b") + ", " + m.group(2)}{" UTC" if coin else ""}{late_s}'
    return 'late' if late else ''


def deliverable(fired, now):
    """Whether a firing read at `fired` is still delivered at `now` (a toast, a browser notice, an email; and a once alert
    spent): within LOG_ONLY_SECONDS (UD330 3A). The one window apply and the stream judge by (check round r2 D-01: the shell
    judged by 10 minutes, so a firing this side called sent and a once alert spent on it showed nothing)."""
    return (now - fired).total_seconds() <= LOG_ONLY_SECONDS


# the reasons a notice did not go that pass (the schedule, the day's email limit, no page open or none that may show a
# notification, a firing held for the schedule): a "once only" alert keeps reading through them
PASSING = {'muted_schedule', 'email_limit', 'no_page', 'no_permission', 'deferred'}


def reached_person(sent):
    """ERRORS T-04, UD346 B, D2-05: whether a firing reached the person, so a "once only" alert stops: a toast, a browser
    notification or an email went; or nothing can ever go (every channel off, an email with no address, a plan that
    ended); only a passing reason (PASSING) keeps it reading."""
    return any(v == 'sent' for v in sent.values()) or not any(v in PASSING for v in sent.values())


def event_of(row, now=None):
    """A log or stream row as the browser reads it: the row with its data words (data_words). The stream (`now` given) says
    whether the shell shows it (`show`: still within the delivery window, deliverable); an older row the tab gets after a
    sleep or a long disconnect counts in the dot only."""
    out = {**dict(row), 'data_words': data_words(row['timeframe'], row['bar_time'], row['data_date'], row['late'], row.get('fired_at'), row.get('ticker'))}
    if now is not None and isinstance(row.get('fired_at'), datetime):
        # UD467: a firing held for the schedule is judged from when it was sent (deliver_at), not when it was read
        sent_at = row.get('deliver_at') if isinstance(row.get('deliver_at'), datetime) else row['fired_at']
        out['show'] = deliverable(sent_at, now)
    return out


DEFAULT_MESSAGE = '{{ticker}}, {{interval}} '              # + the alert's name: the message the Terminal's window writes by itself (alertModel.ts defaultMessage)


def chart_path(alert):
    """The address of an alert's chart: its ticker, and the alert itself, by which the shell opens its timeframe and the layout that holds
    its drawing (static/edge-app.js; ERRORS M1773: a 5m alert opened the chart on the timeframe used last)."""
    return f'/terminal?s={quote(alert["ticker"])}' + (f'&alert={alert["alert_id"]}' if alert.get('alert_id') else '')


TRIGGER_WORDS = {'once': 'Once only', 'bar': 'Once per bar', 'bar_close': 'Once per bar close', 'minute': 'Once per minute'}


def alert_email(alert, text, fired_at, bar_time, data_date, late, values=None, origin=''):
    """An alert's email (ALERTS_MOCKUP box 10, UD343 "ikuti mockup untuk semua item"): the alert's name, its message, a table
    of what it read (the condition, the close, the value compared, the line, the data's date, the trigger) and a button
    that opens the Terminal on the ticker; the text part says the same in lines."""
    v = values or {}
    num = lambda x: None if x in (None, '') else figure(x)
    when = fired_at.astimezone(WIB).strftime('%a %d %b %Y, %H:%M WIB')
    data = data_words(alert['timeframe'], bar_time, data_date, late, fired_at, alert['ticker'])      # ERRORS D-10: the toast's and the Log's words
    # ERRORS I2-13: the name is the heading (box 10), so no row repeats it; the condition in words is not known here (the
    # Terminal names an alert by its condition unless the user renamed it)
    rows = [('Price reached' if v.get('touch') else 'Close', num(v.get('close'))),
            ('Value', num(v.get('value')) if v.get('value') != v.get('close') else None), ('Compared with', num(v.get('target'))),
            ('Data', data or None), ('Fired', when), ('Trigger', TRIGGER_WORDS.get(alert.get('trigger'), alert.get('trigger')))]
    rows = [(k, x) for k, x in rows if x]
    link = f'{origin.rstrip("/")}{chart_path(alert)}' if origin else ''
    note = ('Sent late: the alert engine was catching up. ' if late else '') + \
        ('' if is_asset(alert['ticker']) else 'Prices are delayed about 10 minutes. ') + 'Manage this alert in the Terminal or on the Alerts page.'
    # ERRORS I2-13: the text part's rows one under another, as the table (no blank line between them)
    lines = [f'{alert["name"]}: {code_text(alert["ticker"], v)}, {alert["timeframe"]}', text, '\n'.join(f'{k}: {x}' for k, x in rows),
             *([f'Open in Terminal: {link}'] if link else []), note]
    table = ''.join(f'<tr><td style="padding:8px 0;color:#666;border-top:1px solid #eee">{email_texts.escape(k)}</td>'
                    f'<td style="padding:8px 0;text-align:right;border-top:1px solid #eee">{email_texts.escape(str(x))}</td></tr>' for k, x in rows)
    html = [f'<strong style="font-size:17px">{email_texts.escape(alert["name"])}</strong><br>'
            f'<span style="color:#666">{email_texts.escape(code_text(alert["ticker"], v))}, {email_texts.escape(alert["timeframe"])}</span>',
            email_texts.escape(text),
            f'<table style="width:100%;border-collapse:collapse;font-size:14px">{table}</table>',
            *([f'<a href="{email_texts.escape(link)}" style="display:inline-block;padding:10px 16px;border-radius:8px;background:#1a1a1a;'
               f'color:#fff;text-decoration:none;font-weight:600">Open in Terminal</a>'] if link else []),
            f'<span style="color:#666;font-size:13px">{email_texts.escape(note)}</span>']
    return email_texts._mail(f'EDGE alert: {code_text(alert["ticker"], v)}, {alert["timeframe"]} · {alert["name"]}', lines, html)


# ---- the store -------------------------------------------------------------------------------------------------------

def purge_alert_events(c, limit=None):
    """Log rows older than LOG_DAYS (store.PURGES 'alert_events'); nothing before migration 20261217_010 is applied."""
    if c.execute("SELECT to_regclass('edge_bff.alert_events') IS NOT NULL AS ok").fetchone()['ok'] is not True:
        return 0
    return c.execute('''DELETE FROM edge_bff.alert_events WHERE event_id IN (SELECT event_id FROM edge_bff.alert_events
        WHERE fired_at < now() - make_interval(days => %s) ORDER BY event_id LIMIT %s)''', (LOG_DAYS, limit)).rowcount


def delete_orphans(c, owner, ticker, set_id, drawings, layout_id=None):
    """Decision 5 held by the server: the alerts of every drawing a saved set no longer holds go with it (the Terminal asks
    first; any other client is held to the same rule). Called inside the drawings' own transaction; no table, no alert.
    RF36: the alerts whose reference reads this set (drawing_sets.resolve): a layout's set, the alerts naming that layout;
    the per-ticker set, the alerts naming no layout and those naming a layout that reads it by inheritance."""
    if c.execute("SELECT to_regclass('edge_bff.alerts') IS NOT NULL AS ok").fetchone()['ok'] is not True:
        return 0
    kept = [d.get('id') for d in drawings or [] if isinstance(d, dict) and isinstance(d.get('id'), str)]
    if layout_id is not None:
        scope = "x->'drawing'->>'layout_id' = %(l)s"
    elif drawing_sets.ready(c):
        scope = '''(NOT (x->'drawing' ? 'layout_id') OR EXISTS (SELECT 1 FROM edge_bff.terminal_layouts l
            WHERE l.owner_key = a.owner_key AND l.layout_id = x->'drawing'->>'layout_id' AND l.drawings_inherit
              AND NOT EXISTS (SELECT 1 FROM edge_bff.terminal_layout_drawings d WHERE d.owner_key = a.owner_key
                AND d.layout_id = l.layout_id AND d.ticker = a.ticker AND d.set_id = %(s)s)))'''
    else:
        scope = "NOT (x->'drawing' ? 'layout_id')"           # before migration 20261219_020 no reference names a layout
    return c.execute(f'''DELETE FROM edge_bff.alerts a WHERE owner_key=%(o)s AND ticker=%(t)s AND EXISTS (
            SELECT 1 FROM jsonb_array_elements(a.conditions) x WHERE x->>'kind'='drawing' AND x->'drawing'->>'set_id'=%(s)s
              AND NOT (x->'drawing'->>'drawing_id' = ANY(%(kept)s)) AND {scope})''',
                     {'o': owner, 't': ticker, 's': set_id, 'kept': kept, 'l': layout_id}).rowcount


def fresh_state():
    """The state an alert starts (again) with: an arm of its own, which the engine writes into its firings' ids. A firing of the time before an
    edit or a resume is told by it, and one after it is never taken for a repeat of the same candle's (ERRORS M1763). Nothing in it says
    "already read": an engine without arms reads it as an empty state."""
    return Jsonb({'v': 1, 'arm': secrets.token_hex(4)})


def armed_as(firing, state):
    """Whether a firing is of the alert's present life: its `arm` is the state's. An engine that sends no `arm` cannot say: it is taken."""
    return 'arm' not in firing or firing['arm'] == (state or {}).get('arm')


def rearm_once(c, owner, alert_id, sent):
    """A "once only" alert whose only message ended unsent for a reason that passes (Telegram or the mail service away, UNSENT_AGAIN) reads again:
    it was spent on a message nobody got (ERRORS M1774). One that can never arrive (no address, a blocked bot) leaves it as it was."""
    if 'sent' in sent.values() or not any(v in UNSENT_AGAIN for v in sent.values()):
        return 0
    return c.execute('''UPDATE edge_bff.alerts SET status='active', state=%s, revision=revision+1, updated_at=now() WHERE owner_key=%s AND alert_id=%s
        AND trigger='once' AND status='triggered' AND (expires_at IS NULL OR expires_at > now())''', (fresh_state(), owner, alert_id)).rowcount


UNSENT_AGAIN = {'telegram_expired', 'telegram_failed', 'email_expired', 'email_failed'}


class AlertStore:
    """edge_bff.alerts, alert_events, alert_settings; every public statement names the owner."""

    def __init__(self, store, site, origin='', telegram=None):
        self.store, self.site, self.origin = store, site, origin       # origin: the site's address, for the email's link
        self.telegram = telegram                                       # telegram_alerts.TelegramStore: the Telegram channel

    @contextmanager
    def connect(self):
        try:
            with self.store.connect() as c:
                yield c
        except psycopg.errors.UndefinedTable as e:
            raise not_ready() from e

    def list(self, owner, ticker=None, status=None):
        with self.connect() as c:
            return c.execute(f'''SELECT {", ".join(FIELDS)} FROM edge_bff.alerts WHERE owner_key=%s AND site=%s
                AND (%s::text IS NULL OR ticker=%s) AND (%s::text IS NULL OR status=%s) ORDER BY created_at DESC''',
                             (owner, self.site, ticker, ticker, status, status)).fetchall()

    def held(self, owner):
        with self.connect() as c:
            return c.execute('SELECT count(*) AS n FROM edge_bff.alerts WHERE owner_key=%s', (owner,)).fetchone()['n']

    def line_held(self, owner):
        """UD465: the line alerts the owner holds, every status counted (as the alerts held, UD336 1A)."""
        with self.connect() as c:
            return c.execute('SELECT count(*) AS n FROM edge_bff.alerts WHERE owner_key=%s AND line_alert', (owner,)).fetchone()['n']

    @staticmethod
    def _line_room(c, owner, line_limit, but=None):
        """Refuses a line alert past the plan's line alerts (UD465), the alert being changed (`but`) not counted."""
        n = c.execute('SELECT count(*) AS n FROM edge_bff.alerts WHERE owner_key=%s AND line_alert AND alert_id IS DISTINCT FROM %s',
                      (owner, but)).fetchone()['n']
        if n >= line_limit:
            code, status, message, details = plan_cap(LINE_KEY, line_limit, n + 1)
            raise failure(code, status, message=message, details=details)

    def drawing_exists(self, c, owner, ticker, ref):
        """The drawing is saved where the reference says (drawing_sets.resolve). RF36: an alert made on a drawing a layout
        shows from the per-ticker set makes that set the layout's own first (drawing_sets.take, a copy), so a layout's alert
        never reads a set the page with no layout open would change. The alerts made before RF36 on that set stay on the
        per-ticker set (UD502 B)."""
        lay = ref.get('layout_id')
        if lay is not None and drawing_sets.ready(c) and drawing_sets.own_row(c, owner, lay, ticker, ref['set_id']) is None \
                and drawing_sets.layout_inherits(c, owner, lay, lock=True):
            shown = drawing_sets.ticker_row(c, owner, ticker, ref['set_id'], lock=True)
            if shown is not None and any(isinstance(d, dict) and d.get('id') == ref['drawing_id'] for d in shown['drawings']):
                drawing_sets.take(c, owner, lay, ticker, ref['set_id'], shown)
        return drawing_in({}, c, drawing_key(owner, ticker, ref), ref['drawing_id']) is not None

    def with_geometry(self, owner, a):
        """The alert with each drawing condition's drawing as it is saved now (`geometry`, None when gone): what the worker
        checks the op against (a trend line offers crosses, a rectangle enters; CONTRACT.md 2.1). Never stored. The worker's
        view of the alert: without the conditions' `src` (EXEC-ALERT-LAYOUTS L1, edge-bff's alone)."""
        a = {**a, 'conditions': [for_worker(cond) for cond in a['conditions']]}
        if not any(cond.get('kind') == 'drawing' for cond in a['conditions']):
            return a
        with self.connect() as c:
            sets, conds = {}, []
            for cond in a['conditions']:
                if cond.get('kind') == 'drawing':
                    cond = {**cond, 'geometry': drawing_in(sets, c, drawing_key(owner, a['ticker'], cond['drawing']), cond['drawing']['drawing_id'])}
                conds.append(cond)
        return {**a, 'conditions': conds}

    def drawing_kinds(self, owner, rows):
        """UD343 (the Alerts page names what an alert watches in words, "Close Crossing trend line"): for each alert, the kind of
        each drawing its conditions read, by "<set_id>/<drawing_id>" (a drawing no longer saved is left out)."""
        out, sets = {}, {}
        with self.connect() as c:
            for r in rows:
                for cond in r['conditions']:
                    if cond.get('kind') != 'drawing':
                        continue
                    d = drawing_in(sets, c, drawing_key(owner, r['ticker'], cond['drawing']), cond['drawing']['drawing_id'])
                    if d and isinstance(d.get('kind'), str):
                        out.setdefault(r['alert_id'], {})[f"{cond['drawing']['set_id']}/{cond['drawing']['drawing_id']}"] = d['kind']
        return out

    def _drawings_held(self, c, owner, a):
        for k, cond in enumerate(a['conditions']):
            if cond['kind'] == 'drawing' and not self.drawing_exists(c, owner, a['ticker'], cond['drawing']):
                raise invalid(f'conditions[{k}].drawing', 'the drawing is not saved on this ticker any more: draw it again, or make the alert on another one')

    def create(self, owner, a, limit, line_limit=None, line=False):
        """A new alert within the plan's alerts held (`limit`) and, a line alert (`line`), its line alerts (`line_limit`)."""
        with self.connect() as c:
            c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s,0))', ('alerts:' + owner,))
            held = c.execute('SELECT count(*) AS n FROM edge_bff.alerts WHERE owner_key=%s', (owner,)).fetchone()['n']
            if held >= limit:
                code, status, message, details = plan_cap(LIMIT_KEY, limit, held + 1)
                raise failure(code, status, message=message, details=details)
            if line and line_limit is not None:
                self._line_room(c, owner, line_limit)
            self._drawings_held(c, owner, a)
            return c.execute(f'''INSERT INTO edge_bff.alerts(alert_id, owner_key, site, name, message, ticker, timeframe, conditions,
                    trigger, expires_at, notify, line_alert) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING {", ".join(FIELDS)}''',
                             ('a_' + secrets.token_hex(10), owner, self.site, a['name'], a['message'], a['ticker'], a['timeframe'],
                              Jsonb(a['conditions']), a['trigger'], a['expires_at'], Jsonb(a['notify']), bool(line))).fetchone()

    def get(self, owner, alert_id):
        with self.connect() as c:
            row = c.execute(f'SELECT {", ".join(FIELDS)} FROM edge_bff.alerts WHERE owner_key=%s AND alert_id=%s',
                            (owner, alert_id)).fetchone()
        if not row:
            raise failure('NOT_FOUND', 404)
        return row

    def _locked(self, c, owner, alert_id, revision):
        row = c.execute('''SELECT revision, status, expires_at, ticker, timeframe, trigger, conditions, name, message, notify,
            line_alert FROM edge_bff.alerts WHERE owner_key=%s AND alert_id=%s FOR UPDATE''',
                        (owner, alert_id)).fetchone()
        if not row:
            raise failure('NOT_FOUND', 404)
        if revision is not None and row['revision'] != revision:
            raise failure('REVISION_CONFLICT', 409, 'revision', details={'revision': row['revision']})
        return row

    def patch(self, owner, alert_id, change, revision, line_limit=None):
        """An edit: the fields of `change` (checked); a change of what is evaluated (conditions, timeframe, trigger) or a
        resume starts the alert afresh, with no worker state. `change['line_alert']`, the worker's reading of the new
        conditions, counts within the plan's line alerts (`line_limit`, UD465) when the alert becomes one."""
        with self.connect() as c:
            if change.get('line_alert') and line_limit is not None:
                c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s,0))', ('alerts:' + owner,))
            row = self._locked(c, owner, alert_id, revision)
            if change.get('line_alert') and not row['line_alert'] and line_limit is not None:
                self._line_room(c, owner, line_limit, but=alert_id)     # only an alert that becomes one: an edit of one held stays
            # ERRORS I-01: only a field whose value changes counts (a client may send the whole form: the Terminal's Save
            # with a new name or sound sends the trigger and expiry as they were), so a rename keeps the worker's state
            # and a stopped alert stays stopped
            moved = {k for k, v in change.items() if k != 'revision' and (k not in row or row[k] != v)}
            if change.get('status') == 'active':
                expiry = change['expires_at'] if 'expires_at' in change else row['expires_at']
                if expiry is not None and expiry <= datetime.now(timezone.utc):
                    raise invalid('status', 'this alert expired: give it a later expiry (edit it) to turn it on again')
            if 'conditions' in change:
                self._drawings_held(c, owner, {'ticker': row['ticker'], 'conditions': change['conditions']})
            sets, args = [], []
            for k in ('status', 'name', 'message', 'timeframe', 'trigger', 'expires_at', 'line_alert'):
                if k in change:
                    sets.append(f'{k}=%s')
                    args.append(change[k])
            for k in ('conditions', 'notify'):
                if k in change:
                    sets.append(f'{k}=%s')
                    args.append(Jsonb(change[k]))
            if {'conditions', 'timeframe', 'trigger'} & moved or (change.get('status') == 'active' and row['status'] != 'active'):
                sets.append('state=%s')
                args.append(fresh_state())
            # ERRORS E2-04 (the re-check of 2026-12-18): new conditions alone (the Terminal following a pane's settings) do not
            # run a stopped alert again; the dialog's own fields (interval, trigger, expiry) do
            if {'timeframe', 'trigger', 'expires_at'} & moved and 'status' not in change and row['status'] in ('triggered', 'expired'):
                sets.append("status='active'")      # an edited stopped alert runs again (the dialog's Save)
            return c.execute(f'''UPDATE edge_bff.alerts SET {", ".join(sets)}, revision=revision+1, updated_at=now()
                WHERE owner_key=%s AND alert_id=%s RETURNING {", ".join(FIELDS)}''', (*args, owner, alert_id)).fetchone()

    def delete(self, owner, alert_id):
        with self.connect() as c:
            gone = c.execute('DELETE FROM edge_bff.alerts WHERE owner_key=%s AND alert_id=%s', (owner, alert_id)).rowcount
        if not gone:
            raise failure('NOT_FOUND', 404)

    def bulk(self, owner, action, ids):
        with self.connect() as c:
            if action == 'delete':
                return c.execute('DELETE FROM edge_bff.alerts WHERE owner_key=%s AND alert_id = ANY(%s)', (owner, ids)).rowcount
            if action == 'telegram_on':                  # EXEC-ALERT-TELEGRAM: "Turn on for all my alerts"
                return c.execute('''UPDATE edge_bff.alerts SET notify=jsonb_set(notify, '{telegram}', 'true'), revision=revision+1,
                    updated_at=now() WHERE owner_key=%s AND alert_id = ANY(%s) AND notify->'telegram' IS DISTINCT FROM 'true'::jsonb''',
                                 (owner, ids)).rowcount
            if action == 'pause':
                return c.execute('''UPDATE edge_bff.alerts SET status='paused', revision=revision+1, updated_at=now()
                    WHERE owner_key=%s AND alert_id = ANY(%s) AND status='active' ''', (owner, ids)).rowcount
            return c.execute('''UPDATE edge_bff.alerts SET status='active', state=jsonb_build_object('v', 1, 'arm', substr(md5(random()::text || alert_id), 1, 8)),
                revision=revision+1, updated_at=now() WHERE owner_key=%s AND alert_id = ANY(%s) AND status IN ('paused', 'triggered')
                  AND (expires_at IS NULL OR expires_at > now())''', (owner, ids)).rowcount

    @staticmethod
    def since(days, now=None):
        """ERRORS P-07: the start of a period of `days` calendar days on the exchange's clock, today included ("Today" is
        from 00:00 WIB, "7D" the six days before it too), not a rolling count of hours."""
        today = (now or datetime.now(timezone.utc)).astimezone(WIB).date()
        return datetime.combine(today - timedelta(days=days - 1), dtime(0, 0), WIB)

    def log(self, owner, days, ticker=None, before=None, limit=LOG_PAGE):
        with self.connect() as c:
            return c.execute('''SELECT event_id, alert_id, alert_name, ticker, timeframe, fired_at, bar_time, data_date, late,
                    message, "values", sent, read_at, deliver_at FROM edge_bff.alert_events WHERE owner_key=%s AND site=%s
                    AND fired_at >= %s AND (%s::text IS NULL OR ticker=%s)
                    AND (%s::bigint IS NULL OR event_id < %s) ORDER BY event_id DESC LIMIT %s''',
                             (owner, self.site, self.since(days), ticker, ticker, before, before, limit)).fetchall()

    def log_count(self, owner, days, ticker=None):
        """ERRORS P-02: how many firings the period holds (the Log's foot says how many are shown of them)."""
        with self.connect() as c:
            return c.execute('''SELECT count(*) AS n FROM edge_bff.alert_events WHERE owner_key=%s AND site=%s AND fired_at >= %s
                AND (%s::text IS NULL OR ticker=%s)''', (owner, self.site, self.since(days), ticker, ticker)).fetchone()['n']

    def unread(self, owner):
        with self.connect() as c:
            return c.execute('SELECT count(*) AS n FROM edge_bff.alert_events WHERE owner_key=%s AND site=%s AND read_at IS NULL',
                             (owner, self.site)).fetchone()['n']

    def mark_read(self, owner, ids=None):
        with self.connect() as c:
            return c.execute('''UPDATE edge_bff.alert_events SET read_at=now() WHERE owner_key=%s AND site=%s AND read_at IS NULL
                AND (%s::bigint[] IS NULL OR event_id = ANY(%s))''', (owner, self.site, ids, ids)).rowcount

    def events_after(self, owner, after):
        """The firings after `after` for the stream (the shell's notifications, A8), each with the sound its alert asks for
        now (the alert's notify.sound; null when the alert is gone or plays none); the shell plays it only with a toast or a
        browser notification that was sent (the schedule decided those here, apply)."""
        with self.connect() as c:
            # UD467: a firing held for the schedule is not sent to the page until it is delivered (deliver_due gives it a
            # new event id then, so the stream sends it as it goes)
            return c.execute('''SELECT e.event_id, e.alert_id, e.alert_name, e.ticker, e.timeframe, e.fired_at, e.bar_time,
                    e.data_date, e.late, e.message, e."values", e.sent, e.deliver_at, a.notify->>'sound' AS sound
                    FROM edge_bff.alert_events e LEFT JOIN edge_bff.alerts a ON a.alert_id = e.alert_id AND a.owner_key = e.owner_key
                    WHERE e.owner_key=%s AND e.site=%s AND e.event_id > %s
                      AND NOT (e.deliver_at IS NOT NULL AND e.sent::text LIKE '%%"deferred"%%')
                    ORDER BY e.event_id LIMIT 20''', (owner, self.site, after)).fetchall()

    def last_event(self, owner):
        with self.connect() as c:
            return c.execute('SELECT coalesce(max(event_id), 0) AS n FROM edge_bff.alert_events WHERE owner_key=%s AND site=%s',
                             (owner, self.site)).fetchone()['n']

    def settings(self, owner):
        with self.connect() as c:
            row = c.execute('SELECT settings FROM edge_bff.alert_settings WHERE owner_key=%s', (owner,)).fetchone()
        return row['settings'] if row else {}

    def put_settings(self, owner, change):
        with self.connect() as c:
            return c.execute('''INSERT INTO edge_bff.alert_settings(owner_key, settings) VALUES (%s,%s)
                ON CONFLICT (owner_key) DO UPDATE SET settings = edge_bff.alert_settings.settings || EXCLUDED.settings, updated_at=now()
                RETURNING settings''', (owner, Jsonb(change))).fetchone()['settings']

    # -- the loop's side (no session: the worker's view of the site) --

    def deliver_due(self, principal_of, now=None, limit=200):
        """UD467: send the held firings whose schedule has opened (deliver_at reached): toast and browser to an open page,
        the email through the outbox, each judged now; a "once only" alert stops when one reached the person. A firing
        whose alert stopped first (paused, deleted, expired, already spent) is not sent (`stopped`); one whose schedule
        changed and is still closed waits for its next opening. Each sent row takes a new event id, so the page's stream
        sends it as it goes; its deliver_at becomes the moment it went (the shell's delivery window, the day's email
        limit). Returns how many rows were sent or stopped."""
        now = now or datetime.now(timezone.utc)
        n = 0
        with self.connect() as c:
            rows = c.execute('''SELECT event_id, alert_id, owner_key, firing_id, fired_at, bar_time, data_date, late, message, "values", sent
                FROM edge_bff.alert_events WHERE site=%s AND deliver_at IS NOT NULL AND deliver_at <= %s
                  AND sent::text LIKE '%%"deferred"%%'
                ORDER BY deliver_at, event_id LIMIT %s FOR UPDATE SKIP LOCKED''', (self.site, now, limit)).fetchall()
            for e in rows:
                a = c.execute('''SELECT alert_id, owner_key, name, message, ticker, timeframe, conditions, trigger, notify, status
                    FROM edge_bff.alerts WHERE alert_id=%s AND site=%s FOR UPDATE''', (e['alert_id'], self.site)).fetchone()
                sent, held = dict(e['sent']), [k for k, v in e['sent'].items() if v == 'deferred']
                # an alert that expired while its firing waited fired in time: it is sent (B10-F3's rule, in `apply`); one the person
                # stopped is not
                if a and a['status'] in ('active', 'expired'):
                    settings = c.execute('SELECT settings FROM edge_bff.alert_settings WHERE owner_key=%s', (a['owner_key'],)).fetchone()
                    sched = schedule_of(a, settings)
                    if not in_schedule(sched, now):
                        later = next_open(sched, now)
                        if later is not None:             # the schedule changed and is closed now: its next opening
                            c.execute('UPDATE edge_bff.alert_events SET deliver_at=%s WHERE event_id=%s', (later, e['event_id']))
                            continue
                        for k in held:
                            sent[k] = 'muted_schedule'     # a schedule with no day left: muted, as before UD467
                    else:
                        p = principal_of(a['owner_key'])
                        barred = not_sent(p, a)
                        if barred:
                            for k in held:
                                sent[k] = barred
                        else:
                            page = page_channels(a['owner_key'], a['notify'])
                            for k in held:
                                if k == 'email':
                                    sent[k] = self._email(c, a, p, True, e['fired_at'], e['message'], e['bar_time'], e['data_date'],
                                                          e['late'], e['values'], sending=now, firing_id=e['firing_id'])
                                elif k == 'telegram':
                                    sent[k] = self._telegram(c, a, e['firing_id'], True, e['fired_at'], e['message'], e['bar_time'],
                                                             e['data_date'], e['late'], e['values'])
                                else:
                                    sent[k] = page.get(k, 'no_page')
                else:
                    for k in held:
                        sent[k] = 'stopped'
                c.execute('''UPDATE edge_bff.alert_events SET sent=%s, deliver_at=%s,
                    event_id=nextval(pg_get_serial_sequence('edge_bff.alert_events', 'event_id')) WHERE event_id=%s''',
                          (Jsonb(sent), now, e['event_id']))
                if a and a['status'] in ('active', 'expired') and a['trigger'] == 'once' and reached_person(sent):
                    c.execute("UPDATE edge_bff.alerts SET status='triggered' WHERE alert_id=%s", (a['alert_id'],))
                n += 1
        return n

    def expire(self):
        with self.connect() as c:
            return c.execute('''UPDATE edge_bff.alerts SET status='expired', revision=revision+1, updated_at=now()
                WHERE site=%s AND status='active' AND expires_at IS NOT NULL AND expires_at <= now()''', (self.site,)).rowcount

    def feed_version(self):
        with self.connect() as c:
            row = c.execute('''SELECT count(*) AS n, coalesce(max(updated_at), 'epoch') AS u FROM edge_bff.alerts
                WHERE site=%s AND status='active' ''', (self.site,)).fetchone()
            # the drawings the active alerts may read: the newest change and the count (a set deleted, also by a layout's
            # delete, changes the count where it may not change the newest time), per-ticker and (RF36) per layout
            drawn = []
            for table in ('edge_bff.terminal_drawings', 'edge_bff.terminal_layout_drawings') if drawing_sets.ready(c) else ('edge_bff.terminal_drawings',):
                d = c.execute(f'''SELECT coalesce(max(t.updated_at), 'epoch') AS u, count(*) AS n FROM {table} t
                    WHERE EXISTS (SELECT 1 FROM edge_bff.alerts a WHERE a.site=%s AND a.status='active' AND a.owner_key=t.owner_key
                      AND a.ticker=t.ticker)''', (self.site,)).fetchone()
                drawn.append(f'{d["u"].isoformat()}:{d["n"]}')
        return f'{row["n"]}:{row["u"].isoformat()}:' + ':'.join(drawn)

    def feed(self):
        """This site's active alerts in evaluation form: each drawing condition carries its drawing as it is saved now (the
        alert follows the drawing, decision 5)."""
        with self.connect() as c:
            rows = c.execute('''SELECT alert_id, ticker, timeframe, conditions, trigger, state, owner_key, revision FROM edge_bff.alerts
                WHERE site=%s AND status='active' ORDER BY ticker, timeframe, alert_id''', (self.site,)).fetchall()
            sets = {}
            out = []
            for r in rows:
                conds = []
                for cond in r['conditions']:
                    cond = for_worker(cond)             # L1: the worker never reads src
                    if cond['kind'] == 'drawing':
                        cond = {**cond, 'geometry': drawing_in(sets, c, drawing_key(r['owner_key'], r['ticker'], cond['drawing']), cond['drawing']['drawing_id'])}
                    conds.append(cond)
                # EXEC-ALERT-LAYOUTS L3 (ERRORS M996): the alert's revision, so the worker hands each state with the revision it
                # read under and hands it again after an edit (save_states); the base of a feed by revision (L5)
                out.append({'alert_id': r['alert_id'], 'ticker': r['ticker'], 'timeframe': r['timeframe'], 'conditions': conds,
                            'trigger': r['trigger'], 'state': r['state'], 'revision': r['revision']})
        return out

    def db_now(self):
        with self.connect() as c:
            return c.execute('SELECT now() AS t').fetchone()['t']

    def save_states(self, states, since=None, revs=None):
        """The worker's states of its alerts. `revs` (EXEC-ALERT-LAYOUTS L3, ERRORS M996): the revision of the alert each
        state was read under; a state is saved only onto that revision (an alert edited since keeps the state its edit set,
        check round r2 E-04), and the worker hands its state again when the feed brings a new revision, so no state is lost.
        A worker that sends no revision (before L3): `since`, when the exchange began (an alert edited after it keeps its
        state; that state was then not handed again, M996)."""
        if not states:
            return 0
        with self.connect() as c:
            n = 0
            for alert_id, state in states.items():
                if not isinstance(alert_id, str) or not isinstance(state, dict):
                    continue
                if len(json.dumps(state)) > STATE_BYTES:
                    logger.warning(json.dumps({'event': 'alert_state_too_large', 'alert_id': alert_id}))
                    continue
                rev = (revs or {}).get(alert_id)
                rev = rev if isinstance(rev, int) and not isinstance(rev, bool) else None
                if rev is not None:
                    n += c.execute('UPDATE edge_bff.alerts SET state=%s WHERE alert_id=%s AND site=%s AND revision=%s',
                                   (Jsonb(state), alert_id, self.site, rev)).rowcount
                else:
                    n += c.execute('''UPDATE edge_bff.alerts SET state=%s WHERE alert_id=%s AND site=%s
                        AND (%s::timestamptz IS NULL OR updated_at < %s)''', (Jsonb(state), alert_id, self.site, since, since)).rowcount
        return n

    def apply(self, firing, principal_of, now=None, since=None):
        """One firing from the worker (CONTRACT.md section 5): the trigger state, the schedule, the email limits, the log row,
        the outbox row; idempotent by its firing id (a firing handed again after a lost acknowledgement writes nothing).
        Returns the log row's id, or None when nothing was written (the alert is gone, not active, or a repeat)."""
        now = now or datetime.now(timezone.utc)
        fid = firing.get('firing_id')
        if not isinstance(fid, str) or not 1 <= len(fid) <= 120:
            return None
        with self.connect() as c:
            a = c.execute('''SELECT alert_id, owner_key, name, message, ticker, timeframe, conditions, trigger, notify, status, expires_at, state FROM edge_bff.alerts
                WHERE alert_id=%s AND site=%s FOR UPDATE''', (firing.get('alert_id'), self.site)).fetchone()
            # ERRORS D-03: a firing is dated when the worker read it (detected_at), not when it is applied here
            fired, det = now, firing.get('detected_at')
            if isinstance(det, (int, float)) and not isinstance(det, bool):
                t = datetime.fromtimestamp(det / 1000, timezone.utc)
                if t <= now + timedelta(minutes=1):          # ERRORS D2-07: however old (it is then logged only), never ahead
                    fired = min(t, now)
            # one read before its alert's expiry is a firing of that alert, though the expiry was written before it was handed over
            # (up to one exchange; check round agents_20261226-all-r1 B10-F3); an alert the person stopped takes none
            if not a or not (a['status'] == 'active' or a['status'] == 'expired' and a['expires_at'] and fired <= a['expires_at']):
                return None
            if not armed_as(firing, a['state']):              # read before the alert was edited or turned on again
                return None
            if c.execute('SELECT 1 FROM edge_bff.alert_events WHERE owner_key=%s AND firing_id=%s', (a['owner_key'], fid)).fetchone():
                return None
            p = principal_of(a['owner_key'])
            barred = not_sent(p, a)
            values = {k: v for k, v in (firing.get('values') or {}).items() if k in ('close', 'value', 'target', 'time')}
            if isinstance((firing.get('values') or {}).get('label'), str):    # what the value is, for a short message (readingLabel)
                values['label'] = firing['values']['label'][:120]
            if (firing.get('values') or {}).get('touch') is True:             # the price reached it and may have left again: `close` is the price it reached (UD1071)
                values['touch'] = True
            if is_asset(a['ticker']) and PAIR.fullmatch(str((firing.get('values') or {}).get('pair') or '')):
                values['pair'] = firing['values']['pair']                     # BTCUSDT: what a coin is called on its chart
            text = message_of(a, values)[:2000]
            late, data_date, bar_time = bool(firing.get('late')), firing.get('data_date'), firing.get('bar_time')
            # ERRORS D-03: one that waited (edge-bff down or slow) is late after 5 minutes and, after an hour, logged only (as a
            # catch-up, UD330)
            waited = (now - fired).total_seconds()
            late = late or waited > LATE_SECONDS
            log_only = bool(firing.get('log_only')) or not deliverable(fired, now)
            settings = c.execute('SELECT settings FROM edge_bff.alert_settings WHERE owner_key=%s', (a['owner_key'],)).fetchone()
            sched = schedule_of(a, settings)                           # UD343: the alert's own schedule, else the account's
            # ERRORS D2-06: judged at the moment the worker read the firing, not when edge-bff applies it
            open_now = in_schedule(sched, fired)
            # UD467 (check round r2 D-03): a firing that read broker data (its data date: a Flow alert, a price alert's evening
            # check) comes when the data is published, in the evening; out of the schedule it is held, its log row written now
            # with its channels `deferred`, and sent when the schedule next opens (deliver_due), not muted for good
            deliver_at = next_open(sched, fired) if not open_now and isinstance(data_date, str) else None
            sent = {}
            if log_only:
                # a bar that closed more than an hour before (the worker caught up after a restart): the log only, nothing
                # sent (UD330 3A, CONTRACT.md 2.3)
                sent = {k: 'too_late' for k in CHANNELS if a['notify'].get(k)}
            elif barred:
                # the plan no longer holds alerts, or an item this one reads: the firing is kept in the log, nothing is sent
                sent = {k: barred for k in CHANNELS if a['notify'].get(k)}
            elif deliver_at is not None:
                sent = {k: 'deferred' for k in CHANNELS if a['notify'].get(k)}
                if not sent:
                    deliver_at = None                        # nothing to send: the Log is its only channel, written now
            else:
                sent = page_channels(a['owner_key'], a['notify']) if open_now else {k: 'muted_schedule' for k in ('toast', 'browser') if a['notify'].get(k)}
                if a['notify'].get('email'):
                    sent['email'] = self._email(c, a, p, open_now, fired, text, bar_time, data_date, late, values, firing_id=fid)
                if a['notify'].get('telegram'):
                    sent['telegram'] = self._telegram(c, a, fid, open_now, fired, text, bar_time, data_date, late, values)
            held = not log_only and not barred and deliver_at is not None
            row = c.execute('''INSERT INTO edge_bff.alert_events(alert_id, owner_key, site, firing_id, alert_name, ticker, timeframe,
                    fired_at, bar_time, data_date, late, message, "values", sent, deliver_at)
                    VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING event_id''',
                            (a['alert_id'], a['owner_key'], self.site, fid, a['name'], a['ticker'], a['timeframe'], fired,
                             bar_time if isinstance(bar_time, str) else None,
                             date.fromisoformat(data_date) if isinstance(data_date, str) else None, late, text,
                             Jsonb(values), Jsonb(sent), deliver_at if held else None)).fetchone()
            # ERRORS T-04: a log-only firing does not spend a "once only" alert (the worker reads on). UD346 B (the user
            # 2026-12-18: "B", ERRORS M909 D-05): a once alert stops only when something reached the person (a toast, a
            # browser notification or an email went); one muted by its schedule or over its email limit keeps reading,
            # and fires again on a later bar. An alert that sends nothing at all (every channel off) has the Log as its
            # only channel and stops on its firing.
            # ERRORS D2-05: an alert none of whose channels can ever send (an email with no address, a plan that ended) also
            # stops, instead of logging a row on every later bar; only a passing reason (the schedule, the day's email
            # limit, no page open) keeps it reading
            reached = reached_person(sent)
            spent = not log_only and reached
            # check round r2 E-04: the firing's state is not written onto an alert edited after its exchange began (`since`)
            c.execute('''UPDATE edge_bff.alerts SET last_fired_at=%s, status=CASE WHEN trigger='once' AND %s THEN 'triggered' ELSE status END,
                state=CASE WHEN %s::jsonb IS NULL OR (%s::timestamptz IS NOT NULL AND updated_at >= %s) THEN state ELSE %s::jsonb END WHERE alert_id=%s''',
                      (fired, spent, Jsonb(firing['state']) if isinstance(firing.get('state'), dict) else None, since, since,
                       Jsonb(firing['state']) if isinstance(firing.get('state'), dict) else None, a['alert_id']))
            return row['event_id']

    def _email(self, c, a, p, open_now, now, text, bar_time, data_date, late, values=None, sending=None, firing_id=''):
        """`now`: when the firing was read (the email's words and key); `sending`: when it goes (a held firing's delivery,
        UD467), the day whose limit it counts in."""
        if not open_now:
            return 'muted_schedule'
        day = (sending or now).astimezone(WIB).date()
        start = datetime.combine(day, dtime(0, 0), WIB)
        # a held firing sent today counts in today's limit, whenever it was read (UD467: deliver_at is when it went)
        mine = c.execute('''SELECT count(*) AS n FROM edge_bff.alert_events WHERE owner_key=%s
            AND (fired_at >= %s OR deliver_at >= %s) AND coalesce(deliver_at, fired_at) >= %s
            AND (sent->>'email')='sent' ''', (a['owner_key'], start, start, start)).fetchone()['n']
        limit = p.limit(EMAIL_KEY)                   # None: no row (the admin's '*'), no limit (the user 2026-12-17)
        if isinstance(limit, int) and not isinstance(limit, bool) and mine >= limit:
            return 'email_limit'
        # UD347 C (the user 2026-12-18: "C", ERRORS M909 D-09): no cap for every account together, only each person's
        # (the plan's terminal.alert_emails_day)
        to = c.execute('SELECT email FROM edge_bff.users WHERE owner_key=%s', (a['owner_key'],)).fetchone()
        if not to or not to['email']:
            return 'email_failed'
        enqueue(c, 'alert', to['email'], alert_email(a, text, now, bar_time, data_date, late, values, self.origin),
                key=f'alert:{a["alert_id"]}:{hashlib.sha256(f"{firing_id}{chr(10)}{text}".encode()).hexdigest()[:12]}:{now.isoformat()}')      # two candles read in one go are two emails
        return 'sent'

    def _telegram(self, c, a, firing_id, open_now, fired, text, bar_time, data_date, late, values):
        """The firing's message to the person's Telegram, on this transaction (telegram_alerts.enqueue): 'sent' (queued; the
        Log row is corrected when it ends unsent), or why it cannot go."""
        if not open_now:
            return 'muted_schedule'
        if self.telegram is None:
            return 'telegram_not_linked'
        return self.telegram.enqueue(c, a['owner_key'], firing_id, {
            'ticker': a['ticker'], 'name': a['name'], 'text': text, 'values': values or {}, 'path': chart_path(a),
            'own': (a['message'] or '') not in ('', DEFAULT_MESSAGE + a['name']),
            'data': data_words(a['timeframe'], bar_time, data_date, late, fired, a['ticker']),
            # the published broker data waits for nothing; a price bar of the exchange is about 10 minutes behind the market, a coin's is live
            'delayed': not data_date and not is_asset(a['ticker'])})


def alert_email_unsent(c, key, status):
    """Check round r2 D-06 (mailer.ON_UNSENT): an alert's email that ended unsent (failed after the last try, suppressed,
    expired) turns its firing's Log row from "sent" (queued) to what happened. The key is the one apply gave it,
    alert:<alert id>:<hash of the firing and its message>:<fired_at>. A once alert spent on it alone reads again when the reason passes (rearm_once)."""
    parts = key.split(':', 3)
    if len(parts) != 4 or parts[0] != 'alert':
        return
    try:
        fired = datetime.fromisoformat(parts[3])
    except ValueError:
        return
    for r in c.execute('''UPDATE edge_bff.alert_events SET sent = jsonb_set(sent, '{email}', to_jsonb(%s::text))
        WHERE alert_id=%s AND fired_at=%s AND sent->>'email' = 'sent' RETURNING owner_key, sent''', ('email_' + status, parts[1], fired)).fetchall():
        rearm_once(c, r['owner_key'], parts[1], r['sent'])


ON_UNSENT['alert'] = alert_email_unsent
TELEGRAM_UNSENT[:] = [rearm_once]


# ---- the worker's client and the loop ----------------------------------------------------------------------------------

class WorkerClient:
    """The private alert-worker (ALERT_WORKER_URL, ALERT_WORKER_KEY; config.py): validate one alert, exchange the feed."""

    def __init__(self, settings):
        self.url, self.key = settings.alert_worker_url, settings.alert_worker_key

    @property
    def ready(self):
        return bool(self.url)

    def post(self, path, body, timeout):
        r = httpx.post(self.url + path, json=body, headers={'x-alert-worker-key': self.key}, timeout=timeout)
        r.raise_for_status()
        return r.json()

    def validate(self, a):
        """The worker's reading of the conditions: {ok, reads_flow, conditions} or a refusal naming the field and the fix."""
        if not self.ready:
            raise not_ready()
        try:
            got = self.post('/v1/validate', {'ticker': a['ticker'], 'timeframe': a['timeframe'], 'conditions': a['conditions']}, 15)
        except (httpx.HTTPError, ValueError) as e:
            logger.warning(json.dumps({'event': 'alert_validate_failed', 'error': type(e).__name__}))
            raise not_ready() from e
        if not got.get('ok'):
            e = got.get('error') or {}
            raise failure('INVALID_CONDITION', 422, e.get('field') or 'conditions', e.get('message') or 'The condition cannot be read.',
                          e.get('details'))
        if got.get('reads_flow') and (a['timeframe'] != '1D' or a['trigger'] not in ('once', 'bar')):
            raise invalid('trigger', 'a Flow condition reads daily broker data: the timeframe is 1D and the trigger once or bar '
                          '(right: 1D, once per bar; wrong: 15m, once per minute)')
        if got.get('reads_contract') and a['trigger'] == 'minute':
            raise invalid('trigger', 'this figure is read when its candle has closed: the trigger is Once only, Once per bar or Once per bar close '
                          '(right: Once per bar close; wrong: Once per minute)')
        return got

    def exchange(self, site, alerts, version, acks):
        return self.post('/v1/exchange', {'site': site, 'version': version, 'alerts': alerts, 'acks': acks}, 30)


ENGINE_AWAY_SECONDS = 180                     # the engine is said to be away after this long without an answer
BLIND_TOLD_SECONDS = 180                      # ... and a source's trouble that passes by itself is told after this long
PASSING_BLIND = {'live_down', 'live_stopped', 'live_gap', 'files_down', 'failed', 'no_figure', 'no_data', 'contract_stopped'}
EXCHANGE_PAGES = 40                           # check round r2 L-06: pages of firings taken in a row (500 each, the worker's)


class AlertLoop:
    """Every ALERT_EXCHANGE_SECONDS: expire, hand the worker the site's active alerts when they changed, apply its firings,
    keep the states it sends, acknowledge what was applied (the next call carries the acks)."""

    def __init__(self, settings, alerts, client, principal_of):
        self.settings, self.alerts, self.client, self.principal_of = settings, alerts, client, principal_of
        self.stopping = asyncio.Event()
        self.sent_version, self.acks, self.failures = None, [], {}
        self.blind, self.heard_at = {}, None         # what the engine said last of the alerts it cannot read, and when it last answered (status)
        self.began = time.monotonic()
        # check round r2 D-04: a page's mark (page_open) is this process's; after a start (a deploy, a restart) the open
        # tabs reconnect within seconds (EventSource retry 3 s) and mark again, so the first exchange waits that long: a
        # firing waiting in the worker is applied once the pages are known, not as "no_page" to a tab that is open
        self.boot_wait = PAGE_SEEN_SECONDS

    def stop(self):
        self.stopping.set()

    def once(self):
        self.alerts.expire()
        self.alerts.deliver_due(self.principal_of)      # UD467: the held firings whose schedule opened
        version = self.alerts.feed_version()
        feed = None if version == self.sent_version else self.alerts.feed()
        started = self.alerts.db_now()              # r2 E-04: an alert edited from here on keeps the state its edit set
        got = self.client.exchange(self.settings.site, feed, version, self.acks)
        self.sent_version, self.acks = version, []
        self.blind, self.heard_at = got.get('blind') if isinstance(got.get('blind'), dict) else {}, time.monotonic()
        for f in got.get('firings') or []:
            fid = f.get('firing_id') if isinstance(f.get('firing_id'), str) else None
            try:
                self.alerts.apply(f, self.principal_of, since=started)
            except LayoutError:
                raise
            except Exception as e:
                # ERRORS D-01: a firing not applied is not acknowledged: the worker hands it again at the next exchange (it
                # keeps it until acknowledged), so a database hiccup loses nothing; one that fails FIRING_TRIES times in a
                # row is acknowledged and logged as dropped, so one bad firing never blocks the others for good
                n = self.failures[fid] = self.failures.get(fid, 0) + 1
                logger.error(json.dumps({'event': 'alert_firing_failed', 'alert_id': f.get('alert_id'), 'error': type(e).__name__, 'try': n}))
                if fid and n >= FIRING_TRIES:
                    logger.error(json.dumps({'event': 'alert_firing_dropped', 'alert_id': f.get('alert_id'), 'tries': n}))
                    self.failures.pop(fid, None)
                    self.acks.append(fid)
                continue
            if fid:
                self.failures.pop(fid, None)
                self.acks.append(fid)
        # ERRORS D2-11: the worker's state of an alert whose firing was not applied is not saved (a restart of the worker
        # before it hands the firing again would otherwise read on past it)
        held = {f.get('alert_id') for f in got.get('firings') or [] if isinstance(f.get('firing_id'), str) and f['firing_id'] in self.failures}
        revs = got.get('revs') if isinstance(got.get('revs'), dict) else None
        self.alerts.save_states({k: v for k, v in (got.get('states') or {}).items() if k not in held}, since=started, revs=revs)
        if got.get('resend'):                        # the worker restarted and holds no feed: hand it again next time
            self.sent_version = None
        # check round r2 L-06: the worker holds more firings than one answer carries (`more`): ask again at once, the acks of
        # this page with it, rather than one page every ALERT_EXCHANGE_SECONDS (3,550 firings took six minutes)
        return got.get('more') is True and not got.get('resend')

    def not_checked(self, alert_id, now=None):
        """Why an active alert is not being checked now, and since when: {why, since, message} or None (ERRORS M1767: it stood there as "Active" while its
        coin, its prices or the engine itself were gone). `engine`: no answer of the engine for ENGINE_AWAY_SECONDS."""
        now = now or time.monotonic()
        quiet = now - (self.heard_at if self.heard_at is not None else self.began)
        if quiet >= ENGINE_AWAY_SECONDS:
            return {'why': 'engine', 'since': (datetime.now(timezone.utc) - timedelta(seconds=quiet)).isoformat()}
        b = self.blind.get(alert_id)
        if not isinstance(b, dict) or not isinstance(b.get('why'), str) or isinstance(b.get('since'), bool) or not isinstance(b.get('since'), (int, float)):
            return None
        since = datetime.fromtimestamp(b['since'] / 1000, timezone.utc)
        if b['why'] in PASSING_BLIND and (datetime.now(timezone.utc) - since).total_seconds() < BLIND_TOLD_SECONDS:
            return None                                   # a moment's trouble is no news
        return {'why': b['why'], 'since': since.isoformat(), **({'message': b['message'][:200]} if isinstance(b.get('message'), str) else {})}

    async def run(self):
        if self.boot_wait > 0:
            try:
                await asyncio.wait_for(self.stopping.wait(), timeout=self.boot_wait)
            except asyncio.TimeoutError:
                pass
        while not self.stopping.is_set():
            try:
                # r2 L-06: the pages that wait are taken one after the other (at most EXCHANGE_PAGES in a row, then the pause)
                for _ in range(EXCHANGE_PAGES):
                    if not await asyncio.to_thread(self.once) or self.stopping.is_set():
                        break
            except LayoutError:
                pass                                 # ALERTS_NOT_READY: the tables are not there yet
            except Exception as e:
                logger.warning(json.dumps({'event': 'alert_exchange_failed', 'error': type(e).__name__}))
                self.sent_version = None
            try:
                await asyncio.wait_for(self.stopping.wait(), timeout=self.settings.alert_exchange_seconds)
            except asyncio.TimeoutError:
                pass


# ---- the routes --------------------------------------------------------------------------------------------------------

class Alerts:
    def __init__(self, settings, store):
        self.settings = settings
        self.telegram = TelegramAlerts(settings, store)
        self.store = AlertStore(store, settings.site, settings.origin, self.telegram.store)
        self.client = WorkerClient(settings)
        self.loop = None

    def start_loop(self, principal_of):
        """The exchange loop, or None while the worker is not configured."""
        if not self.client.ready:
            return None
        self.loop = AlertLoop(self.settings, self.store, self.client, principal_of)
        return self.loop

    def shown(self, row):
        """An alert as a page reads it; an active one that is not being checked now says why (`not_checked`)."""
        why = self.loop.not_checked(row['alert_id']) if self.loop and row['status'] == 'active' else None
        return {**alert_of(row), **({'not_checked': why} if why else {})}

    @staticmethod
    def alert_id(alert_id):
        if not ALERT_ID.fullmatch(alert_id):
            raise failure('NOT_FOUND', 404)
        return alert_id

    def routes(self, app, auth):
        store, client = self.store, self.client
        reader, writer = auth.need(CAPABILITY), auth.need(CAPABILITY, write=True)
        auth.ceiling(LIMIT_KEY, ALERTS_HARD)
        auth.ceiling(LINE_KEY, ALERTS_HARD)

        async def body_of(request):
            try:
                return json.loads(await request.body() or b'null')
            except (ValueError, RecursionError):
                raise invalid(None, 'The body is not JSON an alert can carry.')

        def limits(p):
            # UD343 (ALERTS_PAGE_MOCKUP's foot, "9 of 25 alerts used"): whether a plan sets the count (the admin's '*' reads
            # only the code's ceiling, ALERTS_HARD: the page says "no limit", the user 2026-12-17 "unlimited di MAIN")
            own = p.limit(LIMIT_KEY)
            return {'alerts': p.capped(LIMIT_KEY, ALERTS_HARD), 'line_alerts': p.capped(LINE_KEY, ALERTS_HARD),
                    'emails_day': p.limit(EMAIL_KEY), 'conditions': CONDITIONS_MAX,
                    'plan_limited': isinstance(own, int) and not isinstance(own, bool)}

        @app.get('/api/v1/alerts')
        async def list_alerts(ticker: str = '', status: str = '', p: Principal = Depends(reader)):
            if ticker and not is_ticker(ticker):
                raise invalid('ticker', 'ticker is 1 to 12 capital letters or digits')
            if status and status not in STATUSES:
                raise invalid('status', f'status is one of {", ".join(STATUSES)}')
            rows = await asyncio.to_thread(store.list, p.owner_key, ticker or None, status or None)
            held = await asyncio.to_thread(store.held, p.owner_key)
            line_held = await asyncio.to_thread(store.line_held, p.owner_key)
            unread = await asyncio.to_thread(store.unread, p.owner_key)
            kinds = await asyncio.to_thread(store.drawing_kinds, p.owner_key, rows)
            return JSONResponse({'alerts': [{**self.shown(r), 'drawing_kinds': kinds.get(r['alert_id'], {})} for r in rows],
                                 'held': held, 'line_held': line_held, 'unread': unread, 'limits': limits(p)})

        @app.post('/api/v1/alerts')
        async def create_alert(request: Request, p: Principal = Depends(writer)):
            body = await body_of(request)
            if isinstance(body, dict) and body.get('revision') is not None:
                raise invalid('revision', 'a new alert has no revision')
            a = checked_alert(body)
            held_items(p, a['conditions'])
            got = await asyncio.to_thread(client.validate, await asyncio.to_thread(store.with_geometry, p.owner_key, a))
            a['conditions'] = normalized_by_worker(got, a['conditions'])
            row = await asyncio.to_thread(store.create, p.owner_key, a, p.capped(LIMIT_KEY, ALERTS_HARD),
                                          p.capped(LINE_KEY, ALERTS_HARD), line_alert_of(got))
            return JSONResponse(self.shown(row), status_code=201)

        @app.get('/api/v1/alerts/log')
        async def log(days: int = 30, ticker: str = '', before: int = 0, p: Principal = Depends(reader)):
            if not 1 <= days <= LOG_DAYS:
                raise invalid('days', f'days is from 1 to {LOG_DAYS}')
            if ticker and not is_ticker(ticker):
                raise invalid('ticker', 'ticker is 1 to 12 capital letters or digits')
            rows = await asyncio.to_thread(store.log, p.owner_key, days, ticker or None, before or None)
            # ERRORS P-02: a page of LOG_PAGE rows, the period's total and whether older rows follow (?before=<oldest id>)
            total = await asyncio.to_thread(store.log_count, p.owner_key, days, ticker or None)
            # check round r2 P-02: the period's start (since), so a page keeping the older rows a reader opened keeps only
            # those still inside it (Today rolls at 00:00 WIB)
            return JSONResponse({'events': jsonable_encoder([event_of(r) for r in rows]), 'unread': await asyncio.to_thread(store.unread, p.owner_key),
                                 'total': total, 'more': len(rows) == LOG_PAGE, 'since': AlertStore.since(days).isoformat()})

        @app.get('/api/v1/alerts/log.csv')
        async def log_csv(days: int = 30, ticker: str = '', q: str = '', p: Principal = Depends(reader)):
            if not 1 <= days <= LOG_DAYS:
                raise invalid('days', f'days is from 1 to {LOG_DAYS}')
            if ticker and not is_ticker(ticker):
                raise invalid('ticker', 'ticker is 1 to 12 capital letters or digits')
            if len(q) > 100:
                raise invalid('q', 'q is a search of at most 100 characters')
            rows = await asyncio.to_thread(store.log, p.owner_key, days, ticker or None, None, CSV_ROWS)
            # ERRORS P2-08: the Log page's search, the same words it filters (name, ticker, message; case not counted)
            if q.strip():
                ql = q.strip().lower()
                rows = [r for r in rows if ql in f"{r['alert_name']} {r['ticker']} {r['message']}".lower()]
            # ERRORS P-11: a cell a spreadsheet would read as a formula (=, +, -, @, a tab or a return first) starts with '
            safe = lambda v: "'" + v if isinstance(v, str) and v[:1] in ('=', '+', '-', '@', '\t', '\r') else v
            out = io.StringIO()
            w = csv.writer(out)
            w.writerow(['time_wib', 'alert', 'ticker', 'timeframe', 'message', 'bar', 'broker_data_date', 'late', 'sent'])
            for r in rows:
                w.writerow([r['fired_at'].astimezone(WIB).strftime('%Y-%m-%d %H:%M'), safe(r['alert_name']), r['ticker'], r['timeframe'],
                            safe(r['message']), r['bar_time'] or '', r['data_date'] or '', 'yes' if r['late'] else '',
                            ' '.join(f'{k}:{v}' for k, v in sorted((r['sent'] or {}).items()))])
            return Response(out.getvalue(), media_type='text/csv; charset=utf-8',
                            headers={'Content-Disposition': 'attachment; filename="edge-alert-log.csv"', 'Cache-Control': 'no-store'})

        @app.post('/api/v1/alerts/log/read')
        async def mark_read(request: Request, p: Principal = Depends(writer)):
            body = await body_of(request) or {}
            ids = body.get('ids') if isinstance(body, dict) else None
            if ids is not None and (not isinstance(ids, list) or not all(isinstance(i, int) and not isinstance(i, bool) for i in ids)):
                raise invalid('ids', 'ids is a list of log row ids, or absent for every unread row')
            n = await asyncio.to_thread(store.mark_read, p.owner_key, ids)
            return JSONResponse({'read': n})

        @app.get('/api/v1/alerts/stream')
        async def stream(request: Request, p: Principal = Depends(reader)):
            # ERRORS D-06: the stream names the newest firing at its start and in every ping (an id the browser keeps), so a
            # tab that has seen no firing reconnects with it and gets what fired in between; no header: from now
            # a reopened stream (a new EventSource after a failed answer, edge-app.js) names it as ?last= (no header)
            header = request.headers.get('last-event-id') or request.query_params.get('last')
            try:
                last = int(header) if header not in (None, '') else None
            except ValueError:
                raise invalid('last-event-id', 'Last-Event-ID is the id of the last firing received')
            if last is None or last < 0:
                last = await asyncio.to_thread(store.last_event, p.owner_key)

            async def events():
                nonlocal last
                started, may = time.monotonic(), request.query_params.get('n') == '1'
                seen_page(p.owner_key, may)
                yield f'retry: 3000\nid: {last}\nevent: ping\ndata: {{}}\n\n'
                while time.monotonic() - started < STREAM_SECONDS:
                    if await request.is_disconnected():
                        break
                    seen_page(p.owner_key, may)
                    rows = await asyncio.to_thread(store.events_after, p.owner_key, last)
                    for r in rows:
                        last = r['event_id']
                        yield f'id: {last}\nevent: fired\ndata: {json.dumps(jsonable_encoder(event_of(r, datetime.now(timezone.utc))), ensure_ascii=False)}\n\n'
                    if not rows:
                        yield f'id: {last}\nevent: ping\ndata: {{}}\n\n'
                    await asyncio.sleep(STREAM_POLL)
            return StreamingResponse(events(), media_type='text/event-stream', headers={
                'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no', 'Content-Encoding': 'identity'})

        @app.get('/api/v1/alerts/settings')
        async def get_settings(p: Principal = Depends(reader)):
            return JSONResponse({'settings': await asyncio.to_thread(store.settings, p.owner_key)})

        @app.put('/api/v1/alerts/settings')
        async def put_settings(request: Request, p: Principal = Depends(writer)):
            change = checked_settings(await body_of(request))
            return JSONResponse({'settings': await asyncio.to_thread(store.put_settings, p.owner_key, change)})

        @app.post('/api/v1/alerts/bulk')
        async def bulk(request: Request, p: Principal = Depends(writer)):
            body = await body_of(request)
            if not isinstance(body, dict) or body.get('action') not in ('pause', 'resume', 'delete', 'telegram_on'):
                raise invalid('action', 'action is pause, resume, delete or telegram_on')
            ids = body.get('ids')
            if not isinstance(ids, list) or not 1 <= len(ids) <= ALERTS_HARD or not all(isinstance(i, str) and ALERT_ID.fullmatch(i) for i in ids):
                raise invalid('ids', 'ids is a list of alert ids')
            if body['action'] == 'telegram_on':
                await asyncio.to_thread(self.telegram.linked, p.owner_key)
            n = await asyncio.to_thread(store.bulk, p.owner_key, body['action'], ids)
            return JSONResponse({'changed': n})

        self.telegram.routes(app, reader, writer)            # before {alert_id}, which would read "telegram" as an id

        @app.get('/api/v1/alerts/{alert_id}')
        async def get_alert(alert_id: str, p: Principal = Depends(reader)):
            return JSONResponse(self.shown(await asyncio.to_thread(store.get, p.owner_key, self.alert_id(alert_id))))

        @app.patch('/api/v1/alerts/{alert_id}')
        async def patch_alert(alert_id: str, request: Request, p: Principal = Depends(writer)):
            body = await body_of(request)
            keys = {'status', 'name', 'message', 'timeframe', 'conditions', 'trigger', 'expires_at', 'notify', 'revision'}
            if not isinstance(body, dict) or not set(body) - {'revision'} or set(body) - keys:
                raise invalid(sorted(set(body) - keys)[0] if isinstance(body, dict) and set(body) - keys else None,
                              f'a change holds one or more of {", ".join(sorted(keys - {"revision"}))}, and revision')
            old = await asyncio.to_thread(store.get, p.owner_key, self.alert_id(alert_id))
            merged = checked_alert({**{k: old[k] for k in ('name', 'message', 'ticker', 'timeframe', 'conditions', 'trigger', 'notify')},
                                    'expires_at': None, **{k: v for k, v in body.items() if k not in ('status', 'revision', 'expires_at')}})
            change = {k: merged[k] for k in ('name', 'message', 'timeframe', 'conditions', 'trigger', 'notify') if k in body}
            if 'expires_at' in body:
                change['expires_at'] = checked_expiry(body['expires_at'])
            if 'status' in body:
                if body['status'] not in ('active', 'paused'):
                    raise invalid('status', 'status is active (resume) or paused')
                change['status'] = body['status']
            if {'conditions', 'timeframe', 'trigger'} & set(body) or change.get('status') == 'active':
                held_items(p, merged['conditions'])
            if {'conditions', 'timeframe', 'trigger'} & set(body):
                got = await asyncio.to_thread(client.validate, await asyncio.to_thread(store.with_geometry, p.owner_key, merged))
                if 'conditions' in change:
                    change['conditions'] = normalized_by_worker(got, merged['conditions'])
                change['line_alert'] = line_alert_of(got)
            return JSONResponse(self.shown(await asyncio.to_thread(store.patch, p.owner_key, alert_id, change,
                                                                 checked_revision(body.get('revision')),
                                                                 p.capped(LINE_KEY, ALERTS_HARD))))

        @app.delete('/api/v1/alerts/{alert_id}', status_code=204)
        async def delete_alert(alert_id: str, p: Principal = Depends(writer)):
            await asyncio.to_thread(store.delete, p.owner_key, self.alert_id(alert_id))
            return Response(status_code=204)
