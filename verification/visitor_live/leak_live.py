"""What the live site sends a visitor of the pages whose names stand closed, read for a name (CRITERIA.md C1, R4). Reads only, no account.
python3 leak_live.py <names.json: {"stocks": {code: company}, "brokers": {code: name}, "price": {"d": [...], "c": [...]} of BBCA}> [origin] (real names stay outside Git)"""
import gzip
import json
import re
import sys
import urllib.error
import urllib.request

known, O = json.load(open(sys.argv[1], encoding='utf-8')), (sys.argv[2] if len(sys.argv) > 2 else 'https://app.edgefinance.id')
STOCKS, BROKERS = known['stocks'], known['brokers']
FIRMS = {n.strip() for n in STOCKS.values() if n and len(n.strip()) > 6}
WORD = re.compile(r'(?<![A-Za-z0-9])[A-Z]{4}(?![A-Za-z0-9])')


def ask(path, body=None):
    r = urllib.request.Request(O + path, data=body and json.dumps(body).encode(), headers={'content-type': 'application/json', 'origin': O, 'accept-encoding': 'gzip', 'user-agent': 'edge-check'})
    try:
        x = urllib.request.urlopen(r, timeout=40).read()
    except urllib.error.HTTPError as e:
        return e.code, None
    while x[:2] == b'\x1f\x8b':
        x = gzip.decompress(x)
    return 200, x.decode()


bad = n = 0
# words of the explanations of indicators and the exchange's own list of brokers to choose from are no row of the page
MAY = {'catalog', 'meta'}
for tab, more in (('radar', ()), ('corp_actions', ()), ('broker_pnl', ('criteria',)), ('pattern_scan', ('stored',)), ('screener2', ('catalog', 'meta', 'screens'))):
    code, t = ask(f'/api/v1/visitor/{tab}/index')
    if code != 200:
        print(tab, 'index', code)
        bad += 1
        continue
    files = ['file/' + k.removeprefix('file/') for k in json.loads(t)['files']]
    for p in dict.fromkeys(['index', *files, *more]):
        code, t = ask(f'/api/v1/visitor/{tab}/{p}')
        if code != 200:
            if p in more or p == 'index':
                print(tab, p, code)
                bad += 1
            continue
        n += 1
        hit = {x for x in WORD.findall(t) if x in STOCKS} if p not in MAY else set()
        firm = {f for f in FIRMS if f'"{f}"' in t}
        house = {x for x in re.findall(r'"([A-Z]{2})(?:"|-[DF]")', t) if x in BROKERS} if tab == 'broker_pnl' else set()
        if hit or firm or house:
            bad += 1
            print('LEAK', tab, p, sorted(hit)[:8], sorted(firm)[:4], sorted(house)[:8])
code, t = ask('/api/terminal/v1/bundle', {'ticker': 'BBCA', 'datasets': ['price', 'broker', 'events'], 'packs': True, 'references': ['brokers']})
got = json.loads(t)
for name, d in got['datasets'].items():
    if d.get('locked'):
        print('BBCA', name, 'locked', d.get('capability'))
        bad += 1
        continue
    for f in d['files']:
        _, x = ask(f['url'])
        doc = json.loads(x)
        n += 1
        old, house = [v for v in doc['d'] if v < '2025-09-01'], set(doc.get('b') or doc.get('broker') or ()) & set(BROKERS)
        bad += bool(old or house)
        print('BBCA', name, len(doc['d']), 'rows', doc['d'][0], 'to', doc['d'][-1], 'older', len(old), 'brokers named', sorted(house)[:5])
        if name == 'price' and known.get('price'):
            real = dict(zip(known['price']['d'], known['price']['c']))
            wrong = [v for v, c in zip(doc['d'], doc['c']) if v in real and real[v] != c]
            bad += bool(wrong)
            print('BBCA price: closes that differ from the published file', len(wrong))
_, x = ask(got['references']['brokers']['url'])
doc = json.loads(x)
rows = {**doc, 'known': None}
bad += bool(set(doc['code']) & set(BROKERS) or any(doc['name']))
print('broker list', len(doc['code']), 'rows, real codes in them', len(set(doc['code']) & set(BROKERS)), 'names in them', sum(1 for v in doc['name'] if v), '; to choose from', len(doc.get('known') or {}))
for path, body in (('/api/terminal/v1/files', {'ticker': 'BBCA', 'dataset': 'broker', 'years': [2026]}), ('/api/terminal/v1/history/broker?ticker=BBCA&from=2026-01-01&to=2026-12-31', None), ('/api/terminal/v1/files', {'ticker': 'BBCA', 'dataset': 'price', 'years': [2025]}),
                   ('/api/v1/radar/index', None), ('/api/v1/broker_pnl/index', None), ('/api/v1/corp_actions/index', None), ('/api/v1/leaderboard/index', None)):
    code, _ = ask(path, body)
    bad += code not in (401, 403, 404)
    print('by another way', path.split('?')[0], body and body['dataset'], code)
print(n, 'answers read,', bad, 'wrong')
sys.exit(bool(bad))
