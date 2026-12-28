"""EXEC-AI-TRADER stage 3: the engine as edge-bff reaches it, from inside (run_job.sh; RUN_JOB_EXTRA_VARS 'AI_ENGINE_KEY=${{ai-trader-engine.AI_ENGINE_KEY}}'). It reads, and changes nothing: the one write
it tries is a pause without the key. Prices beside Binance's own, where that answers from here."""
import json
import os
import time
import urllib.error
import urllib.request

URL, KEY, bad = 'http://ai-trader-engine.railway.internal:8080', os.environ['AI_ENGINE_KEY'], []


def ask(path, key=None, body=None, base=URL):
    r = urllib.request.Request(base + path, data=json.dumps(body).encode() if body is not None else None, headers={'content-type': 'application/json', **({'x-ai-engine-key': key} if key else {})})
    began = time.monotonic()
    try:
        with urllib.request.urlopen(r, timeout=20) as a:
            return a.status, json.loads(a.read()), round((time.monotonic() - began) * 1000)
    except urllib.error.HTTPError as e:
        return e.code, None, round((time.monotonic() - began) * 1000)


def ok(name, good, said):
    print('OUT ' + json.dumps({'q': name, 'ok': bool(good), 'said': said}, default=str), flush=True)
    if not good:
        bad.append(name)


status, h, _ = ask('/health')
ok('health', status == 200 and h['ok'] and h['working'] and not h['late'] and h['prices_late'] is None and all(v < 60 for v in h['seconds_since_a_look'].values()), h)
ok('no key', ask('/v1/state')[0] == 401 and ask('/v1/state', 'x' * 64)[0] == 401 and ask('/v1/pause', body={'trader': 'claude-1', 'paused': True})[0] == 401, '401 to all three')
status, s, ms = ask('/v1/state', KEY)
[t] = s['traders']
ok('the account', status == 200 and (t['balance'], t['value']) == (10000, 10000) and not t['paused'] and not t['connected'], {'ms': ms, 'limits': t['limits'], 'calls': t['calls'], 'connected': t['connected'], 'paused': t['paused']})
ok('nothing old is traded', t['open'] == [] and t['closed'] == [], {'decisions': len(t['decisions']), 'strategies': len(t['strategies']), 'experiments': len(t['experiments'])})
age = s['now'] - s['coins_at']
# an hour in which a thin coin did not trade has no candle, and its point is left out (asset-indicator-worker src/sheet.ts trend)
ok('the coins', len(s['coins']) == 11 and all(18 <= len(c['trend']) <= 25 for c in s['coins']) and 0 <= age < 480, {'newest_close_s_ago': age, 'trend': {c['ticker'].split(':')[1]: len(c['trend']) for c in s['coins']}})
# beside Binance's spot pair where it still trades (XMR, LIT and DATA are halted there: their last price is years old, 2026-12-28), else beside Gate's perpetual of the same coin
far = {}
for c in s['coins']:
    code = c['ticker'].split(':')[1]
    for venue, path, base, read in (('binance', f'/api/v3/exchangeInfo?symbol={code}USDT', 'https://data-api.binance.vision', None), ('gate', f'/api/v4/futures/usdt/tickers?contract={code}_USDT', 'https://api.gateio.ws', lambda x: x[0]['last'])):
        try:
            x = ask(path, base=base)[1]
            if read is None:
                if x['symbols'][0]['status'] != 'TRADING':
                    continue
                x, read = ask(f'/api/v3/ticker/price?symbol={code}USDT', base=base)[1], lambda y: y['price']
            far[code] = [venue, round(100 * (c['price'] / float(read(x)) - 1), 2), c['price']]
            break
        except Exception as e:  # noqa: BLE001 - not listed there, or out of reach
            far[code] = [venue, type(e).__name__, c['price']]
ok('prices beside another source, percent', all(isinstance(v[1], float) and abs(v[1]) < 2 for v in far.values()), far)
print('VERDICT', 'PASS' if not bad else 'FAIL ' + ', '.join(bad), flush=True)
