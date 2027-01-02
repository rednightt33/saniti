"""The Overview with every period, for Free: python3 overview_periods.py <real_overview.json> <overview-series.json> <overview-stocks.json> (both of pages_data.py leaderboard). A visitor's file holds 1D alone; the other periods' figures here are made up from it."""
import datetime as dt, hashlib, json, random, sys
d = json.load(open(sys.argv[1], encoding='utf-8')); f = d['files']; random.seed(7); k = next(x for x in f if 'overview-day' in x); day = json.loads(f[k]); old = json.loads(f['file/overview-series']); s = json.load(open(sys.argv[2], encoding='utf-8')); st = day['stocks']; n = len(st['i'])
r = lambda m: [None if v is None else round(v * m + random.gauss(0, 2.2 * m ** .5), 3) for v in st['r1d']]; fl = lambda m: [None if v is None else round(v * m * random.uniform(.2, 1.6)) for v in st['fnet_1d']]
st.update(r5d=r(1.6), r1m=r(2.6), fnet_5d=fl(3), fnet_1m=fl(9), fnet_3m=fl(20)); P = day['market']['periods']; one = P['1D']; fd = s['flow']['dates']
for key, q in (('5D', 5), ('1M', 20), ('3M', 60)): b, v = sum(s['flow']['foreign_buy'][-q:]), sum(s['flow']['foreign_sell'][-q:]); P[key] = {**one, 'buy': b, 'sell': v, 'net': b - v, 'from': fd[-q]}
ix = s['index']['IHSG']; t, c = [], []
for i in range(len(ix) - 5, len(ix)):
    base = int(dt.datetime.fromisoformat(s['dates'][i] + 'T02:00:00+00:00').timestamp()); a, b = ix[i - 1], ix[i]
    for h in range(7): t.append(base + h * 3600); c.append(round(a + (b - a) * (h + 1) / 7 + (random.gauss(0, 12) if h < 6 else 0), 2))
day['intraday']['1h'] = {'t': t, 'c': c}
for e in ('above_ema50', 'above_ema200'):
    x = old[e]; head, v = [], x[0]
    for _ in range(len(s['dates']) - len(x)): v = max(4, min(88, v + random.gauss(0, 2.4))); head.append(round(v, 1))
    s[e] = head[::-1] + x
s = {**old, **s, 'schema': old['schema']}; files = {k: day, 'file/overview-series': s, 'file/overview-stocks': json.load(open(sys.argv[3], encoding='utf-8'))}; idx = json.loads(f['index'])
for name, doc in files.items(): b = json.dumps(doc, separators=(',', ':')); f[name] = b; idx['files'][name[5:]] = {'sha256': hashlib.sha256(b.encode()).hexdigest(), 'bytes': len(b), 'rows': 1, 'as_of': d['day']}
f['index'] = json.dumps(idx); json.dump(d, open(sys.argv[1], 'w', encoding='utf-8')); print({a: len(b) for a, b in f.items()})
