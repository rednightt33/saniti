"""Inside the network: the past of every coin as an AI's test gets it (asset-indicator-worker /v1/past): how long it reaches, how large it is and how long it takes, and whether its values are those the sheets hold."""
import gzip, json, os, time, urllib.request, urllib.error
from datetime import datetime, timezone
URL, KEY = 'http://asset-indicator-worker.railway.internal:8080', os.environ['INDICATOR_KEY']
KEYS = 'rsi,ema,bollinger,dv_trap,dv_open_interest,dv_funding'
def get(path):
    with urllib.request.urlopen(urllib.request.Request(URL + path, headers={'x-indicator-worker-key': KEY}), timeout=110) as r: return r.read()
out = lambda k, v: print('OUT', json.dumps({k: v}), flush=True)
h = json.loads(get('/health')); out('health', {'rss_mb': h.get('rss_mb'), 'coins': len(h['coins']), 'errors': [c['ticker'] for c in h['coins'] if c['error']]}); began = time.time()
for c in h['coins']:
    for tf in ('15m', '1h', '4h') if c['ticker'] in ('CRYPTO:BTC', 'CRYPTO:PEPE') else ('1h',):
        t = time.time()
        try: raw = get(f'/v1/past?ticker={c["ticker"]}&tf={tf}&keys={KEYS}')
        except urllib.error.HTTPError as e: out('past', [c['ticker'], tf, e.code, e.read()[:200].decode()]); continue
        s = time.time() - t; rows = [r.split(',') for r in gzip.decompress(raw).decode().splitlines()]; head, rows = rows[0], rows[1:]
        said = next(f['past'] for f in c['frames'] if f['tf'] == tf); full = next((r[0][:10] for r in rows if r[head.index('dv_open_interest.oi')]), None)
        now = json.loads(get(f'/v1/history?ticker={c["ticker"]}&tf={tf}&keys={KEYS}')); at = {datetime.fromtimestamp(x, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'): i for i, x in enumerate(now['t'])}
        seen = far = 0; worst = []
        for r in rows[-1500:]:
            i = at.get(r[0])
            if i is None: continue
            for k, v in zip(head, r):
                w = now['columns'].get(k, [None] * len(now['t']))[i] if '.' in k else now.get(k, [None] * len(now['t']))[i]
                if k == 'time' or v == '' or w is None: continue
                seen += 1
                if abs(float(v) - w) > 1e-3 * max(abs(w), 1e-12): far += 1; worst.append([r[0], k, v, w])
        out('past', {'coin': c['ticker'], 'tf': tf, 'candles': len(rows), 'said': said, 'from': rows[0][0][:10], 'contract_from': full, 'to': rows[-1][0], 'sent_kb': len(raw) // 1024, 'seconds': round(s, 1), 'compared': seen, 'differ': far, 'worst': worst[:3]})
        if time.time() - began > 240: raise SystemExit(0)
out('health', json.loads(get('/health')).get('rss_mb'))
