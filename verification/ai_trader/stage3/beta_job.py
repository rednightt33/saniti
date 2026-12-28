"""EXEC-AI-TRADER stage 3: what the beta's Strategy Monitor stands on, from inside with the beta's own values (run_job.sh; RUN_JOB_EXTRA_VARS 'BETA_URL=${{edge-bff.AI_TRADER_ENGINE_URL}}
BETA_KEY=${{edge-bff.AI_TRADER_ENGINE_KEY}} TERMINAL_PROXY_KEY=${{asset-indicator-worker.TERMINAL_PROXY_KEY}}'). It reads: the engine as edge-bff asks it, and the logo of every coin as the page asks for it."""
import json
import os
import urllib.error
import urllib.parse
import urllib.request


def ask(url, **headers):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={k.replace('_', '-'): v for k, v in headers.items()}), timeout=30) as a:
            return a.status, a.headers.get('content-type'), a.read()
    except urllib.error.HTTPError as e:
        return e.code, None, e.read()


status, _, body = ask(os.environ['BETA_URL'] + '/v1/state', x_ai_engine_key=os.environ['BETA_KEY'])
state = json.loads(body)
print('OUT', json.dumps({'q': 'the engine with the beta\'s address and key', 'status': status, 'traders': [t['trader'] for t in state['traders']], 'coins': len(state['coins'])}), flush=True)
logos = {}
for c in state['coins']:
    s, kind, image = ask('http://terminal-api.railway.internal:8080/api/terminal/v1/logo/' + urllib.parse.quote(c['ticker'], safe=''), x_terminal_proxy_key=os.environ['TERMINAL_PROXY_KEY'])
    logos[c['ticker'].split(':')[1]] = [s, kind, len(image)]
print('OUT', json.dumps({'q': 'logos', 'of': logos}), flush=True)
print('VERDICT', 'PASS' if status == 200 and all(v[0] == 200 for v in logos.values()) else 'LOOK', flush=True)
