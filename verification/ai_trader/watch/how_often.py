"""read only: how often a coin that is held would call its AI, for several lines of what is unusual (the user 2026-12-30: "harus ensure setiap pemeriksaan itu triggernya jelas. Boleh masukkan kriteria tidak biasa sebagai trigger"). Per coin and day,
an hour apart at least. unusual: 2 deviations or percentile 95/5; very: 3 or 99/1; a flag of EDGE's counts as both. New: it was not so at the close before; family: indicators of one group are one"""
import json, math, os, statistics as st, urllib.parse, urllib.request
W, STEP = 'http://asset-indicator-worker.railway.internal:8080', {'15m': 900, '1h': 3600, '4h': 14400}


def get(path, **q):
    r = urllib.request.Request(f'{W}{path}?' + urllib.parse.urlencode(q), headers={'x-indicator-worker-key': os.environ['INDICATOR_WORKER_KEY']})
    with urllib.request.urlopen(r, timeout=120) as a:
        return json.loads(a.read())


cat = {i['key']: i for i in get('/v1/catalog')['indicators']}
marks = {(m['indicator'], m['output']) for m in get('/v1/unusual', tf='1h')['marks'] if m['compare'] == 'value' and m['level'] == .5}
outs = [(k, o['k'], o['kind']) for k, i in cat.items() if not i.get('dailyOnly') for o in i['outs'] if o['kind'] == 'figure' and not o.get('aside') and not o.get('late') or (k, o['k']) in marks]
keys = sorted({k for k, _, _ in outs})
print('OUT', json.dumps({'indicators': len(keys), 'figures': sum(o[2] == 'figure' for o in outs), 'flags': sum(o[2] == 'flag' for o in outs), 'families': sorted({cat[k]['group'] for k in keys})}), flush=True)
N, tot = {'15m': 800, '1h': 520, '4h': 320}, {}
for coin in ('CRYPTO:BTC', 'CRYPTO:HYPE', 'CRYPTO:LIT', 'CRYPTO:PUMP', 'CRYPTO:CVX', 'CRYPTO:PEPE'):
    for tf in ('15m', '1h', '4h'):
        cols, t = {}, None
        for i in range(0, len(keys), 12):
            h = get('/v1/history', ticker=coin, tf=tf, keys=','.join(keys[i:i + 12]), candles=N[tf]); t = t or h['t']
            if h['t'] == t:
                cols.update(h['columns'])
        level = {}
        for k, o, kind in outs:
            v = cols.get(f'{k}.{o}')
            if v is None:
                continue
            w, s = (cat[k].get('window') or {'len': 100})['len'], []
            for i in range(len(t)):
                x, a = v[i], v[max(0, i - w + 1):i + 1]
                if kind == 'flag':
                    s.append(2 if x else 0); continue
                a = [y for y in a if y is not None]
                if x is None or len(a) < w * .9:
                    s.append(0); continue
                m = sum(a) / len(a); d = math.sqrt(sum((y - m) ** 2 for y in a) / len(a)); z = abs(x - m) / d if d else 0
                lo, hi = 100 * sum(y < x for y in a) / (len(a) - 1), 100 * (sum(y <= x for y in a) - 1) / (len(a) - 1)
                s.append(2 if z >= 3 or lo > 99 or hi < 1 else 1 if z >= 2 or lo > 95 or hi < 5 else 0)
            level[k, o] = s
        start = 300 if len(t) > 400 else 120; days = (len(t) - start) * STEP[tf] / 86400
        fam = lambda i, L, src: {cat[k]['group'] for (k, o), s in level.items() if s[i] >= L and s[i - 1] < L and (src is None or cat[k]['source'] == src)}      # noqa: E731
        ind = lambda i, L, src: sum(1 for (k, o), s in level.items() if s[i] >= L and s[i - 1] < L and (src is None or cat[k]['source'] == src))      # noqa: E731
        rules = {'unusual, 1 family': lambda i: len(fam(i, 1, None)) >= 1, 'unusual, 2 families': lambda i: len(fam(i, 1, None)) >= 2, 'unusual, 3 families': lambda i: len(fam(i, 1, None)) >= 3, 'unusual, 4 families': lambda i: len(fam(i, 1, None)) >= 4,
                 'very, 1 family': lambda i: len(fam(i, 2, None)) >= 1, 'very, 2 families': lambda i: len(fam(i, 2, None)) >= 2, 'very, 3 families': lambda i: len(fam(i, 2, None)) >= 3, 'very, 4 families': lambda i: len(fam(i, 2, None)) >= 4,
                 'very, 1 of futures and 1 of price': lambda i: ind(i, 2, 'contract') >= 1 and ind(i, 2, 'price') >= 1, 'very, 2 of futures': lambda i: ind(i, 2, 'contract') >= 2, 'very, 3 of futures': lambda i: ind(i, 2, 'contract') >= 3,
                 'very, 2 of futures and 1 of price': lambda i: ind(i, 2, 'contract') >= 2 and ind(i, 2, 'price') >= 1}
        for n, f in rules.items():
            last, c = -10 ** 9, 0
            for i in range(start, len(t)):
                if t[i] - last >= 3600 and f(i):
                    c += 1; last = t[i]
            tot.setdefault((n, tf), []).append(c / days)
        print('DONE', coin, tf, len(t), len(level), flush=True)
for n in rules:
    print('OUT', json.dumps({n: {tf: [round(st.mean(tot[n, tf]), 1), round(max(tot[n, tf]), 1)] for tf in ('15m', '1h', '4h')}}), flush=True)
print('END', flush=True)
