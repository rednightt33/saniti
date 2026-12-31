"""The Strategy Monitor (EXEC-STRATEGY-ENGINE, go user 2026-12-27: "Go, pakai usulan Anda"; migration 20261227_100). The private
strategy-worker (apps/strategy-worker; STRATEGY_WORKER_URL, STRATEGY_WORKER_KEY) reads the candles and says how near each watched
ticker is to each setup, its signals, and where a trade's prices end it. edge-bff keeps the signals and the paper trades, sizes them,
holds the limits and the pause, and tells Telegram. It computes no indicator and no condition. No order leaves EDGE.

Beside its setups stand the strategies of the AI traders the owner put on the table (app/strategy_added.py, UD1120), which the asset-indicator-worker judges. Each engine is asked by itself: one that does not answer leaves its rows as they
were, and the other's go on.

Routes (the tab strategy_monitor, at the lab stage: the admin on the beta; writes with the CSRF header):
  GET  /api/strategy/v1/state      the Setups table, the open trades, the totals, the engine's health and the settings; from memory, asked
                                   by an open page every few seconds (304 while nothing changed)
  GET  /api/strategy/v1/trades     the signals and trades that are over, newest first, and what each setup made beside its backtest
  GET  /api/strategy/v1/bars?ticker=&trade=            the chart's 5-minute candles (28 days; an old trade's own days)
  GET  /api/strategy/v1/chart?ticker=&setup=&trade=    one setup's panes, strips, marks and levels over them
  PUT  /api/strategy/v1/settings   {settings, revision}
  POST /api/strategy/v1/pause      {paused, side?}: no new trade is opened, of the long or the short setups or of all; open ones keep their stop and target
  POST /api/strategy/v1/trade      {ticker, setup, on}: the switch of one row (UD1005): off, its signals are told and stored, and open no trade
  GET /api/strategy/v1/added/offer, .../count, POST, DELETE /api/strategy/v1/added: the strategies of the AI traders on the table (app/strategy_added.py)
  GET, DELETE /api/strategy/v1/telegram, POST .../telegram/link, .../telegram/test    the chat the messages go to, of the signals' own bot
                                   (UD970; TELEGRAM_STRATEGY_BOT_TOKEN, telegram_alerts.SIGNALS), or of the alert bot while that one has no token
Errors: {"error": {code, field?, message}}: 422 INVALID_INPUT, 404 NOT_FOUND / NO_CANDLES, 409 REVISION_CONFLICT, 503
STRATEGY_NOT_READY (the worker, the tables or the first reading are not there yet).

The rules kept here (the figures in words: STRATEGY_FORMULAS.md):
- A signal is stored once, with the version of its setup, and never rewritten from the candles; when a later reading no longer gives it
  (a corrected candle) the row stands and gone_at says so.
- Paper takes a signal unless one of SKIPS holds, in that order; the reason is stored. A signal first seen LATE_SECONDS after its candle
  closed is not taken: its price has passed.
- A signal is one message, sent once paper bought or did not (seconds later, at the open of the next candle; UD1003): its prices, or why not. Where no
  price has come WAIT_SECONDS after the close, the signal is told alone and the other message follows.
- Size = risk / (the stop's distance x the setup's overshoot), at most max_leverage x the balance. Risk is a share of the starting balance.
- A row's switch and a setup's mode are one truth: `settings.off` names the rows that are off of a setup that trades (`mode` paper) on others; a setup off on
  every ticker is `signals`. `settings.sides` says which direction may open trades; both closed is `paused`.
- The day of the daily limit is a WIB day, as every time the page shows.
"""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import gzip
import hashlib
import json
import logging
import math
import threading
import time

import httpx
import psycopg
from fastapi import Depends, Request, Response
from fastapi.encoders import jsonable_encoder
from psycopg.types.json import Jsonb

from . import shell_files
from .backtest import accepts_gzip
from .layouts import LayoutError, invalid
from .principal import LIVE, Principal, beta_only
from .strategy_added import PAPER, Rules, is_added
from .telegram_alerts import SIGNALS

logger = logging.getLogger('edge_bff.strategy')

TAB, VIEW, BASE = 'strategy_monitor', 'strategy_monitor.view', '/api/strategy/v1'
KEY_HEADER = 'x-strategy-worker-key'
EXCHANGE_SECONDS, SOON_SECONDS = 5, 1    # between two exchanges; while a signal waits for the price it goes in at
CANDLE_SECONDS = 300
LATE_SECONDS = 600                       # a signal first seen this long after its candle closed is not taken
WAIT_SECONDS = 60                        # a signal whose next candle has not opened by then is told without what paper did
STOPPED_SECONDS = 900                    # the newest candle closed this long ago: the engine stands still
LOOK_BACK_SECONDS = 3 * 86400            # signals compared with the stored ones at every exchange
FEE_SIDE_PCT = 0.1                       # each side of a paper trade
HISTORY = 500                            # trades that are over, for the page
OLD_TRADE_SECONDS = 20 * 86400           # a trade older than this has its own candle window
WIB = timezone(timedelta(hours=7))
MODES = ('signals', 'paper')             # `live` needs the order service and the user's go (EXEC-STRATEGY-ENGINE J)
RUNNING = ('entering', 'open')
TOUCH = 'touch'                          # strategy_trades.close_tf of a stop that ends the trade at its price, on whatever candle reaches it
SIDES = ('long', 'short')
# the defaults of UD961 3, and at most 6 open trades since UD1120; a setup's own risk and leverage come from the worker's setups.json (`paper`)
DEFAULTS = {'balance': 1000, 'max_open': 6, 'day_loss_pct': 5, 'telegram': {'signal': True, 'closed': True, 'stopped': True}}
LIMITS = {'risk_pct': (0.1, 10, 'a risk from 0.1 to 10%'), 'max_leverage': (1, 20, 'a leverage from 1 to 20'), 'balance': (10, 10_000_000, 'a balance from $10 to $10,000,000'),
          'max_open': (1, 20, '1 to 20 open trades'), 'day_loss_pct': (0.5, 50, 'a daily loss from 0.5 to 50%')}
SKIP_WORDS = {'already_open': 'Paper did not buy: this strategy still has an open trade on this coin.', 'max_open': 'Paper did not buy: the most open trades is reached.',
              'day_loss': 'Paper did not buy: the daily loss limit is reached.', 'paused': 'Paper did not buy: new trades are paused.', 'signals_only': 'Signal only: no paper trade.',
              'not_watched': 'Paper did not buy: the setup was changed or taken off before the next candle.', 'late': f'Paper did not buy: it was read more than {LATE_SECONDS // 60} minutes late.',
              'stop_too_far': 'Paper did not buy: the stop is too far away for this setup.'}
AT_SIGNAL = ('already_open', 'max_open', 'day_loss', 'paused', 'signals_only', 'late', 'stop_too_far')      # decided when the signal is stored, and each of them told (the user 2026-12-31: "Alasannya harus tersimpan dan diberitahukan")
END_WORDS = {'target': 'take profit', 'stop': 'stop loss', 'time': 'time limit', 'emergency': 'emergency stop'}


def skip_words(why, side):
    return SKIP_WORDS[why] if side == 'long' else SKIP_WORDS[why].replace('did not buy', 'did not sell')


def name_of(setups, setup):
    return (setups.get(setup) or {}).get('name') or setup


def dollars(x):
    return money(x, 0 if abs(x) >= 100 or round(x, 2) == round(x) else 2)


def overs(dist, limit):
    """A distance; one just over the limit is never written as the limit."""
    return next((w for w in (f'{dist:.{k}f}' for k in (1, 2, 3)) if limit is None or float(w) > limit), f'{dist:.4f}')


def too_far_words(t, e, limit, decimals):
    """Not bought at the next candle's open."""
    away = overs(e['dist_pct'], limit)
    return f'Paper did not {"buy" if t["side"] == "long" else "sell"} at {e["price"]:,.{decimals}f}: the stop at {e["stop"]:,.{decimals}f} is {away}% away, over the {"" if limit is None else f"{limit:g}% "}limit.'


def moment(at):
    return at.astimezone(WIB).strftime('%d %b %H:%M WIB')


def decimals_of(price):
    """How many decimals a price is written with where no engine reads its coin any more (apps/asset-indicator-worker/src/setups.ts decimalsOf)."""
    return 2 if price >= 1000 else 3 if price >= 1 else min(10, 3 - math.floor(math.log10(price)))


def held_words(t, decimals):
    """What an opened paper trade holds, a line each."""
    price, from_entry = lambda v: f'{v:,.{decimals}f}', lambda v: signed((v / t['entry'] - 1) * 100, 1)
    return '\n'.join([f'Stop {price(t["stop"])} ({from_entry(t["stop"])}%)' + ('' if t['close_tf'] == TOUCH else f', if a {t["close_tf"]} candle closes {"under" if t["side"] == "long" else "over"} it'),
                      *([f'Emergency stop {price(t["emergency"])} ({from_entry(t["emergency"])}%), as soon as it is touched'] if t['emergency'] is not None else []),
                      f'Target {price(t["target"])} ({from_entry(t["target"])}%)' if t['target'] is not None else 'No target',
                      f'Size {dollars(t["size_usd"])}, risk {dollars(t["risk_usd"])}',
                      f'Time limit {moment(t["until_at"])}'])


def signal_message(d, ticker, at, side, group):
    """The one message of a candle's signals, `group`: (trade, its setup's name, why paper did not take it or None). UD1003, mockup v11 B (the user 2026-12-28: "Pakai B dan pasang")."""
    names, long = ', '.join(name for _, name, _ in group), side == 'long'
    bought = lambda t: f'Paper {"bought" if long else "sold short"} at {t["entry"]:,.{d["decimals"]}f} ({moment(t["entry_at"])})'
    note = {'id': signal_id(ticker, side, at, [t['setup'] for t, _, _ in group]), 'ticker': d['symbol'], 'name': f'{names}: {"buy" if long else "sell"} signal'}
    if len(group) == 1:
        (t, _, why), = group
        return {**note, 'text': why or f'{bought(t)}\n{held_words(t, d["decimals"])}'}
    if not any(why for _, _, why in group) and len({(t['entry'], t['entry_at']) for t, _, _ in group}) == 1:
        return {**note, 'text': bought(group[0][0]), 'parts': [[name, held_words(t, d['decimals'])] for t, name, _ in group]}
    return {**note, 'text': f'{"Buy" if long else "Sell"} signal at {group[0][0]["close"]:,.{d["decimals"]}f} ({moment(when(at + CANDLE_SECONDS))})', 'parts': [[name, why or f'{bought(t)}\n{held_words(t, d["decimals"])}'] for t, name, why in group]}


def signal_id(ticker, side, at, setups):
    """`setups`: their ids, for two of them may have one name."""
    return f'strategy:signal:{ticker}:{side}:{at}:{hashlib.sha256(", ".join(sorted(setups)).encode()).hexdigest()[:8]}'


def not_ready(message='The strategy engine is not running yet. Try again in a few seconds.'):
    return LayoutError(503, {'code': 'STRATEGY_NOT_READY', 'message': message}, {'Retry-After': '3'})


def missing(message, code='NOT_FOUND'):
    return LayoutError(404, {'code': code, 'message': message})


def when(seconds):
    return None if seconds is None else datetime.fromtimestamp(seconds, timezone.utc)


def secs(moment):
    return None if moment is None else int(moment.timestamp())


def money(x, places=2):
    return f'{"−" if x < 0 else ""}${abs(x):,.{places}f}'


def signed(x, places=2):
    return f'{"+" if x > 0 else "−" if round(x, places) < 0 else ""}{abs(x):,.{places}f}'


# ---- the settings ----------------------------------------------------------------------------------------------------

def checked_settings(value, setups):
    """The settings as they are stored: every setup the engine knows, each figure inside LIMITS; the first wrong one is named."""
    def figure(at, v, name, whole=False):
        low, high, words = LIMITS[name]
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not low <= v <= high or (whole and v != int(v)):
            raise invalid(at, f'Enter {words}.')
        return int(v) if whole else v
    if not isinstance(value, dict) or not isinstance(value.get('setups'), dict) or not isinstance(value.get('telegram'), dict):
        raise invalid('settings', 'settings is {setups, balance, max_open, day_loss_pct, telegram}.')
    out = {'setups': {}, 'balance': figure('balance', value.get('balance'), 'balance'), 'max_open': figure('max_open', value.get('max_open'), 'max_open', True),
           'day_loss_pct': figure('day_loss_pct', value.get('day_loss_pct'), 'day_loss_pct'), 'telegram': {}}
    for k in DEFAULTS['telegram']:
        if not isinstance(value['telegram'].get(k), bool):
            raise invalid(f'telegram.{k}', f'telegram.{k} is true or false.')
        out['telegram'][k] = value['telegram'][k]
    for s in setups:
        mine, at = value['setups'].get(s['id']), f'setups.{s["id"]}'
        if not isinstance(mine, dict):
            raise invalid(at, f'{at} is {{mode, risk_pct, max_leverage}}.')
        if mine.get('mode') not in MODES:
            raise invalid(f'{at}.mode', 'mode is signals or paper; live orders are not connected.')
        out['setups'][s['id']] = {'mode': mine['mode'], 'risk_pct': figure(f'{at}.risk_pct', mine.get('risk_pct'), 'risk_pct'),
                                  'max_leverage': figure(f'{at}.max_leverage', mine.get('max_leverage'), 'max_leverage')}
    return out


def settings_with_defaults(stored, setups):
    """The stored settings, and the defaults for what they do not hold yet (a setup added since). Those of a setup that is not in `setups` stay: its engine may only be away (the check of 2026-12-31, ERRORS M1884)."""
    kept = stored or {}
    return {**{k: kept.get(k, v) for k, v in DEFAULTS.items() if k != 'telegram'}, 'sides': {k: (kept.get('sides') or {}).get(k, True) for k in SIDES}, 'off': kept.get('off') or [], 'telegram': {**DEFAULTS['telegram'], **kept.get('telegram', {})},
            'setups': {**(kept.get('setups') or {}), **{s['id']: (kept.get('setups') or {}).get(s['id']) or {'mode': 'paper', **s['paper']} for s in setups}}}


def sides_of(settings, paused):
    """{long, short}: may setups of that direction open new trades."""
    return {k: not paused and (settings.get('sides') or {}).get(k, True) for k in SIDES}


def trades_row(settings, ticker, setup):
    """Whether a signal of this row opens a trade: its switch."""
    return (settings['setups'].get(setup) or {}).get('mode') == 'paper' and f'{ticker}|{setup}' not in settings['off']


def tidy(settings):
    """`off` names no row of a setup that is off as a whole."""
    return {**settings, 'off': sorted({o for o in settings.get('off') or [] if (settings['setups'].get(o.split('|')[1]) or {}).get('mode') != 'signals'})}


def switched(settings, ticker, setup, on, tickers):
    """The settings with one row's switch turned; `tickers`: those the setup is watched on. The other rows stay as they were."""
    rows, mine = {f'{t}|{setup}' for t in tickers}, settings['setups'][setup]
    off = set(settings['off']) if mine['mode'] == 'paper' else set(settings['off']) | rows
    off = off - {f'{ticker}|{setup}'} if on else off | {f'{ticker}|{setup}'}
    return tidy({**settings, 'off': list(off), 'setups': {**settings['setups'], setup: {**mine, 'mode': 'signals' if rows <= off else 'paper'}}})


def sized(mine, balance, dist_pct, overshoot):
    """(size, risk) in dollars of a trade whose stop lies dist_pct away: the risk is what that size loses there, so less than the setting where the leverage holds the size back."""
    lost = dist_pct / 100 * overshoot
    size = min(balance * mine['risk_pct'] / 100 / lost, balance * mine['max_leverage'])
    return size, size * lost


# ---- the store -------------------------------------------------------------------------------------------------------

TRADE = '''trade_id, ticker, setup, version, side, signal_at, close, extreme, atr, dist_pct, facts, gone_at, status, skipped_for, entry_at, entry, stop, target,
    emergency, until_at, close_tf, size_usd, risk_usd, leverage, ended_at, exit, ended_by, result_pct, result_r, result_usd'''


SIGNAL = {'ticker', 'setup', 'version', 'side', 't', 'close', 'extreme', 'atr', 'dist_pct', 'too_far', 'facts'}      # what a signal of an engine holds
UNWRITABLE = (psycopg.DataError, psycopg.IntegrityError, KeyError, TypeError, ValueError, ZeroDivisionError)      # figures that are not whole, or that the table refuses; a database that is away is none


class StrategyStore:
    def __init__(self, store):
        self.store = store

    def running(self):
        with self.store.connect() as c:
            return c.execute(f'SELECT {TRADE} FROM edge_bff.strategy_trades WHERE status = ANY(%s) ORDER BY trade_id', (list(RUNNING),)).fetchall()

    def since(self, now):
        """From which candle on the signals are compared: LOOK_BACK_SECONDS, or back to the last candle read before a longer stop."""
        with self.store.connect() as c:
            last = c.execute("SELECT min(candle_at) AS at FROM edge_bff.strategy_engine WHERE setups <> '{}'").fetchone()['at']
        return min(now - LOOK_BACK_SECONDS, secs(last) if last else now)

    def save(self, settings, revision):
        """The settings window's. (settings, revision)"""
        with self.store.connect() as c:
            row = c.execute('SELECT settings, revision FROM edge_bff.strategy_settings WHERE id = 1 FOR UPDATE').fetchone()
            had = row['settings'] if row else {}                # what the window does not show stays: the switches, and the setups of an engine that is away
            settings = tidy({**settings, **{k: v for k, v in had.items() if k in ('sides', 'off')}, 'setups': {**(had.get('setups') or {}), **settings['setups']}})
            if row is None and revision == 0:                  # nothing saved yet
                new = c.execute('INSERT INTO edge_bff.strategy_settings(id, settings) VALUES (1, %s) ON CONFLICT (id) DO NOTHING RETURNING revision', (Jsonb(settings),)).fetchone()
            elif row is not None and row['revision'] == revision:
                new = c.execute('UPDATE edge_bff.strategy_settings SET settings = %s, revision = revision + 1, updated_at = now() WHERE id = 1 RETURNING revision', (Jsonb(settings),)).fetchone()
            else:
                new = None
        if not new:
            raise LayoutError(409, {'code': 'REVISION_CONFLICT', 'message': 'The settings changed in another tab or device. Open them again to see the new ones, then save.'})
        return settings, new['revision']

    def change(self, edit, defaults):
        """The stored settings through `edit(settings, paused)`, which answers both, under the row's lock: {settings, paused, revision}."""
        with self.store.connect() as c:
            c.execute('INSERT INTO edge_bff.strategy_settings(id, settings) VALUES (1, %s) ON CONFLICT (id) DO NOTHING', (Jsonb(defaults),))
            row = c.execute('SELECT settings, paused FROM edge_bff.strategy_settings WHERE id = 1 FOR UPDATE').fetchone()
            settings, paused = edit(row['settings'], row['paused'])
            return c.execute('UPDATE edge_bff.strategy_settings SET settings = %s, paused = %s, revision = revision + 1, updated_at = now() WHERE id = 1 RETURNING settings, paused, revision',
                             (Jsonb(settings), paused)).fetchone()

    def pause(self, paused, defaults, side=None):
        """New trades of one direction, or of both, closed or opened again."""
        def edit(settings, was):
            sides = {k: not paused for k in SIDES} if side is None else {**sides_of(settings, was), side: not paused}
            return {**settings, 'sides': sides}, not any(sides.values())
        return self.change(edit, defaults)

    def switch(self, ticker, setup, on, setups):
        """One row's switch. `setups`: the engine's."""
        tickers = next(s['watched'] for s in setups if s['id'] == setup)
        return self.change(lambda settings, paused: (switched(settings_with_defaults(settings, setups), ticker, setup, on, tickers), paused), settings_with_defaults(None, setups))

    def over(self):
        with self.store.connect() as c:
            return c.execute(f'''SELECT {TRADE} FROM edge_bff.strategy_trades WHERE status IN ('closed', 'skipped') ORDER BY signal_at DESC, trade_id DESC LIMIT %s''', (HISTORY,)).fetchall()

    def record(self):
        """What the closed trades of each setup made, in R (the figures of HYPEUSDT_STRATEGIES.md 8.1)."""
        with self.store.connect() as c:
            rows = c.execute('''SELECT setup, count(*) AS trades, 100.0 * count(*) FILTER (WHERE result_r > 0) / count(*) AS win_rate, avg(result_r) FILTER (WHERE result_r > 0) AS avg_win,
                    avg(result_r) FILTER (WHERE result_r <= 0) AS avg_loss, avg(result_r) AS expectancy,
                    sum(result_r) FILTER (WHERE result_r > 0) / nullif(-sum(result_r) FILTER (WHERE result_r <= 0), 0) AS profit_factor
                FROM edge_bff.strategy_trades WHERE status = 'closed' GROUP BY setup''').fetchall()
        return {r['setup']: {k: (None if v is None else float(v) if k != 'trades' else v) for k, v in r.items() if k != 'setup'} for r in rows}

    def trade(self, trade_id):
        with self.store.connect() as c:
            return c.execute(f'SELECT {TRADE} FROM edge_bff.strategy_trades WHERE trade_id = %s', (trade_id,)).fetchone()


def ask_of(t):
    """A stored trade as the worker follows it."""
    held = None if t['entry_at'] is None else {'side': t['side'], 'entry_t': secs(t['entry_at']), 'stop': t['stop'], 'target': t['target'], 'emergency': t['emergency'], 'close_tf': t['close_tf'], 'until': secs(t['until_at'])}
    return {'id': str(t['trade_id']), 'ticker': t['ticker'], 'setup': t['setup'], 'version': t['version'], 'signal_t': secs(t['signal_at']), 'extreme': t['extreme'], 'atr': t['atr'], 'held': held}


class Keeper:
    """One exchange's answer written down, in one transaction: new signals and paper's decision on each, entries and ends of the running
    trades, signals that are gone, and the messages. Two edge-bff at once (a deploy) take turns by an advisory lock."""

    def __init__(self, store, enqueue=None, owner=lambda: None, clock=time.time, link=None):
        """`enqueue`, `link`: of the bot that carries the messages (telegram_alerts.TelegramStore); None without one."""
        self.store, self.enqueue, self.owner, self.clock, self.link = store, enqueue, owner, clock, link
        self.unfollowed = set()          # the trades whose error is logged already
        self.waited = set()              # the signals told without what paper did

    def keep(self, got, since):
        """`since`: the signals of candles from that moment on are in `got`. got['away'](setup): it is of an engine that gave no answer this time; got['unread']: the (ticker, setup) that could not be read."""
        now, setups = self.clock(), {s['id']: s for s in got['setups']}
        with self.store.connect() as c:
            if not self.alone(c):
                return None
            stored = self.settings_of(c)
            settings, notes = settings_with_defaults(stored['settings'], got['setups']), []
            started = self.engine(c, got['tickers'], got['setups'], now, settings, notes, got.get('away', lambda setup: False))
            self.follow(c, got, setups, settings, now, notes)
            self.signals(c, got, setups, settings, sides_of(settings, stored['paused']), started, now, since, notes)
            waited = self.waited | {i for n in notes for i in n.pop('waited', ())}
            for n in notes:
                self.tell(c, n)
            answer = {'settings': settings, 'paused': stored['paused'], 'revision': stored['revision'], 'telegram': self.channel(c), **self.totals(c, settings, now)}
        self.waited = waited                 # once it is written: a message that was rolled back is sent by the next exchange
        return answer

    def silent(self, setups):
        """The worker gives no answer: its stop is told from the stored candles (this edge-bff may have started after it fell silent), and the day moves on.
        `setups`: of the last answer. The totals as they are now, or None."""
        now = self.clock()
        with self.store.connect() as c:
            if not self.alone(c):
                return None
            settings, notes = settings_with_defaults(self.settings_of(c)['settings'], setups), []
            self.engine(c, None, setups, now, settings, notes)
            for n in notes:
                self.tell(c, n)
            return {'telegram': self.channel(c), **self.totals(c, settings, now)}

    @staticmethod
    def alone(c):
        return c.execute("SELECT pg_try_advisory_xact_lock(hashtext('edge_bff.strategy')) AS ok").fetchone()['ok']

    @staticmethod
    def settings_of(c):
        return c.execute('SELECT settings, paused, revision FROM edge_bff.strategy_settings WHERE id = 1').fetchone() or {'settings': None, 'paused': False, 'revision': 0}

    def tell(self, c, note):
        owner = self.owner() if self.enqueue else None
        got = self.enqueue(c, owner, note.pop('id'), {**note, 'open': {'words': 'Open Strategy Monitor', 'path': '/' + TAB}}) if owner else 'telegram_off'
        if got not in ('sent', None):                                 # a message nobody gets is said here, and by the page (channel)
            logger.warning(json.dumps({'event': 'strategy_message_not_sent', 'why': got, 'message': note['name']}))

    def channel(self, c):
        """Whether the messages reach somebody: 'off' (no bot here), 'none' (no chat is linked), 'blocked' or 'linked'."""
        owner = self.owner() if self.link else None
        link = self.link(owner, c) if owner else None
        return 'off' if not self.link else link['status'] if link else 'none'

    def engine(self, c, tickers, setups, now, settings, notes, away=lambda setup: False):
        """Each watched ticker's newest candle, and since when each setup, in its version, is watched on it; a stop and a return told once.
        `tickers`: the worker's, or None when it is silent: the stored rows stand for it. `away`: setups of an engine that gives no answer, watched as they were. Answers {ticker: {'setup:version': since}}."""
        rows, out = {r['ticker']: r for r in c.execute('SELECT ticker, setups, started_at, candle_at, stopped_told_at FROM edge_bff.strategy_engine').fetchall()}, {}
        if tickers is None:
            tickers = [{'ticker': k, 'symbol': k.split(':')[1], 'candle_t': None} for k, r in rows.items() if r['setups']]
        else:
            held = lambda row: {k: v for k, v in row['setups'].items() if away(k.split(':')[0])}      # noqa: E731
            for t in tickers:                                         # a coin another engine goes on reading, whose own has not answered since this edge-bff started: it stands where it was read last (the check of 2026-12-31, ERRORS M1885)
                row = rows.get(t['ticker'])
                if row and row['candle_at'] and held(row) and not any(e.get('away') for e in t.get('engines', ())):
                    t['engines'] = t.get('engines', []) + [{'candle_t': secs(row['candle_at']), 'heard_t': None, 'names': ['the setups that are not shown now'], 'away': True}]
            tickers = tickers + [{'ticker': k, 'symbol': k.split(':')[1], 'candle_t': None} for k, r in rows.items() if held(r) and k not in {t['ticker'] for t in tickers}]
            for k in rows.keys() - {t['ticker'] for t in tickers}:
                if rows[k]['setups']:                                 # no longer watched: nothing to tell of it
                    c.execute("UPDATE edge_bff.strategy_engine SET setups = '{}', stopped_told_at = NULL WHERE ticker = %s", (k,))
        for t in tickers:
            row = rows.get(t['ticker'])
            if row is None:
                row = c.execute('INSERT INTO edge_bff.strategy_engine(ticker, started_at) VALUES (%s, %s) RETURNING ticker, setups, started_at, candle_at, stopped_told_at', (t['ticker'], when(now))).fetchone()
            watched = {f'{s["id"]}:{s["version"]}' for s in setups if t['ticker'] in s['watched']} or row['setups'].keys()
            since = {k: row['setups'].get(k, int(now)) for k in sorted({*watched, *(k for k in row['setups'] if away(k.split(':')[0]))})}
            # two engines may read one coin: it stands still where the one that is behind does, and it is said whose setups wait
            slow = min(t.get('engines') or [t], key=lambda e: max(e['candle_t'] or 0, e.get('heard_t') or 0))
            candle = slow['candle_t'] if slow['candle_t'] is not None else secs(row['candle_at'])       # nothing read (again): the last one that was
            if since != row['setups'] or candle != secs(row['candle_at']):
                c.execute('UPDATE edge_bff.strategy_engine SET setups = %s, candle_at = %s WHERE ticker = %s', (Jsonb(since), when(candle), t['ticker']))
            out[t['ticker']] = since
            # a pair nobody trades for a while has no candle, though its feed goes on (`heard_t`: the newest 5 minutes anything of the coin came for)
            read, told = secs(row['started_at']) if candle is None else max(candle, slow.get('heard_t') or 0) + CANDLE_SECONDS, row['stopped_told_at']
            stopped = now - read > STOPPED_SECONDS
            if stopped == (told is not None):
                continue
            c.execute('UPDATE edge_bff.strategy_engine SET stopped_told_at = %s WHERE ticker = %s', (when(now) if stopped else None, t['ticker']))
            if settings['telegram']['stopped']:
                at, of = moment(when(read if candle is None else read - CANDLE_SECONDS)), f' of {", ".join(slow["names"])}' if len(t.get('engines') or []) > 1 else ''
                notes.append({'id': f'strategy:engine:{t["ticker"]}:{candle}:{"stopped" if stopped else "back"}', 'ticker': t['symbol'], 'name': 'Strategy engine stopped' if stopped else 'Strategy engine runs again',
                              'text': (f'The last candle it read is that of {at}.' if candle is not None else f'It has read no candle since {at}.') + f' No new signal{of} is read until candles come in again; open paper trades wait too.' if stopped else f'It read the candle of {at}.'})
        return out

    def follow(self, c, got, setups, settings, clock, notes):
        """`clock`: the time now."""
        running = {str(t['trade_id']): t for t in c.execute(f'SELECT {TRADE} FROM edge_bff.strategy_trades WHERE status = ANY(%s) FOR UPDATE', (list(RUNNING),)).fetchall()}
        symbols, met, ended = {t['ticker']: t for t in got['tickers']}, [], []       # `met`: the trades whose next candle came, or never will, with what became of them

        def one(t, a, met, ended):
            e, z = a.get('entry'), a.get('end')
            now = setups.get(t['setup']) or {'watched': [], 'version': None}         # taken off, or running other rules than the signal came from
            if t['status'] == 'entering' and (t['ticker'] not in now['watched'] or now['version'] != t['version']):
                c.execute("UPDATE edge_bff.strategy_trades SET status = 'skipped', skipped_for = 'not_watched' WHERE trade_id = %s AND status = 'entering'", (t['trade_id'],))
                met.append((t, skip_words('not_watched', t['side'])))
                return
            due = secs(t['signal_at']) + CANDLE_SECONDS + now.get('enters_after', 0)
            if t['status'] == 'entering' and not e and a.get('error') and clock - due > LATE_SECONDS:        # the engine cannot follow it: it holds no place among the open trades for ever
                c.execute("UPDATE edge_bff.strategy_trades SET status = 'skipped', skipped_for = 'late' WHERE trade_id = %s AND status = 'entering'", (t['trade_id'],))
                met.append((t, f'Paper did not {"buy" if t["side"] == "long" else "sell"}: no price of its entry at {moment(when(due))} could be read.'))
                return
            if t['status'] == 'entering' and e and clock - e['t'] > LATE_SECONDS:       # an engine or EDGE was away between the signal and its entry: that price has passed (the check of 2026-12-31, ERRORS M1880)
                c.execute("UPDATE edge_bff.strategy_trades SET status = 'skipped', skipped_for = 'late' WHERE trade_id = %s AND status = 'entering'", (t['trade_id'],))
                met.append((t, f'{skip_words("late", t["side"])[:-1]}, its entry was at {moment(when(e["t"]))}.'))
                return
            if t['status'] == 'entering' and e and e.get('too_far'):       # the rule reads the price it buys at, a candle after the signal's close
                c.execute("UPDATE edge_bff.strategy_trades SET status = 'skipped', skipped_for = 'stop_too_far', dist_pct = %s WHERE trade_id = %s AND status = 'entering'", (e['dist_pct'], t['trade_id']))
                met.append((t, too_far_words(t, e, now.get('max_pct'), symbols.get(t['ticker'], {}).get('decimals', decimals_of(t['close'])))))
                return
            if a.get('error') and t['trade_id'] not in self.unfollowed:
                self.unfollowed.add(t['trade_id'])
                logger.warning(json.dumps({'event': 'strategy_trade_unfollowed', 'trade_id': t['trade_id'], 'ticker': t['ticker'], 'setup': t['setup'], 'error': str(a['error'])[:200]}))
            if t['status'] == 'entering' and e:
                mine = settings['setups'].get(t['setup']) or {'risk_pct': 1, 'max_leverage': 1}
                size, risk = sized(mine, settings['balance'], e['dist_pct'], (setups.get(t['setup']) or {}).get('overshoot', 1))
                t = c.execute(f'''UPDATE edge_bff.strategy_trades SET status = 'open', entry_at = %s, entry = %s, stop = %s, target = %s, emergency = %s, until_at = %s, close_tf = %s, size_usd = %s, risk_usd = %s, leverage = %s
                    WHERE trade_id = %s AND status = 'entering' RETURNING {TRADE}''', (when(e['t']), e['price'], e['stop'], e['target'], e['emergency'], when(e['until']), e['close_tf'], size, risk, size / settings['balance'], t['trade_id'])).fetchone()
                met.append((t, None))
            if t['status'] != 'open' or not z:
                return
            q = 1 if t['side'] == 'long' else -1
            pct = q * (z['price'] / t['entry'] - 1) * 100 - 2 * FEE_SIDE_PCT
            r, usd = pct / (abs(t['entry'] - t['stop']) / t['entry'] * 100), t['size_usd'] * pct / 100
            c.execute('''UPDATE edge_bff.strategy_trades SET status = 'closed', ended_at = %s, exit = %s, ended_by = %s, result_pct = %s, result_r = %s, result_usd = %s
                WHERE trade_id = %s AND status = 'open' ''', (when(z['t']), z['price'], z['why'], pct, r, usd, t['trade_id']))
            if settings['telegram']['closed']:
                d, s = symbols.get(t['ticker']) or {'decimals': decimals_of(t['entry'])}, setups.get(t['setup'], {})
                ended.append({'id': f'strategy:closed:{t["trade_id"]}', 'ticker': d.get('symbol') or t['ticker'], 'name': f'{s.get("name") or t["setup"]} closed, {signed(pct)}%',
                              'text': f'Ended by {END_WORDS[z["why"]]} at {z["price"]:,.{d["decimals"]}f} ({moment(when(z["t"]))}), {"bought" if q > 0 else "sold short"} at {t["entry"]:,.{d["decimals"]}f}.\nPaper result {signed(r)}R, {money(usd)}.'})

        for a in got['trades']:
            t = running.get(a.get('id'))
            if t is None:
                continue
            # each trade by itself: figures the table refuses, or that are not whole, cost no other trade, no signal and no message (the check of 2026-12-31, ERRORS M1886)
            for answer in (a, {'id': a['id'], 'error': 'its figures cannot be written'}):
                mine = [], []
                try:
                    with c.transaction():
                        one(t, answer, *mine)
                except UNWRITABLE:
                    continue
                met.extend(mine[0])
                ended.extend(mine[1])
                break

        if settings['telegram']['signal']:
            notes.extend(self.outcomes(c, met, setups, symbols))
        notes.extend(ended)

    @staticmethod
    def outcomes(c, met, setups, symbols):
        """The messages of the signals whose next candle came: those of one candle are one, with the ones paper had declined at once."""
        groups, order, after = {}, {s: k for k, s in enumerate(setups)}, lambda setup: (setups.get(setup) or {}).get('enters_after', 0)
        for t, why in met:
            groups.setdefault((t['ticker'], t['signal_at'], t['side'], after(t['setup'])), []).append((t, why))
        for (ticker, at, side, enters), group in groups.items():
            rest = c.execute(f'SELECT {TRADE} FROM edge_bff.strategy_trades WHERE ticker = %s AND signal_at = %s AND side = %s AND NOT trade_id = ANY(%s)',
                             (ticker, at, side, [t['trade_id'] for t, _ in group])).fetchall()
            rest = [r for r in rest if after(r['setup']) == enters]                # those that go in at another moment have a message of their own
            if not any(r['entry_at'] or r['skipped_for'] == 'not_watched' for r in rest):          # else they were told with the first
                group = group + [(r, skip_words(r['skipped_for'], side)) for r in rest if r['skipped_for'] in AT_SIGNAL]
            d = symbols.get(ticker) or {'symbol': ticker.split(':')[1], 'decimals': decimals_of(group[0][0]['close'])}
            yield signal_message(d, ticker, secs(at), side, sorted(((t, name_of(setups, t['setup']), why) for t, why in group), key=lambda q: order.get(q[0]['setup'], len(order))))

    def signals(self, c, got, setups, settings, sides, started, now, since, notes):
        known = {(r['ticker'], r['setup'], r['version'], secs(r['signal_at'])): r for r in c.execute(
            'SELECT trade_id, ticker, setup, version, side, signal_at, close, dist_pct, status, gone_at FROM edge_bff.strategy_trades WHERE signal_at >= %s', (when(since),)).fetchall()}
        read, order, told = {t['ticker']: t for t in got['tickers']}, {s: k for k, s in enumerate(setups)}, {}
        seen, unread = set(), set(got.get('unread', ()))
        for s in sorted((s for s in got['signals'] if self.whole(s, unread)), key=lambda s: (s['t'], order.get(s['setup'], 0))):
            key = (s['ticker'], s['setup'], s['version'], s['t'])
            seen.add(key)
            if key in known:
                if known[key]['gone_at'] is not None:
                    c.execute('UPDATE edge_bff.strategy_trades SET gone_at = NULL WHERE trade_id = %s', (known[key]['trade_id'],))
                continue
            closed = s['t'] + CANDLE_SECONDS
            if closed < started.get(s['ticker'], {}).get(f'{s["setup"]}:{s["version"]}', math.inf):       # before this setup, as it is now, was watched here
                continue
            why = self.skip(c, s, settings, sides, closed, now, setups)
            try:
                with c.transaction():
                    c.execute('''INSERT INTO edge_bff.strategy_trades(ticker, setup, version, side, signal_at, close, extreme, atr, dist_pct, facts, status, skipped_for)
                        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT ON CONSTRAINT strategy_trades_signal DO NOTHING''',
                              (s['ticker'], s['setup'], s['version'], s['side'], when(s['t']), s['close'], s['extreme'], s['atr'], s['dist_pct'], Jsonb(s['facts']), 'skipped' if why else 'entering', why))
            except UNWRITABLE as e:
                self.refused(key, e)
                continue
            told.setdefault((s['ticker'], s['t'], s['side'], (setups.get(s['setup']) or {}).get('enters_after', 0)), []).append((s, why))
        # a signal the candles no longer give: only where the ticker was read, of the version that is read now, back to its first candle
        for (ticker, setup, version, t), row in known.items():
            d = read.get(ticker)
            if row['gone_at'] is None and (ticker, setup, version, t) not in seen and (ticker, setup) not in unread and d and d['candle_t'] and d['first_t'] + 10 * 86400 < t <= d['candle_t'] and (setups.get(setup) or {}).get('version') == version and ticker in setups[setup]['watched'] and not got.get('away', lambda setup: False)(setup):
                c.execute('UPDATE edge_bff.strategy_trades SET gone_at = %s WHERE trade_id = %s', (when(now), row['trade_id']))
                logger.warning(json.dumps({'event': 'strategy_signal_gone', 'ticker': ticker, 'setup': setup, 'signal_t': t}))
        if settings['telegram']['signal']:
            for (ticker, t, side, _), group in told.items():
                if all(why for _, why in group):                      # one that paper takes waits for its price (outcomes)
                    notes.append(self.signal_note(read[ticker], setups, t, side, group))
            late = {}
            for (ticker, setup, version, t), row in known.items():
                if row['status'] == 'entering' and WAIT_SECONDS <= now - t - CANDLE_SECONDS - (setups.get(setup) or {}).get('enters_after', 0) <= LATE_SECONDS + WAIT_SECONDS and row['trade_id'] not in self.waited and ticker in read and setup in setups:
                    late.setdefault((ticker, t, row['side']), []).append((row, None))
            for (ticker, t, side), group in late.items():
                note = self.signal_note(read[ticker], setups, t, side, group)
                notes.append({**note, 'id': note['id'] + ':wait', 'waited': [r['trade_id'] for r, _ in group]})       # the message with its prices has the other id

    def whole(self, s, unread):
        """Whether a signal has all its figures; one that has not is left out by itself, and its row counts as not read."""
        if isinstance(s, dict) and SIGNAL <= s.keys() and s['side'] in SIDES:
            return True
        row = (s.get('ticker'), s.get('setup')) if isinstance(s, dict) else (None, None)
        unread.add(row)
        self.refused((*row, s.get('t') if isinstance(s, dict) else None), 'it is not whole')
        return False

    def refused(self, key, why):
        if key not in self.unfollowed:
            self.unfollowed.add(key)
            logger.warning(json.dumps({'event': 'strategy_signal_refused', 'signal': [str(k) for k in key], 'error': why if isinstance(why, str) else type(why).__name__}))

    @staticmethod
    def skip(c, s, settings, sides, closed, now, setups):
        """Why paper does not take the signal, or None."""
        if s['too_far']:
            return 'stop_too_far'
        if now - closed > LATE_SECONDS:
            return 'late'
        if not trades_row(settings, s['ticker'], s['setup']):
            return 'signals_only'
        if not sides[s['side']]:
            return 'paused'
        running = c.execute('SELECT ticker, setup FROM edge_bff.strategy_trades WHERE status = ANY(%s)', (list(RUNNING),)).fetchall()
        one = lambda setup: tuple(((setups.get(setup) or {}).get('ai') or {}).get(k) for k in ('trader', 'key')) if (setups.get(setup) or {}).get('ai') else setup      # noqa: E731 - a strategy of an AI is one in all its versions
        if any((r['ticker'], one(r['setup'])) == (s['ticker'], one(s['setup'])) for r in running):
            return 'already_open'
        if len(running) >= settings['max_open']:
            return 'max_open'
        if closed_today(c, now) <= -settings['balance'] * settings['day_loss_pct'] / 100:
            return 'day_loss'
        return None

    @staticmethod
    def signal_note(d, setups, t, side, group):
        """The setups that signal on one candle are one message (EXEC-STRATEGY-ENGINE H)."""
        price = lambda v: f'{v:,.{d["decimals"]}f}'
        names, buy = ', '.join(setups[s['setup']]['name'] for s, _ in group), 'Buy' if side == 'long' else 'Sell'
        lines = [f'{buy} signal at {price(group[0][0]["close"])} ({moment(when(t + CANDLE_SECONDS))}).']
        for s, why in group:
            q = 1 if side == 'long' else -1
            stop = s['close'] * (1 - q * s['dist_pct'] / 100)
            # without a price yet: the stop is laid from it, so it is told as near
            entry = f'Paper enters at the first price from {moment(when(t + CANDLE_SECONDS + setups[s["setup"]].get("enters_after", 0)))} on, which has not come yet.'
            most, words = setups[s['setup']].get('max_pct'), skip_words(why, side) if why else entry
            if why == 'stop_too_far' and most is not None:
                words = f'{words[:-len("too far away for this setup.")]}over the {most:g}% limit.'
            lines.append(f'{setups[s["setup"]]["name"]}: stop {"" if why else "about "}{price(stop)}, {overs(s["dist_pct"], most if why == "stop_too_far" else None)}% away. {words}')
        return {'id': signal_id(d['ticker'], side, t, [s['setup'] for s, _ in group]), 'ticker': d['symbol'], 'name': f'{names}: {buy.lower()} signal', 'text': '\n'.join(lines)}

    @staticmethod
    def totals(c, settings, now):
        running = c.execute(f'SELECT {TRADE} FROM edge_bff.strategy_trades WHERE status = ANY(%s) ORDER BY signal_at DESC, trade_id DESC', (list(RUNNING),)).fetchall()
        row = c.execute("SELECT coalesce(sum(result_usd), 0) AS usd, count(*) AS n FROM edge_bff.strategy_trades WHERE status = 'closed'").fetchone()
        over = c.execute("SELECT coalesce(max(greatest(ended_at, seen_at)), 'epoch') AS at, count(*) AS n FROM edge_bff.strategy_trades WHERE status IN ('closed', 'skipped')").fetchone()
        # what paper did with the signals of the newest candle: the page must not say "buys" of one it did not take
        taken = {(r['ticker'], r['setup'], r['version']): r['skipped_for'] for r in c.execute(
            'SELECT ticker, setup, version, skipped_for FROM edge_bff.strategy_trades WHERE signal_at > %s ORDER BY signal_at', (when(now - STOPPED_SECONDS - 2 * CANDLE_SECONDS),)).fetchall()}
        return {'running': running, 'taken': taken, 'balance': settings['balance'] + row['usd'], 'closed_today': closed_today(c, now), 'over': f'{over["n"]}:{secs(over["at"])}'}


def closed_today(c, now):
    day = datetime.fromtimestamp(now, WIB).replace(hour=0, minute=0, second=0, microsecond=0)
    return c.execute("SELECT coalesce(sum(result_usd), 0) AS usd FROM edge_bff.strategy_trades WHERE status = 'closed' AND ended_at >= %s", (day,)).fetchone()['usd']


# ---- what the page reads ---------------------------------------------------------------------------------------------

def trade_out(t, names, decimals, after=None):
    """`names`, `decimals`, `after` (seconds from a signal's close to its entry): by setup, by ticker, by setup. A trade is written with its own name and digits also when its setup, or its coin, is on the table no longer."""
    keep = ('close_tf', 'ticker', 'setup', 'version', 'side', 'close', 'dist_pct', 'facts', 'status', 'skipped_for', 'entry', 'stop', 'target', 'emergency', 'size_usd', 'risk_usd', 'leverage', 'exit', 'ended_by', 'result_pct', 'result_r', 'result_usd')
    return {'id': t['trade_id'], 'name': names.get(t['setup'], t['setup']), 'decimals': decimals.get(t['ticker'], decimals_of(t['close'])), **{k: t[k] for k in keep}, 'signal_t': secs(t['signal_at']), 'due': secs(t['signal_at']) + CANDLE_SECONDS + (after or {}).get(t['setup'], 0), 'entry_t': secs(t['entry_at']), 'until': secs(t['until_at']), 'ended_t': secs(t['ended_at']), 'gone': t['gone_at'] is not None}


def state_of(got, kept, now, reachable):
    """The state answer: the worker's rows with the size each trade would take, the running trades at the last price, the totals."""
    settings, setups, tickers = kept['settings'], {s['id']: s for s in got['setups']}, {t['ticker']: t for t in got['tickers']}
    rows = []
    for r in got['rows']:
        p, mine = r.get('plan'), settings['setups'].get(r['setup'])
        if p and mine and not p['too_far']:
            size, risk = sized(mine, settings['balance'], p['dist_pct'], setups[r['setup']]['overshoot'])
            p = {**p, 'size_usd': size, 'risk_usd': risk}
        taken = (r['ticker'], r['setup'], setups[r['setup']]['version'])
        s = setups[r['setup']]
        rows.append({**r, 'plan': p, **({'ai': s['ai'], 'past': s['figures'].get(r['ticker'])} if s.get('ai') else {}), 'trade': trades_row(settings, r['ticker'], r['setup']), **({'skipped_for': kept['taken'][taken]} if r.get('signal') and taken in kept['taken'] else {})})
    running, names, decimals = [], {s['id']: s['name'] for s in got['setups']}, {t['ticker']: t['decimals'] for t in got['tickers']}
    for t in kept['running']:
        o, price = trade_out(t, names, decimals, {s['id']: s.get('enters_after', 0) for s in got['setups']}), (tickers.get(t['ticker']) or {}).get('price')
        if t['status'] == 'open' and price:
            pct = (1 if t['side'] == 'long' else -1) * (price / t['entry'] - 1) * 100 - 2 * FEE_SIDE_PCT
            o.update(price=price, result_pct=pct, result_r=pct / (abs(t['entry'] - t['stop']) / t['entry'] * 100), result_usd=t['size_usd'] * pct / 100)
        running.append(o)
    opened = [o for o in running if o['status'] == 'open']
    stopped = lambda e: e['candle_t'] is None or now - max(e['candle_t'], e.get('heard_t') or 0) - CANDLE_SECONDS > STOPPED_SECONDS
    behind = lambda t: [e for e in t.get('engines') or [t] if stopped(e)]
    # `waits`: of a coin two engines read, the setups of the one that stands still while the other goes on
    return {'tickers': [{**{k: v for k, v in t.items() if k != 'engines'}, 'stopped': bool(behind(t)), **({'waits': [n for e in behind(t) for n in e['names']]} if 0 < len(behind(t)) < len(t.get('engines') or [t]) else {})} for t in got['tickers']], 'reachable': reachable, 'rows': rows, 'running': running,
            'setups': [{**{k: s[k] for k in ('id', 'name', 'side', 'backtest', 'overshoot')}, 'enters_after': s.get('enters_after', 0), **({'ai': s['ai']} if s.get('ai') else {})} for s in got['setups'] if s['watched']],
            'totals': {'result_usd': sum(o.get('result_usd') or 0 for o in opened), 'size_usd': sum(o['size_usd'] for o in opened), 'risk_usd': sum(o['risk_usd'] for o in opened), 'open': len(running),
                       'closed_today': kept['closed_today'], 'balance': kept['balance']},
            'settings': settings, 'telegram': kept['telegram'], 'paused': kept['paused'], 'sides': sides_of(settings, kept['paused']), 'revision': kept['revision'], 'over': kept['over'], 'fee_pct': 2 * FEE_SIDE_PCT}


class StrategyClient:
    def __init__(self, settings, transport=None):
        self.url, self.key, self.transport = settings.strategy_worker_url, settings.strategy_worker_key, transport

    @property
    def ready(self):
        return bool(self.url)

    def post(self, path, body, timeout=10):
        with httpx.Client(transport=self.transport, timeout=timeout) as h:
            return h.post(self.url + path, json=body, headers={KEY_HEADER: self.key})

    def exchange(self, since, trades):
        r = self.post('/v1/exchange', {'since': since, 'trades': trades})
        r.raise_for_status()
        return r.json()


def stale(part):
    """An engine's last answer while it gives none: its rows stand, and nothing of it is taken for new."""
    return {**part, 'silent': True, 'signals': [], 'trades': [], 'tickers': [{**t, 'live': False} for t in part['tickers']]}


def merged(parts, away):
    """The answers of the engines as one. A ticker two of them read is told by the first, or by the other where the first is silent or more than a candle behind (the check of 2026-12-31, ERRORS M1881); it keeps the digits the first
    writes it with, and `engines`: how far each of them has read it, for which setups. `away`: whether a setup is of an engine that gave no answer."""
    tickers = {}
    for p in parts:
        for t in p['tickers']:
            names, had = [s['name'] for s in p['setups'] if t['ticker'] in s['watched']], tickers.get(t['ticker'])
            mine = {'candle_t': t['candle_t'], 'heard_t': t.get('heard_t'), 'names': names, 'away': p.get('silent', False)}
            if had is None:
                tickers[t['ticker']] = {**t, 'silent': p.get('silent', False), 'engines': [mine] if names else []}
                continue
            ahead = (had['silent'] and not p.get('silent')) or (had['silent'] == p.get('silent', False) and (t['candle_t'] or 0) - (had['candle_t'] or 0) > CANDLE_SECONDS)
            tickers[t['ticker']] = {**({**t, 'decimals': had['decimals'], 'silent': p.get('silent', False)} if ahead else had), 'engines': had['engines'] + ([mine] if names else [])}
    return {**{k: [x for p in parts for x in p[k]] for k in ('setups', 'rows', 'signals', 'trades')}, 'tickers': [{k: v for k, v in t.items() if k != 'silent'} for t in tickers.values()], 'unread': set().union(*(p.get('unread', ()) for p in parts)), 'away': away}


class Strategy:
    def __init__(self, settings, store, telegram=None, owner=lambda: None, transport=None, clock=time.time, rules_transport=None):
        self.settings, self.client, self.trades, self.clock = settings, StrategyClient(settings, transport), StrategyStore(store), clock
        self.rules = Rules(settings, store, rules_transport, clock)              # the strategies of the AI traders the owner put on the table
        self.telegram = telegram if telegram and telegram.ready else None        # the signals' own bot, or the alert bot that carries them until it is there
        self.keeper = Keeper(store, self.telegram and self.telegram.store.enqueue, owner, clock, self.telegram and self.telegram.store.link)
        self.got = self.kept = None
        self.reachable, self.loop, self.failing, self.last, self.turn = False, None, {}, {}, threading.Lock()
        self.charts, self.packed = {}, (None, None, None)

    # -- the loop --

    def asked(self, name, ask):
        """One engine's answer, or None: nothing of an answer that cannot be read is taken."""
        try:
            got = ask()
            merged([got], None), [(t['ticker'], t['candle_t'], t['decimals']) for t in got['tickers']], [(s['id'], s['version'], s['watched'], s['name']) for s in got['setups']]
        except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError, psycopg.errors.UndefinedTable) as e:
            self.failing[name] = self.failing.get(name, 0) + 1
            if self.failing[name] in (1, 12) or self.failing[name] % 720 == 0:
                logger.warning(json.dumps({'event': 'strategy_exchange_failed', 'engine': name, 'error': type(e).__name__, 'in_a_row': self.failing[name]}))
            return None
        had, unread = self.last.get(name) or {'rows': ()}, got.get('unread', ())      # a row that cannot be read right now (an engine that has just started) stands with its last figures
        got = {**got, 'rows': got['rows'] + [r for r in had['rows'] if (r['ticker'], r['setup']) in unread and r['setup'] in {s['id'] for s in got['setups'] if r['ticker'] in s['watched']}]}
        self.failing[name], self.last[name] = 0, got
        return got

    def once(self):
        """One exchange with each engine, written down; the page's state is then their answers."""
        with self.turn:                                                      # the loop, and a strategy that was just added
            try:
                self.exchanged()
            except Exception:                                                # the database is away: the page must not go on saying that all is well
                self.reachable = False
                raise

    def exchanged(self):
        running, since = self.trades.running(), self.trades.since(int(self.clock()))
        asks = lambda added: [ask_of(t) for t in running if is_added(t['setup']) == added]      # noqa: E731
        engines = {'strategy-worker': lambda: self.client.exchange(since, asks(False)), **({'asset-indicator-worker': lambda: self.rules.exchange(since, asks(True))} if self.rules.ready else {})}
        with ThreadPoolExecutor(len(engines)) as both:                       # side by side: one that is slow costs the other no more than its own time
            got = dict(zip(engines, both.map(lambda name: self.asked(name, engines[name]), engines)))
        self.reachable = all(got.values())
        if not any(got.values()):
            totals = self.keeper.silent(self.got['setups'] if self.got else [])
            if totals and self.kept:
                self.kept = {**self.kept, **totals}
            return
        out = {is_name == 'asset-indicator-worker' for is_name, x in got.items() if x is None}
        whole = merged([x or stale(self.last[name]) for name, x in got.items() if x or name in self.last], lambda setup: is_added(setup) in out)
        try:
            kept = self.keeper.keep(whole, since)
        except (ValueError, KeyError, TypeError) as e:                       # an answer that cannot be read: nothing of it is written
            self.reachable = False
            logger.warning(json.dumps({'event': 'strategy_exchange_failed', 'engine': 'both', 'error': type(e).__name__}))
            return
        if kept is None:
            return
        if self.kept and kept['revision'] < self.kept['revision']:        # saved while this exchange was under way: it read the settings before
            kept = {**kept, **{k: self.kept[k] for k in ('settings', 'paused', 'revision')}}
        self.got, self.kept = whole, kept

    def due(self):
        """Whether a signal that was taken waits for a price that may be there by now: the loop asks again at once."""
        after = {s['id']: s.get('enters_after', 0) for s in self.got['setups']} if self.got else {}
        return any(t['status'] == 'entering' and 0 <= self.clock() - secs(t['signal_at']) - CANDLE_SECONDS - after.get(t['setup'], 0) <= WAIT_SECONDS for t in (self.kept or {}).get('running', ()))

    def start_loop(self):
        """The loop, or None: without a worker, and where the tab is not served (the live site while it is lab): the sites share one database."""
        if not self.client.ready or (self.settings.site == LIVE and beta_only(VIEW)):
            return None
        self.loop = StrategyLoop(self)
        return self.loop

    # -- the answers --

    def state(self):
        if self.got is None or self.kept is None:
            raise not_ready()
        return {**state_of(self.got, self.kept, self.clock(), self.reachable), 'adds': self.rules.adds}

    def known(self, ticker, setup=None):
        if self.got is None:
            raise not_ready()
        if ticker not in {t['ticker'] for t in self.got['tickers']} or (setup is not None and setup not in {s['id'] for s in self.got['setups']}):
            raise missing('This ticker or signal is not watched.')

    def candles(self, path, ticker, setup, trade_id):
        """The worker's candles or panes, kept until its next candle: (gzip bytes, etag)."""
        trade = None
        if trade_id is not None:
            trade = self.trades.trade(trade_id)
            if trade is None:
                raise missing('This trade does not exist.')
            ticker, setup = trade['ticker'], trade['setup'] if setup is not None else None
        if trade is None or self.got is None:                          # a trade's setup, and its coin, may be watched no longer: its candles still make a chart
            self.known(ticker, setup)
        # the candles of a coin the strategy-worker does not read, and the panes of a strategy that was added, are the other engine's
        added = is_added(setup) if setup else ticker not in {t for s in self.got['setups'] if not is_added(s['id']) for t in s['watched']}
        newest = next((t['candle_t'] for t in self.got['tickers'] if t['ticker'] == ticker), int(self.clock()) // CANDLE_SECONDS * CANDLE_SECONDS)
        old = trade is not None and newest and newest - secs(trade['signal_at']) > OLD_TRADE_SECONDS
        to = secs(trade['ended_at'] or trade['until_at'] or trade['signal_at']) + 86400 if old else None
        key = (path, ticker, setup, to, newest, trade is not None)
        if key not in self.charts:
            try:
                r = self.rules.candles(path.removeprefix('/v1'), ticker, setup, to, trade is not None) if added else self.client.post(path, {'ticker': ticker, 'to': to, **({'setup': setup, 'trade': trade is not None} if setup else {})})
            except httpx.HTTPError as e:
                raise not_ready('The strategy engine does not answer right now. Try again in a few seconds.') from e
            if r.status_code == 404:
                raise missing('The 5-minute candles of these days are no longer kept.' if old else 'No candles are held for this ticker yet.', 'NO_CANDLES')
            if r.status_code != 200:
                raise not_ready('The strategy engine does not answer right now. Try again in a few seconds.')
            self.charts[key] = (gzip.compress(r.content, 6), '"' + hashlib.sha256(r.content).hexdigest()[:32] + '"')
            while len(self.charts) > 64:
                self.charts.pop(next(iter(self.charts)))
        return self.charts[key]

    def routes(self, app, auth):
        reader, writer = auth.need(VIEW), auth.need(VIEW, write=True)
        shell_files.first_read(app, TAB, f'{BASE}/state')

        def packed(request, gz, etag):
            headers = {'Vary': 'Accept-Encoding', 'Cache-Control': 'private, no-cache', 'ETag': etag}
            if request.headers.get('if-none-match') == etag:
                return Response(status_code=304, headers=headers)
            if accepts_gzip(request):
                return Response(gz, media_type='application/json', headers={**headers, 'Content-Encoding': 'gzip'})
            return Response(gzip.decompress(gz), media_type='application/json', headers=headers)

        def packing(value):
            raw = json.dumps(jsonable_encoder(value), separators=(',', ':'), allow_nan=False).encode()
            return gzip.compress(raw, 5), '"' + hashlib.sha256(raw).hexdigest()[:32] + '"'

        async def body(request):
            try:
                value = await request.json()
            except ValueError as e:
                raise invalid('body', 'The body is a JSON object.') from e
            if not isinstance(value, dict):
                raise invalid('body', 'The body is a JSON object.')
            return value

        async def work(f, *a):
            try:
                return await asyncio.to_thread(f, *a)
            except psycopg.errors.UndefinedTable as e:
                raise not_ready('The Strategy Monitor is not set up on this server yet.') from e

        @app.get(BASE + '/state')
        async def strategy_state(request: Request, p: Principal = Depends(reader)):
            return packed(request, *await asyncio.to_thread(lambda: packing(self.state())))

        @app.get(BASE + '/trades')
        async def strategy_trades(request: Request, p: Principal = Depends(reader)):
            def read():
                names, decimals = {**self.rules.store.titles(), **{s['id']: s['name'] for s in (self.got or {}).get('setups', ())}}, {t['ticker']: t['decimals'] for t in (self.got or {}).get('tickers', ())}
                record = self.trades.record()
                return packing({'trades': [trade_out(t, names, decimals) for t in self.trades.over()], 'record': record, 'names': {k: names.get(k, k) for k in record}})
            return packed(request, *await work(read))

        @app.get(BASE + '/bars')
        async def strategy_bars(request: Request, ticker: str = '', trade: int | None = None, p: Principal = Depends(reader)):
            return packed(request, *await work(self.candles, '/v1/bars', ticker, None, trade))

        @app.get(BASE + '/chart')
        async def strategy_chart(request: Request, ticker: str = '', setup: str = '', trade: int | None = None, p: Principal = Depends(reader)):
            return packed(request, *await work(self.candles, '/v1/chart', ticker, setup, trade))

        @app.put(BASE + '/settings')
        async def strategy_settings(request: Request, p: Principal = Depends(writer)):
            value = await body(request)
            if self.got is None:
                raise not_ready()
            if isinstance(value.get('revision'), bool) or not isinstance(value.get('revision'), int):
                raise invalid('revision', 'revision is the revision the state gave.')
            settings = checked_settings(value.get('settings'), [s for s in self.got['setups'] if s['watched']])
            settings, revision = await work(self.trades.save, settings, value['revision'])
            self.now_with(settings=settings_with_defaults(settings, self.got['setups']), revision=revision)
            return {'settings': self.kept['settings'] if self.kept else settings, 'revision': revision}

        @app.post(BASE + '/pause')
        async def strategy_pause(request: Request, p: Principal = Depends(writer)):
            value = await body(request)
            paused, side = value.get('paused'), value.get('side')
            if not isinstance(paused, bool):
                raise invalid('paused', 'paused is true or false.')
            if side is not None and side not in SIDES:
                raise invalid('side', 'side is long or short, or left out for both.')
            if self.kept is None:
                raise not_ready()
            return self.took(await work(self.trades.pause, paused, self.kept['settings'], side))

        @app.post(BASE + '/trade')
        async def strategy_trade(request: Request, p: Principal = Depends(writer)):
            value = await body(request)
            ticker, setup, on = value.get('ticker'), value.get('setup'), value.get('on')
            if not isinstance(on, bool):
                raise invalid('on', 'on is true or false.')
            if not isinstance(ticker, str) or not isinstance(setup, str):
                raise invalid('setup', 'ticker and setup name a row.')
            self.known(ticker, setup)
            if ticker not in next(s['watched'] for s in self.got['setups'] if s['id'] == setup):
                raise missing('This ticker or signal is not watched.')
            return self.took(await work(self.trades.switch, ticker, setup, on, self.got['setups']))

        # -- the strategies of the AI traders --

        def there_are():
            if not self.rules.adds:
                raise not_ready('The strategies of the AI traders cannot be added on this page yet.')
            return self.rules

        def settled(edit):
            if self.got is None or self.kept is None:
                raise not_ready()
            return self.trades.change(edit, settings_with_defaults(None, self.got['setups']))

        def put(value):
            rule, coins, title, figures = there_are().add(value)
            low, high, words = LIMITS['risk_pct']
            risk = value.get('risk_pct')
            if isinstance(risk, bool) or not isinstance(risk, (int, float)) or not low <= risk <= high:
                raise invalid('risk_pct', f'Enter {words}.')
            setup = rule['setup']

            def edit(settings, paused):
                was = (settings.get('setups') or {}).get(setup) or PAPER
                off = [o for o in settings.get('off') or [] if o.split('|')[1] != setup or o.split('|')[0] in coins]
                return tidy({**settings, 'off': off, 'setups': {**(settings.get('setups') or {}), setup: {'mode': value['mode'], 'risk_pct': risk, 'max_leverage': was['max_leverage']}}}), paused
            settled(edit)
            self.rules.store.put(rule, coins, title, figures)
            self.once()
            return {'setup': setup}

        def take_off(setup):
            if there_are().store.remove(setup) is None:
                raise missing('This strategy is not on the table.')
            self.once()
            return {'setup': setup}

        @app.get(BASE + '/added/offer')
        async def strategy_offer(trader: str = '', name: str = '', p: Principal = Depends(reader)):
            return await work(lambda: there_are().offer(trader, name, self.kept and self.kept['settings']))

        @app.get(BASE + '/added/count')
        async def strategy_count(trader: str = '', name: str = '', ticker: str = '', p: Principal = Depends(reader)):
            return await work(lambda: there_are().count(trader, name, ticker))

        @app.post(BASE + '/added')
        async def strategy_add(request: Request, p: Principal = Depends(writer)):
            return await work(put, await body(request))

        @app.delete(BASE + '/added')
        async def strategy_take_off(setup: str = '', p: Principal = Depends(writer)):
            return await work(take_off, setup)

        # -- the chat the messages go to: the configured owner's, one for the engine, whoever holds the tab --

        def bot():
            return f'@{self.telegram.username}' if self.telegram and self.telegram.username else 'the bot'

        def chat():
            state = self.telegram.state(self.keeper.owner()) if self.telegram else {'available': False, 'link': None}
            self.now_with(telegram='off' if not state['available'] else state['link']['status'] if state['link'] else 'none')
            return {**state, 'bot': bot() if self.telegram else None}

        def there():
            if not self.telegram:
                raise missing('This server has no Telegram bot.', 'TELEGRAM_OFF')
            return self.telegram

        @app.get(BASE + '/telegram')
        async def strategy_telegram(p: Principal = Depends(reader)):
            return await work(chat)

        @app.post(BASE + '/telegram/link')
        async def strategy_telegram_link(p: Principal = Depends(writer)):
            return await there().new_link(self.keeper.owner())

        @app.post(BASE + '/telegram/test')
        async def strategy_telegram_test(p: Principal = Depends(writer)):
            return await there().send_test(self.keeper.owner(), SIGNALS, bot())

        @app.delete(BASE + '/telegram')
        async def strategy_telegram_unlink(p: Principal = Depends(writer)):
            await work(there().store.unlink, self.keeper.owner())
            return await work(chat)

    def took(self, row):
        """A switch as it was stored, shown at once, and what the page needs of it."""
        settings = settings_with_defaults(row['settings'], self.got['setups']) if self.got else row['settings']
        self.now_with(settings=settings, paused=row['paused'], revision=row['revision'])
        return {'settings': settings, 'paused': row['paused'], 'sides': sides_of(settings, row['paused']), 'revision': row['revision']}

    def now_with(self, **changes):
        """A saved change shows at once, before the next exchange reads it back."""
        if self.kept is not None and changes.get('revision', self.kept['revision']) >= self.kept['revision']:      # two saved at once may come back in the other order
            self.kept = {**self.kept, **changes}


class StrategyLoop:
    def __init__(self, strategy):
        self.strategy, self.stopping = strategy, asyncio.Event()

    def stop(self):
        self.stopping.set()

    async def run(self):
        said = None
        while not self.stopping.is_set():
            try:
                await asyncio.to_thread(self.strategy.once)
                said = None
            except Exception as e:                              # noqa: BLE001 - logged by class; the loop goes on
                if said != type(e).__name__:
                    said = type(e).__name__
                    logger.warning(json.dumps({'event': 'strategy_keep_failed', 'error': said}))
            try:
                await asyncio.wait_for(self.stopping.wait(), timeout=SOON_SECONDS if self.strategy.due() else EXCHANGE_SECONDS)
            except asyncio.TimeoutError:
                pass
