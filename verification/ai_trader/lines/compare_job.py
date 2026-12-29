"""read only: two entry rules in use over all of their past, with the target in ATR as today and at the last swing high (app/checks.py laid)"""
import concurrent.futures as F, csv, gzip, io, json, os, sys, time, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from checks import laid
U, H = os.environ['W_URL'].rstrip('/'), {'x-indicator-worker-key': os.environ['W_KEY']}
def past(t, tf, keys):
    for n in range(8):
        try:
            b = urllib.request.urlopen(urllib.request.Request(U + '/v1/past?' + urllib.parse.urlencode({'ticker': t, 'tf': tf, 'keys': ','.join(keys)}), headers=H), timeout=50).read()
            b = gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b
            rows = list(csv.reader(io.StringIO(b.decode()))); h = rows[0]
            return {k: [r[i] if i == 0 else (float(r[i]) if r[i] not in ('', 'None') else None) for r in rows[1:]] for i, k in enumerate(h)}
        except Exception as e:
            err = e; time.sleep(3)
    raise err
def claude6(d):
    """15m long: longs liquidated in the lowest quarter of 96 candles, then a close above that candle's high within 48, shorts liquidated in one of the last 4"""
    o, h, l, c, bl, bs = (d[k] for k in ('open', 'high', 'low', 'close', 'dv_liquidations.bar_l', 'dv_liquidations.bar_s')); out = []
    setup = [bool(bl[i]) and i >= 95 and (lo := min(l[i-95:i+1])) < (hi := max(h[i-95:i+1])) and (c[i] - lo) / (hi - lo) < .25 for i in range(len(c))]
    for i in range(100, len(c)):
        s = next((j for j in range(i - 1, i - 49, -1) if setup[j]), None)
        if s is not None and c[i] > h[s] >= c[i-1] and any(bs[j] for j in range(i - 3, i + 1)): out.append(i)
    return out
def claude1(d):
    """4h long: a new low of 18 candles with RSI 3 above its lowest and shorts paying, then a close above that candle's high within 6"""
    h, l, c, r, f = (d[k] for k in ('high', 'low', 'close', 'rsi.rsi', 'dv_funding.paid')); out = []
    setup = [i >= 18 and None not in r[i-18:i+1] and f[i] is not None and l[i] < min(l[i-18:i]) and r[i] > min(r[i-18:i]) + 3 and f[i] < 0 for i in range(len(c))]
    for i in range(20, len(c)):
        s = next((j for j in range(i - 1, i - 7, -1) if j >= 0 and setup[j]), None)
        if s is not None and c[i] > h[s] >= c[i-1]: out.append(i)
    return out
def follow(d, i, far, hold):
    o, h, l, c = (d[k] for k in ('open', 'high', 'low', 'close'))
    if i + 1 >= len(o): return None
    e = o[i+1]; stop, target = e - far['stop'], e + far['target']; risk = far['stop'] + .001 * (e + stop)
    for j in range(i + 1, min(i + 1 + hold, len(o))):
        x = stop if l[j] <= stop else target if h[j] >= target else c[j] if j == i + hold else None
        if x is not None: return (x - e - .001 * (e + x)) / risk, 100 * ((x - e) / e - .002)
    return None
JOBS = [('claude6', claude6, '15m', ('atr', 'dv_liquidations', 'alpha_price_structure_v2'), 96, dict(side='long', stop_atr=4, target_atr=6), ['HYPE', 'PEPE']),
        ('claude1', claude1, '4h', ('atr', 'rsi', 'dv_funding', 'alpha_price_structure_v2'), 12, dict(side='long', stop_atr=2, target_atr=3), ['BTC', 'ETH', 'HYPE', 'PEPE', 'LIT', 'CVX', 'RAY'])]
def one(a):
    name, rule, tf, keys, hold, e, coin = a
    d, rows = past('CRYPTO:' + coin, tf, keys), []
    sig = rule(d)
    for i in sig:
        atr, line, p = d['atr.atr'][i], d['alpha_price_structure_v2.swing_high'][i], d['close'][i]
        if not atr: continue
        base, _, _ = laid(e, p, atr, {}); far, at, room = laid(e, p, atr, {'target': line})
        rows.append((d['time'][i], bool(at), room, follow(d, i, base, hold), follow(d, i, far, hold) if room else None, line is not None and line > p, (line - p) / base['stop'] if line else None))
    return name, coin, len(d['close']), rows
work = [(n, r, tf, k, h, e, c) for n, r, tf, k, h, e, cs in JOBS for c in cs]
with F.ThreadPoolExecutor(2) as x:
    for name, coin, n, rows in x.map(one, work): print('R ' + json.dumps([name, coin, n, rows]), flush=True)
print('JOB_DONE')
