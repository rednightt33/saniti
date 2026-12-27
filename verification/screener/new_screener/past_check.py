"""UD948 and UD957 on Railway: what the service answers about a figure against a stock's own past and about the lines of a pattern, over the private network. A job of orc-test-runner that reads no database:

  RUN_JOB_EXTRA_VARS='ST_KEY=${{screener-table-beta.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/new_screener/past_check.py <params.json: {}> <log>

Every indicator that has such a comparison is asked with each of them and the settings a person starts with; it prints how many stocks pass and how many have a figure, never which. Counts and times only, never a key."""
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

BASE, KEY = 'http://screener-table-beta.railway.internal:8080', os.environ['ST_KEY']


def ask(method, path, body=None):
    began = time.monotonic()
    request = urllib.request.Request(BASE + path, method=method, data=None if body is None else json.dumps(body).encode(), headers={'content-type': 'application/json', 'x-screener-table-key': KEY})
    try:
        with urllib.request.urlopen(request, timeout=30) as r:
            return r.status, json.loads(r.read()), round((time.monotonic() - began) * 1000, 1)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}'), round((time.monotonic() - began) * 1000, 1)


def out(name, **x):
    print('OUT ' + json.dumps({'q': name, **x}), flush=True)


bad = []
_, health, _ = ask('GET', '/health')
out('health', **{k: health.get(k) for k in ('ok', 'table', 'calculating', 'failures', 'last_error', 'rss_mb')})
_, cat, ms = ask('GET', '/v1/catalog')
_, meta, _ = ask('GET', '/v1/meta?liquid=0')
out('meta', ms=ms, table=meta.get('table'), price=meta.get('price'), broker=meta.get('broker'), trade=meta.get('trade'), waiting=[k for k in meta.get('waiting', []) if '!' in k][:12])
for i in cat['indicators']:
    for f in i['f']:
        for kind, (v, days) in (f.get('past') or {}).items():
            p = {**{x['k']: x['d'] for x in i['p']}, **f.get('start', {})}
            found = {}
            for op in ('gt', 'lt') + (('no',) if kind == 'sd' else ()):
                c = {'id': 'a', 'i': i['id'], 'f': f['k'], 'op': op, 'v': None if v is None else 100 - v if kind == 'pct' and op == 'lt' else v, 'v2': None, 'n': 1, 'p': p, 'sh': 0, 'br': '', 'two': 0, 'pick': '', 'tf': 'daily', 'past': kind}
                status, a, ms = ask('POST', '/v1/counts', [{'logic': 'all', 'need': 1, 'conds': [c], 'uni': {}}])
                found[op] = a[0] if status == 200 else a.get('error', {}).get('message', status)
            ok = all(isinstance(x, int) for x in found.values()) and sum(found.values()) > 0
            if not ok:
                bad.append(f"{i['id']} {kind}")
            out(f"{i['id']}.{f['k']} {kind} {days}", ms=ms, ok=ok, **found)
# the lines of the patterns an answer shows
for tf in ('daily', '4h', '1h', '15m'):
    _, a, _ = ask('POST', '/v1/screen', {'logic': 'all', 'need': 1, 'uni': {}, 'conds': [{'id': 'a', 'i': 'cp_any_bullish', 'f': 's1', 'op': 'in', 'v': None, 'v2': None, 'n': 1, 'p': {}, 'sh': 0, 'br': '', 'two': 0, 'pick': 'active', 'tf': tf}]})
    ps = [{**x, 'stock': r['t']} for r in a.get('rows', []) for x in r['cells']['a'].get('pat', [])[:1]][:60]
    if not ps:
        out('patterns ' + tf, found=0)
        continue
    status, b, ms = ask('GET', '/v1/patterns/shapes?' + urllib.parse.urlencode([('p', ','.join(str('' if y is None else y) for y in (tf, x['stock'], x['k'], x['st'], x['b']))) for x in ps]))
    drawn = sum(bool(x and x['lines']) for x in b.get('shapes', []))
    out('patterns ' + tf, asked=len(ps), drawn=drawn, status=status, ms=ms)
    if drawn < len(ps):
        bad.append('patterns ' + tf)
out('result', bad=bad)
