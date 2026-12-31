"""The shared read-only snapshot of the check of 2026-12-31 (EXEC-STRATEGY-ENGINE; the user: "Assign 5 sub-agent Sonnet 5.6, effort high, untuk mengecek Strategy Monitor di beta"): what the database, the Telegram queue and the candles say, taken once,
so that five agents do not each hold the shared runner for it. Changes nothing. Printed as numbered pieces of one gzip; unpack.py puts it together. It holds real market data: never into Git."""
import base64, gzip, json, os
import psycopg
from psycopg.rows import dict_row
COINS = ['BTC', 'CVX', 'ETH', 'GRAM', 'HYPE', 'PEPE', 'RAY']
RO = '-c default_transaction_read_only=on -c statement_timeout=60000'
out = {}
with psycopg.connect(os.environ['DATABASE_URL'], options=RO, row_factory=dict_row) as c:
    q = lambda sql, *a: c.execute(sql, a or None).fetchall()      # noqa: E731
    out['taken_at'] = q('SELECT now() AS t')[0]['t']
    out['strategy_trades'] = q('SELECT * FROM edge_bff.strategy_trades ORDER BY trade_id')
    out['strategy_added'] = q('SELECT * FROM edge_bff.strategy_added ORDER BY setup')
    out['strategy_engine'] = q('SELECT * FROM edge_bff.strategy_engine ORDER BY ticker')
    out['strategy_settings'] = q('SELECT * FROM edge_bff.strategy_settings')
    out['telegram_outbox'] = q("SELECT outbox_id, firing_id, payload, status, attempts, next_at, created_at, expires_at, sent_at FROM edge_bff.telegram_outbox WHERE firing_id LIKE 'strategy:%%' ORDER BY outbox_id")
    out['ai_strategies'] = q("SELECT s.strategy_id, s.trader::text AS trader, s.name, s.version, s.status::text AS status, s.created_at, s.entry, s.hold_hours FROM ai_trader.strategy s WHERE (s.name) IN (SELECT name FROM edge_bff.strategy_added) ORDER BY s.name, s.version, s.trader")
    out['ai_signals'] = q("SELECT g.signal_id, g.trader::text AS trader, g.created_at, g.strategy_id, s.name, s.version, g.ring_id, g.ticker::text AS ticker, g.side, g.timeframe, g.at, g.checks, g.stop_distance, g.target_distance, g.hold_hours, g.answer, g.why_not, g.entry, g.exit, g.ended_at, g.ended_by, g.result_r FROM ai_trader.signal g LEFT JOIN ai_trader.strategy s USING (strategy_id) ORDER BY g.signal_id")
    for t in ('strategy_trades', 'strategy_added', 'strategy_engine', 'telegram_outbox'):
        out['columns_' + t] = q("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'edge_bff' AND table_name = %s ORDER BY ordinal_position", t)
with psycopg.connect(os.environ['ASSET_DB_URL'], options=RO) as c:
    keys = {i[7:]: (k, v) for i, k, v in c.execute("SELECT a.asset_id, a.asset_key, v.venue_key FROM asset_catalog a JOIN asset_venue v USING (asset_key) WHERE v.role = 'primary' AND a.asset_id = ANY(%s)", (['CRYPTO:' + x for x in COINS],)).fetchall()}
    out['price_columns'], out['price'], out['funding'], out['derivative_1h'] = ['t (open of the candle, unix s)', 'open', 'high', 'low', 'close', 'volume'], {}, {}, {}
    out['derivative_1h_columns'] = ['t', 'open_interest', 'open_interest_usdt', 'global_account_ratio', 'top_account_ratio', 'top_position_ratio']
    for coin, (k, v) in keys.items():
        for tf, since in (('5m', '2026-12-08'), ('1h', '2026-10-15'), ('4h', '2026-07-01')):
            out['price'][f'{coin} {tf}'] = [[int(r[0]), *(None if x is None else float(x) for x in r[1:])] for r in c.execute("SELECT extract(epoch FROM bar_time), open, high, low, close, volume FROM asset_price WHERE asset_key = %s AND venue_key = %s AND timeframe = %s AND bar_time >= %s ORDER BY bar_time", (k, v, tf, since)).fetchall()]
        for venue, contract in c.execute('SELECT venue, contract_key FROM asset_derivative_contract WHERE asset_key = %s', (k,)).fetchall():
            out['funding'][f'{coin} {venue}'] = [[int(r[0]), r[1]] for r in c.execute("SELECT extract(epoch FROM funding_time), rate FROM asset_funding_rate WHERE contract_key = %s AND funding_time >= '2026-10-15' ORDER BY 1", (contract,)).fetchall()]
            out['derivative_1h'][f'{coin} {venue}'] = [[int(r[0]), *r[1:]] for r in c.execute("SELECT extract(epoch FROM bar_time), open_interest, open_interest_usdt, global_account_ratio, top_account_ratio, top_position_ratio FROM asset_derivative_1h WHERE contract_key = %s AND bar_time >= '2026-11-15' ORDER BY 1", (contract,)).fetchall()]
raw = gzip.compress(json.dumps(out, default=str).encode(), 9); text = base64.b64encode(raw).decode(); n = 6000
print('PIECES', -(-len(text) // n), 'bytes', len(raw), {k: len(v) for k, v in out.items() if hasattr(v, '__len__')}, flush=True)
for i in range(0, len(text), n):
    print(f'P{i // n:05d} {text[i:i + n]}', flush=True)
print('JOB_DONE')
