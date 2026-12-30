"""Lists of stocks asked of the beta's engine by their requests, no model and no cost (POST /v1/ask/again over the private network, as a conversation opened again): how long each takes and what the service holds in memory after it. A job of orc-test-runner; it reads no database.

  RUN_JOB_EXTRA_VARS='ST_KEY=${{screener-table-beta.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/new_screener/screens_live.py <params.json: {"asks": [[name, request], ...]}> <log>

It prints counts and times alone: no stock, no figure, never a key."""
import json
import os
import time
import urllib.error
import urllib.request

BASE = 'http://screener-table-beta.railway.internal:8080'


def call(path, body=None):
    began = time.monotonic()
    request = urllib.request.Request(BASE + path, method='GET' if body is None else 'POST', data=None if body is None else json.dumps(body).encode(),
                                     headers={'content-type': 'application/json', 'x-screener-table-key': os.environ['ST_KEY'], 'x-screener-owner': 'screens-live-0001'})
    try:
        with urllib.request.urlopen(request, timeout=90) as r:
            return r.status, json.loads(r.read()), round((time.monotonic() - began) * 1000)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}'), round((time.monotonic() - began) * 1000)


def main():
    asks = json.load(open('params.json'))['asks']
    print('SCREENS', 'before', call('/health')[1].get('rss_mb'), 'MB', flush=True)
    for name, ask in asks:
        status, answer, ms = call('/v1/ask/again', {'charts': True, 'turns': [{'kind': 'screen', 'ask': ask}]})
        one = (answer.get('answers') or [{}])[0]
        print('SCREENS', name, '|', status, ms, 'ms,', (one.get('answer') or {}).get('match'), 'stocks,', call('/health')[1].get('rss_mb'), 'MB', '' if status == 200 and one.get('answer') else str(one.get('error') or answer.get('error'))[:200], flush=True)
    time.sleep(20)
    print('SCREENS', 'after', call('/health')[1].get('rss_mb'), 'MB', flush=True)


if __name__ == '__main__':
    main()
