"""Every rule in force counted by the indicator service on its past, to hold two of its versions side by side: what an AI launched has to be judged as before. Read only.
run_job.sh; RUN_JOB_EXTRA_VARS 'W_URL=${{ai-trader-engine.INDICATOR_WORKER_URL}} W_KEY=${{ai-trader-engine.INDICATOR_WORKER_KEY}}'"""
import gzip
import json
import os
import time
import urllib.error
import urllib.request

import psycopg
from psycopg.rows import dict_row

URL, KEY = os.environ['W_URL'].rstrip('/'), os.environ['W_KEY']


def ask(path, body=None, tries=8):
    for n in range(tries):
        try:
            r = urllib.request.Request(URL + path, data=body and json.dumps(body).encode(), headers={'x-indicator-worker-key': KEY, 'content-type': 'application/json'})
            b = urllib.request.urlopen(r, timeout=120).read()
            return json.loads(gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b)
        except urllib.error.HTTPError as e:
            if e.code != 503:
                return {'error': e.read().decode()[:200]}
            time.sleep(2)
    return {'error': 'busy'}


with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on') as c:
    rules = [a for a in c.execute('SELECT DISTINCT ON (trader, name) alarm_id, trader, name, status, tickers::text[] AS tickers, timeframe, match, conditions, setup, quiet_minutes, strategy_id FROM ai_trader.alarm ORDER BY trader, name, version DESC') if a['status'] == 'active']
began, health = time.time(), ask('/health')
for a in rules:
    p = ask('/v1/rehearse', {'alarm': {'id': str(a['alarm_id']), 'tickers': a['tickers'], 'timeframe': a['timeframe'], 'match': a['match'], 'conditions': a['conditions'], **({'setup': a['setup']} if a['setup'] else {})}, 'quiet_seconds': 0 if a['strategy_id'] else 60 * a['quiet_minutes']})
    print('RULE', json.dumps({'id': a['alarm_id'], 'days': p.get('days'), 'rings': {x['ticker'].split(':')[1]: x['rings'] for x in p.get('coins', [])}, 'now': sorted(p.get('now', [])), 'error': p.get('error')}), flush=True)
print('SUM', len(rules), 'rules', round(time.time() - began, 1), 's', health.get('rss_mb'), 'MB')
