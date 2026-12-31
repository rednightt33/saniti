"""Why a signal the AI traders' engine wrote is not among those of the Setups engine now, or the other way round (UD1120): the worker of this commit and the one of an older commit (run.sh OLD=<commit>) side by side on the same data, for one
rule and coin at a time: their signals, those of a count of the past, what the AI's engine wrote down when it judged the close, and what stands there now. Reads only."""
import datetime as dt, json, os, subprocess, threading, time, urllib.error, urllib.request
import psycopg
from psycopg.rows import dict_row
KEY = os.environ['INDICATOR_WORKER_KEY']
CASES = json.loads(open('/job/params.json').read())['cases']
say = lambda *a: print(*a, flush=True)      # noqa: E731
at = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime('%m-%d %H:%M')      # noqa: E731
when = lambda s: int(dt.datetime.strptime(s, '%Y-%m-%d %H:%M').replace(tzinfo=dt.timezone.utc).timestamp())      # noqa: E731


def ask(port, path, body=None):
    r = urllib.request.Request(f'http://127.0.0.1:{port}{path}', None if body is None else json.dumps(body, default=str).encode(), {'x-indicator-worker-key': KEY, 'content-type': 'application/json'})
    try:
        return json.loads(urllib.request.urlopen(r, timeout=280).read())
    except urllib.error.HTTPError as e:
        return {'refused': e.read()[:200].decode()}


def start(root, port):
    w = subprocess.Popen(['node', '--max-old-space-size=256', '--single-threaded-gc', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', '../backtest-worker/loader/register.mjs', 'src/server.ts'], cwd=f'{root}/apps/asset-indicator-worker',
                         env={**{k: v for k, v in os.environ.items() if k != 'DATABASE_URL'}, 'PORT': str(port), 'MALLOC_ARENA_MAX': '2'}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    threading.Thread(target=lambda: [None for _ in w.stdout], daemon=True).start()
    return w


with psycopg.connect(os.environ['DATABASE_URL'], options='-c default_transaction_read_only=on -c statement_timeout=20000', row_factory=dict_row) as c:
    rules = {r['strategy_id']: r for r in c.execute('SELECT strategy_id, trader::text, name, version, entry, hold_hours, created_at FROM ai_trader.strategy WHERE strategy_id = ANY(%s)', ([x[0] for x in CASES],))}
    told = c.execute('SELECT strategy_id, ticker, extract(epoch FROM at)::bigint AS at, created_at, checks FROM ai_trader.signal WHERE strategy_id = ANY(%s) ORDER BY at', ([x[0] for x in CASES],)).fetchall()
W = {8099: start('/job', 8099), 8098: start('/job/old', 8098)}
try:
    began, left = time.time(), set(W)
    while left and time.time() - began < 400:
        time.sleep(5)
        for p in list(left):
            try:
                m = ask(p, '/v1/map')['coins']
                left -= {p} if len(m) >= 8 and all(len(x.get('frames') or []) == 5 for x in m) else set()
            except (OSError, KeyError):
                pass
    say('READY', sorted(set(W) - left), round(time.time() - began), 's')
    for k, coin, moment in CASES:
        r, t = rules[k], when(moment); ticker = 'CRYPTO:' + coin
        rule = {'id': f'ai_{k}', 'version': r['version'], 'name': 'x', 'coins': [ticker], 'entry': r['entry'], 'hours': r['hold_hours']}
        say('CASE', k, r['trader'], r['name'], coin, moment, '; saved', r['created_at'].strftime('%m-%d %H:%M'), '; AI signals', [at(q['at']) for q in told if q['strategy_id'] == k and q['ticker'] == ticker])
        for p, name in ((8099, 'new'), (8098, 'old')):
            x = ask(p, '/v1/setups', {'rules': [rule], 'trades': [], 'since': int(time.time()) - 6 * 86400})
            e = {a: b for a, b in r['entry'].items() if a not in ('risks', 'risk_pct', 'coins', 'one_at_a_time')}
            z = ask(p, '/v1/replay', {'ticker': ticker, 'timeframe': e['timeframe'], 'cost_pct': .1, 'least_reward': 0, 'rules': [{'id': 'x', 'entry': e, 'hours': r['hold_hours']}]})
            say(' ', name, 'signals', [at(s['t'] + 300) for s in x.get('signals', [])], x.get('errors') or x.get('refused') or '', '; past', [at(q) for q, _ in (z.get('rules') or [{}])[0].get('trades', []) if q > time.time() - 6 * 86400], 'until', at(z['rules'][0]['until']) if z.get('rules') else z)
        for q in told:
            if q['strategy_id'] == k and q['ticker'] == ticker and q['at'] == t:
                say('  the AI engine wrote at', q['created_at'].strftime('%m-%d %H:%M:%S'), json.dumps(q['checks'], ensure_ascii=False)[:1500])
        for off in (-1, 0):
            tf = {'5m': 300, '15m': 900, '1h': 3600, '4h': 14400}[r['entry']['timeframe']]
            c = ask(8099, '/v1/setups/chart', {'ticker': ticker, 'rule': rule, 'to': t + off * tf, 'trade': False})
            say('  now, at', at(t + off * tf), [(p['name'], p['now']) for p in c.get('panes', [])], [(v['word'], v['v']) for v in c.get('levels', [])], c.get('refused') or '')
        steps, e = [], r['entry']
        while e:
            steps.append(e); e = e.get('setup')
        keys = sorted({q['indicator'] for s in steps for q in s['conditions'] if q['indicator'] != 'price'})
        h = ask(8099, f'/v1/history?ticker={ticker}&tf={r["entry"]["timeframe"]}&keys={",".join(keys)}&candles=400')
        say('  RULE', json.dumps({a: r['entry'].get(a) for a in ('conditions', 'setup')})[:1500])
        used = sorted({f"{q['indicator']}.{q['output']}" for s in steps for q in s['conditions'] if q['indicator'] != 'price'})
        for n in [n for n, q in enumerate(h.get('t', [])) if t - 6 * tf <= q <= t]:
            say('   candle', at(h['t'][n]), 'close', h['close'][n], {u: h['columns'][u][n] for u in used if u in h['columns']})
finally:
    for w in W.values():
        w.terminate()
say('JOB_DONE')
