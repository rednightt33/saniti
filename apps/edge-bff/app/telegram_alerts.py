"""EDGE alerts to Telegram (EXEC-ALERT-TELEGRAM, go user 2026-12-23: "Go, bangun keduanya"; UD543 A: chosen per alert, UD544 A:
the alerts that fire together go as one message; apps/edge-bff/alerts/CONTRACT.md section 8; migration 20261223_010).

- What a bot is for is its Purpose: ALERTS, and since 2026-12-27 SIGNALS, the bot of the strategy signals (EXEC-STRATEGY-ENGINE UD970, the user:
  "Ok, buat bot khusus sinyal ini"; TELEGRAM_STRATEGY_BOT_TOKEN, app/strategy.py). One code for both: the link, the sender, the webhook.
- One bot per site, made for this (never the operations bots of telegram-monitor and telegram-update-bot). One secret names
  it: TELEGRAM_ALERT_BOT_TOKEN. Everything else is derived: its id (the number before ":"), its name (getMe), its webhook
  (setWebhook on this site's own address) and the webhook's secret (webhook_secret). Without the token the channel is off:
  the pages offer nothing about Telegram.
- Linking: POST .../link makes a one-time code (10 minutes, kept as its SHA-256) and answers https://t.me/<bot>?start=<code>;
  the person presses Start, Telegram posts "/start <code>" to the webhook, and the chat is this account's. One chat per
  account and bot, one account per chat. "/stop", Disconnect or the account's deletion end it; a person who blocks the bot
  is `blocked` until they unblock it.
- Sending: AlertStore.apply and deliver_due write one edge_bff.telegram_outbox row per firing in the firing's own
  transaction (enqueue). The sender (TelegramAlerts.run, its own task) takes every waiting row of one account at once,
  SETTLE_SECONDS after the first, and sends one message: the alert's own text for one, a list for more. The chat is read
  when it is sent, so a chat disconnected meanwhile gets nothing. A message that ends unsent corrects its firings' Log rows.
- Telegram's limits: 429 waits retry_after (no try counted); 403, or a chat that is gone, marks the link blocked; other
  failures are tried again after BACKOFF_SECONDS; an alert older than EXPIRE_SECONDS is not sent.
- The token is in the Bot API's address, so no address, error text or chat is ever logged (httpx's own request line is off).
"""
import asyncio
from dataclasses import dataclass
import hashlib
import hmac
import html
import json
import logging
import math
import re
import secrets
import time
from urllib.parse import quote

import httpx
from fastapi import Depends
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from psycopg.types.json import Jsonb

from . import logs
from .layouts import LayoutError
from .principal import Principal
from .security import same_ascii

logger = logging.getLogger('edge_bff.telegram_alerts')
if not logger.hasHandlers():
    _handler = logs.handler()
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)
# httpx logs every request's address at INFO; the Bot API's holds the token
logging.getLogger('httpx').setLevel(logging.WARNING)

API = 'https://api.telegram.org'
HOOK_PATH = '/api/v1/hooks/telegram/alerts'
TOKEN = re.compile(r'([0-9]{1,20}):[A-Za-z0-9_-]{30,100}')
START = re.compile(r'/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]{1,64}))?\s*')
STOP = re.compile(r'/stop(?:@\w+)?\s*')
CODE_SECONDS = 600                       # a link code works once, for 10 minutes
SETTLE_SECONDS = 3                       # the firings of one round go as one message: it waits this long for the others
POLL_SECONDS = 3.0
LEASE_SECONDS = 60
SEND_TIMEOUT = 15.0
EXPIRE_SECONDS = 3600                    # an alert is not sent to Telegram an hour late (alerts.LOG_ONLY_SECONDS)
BACKOFF_SECONDS = (5, 30, 120)           # after the 1st, 2nd and 3rd failed try; the 4th failure is final
SETUP_RETRY_SECONDS = 60
PAUSE_MAX_SECONDS = 300
TAKE = 100                               # firings of one account taken for one message
LISTED = 20                              # ... and named in it; the rest are counted
TEXT_MAX = 3900                          # Telegram's limit is 4,096 characters
TEST_GAP_SECONDS = 10
KEEP_DAYS = 30
OPEN = "(status='pending' OR (status='sending' AND lease_expires_at < now()))"
MESSAGES = {
    'TELEGRAM_NOT_READY': 'Telegram cannot be linked right now. Wait a minute, then try again.',
    'TELEGRAM_NOT_LINKED': 'No Telegram is linked to this account. Link it first, then try again.',
    'TELEGRAM_BLOCKED': 'Telegram cannot reach you: {bot} is blocked. Unblock it in Telegram, then link again.',
    'TELEGRAM_NOT_SENT': 'Telegram did not take the message. Try again in a minute.',
    'RATE_LIMITED': 'A test was sent a moment ago. Wait 10 seconds, then send another.',
}


def refusal(code, status, headers=None, bot='the EDGE Alerts bot'):
    return LayoutError(status, {'code': code, 'message': MESSAGES[code].replace('{bot}', bot)}, headers)


def bot_of(token):
    """The bot's id in its token, '' without one."""
    m = TOKEN.fullmatch(token or '')
    return m.group(1) if m else ''


def webhook_secret(token):
    """What Telegram sends back in X-Telegram-Bot-Api-Secret-Token: derived from the token, so there is one secret to keep."""
    return hmac.new(token.encode(), b'edge-alert-webhook', hashlib.sha256).hexdigest() if token else ''


def verify(headers, raw, secret):
    """hooks.HOOK_ROUTES: Telegram proves itself by the secret given to setWebhook."""
    return bool(secret) and same_ascii(headers.get('x-telegram-bot-api-secret-token') or '', secret)


# ---- the words ---------------------------------------------------------------------------------------------------------

def price_places(a):
    """How many decimals a price of this size reads with, on every message: 97,123.45 · 187.3421 · 0.00000712 (six digits that count below 1:
    a coin at 0.0000071 read "Close 0", ERRORS M1772). Zeros at the end are left out by who writes it."""
    return 2 if a >= 1000 else 4 if a >= 1 or not a else min(15, 5 - math.floor(math.log10(a)))


def number(x, price=False):
    """A figure in a short message: 28.6 · 0.2543 · 116.6B (the design system's rupiah suffixes); a price as price_places says."""
    a = abs(x)
    if not price:
        for size, suffix in ((1e12, 'T'), (1e9, 'B'), (1e6, 'M')):
            if a >= size:
                return f'{x / size:,.2f}'.rstrip('0').rstrip('.').replace('-', '−') + suffix
    places = price_places(a) if price else 0 if a >= 1000 else 1 if a >= 10 else 2 if a >= 1 else 4 if a >= 0.001 or not a else min(15, 3 - math.floor(math.log10(a)))
    text = f'{x:,.{places}f}'
    return (text.rstrip('0').rstrip('.') if '.' in text else text).replace('-', '−')


def reading(item):
    """What the firing read: "RSI 28.6" when the alert's subject is not the close (the worker's label), else "Close 4,310"."""
    v = item.get('values') or {}
    good = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool)
    if isinstance(v.get('label'), str) and v['label'] and good(v.get('value')):
        return f'{v["label"]} {number(v["value"])}'
    return f'{"Reached" if v.get("touch") else "Close"} {number(v["close"], True)}' if good(v.get('close')) else ''


DELAYED = '~10 min delayed'


def _foot(*parts):
    return ' · '.join(html.escape(p, False) for p in parts if p)


def _said(i, whole=True):
    """A message's text; `parts` ([a name, its lines], ...) stand under it, each name in bold, and after them `more`: the same, left out where several messages have no room for it."""
    return html.escape(i.get('text') or '', False) + ''.join(f'\n\n<b>{html.escape(h, False)}</b>\n{html.escape(t, False)}' for h, t in [*(i.get('parts') or []), *(i.get('more') or [] if whole else [])])


# a coin's pair, or an asset's code without its class (CRYPTO:BTC reads BTC), as in an email (alerts.py code_text)
_code = lambda i: html.escape((i.get('values') or {}).get('pair') or i['ticker'].rsplit(':', 1)[-1], False)


def compose(items, origin):
    """One message of the firings `items` (payloads, oldest first): (text as Telegram's HTML, the button's words, its link)."""
    delayed = lambda i: DELAYED if i.get('delayed') else ''
    # EXEC-STRATEGY-ENGINE H: a message of another page names the button and the page it opens (`open`); alerts have none
    there = lambda i: (i['open']['words'], origin + i['open']['path'])
    if len(items) == 1:
        i = items[0]
        text = '\n'.join(x for x in (f'<b>{_code(i)} · {html.escape(i["name"], False)}</b>', _said(i),
                                     _foot(reading(i), i.get('data'), delayed(i))) if x)
        return (text, *there(i)) if i.get('open') else (text, 'Open chart', origin + (i.get('path') or f'/terminal?s={quote(i["ticker"])}'))
    same = len({i.get('data') for i in items}) == 1
    strategies = all(i.get('open') for i in items)
    lines, used = [f'<b>{len(items)} {"messages" if strategies else "alerts"}</b>'], 0
    foot = _foot(items[0].get('data') if same else '', DELAYED if any(i.get('delayed') for i in items) else '')
    # the words the person wrote into an alert stand in the bundle too while all of it fits (they said what to do; ERRORS M1773)
    told_by = lambda i, whole: _said(i, whole) if i.get('open') else '\n'.join(x for x in (_said(i) if whole and i.get('own') else '', _foot(reading(i), '' if same else i.get('data'))) if x)
    told = lambda i, whole: f'\n<b>{_code(i)}</b> {html.escape(i["name"], False)}\n{told_by(i, whole)}'.rstrip()
    whole = sum(len(told(i, True)) + 1 for i in items[:LISTED]) + len(lines[0]) + len(foot) <= TEXT_MAX       # what happened is never left out for the reasons of another
    for i in items[:LISTED]:
        line = told(i, whole)
        if sum(map(len, lines)) + len(line) + len(foot) > TEXT_MAX:
            break
        lines.append(line)
        used += 1
    if used < len(items):
        lines.append(f'\n+{len(items) - used} more in EDGE')
    return ('\n'.join([*lines, *([f'\n{foot}'] if foot else [])]), *(there(items[0]) if strategies else ('Open Alerts', f'{origin}/alerts')))


def linked_words(account, what='Alerts'):
    who = f'the account {html.escape(account, False)}' if account else 'your EDGE account'
    return f'<b>Telegram is linked to EDGE</b>\n{what} for {who} arrive here. Not you? Send /stop.'


HOW = 'To get your EDGE alerts here, open an alert\'s Notifications in EDGE and press Link Telegram.'
EXPIRED = 'This link has expired or was already used. In EDGE, press Link Telegram again to get a new one.'
STOPPED = 'Telegram is no longer linked. EDGE sends nothing more here.'
NOT_LINKED = 'Telegram is not linked to an EDGE account.'
ONE_WAY = 'This chat only receives your EDGE alerts. Change them in EDGE. Send /stop to unlink.'


@dataclass(frozen=True)
class Purpose:
    """What a bot is for: its webhook's path, its words, and the page it opens."""
    hook: str
    what: str                            # "<what> for the account daniel arrive here."
    how: str                             # to a chat that is linked to nobody
    one_way: str                         # to a linked chat that writes something
    test: tuple                          # the test message: its line, its button, the page
    turns_on: bool                       # a new link turns Telegram on in the account's alert defaults (UD543 A)
    patient: bool = False                # a message Telegram does not take is tried until it expires, not four times (ERRORS M1902): a trade is told


ALERTS = Purpose(HOOK_PATH, 'Alerts', HOW, ONE_WAY, ('Your alerts arrive here.', 'Open Alerts', '/alerts'), True)
# its page is a lab tab: a stranger who finds the bot is told nothing of it
SIGNALS = Purpose('/api/v1/hooks/telegram/signals', 'Strategy signals', NOT_LINKED, 'This chat only receives your strategy signals. Send /stop to unlink.',
                  ('Your strategy signals arrive here.', 'Open Strategy Monitor', '/strategy_monitor'), False, True)


# ---- the store -------------------------------------------------------------------------------------------------------

def purge_telegram(c, limit=None):
    """store.PURGES 'telegram': the messages finished 30 days ago, and the codes nobody used; nothing before migration 20261223_010."""
    if c.execute("SELECT to_regclass('edge_bff.telegram_outbox') IS NOT NULL AS ok").fetchone()['ok'] is not True:
        return 0
    n = c.execute('''DELETE FROM edge_bff.telegram_outbox WHERE outbox_id IN (SELECT outbox_id FROM edge_bff.telegram_outbox
        WHERE created_at < now() - make_interval(days => %s) AND status NOT IN ('pending', 'sending') ORDER BY outbox_id LIMIT %s)''',
                  (KEEP_DAYS, limit)).rowcount
    c.execute("DELETE FROM edge_bff.telegram_link_codes WHERE expires_at < now() - interval '1 day'")
    return n


ON_UNSENT = []                             # what an alert does whose message ended unsent (alerts.py rearm_once): f(c, owner, alert_id, sent)


def unsent(c, rows, status):
    """The Log rows of firings whose message ended unsent: "sent" (queued) becomes what happened (as alerts.alert_email_unsent)."""
    for r in rows:
        if r['firing_id']:
            for e in c.execute('''UPDATE edge_bff.alert_events SET sent = jsonb_set(sent, '{telegram}', to_jsonb(%s::text))
                WHERE owner_key=%s AND firing_id=%s AND sent->>'telegram' = 'sent' RETURNING alert_id, sent''',
                               ('telegram_' + status, r['owner_key'], r['firing_id'])).fetchall():
                for f in ON_UNSENT:
                    f(c, r['owner_key'], e['alert_id'], e['sent'])


class TelegramStore:
    """edge_bff.telegram_links, telegram_link_codes, telegram_outbox, for one bot."""

    def __init__(self, store, bot, turns_on=True):
        self.store, self.bot, self.turns_on = store, bot, turns_on

    # -- the link --

    def link(self, owner, c=None):
        q = 'SELECT chat_id, name, username, status, linked_at FROM edge_bff.telegram_links WHERE owner_key=%s AND bot=%s'
        if c is not None:
            return c.execute(q, (owner, self.bot)).fetchone()
        with self.store.connect() as own:
            return own.execute(q, (owner, self.bot)).fetchone()

    def new_code(self, owner):
        code = secrets.token_urlsafe(32)                      # 43 characters of A-Z a-z 0-9 _ - (Telegram takes 64)
        with self.store.connect() as c:
            row = c.execute('''INSERT INTO edge_bff.telegram_link_codes(code_hash, owner_key, bot, expires_at)
                VALUES (%s,%s,%s, now() + make_interval(secs => %s)) ON CONFLICT (owner_key, bot) DO UPDATE
                SET code_hash=EXCLUDED.code_hash, created_at=now(), expires_at=EXCLUDED.expires_at RETURNING expires_at''',
                            (hashlib.sha256(code.encode()).hexdigest(), owner, self.bot, CODE_SECONDS)).fetchone()
        return code, row['expires_at']

    def use_code(self, code, chat, name, username):
        """The account a waiting code belongs to, its chat now this one; None for a code that is wrong, used or expired."""
        with self.store.connect() as c:
            row = c.execute('''DELETE FROM edge_bff.telegram_link_codes WHERE code_hash=%s AND bot=%s AND expires_at > now()
                RETURNING owner_key''', (hashlib.sha256(code.encode()).hexdigest(), self.bot)).fetchone()
            if not row:
                return None
            owner = row['owner_key']
            c.execute('DELETE FROM edge_bff.telegram_links WHERE bot=%s AND chat_id=%s AND owner_key<>%s', (self.bot, chat, owner))
            c.execute('''INSERT INTO edge_bff.telegram_links(owner_key, bot, chat_id, name, username) VALUES (%s,%s,%s,%s,%s)
                ON CONFLICT (owner_key, bot) DO UPDATE SET chat_id=EXCLUDED.chat_id, name=EXCLUDED.name, username=EXCLUDED.username,
                    status='linked', linked_at=now(), status_at=now()''', (owner, self.bot, chat, name, username))
            if self.turns_on:
                # UD543 A: on by itself for the alerts made from now on (without saved defaults the pages take it from the link)
                c.execute('''UPDATE edge_bff.alert_settings SET settings = jsonb_set(settings, '{notify,telegram}', 'true'), updated_at=now()
                    WHERE owner_key=%s AND jsonb_typeof(settings->'notify') = 'object' ''', (owner,))
            return owner

    def account(self, owner):
        with self.store.connect() as c:
            row = c.execute('SELECT username FROM edge_bff.users WHERE owner_key=%s', (owner,)).fetchone()
        return (row or {}).get('username') or ''

    def owner_of(self, chat):
        with self.store.connect() as c:
            row = c.execute('SELECT owner_key FROM edge_bff.telegram_links WHERE bot=%s AND chat_id=%s', (self.bot, chat)).fetchone()
        return row['owner_key'] if row else None

    def unlink(self, owner=None, chat=None):
        with self.store.connect() as c:
            return c.execute('''DELETE FROM edge_bff.telegram_links WHERE bot=%s AND (owner_key=%s OR chat_id=%s)''',
                             (self.bot, owner, chat)).rowcount

    def reachable(self, chat, yes):
        with self.store.connect() as c:
            return c.execute('''UPDATE edge_bff.telegram_links SET status=%s, status_at=now() WHERE bot=%s AND chat_id=%s AND status<>%s''',
                             (('linked' if yes else 'blocked'), self.bot, chat, ('linked' if yes else 'blocked'))).rowcount

    # -- the messages --

    def enqueue(self, c, owner, firing_id, payload):
        """A firing's message on the caller's transaction: 'sent' (queued), or why it cannot go."""
        link = self.link(owner, c) if self.bot else None
        if not link:
            return 'telegram_not_linked'
        if link['status'] != 'linked':
            return 'telegram_blocked'
        key = 'alert:' + hashlib.sha256(f'{owner}\n{firing_id}'.encode()).hexdigest()
        c.execute('''INSERT INTO edge_bff.telegram_outbox(idempotency_key, owner_key, bot, firing_id, payload, next_at, expires_at)
            VALUES (%s,%s,%s,%s,%s, now() + make_interval(secs => %s), now() + make_interval(secs => %s)) ON CONFLICT (idempotency_key) DO NOTHING''',
                  (key, owner, self.bot, firing_id, Jsonb(payload), SETTLE_SECONDS, EXPIRE_SECONDS))
        return 'sent'

    def missed(self, owner, c):
        """How many messages of the last day never reached the chat: too old before Telegram took them, or refused."""
        return c.execute("""SELECT count(*) AS n FROM edge_bff.telegram_outbox WHERE owner_key = %s AND bot = %s AND firing_id IS NOT NULL AND status IN ('failed', 'expired') AND created_at > now() - interval '1 day'""", (owner, self.bot)).fetchone()['n']

    def claim(self):
        """The waiting messages of the account whose first is due, under a new lease: {rows, chat, lease}; {} when some ended
        without a send (look again); None when nothing waits."""
        with self.store.connect() as c:
            unsent(c, c.execute(f'''UPDATE edge_bff.telegram_outbox SET status='expired', payload=NULL, lease_token=NULL, lease_expires_at=NULL
                WHERE bot=%s AND expires_at <= now() AND {OPEN} RETURNING owner_key, firing_id''', (self.bot,)).fetchall(), 'expired')
            first = c.execute(f'''SELECT owner_key FROM edge_bff.telegram_outbox WHERE bot=%s AND next_at <= now() AND {OPEN}
                ORDER BY next_at, outbox_id FOR UPDATE SKIP LOCKED LIMIT 1''', (self.bot,)).fetchone()
            if not first:
                return None
            owner, link = first['owner_key'], self.link(first['owner_key'], c)
            if not link or link['status'] != 'linked':
                why = 'blocked' if link else 'not_linked'
                unsent(c, c.execute(f'''UPDATE edge_bff.telegram_outbox SET status=%s, payload=NULL, lease_token=NULL, lease_expires_at=NULL
                    WHERE owner_key=%s AND bot=%s AND {OPEN} RETURNING owner_key, firing_id''', (why, owner, self.bot)).fetchall(), why)
                return {}
            lease = secrets.token_hex(16)
            rows = c.execute(f'''UPDATE edge_bff.telegram_outbox SET status='sending', lease_token=%s, attempts=attempts+1,
                    lease_expires_at=now() + make_interval(secs => %s)
                WHERE outbox_id IN (SELECT outbox_id FROM edge_bff.telegram_outbox WHERE owner_key=%s AND bot=%s AND {OPEN}
                    ORDER BY outbox_id LIMIT %s FOR UPDATE SKIP LOCKED) RETURNING outbox_id, owner_key, firing_id, payload, attempts''',
                             (lease, LEASE_SECONDS, owner, self.bot, TAKE)).fetchall()
        return {'rows': sorted(rows, key=lambda r: r['outbox_id']), 'chat': link['chat_id'], 'lease': lease}

    def finish(self, lease, status):
        with self.store.connect() as c:
            rows = c.execute('''UPDATE edge_bff.telegram_outbox SET status=%s, payload=NULL, lease_token=NULL, lease_expires_at=NULL,
                    sent_at=CASE WHEN %s='sent' THEN now() END WHERE lease_token=%s RETURNING owner_key, firing_id''',
                             (status, status, lease)).fetchall()
            if status != 'sent':
                unsent(c, rows, status)
            return len(rows)

    def again(self, lease, seconds, counted=True):
        with self.store.connect() as c:
            return c.execute('''UPDATE edge_bff.telegram_outbox SET status='pending', lease_token=NULL, lease_expires_at=NULL,
                    next_at=now() + make_interval(secs => %s), attempts=attempts - %s WHERE lease_token=%s''',
                             (seconds, 0 if counted else 1, lease)).rowcount


# ---- the bot -----------------------------------------------------------------------------------------------------------

class TelegramAlerts:
    def __init__(self, settings, store, transport=None, purpose=ALERTS):
        self.settings, self.transport, self.purpose = settings, transport, purpose
        self.token = settings.telegram_strategy_bot_token if purpose is SIGNALS else settings.telegram_alert_bot_token
        self.bot, self.secret = bot_of(self.token), webhook_secret(self.token)
        self.store = TelegramStore(store, self.bot, purpose.turns_on)
        self.username = None                                   # the bot's name, from getMe (run)
        self.client = None
        self.paused_until, self.tested = 0.0, {}
        self.stopping = asyncio.Event()

    @property
    def ready(self):
        return bool(self.bot)

    @property
    def origin(self):
        return (self.settings.origin or '').rstrip('/')

    async def call(self, method, body):
        """One Bot API call: (ok, result, code, retry_after). Never raises, never logs the address (it holds the token)."""
        if self.client is None:
            self.client = httpx.AsyncClient(timeout=SEND_TIMEOUT, transport=self.transport)
        try:
            r = await self.client.post(f'{API}/bot{self.token}/{method}', json=body)
            got = r.json()
        except (httpx.HTTPError, ValueError) as e:
            return False, type(e).__name__, None, None
        if not isinstance(got, dict):
            return False, 'not_json', r.status_code, None
        wait = (got.get('parameters') or {}).get('retry_after')
        return got.get('ok') is True, got.get('result') if got.get('ok') else str(got.get('description') or ''), \
            got.get('error_code') or r.status_code, wait if isinstance(wait, (int, float)) else None

    async def say(self, chat, text, button=None, link=None):
        body = {'chat_id': chat, 'text': text, 'parse_mode': 'HTML', 'link_preview_options': {'is_disabled': True}}
        if button and link and link.startswith('https://'):    # Telegram refuses a button to an address it cannot reach
            body['reply_markup'] = {'inline_keyboard': [[{'text': button, 'url': link}]]}
        return await self.call('sendMessage', body)

    # -- the sender --

    async def setup(self):
        """The bot's name, and its webhook on this site's address (repeated at every start: it changes nothing when set)."""
        ok, got, code, _ = await self.call('getMe', {})
        if not ok or not isinstance(got, dict) or not got.get('username'):
            logger.error(json.dumps({'event': 'telegram_bot_refused', 'step': 'getMe', 'code': code}))
            return False
        if self.origin.startswith('https://'):
            ok, _, code, _ = await self.call('setWebhook', {'url': self.origin + self.purpose.hook, 'secret_token': self.secret,
                                                            'allowed_updates': ['message', 'my_chat_member']})
            if not ok:
                logger.error(json.dumps({'event': 'telegram_bot_refused', 'step': 'setWebhook', 'code': code}))
                return False
        self.username = str(got['username'])
        logger.info(json.dumps({'event': 'telegram_bot_ready', 'bot': self.username, 'site': self.settings.site}))
        return True

    async def step(self):
        """Send one account's waiting alerts; False when nothing waits."""
        got = await asyncio.to_thread(self.store.claim)
        if not got:
            return got is not None
        rows, lease = got['rows'], got['lease']
        text, button, link = compose([r['payload'] for r in rows], self.origin)
        ok, why, code, wait = await self.say(got['chat'], text, button, link)
        attempt, done = max(r['attempts'] for r in rows), 'sent'
        if ok:
            await asyncio.to_thread(self.store.finish, lease, 'sent')
        elif code == 429:
            done, wait = 'waits', min(max(1, wait or 5), PAUSE_MAX_SECONDS)
            self.paused_until = time.monotonic() + wait          # the limit may be the whole bot's: nothing goes meanwhile
            await asyncio.to_thread(self.store.again, lease, wait, False)
        elif code == 403 or (code == 400 and 'chat not found' in str(why).lower()):
            done = 'blocked'
            await asyncio.to_thread(self.store.reachable, got['chat'], False)
            await asyncio.to_thread(self.store.finish, lease, 'blocked')
        elif code == 400 or attempt > len(BACKOFF_SECONDS) and not self.purpose.patient:
            done = 'failed'
            await asyncio.to_thread(self.store.finish, lease, 'failed')
        else:
            done = 'again'
            await asyncio.to_thread(self.store.again, lease, BACKOFF_SECONDS[min(attempt, len(BACKOFF_SECONDS)) - 1])
        logger.log(logging.INFO if ok else logging.WARNING, json.dumps(
            {'event': 'telegram_alert', 'result': done, 'alerts': len(rows), 'attempt': attempt, **({} if ok else {'code': code})}))
        return True

    def stop(self):
        self.stopping.set()

    async def _rest(self, seconds):
        try:
            await asyncio.wait_for(self.stopping.wait(), timeout=seconds)
        except asyncio.TimeoutError:
            pass

    async def run(self):
        while not self.stopping.is_set():
            try:
                if self.username is None and not await self.setup():
                    await self._rest(SETUP_RETRY_SECONDS)
                    continue
                pause = self.paused_until - time.monotonic()
                if pause > 0:
                    await self._rest(pause)
                    continue
                if await self.step():
                    continue
            except Exception as e:                              # noqa: BLE001 - logged by class only (no secret in it)
                logger.warning(json.dumps({'event': 'telegram_loop_failed', 'error': type(e).__name__}))
            await self._rest(POLL_SECONDS)

    async def aclose(self):
        if self.client is not None:
            await self.client.aclose()
            self.client = None

    # -- the webhook --

    def on_update(self, u):
        """One update of Telegram: the reply to give in the webhook's answer (a sendMessage), or None. Private chats only."""
        if not isinstance(u, dict):
            return None
        private = lambda m: isinstance(m, dict) and isinstance(m.get('chat'), dict) and m['chat'].get('type') == 'private' \
            and isinstance(m['chat'].get('id'), int) and not isinstance(m['chat']['id'], bool) and m['chat']['id'] > 0
        member, m = u.get('my_chat_member'), u.get('message')
        if private(member):
            status = (member.get('new_chat_member') or {}).get('status')
            if status in ('kicked', 'member'):                  # blocked, or unblocked
                self.store.reachable(member['chat']['id'], status == 'member')
            return None
        if not private(m) or not isinstance(m.get('text'), str):
            return None
        chat, text = m['chat'], m['text'].strip()
        words = lambda *keys: ' '.join(str(chat[k]) for k in keys if chat.get(k)).strip()
        start = START.fullmatch(text)
        if start:
            owner = self.store.use_code(start.group(1), chat['id'], words('first_name', 'last_name')[:130], (words('username') or None)) if start.group(1) else None
            here = owner or self.store.owner_of(chat['id'])      # Start pressed again, or an update Telegram sends twice
            if here and not owner:
                self.store.reachable(chat['id'], True)
            answer = linked_words(self.store.account(here), self.purpose.what) if here else EXPIRED if start.group(1) else self.purpose.how
            if owner:
                logger.info(json.dumps({'event': 'telegram_linked', 'site': self.settings.site}))
        elif STOP.fullmatch(text):
            answer = STOPPED if self.store.unlink(chat=chat['id']) else NOT_LINKED
        else:
            answer = self.purpose.one_way if self.store.owner_of(chat['id']) else self.purpose.how
        return {'method': 'sendMessage', 'chat_id': chat['id'], 'text': answer, 'parse_mode': 'HTML',
                'link_preview_options': {'is_disabled': True}}

    # -- the routes --

    def state(self, owner):
        """What the pages show: whether this site has the channel, and the account's link (never the chat's id)."""
        link = self.store.link(owner) if self.ready else None
        return {'available': self.ready, 'link': jsonable_encoder({k: link[k] for k in ('name', 'username', 'status', 'linked_at')}) if link else None}

    def linked(self, owner):
        """The account's link, or the refusal that says there is none."""
        link = self.store.link(owner) if self.ready else None
        if not link:
            raise refusal('TELEGRAM_NOT_LINKED', 409)
        return link

    async def new_link(self, owner):
        """A one-time link that makes a chat the account's: {url, expires_at}."""
        if not self.username:
            raise refusal('TELEGRAM_NOT_READY', 503, {'Retry-After': '60'})
        code, until = await asyncio.to_thread(self.store.new_code, owner)
        return {'url': f'https://t.me/{self.username}?start={code}', 'expires_at': until.isoformat()}

    async def send_test(self, owner, purpose=None, bot='the EDGE Alerts bot'):
        """A test message to the account's chat, or the refusal that says why not. `purpose`: whose words it carries, when not this bot's own."""
        link = await asyncio.to_thread(self.linked, owner)
        now = time.monotonic()
        if now - self.tested.get(owner, -1e9) < TEST_GAP_SECONDS:
            raise refusal('RATE_LIMITED', 429, {'Retry-After': str(TEST_GAP_SECONDS)})
        self.tested = {k: v for k, v in self.tested.items() if now - v < TEST_GAP_SECONDS} | {owner: now}
        line, button, path = (purpose or self.purpose).test
        ok, why, code, _ = await self.say(link['chat_id'], f'<b>Test from EDGE</b>\n{line}', button, self.origin + path)
        if ok:
            await asyncio.to_thread(self.store.reachable, link['chat_id'], True)
            return {'sent': True}
        if code == 403 or (code == 400 and 'chat not found' in str(why).lower()):
            await asyncio.to_thread(self.store.reachable, link['chat_id'], False)
            raise refusal('TELEGRAM_BLOCKED', 409, bot=bot)
        raise refusal('TELEGRAM_NOT_SENT', 503, {'Retry-After': '60'})

    def routes(self, app, reader, writer):
        """The alert bot's routes (the strategy signals' stand with their page's: app/strategy.py)."""
        @app.get('/api/v1/alerts/telegram')
        async def telegram(p: Principal = Depends(reader)):
            return JSONResponse(await asyncio.to_thread(self.state, p.owner_key))

        @app.post('/api/v1/alerts/telegram/link')
        async def telegram_link(p: Principal = Depends(writer)):
            return JSONResponse(await self.new_link(p.owner_key))

        @app.post('/api/v1/alerts/telegram/test')
        async def telegram_test(p: Principal = Depends(writer)):
            return JSONResponse(await self.send_test(p.owner_key))

        @app.delete('/api/v1/alerts/telegram')
        async def telegram_unlink(p: Principal = Depends(writer)):
            await asyncio.to_thread(self.store.unlink, p.owner_key)
            return JSONResponse(await asyncio.to_thread(self.state, p.owner_key))

        self.hook(app)

    def hook(self, app):
        """The bot's webhook: every update of its chats."""
        from .hooks import signed                               # hooks reads this module's verifier

        @app.post(self.purpose.hook)
        async def telegram_hook(raw: bytes = Depends(signed(self.purpose.hook, self.secret))):
            try:
                update = json.loads(raw)
            except (ValueError, RecursionError):
                return JSONResponse({})
            return JSONResponse(await asyncio.to_thread(self.on_update, update) or {})
