"""EXEC-TERMINAL-ALERTS M1 (UD340 A): read back, from inside the project's private network (orc-test-runner), that
terminal-api accepts the alert-worker's own service key and that the alert worker answers its open health route.
The key comes from RUN_JOB_EXTRA_VARS as a Railway reference (ALERT_TERMINAL_KEY=${{terminal-api.TERMINAL_SERVICE_KEY_ALERT_WORKER}})
and is removed after the run; it is never printed. Prints status codes and counts only (no market data), then JOB_DONE."""
import json
import os
import urllib.error
import urllib.request


def get(url, headers=None):
    req = urllib.request.Request(url, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read() or b'null')
    except urllib.error.HTTPError as e:
        body = e.read()[:300].decode('utf-8', 'replace')
        return e.code, {'error_body': body}


key = os.environ['ALERT_TERMINAL_KEY']
st, body = get('http://terminal-api.railway.internal:8080/api/terminal/v1/reference/brokers',
               {'x-terminal-proxy-key': key, 'accept': 'application/json'})
shape = {k: (len(v) if isinstance(v, (list, dict)) else type(v).__name__) for k, v in body.items()} if isinstance(body, dict) else type(body).__name__
print('OUT ' + json.dumps({'q': 'terminal_reference_brokers_with_alert_worker_key', 'status': st,
                           'shape': shape if st == 200 else None, 'error': body.get('error_body') if st != 200 else None}), flush=True)
st, body = get('http://alert-worker.railway.internal:8080/health')
print('OUT ' + json.dumps({'q': 'alert_worker_health', 'status': st, 'body': body}), flush=True)
print('JOB_DONE SERVICE_KEY', flush=True)
