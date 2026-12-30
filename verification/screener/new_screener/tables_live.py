"""Tables of the AI Screener that read a broker file of every stock, asked of the beta's own service as an answer opened again (no model, no database): the seconds of each, asked twice, and its size. A job of orc-test-runner:

  RUN_JOB_EXTRA_VARS='ST_KEY=${{screener-table-beta.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/new_screener/tables_live.py <params.json: {"turns": [{"q", "turn"}]}> <log>

Prints the names of the questions, seconds and counts; of a figure the first two rows alone, for a comparison by hand. Never a key."""
import json
import os
import time
import urllib.error
import urllib.request

BASE, KEY = 'http://screener-table-beta.railway.internal:8080', os.environ['ST_KEY']


def ask(path, body=None):
    request = urllib.request.Request(BASE + path, method='GET' if body is None else 'POST', data=None if body is None else json.dumps(body).encode(),
                                     headers={'content-type': 'application/json', 'x-screener-table-key': KEY, 'x-screener-owner': '6' * 16})
    try:
        with urllib.request.urlopen(request, timeout=80) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}')


for x in json.load(open('params.json'))['turns']:
    for go in (1, 2):
        t = time.time()
        code, a = ask('/v1/ask/again', {'turns': [x['turn']]})
        d = ((a.get('answers') or [{}])[0] or {}).get('data') or {}
        print('OUT', json.dumps({'q': x['q'], 'go': go, 'code': code, 's': round(time.time() - t, 2), 'rows': len(d.get('rows') or []), 'first': [[r.get('t') or r.get('name'), r.get('v')] for r in (d.get('rows') or [])[:2]] if go == 1 else None, 'error': a.get('error') or a.get('message')}, ensure_ascii=False), flush=True)
print('JOB_DONE')
