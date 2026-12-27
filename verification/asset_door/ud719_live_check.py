"""UD718, UD719 (ERRORS M1173), after the deploy: how long terminal-api takes for the FIRST opening of a ticker, asked as edge-bff asks it (the
gateway key, private network): one /bundle each for tickers of both shelves taken at even steps of the lists, so nearly all are ones
nobody opened since the service started. Before the fix each such request read the manifest from the bucket's region (0.39-0.70 s).
Read-only for the data; each /bundle writes its audit row, as a page's does. Prints counts and milliseconds, never a price.

params.json: {"each": 30}
  RUN_JOB_EXTRA_VARS='TERMINAL_URL=${{edge-bff.EDGE_TERMINAL_URL}} TERMINAL_PROXY_KEY=${{edge-bff.TERMINAL_PROXY_KEY}}' \\
    scripts/onboarding/run_job.sh verification/asset_door/ud719_live_check.py <params.json> <log>
"""
import gzip
import json
import os
import time
import urllib.request

P = json.load(open('params.json'))


def ask(method, path, body=None):
    req = urllib.request.Request(os.environ['TERMINAL_URL'].rstrip('/') + '/api/terminal/v1' + path, method=method,
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={'x-terminal-proxy-key': os.environ['TERMINAL_PROXY_KEY'], 'content-type': 'application/json'})
    t = time.perf_counter()
    with urllib.request.urlopen(req, timeout=60) as r:
        out = json.loads(r.read())
    return out, round((time.perf_counter() - t) * 1000)


def codes(name):
    ref, _ = ask('GET', f'/reference/{name}')
    with urllib.request.urlopen(ref['url'], timeout=60) as r:
        doc = json.loads(gzip.decompress(r.read()))
    return doc['ticker']


problems = []
for name, sets in (('tickers', ['price', 'broker', 'events']), ('assets', ['price'])):
    every = codes(name)
    chosen = every[7::max(1, len(every) // P['each'])][:P['each']]
    times = []
    for t in chosen:
        out, ms = ask('POST', '/bundle', {'ticker': t, 'datasets': sets, 'packs': True})
        times.append(ms)
        if not out['datasets']['price']['files']:
            problems.append(f'{t}: no price file')
    s = sorted(times)
    print(json.dumps({'list': name, 'listed': len(every), 'asked': len(times), 'median_ms': s[len(s) // 2], 'p90_ms': s[int(len(s) * .9)], 'max_ms': s[-1],
                      'over_300_ms': sum(x > 300 for x in times), 'times': times}), flush=True)
print('VERDICT', 'PASS' if not problems else problems[:10])
print('JOB_DONE')
