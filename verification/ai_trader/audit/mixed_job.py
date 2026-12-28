"""EXEC-AI-TRADER, 2026-12-28: the live indicator service from inside (run_job.sh; RUN_JOB_EXTRA_VARS 'INDICATOR_WORKER_KEY=${{ai-trader-engine.INDICATOR_WORKER_KEY}}'). It reads and changes nothing: an alarm of two timeframes and
two coins judged and rehearsed on the real candles, when the contract's newest candle is there after a close, and how long an answer takes while the service computes."""
import json
import os
import time
import urllib.request

W, H = 'http://asset-indicator-worker.railway.internal:8080', {'x-indicator-worker-key': os.environ['INDICATOR_WORKER_KEY'], 'content-type': 'application/json'}


def ask(path, body=None):
    began = time.monotonic()
    with urllib.request.urlopen(urllib.request.Request(W + path, data=json.dumps(body).encode() if body is not None else None, headers=H), timeout=60) as a:
        return json.loads(a.read()), (time.monotonic() - began) * 1000


def say(name, value):
    print('OUT ' + json.dumps({'q': name, 'said': value}, default=str)[:3000], flush=True)


c = lambda i, o, cmp, op, level, **more: {'indicator': i, 'output': o, 'compare': cmp, 'op': op, 'level': level, **more}      # noqa: E731
mixed = {'id': 'mixed', 'tickers': None, 'timeframe': '5m', 'match': 'all', 'conditions': [c('dv_cvd_futures', 'delta', 'sd', 'above', 2), c('supertrend', 'direction', 'value', 'above', 0, timeframe='4h'),
                                                                                          c('price', None, 'value', 'above', 40000, ticker='CRYPTO:BTC', timeframe='1h'), c('rsi', 'rsi', 'value', 'below', 60, timeframe='1h')]}
got, ms = ask('/v1/check', {'alarms': [mixed]})
a = got['alarms'][0]
say('judged', {'ms': round(ms), 'error': a.get('error'), 'coins': len(a['coins']), 'first': a['coins'][:2]})
got, ms = ask('/v1/rehearse', {'alarm': mixed, 'quiet_seconds': 14400})
say('rehearsed', {'ms': round(ms), **got})
seen, slow, first, end = [], [], {}, time.time() + 205
while time.time() < end:
    _, ms = ask('/v1/catalog')
    seen.append(ms)
    if ms > 150:
        slow.append([time.strftime('%H:%M:%S', time.gmtime()), round(ms)])
    s, _ = ask('/v1/sheet?ticker=CRYPTO:CVX&tf=5m')
    f = s['frames'][0]
    for k in ('closed_at', 'contract_at'):
        first.setdefault((k, f[k]), round(time.time() - f[k], 1))
    time.sleep(.35)
seen.sort()
say('answers while it works', {'asked': len(seen), 'median_ms': round(seen[len(seen) // 2]), 'p99_ms': round(seen[int(.99 * len(seen))]), 'longest_ms': round(seen[-1]), 'over_150': slow[:20]})
say('seconds after a close until it is there, the last coin of the list', {f'{k} {time.strftime("%H:%M", time.gmtime(t))}': v for (k, t), v in first.items()})
h, _ = ask('/health')
say('health', {'rss_mb': h['rss_mb'], 'left_out': h['left_out'], 'coins': len(h['coins']), 'errors': [x['error'] for x in h['coins'] if x['error']]})
print('VERDICT READ', flush=True)
