"""EXEC-AI-TRADER, 2026-12-28, the five AIs: the engine from inside after the installation, then one call of claude-1 as its owner's (the user: "go, mulai bangun kelima AI sekarang", to a plan that calls claude-1 at once).
run_job.sh; RUN_JOB_EXTRA_VARS 'AI_ENGINE_KEY=${{ai-trader-engine.AI_ENGINE_KEY}}'. params {"call": true} makes the call; without it, it only reads."""
import json
import os
import sys
import time
import urllib.error
import urllib.request

ENGINE, KEY = 'http://ai-trader-engine.railway.internal:8080', {'x-ai-engine-key': os.environ['AI_ENGINE_KEY'], 'content-type': 'application/json'}
OUT = 'https://ai-gateway-dev-6ffdfe82.up.railway.app'


def ask(url, headers=None, body=None, method=None):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers=headers or {}, method=method), timeout=40) as a:
            return a.status, json.loads(a.read())
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:200]


def say(q, v):
    print('OUT ' + json.dumps({'q': q, 'said': v}, default=str)[:3500], flush=True)


say('engine', ask(ENGINE + '/health'))
say('no key and no signature', [ask(f'{OUT}/data/file?id=1&by=claude-1&until=99999999999&sig=x')[0], ask(f'{OUT}/data/file?name=a.txt&about=nothing&by=claude-1&until=99999999999&sig=x', body={}, method='PUT')[0], ask(f'{OUT}/data/history.csv?experiment=1&ticker=CRYPTO:BTC')[0]])
for t in ask(ENGINE + '/v1/state', KEY)[1]['traders']:
    say(t['trader'], {k: t[k] for k in ('connected', 'paused', 'trouble', 'calls', 'next_check', 'balance')} | {'max_open': t['limits']['max_open'], 'open': [(x['side'], x['ticker'], x['status']) for x in t['open']], 'alarms': [(a['name'], a['rings']) for a in t['alarms']],
                                                                                                          'newest': [(d['action'], d['at'], d['reasons'][:1500]) for d in t['decisions'][:2]]})
params = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else json.load(open('params.json'))
if params.get('call'):
    say('called', ask(ENGINE + '/v1/call', KEY, {'trader': params['call'], 'message': params.get('message')}))
    time.sleep(20)
    say('then', [t['calls'] for t in ask(ENGINE + '/v1/state', KEY)[1]['traders']])
print('VERDICT READ', flush=True)
