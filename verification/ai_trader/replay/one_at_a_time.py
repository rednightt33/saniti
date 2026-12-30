"""Why EDGE goes in more often than the test of an AI: the same rules counted once more with one position at a time on each coin, over the same dates. Read only; it asks the indicator service, a coin and timeframe at a time."""
import json, os, urllib.request
import psycopg
from psycopg.rows import dict_row
URL = 'http://asset-indicator-worker.railway.internal:8080/v1/replay'
with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=20000') as c:
    R = {r['strategy_id']: r for r in c.execute("SELECT s.strategy_id, s.trader, s.name, s.version, s.launched, s.entry, least(s.hold_hours, a.hold_hours) AS hours, r.figures FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) JOIN ai_trader.account a USING (trader) WHERE r.figures ? 'same'")}
    own = {}
    for x in c.execute("SELECT r.strategy_id, x.ticker::text AS ticker, x.trades FROM ai_trader.replay r JOIN ai_trader.experiment_coin x ON x.experiment_id = (r.figures -> 'test' ->> 0)::bigint AND x.rule = r.figures -> 'test' ->> 1 WHERE r.figures ? 'same'"): own.setdefault(x['strategy_id'], {})[x['ticker']] = x['trades']
asks, sums = {}, {}
for n, r in R.items():
    both = [t for t, x in r['figures']['coins'].items() if 'same' in x and t in own.get(n, {})]; e, o = sum(r['figures']['coins'][t]['same'][0] for t in both), sum(own[n][t] for t in both)
    if abs(e - o) < 3 or abs(e - o) <= .1 * max(e, o): continue
    sums[n] = [e, o, 0, bool(r['entry'].get('one_at_a_time'))]
    for t in both: asks.setdefault((t, r['entry']['timeframe']), []).append(n)
for (t, tf), ns in sorted(asks.items()):
    body = {'ticker': t, 'timeframe': tf, 'cost_pct': .1, 'least_reward': 1.2, 'rules': [{'id': str(n), 'entry': {**R[n]['entry'], 'one_at_a_time': 'strategy'}, 'hours': R[n]['hours']} for n in ns]}
    with urllib.request.urlopen(urllib.request.Request(URL, data=json.dumps(body).encode(), headers={'x-indicator-worker-key': os.environ['INDICATOR_WORKER_KEY'], 'content-type': 'application/json'}), timeout=300) as a: said = json.loads(a.read())['rules']
    for x in said:
        f = R[int(x['id'])]['figures']['coins'][t]; sums[int(x['id'])][2] += sum(at >= f['from'] for at, _ in x.get('trades', []))
    print('DONE', t, tf, len(ns), flush=True)
for n, (e, o, alone, was) in sums.items(): print('ROW', json.dumps([R[n]['trader'], R[n]['name'], R[n]['version'], R[n]['launched'], e, o, alone, was]), flush=True)
near = sum(abs(a - o) < 3 or abs(a - o) <= .1 * max(a, o) for e, o, a, _ in sums.values()); print('OUT', json.dumps({'differ': len(sums), 'agree with one at a time': near}))
