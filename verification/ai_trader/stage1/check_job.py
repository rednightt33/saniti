"""EXEC-AI-TRADER stage 1, acceptance: what the asset-indicator-worker says of the coins against the same formulas over Postgres-Assets' own rows, a road the worker does
not take (it reads the published files and Redis). Runs on orc-test-runner (private network), RUN_JOB_IMAGE=node, with `apps` (the worker's image paths) and check.ts beside it:
verification/ai_trader/stage1/run_check.sh. Reads only. Prints counts, times, a few indicator values and verdicts, never a key."""
import json, os, subprocess, sys, time, urllib.parse, urllib.request
import psycopg

p = json.load(open('params.json')); W = 'http://asset-indicator-worker.railway.internal:8080'
spent = {}


def ask(path, raw=False, **q):
    r = urllib.request.Request(f'{W}{path}?{urllib.parse.urlencode(q)}', headers={'x-indicator-worker-key': os.environ['INDICATOR_WORKER_KEY']})
    t = time.time(); body = urllib.request.urlopen(r, timeout=60).read(); spent.setdefault(path, []).append(1000 * (time.time() - t)); return body.decode() if raw else json.loads(body)


def series(ticker, tf, keys, candles):
    """{indicator: its candles and values}, from /v1/history, at most 12 at a time (/v1/series went on 2026-12-28). An output known a day after its candle is not in it."""
    out = {}
    for i in range(0, len(keys), 12):
        h = ask('/v1/history', ticker=ticker, tf=tf, keys=','.join(keys[i:i + 12]), candles=candles)
        for k in keys[i:i + 12]: out[k] = {'t': h['t'], 'close': h['close'], 'values': {c[len(k) + 1:]: v for c, v in h['columns'].items() if c.startswith(k + '.')}}
    return out


for _ in range(40):                                                          # the first sheets take a while after a start
    h = ask('/health')
    if h['coins'] and all(len(c['frames']) == 5 for c in h['coins']): break
    time.sleep(15)
now = time.time()
print('OUT coins', len(h['coins']), 'memory', h['rss_mb'], 'MB, last look', h['last_tick_at'], flush=True)
for c in h['coins']:
    print('OUT', c['ticker'], c['error'] or '', ' | '.join(f"{f['tf']} {f['candles']} candles, {f['age_s']} s old, {'fresh' if f['fresh'] else 'NOT FRESH'}, contract {'fresh' if f['contract_fresh'] else 'NOT FRESH'}{', gap' if f['gap'] else ''}, {f['ms']} ms{', failed ' + ','.join(f['failed']) if f['failed'] else ''}" for f in c['frames']), flush=True)
KEEP = {'5m': 17500, '15m': 6000, '1h': 5000, '4h': 5000, '1D': 5000}
keys = [x['key'] for x in ask('/v1/catalog')['indicators'] if x['source'] == 'price' and x['key'] != 'chart_patterns']
data = {}
with psycopg.connect(os.environ['ASSET_DB_URL']) as db:
    for ticker in p['tickers']:
        d = data[ticker] = {'sheet': ask('/v1/sheet', ticker=ticker), 'price': {}, 'series': {}}
        for tf, n in KEEP.items():
            rows = db.execute("""SELECT extract(epoch FROM p.bar_time)::bigint, p.open::float8, p.high::float8, p.low::float8, p.close::float8, p.volume::float8 FROM asset_price p
                JOIN asset_catalog a USING (asset_key) WHERE a.asset_id = %s AND p.timeframe = %s ORDER BY p.bar_time DESC LIMIT %s""", (ticker, tf, n)).fetchall()
            d['price'][tf] = rows[::-1]
            if ticker in p['whole']: d['series'][tf] = series(ticker, tf, [k for k in keys if not (k == 'adr' and tf != '1D')], 400)
        d['contract'] = [list(r) for r in db.execute("""SELECT extract(epoch FROM f.bar_time)::bigint, f.close, 2 * f.taker_buy_volume - f.volume, 2 * f.taker_buy_usdt - f.volume_usdt, 2 * s.taker_buy_volume - s.volume,
                2 * s.taker_buy_usdt - s.volume_usdt, f.open_interest, f.global_account_ratio, f.funding_rate, f.liquidated_long_volume, f.liquidated_short_volume, f.top_position_ratio, f.volume_usdt, s.volume_usdt
            FROM asset_catalog a JOIN asset_derivative_contract k USING (asset_key) JOIN asset_derivative_5m f USING (contract_key) LEFT JOIN asset_taker_5m s ON s.asset_key = a.asset_key AND s.bar_time = f.bar_time
            WHERE a.asset_id = %s AND f.bar_time >= now() - interval '75 days' ORDER BY 1""", (ticker,)).fetchall()]
        d['paid'] = [list(r) for r in db.execute("SELECT extract(epoch FROM r.funding_time)::bigint, r.rate, r.interval_hours FROM asset_catalog a JOIN asset_derivative_contract k USING (asset_key) JOIN asset_funding_rate r USING (contract_key) WHERE a.asset_id = %s AND r.funding_time >= now() - interval '75 days' ORDER BY 1", (ticker,)).fetchall()]
        # the candles the worker's contract readings stand on: the coin's own, so a 5 minutes without a trade is not one
        d['live_t'] = {tf: series(ticker, tf, ['rsi'], 1000)['rsi']['t'] for tf in ('5m', '15m', '1h')}
        print('OUT', ticker, 'funding every', sorted({r[2] for r in d['paid'][-20:]}), 'hours,', 'rows', {tf: len(r) for tf, r in d['price'].items()}, 'contract', len(d['contract']), flush=True)
text = ask('/v1/sheet', raw=True, ticker=p['tickers'][0]); json.dumps(text); print('OUT sheet in words', len(ask('/v1/sheet', raw=True, ticker=p['tickers'][0], **{'as': 'text'})), 'characters; map', len(ask('/v1/map', raw=True, **{'as': 'text'})))
print('OUT answers, median and most in ms', {k: (round(sorted(v)[len(v) // 2]), round(max(v))) for k, v in spent.items()}, flush=True)
json.dump({'data': data, 'now': now}, open('apps/asset-indicator-worker/in.json', 'w'))
r = subprocess.run(['node', '--max-old-space-size=3000', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', '../backtest-worker/loader/register.mjs', '../../check.ts'], cwd='apps/asset-indicator-worker')
print('JOB_DONE'); sys.exit(r.returncode)
