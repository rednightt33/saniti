"""EXEC-AI-TRADER stage 2: /v1/history of the deployed asset-indicator-worker, for every coin it holds, against its own sheet and Postgres-Assets' candles. Runs on orc-test-runner (private network).
Reads only. Prints counts, times and verdicts, never a key."""
import json, os, sys, time, urllib.parse, urllib.request
import psycopg

W, bad = 'http://asset-indicator-worker.railway.internal:8080', 0


def ask(path, **q):
    r = urllib.request.Request(f'{W}{path}?{urllib.parse.urlencode(q)}', headers={'x-indicator-worker-key': os.environ['INDICATOR_WORKER_KEY']})
    return json.loads(urllib.request.urlopen(r, timeout=60).read())


def say(ok, text):
    global bad
    bad += not ok
    print('OK ' if ok else 'BAD', text, flush=True)


for _ in range(20):
    h = ask('/health')
    if h['coins'] and all(len(c['frames']) == 5 for c in h['coins']):
        break
    time.sleep(6)
say(not [c for c in h['coins'] if c['error']] and all(len(c['frames']) == 5 and not any(f['failed'] for f in c['frames']) for c in h['coins']), f"{len(h['coins'])} coins with five timeframes, no error, no formula failed; memory {h['rss_mb']} MB")
items = [x for x in ask('/v1/catalog')['indicators'] if x['outs']]
KEYS = ['rsi', 'supertrend', 'dv_funding', 'dv_open_interest', 'dv_liquidations', 'dv_trap']
with psycopg.connect(os.environ['ASSET_DB_URL']) as db:
    for c in h['coins']:
        t, slowest, told = c['ticker'], 0, []
        for f in c['frames']:
            tf, began = f['tf'], time.time()
            got = ask('/v1/history', ticker=t, tf=tf, keys=','.join(KEYS)); slowest = max(slowest, time.time() - began)
            s = next(x for x in ask('/v1/sheet', ticker=t, tf=tf)['frames'])
            rows = {r[0]: r[1:] for r in db.execute("""SELECT extract(epoch FROM p.bar_time)::bigint, p.open::float8, p.high::float8, p.low::float8, p.close::float8 FROM asset_price p JOIN asset_catalog a USING (asset_key)
                WHERE a.asset_id = %s AND p.timeframe = %s AND p.bar_time >= to_timestamp(%s)""", (t, tf, got['t'][0])).fetchall()}
            both = [i for i, x in enumerate(got['t']) if x in rows]
            off = sum(1 for i in both if any(abs(got[k][i] - v) > 1e-9 * abs(v) for k, v in zip(('open', 'high', 'low', 'close'), rows[got['t'][i]])))
            step = {b - a for a, b in zip(got['t'], got['t'][1:])}
            same = len(got['t']) == len(set(got['t'])) and got['t'] == sorted(got['t']) and all(len(v) == len(got['t']) for v in got['columns'].values()) and not got['failed']
            r, n = s['readings']['rsi']['rsi']['v'], got['columns']['rsi.rsi'][-1]
            moved = got['t'][-1] + got['seconds'] != s['closed_at']          # a candle closed between the two questions
            if off or not both or not same or min(step) < got['seconds'] or not (moved or abs(r - n) < 1e-6 * max(1, abs(r))):
                told.append(f"{tf}: {off} of {len(both)} candles differ, whole {same}, rsi {n} and {r}")
        say(not told, f"{t}: the history of five timeframes is the database's candles and ends at the sheet's reading; slowest {1000 * slowest:.0f} ms" + (f"; {told}" if told else ''))
print('VERDICT', 'FAIL' if bad else 'PASS'); print('JOB_DONE'); sys.exit(bool(bad))
