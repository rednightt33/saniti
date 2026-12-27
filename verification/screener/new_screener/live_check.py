"""EXEC-SCREENER-SIMPLE: the screener-table service as it runs on Railway, asked over the private network as edge-bff asks it. A job of orc-test-runner (it reads no database):

  RUN_JOB_EXTRA_VARS='ST_KEY=${{screener-table.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/new_screener/live_check.py <params.json: {}> <log>

With the pair OLD_KEY=${{screener-worker.SCREENER_WORKER_KEY}} and the extra file apps/edge-bff/screener/src/core/presets.json it also asks the current Screener the presets both have and compares the stocks.

Prints the dates, how many stocks pass each preset, one condition on each timeframe, the refusals, and how long the answers took. Counts and times only, never a key."""
import gzip
import json
import os
import time
import urllib.error
import urllib.request

BASE, KEY = 'http://screener-table.railway.internal:8080', os.environ['ST_KEY']


def ask(method, path, body=None, key=KEY):
    began = time.monotonic()
    request = urllib.request.Request(BASE + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                     headers={'content-type': 'application/json', 'x-screener-table-key': key})
    try:
        with urllib.request.urlopen(request, timeout=30) as r:
            status, answer = r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        status, answer = e.code, json.loads(e.read() or b'{}')
    return status, answer, round((time.monotonic() - began) * 1000, 1)


def out(name, **x):
    print('OUT ' + json.dumps({'q': name, **x}), flush=True)


bad = []
_, health, _ = ask('GET', '/health')
out('health', **{k: health.get(k) for k in ('table', 'calculating', 'failures', 'last_error', 'rss_mb')})
status, cat, ms = ask('GET', '/v1/catalog')
out('catalog', status=status, ms=ms, indicators=len(cat.get('indicators', [])), presets=len(cat.get('presets', [])))
status, meta, ms = ask('GET', '/v1/meta?liquid=0')
out('meta', status=status, ms=ms, table=meta.get('table'), price=meta.get('price'), broker=meta.get('broker'), total=meta.get('total'), frames=meta.get('frames'))
by = {i['id']: i for i in cat['indicators']}
UNI = {'idx': [], 'sec': [], 'ind': [], 'grp': [], 'cap': [None, None], 'adv': 1, 'price': 50, 'stale': False, 'brk': False, 'radar': {}, 'liquid': False}


def cond(n, q, tf='daily'):
    """a preset's condition as the page sends it (screener2/src/page.ts fromPre)"""
    i = by[q['i']]
    place = lambda k, t: next(x for x, o in enumerate(next(p for p in i['p'] if p['k'] == k)['o']) if o['t'] == t)  # noqa: E731
    p = {x['k']: x['d'] for x in i['p']} | {k: place(k, t) for k, t in (q.get('p') or {}).items()}
    return {'id': f'c{n}', 'i': q['i'], 'f': q['f'], 'op': q['op'], 'v': q.get('v', 0), 'v2': q.get('v2'), 'n': q.get('n', 5), 'p': p, 'sh': q.get('sh', 0), 'br': q.get('br', 'YP'),
            'two': place('period', q['two']) if q.get('two') else 0, 'pick': '', 'tf': tf}


status, a, ms = ask('POST', '/v1/screen', {'logic': 'all', 'need': 1, 'conds': [], 'uni': {}})
rows = a.get('rows', [])
usual = {'line of 31': sum(len(r.get('line') or '') == 31 for r in rows), '30 days': sum(r.get('d30') is not None for r in rows), '5 days': sum(r.get('d5') is not None for r in rows), 'volume': sum(r.get('vol') is not None for r in rows)}
out('the usual columns', stocks=len(rows), ms=ms, **usual)
bad += [k for k, n in usual.items() if n < .95 * max(1, len(rows))]
# every stock's price is a number (ERRORS M1486: the day its broker data ends was written over it), and a history's questions again (UD938): no model is asked
odd = [r['t'] for r in rows if not isinstance(r.get('last'), (int, float))]
_, cheap, _ = ask('POST', '/v1/screen', {'logic': 'all', 'need': 1, 'conds': [], 'uni': {'price': 1}})
late = [r for r in rows if r.get('note')]
out('prices', stocks=len(rows), not_a_number=odd, priced_from_1=cheap.get('match'), with_a_note=len(late), some=[[r['t'], r['last'], r['note'][:40]] for r in late[:4]])
bad += ['a price that is no number'] * bool(odd) + ['price from 1 leaves stocks out'] * (cheap.get('match') != len(rows))
rsi = {'conds': [{'id': 'c1', 'i': 'I13', 'f': 'n1', 'op': 'lt', 'v': 55}], 'uni': {}}
status, again, ms = ask('POST', '/v1/ask/again', {'turns': [{'kind': 'screen', 'ask': rsi}, {'kind': 'stock', 'stock': 'BBCA'}, {'kind': 'days', 'stock': 'PWON', 'ask': rsi}, {'kind': 'screen', 'ask': {'conds': [{'id': 'c1', 'i': 'GONE', 'f': 'n1', 'op': 'lt', 'v': 1}]}}]})
xs = again.get('answers', [])
out('a history again', status=status, ms=ms, kinds=[x['kind'] for x in xs], found=xs[0]['answer']['match'] if xs else None, words=[w['text'] for w in xs[0]['words']['conds']] if xs else None)
bad += ['a history again'] * ([x['kind'] for x in xs] != ['screen', 'stock', 'days', 'gone'])
# what the check round of 2026-12-26 found, on the real table (ERRORS M1258, M1260)
def passed(i, f, op, v=None, p=None, uni=None):
    d = next(x for x in cat['indicators'] if x['id'] == i)
    c = {'id': 'a', 'i': i, 'f': f, 'op': op, 'v': v, 'n': 1, 'p': {**{q['k']: q['d'] for q in d['p']}, **(p or {})}}
    status, a, _ = ask('POST', '/v1/screen', {'logic': 'all', 'need': 1, 'conds': [c], 'uni': uni or {}})
    return {r['t']: r['cells']['a'] for r in a.get('rows', []) if r['cells']['a']['ok']} if status == 200 else {}
round1 = {
    'position over 50 is above the middle': all(passed(i, 'n1', 'gt', 50).keys() == passed(i, 'l2', 'ab').keys() for i in ('I27', 'I10', 'I11')),
    'under the low line is under it': all(x['v'] < 0 for x in passed('I10', 'l3', 'be').values()),
    'unexplained move has figures': len(passed('FL61', 'n1', 'gt', -1e9)) > 500,
    'top 3 brokers count every trade': len(passed('FL36', 'n1', 'gt', 25, {'who': 2, 'window': 3})) > 200,
    'no size without a cap': all(r.get('cap') is not None for r in ask('POST', '/v1/screen', {'conds': [], 'uni': {'cap': [None, 1]}})[1].get('rows', [])),
    'an operator that is none is refused': ask('POST', '/v1/screen', {'conds': [{'id': 'a', 'i': 'I13', 'f': 'n1', 'op': 'toString', 'v': 1, 'p': {}}], 'uni': {}})[0] == 400,
    'another list of indicators is refused': ask('POST', '/v1/screen', {'shape': 'x', 'conds': [], 'uni': {}})[0] == 409,
}
out('the check round', **round1)
bad += [k for k, ok in round1.items() if not ok]

# the Radar's result days (UD928): what a list says of days in a row is what its days say
def radar(pick, back, liquid=False):
    status, a, _ = ask('POST', '/v1/screen', {'logic': 'all', 'need': 0, 'conds': [], 'uni': {'radar': pick, 'radar_day': back, 'liquid': liquid}})
    return {r['t'] for r in a['rows']} if status == 200 else None
rd, more = meta.get('radar_days') or [], meta.get('radar_more') or {}
odd, seen = [], 0
for f in cat['radar']:
    lv = f['lv'][min(1, len(f['lv']) - 1)][0]
    for k in range(min(4, len(rd) - 1)):
        now, was = radar({f['id']: lv}, k), radar({f['id']: lv}, k + 1)
        two, new, near = radar({f['id']: {'l': lv, 'run': '2'}}, k), radar({f['id']: {'l': lv, 'run': 'new'}}, k), radar({f['id']: {'l': lv, 'near': True}}, k)
        seen += len(now or ())
        if None in (now, was, two, new, near) or two != now & was or new != now - was or near & now or near & was: odd.append([f['id'], rd[k], len(two or ()), len((now or set()) & (was or set()))])
    if more and more[f['id']][lv]['near'] != len(radar({f['id']: {'l': lv, 'near': True}}, 0)): odd.append([f['id'], 'count'])
out('the radar days', days=len(rd), newest=rd[:2], seen=seen, odd=odd)
if odd or len(rd) < 2: bad.append('the radar days')
times = []
for p in cat['presets']:
    status, a, ms = ask('POST', '/v1/screen', {'logic': 'all', 'need': 1, 'conds': [cond(n, q) for n, q in enumerate(p['c'])], 'uni': {**UNI, **p.get('u', {})}})
    times.append(ms)
    out('preset ' + p['id'], status=status, match=a.get('match'), eligible=a.get('eligible'), ms=ms, **({'error': a.get('error')} if status != 200 else {}))
    if status != 200:
        bad.append(p['id'])
rsi = next(i for i in cat['indicators'] if i['id'] == 'I13')
for tf in meta.get('timeframes', []):
    status, a, ms = ask('POST', '/v1/screen', {'logic': 'all', 'need': 1, 'conds': [cond(0, {'i': 'I13', 'f': rsi['f'][0]['k'], 'op': 'lt', 'v': 30}, tf)], 'uni': UNI})
    times.append(ms)
    out('RSI under 30, ' + tf, status=status, match=a.get('match'), ms=ms)
    if status != 200:
        bad.append(tf)
status, a, _ = ask('POST', '/v1/screen', {'logic': 'all', 'need': 1, 'conds': [{**cond(0, {'i': 'I13', 'f': rsi['f'][0]['k'], 'op': 'lt'}), 'v': None}], 'uni': UNI})
out('no number', status=status, code=(a.get('error') or {}).get('code'))
bad += [] if status == 400 else ['no number']
status, a, _ = ask('GET', '/v1/meta', key='x' * 64)
out('a wrong key', status=status)
bad += [] if status == 401 else ['key']


def old(definition, n):
    """the current Screener's worker on the same presets.json (an extra file of the job); it may be asleep: asked again for two minutes"""
    body = {'schema_version': 1, 'client_order': {'page': 'livecheck00000001', 'seq': n}, 'definition': definition,
            'context': {'rights': ['flow_point_in_time'], 'allow': dict.fromkeys(('indicator', 'flow_indicator', 'candle_pattern', 'screener_metric', 'timeframe'), '*')}}   # the administrator's, as edge-bff sends it
    for _ in range(24):
        try:
            request = urllib.request.Request('http://screener-worker.railway.internal:8080/v1/run', method='POST', data=json.dumps(body).encode(), headers={
                'content-type': 'application/json', 'x-screener-worker-key': os.environ['OLD_KEY'], 'x-screener-owner': '0' * 16})
            with urllib.request.urlopen(request, timeout=60) as r:
                raw = r.read()
                return r.status, json.loads(gzip.decompress(raw) if raw[:2] == b'\x1f\x8b' else raw)
        except urllib.error.HTTPError as e:
            if e.code != 503:
                return e.code, json.loads(e.read() or b'{}')
        except urllib.error.URLError:
            pass
        time.sleep(5)
    return 503, {}


if os.environ.get('OLD_KEY'):
    mine, same, stocks = {p['id']: p for p in cat['presets']}, 0, 0
    for n, p in enumerate([p for p in json.load(open('presets.json'))['presets'] if p['id'] in mine], 1):
        d = p['definition']
        status, a = old(d, n)
        uni = {**UNI, **mine[p['id']].get('u', {})}                # what the page asks with: the preset's own filters over the page's
        _, b, _ = ask('POST', '/v1/screen', {'logic': 'all', 'need': 1, 'conds': [cond(k, q) for k, q in enumerate(mine[p['id']]['c'])], 'uni': uni})
        was, now = ({r['ticker'] for r in a.get('rows', []) if r['status'] == 'match'}, {r['t'] for r in b['rows'] if not r['near']})
        same, stocks = same + (was == now and status == 200), stocks + len(was)
        out('old and new ' + p['id'], status=status, old=len(was), new=len(now), eligible=[a.get('universe', {}).get('eligible'), b['eligible']], only_old=len(was - now), only_new=len(now - was),
            examples=sorted(was ^ now)[:6], old_data=(a.get('data') or {}).get('price_through') or a.get('error', {}).get('code'))
        if status != 200 or was != now:
            bad.append('old and new ' + p['id'])
    out('presets alike', same=same, of=n, stocks=stocks)
times.sort()
out('times', n=len(times), median=times[len(times) // 2], longest=times[-1])
print('VERDICT ' + ('PASS' if not bad else 'FAIL ' + json.dumps(bad)), flush=True)
print('JOB_DONE LIVE_CHECK', flush=True)
