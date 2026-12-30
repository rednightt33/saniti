"""read only: every rule that is watched live, every signal it gave, and the newest candles and figures its conditions read, to judge each close again elsewhere (all_signals_check.py) and match both ways"""
import base64, gzip, json, os, urllib.parse, urllib.request
import psycopg
from psycopg.rows import dict_row

W, N = 'http://asset-indicator-worker.railway.internal:8080', {'5m': 900, '15m': 700, '1h': 520, '4h': 420}


def get(path, **q):
    r = urllib.request.Request(f'{W}{path}?' + urllib.parse.urlencode(q), headers={'x-indicator-worker-key': os.environ['INDICATOR_WORKER_KEY']})
    with urllib.request.urlopen(r, timeout=120) as a:
        return json.loads(a.read())


with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=20000') as c:
    R = c.execute("""SELECT a.alarm_id, a.strategy_id, a.trader, s.name, s.version, s.launched, s.entry, s.status, a.tickers::text[] AS coins, a.status AS state, extract(epoch FROM a.created_at)::bigint AS since,
        (SELECT extract(epoch FROM min(n.created_at))::bigint FROM ai_trader.strategy n WHERE n.trader = s.trader AND n.name = s.name AND n.version > s.version) AS until FROM ai_trader.alarm a JOIN ai_trader.strategy s USING (strategy_id) WHERE s.entry IS NOT NULL ORDER BY 1""").fetchall()
    G = c.execute("""SELECT g.signal_id, g.strategy_id, g.ticker::text AS t, g.side, extract(epoch FROM g.at)::bigint AS at, g.answer, g.why_not, g.ring_id IS NOT NULL AS edge, g.entry, g.stop_distance, g.target_distance, g.hold_hours, g.ended_by, g.exit, extract(epoch FROM g.ended_at)::bigint AS ended, g.result_r AS r FROM ai_trader.signal g ORDER BY 1""").fetchall()
cat = get('/v1/catalog')
coins = sorted({s['ticker'] for s in get('/v1/map')['coins']})
need = {}


def walk(node, tf, coin):
    if isinstance(node, dict):
        tf, coin = node.get('timeframe') or tf, node.get('ticker') or coin
        if 'indicator' in node:
            need.setdefault((coin, tf), set()).add(node['indicator'])
        for v in node.values():
            walk(v, tf, coin)
    elif isinstance(node, list):
        for v in node:
            walk(v, tf, coin)


for r in R:
    for t in r['entry'].get('coins') or r['coins'] or coins:
        walk({k: v for k, v in r['entry'].items() if k in ('conditions', 'setup')}, r['entry']['timeframe'], t)
        need.setdefault((t, r['entry']['timeframe']), set()).add('atr'); need.setdefault((t, '5m'), set())
H = {}
for (t, tf), ks in sorted(need.items()):
    ks, got = sorted(ks - {'price'}), None
    try:
        for i in range(0, max(1, len(ks)), 8):              # a question names only so many indicators
            h = get('/v1/history', ticker=t, tf=tf, keys=','.join(ks[i:i + 8]), candles=N[tf])
            if got and h['t'] != got['t']:                  # a candle closed meanwhile: what both have
                h = {**h, 'columns': {c: [dict(zip(h['t'], v)).get(x) for x in got['t']] for c, v in h['columns'].items()}}
            got = {**h, 't': got['t'], 'open': got['open'], 'high': got['high'], 'low': got['low'], 'close': got['close'], 'volume': got['volume'], 'columns': {**got['columns'], **h['columns']}} if got else h
        H[f'{t}|{tf}'] = got
    except Exception as e:  # noqa: BLE001 - said, the others go on
        H[f'{t}|{tf}'] = {'error': f'{type(e).__name__}: {e}'}
b = base64.b64encode(gzip.compress(json.dumps({'rules': R, 'signals': G, 'catalog': {i['key']: {'outs': {o['k']: o['kind'] for o in i['outs']}, 'window': i.get('window')} for i in cat['indicators']}, 'coins': coins, 'history': H}, default=str).encode(), 9)).decode()
n = -(-len(b) // 6000)
for i in range(n):
    print(f'PART {i} {n} {b[6000 * i:6000 * (i + 1)]}', flush=True)
print('END', flush=True)
