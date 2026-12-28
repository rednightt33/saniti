"""asset-indicator-worker's answers in the form its own tests hold (apps/asset-indicator-worker/tests/service.test.ts), with made-up figures."""
import json

import httpx

T = 1_798_400_100
OUTS = {'rsi': [{'k': 'rsi', 'label': 'RSI', 'kind': 'figure', 'note': ''}], 'sma': [{'k': 'sma', 'label': 'SMA', 'kind': 'line', 'note': ''}],
        'macd': [{'k': 'macd', 'label': 'MACD', 'kind': 'figure', 'note': ''}, {'k': 'signal', 'label': 'Signal', 'kind': 'figure', 'note': ''}],
        'supertrend': [{'k': 'direction', 'label': 'Direction', 'kind': 'state', 'note': '1 up trend, -1 down trend'}], 'dv_bubbles': []}


class FakeWorker:
    def __init__(self):
        self.fresh, self.down, self.long, self.price, self.asked = True, False, False, 100.0, []
        self.transport = httpx.MockTransport(self.answer)

    def answer(self, r):
        self.asked.append((r.url.path, dict(r.url.params)))
        if self.down:
            raise httpx.ConnectError('gone', request=r)
        assert r.headers['x-indicator-worker-key'] == 'w' * 32
        q, path = r.url.params, r.url.path
        if path == '/health':
            return httpx.Response(200, json={'coins': [{'ticker': 'CRYPTO:BTC'}, {'ticker': 'CRYPTO:HYPE'}]})
        if path == '/v1/catalog':
            return httpx.Response(200, json={'timeframes': ['5m', '15m', '1h', '4h', '1D'],
                                             'indicators': [{'id': k, 'key': k, 'name': k.upper(), 'group': 'Momentum', 'about': f'What {k} measures.', 'params': {'length': 14}, 'outs': v} for k, v in OUTS.items()]})
        if path == '/v1/map':
            return httpx.Response(200, text='# All coins\n## BTC: 100')
        if q.get('ticker') not in ('CRYPTO:BTC', 'CRYPTO:HYPE'):
            return httpx.Response(404, json={'error': {'code': 'NO_SHEET', 'message': f'{q.get("ticker")} has no sheet. Held: CRYPTO:BTC, CRYPTO:HYPE.'}})
        if path == '/v1/sheet':
            if q.get('as') == 'text':
                return httpx.Response(200, text='x' * 60_000 if self.long else f'# BTC\n## {q["tf"]}')
            readings = {'rsi': {'rsi': {'kind': 'figure', 'v': 55, 'prev': 54, 'pct': 60, 'run': 1}}, 'macd': {'macd': {'kind': 'figure', 'v': 2, 'pct': 50, 'run': 1}, 'signal': {'kind': 'figure', 'v': 1, 'pct': 50, 'run': 1}}}
            return httpx.Response(200, json={'price': self.price, 'frames': [{'tf': q['tf'], 'fresh': self.fresh, 'closed_at': T, 'candle': {'close': self.price}, 'readings': readings}]})
        if path == '/v1/series':
            n = int(q['candles'])
            return httpx.Response(200, json={'t': [T - 300 * (n - i) for i in range(n)], 'close': [100 + i for i in range(n)], 'values': {o['k']: [None, *range(1, n)] for o in OUTS[q['key']]}})
        if path == '/v1/history':
            keys = [k for k in q.get('keys', '').split(',') if k]
            return httpx.Response(200, content=json.dumps({'t': [T, T + 300], 'open': [1, 2], 'high': [3, 4], 'low': [.5, 1], 'close': [2, 3], 'volume': [10, 0], 'columns': {f'{k}.{o["k"]}': [None, 5.5] for k in keys for o in OUTS[k]}}),
                                  headers={'content-type': 'application/json'})
        return httpx.Response(404, json={'error': {'message': 'No such route.'}})
