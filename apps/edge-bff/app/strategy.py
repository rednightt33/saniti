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
  GET  /api/strategy/v1/stats?ticker=&setup=           what the strategy made on that coin, trade by trade: on past candles until it was put on the table, and on Paper since (UD1177)
  GET  /api/strategy/v1/thesis?setup=          why a strategy of the owner's own research should work, when it goes in and when it gets out (UD1177)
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
from concurrent.futures import Future, wait
from datetime import datetime, timedelta, timezone
import gzip
import hashlib
import json
import logging
import math
from pathlib import Path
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
from .strategy_added import ENTERS_AFTER, PAPER, Rules, is_added
from .telegram_alerts import SIGNALS

logger = logging.getLogger('edge_bff.strategy')

TAB, VIEW, BASE = 'strategy_monitor', 'strategy_monitor.view', '/api/strategy/v1'
KEY_HEADER = 'x-strategy-worker-key'
EXCHANGE_SECONDS, SOON_SECONDS = 5, 1     # between two exchanges; while a signal that was taken waits for the price it goes in at
CANDLE_SECONDS = 300
ANSWER_SECONDS, LONGEST_SECONDS = 10, 60  # how long an exchange waits for an engine, and an engine may take in all: 60 rows took 36 s on a slow machine
WHOSE = {'strategy-worker': 'Merah', 'asset-indicator-worker': 'the strategies of the AI traders and your own'}
LATE_SECONDS = 600                       # a signal first seen this long after its candle closed is not taken
WAIT_SECONDS = 60                        # a signal whose next candle has not opened by then is told without what paper did
STOPPED_SECONDS = 900                    # the newest candle closed this long ago: the engine stands still
STANDS_SECONDS = 300                     # a row its engine cannot judge right now stands this long with its last figures: an engine that has just started reads its coins one after another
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
SKIP_WORDS = {'already_open': 'Paper did not buy: this strategy still had an open trade on this coin.', 'coin_held': 'Paper did not buy: another strategy of the same trader has a trade open on this coin, and the rule allows one a coin.', 'max_open': 'Paper did not buy: the most open trades is reached.',
              'day_loss': 'Paper did not buy: the daily loss limit is reached.', 'paused': 'Paper did not buy: new trades are paused.', 'signals_only': 'Signal only: no paper trade.',
              'not_watched': 'Paper did not buy: the setup was changed or taken off before the next candle.', 'late': 'Paper did not buy: the signal was read more than 10 minutes after its candle closed.',
              'stop_too_far': 'Paper did not buy: that is farther than this setup allows.', 'taken_back': 'Paper did not buy: the candles were corrected and no longer give this signal.',
              'no_price': 'Paper did not buy: nobody traded the coin after its signal, so there was no price to go in at.'}
AT_SIGNAL = ('already_open', 'coin_held', 'max_open', 'day_loss', 'paused', 'signals_only')      # decided when the signal is stored, and told with those of its candle that paper takes; `late` and a stop too far there are told at once
AT_ENTRY = ('not_watched', 'taken_back', 'no_price')      # found only when its price is due, and told with those of its candle
SIGNAL = {'ticker', 'setup', 'version', 'side', 't', 'close', 'extreme', 'atr', 'dist_pct', 'too_far', 'facts'}      # what a signal of an engine holds
UNWRITABLE = (psycopg.DataError, psycopg.IntegrityError, KeyError, TypeError, ValueError, ZeroDivisionError)      # figures that are not whole, or that the table refuses; a database that is away is none of them
END_WORDS = {'target': 'take profit', 'stop': 'stop loss', 'time': 'time limit', 'emergency': 'emergency stop'}


def skip_words(why, side):
    return SKIP_WORDS[why] if side == 'long' else SKIP_WORDS[why].replace('did not buy', 'did not sell short')


def span_words(seconds):
    """'hour', '4 hours', '15 minutes': after 'in the'"""
    n, unit = (seconds / 3600, 'hour') if seconds >= 3600 else (seconds / 60, 'minute')
    return unit if n == 1 else f'{n:g} {unit}s'


def enters_after(setups, setup):
    """Seconds from the close of a signal to its entry: a strategy of an AI trader goes in a candle later than Merah, on the table or not."""
    return (setups.get(setup) or {}).get('enters_after', ENTERS_AFTER if is_added(setup) else 0)


def name_of(setups, setup, title=None):
    return (setups.get(setup) or {}).get('name') or title or setup


def decimals_of(price):
    """The digits a price is written with where no engine names them: the asset-indicator-worker's own rule (src/setups.ts decimalsOf), so that a coin under a cent is never 0.00 (ERRORS M1892)."""
    return 2 if price >= 1000 else 3 if price >= 1 else min(10, 3 - math.floor(math.log10(price)))


def digits(d, price):
    """The decimals of a coin as an engine tells it, or of a price of it while none does."""
    return d['decimals'] if d and d.get('decimals') is not None else decimals_of(price)


def clock_words(moment):
    return moment.astimezone(WIB).strftime('%d %b %H:%M WIB')


def dollars(x):
    return money(x, 0 if abs(x) >= 100 or round(x, 2) == round(x) else 2)


def too_far_words(t, e, limit, decimals):
    """Not bought at the next candle's open; a distance just over the limit is never written as the limit."""
    away = next((w for w in (f'{e["dist_pct"]:.{k}f}' for k in (1, 2, 3)) if limit is None or float(w) > limit), f'{e["dist_pct"]:.4f}')
    return f'Paper did not {"buy" if t["side"] == "long" else "sell short"} at {e["price"]:,.{decimals}f}: the stop at {e["stop"]:,.{decimals}f} is {away}% away, over the {"" if limit is None else f"{limit:g}% "}limit.'


def held_words(t, decimals):
    """What an opened paper trade holds, a line each."""
    price, from_entry = lambda v: f'{v:,.{decimals}f}', lambda v: signed((v / t['entry'] - 1) * 100, 1)
    return '\n'.join([f'Stop {price(t["stop"])} ({from_entry(t["stop"])}%)' + ('' if t['close_tf'] == TOUCH else f', if a {t["close_tf"]} candle closes {"under" if t["side"] == "long" else "over"} it'),
                      f'Target {price(t["target"])} ({from_entry(t["target"])}%)' if t['target'] is not None else 'No target',
                      f'Size {dollars(t["size_usd"])}, risk {dollars(t["risk_usd"])}',
                      f'Time limit {clock_words(t["until_at"])}'])


def signal_message(d, ticker, at, side, group):
    """The one message of a candle's signals, `group`: (trade, its setup's name, why paper did not take it or None). UD1003, mockup v11 B (the user 2026-12-28: "Pakai B dan pasang")."""
    names, long = ', '.join(name for _, name, _ in group), side == 'long'
    bought = lambda t: f'Paper {"bought" if long else "sold short"} at {t["entry"]:,.{d["decimals"]}f}, {clock_words(t["entry_at"])}'
    note = {'id': signal_id(ticker, side, at, [t['setup'] for t, _, _ in group]), 'ticker': d['symbol'], 'name': f'{names}: {"buy" if long else "sell short"} signal'}
    if len(group) == 1:
        (t, _, why), = group
        return {**note, 'text': why or f'{bought(t)}\n{held_words(t, d["decimals"])}'}
    if not any(why for _, _, why in group) and len({(t['entry'], t['entry_at']) for t, _, _ in group}) == 1:        # else each says where it went in: Merah a candle before a strategy of an AI trader (ERRORS M1893)
        return {**note, 'text': bought(group[0][0]), 'parts': [[name, held_words(t, d['decimals'])] for t, name, _ in group]}
    return {**note, 'text': f'{"Buy" if long else "Sell short"} signal at {group[0][0]["close"]:,.{d["decimals"]}f}', 'parts': [[name, why or f'{bought(t)}\n{held_words(t, d["decimals"])}'] for t, name, why in group]}


def signal_id(ticker, side, at, setups):
    """`setups`: their ids, for two of them may have one name, and the outbox keeps one message of an id (ERRORS M1916)."""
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
    """The stored settings, and the defaults for what they do not hold yet (a setup added since)."""
    kept = stored or {}                             # a setup whose engine has not answered since this edge-bff started keeps its own too: a save would erase them (ERRORS M1900)
    return {**{k: kept.get(k, v) for k, v in DEFAULTS.items() if k != 'telegram'}, 'sides': {k: (kept.get('sides') or {}).get(k, True) for k in SIDES}, 'off': kept.get('off') or [], 'telegram': {**DEFAULTS['telegram'], **kept.get('telegram', {})},
            'setups': {**(kept.get('setups') or {}), **{s['id']: (kept.get('setups') or {}).get(s['id']) or {'mode': 'paper', **s['paper']} for s in setups}}}


def sides_of(settings, paused):
    """{long, short}: may setups of that direction open new trades."""
    return {k: not paused and (settings.get('sides') or {}).get(k, True) for k in SIDES}


def trades_row(settings, ticker, setup):
    """Whether a signal of this row opens a trade: its switch."""
    return (settings['setups'].get(setup) or {}).get('mode') == 'paper' and f'{ticker}|{setup}' not in settings['off']


def tidy(settings):
    """`off` names rows of setups that trade, no other."""
    return {**settings, 'off': sorted({o for o in settings.get('off') or [] if (settings['setups'].get(o.split('|')[1]) or {}).get('mode') == 'paper'})}


def switched(settings, ticker, setup, on, tickers):
    """The settings with one row's switch turned; `tickers`: those the setup is watched on. The other rows stay as they were."""
    rows, mine = {f'{t}|{setup}' for t in tickers}, settings['setups'][setup]
    off = set(settings['off']) if mine['mode'] == 'paper' else set(settings['off']) | rows
    off = off - {f'{ticker}|{setup}'} if on else off | {f'{ticker}|{setup}'}
    return tidy({**settings, 'off': list(off), 'setups': {**settings['setups'], setup: {**mine, 'mode': 'signals' if rows <= off else 'paper'}}})


def one_r(setup, dist_pct):
    """1R of a trade, in percent of its size. A strategy of an AI trader counts what the stop costs with both fees, as its AI and the count of its past do (apps/ai-gateway engine/rules.py, apps/asset-indicator-worker src/replay.ts); Merah's book counts the distance alone,
    here and in its backtest. So each stands beside its past in the same measure (ERRORS M1919)."""
    return dist_pct + (2 * FEE_SIDE_PCT if is_added(setup) else 0)


def whose(s):
    """of a setup that was added: of which AI trader, or that it is of the owner's own research"""
    return {k: s[k] for k in ('ai', 'own') if s.get(k)}


# what each strategy is, in one sentence (UD1177)
ABOUT = json.loads((Path(__file__).resolve().parents[1] / 'catalog' / 'strategy_about.json').read_text())['strategies']


# why it should work and when it goes in, of those that have it written down (UD1177)
THESIS = json.loads((Path(__file__).resolve().parents[1] / 'catalog' / 'strategy_thesis.json').read_text())['strategies']


def about_of(s):
    return ABOUT.get(f"ai:{s['ai']['key']}" if s.get('ai') else s['id'])


def risk_on(mine, setup, ticker):
    """The percent of the balance a trade of `setup` (as the engine tells it) risks on this coin: the setting, and where its AI puts more or less on a coin than on the others, the same share more or less of it (ERRORS M1920)."""
    own = (setup.get('risks') or {}).get(ticker)
    return min(LIMITS['risk_pct'][1], mine['risk_pct'] * own / setup['paper']['risk_pct']) if own else mine['risk_pct']


def sized(mine, balance, setup, ticker, dist_pct):
    """(size, risk) in dollars of a trade whose stop lies dist_pct away: the risk is what that size loses there, so less than the setting where the leverage holds the size back."""
    lost = one_r(setup['id'], dist_pct) / 100 * setup.get('overshoot', 1)
    size = min(balance * risk_on(mine, setup, ticker) / 100 / lost, balance * mine['max_leverage'])
    return size, size * lost


# ---- the store -------------------------------------------------------------------------------------------------------

TRADE = '''trade_id, ticker, setup, version, side, signal_at, close, extreme, atr, dist_pct, facts, gone_at, status, skipped_for, entry_at, entry, stop, target,
    emergency, until_at, close_tf, size_usd, risk_usd, leverage, ended_at, exit, ended_by, result_pct, result_r, result_usd,
    (SELECT a.title FROM edge_bff.strategy_added a WHERE a.setup = strategy_trades.setup) AS title,
    (SELECT jsonb_agg(jsonb_build_array(extract(epoch FROM m.since)::bigint, m.stop, m.target) ORDER BY m.since) FROM edge_bff.strategy_moves m WHERE m.trade_id = strategy_trades.trade_id AND m.since < coalesce(strategy_trades.ended_at, 'infinity')) AS moves,
    (SELECT r.status FROM edge_bff.strategy_rule_trades r WHERE r.trade_id = strategy_trades.trade_id) AS ruled'''
# title: the name of a strategy of an AI trader, on the table or not. moves: [from which candle, stop, target] of each pair a person put it to (UD1179), less one that was to hold only after the trade was over; `stop` and `target` stay those of the rule, which its R is read from
RULE = '''r.trade_id, t.ticker, t.setup, t.version, t.side, t.signal_at, t.close, t.extreme, t.atr, t.dist_pct, t.gone_at, r.status, r.entry_at, r.entry, r.stop, r.target, r.emergency, r.until_at, r.close_tf, r.size_usd'''

# Paper as it is, and as it would be had nobody moved a stop or a target (UD1179): where the two part, the signal has a row of its own in strategy_rule_trades
REAL = 'SELECT trade_id, ticker, setup, status, ended_at, result_usd, result_r FROM edge_bff.strategy_trades'
RULED = '''SELECT t.trade_id, t.ticker, t.setup, coalesce(r.status, t.status) AS status, CASE WHEN r.trade_id IS NULL THEN t.ended_at ELSE r.ended_at END AS ended_at, CASE WHEN r.trade_id IS NULL THEN t.result_usd ELSE r.result_usd END AS result_usd,
    CASE WHEN r.trade_id IS NULL THEN t.result_r ELSE r.result_r END AS result_r FROM edge_bff.strategy_trades t LEFT JOIN edge_bff.strategy_rule_trades r USING (trade_id)'''



class StrategyStore:
    def __init__(self, store):
        self.store = store

    def running(self):
        """(Paper's trades that run, and those of the rule alone)"""
        with self.store.connect() as c:
            return (c.execute(f'SELECT {TRADE} FROM edge_bff.strategy_trades WHERE status = ANY(%s) ORDER BY trade_id', (list(RUNNING),)).fetchall(),
                    c.execute(f'SELECT {RULE} FROM edge_bff.strategy_rule_trades r JOIN edge_bff.strategy_trades t USING (trade_id) WHERE r.status = ANY(%s) ORDER BY trade_id', (list(RUNNING),)).fetchall())

    def move(self, trade_id, put, coin, clock):
        """Where a person puts the stop and the target of an open trade: written beside it, to hold from the next 5-minute candle on, and the rule's own trade followed on under its own levels (UD1179). `put`: (stop, target); `coin`: its price and digits as the engine tells them. The trade as it stands then."""
        with self.store.connect() as c:
            read = lambda lock='': c.execute(f'SELECT {TRADE} FROM edge_bff.strategy_trades WHERE trade_id = %s{lock}', (trade_id,)).fetchone()      # noqa: E731
            t = read(' FOR UPDATE')
            if t is None:
                raise missing('This trade does not exist.')
            if t['status'] != 'open':
                raise LayoutError(409, {'code': 'NOT_OPEN', 'message': 'This trade opens with the next candle. Move its levels then.' if t['status'] == 'entering' else 'This trade is over, so its levels can no longer be moved.'})
            checked_levels(t, put, coin)
            # written as the page writes its rule's, it is its rule's: 1,547.64 typed is the 1,547.6442 of the rule (ERRORS M2091)
            put = tuple(own if v is not None and f'{v:.{digits(coin, t["close"])}f}' == f'{own:.{digits(coin, t["close"])}f}' else v for v, own in zip(put, (t['stop'], t['target'])))
            if put == levels_of(t):
                return t
            since = when((int(clock()) // CANDLE_SECONDS + 1) * CANDLE_SECONDS)
            c.execute('INSERT INTO edge_bff.strategy_moves(trade_id, since, stop, target) VALUES (%s, %s, %s, %s) ON CONFLICT (trade_id, since) DO UPDATE SET stop = EXCLUDED.stop, target = EXCLUDED.target, moved_at = now()', (trade_id, since, *put))
            c.execute('''INSERT INTO edge_bff.strategy_rule_trades(trade_id, status, entry_at, entry, stop, target, emergency, until_at, close_tf, size_usd)
                SELECT trade_id, 'open', entry_at, entry, stop, target, emergency, until_at, close_tf, size_usd FROM edge_bff.strategy_trades WHERE trade_id = %s ON CONFLICT (trade_id) DO NOTHING''', (trade_id,))
            return read()

    def since(self, now):
        """From which candle on the signals are compared: LOOK_BACK_SECONDS, or back to the last candle read before a longer stop."""
        with self.store.connect() as c:
            last = c.execute("SELECT min(candle_at) AS at FROM edge_bff.strategy_engine WHERE setups <> '{}'").fetchone()['at']
        return min(now - LOOK_BACK_SECONDS, secs(last) if last else now)

    def save(self, settings, revision):
        """The settings window's: the switches of the rows and the directions stay. (settings, revision)"""
        with self.store.connect() as c:
            row = c.execute('SELECT settings, revision FROM edge_bff.strategy_settings WHERE id = 1 FOR UPDATE').fetchone()
            was = row['settings'] if row else {}
            settings = tidy({**settings, **{k: v for k, v in was.items() if k in ('sides', 'off')}, 'setups': {**(was.get('setups') or {}), **settings['setups']}})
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

    def stats(self, ticker, setup, version):
        """Every trade of a strategy on a coin that is over, as the page's Stats counts them (UD1177): those of the past up to the moment Paper began with it, and Paper's own. One that was open at that moment is in neither.
        `paper`: as the rule ended them. Where a person moved one (UD1179), `real`: as they really ended; `moved` of `of` trades stood elsewhere than their rule at their end, or came out otherwise because they had, and `half` are over on one side only."""
        with self.store.connect() as c:
            began = c.execute('SELECT (setups ->> %s)::bigint AS t FROM edge_bff.strategy_engine WHERE ticker = %s', (f'{setup}:{version}', ticker)).fetchone()
            past = c.execute('SELECT since, until, trades, source FROM edge_bff.strategy_past WHERE setup = %s AND version = %s AND ticker = %s', (setup, version, ticker)).fetchone()
            both = c.execute('''SELECT t.trade_id, t.status, t.entry_at, t.ended_at, t.result_pct, t.ended_by, r.status AS ruled, r.entry_at AS r_entry_at, r.ended_at AS r_ended_at, r.result_pct AS r_result_pct, r.ended_by AS r_ended_by,
                    m.stop IS NOT NULL AND ((m.stop, m.target) IS DISTINCT FROM (t.stop, t.target) OR (t.ended_at, t.exit) IS DISTINCT FROM (r.ended_at, r.exit)) AS moved
                FROM edge_bff.strategy_trades t LEFT JOIN edge_bff.strategy_rule_trades r USING (trade_id)
                    LEFT JOIN LATERAL (SELECT stop, target FROM edge_bff.strategy_moves WHERE trade_id = t.trade_id AND since < coalesce(t.ended_at, 'infinity') ORDER BY since DESC LIMIT 1) m ON true WHERE t.setup = %s AND t.version = %s AND t.ticker = %s AND 'closed' IN (t.status, r.status)''', (setup, version, ticker)).fetchall()
        began, parted = began['t'] if began else None, any(t['ruled'] for t in both)

        def over(k, those):
            return [[secs(t[k + 'entry_at']), secs(t[k + 'ended_at']), round(t[k + 'result_pct'], 4), t[k + 'ended_by']] for t in sorted(those, key=lambda t: (t[k + 'ended_at'], t['trade_id']))]
        real, ruled = [t for t in both if t['status'] == 'closed'], [{**t, **({} if t['ruled'] else {f'r_{k}': t[k] for k in ('entry_at', 'ended_at', 'result_pct', 'ended_by')})} for t in both if (t['ruled'] or t['status']) == 'closed']
        return {'since': secs(past['since']) if past else None, 'source': past['source'] if past else None, 'paper_from': began,
                'past': [t for t in past['trades'] if began is None or t[1] <= began] if past else None,
                'paper': over('r_', ruled), **({'real': over('', real), 'moved': sum(t['moved'] for t in both), 'of': len(both), 'half': sum(t['ruled'] in RUNNING or t['status'] in RUNNING for t in both)} if parted else {})}

    def record(self):
        """What the closed trades of each setup made by its rule, in R (the figures of HYPEUSDT_STRATEGIES.md 8.1): they stand against its backtest, in which nobody moves a level (UD1179)."""
        with self.store.connect() as c:
            rows = c.execute(f'''SELECT setup, count(*) AS trades, 100.0 * count(*) FILTER (WHERE result_r > 0) / count(*) AS win_rate, avg(result_r) FILTER (WHERE result_r > 0) AS avg_win,
                    avg(result_r) FILTER (WHERE result_r <= 0) AS avg_loss, avg(result_r) AS expectancy,
                    sum(result_r) FILTER (WHERE result_r > 0) / nullif(-sum(result_r) FILTER (WHERE result_r <= 0), 0) AS profit_factor
                FROM ({RULED}) q WHERE status = 'closed' GROUP BY setup''').fetchall()
        return {r['setup']: {k: (None if v is None else float(v) if k != 'trades' else v) for k, v in r.items() if k != 'setup'} for r in rows}

    def trade(self, trade_id):
        with self.store.connect() as c:
            return c.execute(f'SELECT {TRADE} FROM edge_bff.strategy_trades WHERE trade_id = %s', (trade_id,)).fetchone()


def levels_of(t):
    """(stop, target) of a trade as they stand now: where a person put them last, or where its rule has them"""
    return tuple(t['moves'][-1][1:]) if t.get('moves') else (t['stop'], t['target'])


def parted(t):
    """Whether a trade is another than its rule's because a person moved it: its levels stand elsewhere now, or its rule was out while they did. One that was put back in time is its rule's again, and is called adjusted nowhere (ERRORS M2091)."""
    return bool(t.get('moves')) and (levels_of(t) != (t['stop'], t['target']) or t['ruled'] == 'closed' and t['status'] == 'open')


def checked_levels(t, put, coin):
    """A level that was moved stands on its own side of the price: past it, it would end the trade at once, at a price nobody chose. One that was left where it is may be past it (a stop that waits for the close of its candle)."""
    q, k, price, now = 1 if t['side'] == 'long' else -1, digits(coin, t['close']), coin.get('price'), levels_of(t)
    w = lambda v: f'{v:,.{k}f}'      # noqa: E731
    for name, v in zip(('stop', 'target'), put):
        if not (v is None and name == 'target') and (isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or v <= 0):
            raise invalid(name, 'Write a price.')
    if (put[1] is None) != (now[1] is None):
        raise invalid('target', 'This trade has no take profit.' if now[1] is None else 'Write a price.')
    if price is None:
        raise not_ready('The price of this coin is not read right now. Try again in a few seconds.')
    if put[0] != now[0] and q * (put[0] - price) >= 0:
        raise invalid('stop', f'The price is {w(price)}. A stop of this trade stands {"under" if q > 0 else "over"} it.')
    if put[0] != now[0] and t['emergency'] is not None and q * (put[0] - t['emergency']) <= 0:
        raise invalid('stop', f'The emergency stop at {w(t["emergency"])} stays where it is: the stop stands between it and the price.')
    if put[1] is not None and put[1] != now[1] and q * (put[1] - price) <= 0:
        raise invalid('target', f'The price is {w(price)}. A target of this trade stands {"over" if q > 0 else "under"} it.')


def legs_of(t):
    """[(id, from which candle, stop, target)] of a trade that is in: under the levels of its rule from its entry on, then under each pair a person moved them to. The id names the pair: an answer about one that was moved again since is an answer to nothing."""
    return [(str(t['trade_id']), secs(t['entry_at']), t['stop'], t['target']), *((f'{t["trade_id"]}@{since}:{stop}:{target}', since, stop, target) for since, stop, target in t.get('moves') or ())]


def asks_of(t, name=None):
    """A stored trade as its engine follows it: once under each pair of levels it has had. `name`: another than its number, for a trade of the rule alone."""
    of = {'ticker': t['ticker'], 'setup': t['setup'], 'version': t['version'], 'signal_t': secs(t['signal_at']), 'extreme': t['extreme'], 'atr': t['atr']}
    if t['entry_at'] is None:
        return [{'id': name or str(t['trade_id']), **of, 'held': None}]
    return [{'id': name or i, **of, 'held': {'side': t['side'], 'entry_t': since, 'stop': stop, 'target': target, 'emergency': t['emergency'], 'close_tf': t['close_tf'], 'until': secs(t['until_at'])}} for i, since, stop, target in legs_of(t)]


def answer_of(t, got):
    """What became of a trade, of the answers {id: answer}: a pair of levels ends it only up to the candle the next pair holds from. None: it was not answered."""
    if t['entry_at'] is None:
        return got.get(str(t['trade_id']))
    legs, a = legs_of(t), None
    for (i, *_), after in zip(legs, [*legs[1:], None]):
        if i not in got:                                                     # moved after it was asked: the next exchange asks it
            break
        a = got[i]
        if a.get('error') or a.get('end') and (after is None or a['end']['t'] <= after[1]):
            return a
    return a and {k: v for k, v in a.items() if k != 'end'}


def made(t, z):
    """(percent, R, dollars) of a trade that ended at z, after the fee of both sides"""
    pct = (1 if t['side'] == 'long' else -1) * (z['price'] / t['entry'] - 1) * 100 - 2 * FEE_SIDE_PCT
    return pct, pct / one_r(t['setup'], abs(t['entry'] - t['stop']) / t['entry'] * 100), t['size_usd'] * pct / 100


def part(c, trade_id, status):
    """From this signal on Paper and the rule are not the same: `status` is that of the rule's own trade."""
    c.execute('INSERT INTO edge_bff.strategy_rule_trades(trade_id, status) VALUES (%s, %s) ON CONFLICT (trade_id) DO NOTHING', (trade_id, status))


class Keeper:
    """One exchange's answer written down, in one transaction: new signals and paper's decision on each, entries and ends of the running
    trades, signals that are gone, and the messages. Two edge-bff at once (a deploy) take turns by an advisory lock."""

    def __init__(self, store, enqueue=None, owner=lambda: None, clock=time.time, link=None, missed=None):
        """`enqueue`, `link`, `missed`: of the bot that carries the messages (telegram_alerts.TelegramStore); None without one."""
        self.store, self.enqueue, self.owner, self.clock, self.link, self.missed = store, enqueue, owner, clock, link, missed
        self.unfollowed = set()          # the trades whose error is logged already
        self.lost = {}                   # {trade_id: since when its engine cannot follow it}
        self.waited = set()              # the signals told without what paper did
        self.dull = {}                   # {(ticker, setup): the close the newest futures figures its rule reads are of}: told that they do not come

    def keep(self, got, since):
        """`since`: the signals of candles from that moment on are in `got`. got['away'](setup): it is of an engine that gave no answer this time; got['unread']: the (ticker, setup) that could not be read."""
        now, setups, unread = self.clock(), {s['id']: s for s in got['setups']}, set(got.get('unread', ()))
        signals = [s for s in got['signals'] if self.whole(s, unread)]
        with self.store.connect() as c:
            if not self.alone(c):
                return None
            stored = self.settings_of(c)
            settings, notes = settings_with_defaults(stored['settings'], got['setups']), []
            started = self.engine(c, got['tickers'], got['setups'], now, settings, notes, got.get('away', lambda setup: False))
            dull = self.contracts(got, setups, now, settings, notes)
            sides = sides_of(settings, stored['paused'])
            known = self.known(c, got, setups, signals, unread, now, since)
            settled = self.follow(c, got, setups, settings, sides, now, notes)
            self.signals(c, got, signals, {k: r for k, r in known.items() if r['trade_id'] not in settled}, known, setups, settings, sides, started, now, notes)
            waited, lost = {i for n in notes for i in n.pop('waited', ())}, {n.pop('lost') for n in notes if 'lost' in n}
            for n in notes:
                self.tell(c, n)
            answer = {'settings': settings, 'paused': stored['paused'], 'revision': stored['revision'], **self.reach(c), **self.totals(c, settings, now)}
        # all three once it is written: a message that was taken back with it goes out at the next exchange (ERRORS M1915, M1934)
        self.lost.update(dict.fromkeys(lost, math.inf))
        self.waited |= waited
        self.dull = dull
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
            return {**self.reach(c), **self.totals(c, settings, now)}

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

    def reach(self, c):
        owner = self.owner() if self.missed else None
        return {'telegram': self.channel(c), 'missed': self.missed(owner, c) if owner else 0}

    def channel(self, c):
        """Whether the messages reach somebody: 'off' (no bot here), 'none' (no chat is linked), 'blocked' or 'linked'."""
        owner = self.owner() if self.link else None
        link = self.link(owner, c) if owner else None
        return 'off' if not self.link else link['status'] if link else 'none'

    def engine(self, c, tickers, setups, now, settings, notes, away=lambda setup: False):
        """Each watched ticker's newest candle, and since when each setup, in its version, is watched on it; a stop and a return told once.
        `tickers`: the worker's, or None when it is silent: the stored rows stand for it. `away`: setups of an engine that gives no answer, watched as they were. Answers {ticker: {'setup:version': since}}."""
        rows, out, jumps = {r['ticker']: r for r in c.execute('SELECT ticker, setups, started_at, candle_at, stopped_told_at FROM edge_bff.strategy_engine').fetchall()}, {}, []
        if tickers is None:
            tickers = [{'ticker': k, 'symbol': k.split(':')[1], 'candle_t': None} for k, r in rows.items() if r['setups']]
        else:
            held = lambda row: {k: v for k, v in row['setups'].items() if away(k.split(':')[0])}      # noqa: E731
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
            # two engines may read one coin. It stands still for the setups of the one that is behind, whether that one gives no answer or no new candle, all the same what the other reads (ERRORS M1899, M1917)
            gone = [k for k in row['setups'] if away(k.split(':')[0])]
            # one that answers and holds no candle of the coin stands where it stood (ERRORS M1931)
            slow = min(t.get('engines') or [t], key=lambda e: (e['candle_t'] is not None, reached(e)))
            if gone:
                slow = {'candle_t': None, 'setups': {k.split(':')[0] for k in gone}}
            candle = slow['candle_t'] if slow['candle_t'] is not None else secs(row['candle_at'])       # nothing read (again): the last one that was
            if since != row['setups'] or candle != secs(row['candle_at']):
                c.execute('UPDATE edge_bff.strategy_engine SET setups = %s, candle_at = %s WHERE ticker = %s', (Jsonb(since), when(candle), t['ticker']))
            out[t['ticker']] = since
            # a pair nobody trades for a while has no candle, though its feed goes on (`heard_t`: the newest 5 minutes anything of the coin came for)
            read, told = secs(row['started_at']) if candle is None else max(candle, slow.get('heard_t') or 0) + CANDLE_SECONDS, row['stopped_told_at']
            stopped = now - read > STOPPED_SECONDS
            if row['candle_at']:
                jumps.append((secs(row['candle_at']) + CANDLE_SECONDS, read) if told is None and not stopped else None)
            if stopped == (told is not None):
                continue
            c.execute('UPDATE edge_bff.strategy_engine SET stopped_told_at = %s WHERE ticker = %s', (when(now) if stopped else None, t['ticker']))
            if settings['telegram']['stopped']:
                # the candle by its opening time, as the page's pill names it
                mine, at = [k for k in since if k.split(':')[0] in slow.get('setups', ())], clock_words(when(read if candle is None else read - CANDLE_SECONDS))
                notes.append({'id': f'strategy:engine:{t["ticker"]}:{candle}:{"stopped" if stopped else "back"}', 'ticker': t['symbol'], 'name': 'Strategy engine stopped' if stopped else 'Strategy engine runs again',
                              'text': (f'The last candle it read is that of {at}.' if candle is not None else f'It has read no candle since {at}.') + (f' No new signal of {self.names(c, mine, setups)} until its engine answers again; their open paper trades wait too.' if mine and len(mine) < len(since) else ' No new signal is read until candles come in again; open paper trades wait too.') if stopped else f'It read the candle of {at}.'})
        # every coin at once went on many candles later, and nobody had told a stop: EDGE itself was away (a quiet coin alone jumps too)
        if jumps and all(j and j[1] - j[0] > STOPPED_SECONDS for j in jumps) and settings['telegram']['stopped']:
            last, now_ = max(j[0] for j in jumps), max(j[1] for j in jumps)
            notes.append({'id': f'strategy:away:{last}', 'ticker': 'EDGE', 'name': 'Strategy Monitor was away', 'text': f'EDGE read no candle from {clock_words(when(last))} to {clock_words(when(now_))}. Signals of that time are not bought; the stops and targets of open paper trades are caught up now.'})
        return out

    @staticmethod
    def names(c, keys, setups):
        """The setups of these 'setup:version', by name: an engine that is away may never have told them."""
        known = {s['id']: s['name'] for s in setups} | {r['setup']: r['title'] for r in c.execute('SELECT setup, title FROM edge_bff.strategy_added').fetchall()}
        ids = sorted({k.split(':')[0] for k in keys})
        return ', '.join(known.get(i) or i.replace('_', ' ').title() for i in ids)

    def contracts(self, got, setups, now, settings, notes):
        """Futures figures that do not come any more, told once and once more when they are back (ERRORS M1897): the candles go on, so the engine runs, but a setup that reads the figures gives no signal. Judged for every row by the figures
        its own rule reads (ERRORS M1935). Answers what is told by then; an edge-bff that starts meanwhile writes the same id, and the outbox keeps one."""
        late, read, clock, symbols = contracts_late(got, now), contracts_read(got), lambda at: clock_words(when(at)), lambda pairs: ', '.join(sorted({k.split(':')[1] for k, _ in pairs}))
        # back only with a newer figure: that there is none at all is not one (ERRORS M1936). A row that is not there, or not read right now, stays as it was; one that was taken off is let go of
        fresh, back = {k: v for k, v in late.items() if k not in self.dull}, {k: v for k, v in self.dull.items() if k not in late and read.get(k) is not None}
        dull = {**{k: v for k, v in self.dull.items() if k not in back and (setups.get(k[1]) or {}).get('watched')}, **fresh}
        if not settings['telegram']['stopped']:
            return dull
        of = lambda pairs: hashlib.sha256(','.join(sorted(f'{k}|{s}' for k, s in pairs)).encode()).hexdigest()[:8]      # noqa: E731
        for at in sorted(set(fresh.values())):
            pairs = [k for k, v in fresh.items() if v == at]
            notes.append({'id': f'strategy:contract:{at}:{of(pairs)}', 'ticker': symbols(pairs), 'name': 'Futures figures stopped',
                          'text': f'The last ones came {clock(at)}. No signal of {", ".join(sorted({setups[s]["name"] for _, s in pairs}))} until they come again. Open paper trades are still followed.'})
        if back:
            notes.append({'id': f'strategy:contract:{max(back.values())}:{of(back)}:back', 'ticker': symbols(back), 'name': 'Futures figures are back', 'text': f'They had stopped {clock(min(back.values()))}.'})
        return dull

    def known(self, c, got, setups, signals, unread, now, since):
        """{(ticker, setup, version, t): the stored signal} since `since`. One the candles no longer give is marked before its entry is looked at (`gone_at`), one they give again is not."""
        known = {(r['ticker'], r['setup'], r['version'], secs(r['signal_at'])): r for r in c.execute(
            'SELECT trade_id, ticker, setup, version, side, signal_at, close, dist_pct, status, skipped_for, gone_at FROM edge_bff.strategy_trades WHERE signal_at >= %s', (when(since),)).fetchall()}
        read, seen, away = {t['ticker']: t for t in got['tickers']}, {(s['ticker'], s['setup'], s['version'], s['t']) for s in signals}, got.get('away', lambda setup: False)
        for key, row in known.items():
            (ticker, setup, version, t), d = key, own(read.get(key[0]), key[1])
            if key in seen:
                if row['gone_at'] is not None:
                    c.execute('UPDATE edge_bff.strategy_trades SET gone_at = NULL WHERE trade_id = %s', (row['trade_id'],))
            # only where the engine of this setup has read the coin, of the version that is read now, back to its first candle (ERRORS M1932)
            elif row['gone_at'] is None and (ticker, setup) not in unread and d and d['candle_t'] and d['first_t'] + 10 * 86400 < t <= d['candle_t'] and (setups.get(setup) or {}).get('version') == version and ticker in setups[setup]['watched'] and not away(setup):
                c.execute('UPDATE edge_bff.strategy_trades SET gone_at = %s WHERE trade_id = %s', (when(now), row['trade_id']))
                logger.warning(json.dumps({'event': 'strategy_signal_gone', 'ticker': ticker, 'setup': setup, 'signal_t': t}))
        return known

    def whole(self, s, unread):
        """Whether a signal has all its figures; one that has not is left out by itself, and its row counts as not read (ERRORS M1914)."""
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
    def passed(c, t, a, setups, settings, sides, symbols, now_, world=REAL):
        """Why a signal that was taken is not gone in with after all, once its price came or never will: (skipped_for, the words where they are its own, the distance of its stop where that was read), or None."""
        e, now = a.get('entry'), setups.get(t['setup']) or {'watched': [], 'version': None}         # taken off, or running other rules than the signal came from
        k = digits(symbols.get(t['ticker']), t['close'])
        buy, closed = 'buy' if t['side'] == 'long' else 'sell short', secs(t['signal_at']) + CANDLE_SECONDS
        due = closed + enters_after(setups, t['setup'])
        by = a.get('by') or due + LATE_SECONDS                               # the engine says how long a coin nobody trades is waited for; else as long as a signal may be read late
        if t['ticker'] not in now['watched'] or now['version'] != t['version']:
            return 'not_watched', None, None
        heard, wrong = own(symbols.get(t['ticker']), t['setup']) or {}, a.get('error')
        quiet = a.get('none') or (heard.get('candle_t') or 0) < due and (heard.get('heard_t') or 0) + CANDLE_SECONDS >= by       # its engine read on past that moment, and no price came
        if e is None and (now_ - due > LATE_SECONDS if wrong else now_ - by > LATE_SECONDS and not quiet):
            # the engine cannot follow it, or its candles stand still: it holds no place among the open trades for ever (ERRORS M1914), and that nobody traded the coin is not known (ERRORS M1933)
            return 'late', f'Paper did not {buy}: no price of its entry at {clock_words(when(due))} could be read.', None
        if e['t'] >= by if e is not None else not wrong and quiet and (a.get('none') or now_ - by > LATE_SECONDS):
            return 'no_price', f'Paper did not {buy}: nobody traded {t["ticker"].split(":")[1]} in the {span_words(by - closed)} after its signal, so there was no price to go in at.', None
        if e is not None and t['gone_at'] is not None:                       # what it goes in on is not there any more (ERRORS M1911)
            return 'taken_back', None, None
        if e is not None and e.get('too_far'):                               # the rule reads the price it buys at, a candle after the signal's close
            return 'stop_too_far', too_far_words(t, e, now.get('max_pct'), k), e['dist_pct']
        if e is not None and now_ - e['t'] > LATE_SECONDS:                   # its engine was away over the entry: nobody could have gone in with it (ERRORS M1901)
            return 'late', f'Paper did not {buy}: its entry at {e["price"]:,.{k}f}, {clock_words(when(e["t"]))}, was read more than 10 minutes late.', None
        # a strategy of an AI trader goes in five minutes after its signal: a switch turned off or a pause in between stops it (ERRORS M1908)
        # and so does the loss of the day, when it is reached in between (ERRORS M2056)
        shut = 'signals_only' if not trades_row(settings, t['ticker'], t['setup']) else 'paused' if not sides[t['side']] else 'day_loss' if spent(c, settings, now_, world) else None
        if e is not None and shut:
            return shut, None, None
        return None

    def follow(self, c, got, setups, settings, sides, now_, notes):
        """The running trades as the engines followed them; answers the ids of those whose entry came, or never will."""
        running = c.execute(f'SELECT {TRADE} FROM edge_bff.strategy_trades WHERE status = ANY(%s) ORDER BY trade_id FOR UPDATE', (list(RUNNING),)).fetchall()
        answers = {a['id']: a for a in got['trades'] if isinstance(a, dict) and isinstance(a.get('id'), str)}
        symbols, met, ended = {t['ticker']: t for t in got['tickers']}, [], []       # `met`: the trades whose next candle came, or never will, with what became of them

        def one(t, a, met, ended):
            e, z, now = a.get('entry'), a.get('end'), setups.get(t['setup'])
            k = digits(symbols.get(t['ticker']), t['close'])

            def not_bought(why, words=None, dist=None):
                c.execute("UPDATE edge_bff.strategy_trades SET status = 'skipped', skipped_for = %s, dist_pct = coalesce(%s, dist_pct) WHERE trade_id = %s AND status = 'entering'", (why, dist, t['trade_id']))
                met.append((t, words or skip_words(why, t['side'])))
            if t['status'] == 'entering':
                no = self.passed(c, t, a, setups, settings, sides, symbols, now_)
                # the loss of the day is counted in both worlds: it may be reached in one alone
                if (no is None and e or no and no[0] == 'day_loss') and spent(c, settings, now_, RULED) != bool(no):
                    part(c, t['trade_id'], 'entering' if no else 'skipped')
                if no:
                    return not_bought(*no)
            if a.get('error') and t['trade_id'] not in self.unfollowed:
                self.unfollowed.add(t['trade_id'])
                logger.warning(json.dumps({'event': 'strategy_trade_unfollowed', 'trade_id': t['trade_id'], 'ticker': t['ticker'], 'setup': t['setup'], 'error': str(a['error'])[:200]}))
            if t['status'] == 'entering' and e:
                size, risk = sized(settings['setups'].get(t['setup']) or {'risk_pct': 1, 'max_leverage': 1}, settings['balance'], now, t['ticker'], e['dist_pct'])
                t = c.execute(f'''UPDATE edge_bff.strategy_trades SET status = 'open', entry_at = %s, entry = %s, stop = %s, target = %s, emergency = %s, until_at = %s, close_tf = %s, size_usd = %s, risk_usd = %s, leverage = %s
                    WHERE trade_id = %s AND status = 'entering' RETURNING {TRADE}''', (when(e['t']), e['price'], e['stop'], e['target'], e['emergency'], when(e['until']), e['close_tf'], size, risk, size / settings['balance'], t['trade_id'])).fetchone()
                met.append((t, None))
            if t['status'] == 'open' and a.get('error') and settings['telegram']['stopped']:       # its stop and target are watched by nobody meanwhile: not only a line in the log (ERRORS M1914)
                since = self.lost.setdefault(t['trade_id'], now_)
                if now_ - since > STOPPED_SECONDS:                                   # `inf` once told: not again until it was read in between. The moment stands in the id, for the outbox keeps one message of an id (ERRORS M1938)
                    ended.append({'id': f'strategy:lost:{t["trade_id"]}:{int(since)}', 'lost': t['trade_id'], 'ticker': (symbols.get(t['ticker']) or {}).get('symbol') or t['ticker'], 'name': f'{name_of(setups, t["setup"], t["title"])}: open trade not followed',
                                  'text': f'Its stop and target have not been read since {clock_words(when(since))}: {str(a["error"])[:160]}. It is caught up as soon as they are read again.'})
            elif not a.get('error'):
                self.lost.pop(t['trade_id'], None)
            if t['status'] != 'open' or not z:
                return
            pct, r, usd = made(t, z)
            c.execute('''UPDATE edge_bff.strategy_trades SET status = 'closed', ended_at = %s, exit = %s, ended_by = %s, result_pct = %s, result_r = %s, result_usd = %s
                WHERE trade_id = %s AND status = 'open' ''', (when(z['t']), z['price'], z['why'], pct, r, usd, t['trade_id']))
            if settings['telegram']['closed']:
                ended.append({'id': f'strategy:closed:{t["trade_id"]}', 'ticker': (symbols.get(t['ticker']) or {}).get('symbol') or t['ticker'], 'name': f'{name_of(setups, t["setup"], t["title"])} closed, {signed(pct)}%',
                              'text': f'Ended by {END_WORDS[z["why"]]} at {z["price"]:,.{k}f}, {clock_words(when(z["t"]))}. {"Bought" if t["side"] == "long" else "Sold short"} at {t["entry"]:,.{k}f}, {clock_words(t["entry_at"])}.\nPaper result {signed(r)}R, {money(usd)}.'})

        # each trade by itself: figures the table refuses, or that are not whole, cost no other trade, no signal and no message; its entry then counts as one that cannot be read (ERRORS M1914)
        def each(t, read, keep):
            for answer in (read, lambda: {'error': 'its figures cannot be written'}):
                mine = [], []
                try:
                    a = answer()
                    if a is None:
                        return
                    with c.transaction():
                        keep(t, a, *mine)
                except UNWRITABLE:
                    continue
                met.extend(mine[0])
                ended.extend(mine[1])
                return

        def ruled(t, a, *_):
            """The trade of the rule alone, beside one a person moved (UD1179): in and out as Paper goes, and told to nobody."""
            if t['status'] == 'entering':
                if self.passed(c, t, a, setups, settings, sides, symbols, now_, RULED):
                    c.execute("UPDATE edge_bff.strategy_rule_trades SET status = 'skipped' WHERE trade_id = %s", (t['trade_id'],))
                    return
                e = a.get('entry')
                if not e:
                    return
                size, _ = sized(settings['setups'].get(t['setup']) or {'risk_pct': 1, 'max_leverage': 1}, settings['balance'], setups[t['setup']], t['ticker'], e['dist_pct'])
                t = {**t, 'entry': e['price'], 'stop': e['stop'], 'size_usd': size}
                c.execute("UPDATE edge_bff.strategy_rule_trades SET status = 'open', entry_at = %s, entry = %s, stop = %s, target = %s, emergency = %s, until_at = %s, close_tf = %s, size_usd = %s WHERE trade_id = %s",
                          (when(e['t']), e['price'], e['stop'], e['target'], e['emergency'], when(e['until']), e['close_tf'], size, t['trade_id']))
            if z := a.get('end'):
                c.execute("UPDATE edge_bff.strategy_rule_trades SET status = 'closed', ended_at = %s, exit = %s, ended_by = %s, result_pct = %s, result_r = %s, result_usd = %s WHERE trade_id = %s",
                          (when(z['t']), z['price'], z['why'], *made(t, z), t['trade_id']))

        alone = c.execute(f'SELECT {RULE} FROM edge_bff.strategy_rule_trades r JOIN edge_bff.strategy_trades t USING (trade_id) WHERE r.status = ANY(%s) FOR UPDATE OF r', (list(RUNNING),)).fetchall()
        # both worlds in the order of their signals: an entry reads the loss of the day, and that of a trade before it that ends in this very exchange is in it, here as there
        for t, read, keep in sorted([(t, lambda t=t: answer_of(t, answers), one) for t in running] + [(t, lambda t=t: answers.get(f'r{t["trade_id"]}'), ruled) for t in alone], key=lambda q: q[0]['trade_id']):
            each(t, read, keep)
        if settings['telegram']['signal']:
            notes.extend(self.outcomes(c, met, setups, symbols))
        notes.extend(ended)
        return {t['trade_id'] for t, _ in met}

    @staticmethod
    def outcomes(c, met, setups, symbols):
        """The messages of the signals whose next candle came: those of one candle that go in at one moment are one, with the ones of Merah that paper had declined at once."""
        groups, order = {}, {s: k for k, s in enumerate(setups)}
        for t, why in met:
            groups.setdefault((t['ticker'], t['signal_at'], t['side'], enters_after(setups, t['setup'])), []).append((t, why))
        for (ticker, at, side, after), group in groups.items():
            rest = [] if after else [r for r in c.execute(f'SELECT {TRADE} FROM edge_bff.strategy_trades WHERE ticker = %s AND signal_at = %s AND side = %s AND NOT trade_id = ANY(%s)',
                                                          (ticker, at, side, [t['trade_id'] for t, _ in group])).fetchall() if not enters_after(setups, r['setup'])]
            if not any(r['entry_at'] or r['skipped_for'] in AT_ENTRY for r in rest):          # else they were told with the first
                group = group + [(r, skip_words(r['skipped_for'], side)) for r in rest if r['skipped_for'] in AT_SIGNAL]
            d = {'symbol': ticker.split(':')[1], **(symbols.get(ticker) or {}), 'decimals': digits(symbols.get(ticker), group[0][0]['close'])}
            yield signal_message(d, ticker, secs(at), side, sorted(((t, name_of(setups, t['setup'], t['title']), why) for t, why in group), key=lambda q: order.get(q[0]['setup'], len(order))))

    def signals(self, c, got, signals, waiting, known, setups, settings, sides, started, now, notes):
        """`known`: the stored ones; `waiting`: those whose price did not come in this exchange."""
        read, order, told = {t['ticker']: t for t in got['tickers']}, {s: k for k, s in enumerate(setups)}, {}
        for s in sorted(signals, key=lambda s: (s['t'], order.get(s['setup'], 0))):
            key = (s['ticker'], s['setup'], s['version'], s['t'])
            closed = s['t'] + CANDLE_SECONDS
            if key in known or closed < started.get(s['ticker'], {}).get(f'{s["setup"]}:{s["version"]}', math.inf):       # stored, or from before this setup, as it is now, was watched here
                continue
            try:
                with c.transaction():
                    why, by_rule = (self.skip(c, s, settings, sides, closed, now, world) for world in (REAL, RULED))
                    new = c.execute('''INSERT INTO edge_bff.strategy_trades(ticker, setup, version, side, signal_at, close, extreme, atr, dist_pct, facts, status, skipped_for)
                        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT ON CONSTRAINT strategy_trades_signal DO NOTHING RETURNING trade_id''',
                              (s['ticker'], s['setup'], s['version'], s['side'], when(s['t']), s['close'], s['extreme'], s['atr'], s['dist_pct'], Jsonb(s['facts']), 'skipped' if why else 'entering', why)).fetchone()
                    if new and bool(why) != bool(by_rule):                          # a trade that was moved still runs, or is over, when its rule says otherwise (UD1179)
                        part(c, new['trade_id'], 'skipped' if by_rule else 'entering')
            except UNWRITABLE as e:
                self.refused(key, e)
                continue
            told.setdefault((s['ticker'], s['t'], s['side'], enters_after(setups, s['setup'])), []).append((s, why))
        if settings['telegram']['signal']:
            for (ticker, t, side, after), group in told.items():
                # one that paper takes waits for its price (outcomes). Merah's comes within seconds, and the others of its candle with it but those outcomes does not know of; a strategy of an AI trader goes in five minutes later, and
                # no other waits for that (ERRORS M1912)
                at_once = group if all(why for _, why in group) else [x for x in group if x[1] and (after or x[1] not in AT_SIGNAL)]
                if at_once:
                    notes.append(self.signal_note(read[ticker], setups, t, side, at_once))
            late = {}
            for (ticker, setup, version, t), row in waiting.items():
                if row['status'] == 'entering' and WAIT_SECONDS <= now - t - CANDLE_SECONDS - enters_after(setups, setup) <= LATE_SECONDS + WAIT_SECONDS and row['trade_id'] not in self.waited and ticker in read and setup in setups:
                    late.setdefault((ticker, t, row['side'], enters_after(setups, setup)), []).append((row, None))
            for (ticker, t, side, after), group in late.items():
                rest = [] if after else [(r, r['skipped_for']) for (ticker_, setup, _, t_), r in known.items() if (ticker_, t_, r['side']) == (ticker, t, side) and r['skipped_for'] in AT_SIGNAL and not enters_after(setups, setup) and setup in setups]
                note = self.signal_note(read[ticker], setups, t, side, group + rest)
                notes.append({**note, 'id': note['id'] + ':wait', 'waited': [r['trade_id'] for r, _ in group]})       # the message with its prices has the other id

    @staticmethod
    def skip(c, s, settings, sides, closed, now, world=REAL):
        """Why paper does not take the signal, or None. `world`: Paper as it is, or as it would be by the rules alone."""
        if s['too_far']:
            return 'stop_too_far'
        if now - closed > LATE_SECONDS:
            return 'late'
        if not trades_row(settings, s['ticker'], s['setup']):
            return 'signals_only'
        if not sides[s['side']]:
            return 'paused'
        # a strategy of an AI trader is another setup in each of its versions, and holds one trade a coin all the same (ERRORS M1903)
        # `kin`: another strategy of its AI, where the rule of this one says one trade of that AI a coin (`one_at_a_time`, as apps/ai-gateway engine/desk.py `holds`; ERRORS M1910)
        # a trade that ended after the signal's close was open when it came, though the signal is read later: the count of the past leaves it out too (ERRORS M2056)
        running = c.execute(f'''SELECT t.ticker, t.status = 'closed' AS over, t.setup = %s OR coalesce(k.same, false) AS same, coalesce(k.kin, false) AS kin FROM ({world}) t
            LEFT JOIN LATERAL (SELECT a.name = b.name AS same, b.entry->>'one_at_a_time' = 'coin' AS kin FROM edge_bff.strategy_added a JOIN edge_bff.strategy_added b USING (trader) WHERE a.setup = t.setup AND b.setup = %s) k ON true
            WHERE t.status = ANY(%s) OR t.status = 'closed' AND t.ended_at > %s''', (s['setup'], s['setup'], list(RUNNING), when(closed))).fetchall()
        here = [r for r in running if r['ticker'] == s['ticker']]
        if any(r['same'] or r['kin'] for r in here):
            return 'already_open' if any(r['same'] for r in here) else 'coin_held'
        if sum(not r['over'] for r in running) >= settings['max_open']:
            return 'max_open'
        if spent(c, settings, now, world):
            return 'day_loss'
        return None

    @staticmethod
    def signal_note(d, setups, t, side, group):
        """The setups that signal on one candle are one message (EXEC-STRATEGY-ENGINE H)."""
        price = lambda v, k=digits(d, group[0][0]['close']): f'{v:,.{k}f}'      # noqa: E731
        names, buy = ', '.join(setups[s['setup']]['name'] for s, _ in group), 'Buy' if side == 'long' else 'Sell short'
        lines = [f'{buy} signal at {price(group[0][0]["close"])}.']
        for s, why in group:
            q = 1 if side == 'long' else -1
            stop = s['close'] * (1 - q * s['dist_pct'] / 100)
            lines.append(f'{setups[s["setup"]]["name"]}: stop {price(stop)}, {s["dist_pct"]:.1f}% away. {skip_words(why, side) if why else "Paper enters when the next 5-minute candle opens."}')
        return {'id': signal_id(d['ticker'], side, t, [s['setup'] for s, _ in group]), 'ticker': d['symbol'], 'name': f'{names}: {buy.lower()} signal', 'text': '\n'.join(lines)}

    @staticmethod
    def totals(c, settings, now):
        running = c.execute(f'SELECT {TRADE} FROM edge_bff.strategy_trades WHERE status = ANY(%s) ORDER BY signal_at DESC, trade_id DESC', (list(RUNNING),)).fetchall()
        row = c.execute("SELECT coalesce(sum(result_usd), 0) AS usd, count(*) AS n FROM edge_bff.strategy_trades WHERE status = 'closed'").fetchone()
        # what the page reads its closed trades and its Stats anew by: one of a rule alone that ended is in them too
        over = c.execute("""SELECT coalesce(max(at), 'epoch') AS at, count(*) AS n FROM (SELECT greatest(ended_at, seen_at) AS at FROM edge_bff.strategy_trades WHERE status IN ('closed', 'skipped')
            UNION ALL SELECT ended_at FROM edge_bff.strategy_rule_trades WHERE status = 'closed') q""").fetchone()
        # what paper did with the signals of the newest candle: the page must not say "buys" of one it did not take
        taken = {(r['ticker'], r['setup'], r['version']): r['skipped_for'] for r in c.execute(
            'SELECT DISTINCT ON (ticker, setup, version) ticker, setup, version, skipped_for FROM edge_bff.strategy_trades WHERE signal_at > %s ORDER BY ticker, setup, version, signal_at DESC', (when(now - 3 * CANDLE_SECONDS),)).fetchall()}
        return {'running': running, 'taken': taken, 'balance': settings['balance'] + row['usd'], 'closed_today': closed_today(c, now), 'over': f'{over["n"]}:{secs(over["at"])}'}


def spent(c, settings, now, world=REAL):
    """Whether the trades that ended today lost as much as a day may."""
    return closed_today(c, now, world) <= -settings['balance'] * settings['day_loss_pct'] / 100


def closed_today(c, now, world=REAL):
    day = datetime.fromtimestamp(now, WIB).replace(hour=0, minute=0, second=0, microsecond=0)
    return c.execute(f"SELECT coalesce(sum(result_usd), 0) AS usd FROM ({world}) q WHERE status = 'closed' AND ended_at >= %s", (day,)).fetchone()['usd']


# ---- what the page reads ---------------------------------------------------------------------------------------------

def risk_left(t, stop):
    """What a trade loses at `stop`, in dollars, as its risk was taken at the stop of its rule; nothing where the stop locks in a profit."""
    far = lambda v: one_r(t['setup'], (1 if t['side'] == 'long' else -1) * (t['entry'] - v) / t['entry'] * 100)      # noqa: E731
    return t['risk_usd'] * max(0, far(stop)) / far(t['stop'])


def moved_out(t):
    """Of a trade a person moved: its levels as they stand now and what it risks there, and where its rule has them (UD1179)"""
    if not parted(t):
        return {}
    stop, target = levels_of(t)
    return {'stop': stop, 'target': target, 'risk_usd': risk_left(t, stop), 'rule': {'stop': t['stop'], 'target': t['target'], 'since': t['moves'][-1][0]}}


def trade_out(t):
    keep = ('close_tf', 'ticker', 'setup', 'version', 'side', 'close', 'dist_pct', 'facts', 'status', 'skipped_for', 'entry', 'stop', 'target', 'emergency', 'size_usd', 'risk_usd', 'leverage', 'exit', 'ended_by', 'result_pct', 'result_r', 'result_usd')
    # name and decimals: for a strategy or a coin that has left the table, where no engine tells them any more (ERRORS M1892)
    return {'id': t['trade_id'], **{k: t[k] for k in keep}, 'name': t['title'], 'decimals': decimals_of(t['close']), 'signal_t': secs(t['signal_at']), 'due': secs(t['signal_at']) + CANDLE_SECONDS + enters_after({}, t['setup']), 'entry_t': secs(t['entry_at']), 'until': secs(t['until_at']), 'ended_t': secs(t['ended_at']), 'gone': t['gone_at'] is not None, **moved_out(t), **({'rule_over': True} if t['ruled'] in ('closed', 'skipped') and t['status'] == 'open' else {})}


def own(t, setup):
    """How far the engine of this setup has read the coin `t`: of a coin two engines read, never what the other one has (ERRORS M1932); the coin as it is told where no engine is named."""
    return next((e for e in t.get('engines', ()) if setup in e['setups']), t) if t else None


def contracts_read(got):
    """{(ticker, setup): the open of the newest 5 minutes with all futures figures of the coin which the rule reads, None: there never was one}, of the rows that are read right now."""
    out, away = {}, got.get('away') or (lambda setup: False)
    for r in got['rows']:
        if (r['ticker'], r['setup']) not in got.get('unread', ()) and not away(r['setup']) and isinstance(r.get('contracts'), dict):
            out.update({(k, r['setup']): min((t for t in (v, out.get((k, r['setup']))) if t is not None), default=None) for k, v in r['contracts'].items()})
    return out


def contracts_late(got, now):
    """{(ticker, setup): the close the newest figures are of}, of the rules whose futures figures stopped coming."""
    return {k: t + CANDLE_SECONDS for k, t in contracts_read(got).items() if t is not None and now - t - CANDLE_SECONDS > STOPPED_SECONDS}


def state_of(got, kept, now, reachable):
    """The state answer: the worker's rows with the size each trade would take, the running trades at the last price, the totals."""
    settings, setups, tickers = kept['settings'], {s['id']: s for s in got['setups']}, {t['ticker']: t for t in got['tickers']}
    rows = []
    for r in got['rows']:
        p, mine = r.get('plan'), settings['setups'].get(r['setup'])
        if p and mine and not p['too_far']:
            size, risk = sized(mine, settings['balance'], setups[r['setup']], r['ticker'], p['dist_pct'])
            p = {**p, 'size_usd': size, 'risk_usd': risk}
        taken = (r['ticker'], r['setup'], setups[r['setup']]['version'])
        s, read = setups[r['setup']], own(tickers.get(r['ticker']), r['setup'])
        rows.append({**r, 'plan': p, **({'enters_t': read['candle_t'] + CANDLE_SECONDS + s.get('enters_after', 0)} if r.get('signal') and read and read['candle_t'] else {}), **whose(s), **({'past': s['figures'].get(r['ticker'])} if whose(s) else {}), 'trade': trades_row(settings, r['ticker'], r['setup']), **({'skipped_for': kept['taken'][taken]} if r.get('signal') and taken in kept['taken'] else {})})
    running = []
    for t in kept['running']:
        o, price = trade_out(t), (tickers.get(t['ticker']) or {}).get('price')
        if t['status'] == 'open' and price:
            pct = (1 if t['side'] == 'long' else -1) * (price / t['entry'] - 1) * 100 - 2 * FEE_SIDE_PCT
            o.update(price=price, result_pct=pct, result_r=pct / one_r(t['setup'], abs(t['entry'] - t['stop']) / t['entry'] * 100), result_usd=t['size_usd'] * pct / 100)
        running.append(o)
    opened = [o for o in running if o['status'] == 'open']
    stopped = lambda e: e['candle_t'] is None or now - reached(e) - CANDLE_SECONDS > STOPPED_SECONDS      # noqa: E731
    late = contracts_late(got, now)
    # of a coin two engines read: the setups of the one that stands still while the other goes on
    behind = {i for t in got['tickers'] if not stopped(t) for e in t.get('engines', ()) if stopped(e) for i in e['setups']}
    return {'tickers': [{**{k: v for k, v in t.items() if k != 'engines'}, 'stopped': stopped(t)} for t in got['tickers']], 'behind': [s['name'] for s in got['setups'] if s['id'] in behind], 'futures_late': {'coins': sorted({k.split(':')[1] for k, _ in late}), 'since': min(late.values())} if late else None, 'reachable': reachable, 'rows': rows, 'running': running,
            'setups': [{**{k: s[k] for k in ('id', 'name', 'side', 'backtest', 'overshoot')}, 'enters_after': s.get('enters_after', 0), 'fees': one_r(s['id'], 0), 'risks': {t: v / s['paper']['risk_pct'] for t, v in (s.get('risks') or {}).items()}, **({'about': about_of(s)} if about_of(s) else {}), **({'thesis': True} if s['id'] in THESIS and s.get('outs') else {}), **whose(s)} for s in got['setups'] if s['watched']],
            'totals': {'result_usd': sum(o.get('result_usd') or 0 for o in opened), 'size_usd': sum(o['size_usd'] for o in opened), 'risk_usd': sum(o['risk_usd'] for o in opened), 'open': len(running),
                       'closed_today': kept['closed_today'], 'balance': kept['balance']},
            'settings': settings, 'telegram': kept['telegram'], 'telegram_missed': kept.get('missed', 0), 'paused': kept['paused'], 'sides': sides_of(settings, kept['paused']), 'revision': kept['revision'], 'over': kept['over'], 'fee_pct': 2 * FEE_SIDE_PCT}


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
        r = self.post('/v1/exchange', {'since': since, 'trades': trades}, LONGEST_SECONDS)
        r.raise_for_status()
        return r.json()


def stale(part):
    """An engine's last answer while it gives none: its rows stand, and nothing of it is taken for new."""
    return {**part, 'silent': True, 'signals': [], 'trades': [], 'tickers': [{**t, 'live': False} for t in part['tickers']]}


def reached(e):
    """How far an engine has read a coin: the newest 5 minutes anything of it came for."""
    return max(e['candle_t'] or 0, e.get('heard_t') or 0)


def merged(parts, away):
    """The answers of the engines as one. `away`: whether a setup is of an engine that gave no answer. A coin two of them read is told by the first, or by the other where the first gives no answer or stands more than a candle behind (ERRORS
    M1917), in the digits the first writes it with; `engines`: how far each has read it, for which setups."""
    tickers = {}
    for p in parts:
        for t in p['tickers']:
            had, mine = tickers.get(t['ticker']), {'candle_t': t['candle_t'], 'heard_t': t.get('heard_t'), 'first_t': t.get('first_t'), 'setups': {s['id'] for s in p['setups'] if t['ticker'] in s['watched']}}
            t = {**t, 'silent': p.get('silent', False), 'engines': (had['engines'] if had else []) + ([mine] if mine['setups'] else [])}
            ahead = had is None or (had['silent'] and not t['silent']) or (had['silent'] == t['silent'] and reached(t) - reached(had) > CANDLE_SECONDS)
            tickers[t['ticker']] = {**t, 'decimals': t['decimals'] if had is None or had['decimals'] is None else had['decimals']} if ahead else {**had, 'engines': t['engines']}
    return {**{k: [x for p in parts for x in p[k]] for k in ('setups', 'rows', 'signals', 'trades')}, 'tickers': [{k: v for k, v in t.items() if k != 'silent'} for t in tickers.values()],
            'unread': set().union(*(p.get('unread', ()) for p in parts)), 'away': away}


class Strategy:
    def __init__(self, settings, store, telegram=None, owner=lambda: None, transport=None, clock=time.time, rules_transport=None):
        self.settings, self.client, self.trades, self.clock = settings, StrategyClient(settings, transport), StrategyStore(store), clock
        self.rules = Rules(settings, store, rules_transport, clock)              # the strategies of the AI traders the owner put on the table
        self.telegram = telegram if telegram and telegram.ready else None        # the signals' own bot, or the alert bot that carries them until it is there
        self.keeper = Keeper(store, self.telegram and self.telegram.store.enqueue, owner, clock, self.telegram and self.telegram.store.link, self.telegram and self.telegram.store.missed)
        self.got = self.kept = None
        self.reachable, self.loop, self.failing, self.last, self.turn, self.silent, self.flying = False, None, {}, {}, threading.Lock(), [], {}
        self.out, self.unread = set(), {}      # whether the engine of the added strategies, or the other, gave no answer; {engine: {(ticker, setup): since when it cannot judge that row}}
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
        # a row that cannot be read right now (an engine that has just started) stands with its last figures, for STANDS_SECONDS (ERRORS M1915); after that it is no row any more, and the page says which are not read (ERRORS M1937)
        there, now, was = {(t, s['id']) for s in got['setups'] for t in s['watched']}, self.clock(), self.unread.get(name, {})
        self.unread[name] = since = {k: was.get(k, now) for k in got.get('unread', ()) if k in there}
        got = {**got, 'rows': got['rows'] + [r for r in (self.last.get(name) or {'rows': ()})['rows'] if now - since.get((r['ticker'], r['setup']), -math.inf) <= STANDS_SECONDS]}
        self.failing[name], self.last[name] = 0, got
        return got

    def answers(self, engines):
        """Every engine asked at once, {name: its answer or None}. One that takes longer than ANSWER_SECONDS is away this time and holds the other up no longer; its answer is taken at the exchange after it came (ERRORS M1904)."""
        def fly(name, ask):
            f = Future()

            def run():
                try:
                    f.set_result(self.asked(name, ask))
                except BaseException as e:                       # noqa: BLE001 - raised where the answer is taken
                    f.set_exception(e)
            threading.Thread(target=run, daemon=True).start()
            return f, time.monotonic() + ANSWER_SECONDS                  # waited for once: one that takes a minute does not cost every exchange of that minute ten seconds
        for name, ask in engines.items():
            if name not in self.flying:
                self.flying[name] = fly(name, ask)
        out = {}
        for name in engines:
            f, until = self.flying[name]
            wait([f], timeout=max(0, until - time.monotonic()))
            out[name] = self.flying.pop(name)[0].result() if f.done() else None
        return out

    def once(self):
        """One exchange with each engine, written down; the page's state is then their answers."""
        with self.turn:                                                      # the loop, and a strategy that was just added
            try:
                self.exchanged()
            except Exception:                                                # the database is away: the page must not go on saying that all is well (ERRORS M1915)
                self.reachable, self.silent = False, []
                raise

    def due(self):
        """Whether a signal that was taken waits for a price that may be there by now: the loop asks again at once."""
        setups = {s['id']: s for s in self.got['setups']} if self.got else {}
        return any(t['status'] == 'entering' and 0 <= self.clock() - secs(t['signal_at']) - CANDLE_SECONDS - enters_after(setups, t['setup']) <= WAIT_SECONDS for t in (self.kept or {}).get('running', ()))

    def exchanged(self):
        (running, ruled), since = self.trades.running(), self.trades.since(int(self.clock()))
        asks = lambda added: [a for those, name in ((running, None), (ruled, 'r{}')) for t in those if is_added(t['setup']) == added for a in asks_of(t, name and name.format(t['trade_id']))]      # noqa: E731
        engines = {'strategy-worker': lambda: self.client.exchange(since, asks(False)), **({'asset-indicator-worker': lambda: self.rules.exchange(since, asks(True))} if self.rules.ready else {})}
        got = self.answers(engines)
        self.reachable, self.silent, self.out = all(got.values()), [WHOSE[name] for name, x in got.items() if x is None], {name == 'asset-indicator-worker' for name, x in got.items() if x is None}
        if not any(got.values()):
            totals = self.keeper.silent(self.got['setups'] if self.got else [])
            if totals and self.kept:
                self.kept = {**self.kept, **totals}
            return
        out = self.out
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
        now, names = self.clock(), {s['id']: s['name'] for s in self.got['setups']}
        gone = sorted((names.get(setup, setup), ticker.split(':')[1]) for part in list(self.unread.values()) for (ticker, setup), since in part.items() if now - since > STANDS_SECONDS)
        return {**state_of(self.got, self.kept, now, self.reachable), 'silent': self.silent, 'unread': [f'{name} on {coin}' for name, coin in gone], 'adds': self.rules.adds}

    def known(self, ticker, setup=None):
        if self.got is None:
            raise not_ready()
        if ticker not in {t['ticker'] for t in self.got['tickers']} or (setup is not None and setup not in {s['id'] for s in self.got['setups']}):
            raise missing('This ticker or signal is not watched.')

    def readers(self, shown):
        """The engines that read the candles of a coin, whether each is that of the added strategies: first the one that answers and has read as far as the coin is shown, then the other, which stands in for it (ERRORS M1930)."""
        E = sorted((shown or {}).get('engines', ()), key=lambda e: (is_added(min(e['setups'])) in self.out, reached(shown) - reached(e) > CANDLE_SECONDS))
        return [is_added(min(e['setups'])) for e in E] or [True]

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
        shown = next((t for t in self.got['tickers'] if t['ticker'] == ticker), None)
        newest = int(self.clock()) // CANDLE_SECONDS * CANDLE_SECONDS if shown is None else own(shown, setup)['candle_t']       # the panes of a setup stand where its own engine stands, and are kept while that one is away
        engines = [is_added(setup)] if setup else self.readers(shown)
        old = trade is not None and newest and newest - secs(trade['signal_at']) > OLD_TRADE_SECONDS
        to = secs(trade['ended_at'] or trade['until_at'] or trade['signal_at']) + 86400 if old else None
        signal = secs(trade['signal_at']) + CANDLE_SECONDS if trade else None                   # the panes of a trade are those its signal came from (ERRORS M2053)
        key = (path, ticker, setup, to, newest, signal if setup else trade is not None)          # a trade's chart holds other levels than its row's (ERRORS M1915)
        if key not in self.charts:
            for added in engines:
                try:
                    r = self.rules.candles(path.removeprefix('/v1'), ticker, setup, to, signal) if added else self.client.post(path, {'ticker': ticker, 'to': to, **({'setup': setup, 'trade': trade is not None} if setup else {})})
                except httpx.HTTPError:
                    r = None
                if r is not None and r.status_code == 200:
                    break
            if r is not None and r.status_code == 404:
                raise missing('The 5-minute candles of these days are no longer kept.' if old else 'No candles are held for this ticker yet.', 'NO_CANDLES')
            if r is None or r.status_code != 200:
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
                return packing({'trades': [trade_out(t) for t in self.trades.over()], 'record': self.trades.record()})
            return packed(request, *await work(read))

        @app.get(BASE + '/stats')
        async def strategy_stats(request: Request, ticker: str = '', setup: str = '', p: Principal = Depends(reader)):
            self.known(ticker, setup)
            version = next(s['version'] for s in self.got['setups'] if s['id'] == setup)
            return packed(request, *await work(lambda: packing(self.trades.stats(ticker, setup, version))))

        @app.get(BASE + '/thesis')
        async def strategy_thesis(request: Request, setup: str = '', p: Principal = Depends(reader)):
            if self.got is None:
                raise not_ready()
            outs = next((s.get('outs') for s in self.got['setups'] if s['id'] == setup), None)
            if setup not in THESIS or not outs:
                raise missing('Nobody wrote down why this strategy should work.')
            return packed(request, *packing({**THESIS[setup], 'outs': outs}))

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

        def moved(value):
            i, put = value.get('id'), (value.get('stop'), value.get('target'))
            if isinstance(i, bool) or not isinstance(i, int):
                raise invalid('id', 'id is the number of a trade that is open.')
            with self.turn:                                                  # no exchange that read the trade before puts its old levels back on the page
                if self.got is None or self.kept is None:
                    raise not_ready()
                shown = next((t for t in self.kept['running'] if t['trade_id'] == i), None)
                t = self.trades.move(i, put, shown and next((k for k in self.got['tickers'] if k['ticker'] == shown['ticker']), None) or {}, self.clock)
                self.kept = {**self.kept, 'running': [t if r['trade_id'] == i else r for r in self.kept['running']]}
            return {'id': i, **dict(zip(('stop', 'target'), levels_of(t))), 'since': t['moves'][-1][0] if t['moves'] else None}

        @app.post(BASE + '/levels')
        async def strategy_levels(request: Request, p: Principal = Depends(writer)):
            return await work(moved, await body(request))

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
                was = (settings.get('setups') or {}).get(setup) or PAPER                      # its leverage: the risk is the window's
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
                await asyncio.wait_for(self.stopping.wait(), timeout=min(SOON_SECONDS, EXCHANGE_SECONDS) if self.strategy.due() else EXCHANGE_SECONDS)
            except asyncio.TimeoutError:
                pass
