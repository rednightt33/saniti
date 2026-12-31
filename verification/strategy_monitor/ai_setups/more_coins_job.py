"""Read only: five strategies of the AI traders counted by EDGE on every coin it reads, all their trades and one at a time, beside going in without their signal (the same side, stop, target and time whenever a candle closes above its open after one that did not).
Asks the indicator service one coin and timeframe at a time."""
import json, os, time, urllib.request
import psycopg
from psycopg.rows import dict_row
NAMES = [('claude-7', 'b14_long_short_menyerah'), ('claude-9', 'pantulan4h_funding_negatif'), ('claude-1', 'tembus_20hari_ramai'), ('claude-8', 'long_short_bayar_di_dasar'), ('claude-4', 'short_long_baru_eth_cvx')]
W, H = 'http://asset-indicator-worker.railway.internal:8080', {'x-indicator-worker-key': os.environ['INDICATOR_WORKER_KEY'], 'content-type': 'application/json'}
ask = lambda path, body=None: json.loads(urllib.request.urlopen(urllib.request.Request(W + path, None if body is None else json.dumps(body).encode(), H), timeout=280).read())
with psycopg.connect(os.environ['DATABASE_URL'], options='-c default_transaction_read_only=on -c statement_timeout=20000', row_factory=dict_row) as c:
    R = [c.execute("SELECT * FROM ai_trader.strategy WHERE trader = %s AND name = %s ORDER BY version DESC LIMIT 1", x).fetchone() for x in NAMES]
for r in R: print('NOW', r['strategy_id'], r['trader'], r['name'], r['version'], r['status'], r['launched'], json.dumps(r['launched_on']), flush=True)
coins = [x.get('ticker') for x in ask('/v1/map')['coins']]; print('COINS', json.dumps(coins), flush=True)
base = [{'indicator': 'price', 'output': 'close', 'compare': 'value', 'op': 'above', 'level': 0, 'than': {'indicator': 'price', 'output': 'open'}}]
for t in coins:
    for tf in ('4h', '1h'):
        rules = []
        for r in R:
            e = {k: v for k, v in r['entry'].items() if k not in ('risks', 'risk_pct', 'coins')}
            if e['timeframe'] != tf: continue
            i = str(r['strategy_id']); rules += [{'id': i + '-all', 'entry': e, 'hours': r['hold_hours']}, {'id': i + '-alone', 'entry': {**e, 'one_at_a_time': 'strategy'}, 'hours': r['hold_hours']},
                {'id': i + '-none', 'entry': {**{k: v for k, v in e.items() if k != 'setup'}, 'conditions': base, 'one_at_a_time': 'strategy'}, 'hours': r['hold_hours']}]
        try: said = ask('/v1/replay', {'ticker': t, 'timeframe': tf, 'cost_pct': .1, 'least_reward': 1.2, 'rules': rules})
        except Exception as e: print('WRONG', t, tf, type(e).__name__, (e.read()[:300] if hasattr(e, 'read') else ''), flush=True); continue
        for x in said if isinstance(said, list) else said['rules']:
            i, how = x['id'].split('-'); tr = x.get('trades') or []; v = [z[1] for z in tr if z[1] is not None]
            if how == 'none': print('N', i, t, len(v), round(sum(v) / len(v), 4) if v else None, x.get('wrong') or x.get('error'), flush=True)
            else: print('T', i, t, how, json.dumps([[z[0], *(round(q, 3) if isinstance(q, float) else q for q in z[1:3])] for z in tr], separators=(',', ':')), flush=True)
print('JOB_DONE', flush=True)
