"""After the fixes of the check of 2026-12-31, on the real market and before a deploy (ERRORS M1928, M1897): a copy of the asset-indicator-worker of this commit reads the published candles and Redis-Assets, and paper trades that wait for
their entry are put to it. Says, for every coin of the 15 rows, how many seconds after a 5-minute candle opened its entry was known, and whether that price is still the candle's open once it closed; then the 15 rows' signals beside the count
of the past, and how old each contract's figures are. Changes nothing: the database is read once, for the rules.
Since the findings the user handed in: a stop touched in the candle that runs is told then and is the same after its close (ERRORS M1918); the sums of every row's past, for the one coin stored without (M1919); the coins that fit the heap (M1924, coins_memory.ts)."""
import datetime as dt, json, os, subprocess, threading, time, urllib.request
from pathlib import Path
import psycopg
from psycopg.rows import dict_row
HERE, KEY, MINE = Path('/job'), os.environ['INDICATOR_WORKER_KEY'], 'http://127.0.0.1:8099'
say = lambda *a: print(*a, flush=True)      # noqa: E731
at = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime('%d %H:%M:%S')      # noqa: E731


def ask(path, body=None):
    r = urllib.request.Request(MINE + path, None if body is None else json.dumps(body, default=str).encode(), {'x-indicator-worker-key': KEY, 'content-type': 'application/json'})
    return json.loads(urllib.request.urlopen(r, timeout=280).read())


with psycopg.connect(os.environ['DATABASE_URL'], options='-c default_transaction_read_only=on -c statement_timeout=20000', row_factory=dict_row) as c:
    mine = c.execute('SELECT setup, version, title, coins, entry, hold_hours, side FROM edge_bff.strategy_added WHERE removed_at IS NULL ORDER BY setup').fetchall()
rules = [{'id': r['setup'], 'version': r['version'], 'name': r['title'], 'coins': r['coins'], 'entry': r['entry'], 'hours': r['hold_hours']} for r in mine]
heard = []
worker = subprocess.Popen(['node', '--max-old-space-size=256', '--single-threaded-gc', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', '../backtest-worker/loader/register.mjs', 'src/server.ts'], cwd=HERE / 'apps/asset-indicator-worker',
                          env={**{k: v for k, v in os.environ.items() if k != 'DATABASE_URL'}, 'PORT': '8099', 'MALLOC_ARENA_MAX': '2'}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
threading.Thread(target=lambda out: [heard.append(x.strip()) for x in out], args=(worker.stdout,), daemon=True).start()
try:
    began, got = time.time(), None
    while time.time() - began < 200:
        time.sleep(5)
        try:
            got = ask('/v1/setups', {'rules': rules, 'trades': [], 'since': int(time.time()) - 26 * 86400})
        except OSError:
            continue
        if len(got['rows']) == sum(len(r['coins']) for r in rules):
            break
    say('READY after', round(time.time() - began), 's:', len(got['rows']), 'rows; errors', got['errors'])
    now = time.time()
    say('CONTRACTS', {f"{r['setup']} on {r['ticker'][7:]}": {k[7:]: None if v is None else round((now - v - 300) / 60, 1) for k, v in r['contracts'].items()} for r in got['rows'] if r['contracts']}, 'minutes since the close of the newest figures its rule reads')
    # one waiting trade a coin, whose entry is the open of the next 5 minutes: the first rule that stands on the coin
    coins = sorted({t for r in rules for t in r['coins']})
    open_ = (int(time.time()) // 300 + 1) * 300
    trades = []
    for t in coins:
        r = next(q for q in rules if t in q['coins'])
        row = next(q for q in got['rows'] if q['ticker'] == t and q['setup'] == r['id'])
        trades.append({'id': t, 'ticker': t, 'setup': r['id'], 'signal_t': open_ - 600, 'atr': row['plan']['price'] * .01, 'extreme': row['plan']['price'], 'held': None})
    known, last = {}, 0
    while time.time() < open_ + 200 and len(known) < len(coins):
        for x in ask('/v1/setups', {'rules': rules, 'trades': trades, 'since': int(time.time()) - 3 * 86400})['trades']:
            if x.get('entry') and x['id'] not in known:
                known[x['id']] = (time.time(), x['entry'])
        time.sleep(1)
    # a long bought there whose stop lies a hair over the price of now: it is touched already
    held = [{**t, 'id': 'held ' + t['id'], 'held': {'side': 'long', 'entry_t': open_, 'stop': known[t['id']][1]['price'] * 1.00001, 'target': 9e12, 'until': open_ + 90 * 3600}} for t in trades if t['id'] in known and known[t['id']][1]['t'] == open_]
    ends = lambda: {x['id']: x.get('end') for x in ask('/v1/setups', {'rules': rules, 'trades': held, 'since': int(time.time()) - 3 * 86400})['trades']}      # noqa: E731
    z, early = time.time(), ends()
    while time.time() < open_ + 330:
        time.sleep(5)
    for _ in range(12):
        final = {x['id']: x.get('entry') for x in ask('/v1/setups', {'rules': rules, 'trades': trades, 'since': int(time.time()) - 3 * 86400})['trades']}
        bars = {t: ask('/v1/setups/bars', {'ticker': t, 'to': None}) for t in coins}
        if all(b['t0'] is not None for b in bars.values()):
            break
        time.sleep(5)
    for t in coins:
        k, e = known.get(t), final.get(t)
        say('ENTRY', t[7:], 'candle', at(open_), 'known after', None if not k else round(k[0] - k[1]['t'], 1), 's at', k and k[1]['price'], '; candle it took', k and at(k[1]['t']), '; the same after its close', bool(k and e) and (k[1]['price'], k[1]['t']) == (e['price'], e['t']), e and e['price'])
    over = ends()
    for t in held:
        a, b = early[t['id']], over[t['id']]
        say('STOP', t['ticker'][7:], 'told', round(z - open_), 's into the candle', bool(a), '; the same price and reason after its close', bool(a and b) and (a['price'], a['why']) == (b['price'], b['why']))
    # what the count of the past gives now for the rows as they stand, in the shape edge-bff stores (app/counted.py)
    for q in rules:
        for coin in q['coins']:
            x = ask('/v1/replay', {'ticker': coin, 'timeframe': q['entry']['timeframe'], 'cost_pct': .1, 'least_reward': 1.2, 'grid': {'stops': [1], 'times': [1.2]}, 'rules': [{'id': '1', 'entry': {'one_at_a_time': 'coin', **q['entry']}, 'hours': q['hours']}]})['rules'][0]
            net, r = [v for _, v in x['trades']], [g[-1] for g in x['grid'] if g[-1] is not None]
            say('SUMS', q['id'], coin[7:], json.dumps({'since': x['since'], 'n': len(net), 'won': round(100 * sum(v > 0 for v in net) / len(net), 2), 'mean': round(sum(net) / len(net), 2), 'sums': [len(r), round(sum(r), 4), round(sum(v * v for v in r), 4), round(sum(v for v in net if v > 0), 4), round(-sum(v for v in net if v < 0), 4)]}))
    # the signals beside the count of the past, one trade at a time taken out of the rule
    since = int(time.time()) - 26 * 86400
    for q in rules:
        for coin in q['coins']:
            e = {k: v for k, v in q['entry'].items() if k not in ('risks', 'risk_pct', 'coins', 'one_at_a_time')}
            x = ask('/v1/replay', {'ticker': coin, 'timeframe': e['timeframe'], 'cost_pct': .1, 'least_reward': 0, 'rules': [{'id': 'x', 'entry': e, 'hours': q['hours']}]})['rules'][0]
            z = x['until'] - (q['hours'] + 1) * 3600
            then = {t for t, _ in x['trades'] if since < t < z}
            new = {s['t'] + 300 for s in got['signals'] if s['setup'] == q['id'] and s['ticker'] == coin and since < s['t'] + 300 < z}
            say('PAST', q['id'], coin[7:], 'both', len(then & new), 'only the count', [at(t) for t in sorted(then - new)], 'only the table', [at(t) for t in sorted(new - then)])
    say('HEARD', [x for x in heard if '"level":"error"' in x or '"level":"warn"' in x][:5])
finally:
    worker.terminate()
Path('/job/rules.json').write_text(json.dumps(rules, default=str))
for n in (11, 14, 15, 16, 18, 20):
    r = subprocess.run(['node', '--max-old-space-size=256', '--single-threaded-gc', '--expose-gc', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', '../backtest-worker/loader/register.mjs', '../../verification/strategy_monitor/check_20261231/coins_memory.ts', str(n)],
                       cwd=HERE / 'apps/asset-indicator-worker', env={k: v for k, v in os.environ.items() if k != 'DATABASE_URL'}, capture_output=True, text=True, timeout=600)
    say('COINS', n, 'exit', r.returncode, next((x for x in r.stdout.splitlines() if x.startswith('MEMORY')), r.stderr.strip().splitlines()[-1:][0:1] and [x for x in r.stderr.splitlines() if 'heap' in x.lower()][:1]))
say('JOB_DONE')
