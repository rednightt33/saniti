"""The mockup's figures from the beta's own service (reads only, no model): the screen of the user's picture, its parts, and what is found without each. Counts are printed; the rows packed, for the mockup file."""
import base64, gzip, json, os, urllib.request

BASE, KEY = 'http://screener-table.railway.internal:8080', os.environ['TABLE_KEY'].strip()


def call(path, body=None):
    r = urllib.request.Request(BASE + path, method='GET' if body is None else 'POST', data=None if body is None else json.dumps(body).encode(), headers={'x-screener-table-key': KEY, 'x-screener-owner': 'e' * 16, 'content-type': 'application/json'})
    with urllib.request.urlopen(r, timeout=60) as a:
        return json.loads(a.read())


radar = {r['id']: 'Standard' for r in call('/v1/catalog')['radar']}
flow = {'id': 'c1', 'i': 'FL58', 'f': 'n1', 'op': 'xu', 'v': 0, 'n': 5, 'p': {'window': 1}}
row3 = {'id': 'c2', 'i': 'FL26', 'f': 'n1', 'op': 'gt', 'v': 2}
rsi = {'id': 'r', 'i': 'I13', 'f': 'n1', 'op': 'gt', 'v': 0}


def found(conds, uni=None, **x):
    a = call('/v1/ask/screen', {'logic': 'all', 'need': 1, 'conds': conds, 'uni': uni or {}, **x})
    return a, {r['t']: r for r in a['answer']['rows']}


base, _ = found([flow, row3], {'radar': radar})
parts = [{'k': p['k'], 'v': p['v'], 'text': p['text']} for p in base['words']['stocks']] + [{'k': 'cond', 'v': w['id'], 'text': w['text']} for w in base['words']['conds']]
sets = [set(found([rsi], {'radar': {p['v']: 'Standard'}})[1]) | set(found([], {'radar': {p['v']: 'Standard'}})[1]) if p['k'] == 'radar' else set(found([flow if p['v'] == 'c1' else row3])[1]) for p in parts]
every = found([flow, row3], logic='some', need=1)[1]
for p in parts:
    if p['k'] == 'radar':
        for t, r in found([{**flow, 'op': 'gt', 'v': -1e9}, {**row3, 'v': -1e9}], {'radar': {p['v']: 'Standard'}})[1].items():
            every.setdefault(t, r)
lists = [s for p, s in zip(parts, sets) if p['k'] == 'radar']
anyone = set().union(*lists)
S7 = next(s for p, s in zip(parts, sets) if p['v'] == 'S7')
F, W = sets[-2], sets[-1]
twice = {t for t in anyone if sum(t in s for s in lists) > 1}
print('OUT ' + json.dumps({'dates': base['dates'], 'each': {p['text'][:40]: len(s) for p, s in zip(parts, sets)}, 'flow': len(F), 'flow_and_all_radar': len(F & set.intersection(*lists)), 'flow_and_any_radar': len(F & anyone),
                           'three': len(S7 & F & W), 'without_radar': len(F & W), 'without_flow': len(S7 & W), 'without_row': len(S7 & F), 'any_two_and': len(anyone & F & W), 'radar_any': len(anyone), 'radar_two': len(twice)}))
rows = [{**{k: v for k, v in r.items() if k not in ('line', 'vol', 'd30', 'near', 'met', 'radar')}, 'f': sum(1 << k for k, s in enumerate(sets) if t in s)} for t, r in every.items()]
pack = base64.b64encode(gzip.compress(json.dumps({'ask': base['ask'], 'words': base['words'], 'dates': base['dates'], 'total': base['answer']['total'], 'parts': parts, 'rows': rows}).encode())).decode()
for k in range(0, len(pack), 3000):
    print(f'PACK {k // 3000:03d} {pack[k:k + 3000]}', flush=True)
print('JOB_DONE')
