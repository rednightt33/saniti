"""The AI Trader tab of the Strategy Monitor (EXEC-AI-TRADER stage 3; the user 2026-12-28: "Both saja"). The private ai-trader-engine (apps/ai-gateway, app/engine; AI_TRADER_ENGINE_URL,
AI_TRADER_ENGINE_KEY) keeps the AI traders' paper accounts, follows their trades and calls them; edge-bff shows what it says, hands on the owner's pause, and tells Telegram. It keeps nothing of its
own and computes no figure. No order leaves EDGE.

Routes (the tab strategy_monitor, at the lab stage: the admin on the beta; the write with the CSRF header):
  GET  /api/strategy/v1/ai         every AI trader: its account, trades, decisions with their reasons, what it waits for, its strategies and tests; asked by an open tab every few seconds (304 while nothing
                                   changed)
  GET  /api/strategy/v1/ai/bars    ?ticker=&tf=5m|1h: a coin's candles for the tab's chart, and BTC's beside the accounts
  POST /api/strategy/v1/ai/pause   {trader, paused}: it is not called and opens nothing; open trades keep their stop and target
  POST /api/strategy/v1/ai/limit   {trader, calls_per_day}: the most calls in a day (WIB) for its own reasons
  POST /api/strategy/v1/ai/call    {trader, message?}: call it now; with at (UTC seconds) then, and with days (1 Monday to 7 Sunday, WIB) again at that time
  GET  /api/strategy/v1/ai/talk    ?trader=&talk=: the talks with one AI and what was said in one (0: the list alone; left out: the newest); asked every few seconds while it is open (304 while nothing is new)
  GET  /api/strategy/v1/ai/replay  ?trader=&name=&version=: the statistics of a strategy as EDGE counts them, beside those of its AI
  GET  /api/strategy/v1/ai/entry   ?trader=&trade=: what the very way a trade went in made before, how its AI weighed it, and what it wrote of it once it had ended
  POST /api/strategy/v1/ai/say     {trader, message, talk?, about?}: the owner's words in a talk, in a new one without its number; about: the strategy, test or trade they have open
  POST /api/strategy/v1/ai/uncall  {trader, id}: take a planned call back
  POST /api/strategy/v1/ai/theme   {trader, name, words, retire}: what it begins from, read at its next call; retire: its strategies and alarms are put away
Errors as /api/strategy/v1: 503 AI_TRADER_NOT_READY while the engine does not answer (or is not set up on this server)."""
import asyncio
import gzip
import hashlib
import json
import logging
import time
from decimal import Decimal
from typing import Literal

import httpx
from fastapi import Depends, Query, Request, Response

from .backtest import accepts_gzip
from .layouts import LayoutError, invalid
from .principal import LIVE, Principal, beta_only
from .strategy import BASE, TAB, VIEW, money, signed

logger = logging.getLogger('edge_bff.ai_trader')
KEY_HEADER = 'x-ai-engine-key'
CHANGES = {'pause': ('paused',), 'limit': ('calls_per_day',), 'call': ('message', 'at', 'days'), 'uncall': ('id',), 'theme': ('name', 'words', 'retire'), 'say': ('message', 'talk', 'about')}
BARS_SECONDS, MOST_BARS = 20, 40            # a chart's candles serve everybody who asks this long; so many are kept
KEEP_SECONDS, LOOK_SECONDS = 3, 15          # an answer serves everybody who asks this long; the messages are looked for this often
TELL_WITHIN = 24 * 3600                     # what happened longer ago is not told any more. Counted from its candle, and a stop may be found hours later, when the engine or the prices were away; each is sent once
SILENT_SECONDS = 900                        # an engine that has not looked at a trader, or has not answered, for this long stands still
WHY_MOST = 1500                             # characters of a reason in a message; the whole of it is on the page
ENDS = {'stop': 'the stop', 'target': 'the target', 'ai': 'closed by the AI', 'gap': 'opened past the stop', 'time': 'its time was over'}


def packed(content, same=None):
    """(gzip bytes, etag) of an answer. `same`: what it says without what moves by itself, a clock"""
    return gzip.compress(content, 5), '"' + hashlib.sha256(content if same is None else same).hexdigest()[:32] + '"'


def sent(request, gz, etag):
    """to a page that asks again and again: nothing but "the same" while it has not changed, for every byte that leaves Railway is paid"""
    headers = {'Vary': 'Accept-Encoding', 'Cache-Control': 'private, no-cache', 'ETag': etag}
    if request.headers.get('if-none-match') == etag:
        return Response(status_code=304, headers=headers)
    if accepts_gzip(request):
        return Response(gz, media_type='application/json', headers={**headers, 'Content-Encoding': 'gzip'})
    return Response(gzip.decompress(gz), media_type='application/json', headers=headers)


def not_ready(message='The AI Trader engine does not answer right now. The page asks again by itself.'):
    return LayoutError(503, {'code': 'AI_TRADER_NOT_READY', 'message': message}, {'Retry-After': '5'})


def coin(ticker):
    return ticker.split(':')[-1]


def price(v):
    return f'{v:,.2f}' if v >= 1000 else format(Decimal(f'{v:.6g}'), 'f')


def wib(t):
    return time.strftime('%H:%M', time.gmtime(t + 7 * 3600)) + ' WIB'


def stopped(since):
    return {'ticker': '', 'name': 'AI Trader: the engine stopped', 'text': f'Nothing is followed since {wib(since)}. Stops and targets are caught up when it is back.'}


def cut(text, most=WHY_MOST):
    """a reason as a message carries it: whole, or up to the last sentence that fits"""
    text = ' '.join(text.split())
    if len(text) <= most:
        return text
    head = text[:most - 1]
    end = max(head.rfind(x) for x in ('. ', '? ', '! ', '; '))
    return (head[:end + 1] if end > most // 2 else head[:max(head.rfind(' '), most // 2)]) + ' …'


def why(x, *wanted):
    """{'more': [[heading, words]]} of a trade's reasons, {} where it has none (an engine from before it told them)"""
    said = x.get('why') or {}
    more = [[head, '\n'.join(said[k]) if isinstance(said[k], list) else cut(said[k])] for head, k in wanted if said.get(k)]
    return {'more': more} if more else {}


def messages(state, now):
    """[(id, message)] of what happened lately: a trade that began or ended, prices or an engine that stopped, and a call Claude did not take. The outbox sends each id once."""
    out, late = [], {}
    for t in state['traders']:
        who = t['trader']
        for x in t['open']:
            if x['status'] == 'open' and now - x['entry_at'] < TELL_WITHIN:
                out.append((f'ai:{who}:in:{x["trade_id"]}', {'ticker': coin(x['ticker']), 'name': f'AI Trader {who}: {"bought" if x["side"] == "long" else "sold short"} (paper)',
                            'text': f'In at {price(x["entry"])}, stop {price(x["stop"])}, target {price(x["target"]) if x["target"] else "none"}. {money(x["risk_usd"])} at risk, {x["leverage"]:.1f}x. {x["strategy"]}.', **why(x, ('Why', 'opened'), ('Confirmed by', 'confirmed_by'))}))
        for x in t['closed']:
            if now - x['ended_at'] < TELL_WITHIN:
                out.append((f'ai:{who}:out:{x["trade_id"]}', {'ticker': coin(x['ticker']), 'name': f'AI Trader {who}: {"profit" if x["result_usd"] > 0 else "loss"} (paper)',
                            'text': f'{x["side"].capitalize()}, {price(x["entry"])} to {price(x["exit"])}, {ENDS[x["ended_by"]]}: {money(x["result_usd"])} ({signed(x["result_r"])} R).',
                                    **why(x, ('Why the AI closed it', 'closed') if x['ended_by'] == 'ai' else ('Why it was opened', 'opened'))}))
        # what leaves an open trade without its stop is told at once, whatever the reason; each time it begins, once
        if t['prices_late']:
            for x in t['prices_late']['tickers'] or ['']:
                late[x] = min(t['prices_late']['since'], late.get(x, now))
        elif t['read_at'] and now - t['read_at'] > SILENT_SECONDS:
            out.append((f'ai:{who}:still:{t["read_at"] // 3600}', stopped(t['read_at'])))
        shut = t.get('unopened')                                # it was called and never opened its account: told at once, and once until it is heard of again
        if shut:
            out.append((f'ai:{who}:unopened:{shut["last"] or 0}', {'ticker': '', 'name': f'AI Trader {who} did not open its account',
                        'text': f'It was called at {wib(shut["since"])} and has not opened its account on EDGE since. Look whether its own connector is on at claude.ai. Open trades keep their stop and target.'}))
        if t['trouble'] and t.get('silent', 0) > 1:            # its session does not reach EDGE, or stops half way: once a day while it lasts
            out.append((f'ai:{who}:silent:{int(now // 86400)}', {'ticker': '', 'name': f'AI Trader {who} gives no answer', 'text': f'{t["trouble"][0].upper()}{t["trouble"][1:]}. Open trades keep their stop and target.'}))
        elif t['trouble'] and t['hold_until'] and t['hold_until'] > now:
            out.append((f'ai:{who}:trouble:{t["trouble"]}:{int(now // 86400)}', {'ticker': '', 'name': f'AI Trader {who} cannot be called', 'text': f'{t["trouble"][0].upper()}{t["trouble"][1:]}. Open trades keep their stop and target.'}))
    # prices that stopped are one message, however many AI traders hold or wait for the coin (2026-12-29: seven came for one)
    if late:
        since = min(late.values())
        named = ', '.join(sorted(coin(x) for x in late if x))
        out.append((f'ai:all:prices:{since // 3600}:{named.replace(", ", "+")[:60]}', {'ticker': '', 'name': 'AI Trader: prices stopped', 'text': f'No new prices of {named or "any coin"} since {wib(since)}. '
                    'Stops and targets are not followed until they are back; then every candle missed is read.'}))
    return out


class AiTrader:
    def __init__(self, settings, store=None, telegram=None, owner=lambda: None, transport=None, clock=time.time):
        """`telegram`: the bot that carries the messages (the signals' own, or the alert bot), None without one"""
        self.settings, self.store, self.owner, self.transport, self.clock = settings, store, owner, transport, clock
        self.telegram = telegram if telegram and telegram.ready else None
        self.kept, self.at, self.failing, self.since, self.stopping = None, 0.0, 0, None, None
        self.asking, self.charts = asyncio.Lock(), {}

    @property
    def ready(self):
        return bool(self.settings.ai_trader_engine_url)

    def ask(self, method, path, body=None):
        with httpx.Client(transport=self.transport, timeout=10) as h:
            return h.request(method, self.settings.ai_trader_engine_url + path, json=body, headers={KEY_HEADER: self.settings.ai_trader_engine_key})

    async def state(self):
        """(gzip bytes, etag, the state) of the engine's answer, at most KEEP_SECONDS old"""
        if not self.ready:
            raise not_ready('The AI Trader is not set up on this server yet.')
        async with self.asking:
            if self.kept and self.clock() - self.at < KEEP_SECONDS:
                return self.kept
            try:
                r = await asyncio.to_thread(self.ask, 'GET', '/v1/state')
                r.raise_for_status()
                value = r.json()
                assert isinstance(value['traders'], list)
            except (httpx.HTTPError, ValueError, KeyError, AssertionError, TypeError) as e:
                self.failing += 1
                self.since = self.since or self.clock()
                if self.failing in (1, 20) or self.failing % 1000 == 0:
                    logger.warning(json.dumps({'event': 'ai_trader_state_failed', 'error': type(e).__name__, 'in_a_row': self.failing}))
                raise not_ready() from e
            self.failing, self.since = 0, None
            # the engine's clock moves with every answer: it is not part of what changed
            same = json.dumps({**value, 'now': 0, 'coins_at': 0, 'traders': [{**t, 'read_at': (t['read_at'] or 0) // 60} for t in value['traders']]}, separators=(',', ':'), sort_keys=True).encode()
            self.kept, self.at = (*packed(r.content, same), value), self.clock()
            return self.kept

    async def bars(self, ticker, tf):
        """(gzip bytes, etag) of a coin's candles"""
        if not self.ready:
            raise not_ready('The AI Trader is not set up on this server yet.')
        held, now = self.charts.get((ticker, tf)), self.clock()
        if held and now - held[2] < BARS_SECONDS:
            return held[:2]
        try:
            r = await asyncio.to_thread(self.ask, 'GET', f'/v1/bars?ticker={ticker}&tf={tf}')
        except httpx.HTTPError as e:
            raise not_ready('The candles could not be read right now. Try again in a few seconds.') from e
        if r.status_code == 404:
            raise LayoutError(404, {'code': 'NO_CANDLES', 'message': 'No candles are held for this coin.'})
        if r.status_code != 200:
            raise not_ready('The candles could not be read right now. Try again in a few seconds.')
        got = packed(r.content)
        self.charts.pop((ticker, tf), None)
        self.charts[(ticker, tf)] = (*got, now)
        while len(self.charts) > MOST_BARS:
            self.charts.pop(next(iter(self.charts)))
        return got

    # -- the messages --

    def start_loop(self):
        """whether the messages are looked for here: with an engine, a bot, and where the tab is served"""
        return self.ready and self.telegram is not None and not (self.settings.site == LIVE and beta_only(VIEW))

    def tell(self, state):
        """`state`: the engine's, None while it does not answer"""
        owner, now = self.owner(), self.clock()
        said = messages(state, now) if state else [(f'ai:engine:lost:{int(self.since // 3600)}', stopped(self.since))] if self.since and now - self.since > SILENT_SECONDS else []
        if not owner or not said:
            return
        with self.store.connect() as c:
            for key, note in said:
                got = self.telegram.store.enqueue(c, owner, key, {**note, 'open': {'words': 'Open Strategy Monitor', 'path': '/' + TAB}})
                if got != 'sent':
                    return                                      # nobody is linked: the page says so already (the Strategy Monitor's own bell)

    async def run(self):
        self.stopping = asyncio.Event()
        said = None
        while not self.stopping.is_set():
            try:
                try:
                    _, _, state = await self.state()
                except LayoutError:
                    state = None                                # logged by state()
                await asyncio.to_thread(self.tell, state)
                said = None
            except Exception as e:                              # noqa: BLE001 - logged by class; the loop goes on
                if said != type(e).__name__:
                    said = type(e).__name__
                    logger.warning(json.dumps({'event': 'ai_trader_tell_failed', 'error': said}))
            try:
                await asyncio.wait_for(self.stopping.wait(), timeout=LOOK_SECONDS)
            except asyncio.TimeoutError:
                pass

    def stop(self):
        if self.stopping:
            self.stopping.set()

    # -- the answers --

    def routes(self, app, auth):
        reader, writer = auth.need(VIEW), auth.need(VIEW, write=True)

        @app.get(BASE + '/ai')
        async def ai_state(request: Request, p: Principal = Depends(reader)):
            gz, etag, _ = await self.state()
            return sent(request, gz, etag)

        @app.get(BASE + '/ai/bars')
        async def ai_bars(request: Request, ticker: str = Query(pattern=r'^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$'), tf: Literal['5m', '1h'] = '5m', p: Principal = Depends(reader)):
            return sent(request, *await self.bars(ticker, tf))

        async def read(path):
            """what the engine says to a question of the page, as it says it"""
            if not self.ready:
                raise not_ready('The AI Trader is not set up on this server yet.')
            try:
                r = await asyncio.to_thread(self.ask, 'GET', path)
                return r.status_code, r.content, r.json()
            except (httpx.HTTPError, ValueError) as e:
                raise not_ready() from e

        @app.get(BASE + '/ai/replay')
        async def ai_replay(request: Request, trader: str = Query(pattern=r'^[a-z][a-z0-9-]{1,30}$'), name: str = Query(pattern=r'^[a-z][a-z0-9_]{2,39}$'), version: int = Query(ge=1, le=999_999), p: Principal = Depends(reader)):
            status, content, _ = await read(f'/v1/replay?trader={trader}&name={name}&version={version}')
            if status in (404, 422):
                raise LayoutError(404, {'code': 'NO_STRATEGY', 'message': 'There is no such strategy.'})
            if status != 200:
                raise not_ready()
            return sent(request, *packed(content))

        @app.get(BASE + '/ai/entry')
        async def ai_entry(request: Request, trader: str = Query(pattern=r'^[a-z][a-z0-9-]{1,30}$'), trade: int = Query(ge=1, le=10**12), p: Principal = Depends(reader)):
            status, content, _ = await read(f'/v1/entry?trader={trader}&trade={trade}')
            if status in (404, 422):
                raise LayoutError(404, {'code': 'NO_TRADE', 'message': 'There is no such trade.'})
            if status != 200:
                raise not_ready()
            return sent(request, *packed(content))

        @app.get(BASE + '/ai/talk')
        async def ai_talk(request: Request, trader: str = Query(pattern=r'^[a-z][a-z0-9-]{1,30}$'), talk: int | None = Query(None, ge=0, le=10**12), p: Principal = Depends(reader)):
            status, content, said = await read(f'/v1/talk?trader={trader}' + ('' if talk is None else f'&talk={talk}'))
            if status != 200:
                raise invalid('trader', 'There is no such AI trader.') if status == 422 else not_ready()
            return sent(request, *packed(content, json.dumps({**said, 'now': 0}, sort_keys=True).encode()))

        def change(name, fields):
            """one thing the owner does to one AI: the engine judges it, its refusal is shown as it says it"""
            async def run(request: Request, p: Principal = Depends(writer)):
                try:
                    b = await request.json()
                except ValueError as e:
                    raise invalid('body', 'The body is a JSON object.') from e
                if not isinstance(b, dict) or not isinstance(b.get('trader'), str) or len(b['trader']) > 31 or not set(b) <= {'trader', *fields}:
                    raise invalid('trader', f'Send the trader\'s name and {", ".join(fields)}.')
                if not self.ready:
                    raise not_ready('The AI Trader is not set up on this server yet.')
                away = not_ready('The AI Trader engine does not answer right now, so nothing was changed. Try again in a few seconds.')
                try:
                    r = await asyncio.to_thread(self.ask, 'POST', f'/v1/{name}', b)
                    said = r.json()
                except (httpx.HTTPError, ValueError) as e:
                    raise away from e
                if r.status_code in (404, 409, 422) and isinstance(said.get('error'), dict):
                    raise LayoutError(r.status_code, {'code': str(said['error'].get('code') or 'INVALID_INPUT')[:40], 'message': str(said['error'].get('message') or 'That is not possible now.')[:300]})
                if r.status_code != 200:
                    raise away
                self.kept = None                                # shows at once
                return said
            app.post(f'{BASE}/ai/{name}')(run)
        for name, fields in CHANGES.items():
            change(name, fields)
