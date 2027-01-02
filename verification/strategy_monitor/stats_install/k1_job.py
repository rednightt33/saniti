"""Reads only: what the new worker says to a count from its first minute on (ERRORS M2080), and when every row is judged again."""
import json, os, sys, time, urllib.error, urllib.request
from pathlib import Path
from types import SimpleNamespace
import psycopg
from psycopg.rows import dict_row
sys.path.insert(0, str(Path(__file__).resolve().parent))
from app.strategy_added import Rules
KEY = os.environ['INDICATOR_WORKER_KEY']; URL = 'http://asset-indicator-worker.railway.internal:8080'; say = lambda *a: print('OUT', time.strftime('%H:%M:%S', time.gmtime()), *a, flush=True)
def ask(path, body=None, t=100):
    try: r = urllib.request.urlopen(urllib.request.Request(URL + path, json.dumps(body).encode() if body is not None else None, {'x-indicator-worker-key': KEY, 'content-type': 'application/json'}), timeout=t); return r.status, r.read()
    except urllib.error.HTTPError as e: return e.code, e.read()
    except OSError as e: return 0, str(e).encode()
connect = lambda: psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=20000')
with connect() as c: E = {r['setup']: r for r in c.execute("SELECT setup, entry, hold_hours FROM edge_bff.strategy_added WHERE setup IN ('ai_288', 'rp_3')").fetchall()}
def body(s, t): r = E[s]; return {'ticker': t, 'timeframe': r['entry']['timeframe'], 'cost_pct': .1, 'least_reward': 1.2, 'ends': True, 'rules': [{'id': '1', 'entry': {'one_at_a_time': 'coin', **r['entry']}, 'hours': r['hold_hours']}]}
began, last, new = time.time(), None, None
while time.time() - began < 780:                              # the worker of before knows no `ends`: it gives none
    st, b = ask('/v1/replay', body('ai_288', 'CRYPTO:RAY')); j = json.loads(b) if b[:1] == b'{' else {}; q = (j.get('rules') or [{}])[0]
    now = f"{st} {(j.get('error') or {}).get('code', '')}" if st != 200 else f"200 since {time.strftime('%F %H:%M', time.gmtime(q.get('since') or 0))} trades {len(q.get('trades', []))} ends {len(q['ends']) if 'ends' in q else 'not told'}"
    if now != last: say('RAY', now, b[:160].decode() if st != 200 else ''); last = now
    if st == 200 and 'ends' in q: break
    time.sleep(2 if st != 200 else 6)
for s, t in (('rp_3', 'CRYPTO:HYPE'),):
    st, b = ask('/v1/replay', body(s, t)); q = (json.loads(b).get('rules') or [{}])[0]; say('a rule that names BTC', s, st, 'trades', len(q.get('trades', [])), q.get('error'))
st, b = ask('/v1/past?ticker=CRYPTO:RAY&tf=1h&keys=rsi&since=count'); import gzip; say('a file of all there is, RAY 1h', st, (gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b).split(b'\n')[1][:30])
R = Rules(SimpleNamespace(indicator_worker_url=URL, indicator_worker_key=KEY), SimpleNamespace(connect=connect)); last = None
while time.time() - began < 960:
    try: g = R.exchange(int(time.time()) - 86400, []); now = (len(g['rows']), sorted(f'{a[7:] if ":" in a else a}' for a in {k[0] for k in g['unread']}))
    except Exception as e: now = (type(e).__name__, str(e)[:80])
    if now != last: say('SETUPS rows', now[0], 'not judged on', now[1]); last = now
    if now == (25, []): break
    time.sleep(3)
with connect() as c: say('told as stopped', c.execute('SELECT ticker, candle_at, stopped_told_at FROM edge_bff.strategy_engine WHERE stopped_told_at IS NOT NULL').fetchall())
print('JOB_DONE')
