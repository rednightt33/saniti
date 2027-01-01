"""Questions asked of the beta's AI Screener as its page asks them (POST /v1/ask over the private network), follow-ups with the conversation the page would send. A job of orc-test-runner; it reads no database. Each question costs what it costs on the page (model and
level of params.json; without them the page's own first model on "low"). Never more than MOST questions, none asked twice.

  RUN_JOB_EXTRA_VARS='ST_KEY=${{screener-table-beta.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/new_screener/ask_live.py <params.json: verification/screener/ask_trial/audit60.json> <log>

The answers hold market data: they stand in the log alone, packed (`unpack` reads them back), and never go into Git. Never a key."""
import base64
import gzip
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from threading import Event

BASE, MOST, PIECE = 'http://screener-table-beta.railway.internal:8080', 60, 3000


def call(path, body, owner):
    began = time.monotonic()
    request = urllib.request.Request(BASE + path, method='POST' if body is not None else 'GET', data=None if body is None else json.dumps(body).encode(),
                                     headers={'content-type': 'application/json', 'x-screener-table-key': os.environ['ST_KEY'], 'x-screener-owner': owner})
    try:
        with urllib.request.urlopen(request, timeout=90) as r:
            return r.status, json.loads(r.read()), round((time.monotonic() - began) * 1000)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}'), round((time.monotonic() - began) * 1000)


def turn(q, r):
    """One answer as the page's `turns` sends it with the next question (ai_screener/src/page.ts)."""
    k = r.get('kind')
    if k == 'screen':
        return {'q': q, 'ask': r['ask'], **({'top': [x['t'] for x in r['answer']['rows'][:5]]} if r['answer']['match'] else {})}
    if k == 'ask':
        return {'q': q, 'said': r['question']}
    if k == 'table':
        return {'q': q, 'ask': r['ask'], 'table': r['table']}
    if k == 'measure':
        return {'q': q, 'ask': r['ask'], 'measure': r['measure']}
    if k == 'days':
        return {'q': q, 'stock': r['stock'], 'ask': r['ask'], **{x: r[x] for x in ('alike', 'seek') if r.get(x)}, **({'term': {k: r['term'][k] for k in ('w', 'at', 'i', 'near', 'st', 'n') if r['term'].get(k) is not None}} if r.get('term') else {})}
    if k == 'stock':
        return {'q': q, 'stock': r['stock'], **{x: r[x] for x in ('part', 'over') if r.get(x)}}
    if k == 'test':
        return {'q': q, 'ask': r['ask'], 'test': r['test']}
    if k == 'cannot':
        return {'q': q, 'kind': 'cannot', 'said': '. '.join(x for x in (', '.join(r['missing']), r['note']) if x)}
    if k == 'explain':
        return {'q': q, 'kind': 'explain', 'said': ', '.join(x['n'] for x in r['items'])}
    return None


def pack(name, x):
    data = base64.b64encode(gzip.compress(json.dumps(x, ensure_ascii=False).encode())).decode()
    n = -(-len(data) // PIECE)
    for k in range(n):
        print(f'Z {name} {k} {n} {data[k * PIECE:(k + 1) * PIECE]}', flush=True)
        time.sleep(.01)


def unpack(lines):
    """{name: answer} of a log's lines, in whatever order they came."""
    found = {}
    for line in lines:
        if ' ' in line and (p := line[line.find('Z '):].split(' ')) and p[0] == 'Z' and len(p) >= 5:
            found.setdefault(p[1], {})[int(p[2])] = (int(p[3]), p[4].strip())
    return {k: json.loads(gzip.decompress(base64.b64decode(''.join(v[i][1] for i in range(len(v)))))) for k, v in found.items() if len(v) == next(iter(v.values()))[0]}


def main():
    p = json.load(open('params.json'))
    qs = p['questions']                                           # `chart`: the chart of the Terminal it is asked over (EXEC UD1034)
    assert len(qs) <= MOST
    done, turns = {x['id']: Event() for x in qs}, {}

    def one(at):
        n, x = at
        before = x.get('turns') or []                             # the conversation before it, where its first question was asked in another run
        if x.get('on') in done:
            done[x['on']].wait(200)
            before = turns.get(x['on'], [])
        if x.get('told') and before:                              # what the page tells of the answer right above: how many, and the first of them (ai_screener/src/gave.ts)
            before = [*before[:-1], {**before[-1], 'told': x['told']}]
        try:
            status, r, ms = call('/v1/ask', {'q': x['q'], 'turns': before, 'level': p.get('level', 'low'), **({'model': p['model']} if p.get('model') else {}), **({'on': x['chart']} if x.get('chart') else {})}, f'{n + 256:016x}')
            t = turn(x['q'], r) if status == 200 else None
            turns[x['id']] = [*before, *([{**t, 'n': len(before) + 1, **({'above': r['above']} if r.get('above') is not None else {})}] if t else [])]
            pack(x['id'], {'status': status, 'ms': ms, 'r': r})
            for k, row in enumerate(((r.get('data') or {}).get('rows') or [])[:2] if status == 200 and (r.get('data') or {}).get('open') else []):   # its first rows opened as the page opens them (EXEC UD1154): no model
                status, inside, ms = call('/v1/ask/screen', {'ask': r['ask'], 'table': r['table'], 'row': [row['name'], *(row.get('k') or [])[:1 if r['data'].get('and') else 0]]}, f'{n + 256:016x}')
                pack(f"{x['id']}-row{k}", {'status': status, 'ms': ms, 'row': row, 'r': inside})
            names = (r.get('names') or []) if status == 200 and r.get('kind') == 'measure' and r['pack']['tf'] == 'daily' else []
            for k, g in enumerate([g for g in names[0]['m']['groups'] if g['from'] < g['to']][-2:] if len(names) == 1 else []):                       # the newest stretches of the calculator opened (EXEC UD1159): no model either
                status, inside, ms = call('/v1/ask/screen', {'ask': r['ask'], 'measure': r['measure'], 'open': {'from': g['from'], 'to': g['to']}}, f'{n + 256:016x}')
                pack(f"{x['id']}-open{k}", {'status': status, 'ms': ms, 'row': {y: g[y] for y in ('from', 'to', 'n', 'v', 'chg')}, 'r': inside})
        except Exception as e:                                    # noqa: BLE001 - told, and the others go on
            print('FAILED', x['id'], type(e).__name__, str(e)[:200], flush=True)
        finally:
            done[x['id']].set()
    pack('health0', call('/health', None, '1' * 16)[1])
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(one, enumerate(qs)))
    pack('health1', call('/health', None, '1' * 16)[1])
    print('DONE', len(turns), flush=True)


if __name__ == '__main__' and not sys.flags.interactive:
    main()
