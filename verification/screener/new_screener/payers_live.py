"""What brokers paid with settings of one's own (EXEC UD1175) and a part of an answer changed by hand (EXEC UD1174), asked of the beta's own service: no model, no database. The seconds of each, the first time and again, how long somebody else waited meanwhile, the service's memory, how many stocks, and the lines of a few
stocks for a comparison by hand. A job of orc-test-runner:

  RUN_JOB_EXTRA_VARS='ST_KEY=${{screener-table-beta.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/new_screener/payers_live.py <params.json> <log>

params.json: {"asks": [{"q": name, "i": "FL51", "p": {...}, "x": {"top": 6}, "br": "", "dates": [from, to], "only": [codes], "op": "lt", "v": 2, "change": {...}, "steps": [{...}]}], "show": [codes], "rest_s": 4, "screens": [{"q": name, "conds": [...]}]}. Never a key.

With "page": true an ask is also made as the Screener page makes it (/v1/screen), and the two lists are laid side by side. `screens` are asked as that page saved them: how many pass, and one short sum of every stock with its figures, to be held against the same questions before a deploy.
An ask with "every": true is of every stock, the seldom traded too, and with "each": true it prints each stock with its figures, so that two runs can be laid side by side stock by stock. "as_of": day asks as of a past day. `top`: [{"q": name, "body": {...}}] asks for the largest brokers (/v1/said/brokers), once each, for what the first one waits for.
`menus`: [[indicator, filter], ...] asks for the menus of six conditions at a time in one request and prints the unit each number has there."""
import hashlib
import json
import os
import threading
import time
import urllib.error
import urllib.request

BASE, KEY = 'http://screener-table-beta.railway.internal:8080', os.environ['ST_KEY']


def told(a):
    """Every stock of an answer with its figures, in one short sum."""
    rows = sorted([r['t'], [c.get('w') or c.get('v') for c in r['cells'].values()]] for r in a.get('rows') or [])
    return hashlib.sha256(json.dumps(rows).encode()).hexdigest()[:10]


def ask(path, body=None):
    request = urllib.request.Request(BASE + path, method='GET' if body is None else 'POST', data=None if body is None else json.dumps(body).encode(),
                                     headers={'content-type': 'application/json', 'x-screener-table-key': KEY, 'x-screener-owner': '7' * 16})
    t = time.time()
    try:
        with urllib.request.urlopen(request, timeout=80) as r:
            return r.status, json.loads(r.read()), round(time.time() - t, 2)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}'), round(time.time() - t, 2)
    except (TimeoutError, OSError) as e:
        return 0, {'error': repr(e)[:80]}, round(time.time() - t, 2)


class Beside:
    """Somebody else at the same time: asks for the service's health again and again, and keeps the longest wait and the most memory it was told."""
    def __enter__(self):
        self.wait, self.rss, self.on = 0.0, 0, True
        self.t = threading.Thread(target=self.go)
        self.t.start()
        return self

    def go(self):
        while self.on:
            _, h, s = ask('/health')
            self.wait, self.rss = max(self.wait, s), max(self.rss, h.get('rss_mb') or 0)
            time.sleep(.02)

    def __exit__(self, *_):
        self.on = False
        self.t.join()


P = json.load(open('params.json'))
print('OUT', json.dumps({'health': ask('/health')[1]}))
for k, x in enumerate(P['asks']):
    # one person's ten seconds hold some six questions that are worked out (src/charge.ts): more of them in a row are refused, which is no answer
    time.sleep(P.get('rest_s', 0) if k else 0)
    cond = {'id': 'c1', 'i': x['i'], 'f': x.get('f', 'n1'), 'op': x.get('op', 'lt'), 'v': x.get('v', 2), 'v2': None, 'n': 1, 'p': x['p'], 'br': x.get('br', ''), 'tf': 'daily', **({'x': x['x']} if x.get('x') else {}),
            **({'dates': {'from': x['dates'][0], 'to': x['dates'][1]}} if x.get('dates') else {})}
    beside = [{**{k: v for k, v in cond.items() if k in ('i', 'p', 'br', 'x', 'dates', 'tf')}, 'f': f} for f in ('n2', 'w1')] if x['i'] == 'FL51' else []
    held = {'ask': {'conds': [cond], 'uni': {'adv': None if x.get('only') or x.get('every') else 1, 'only': x.get('only', [])}, 'aside': 1, **({'as_of': x['as_of']} if x.get('as_of') else {}), **({'cols': beside} if beside else {})}}
    for go in (1, 2):
        with Beside() as other:
            code, a, s = ask('/v1/ask/change', held)
        out = {'q': x['q'], 'go': go, 'code': code, 's': s, 'others_s': other.wait, 'rss_mb': other.rss, 'match': (a.get('answer') or {}).get('match'), 'of': (a.get('answer') or {}).get('eligible')}
        if go == 1:
            rows = (a.get('answer') or {}).get('rows') or []
            out['rows'] = [[r['t'], r['last'], *[(c.get('w') or c.get('v')) for c in r['cells'].values()]] for r in rows if r['t'] in P.get('show', [])][:6] or [[r['t'], r['last'], *[(c.get('w') or c.get('v')) for c in r['cells'].values()]] for r in rows[:2]]
            out['says'] = [w['text'] for w in (a.get('words') or {}).get('conds', [])] or a.get('error')
            out['aside'] = [[y['t'], y['why']] for y in (a.get('answer') or {}).get('aside') or [] if y['why'] != 'trade'][:6]
            out['sum'] = told(a.get('answer') or {})
            if x.get('each'):
                print('OUT', json.dumps({'each': x['q'], 'rows': sorted([r['t'], *[(c.get('w') or c.get('v')) for c in r['cells'].values()]] for r in rows)}, separators=(',', ':')))
            if x.get('page'):
                gone = (a.get('answer') or {}).get('aside') or []       # as "Open in Screener" opens it (ai_screener/src/view.ts, forScreener): what the answer set aside stays out there by that page's own two ways
                torn = [y['t'] for y in gone if y['why'] == 'price']
                c2, b, s2 = ask('/v1/screen', {'logic': 'all', 'need': 1, 'conds': [cond], 'uni': {**held['ask']['uni'], **({'stale': True} if any(y['why'] == 'trade' for y in gone) else {}), **({'not': {'only': torn}} if torn else {})}})
                out['page'] = {'code': c2, 's': s2, 'match': b.get('match'), 'same': {r['t'] for r in b.get('rows') or []} == {r['t'] for r in rows}, 'error': b.get('error')}
        print('OUT', json.dumps(out))
    if x.get('change') and code == 200:
        now = {'ask': a['ask']}
        code, m, s = ask('/v1/ask/parts', {**now, 'part': {'k': 'cond', 'v': 'c1'}})
        print('OUT', json.dumps({'menu': [r['t'] for r in m.get('rows', [])], 's': s, 'code': code}))
        code, b, s = ask('/v1/ask/change', {**now, 'first': now, 'change': x['change']})
        print('OUT', json.dumps({'changed': b.get('hand'), 's': s, 'code': code, 'match': (b.get('answer') or {}).get('match'), 'cols': [[c.get('x'), c.get('p')] for c in (b.get('ask') or {}).get('cols', [])], 'error': b.get('error')}))
    # one change after the other, as the "+" and the menus of a chip make them; "$new" is what was added last
    first = now = {'ask': a.get('ask')}
    new = ''
    for step in x.get('steps', []) if code == 200 else []:
        had = {c['id'] for k in ('conds', 'cols') for c in now['ask'].get(k) or []}
        code, b, s = ask('/v1/ask/change', {**now, 'first': first, 'change': {**step, 'v': new if step['v'] == '$new' else step['v']}})
        if code == 200:
            now = {'ask': b['ask']}
            new = next((c['id'] for k in ('conds', 'cols') for c in now['ask'].get(k) or [] if c['id'] not in had and c.get('f') not in ('n2', 'w1')), new)
        print('OUT', json.dumps({'step': step, 's': s, 'code': code, 'match': (b.get('answer') or {}).get('match'), 'hand': b.get('hand'), 'says': [w['text'] for w in (b.get('words') or {}).get('conds', [])], 'columns': [w['text'] for w in (b.get('words') or {}).get('cols') or []], 'error': b.get('error')}))
for x in P.get('screens', []):
    time.sleep(P.get('rest_s', 0))
    code, a, s = ask('/v1/screen', {'logic': 'all', 'need': 1, 'conds': x['conds'], 'uni': {'adv': 1, 'only': []}})
    print('OUT', json.dumps({'saved': x['q'], 'code': code, 's': s, 'match': a.get('match'), 'of': a.get('eligible'), 'sum': told(a), 'error': a.get('error')}))
# the menus of an answer in one request, as the page asks for them before a chip is pressed, and the unit each number has there (CRITERIA_UD1175_3.md, D2 and D3)
if P.get('menus'):
    conds = [{'id': f'm{k}', 'i': i, 'f': f, 'op': 'gt', 'v': 0, 'v2': None, 'n': 1, 'p': {}, 'tf': 'daily'} for k, (i, f) in enumerate(P['menus'])]
    for at in range(0, len(conds), 6):
        some = conds[at:at + 6]
        body = {'ask': {'logic': 'all', 'need': 1, 'conds': some, 'uni': {}}, 'parts': [{'k': 'cond', 'v': c['id']} for c in some]}
        code, b, s = ask('/v1/ask/parts', body)
        units = {f"{c['i']}.{c['f']}": next(((r.get('any') or {}).get('u', '') for r in m['menu']['rows'] if r['k'] == 'v'), None) for c in some for m in b.get('menus', []) if m['v'] == c['id']}
        print('OUT', json.dumps({'menus': len(b.get('menus', [])), 'of': len(some), 'code': code, 's': s, 'units': units, 'error': b.get('error') if code != 200 else None}, ensure_ascii=False))
for x in P.get('top', []):
    time.sleep(P.get('rest_s', 0))
    with Beside() as other:
        code, a, s = ask('/v1/said/brokers', x['body'])
    print('OUT', json.dumps({'top': x['q'], 'code': code, 's': s, 'others_s': other.wait, 'rss_mb': other.rss, 'sum': hashlib.sha256(json.dumps(a, sort_keys=True).encode()).hexdigest()[:10], 'error': a.get('error') if code != 200 else None}))
print('OUT', json.dumps({'health': ask('/health')[1]}))
print('JOB_DONE')
