"""Before the deploy of UD1120: the engine that judges the AI traders' strategies for the Setups table, on the real market, beside what the AI traders' own engine wrote down. Changes nothing: a copy of the asset-indicator-worker of this commit runs
here on the published candles and Redis-Assets, the database is read, and the migration is rehearsed and rolled back.

1. MIGRATION   20261231_140 applied in a transaction that is rolled back: its five strategies are there, nothing is left of it.
2. SIGNALS     every signal the AI traders' engine wrote of a rule (ai_trader.signal, since the version was saved) beside the new engine's of the same rule and coin: MATCH, ONLY_AI, ONLY_NEW.
3. PAST        the 15 rows' signals of the last 27 days beside the trades of POST /v1/replay of the worker that runs now.
4. ROWS        the 15 rows as the page will read them, how long an exchange takes, and the memory of the process.
"""
import datetime as dt, json, os, re, subprocess, threading, time, urllib.error, urllib.request
from pathlib import Path
import psycopg
from psycopg.rows import dict_row
HERE, KEY = Path('/job'), os.environ['INDICATOR_WORKER_KEY']
LIVE, MINE = 'http://asset-indicator-worker.railway.internal:8080', 'http://127.0.0.1:8099'
say = lambda *a: print(*a, flush=True)      # noqa: E731
at = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime('%m-%d %H:%M')      # noqa: E731


def ask(origin, path, body=None):
    r = urllib.request.Request(origin + path, None if body is None else json.dumps(body, default=str).encode(), {'x-indicator-worker-key': KEY, 'content-type': 'application/json'})
    try:
        return json.loads(urllib.request.urlopen(r, timeout=280).read())
    except urllib.error.HTTPError as e:
        raise SystemExit(f'{path} {e.code} {e.read()[:300]}')


def memory(pid):
    return round(int(re.search(r'VmRSS:\s+(\d+)', Path(f'/proc/{pid}/status').read_text()).group(1)) / 1024)


def rehearse():
    sql = (HERE / '20261231_140_edge_bff_strategy_added.sql').read_text()
    sql = re.sub(r'^(BEGIN|COMMIT);$', '', sql, flags=re.M)
    with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row) as c:
        c.execute(sql)
        rows = c.execute('SELECT * FROM edge_bff.strategy_added ORDER BY setup').fetchall()
        rules = c.execute('SELECT count(*) n, count(coins) counted FROM edge_bff.ai_trader_rules').fetchone()
        settings = c.execute("SELECT settings ->> 'max_open' AS m, revision FROM edge_bff.strategy_settings WHERE id = 1").fetchone()
        c.rollback()
        left = c.execute("SELECT to_regclass('edge_bff.strategy_added') IS NULL AND to_regclass('edge_bff.ai_trader_rules') IS NULL AS gone, (SELECT settings ->> 'max_open' FROM edge_bff.strategy_settings WHERE id = 1) AS m").fetchone()
        c.rollback()
    say('MIGRATION', len(rows), 'strategies', sum(len(r['coins']) for r in rows), 'rows; rules to choose from', rules['n'], 'counted', rules['counted'], '; max_open', settings, '; after the rollback', left)
    return rows


mine = rehearse()
cwd = HERE / 'apps/asset-indicator-worker'
worker = subprocess.Popen(['node', '--max-old-space-size=256', '--single-threaded-gc', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', '../backtest-worker/loader/register.mjs', 'src/server.ts'], cwd=cwd,
                          env={**{k: v for k, v in os.environ.items() if k != 'DATABASE_URL'}, 'PORT': '8099', 'MALLOC_ARENA_MAX': '2'}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
heard = []
threading.Thread(target=lambda: [heard.append(x.strip()) for x in worker.stdout], daemon=True).start()
try:
    began, want = time.time(), len(ask(LIVE, '/v1/map')['coins'])
    while time.time() - began < 300:
        time.sleep(5)
        try:
            m = [c for c in ask(MINE, '/v1/map')['coins'] if len(c.get('frames') or []) == 5]
        except (OSError, SystemExit):
            m = []
        if len(m) >= want:
            break
    say('READY', len(m), 'of', want, 'coins after', round(time.time() - began), 's; RSS', memory(worker.pid), 'MB', [x for x in heard if '"error"' in x][:5])
    now = int(time.time())
    # 4 first: the process as it will run, with its 15 rows alone
    rules = [{'id': r['setup'], 'version': r['version'], 'name': r['title'], 'coins': r['coins'], 'entry': r['entry'], 'hours': r['hold_hours']} for r in mine]
    for k in range(4):
        a = time.time(); got = ask(MINE, '/v1/setups', {'rules': rules, 'trades': [], 'since': now - 27 * 86400}); say('TOOK', round(1000 * (time.time() - a)), 'ms; RSS', memory(worker.pid), 'MB'); time.sleep(0 if k else 1)
    say('ERRORS', json.dumps(got['errors']))
    for r in got['rows']:
        say('ROW', r['setup'], r['ticker'][7:], 'score', r['score'], 'stage', r['stage'], 'left', r['left_s'], 'signal', r['signal'], '|', ' ; '.join(f"{c['n']}{'*' if c['holds'] else ''} {c['ind']} {c['tf']} [{c['ev']}] now {c['now']} needs {c['needs']} near {c['near']}" for c in r['conditions']))
    # 3: the past, by the worker that runs now
    for r in mine:
        for coin in r['coins']:
            x = ask(LIVE, '/v1/replay', {'ticker': coin, 'timeframe': r['timeframe'], 'cost_pct': .1, 'least_reward': 0, 'rules': [{'id': 'x', 'entry': {k: v for k, v in r['entry'].items() if k not in ('risks', 'risk_pct', 'coins')}, 'hours': r['hold_hours']}]})['rules'][0]
            a, z = now - 27 * 86400 + 86400, x['until'] - 86400
            then, new = {t for t, _ in x.get('trades', []) if a < t < z}, {s['t'] + 600 for s in got['signals'] if s['setup'] == r['setup'] and s['ticker'] == coin}
            # a trade goes in 5 minutes after the close, a signal is of the 5 minutes that ended then; one nobody could follow to its end is not among the trades
            new_in = {t for t in new if a < t < z}
            say('PAST', r['setup'], coin[7:], 'both', len(then & new_in), 'only replay', [at(t) for t in sorted(then - new_in)], 'only new', [at(t) for t in sorted(new_in - then)], x.get('error') or '')
    # 2: what the AI traders' engine wrote
    with psycopg.connect(os.environ['DATABASE_URL'], options='-c default_transaction_read_only=on -c statement_timeout=20000', row_factory=dict_row) as c:
        told = c.execute("SELECT s.strategy_id, s.ticker, extract(epoch FROM s.at)::bigint AS at, extract(epoch FROM s.created_at)::bigint AS wrote FROM ai_trader.signal s WHERE s.strategy_id IS NOT NULL AND s.ring_id IS NOT NULL").fetchall()
        versions = {r['strategy_id']: r for r in c.execute("""SELECT s.strategy_id, s.trader::text, s.name, s.version, s.status, s.entry, s.hold_hours, extract(epoch FROM s.created_at)::bigint AS since,
            extract(epoch FROM (SELECT min(n.created_at) FROM ai_trader.strategy n WHERE n.trader = s.trader AND n.name = s.name AND n.version > s.version))::bigint AS until FROM ai_trader.strategy s WHERE s.entry IS NOT NULL""")}
    ids, coins = sorted({t['strategy_id'] for t in told}), [c['ticker'] for c in ask(MINE, '/v1/map')['coins']]
    say('TOLD', len(told), 'signals of', len(ids), 'versions')
    both = only_ai = only_new = cannot = 0
    for i in range(0, len(ids), 20):
        part = [versions[k] for k in ids[i:i + 20]]
        x = ask(MINE, '/v1/setups', {'rules': [{'id': f"ai_{v['strategy_id']}", 'version': v['version'], 'name': v['name'][:18], 'coins': (v['entry'].get('coins') or coins)[:20], 'entry': v['entry'], 'hours': v['hold_hours']} for v in part], 'trades': [], 'since': now - 6 * 86400})
        for v in part:
            k, words = v['strategy_id'], [e for q, e in x['errors'].items() if q.endswith(f"|ai_{v['strategy_id']}")]
            theirs = {(t['ticker'], t['at']) for t in told if t['strategy_id'] == k and t['at'] > now - 6 * 86400}
            ours = {(s['ticker'], s['t'] + 300) for s in x['signals'] if s['setup'] == f'ai_{k}' and v['since'] < s['t'] + 300 < (v['until'] or now - 900)}
            if words and not ours:
                cannot += 1; say('CANNOT', k, v['name'], sorted(set(words))[:1]); continue
            both += len(theirs & ours); only_ai += len(theirs - ours); only_new += len(ours - theirs)
            if theirs != ours:
                say('DIFF', k, v['trader'], v['name'], v['version'], v['status'], v['entry']['timeframe'], 'saved', at(v['since']), 'both', len(theirs & ours), 'only AI', [(t[7:], at(a)) for t, a in sorted(theirs - ours)][:12], 'only new', [(t[7:], at(a)) for t, a in sorted(ours - theirs)][:12])
    say('SIGNALS', 'both', both, 'only AI', only_ai, 'only new', only_new, 'rules that cannot stand on Setups', cannot, '; RSS', memory(worker.pid), 'MB')
    say('HEARD', [x for x in heard if '"level":"error"' in x or '"level":"warn"' in x][:5])
finally:
    worker.terminate()
say('JOB_DONE')
