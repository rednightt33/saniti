"""How far back a past of the indicator service goes, coin by coin, and what a whole one takes: seconds, bytes, first and last candle, and since when each figure is there. Read only.
run_job.sh; params {"tf": "1h", "coins": ["BTC"], "since": "2020-01-01"}; RUN_JOB_EXTRA_VARS 'W_URL=${{ai-trader-engine.INDICATOR_WORKER_URL}} W_KEY=${{ai-trader-engine.INDICATOR_WORKER_KEY}}'"""
import gzip
import json
import os
import time
import urllib.error
import urllib.request

URL, KEY, P = os.environ['W_URL'].rstrip('/'), os.environ['W_KEY'], json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'params.json')))
KEYS = 'rsi,ema,atr,macd,dv_trap,dv_liquidations,dv_open_interest,dv_ls_zscore'
get = lambda path: urllib.request.urlopen(urllib.request.Request(URL + path, headers={'x-indicator-worker-key': KEY}), timeout=130).read()      # noqa: E731
day = lambda t: time.strftime('%Y-%m-%d', time.gmtime(t))      # noqa: E731
h = json.loads(get('/health'))
print('RSS', h.get('rss_mb'))
for c in h['coins']:
    print('REACH', c['ticker'], c.get('error'), {f['tf']: (f.get('past'), f.get('reach') and day(f['reach']['from']), f.get('reach') and {k: day(v) for k, v in f['reach']['begins'].items() if k in ('oi', 'ls', 'fr', 'lo')}) for f in c.get('frames', []) if f['tf'] in ('5m', '15m', '1h', '4h')})
for coin in P.get('coins', ['BTC']):
    for since in ('', f"&since={P.get('since', '2020-01-01')}"):
        t = time.time()
        try:
            raw = get(f"/v1/past?ticker=CRYPTO:{coin}&tf={P.get('tf', '1h')}&keys={KEYS}{since}")
        except urllib.error.HTTPError as e:
            print('PAST', coin, since or 'usual', e.code, e.read().decode()[:200])
            continue
        rows = gzip.decompress(raw).decode().splitlines()
        head, first = rows[0].split(','), {}
        for r in rows[1:]:
            for k, v in zip(head, r.split(',')):
                if v and k not in first:
                    first[k] = r[:10]
        print('PAST', coin, since or 'usual', len(rows) - 1, 'candles', rows[1][:16], rows[-1][:16], round(time.time() - t, 1), 's', round(len(raw) / 1e6, 2), 'MB', {k: v for k, v in first.items() if k.startswith('dv_')} if since else '')
print('RSS', json.loads(get('/health')).get('rss_mb'))
