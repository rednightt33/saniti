"""EXEC-STRATEGY-ENGINE S3, acceptance: what the strategy-worker says of a ticker against the same reading over Postgres-Assets' own candles.
Runs on orc-test-runner (private network), RUN_JOB_IMAGE=node, with `apps` (the worker's image paths and tests/made-up.ts) and check.ts beside it:
verification/strategy_monitor/s3/run_check.sh. Reads only. Prints counts, times and verdicts, never a candle or a key."""
import json, os, subprocess, sys, time, urllib.request
import psycopg

p = json.load(open('params.json')); W = 'http://strategy-worker.railway.internal:8080'; ticker = p['ticker']


def ask(path, body=None):
    r = urllib.request.Request(W + path, None if body is None else json.dumps(body).encode(),
                               {'x-strategy-worker-key': os.environ['STRATEGY_WORKER_KEY'], 'content-type': 'application/json'})
    t = time.time(); out = json.load(urllib.request.urlopen(r, timeout=20)); print(f'OUT {path} {1000 * (time.time() - t):.0f} ms', flush=True); return out


health = ask('/health'); print('HEALTH', json.dumps(health)[:1500])
now = ask('/v1/exchange', {'since': int(time.time()) - 90 * 86400, 'trades': []})
one = next(t for t in now['tickers'] if t['ticker'] == ticker)
bars = ask('/v1/bars', {'ticker': ticker, 'to': one['candle_t'] + 300})
for s in now['setups']:
    if ticker in s['watched']:
        c = ask('/v1/chart', {'ticker': ticker, 'setup': s['id'], 'to': None}); print('OUT chart', s['id'], len(c.get('panes', [])), 'panes')
with psycopg.connect(os.environ['ASSET_DB_URL']) as db:
    rows = db.execute("""SELECT extract(epoch FROM p.bar_time)::bigint, p.open::float8, p.high::float8, p.low::float8, p.close::float8 FROM asset_price p JOIN asset_catalog a USING (asset_key)
        WHERE a.asset_id = %s AND p.timeframe = '5m' AND p.bar_time >= to_timestamp(%s) AND p.bar_time <= to_timestamp(%s) ORDER BY 1""", (ticker, one['first_t'], one['candle_t'])).fetchall()
json.dump({'now': now, 'one': one, 'bars': bars, 'db': rows}, open('apps/strategy-worker/in.json', 'w'))
r = subprocess.run(['node', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', '../backtest-worker/loader/register.mjs', '../../check.ts'], cwd='apps/strategy-worker')
print('JOB_DONE'); sys.exit(r.returncode)
