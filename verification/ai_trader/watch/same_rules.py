"""read only: what is needed to check each trade EDGE opened against the rule its statistics are counted by, away from EDGE's own code: the trade, its rule, the candles and figures of the coin round it, and its 5-minute candles.
The user 2026-12-30: "Saya mau pastikan bahwa kriteria masuk dan keluarnya sudah sama". Judged by same_rules_check.py"""
import base64, gzip, json, os, urllib.parse, urllib.request
import psycopg
from psycopg.rows import dict_row

W = 'http://asset-indicator-worker.railway.internal:8080'


def get(path, **q):
    r = urllib.request.Request(f'{W}{path}?' + urllib.parse.urlencode(q), headers={'x-indicator-worker-key': os.environ['INDICATOR_WORKER_KEY']})
    with urllib.request.urlopen(r, timeout=120) as a:
        return json.loads(a.read())


def keys(node):
    if isinstance(node, dict):
        yield from ([(node['indicator'], node.get('ticker'))] if 'indicator' in node else [])
        for v in node.values():
            yield from keys(v)
    elif isinstance(node, list):
        for v in node:
            yield from keys(v)


with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=20000') as c:
    T = c.execute("""SELECT t.*, t.ticker::text AS ticker, s.name, s.version, s.entry AS rule, least(s.hold_hours, a.hold_hours) AS hours, d.by_edge, d.candle_closed_at, d.stop AS said_stop, d.target AS said_target, d.stop_distance, d.target_distance, d.price AS said_price,
            d.created_at AS decided_at, g.checks, (SELECT json_agg(json_build_object('at', m.created_at, 'action', m.action, 'stop', m.stop, 'target', m.target) ORDER BY m.decision_id) FROM ai_trader.decision m WHERE m.trade_id = t.trade_id) AS moves
        FROM ai_trader.trade t JOIN ai_trader.strategy s USING (strategy_id) JOIN ai_trader.account a ON a.trader = t.trader JOIN ai_trader.decision d USING (decision_id) LEFT JOIN ai_trader.signal g ON g.signal_id = d.signal_id WHERE t.status IN ('open', 'closed') ORDER BY t.trade_id""").fetchall()
H = {}
for t in T:
    if not t['rule']:
        continue
    tf = t['rule']['timeframe']
    for k, coin in {*keys(t['rule']), ('atr', None)}:
        H.setdefault((coin or t['ticker'], tf), set()).update({k} - {'price'})
    H.setdefault((t['ticker'], '5m'), set())
out = {'trades': T, 'history': {}}
for (coin, tf), ks in H.items():
    try:
        out['history'][f'{coin}|{tf}'] = get('/v1/history', ticker=coin, tf=tf, keys=','.join(sorted(ks)))
    except Exception as e:  # noqa: BLE001 - said, the others go on
        out['history'][f'{coin}|{tf}'] = {'error': f'{type(e).__name__}: {e}'}
b = base64.b64encode(gzip.compress(json.dumps(out, default=str).encode(), 9)).decode()
n = -(-len(b) // 6000)
for i in range(n):
    print(f'PART {i} {n} {b[6000 * i:6000 * (i + 1)]}', flush=True)
print('END', flush=True)
