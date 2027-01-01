"""The Watchlist with every stock to search, for the windows Add stocks and Indicators: python3 watchlist_all.py <real_watchlist.json> <real_overview.json> <overview-stocks.json> <logos.json> <out.json>.
A visitor's file holds the 45 stocks of its list and four indicators. The others' prices, returns and foreign net come from the Overview's files; ADX and the volume ratio of the stocks added are made up. An added stock is kept by the page alone (watchlist_after.js)."""
import hashlib, json, math, random, re, sys
d, o, s, logos = (json.load(open(p, encoding='utf-8')) for p in sys.argv[1:5])
random.seed(7); w = json.loads(d['files']['file/watchlist-stocks']); m = json.loads(o['files']['file/overview-meta'])['stocks']; at = {t: i for i, t in enumerate(s['ticker'])}; keys = [c['key'] for c in w['catalog']]
held = {t: i for i, t in enumerate(w['ticker'])}; n = len(w['dates'])
def ema(c, k):
    e, a = c[0], 2 / (k + 1)
    out = []
    for x in c: e += a * (x - e); out.append(e)
    return out
def figures(t):
    i = at.get(t)
    c = [x for x in s['close'][i] if x] if i is not None else []
    f = [x or 0 for x in s['fnet'][i]] if i is not None else []
    if len(c) < 65: return c, {}
    g = [max(0, b - a) for a, b in zip(c, c[1:])]; l = [max(0, a - b) for a, b in zip(c, c[1:])]; u = v = 0
    for a, b in zip(g, l): u += (a - u) / 14; v += (b - v) / 14
    mac = [a - b for a, b in zip(ema(c, 12), ema(c, 26))]; r = [math.log(b / a) for a, b in zip(c[-21:], c[-20:])]; mean = sum(r) / 20; five = [sum(f[k - 5:k]) for k in range(5, len(f) + 1)]
    return c, {'rsi': 100 * u / (u + v) if u + v else 50, 'macdh': mac[-1] - ema(mac, 9)[-1], 'adx': random.uniform(12, 42), 'ema50': 100 * (c[-1] / ema(c, 50)[-1] - 1), 'ema200': 100 * (c[-1] / ema(c, 200)[-1] - 1), 'r5d': 100 * (c[-1] / c[-6] - 1), 'r3m': 100 * (c[-1] / c[-61] - 1),
               'volr': random.uniform(.3, 2.4), 'vol20': 100 * math.sqrt(252 * sum((x - mean) ** 2 for x in r) / 19), 'dd60': 100 * (c[-1] / max(c[-60:]) - 1), 'fn1': f[-1], 'fn5': five[-1], 'fn20': sum(f[-20:]), 'fp5': 100 * sum(x <= five[-1] for x in five[-252:]) / len(five[-252:])}
rows = []
for t, name, sec in zip(m['ticker'], m['name'], m['sector']):
    c, v = figures(t); i = held.get(t)
    if i is not None:
        rows.append([t, w['name'][i], w['sector'][i], w['last'][i], w['r1d'][i], w['r1m'][i], w['trend'][i], {k: v.get(k) if w['values'][k][i] is None else w['values'][k][i] for k in keys}]); continue
    far = lambda k: 100 * (c[-1] / c[-1 - k] - 1) if len(c) > k else None
    rows.append([t, name, sec, c[-1] if c else None, far(1), far(20), [None] * (n - len(c[-n:])) + c[-n:], {k: v.get(k) for k in keys}])
r4 = lambda x: round(x, 4) if isinstance(x, float) else x
for j, k in enumerate(('ticker', 'name', 'sector', 'last', 'r1d', 'r1m', 'trend')): w[k] = [r4(r[j]) for r in rows]
w['values'] = {k: [r4(r[7][k]) for r in rows] for k in keys}
lists = json.loads(d['files']['file/watchlist-lists']); lists['limits'] = [{'name': a, 'value': b, 'unit': '', 'rule': '', 'example_ok': '', 'example_refused': ''} for a, b in (('lists', 10), ('tickers', 50), ('indicators', 8), ('name', 40))]
idx = json.loads(d['files']['index'])
for name, doc in (('watchlist-stocks', w), ('watchlist-lists', lists)): b = json.dumps(doc, separators=(',', ':'), ensure_ascii=False); d['files']['file/' + name] = b; idx['files'][name].update(sha256=hashlib.sha256(b.encode()).hexdigest(), bytes=len(b.encode()), rows=len(doc.get('ticker', doc.get('lists', []))))
d['files']['lists'] = d['files']['file/watchlist-lists']; d['files']['index'] = json.dumps(idx); d['store']['edge.watchlist.logos'] = json.dumps({'at': 4102444800000, 'map': {t: 'x' for t in logos}})
found = 0
for i, t in enumerate(d['scripts']): d['scripts'][i], k = re.subn(r'addTickers:(?=\(\w+,\w+,\w+\)=>)', 'addTickers:(i,t)=>window.__wlAdd(i,t),addTickers0:', t); found += k
assert found == 1, found
json.dump(d, open(sys.argv[5], 'w', encoding='utf-8'), ensure_ascii=False); print(len(rows), 'stocks', len(json.dumps(d)) // 1024, 'KB')
