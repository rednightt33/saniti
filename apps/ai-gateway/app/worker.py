"""asset-indicator-worker, asked over the private network. What exists (coins, timeframes, indicators and their outputs) is read from it at run time, so a new coin or indicator is known here
without a change."""
import re
import time

import httpx

from .reading import seconds_of

FRAME = re.compile(r'(\d+[mhDW]): ')
KEY_HEADER, CATALOG_S, PAST_S = 'x-indicator-worker-key', 600, 600     # a past waits for those asked for before it, each some seconds


class Unavailable(Exception):
    """The worker does not answer, or has nothing to give: the words are for the AI. `soon`: only for now, while it starts, is busy or away"""
    def __init__(self, words, soon=False):
        super().__init__(words)
        self.soon = soon



ONE_QUESTION = 200                                         # alarms in one /v1/check, the most the service takes (asset-indicator-worker src/server.ts)


class Worker:
    def __init__(self, url, key, transport=None, clock=time.monotonic, seconds=60, longest=None):
        self.http = httpx.AsyncClient(base_url=url, headers={KEY_HEADER: key}, timeout=httpx.Timeout(seconds, connect=5), transport=transport, trust_env=False)
        self.clock, self.held, self.held_at = clock, None, 0
        self.longest = longest                             # the timeframes above it are not told of: what is checked against the catalog, which is all an AI asks for, then refuses them

    @staticmethod
    def _read(r):
        """an answer, or why there is none, in words for the AI"""
        if r.status_code in (404, 422, 503):               # 503: too many ask for a past at once
            try:
                e = r.json()['error']
            except (ValueError, LookupError, TypeError):
                e = {}
            raise Unavailable(str(e.get('message', 'Not found.')), e.get('code') in ('STARTING', 'BUSY'))
        if r.status_code != 200:
            raise Unavailable(f'The indicator service failed (status {r.status_code}). Try again in a minute.')
        return r

    @classmethod
    def _json(cls, r):
        """what cannot be read is no answer: it once ended the look of every trader before a stop was followed (audit 2026-12-30)"""
        try:
            return cls._read(r).json()
        except ValueError as e:
            raise Unavailable('The indicator service gave an answer that cannot be read. Try again in a minute.') from e

    async def _get(self, path, **q):
        try:
            r = await self.http.get(path, params={k: v for k, v in q.items() if v is not None})
        except httpx.HTTPError as e:
            raise Unavailable('The indicator service does not answer. Nothing can be read now: decide nothing on old figures.') from e
        return self._read(r)

    async def _post(self, path, body, seconds=None):
        try:
            r = await self.http.post(path, json=body, **({} if seconds is None else {'timeout': httpx.Timeout(seconds, connect=5)}))
        except httpx.HTTPError as e:
            raise Unavailable('The indicator service does not answer. Try again in a minute.', True) from e
        return self._json(r)

    async def check(self, alarms):
        """{alarm id: {coins: [{ticker, waits, closes: [{at, met, was, each, now}]}], error?}}: the newest close of each coin that can be judged, and those since the alarm's `after`; waits: a later one is on its way"""
        return {a['id']: a for i in range(0, len(alarms), ONE_QUESTION) for a in (await self._post('/v1/check', {'alarms': alarms[i:i + ONE_QUESTION]}))['alarms']}

    async def rehearse(self, alarm, quiet_seconds):
        """how often it would have rung in the candles held; it reads weeks of every coin, one after another"""
        return await self._post('/v1/rehearse', {'alarm': alarm, 'quiet_seconds': quiet_seconds}, 90)

    async def became(self, tickers, timeframe):
        """[{ticker, at, waits, became: [{indicator, output, source, value, sd, pct}]}]: what became very unusual at the newest close of each of these coins; waits: its contract is not there yet"""
        return self._json(await self._get('/v1/became', tickers=','.join(tickers), tf=timeframe))['coins']

    async def replay(self, ticker, timeframe, rules, cost_pct, least_reward, grid=None):
        """[{id, since, until, trades: [[when, percent]], grid} or {id, error}]: what entry rules would have made on every candle there is of a coin. It waits for the pasts asked for before it"""
        return (await self._post('/v1/replay', {'ticker': ticker, 'timeframe': timeframe, 'rules': rules, 'cost_pct': cost_pct, 'least_reward': least_reward, **({'grid': grid} if grid else {})}, PAST_S))['rules']

    async def catalog(self):
        if self.held is None or self.clock() - self.held_at > CATALOG_S:
            held = self._json(await self._get('/v1/catalog'))
            self.held, self.held_at = {**held, 'timeframes': [tf for tf in held['timeframes'] if self.given(tf)]}, self.clock()
        return self.held

    def given(self, tf):
        return self.longest is None or seconds_of(tf) <= seconds_of(self.longest)

    async def coins(self):
        return [c['ticker'] for c in self._json(await self._get('/health'))['coins']]

    async def past(self, tickers, timeframe):
        """{coin: its frame: past, how many candles a past gives, first, when the first of them opened, and reach {from, begins}, from when its price and its contract are both there, with the older files}"""
        return {c['ticker']: f for c in self._json(await self._get('/health'))['coins'] if c['ticker'] in tickers for f in c.get('frames', []) if f['tf'] == timeframe and 'past' in f}

    async def map_text(self):
        text = (await self._get('/v1/map', **{'as': 'text'})).text     # a line a timeframe under each coin, which begins with it
        return '\n'.join(x for x in text.split('\n') if not (tf := FRAME.match(x)) or self.given(tf[1]))

    async def sheet_text(self, ticker, timeframes):
        return (await self._get('/v1/sheet', ticker=ticker, tf=','.join(timeframes), **{'as': 'text'})).text

    async def sheet(self, ticker, timeframes):
        return self._json(await self._get('/v1/sheet', ticker=ticker, tf=','.join(timeframes)))

    async def price(self, ticker):
        """the price of this moment, read anew; that of a sheet is as old as the candle or the contract's figure that came last"""
        return self._json(await self._get('/v1/price', ticker=ticker))['price']

    async def history(self, ticker, timeframe, keys, candles=None):
        """`candles`: the newest alone"""
        return self._json(await self._get('/v1/history', ticker=ticker, tf=timeframe, keys=','.join(keys), candles=candles))

    async def past_csv(self, ticker, timeframe, keys, since=None, until=None):
        """the published past of a coin, from and to a day where they are named (since `count`: from where a count of a rule begins to read it), one row a candle -> an open answer whose CSV is on its way, compressed: its reader closes it"""
        days = {k: v for k, v in (('since', since), ('until', until)) if v}
        ask = self.http.build_request('GET', '/v1/past', params={'ticker': ticker, 'tf': timeframe, 'keys': ','.join(keys), **days}, timeout=httpx.Timeout(PAST_S, connect=5))
        try:
            r = await self.http.send(ask, stream=True)
            if r.status_code != 200:
                await r.aread()
                await r.aclose()
        except httpx.HTTPError as e:
            raise Unavailable('The indicator service does not answer. Try again in a minute.') from e
        return self._read(r)

    async def then(self, ticker, at, timeframes):
        """every reading of a coin as it stood at a moment of the past"""
        return self._json(await self._get('/v1/then', ticker=ticker, at=int(at), tf=','.join(timeframes)))

    async def unusual(self, timeframe):
        """{timeframe, days, marks: [{indicator, output, compare, op, level, per_day, now}]}: what can stand outside its own habit, how often it begins on a day (none: being counted) and the coins it is so for"""
        return self._json(await self._get('/v1/unusual', tf=timeframe))

    async def map(self):
        return self._json(await self._get('/v1/map'))['coins']

    async def close(self):
        await self.http.aclose()
