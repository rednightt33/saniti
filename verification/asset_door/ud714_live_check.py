"""UD714 and UD716 (the user 2026-12-26), after the deploy: what terminal-api really answers, asked as edge-bff asks it (the gateway
key, private network). Read-only for the data; each /bundle writes its audit row, as a page's does.

- names and decimals: the asset list and the manifests of a sample hold the pair without its exchange and the source's decimals
  (ERRORS M1165, M1166), a stock's answer as before;
- the wait of an opening (ERRORS M1170): the request a page of everything's holder opens with (a stock, its files and the six
  lists), asked again and again after more than a minute in which nobody asked, so a state that a request had to read would be
old each time. Before the fix each of them read the bucket's region twice or three times (0.9-1.35 s).
It prints counts, names, decimals and milliseconds, never a price.

params.json: {"rounds": 5, "idle_s": 65}
  RUN_JOB_EXTRA_VARS='TERMINAL_URL=${{edge-bff.EDGE_TERMINAL_URL}} TERMINAL_PROXY_KEY=${{edge-bff.TERMINAL_PROXY_KEY}}' \\
    scripts/onboarding/run_job.sh verification/asset_door/ud714_live_check.py <params.json> <log>
"""
import gzip
import json
import os
import time
import urllib.request

P = json.load(open('params.json'))
LISTS = ['tickers', 'brokers', 'logos', 'fixed_income', 'assets', 'asset_logos']
problems = []


def ask(method, path, body=None):
    req = urllib.request.Request(os.environ['TERMINAL_URL'].rstrip('/') + '/api/terminal/v1' + path, method=method,
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={'x-terminal-proxy-key': os.environ['TERMINAL_PROXY_KEY'], 'content-type': 'application/json'})
    t = time.perf_counter()
    with urllib.request.urlopen(req, timeout=60) as r:
        out = json.loads(r.read())
    return out, round((time.perf_counter() - t) * 1000)


ref, _ = ask('GET', '/reference/assets')
with urllib.request.urlopen(ref['url'], timeout=60) as r:
    doc = json.loads(gzip.decompress(r.read()))
rows = [dict(zip(doc['columns'], x)) for x in zip(*(doc[c] for c in doc['columns']))]
bad = [r['ticker'] for r in rows if ':' in r['pair'] or not r['pair'].endswith(r['quote']) or type(r['price_decimals']) is not int]
problems += [f'the list: {t}' for t in bad]
print(json.dumps({'assets': len(rows), 'pairs_with_exchange_or_without_decimals': len(bad),
                  'pair_is_not_the_symbol': sum(not r['pair'].startswith(r['symbol']) for r in rows)}), flush=True)
by = {r['symbol']: r for r in rows}
for s in ('UNI', 'BTC', 'PEPE', 'USDC', 'LINK', 'SANC', 'XRP'):
    if s not in by:
        continue
    i = ask('POST', '/bundle', {'ticker': by[s]['ticker'], 'datasets': ['price']})[0]['instrument']
    print(json.dumps({'symbol': s, 'pair': i['pair'], 'decimals': i['price_decimals'], 'benchmark': (i['benchmark'] or {}).get('pair')}), flush=True)
    if (i['pair'], i['price_decimals']) != (by[s]['pair'], by[s]['price_decimals']) or ':' in (i['benchmark'] or {}).get('pair', ''):
        problems.append(f'{s}: the manifest and the list differ')
stock = {'ticker': 'BBCA', 'datasets': ['price', 'broker', 'events', 'yield'], 'packs': True, 'references': LISTS}
out, first = ask('POST', '/bundle', stock)
if out['kind'] != 'equity' or out['instrument'] or any(not out['references'][n].get('url') for n in LISTS):
    problems.append('BBCA is not answered as before')
# each of the service's two processes reads a ticker's manifest once per publication (0.45 s, as before crypto): asked for here, not in the rounds
warm = [ask('POST', '/bundle', stock)[1] for _ in range(P.get('warm', 12))]
times = []
for _ in range(P['rounds']):
    time.sleep(P['idle_s'])
    times.append(ask('POST', '/bundle', stock)[1])
print(json.dumps({'opening_first_ms': first, 'warming_ms': warm, f'opening_after_{P["idle_s"]}_s_idle_ms': times}), flush=True)
# one of them may meet a slow disk under the audit row's commit (ERRORS M1172: terminal-api logs it as grant_slow); a wait of the opening
# itself shows in most of them
if sorted(times)[len(times) // 2] > 250:
    problems.append(f'the openings wait: {times} ms')
print('VERDICT', 'PASS' if not problems else 'FAIL', json.dumps(problems[:10]), flush=True)
