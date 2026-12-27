"""EXEC-CRYPTO-PAGES T2, after the deploy: what terminal-api really answers for the asset shelf, read as edge-bff asks it
(the gateway key, private network), on the published files. Read-only for the data; each /bundle writes its audit row in
terminal.access_log, as a page's does (that row is itself a check: migration 20261225_030).

- the lists `assets` and `asset_logos`: every asset once, each code by the asset rule, a logo for each;
- POST /bundle for a sample of assets (the first, the last, some between, the codes that are no plain symbol), on D and on
  each intraday timeframe the asset has: the instrument's market and benchmark, every file's sha256, size, rows, order,
  no candle whose high is under its low or whose price is not above 0, the last day;
- a stock (BBCA) beside them: its answer is an equity's, `instrument` empty, its files as before;
- a code no shelf holds: 404, no file.
It prints counts, dates and names only, never a price.

params.json: {"sample": 12}
  RUN_JOB_EXTRA_VARS='TERMINAL_URL=${{edge-bff.EDGE_TERMINAL_URL}} TERMINAL_PROXY_KEY=${{edge-bff.TERMINAL_PROXY_KEY}}' \\
    scripts/onboarding/run_job.sh verification/asset_door/t2_live_check.py <params.json> <log>
"""
import gzip
import hashlib
import json
import os
import re
import time
import urllib.error
import urllib.request

P = json.load(open('params.json'))
CODE = re.compile(r'^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$')
problems, bad = [], lambda what: problems.append(what)


def ask(method, path, body=None):
    req = urllib.request.Request(os.environ['TERMINAL_URL'].rstrip('/') + '/api/terminal/v1' + path, method=method,
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={'x-terminal-proxy-key': os.environ['TERMINAL_PROXY_KEY'], 'content-type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read())
        except ValueError:
            return e.code, None


def read(f):
    for wait in (2, 4, 8, None):
        try:
            with urllib.request.urlopen(f['url'], timeout=60) as r:
                raw = r.read()
            break
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if wait is None:
                raise
            time.sleep(wait)
    if hashlib.sha256(raw).hexdigest() != f['sha256'] or len(raw) != f['bytes']:
        bad(f"a file is not the one announced: {f['url'].split('?')[0].rsplit('/', 3)[1:]}")
    return json.loads(gzip.decompress(raw))


def candles(name, docs, t):
    rows, last = 0, None
    for doc in docs:
        cols = [doc[c] for c in (t, 'o', 'h', 'l', 'c', 'v')]
        if len({len(c) for c in cols}) != 1:
            bad(f'{name}: columns of different lengths')
        for d, o, h, l, c, v in zip(*cols):
            if last is not None and d <= last:
                bad(f'{name}: {d} after {last}')
            if not (l > 0 and h >= max(o, c, l) and l <= min(o, c) and v >= 0):
                bad(f'{name}: a candle that cannot be, {d}')
            last = d
            rows += 1
    return rows, last


def lists():
    out = {}
    for name in ('assets', 'asset_logos'):
        status, f = ask('GET', f'/reference/{name}')
        if status != 200:
            bad(f'reference {name}: {status} {(f or {}).get("error")}')
            return None
        out[name] = read(f)
    return out


started, refs = time.time(), lists()
if refs:
    a = refs['assets']
    codes = a['ticker']
    print('OUT', json.dumps({'assets': len(codes), 'distinct': len(set(codes)), 'markets': sorted(set(a['market'])), 'venues': len(set(a['venue'])),
                             'logos': len(refs['asset_logos']['ticker']), 'last': sorted(set(a['last']))[-1]}), flush=True)
    if len(codes) != len(set(codes)) or not all(CODE.match(c) for c in codes):
        bad('the asset list holds a code twice or outside the rule')
    without = sorted(set(codes) - set(refs['asset_logos']['ticker']))
    if without:
        bad(f'without a logo: {len(without)} {without[:5]}')
    ranked = [c for _, c in sorted(zip(a['rank'], codes), key=lambda x: (x[0] is None, x[0]))]
    n = P.get('sample', 12)
    odd = [c for c, s in zip(codes, a['symbol']) if c.split(':', 1)[1] != s][:3]
    sample = list(dict.fromkeys(ranked[:2] + [c for c in ('CRYPTO:PEPE',) if c in codes] + odd + ranked[::max(1, len(ranked) // n)] + ranked[-1:]))
    has = dict(zip(codes, a['timeframes']))
    for code in sample:
        seen = {}
        for tf in [None, *has[code]]:
            status, b = ask('POST', '/bundle', {'ticker': code, 'datasets': ['price'], 'packs': True, **({'timeframe': tf} if tf else {})})
            if status != 200:
                bad(f'{code} {tf or "D"}: {status} {(b or {}).get("error")}')
                continue
            i = b.get('instrument') or {}
            m, bench = i.get('market') or {}, i.get('benchmark')
            if (m.get('days_per_year'), m.get('days_per_week'), m.get('timezone')) != (365, 7, 'UTC') or not m.get('name'):
                bad(f'{code}: market {m}')
            if (bench or {}).get('ticker') != (None if code == 'CRYPTO:BTC' else 'CRYPTO:BTC'):
                bad(f'{code}: benchmark {bench}')
            if tf:
                f = b['datasets']['intraday']
                rows, last = candles(f'{code} {tf}', [read(x) for x in f['files']], 't')
                seen[tf] = rows
                if not rows:
                    bad(f'{code} {tf}: no candle')
            else:
                f = b['datasets']['price']
                rows, last = candles(f'{code} D', [read(x) for x in f['files']], 'd')
                seen['D'], seen['through'] = rows, last
                if last != f['data_through']:
                    bad(f'{code}: the last day {last}, announced {f["data_through"]}')
        print('OUT', json.dumps({code: seen}), flush=True)
status, b = ask('POST', '/bundle', {'ticker': 'BBCA', 'datasets': ['price', 'broker', 'events'], 'packs': True, 'references': ['tickers', 'logos']})
if status != 200 or b.get('kind') != 'equity' or b.get('instrument') is not None or not b['datasets']['price']['files'] or not b['datasets']['broker']['files']:
    bad(f'BBCA: {status}, kind {(b or {}).get("kind")}, instrument {(b or {}).get("instrument")}')
else:
    rows, last = candles('BBCA D', [read(x) for x in b['datasets']['price']['files']], 'd')
    print('OUT', json.dumps({'BBCA': {'D': rows, 'through': last, 'broker_files': len(b['datasets']['broker']['files'])}}), flush=True)
status, b = ask('POST', '/bundle', {'ticker': 'CRYPTO:NOTTHERE', 'datasets': ['price'], 'packs': True})
if status != 404:
    bad(f'a code no shelf holds: {status}')
for x in problems[:40]:
    print('ERR', x, flush=True)
print('VERDICT', 'PASS' if not problems else f'FAIL {len(problems)}', f'{time.time() - started:.0f}s', flush=True)
print('JOB_DONE', flush=True)
