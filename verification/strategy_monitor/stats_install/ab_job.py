"""Reads only: the engine of before and of now on one machine, on the same market, asked in turn what edge-bff asks (criterion P1)."""
import json, os, re, subprocess, sys, threading, time, urllib.error, urllib.request
from pathlib import Path
import psycopg
from psycopg.rows import dict_row
rule_of = lambda r: {'id': r['setup'], 'version': r['version'], 'name': r['title'], 'coins': list(r['coins']), 'entry': r['entry'], 'hours': r['hold_hours']}
KEY = os.environ['INDICATOR_WORKER_KEY']; say = lambda *a: print('OUT', *a, flush=True); LIVE = 'http://asset-indicator-worker.railway.internal:8080'
with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on') as c: rules = [rule_of(r) for r in c.execute('SELECT * FROM edge_bff.strategy_added WHERE removed_at IS NULL ORDER BY setup').fetchall()]
P = {}
for k, port in (('old', 8097), ('new', 8098)):
    P[k] = subprocess.Popen(['node', '--max-old-space-size=256', '--single-threaded-gc', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', '../backtest-worker/loader/register.mjs', 'src/server.ts'], cwd=f'/job/{k}/apps/asset-indicator-worker', env={**{q: v for q, v in os.environ.items() if q != 'DATABASE_URL'}, 'PORT': str(port), 'MALLOC_ARENA_MAX': '2'}, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
def ask(u):
    a = time.time(); r = json.loads(urllib.request.urlopen(urllib.request.Request(u + '/v1/setups', json.dumps({'rules': rules, 'trades': [], 'since': int(time.time()) - 3 * 86400}).encode(), {'x-indicator-worker-key': KEY, 'content-type': 'application/json'}), timeout=60).read()); return 1000 * (time.time() - a), r
U = {'old': 'http://127.0.0.1:8097', 'new': 'http://127.0.0.1:8098', 'live': LIVE}; began = time.time()
while time.time() - began < 600:
    try:
        if all(len(ask(U[k])[1]['rows']) == 25 for k in ('old', 'new')): break
    except OSError: pass
    time.sleep(5)
say('both ready after', round(time.time() - began), 's'); time.sleep(30)
T = {k: [] for k in U}; rss = lambda p: round(int(re.search(r'VmRSS:\s+(\d+)', Path(f'/proc/{p.pid}/status').read_text()).group(1)) / 1024)
for i in range(45):
    for k in (list(U) if i % 2 else list(U)[::-1]): T[k].append(ask(U[k])[0]); time.sleep(.5)
for k, v in T.items(): s = sorted(v); say(k, 'n', len(s), 'least', round(s[0]), 'median', round(s[len(s) // 2]), 'p95', round(s[int(.95 * len(s))]), 'most', round(s[-1]), 'RSS', rss(P[k]) if k in P else '-', 'MB')
a, b = (sorted((r['setup'], r['ticker'], r['score'], r['signal']) for r in ask(U[k])[1]['rows']) for k in ('old', 'new')); say('the two say the same of the 25 rows', a == b)
for p in P.values(): p.terminate()
print('JOB_DONE')
