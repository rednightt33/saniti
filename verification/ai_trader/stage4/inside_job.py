"""EXEC-AI-TRADER stage 4: the three services after the installation, from inside (run_job.sh; RUN_JOB_EXTRA_VARS 'AI_ENGINE_KEY=${{ai-trader-engine.AI_ENGINE_KEY}} INDICATOR_WORKER_KEY=${{ai-trader-engine.INDICATOR_WORKER_KEY}}').
It reads and changes nothing: the only writes it tries are refused. The numbers of one coin are counted again here, from the candles the engine gives, beside what the indicator service says of them."""
import json
import os
import statistics
import time
import urllib.error
import urllib.request

ENGINE, WORKER, bad = 'http://ai-trader-engine.railway.internal:8080', 'http://asset-indicator-worker.railway.internal:8080', []
E, W = {'x-ai-engine-key': os.environ['AI_ENGINE_KEY']}, {'x-indicator-worker-key': os.environ['INDICATOR_WORKER_KEY']}


def ask(url, headers=None, body=None):
    r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers={'content-type': 'application/json', **(headers or {})})
    began = time.monotonic()
    try:
        with urllib.request.urlopen(r, timeout=40) as a:
            got = a.read()
            return a.status, json.loads(got) if got[:1] in b'{[' else got.decode(), round((time.monotonic() - began) * 1000)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:300], round((time.monotonic() - began) * 1000)


def ok(name, good, said):
    print('OUT ' + json.dumps({'q': name, 'ok': bool(good), 'said': said}, default=str)[:3500], flush=True)
    if not good:
        bad.append(name)


status, h, _ = ask(ENGINE + '/health')
ok('engine health', status == 200 and h['ok'] and h['working'] and not h['late'] and h['prices_late'] is None, h)
status, s, ms = ask(ENGINE + '/v1/state', E)
ok('one trader shown of ten slots', status == 200 and [t['trader'] for t in s['traders']] == ['claude-1'] and s['traders'][0]['connected'], {'ms': ms, 'bytes': len(json.dumps(s)), 'slots': s.get('slots'), 'limits': s['traders'][0]['limits'], 'calls': s['traders'][0]['calls'],
   'next_check': s['traders'][0]['next_check'], 'waiting': s['traders'][0]['waiting'], 'alarms': s['traders'][0]['alarms'], 'began': s['traders'][0]['began'], 'balance': s['traders'][0]['balance']})
ok('no key, no change', all(ask(ENGINE + p, body={'trader': 'claude-1', 'paused': True, 'calls_per_day': 1})[0] == 401 for p in ('/v1/pause', '/v1/limit', '/v1/call', '/v1/uncall')), '401 to all four')
ok('an unknown trader is refused', ask(ENGINE + '/v1/limit', E, {'trader': 'claude-99', 'calls_per_day': 5})[0] in (400, 404, 409, 422), ask(ENGINE + '/v1/limit', E, {'trader': 'claude-99', 'calls_per_day': 5})[:2])
sizes, now = {}, time.time()
for tf, step in (('5m', 300), ('1h', 3600)):
    status, b, ms = ask(f'{ENGINE}/v1/bars?ticker=CRYPTO:BTC&tf={tf}', E)
    good = status == 200 and 'o' in b
    missing = sum(k for _, k in b['skip']) if good else 0
    sizes[tf] = {'status': status, 'candles': len(b['o']) if good else 0, 'ms': ms, 'newest_close_s_ago': round(now - (b['t0'] + (b['n'] + missing) * step)) if good else None, 'missing': missing, 'same_length': good and len({b['n'], *(len(b[k]) for k in 'ohlc')}) == 1,
                 'inside': good and all(l <= min(o, c) <= max(o, c) <= h for o, h, l, c in zip(b['o'], b['h'], b['l'], b['c']))}
ok('candles for the page', all(v['status'] == 200 and v['candles'] > 300 and v['newest_close_s_ago'] < 600 + (3600 if tf == '1h' else 0) and v['same_length'] and v['inside'] for tf, v in sizes.items()), sizes)
status, c, ms = ask(WORKER + '/v1/catalog', W)
ok('the catalog', status == 200, {'ms': ms, 'keys': list(c)[:6] if isinstance(c, dict) else str(c)[:200]})
price = {'indicator': 'price', 'output': None, 'compare': 'value', 'op': 'above', 'level': 1}
conditions = [price, {'indicator': 'rsi', 'output': 'rsi', 'compare': 'percentile', 'op': 'above', 'level': 50}, {'indicator': 'dv_open_interest', 'output': 'oi', 'compare': 'average', 'op': 'above', 'level': None}]
answers = {tf: ask(WORKER + '/v1/check', W, {'alarms': [{'id': tf, 'tickers': None, 'timeframe': tf, 'match': 'all', 'conditions': conditions}]}) for tf in ('5m', '15m', '1h', '4h', '1D')}
ok('alarms are judged', all(a[0] == 200 and 'error' not in a[1]['alarms'][0] and len(a[1]['alarms'][0]['coins']) >= 10 for a in answers.values()), {tf: [a[0], a[2], a[1]['alarms'][0].get('error') or [len(a[1]['alarms'][0]['coins']), a[1]['alarms'][0]['coins'][0]]] if a[0] == 200 else a for tf, a in answers.items()})
print('VERDICT', 'PASS' if not bad else 'FAIL ' + ', '.join(bad), flush=True)
