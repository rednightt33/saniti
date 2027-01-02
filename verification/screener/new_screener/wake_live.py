"""How long the first question waits when the new Screener's engine sleeps (EXEC UD1183, line T2 of CRITERIA_UD1175_3.md): one question without a model, sent the way edge-bff sends it (apps/edge-bff/app/wake.py). A job of
orc-test-runner, run while the engine's deployment reads SLEEPING:

  RUN_JOB_EXTRA_VARS='ST_KEY=${{screener-table-beta.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/new_screener/wake_live.py <params.json> <log>

params.json: {"ask": a screen as POST /v1/screen takes it, "again": how often it is asked once more when it is awake}. Printed: what each try met and when, the answer's count and table, and /health after it."""
import json
import os
import time
import urllib.error
import urllib.request

BASE, KEY = 'http://screener-table-beta.railway.internal:8080', os.environ['ST_KEY']
DELAYS = (1.0, 2.0, 4.0, 8.0, 8.0)                                     # app/wake.py


def send(path, body=None, timeout=20):
    request = urllib.request.Request(BASE + path, method='GET' if body is None else 'POST', data=None if body is None else json.dumps(body).encode(),
                                     headers={'content-type': 'application/json', 'x-screener-table-key': KEY, 'x-screener-owner': '8' * 16})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}')
    except (TimeoutError, OSError) as e:
        return 0, repr(e)[:90]


def first(body):
    """The question, and the tries it took: refused at the connection, /health is asked until it answers, then the question once more."""
    t0, tries = time.time(), []

    def at(what, x):
        tries.append([round(time.time() - t0, 2), what, x[0] or x[1]])
        return x
    x = at('question', send('/v1/screen', body))
    for d in DELAYS if x[0] == 0 else ():
        time.sleep(d)
        if at('health', send('/health', timeout=5))[0] not in (0, 502):
            x = at('question', send('/v1/screen', body))
            break
    return x, round(time.time() - t0, 2), tries


p = json.load(open('params.json'))
(status, answer), seconds, tries = first(p['ask'])
print('OUT', json.dumps({'first_s': seconds, 'status': status, 'match': answer.get('match') if isinstance(answer, dict) else answer, 'table': answer.get('table') if isinstance(answer, dict) else None, 'tries': tries}), flush=True)
for _ in range(p.get('again', 2)):
    t = time.time()
    s, a = send('/v1/screen', p['ask'])
    print('OUT', json.dumps({'again_s': round(time.time() - t, 2), 'status': s, 'match': a.get('match')}), flush=True)
print('OUT', json.dumps({'health': send('/health')[1]}), flush=True)
