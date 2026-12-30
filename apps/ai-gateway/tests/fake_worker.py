"""asset-indicator-worker's answers in the form its own tests hold (apps/asset-indicator-worker/tests/service.test.ts), with made-up figures."""
import gzip
import json
import time

import httpx

T = 1_798_400_100
OUTS = {'atr': [{'k': 'atr', 'label': 'ATR', 'kind': 'figure', 'note': ''}], 'rsi': [{'k': 'rsi', 'label': 'RSI', 'kind': 'figure', 'note': ''}], 'sma': [{'k': 'sma', 'label': 'SMA', 'kind': 'line', 'note': ''}],
        'macd': [{'k': 'macd', 'label': 'MACD', 'kind': 'figure', 'note': ''}, {'k': 'signal', 'label': 'Signal', 'kind': 'figure', 'note': ''}],
        'supertrend': [{'k': 'direction', 'label': 'Direction', 'kind': 'state', 'note': '1 up trend, -1 down trend'}], 'dv_bubbles': [], 'dv_ls_top': [{'k': 'top', 'label': 'Top traders\' positions, long (%), a day late', 'kind': 'figure', 'note': '', 'late': True}],
        'dv_cvd_futures': [{'k': 'cvd', 'label': 'CVD, futures (coins)', 'kind': 'running', 'note': ''}, {'k': 'delta', 'label': 'Taker buy minus sell, futures (coins)', 'kind': 'figure', 'note': ''}],
        'dv_liquidations': [{'k': 'short', 'label': 'Shorts liquidated (USDT)', 'kind': 'figure', 'note': ''}, {'k': 'bar_l', 'label': 'Unusually many longs liquidated', 'kind': 'flag', 'note': ''}]}
NAMES = {'dv_cvd_futures': 'CVD Futures', 'dv_liquidations': 'Liquidations', 'dv_bubbles': 'Absorption Bubbles'}
MEANS = {k: {'what': f'What {v} is.', 'high': 'much', 'low': 'little', 'data': d} for (k, v), d in zip(NAMES.items(), (['futures taker flow'], ['liquidations'], ['futures taker flow', 'price']))}
CATALOG = {'timeframes': ['5m', '15m', '1h', '4h', '1D'],
           'indicators': [{'id': k, 'key': k, 'name': NAMES.get(k, k.upper()), 'group': 'Contract' if k in NAMES else 'Momentum', 'about': f'What {k} measures.', 'params': {'length': 14}, 'outs': v, 'window': {'avg': 20, 'len': 300 if k == 'dv_liquidations' else 100},
                           'line': {'k': 'delta', 'by': 'sd', 'at': 2} if k == 'dv_cvd_futures' else None, 'means': MEANS.get(k)} for k, v in OUTS.items()]}
CATALOG['marks'] = [{'indicator': 'dv_liquidations', 'output': 'bar_l', 'compare': 'value', 'op': 'above', 'level': .5}, {'indicator': 'dv_cvd_futures', 'output': 'delta', 'compare': 'sd', 'op': 'above', 'level': 2},
                    {'indicator': 'rsi', 'output': 'rsi', 'compare': 'value', 'op': 'above', 'level': 70}]
PAST = {'days': 93, 'calls': 130, 'per_day': 1.4, 'coins': [{'ticker': 'CRYPTO:HYPE', 'rings': 90}, {'ticker': 'CRYPTO:BTC', 'rings': 45}], 'without': [], 'now': ['CRYPTO:HYPE']}


async def parts(body):
    for i in range(0, len(body), 40):
        yield body[i:i + 40]


class FakeWorker:
    def __init__(self):
        self.fresh, self.down, self.long, self.price, self.asked = True, False, False, 100.0, []
        self.past, self.busy, self.lines, self.now = PAST, False, {}, (True, 1)
        self.at = None                                      # the close /v1/check answers for; none: the last full hour
        self.transport, self.reach = httpx.MockTransport(self.answer), None

    def answer(self, r):
        self.asked.append((r.url.path, dict(r.url.params)))
        if self.down:
            raise httpx.ConnectError('gone', request=r)
        assert r.headers['x-indicator-worker-key'] == 'w' * 32
        q, path = r.url.params, r.url.path
        if path == '/health':
            return httpx.Response(200, json={'coins': [{'ticker': 'CRYPTO:BTC', 'frames': [{'tf': '1h', 'past': 2160, 'first': 1790600400, **({'reach': self.reach} if self.reach else {})}]}, {'ticker': 'CRYPTO:HYPE'}]})
        if path == '/v1/catalog':
            return httpx.Response(200, json=CATALOG)
        if path == '/v1/rehearse' and r.method == 'POST':
            self.rehearsed = json.loads(r.content)
            return httpx.Response(200, json=self.past)
        if path == '/v1/check':                             # what is read now, and whether it is so (self.now)
            return httpx.Response(200, json={'alarms': [{'id': a['id'], 'coins': [{'ticker': t, 'waits': False, 'closes': [{'at': self.at or int(time.time()) // 3600 * 3600, 'met': self.now[0], 'was': False, 'each': [self.now[0]], 'now': [self.now[1]]}]} for t in a['tickers']]} for a in json.loads(r.content)['alarms']]})
        if path == '/v1/unusual':
            return httpx.Response(200, json={'timeframe': q['tf'], 'days': self.past['days'], 'marks': [{'indicator': 'dv_liquidations', 'output': 'bar_l', 'compare': 'value', 'op': 'crosses_above', 'level': .5, 'per_day': 15.4, 'now': ['CRYPTO:HYPE']},
                                                                                                       {'indicator': 'rsi', 'output': 'rsi', 'compare': 'value', 'op': 'crosses_below', 'level': 30, 'per_day': None, 'now': []}]})
        if path == '/v1/map':
            return httpx.Response(200, text='# All coins\n## BTC: 100\n4h: nothing unusual\n1D: Open interest p99.2')
        if q.get('ticker') not in ('CRYPTO:BTC', 'CRYPTO:HYPE'):
            return httpx.Response(404, json={'error': {'code': 'NO_SHEET', 'message': f'{q.get("ticker")} has no sheet. Held: CRYPTO:BTC, CRYPTO:HYPE.'}})
        if path == '/v1/sheet':
            if q.get('as') == 'text':
                return httpx.Response(200, text='x' * 60_000 if self.long else f'# BTC\n## {q["tf"]}')
            readings = {**self.lines, 'atr': {'atr': {'kind': 'figure', 'v': 2.0, 'prev': 2.1, 'pct': 40, 'run': -1}}, 'rsi': {'rsi': {'kind': 'figure', 'v': 55, 'prev': 54, 'pct': 60, 'run': 1}}, 'macd': {'macd': {'kind': 'figure', 'v': 2, 'pct': 50, 'run': 1}, 'signal': {'kind': 'figure', 'v': 1, 'pct': 50, 'run': 1}}}
            return httpx.Response(200, json={'price': self.price, 'frames': [{'tf': tf, 'fresh': self.fresh, 'closed_at': T, 'candle': {'close': self.price}, 'readings': readings} for tf in q['tf'].split(',')]})
        if path == '/v1/past':
            keys = [k for k in q.get('keys', '').split(',') if k]
            text = '\n'.join([','.join(['time,open,high,low,close,volume', *(f'{k}.{o["k"]}' for k in keys for o in OUTS[k] if not o.get('late'))]), '2026-12-27T19:35:00Z,1,3,0.5,2,10' + ',' * (len(keys) + 1), '2026-12-27T19:40:00Z,2,4,1,3,0' + ',5.5' * (len(keys) + 1)]) + '\n'
            return httpx.Response(503, json={'error': {'code': 'BUSY', 'message': 'Too many ask for a past now. Try again in a minute.'}}) if self.busy else httpx.Response(200, content=parts(gzip.compress(text.encode())), headers={'content-type': 'text/csv', 'content-encoding': 'gzip'})
        if path == '/v1/history':
            keys = [k for k in q.get('keys', '').split(',') if k]
            return httpx.Response(200, content=json.dumps({'t': [T, T + 300], 'open': [1, 2], 'high': [3, 4], 'low': [.5, 1], 'close': [2, 3], 'volume': [10, 0], 'columns': {f'{k}.{o["k"]}': [None, 5.5] for k in keys for o in OUTS[k] if not o.get('late')}}),
                                  headers={'content-type': 'application/json'})
        return httpx.Response(404, json={'error': {'message': 'No such route.'}})
