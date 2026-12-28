"""The servers behind the two sites, asked in pairs over the private network (the user 2026-12-27: "Saya mau performance-nya sama seperti beta atau
main. Khususnya untuk baik free ataupun paid user"). A job of orc-test-runner, reads only:

  RUN_JOB_EXTRA_VARS='TA_KEY=${{terminal-api.TERMINAL_SERVICE_KEY_SCREENER_WORKER}} ST_LIVE=${{screener-table.SCREENER_TABLE_KEY}} ST_BETA=${{screener-table-beta.SCREENER_TABLE_KEY}}' \\
    scripts/onboarding/run_job.sh verification/page_load/two_sites_servers.py <params.json: {"stocks": 60, "rounds": 3}> <log>

terminal-api against terminal-api-live (the state, a stock's bundle, asked for the first time and again) and the new Screener's two engines (a screen).
Beta and live take turns, and who is first changes every time. Prints milliseconds only: never a key, an address of a file or a figure."""
import json
import os
import random
import statistics as st
import time
import urllib.error
import urllib.request

p = json.load(open('params.json'))
API = {'beta': 'http://terminal-api.railway.internal:8080/api/terminal/v1', 'live': 'http://terminal-api-live.railway.internal:8080/api/terminal/v1'}
TABLE = {'beta': ('http://screener-table-beta.railway.internal:8080', os.environ['ST_BETA']), 'live': ('http://screener-table.railway.internal:8080', os.environ['ST_LIVE'])}


def ask(url, headers, body=None):
    began = time.perf_counter()
    r = urllib.request.Request(url, method='POST' if body is not None else 'GET', data=None if body is None else json.dumps(body).encode(),
                               headers={'content-type': 'application/json', **headers})
    try:
        with urllib.request.urlopen(r, timeout=60) as a:
            raw, code = a.read(), a.status
    except urllib.error.HTTPError as e:
        raw, code = e.read(), e.code
    return (time.perf_counter() - began) * 1000, code, raw


def pair(name, call, n):
    """n(i) names the thing asked; call(site, thing) -> (ms, code)"""
    ms, codes, slow = {'beta': [], 'live': []}, {'beta': {}, 'live': {}}, []
    for i, thing in enumerate(n):
        for site in (('beta', 'live') if i % 2 else ('live', 'beta')):
            t, code, _ = call(site, thing)
            ms[site].append(t)
            codes[site][code] = codes[site].get(code, 0) + 1
            if t > 300:
                slow.append([site, i, thing if isinstance(thing, str) else '', round(t), time.strftime('%H:%M:%S', time.gmtime())])
    q = lambda v, x: round(sorted(v)[min(len(v) - 1, int(x * len(v)))], 1)
    print('OUT', json.dumps({'what': name, **{s: {'median': round(st.median(v), 1), 'p95': q(v, .95), 'most': round(max(v), 1), 'n': len(v), 'codes': codes[s]} for s, v in ms.items()}, 'over_300_ms': slow[:12]}))


K = {'x-terminal-proxy-key': os.environ['TA_KEY']}
t, code, raw = ask(API['beta'] + '/reference/tickers', K)
names = []
if code == 200:
    d = json.loads(raw)
    if 'url' in d:
        with urllib.request.urlopen(d['url'], timeout=60) as a:
            body = a.read()
        import gzip
        d = json.loads(gzip.decompress(body) if body[:2] == b'\x1f\x8b' else body)
    def codes(x):      # the file's own form does not matter here: every text of four capitals under a key or a column of tickers
        if isinstance(x, dict):
            for k, v in x.items():
                yield from ([v] if k == 'ticker' and isinstance(v, str) else v if k == 'ticker' and isinstance(v, list) else codes(v))
        elif isinstance(x, list):
            for v in x:
                yield from ([v[0]] if isinstance(v, list) and v and isinstance(v[0], str) else codes(v))
    names = sorted({c for c in codes(d) if isinstance(c, str) and len(c) == 4 and c.isalpha() and c.isupper()})
print('OUT', json.dumps({'tickers': len(names), 'reference': code}))
random.seed(27)
pick = random.sample(names, min(p['stocks'], len(names))) if names else ['BBCA', 'BBRI', 'TLKM', 'ASII', 'BMRI', 'ANTM', 'ADRO', 'MDKA']
pair('state', lambda s, x: ask(API[s] + '/state', K), range(30))
bundle = lambda s, x: ask(API[s] + '/bundle', K, {'ticker': x, 'datasets': ['price', 'broker', 'events'], 'packs': True})
pair('bundle, a stock not asked before', bundle, pick)
for r in range(p['rounds'] - 1):
    pair(f'bundle again, round {r + 2}', bundle, pick)
screen = lambda s, x: ask(TABLE[s][0] + '/v1/screen', {'x-screener-table-key': TABLE[s][1]}, x)
qs = [{'logic': 'all', 'need': 1, 'conds': [{'id': 'a', 'i': 'I13', 'f': 'n1', 'op': 'lt', 'v': v, 'p': {}}], 'uni': {}} for v in range(20, 80, 2)]
pair('a screen of one condition', screen, qs)
print('JOB_DONE')
