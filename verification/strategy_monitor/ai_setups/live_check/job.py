"""Before the deploy of UD1120: the engine that judges the AI traders' strategies for the Setups table, on the real market, beside what the AI traders' own engine wrote down. Changes nothing: a copy of the asset-indicator-worker of this commit runs
here on the published candles and Redis-Assets, the database is read, and the migration is rehearsed and rolled back.

1. MIGRATION   20261231_140 applied in a transaction that is rolled back: its five strategies are there, nothing is left of it.
2. SIGNALS     every signal the AI traders' engine wrote of a rule (ai_trader.signal, since the version was saved) beside the new engine's of the same rule and coin: MATCH, ONLY_AI, ONLY_NEW.
3. PAST        the 15 rows' signals of the last 26 days beside the trades POST /v1/replay counts of the same rules.
4. ROWS        the 15 rows as the page will read them, how long an exchange takes, and the memory of the process.
"""
import datetime as dt, json, os, re, subprocess, threading, time, urllib.error, urllib.request
from pathlib import Path
import psycopg
from psycopg.rows import dict_row
HERE, KEY = Path('/job'), os.environ['INDICATOR_WORKER_KEY']
MINE = 'http://127.0.0.1:8099'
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
cwd, heard, worker = HERE / 'apps/asset-indicator-worker', [], None


def start():
    """the copy, once every coin of it is read"""
    global worker
    heard.clear()
    worker = subprocess.Popen(['node', '--max-old-space-size=256', '--single-threaded-gc', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', '../backtest-worker/loader/register.mjs', 'src/server.ts'], cwd=cwd,
                              env={**{k: v for k, v in os.environ.items() if k != 'DATABASE_URL'}, 'PORT': '8099', 'MALLOC_ARENA_MAX': '2'}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    threading.Thread(target=lambda out: [heard.append(x.strip()) for x in out], args=(worker.stdout,), daemon=True).start()
    began, m = time.time(), []
    while time.time() - began < 300 and (len(m) < 8 or not all(len(c.get('frames') or []) == 5 for c in m)):
        time.sleep(5)
        try:
            m = ask(MINE, '/v1/map')['coins']
        except (OSError, SystemExit):
            m = []
    say('READY', len(m), 'coins after', round(time.time() - began), 's; RSS', memory(worker.pid), 'MB')
    return [c['ticker'] for c in m]


def exchange(rules, since):
    """an answer, or None where the process ended over it: then how it ended, and a new one"""
    z = time.time()
    try:
        x = ask(MINE, '/v1/setups', {'rules': rules, 'trades': [], 'since': since}); say('TOOK', len(x['rows']), 'rows', round(1000 * (time.time() - z)), 'ms; RSS', memory(worker.pid), 'MB'); return x
    except OSError as e:
        time.sleep(3); say('ENDED', sum(len(r['coins']) for r in rules), 'rows', type(e).__name__, 'after', round(time.time() - z), 's; exit code', worker.poll(), '; its last lines', heard[-14:]); worker.kill(); start(); return None


try:
    coins, now = start(), int(time.time())
    # the process as it will run, with its 15 rows alone
    rules = [{'id': r['setup'], 'version': r['version'], 'name': r['title'], 'coins': r['coins'], 'entry': r['entry'], 'hours': r['hold_hours']} for r in mine]
    got = [exchange(rules, now - 3 * 86400) for _ in range(4)][-1]
    say('ERRORS', json.dumps(got['errors']))
    for r in got['rows']:
        say('ROW', r['setup'], r['ticker'][7:], 'score', r['score'], 'stage', r['stage'], 'left', r['left_s'], 'signal', r['signal'], '|', ' ; '.join(f"{c['n']}{'*' if c['holds'] else ''} {c['ind']} {c['tf']} [{c['ev']}] now {c['now']} needs {c['needs']} near {c['near']}" for c in r['conditions']))
    # 2: what the AI traders' engine wrote
    with psycopg.connect(os.environ['DATABASE_URL'], options='-c default_transaction_read_only=on -c statement_timeout=20000', row_factory=dict_row) as c:
        told = c.execute("SELECT s.strategy_id, s.ticker, extract(epoch FROM s.at)::bigint AS at, extract(epoch FROM s.created_at)::bigint AS wrote FROM ai_trader.signal s WHERE s.strategy_id IS NOT NULL AND s.ring_id IS NOT NULL").fetchall()
        versions = {r['strategy_id']: r for r in c.execute("""SELECT s.strategy_id, s.trader::text, s.name, s.version, s.status, s.entry, s.hold_hours, extract(epoch FROM s.created_at)::bigint AS since,
            extract(epoch FROM (SELECT min(n.created_at) FROM ai_trader.strategy n WHERE n.trader = s.trader AND n.name = s.name AND n.version > s.version))::bigint AS until FROM ai_trader.strategy s WHERE s.entry IS NOT NULL""")}
    ids = sorted({t['strategy_id'] for t in told})
    say('TOLD', len(told), 'signals of', len(ids), 'versions')
    both = only_ai = only_new = cannot = 0; missed = []
    of = lambda part: [{'id': f"ai_{v['strategy_id']}", 'version': v['version'], 'name': v['name'][:18], 'coins': (v['entry'].get('coins') or coins)[:20], 'entry': v['entry'], 'hours': v['hold_hours']} for v in part]      # noqa: E731
    for i in range(0, len(ids), 5):
        part = [versions[k] for k in ids[i:i + 5]]
        x = exchange(of(part), now - 6 * 86400)
        if x is None:
            say('LOST', ids[i:i + 5]); continue
        for v in part:
            k, words = v['strategy_id'], [e for q, e in x['errors'].items() if q.endswith(f"|ai_{v['strategy_id']}")]
            theirs = {(t['ticker'], t['at']) for t in told if t['strategy_id'] == k and t['at'] > now - 6 * 86400}
            # the first close an AI's rule is judged at is the newest one when it is saved
            ours = {(s['ticker'], s['t'] + 300) for s in x['signals'] if s['setup'] == f'ai_{k}' and max(v['since'] - {'5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1D': 86400}[v['entry']['timeframe']], now - 6 * 86400) < s['t'] + 300 < (v['until'] or now - 900)}
            if words and not ours:
                cannot += 1; say('CANNOT', k, v['name'], sorted(set(words))[:1]); continue
            both += len(theirs & ours); only_ai += len(theirs - ours); only_new += len(ours - theirs)
            for t, a in sorted(ours - theirs):
                near = [q for q in told if abs(q['at'] - a) <= 1800]; missed.append((k, t[7:], at(a), 'signals written of any rule within half an hour of it', len(near)))
            if theirs != ours:
                say('DIFF', k, v['trader'], v['name'], v['version'], v['status'], v['entry']['timeframe'], 'saved', at(v['since']), 'both', len(theirs & ours), 'only AI', [(t[7:], at(a)) for t, a in sorted(theirs - ours)][:12], 'only new', [(t[7:], at(a)) for t, a in sorted(ours - theirs)][:12])
    say('SIGNALS', 'both', both, 'only AI', only_ai, 'only new', only_new, 'rules that cannot stand on Setups', cannot, '; RSS', memory(worker.pid), 'MB')
    # the 15 rows beside the count of the past, without "one trade at a time": with it the count leaves out a signal while a trade is open, as edge-bff does for the paper trades
    now = int(time.time()); got = exchange(rules, now - 26 * 86400)
    for q in rules:
        for coin in q['coins']:
            e = {k: v for k, v in q['entry'].items() if k not in ('risks', 'risk_pct', 'coins', 'one_at_a_time')}
            x = ask(MINE, '/v1/replay', {'ticker': coin, 'timeframe': e['timeframe'], 'cost_pct': .1, 'least_reward': 0, 'rules': [{'id': 'x', 'entry': e, 'hours': q['hours']}]})['rules'][0]
            # a trade that has not ended yet is not among those of the replay, whose candles end with the last published day
            z = x['until'] - (q['hours'] + 1) * 3600; then = {t for t, _ in x['trades'] if now - 26 * 86400 < t < z}; new = {s['t'] + 300 for s in got['signals'] if s['setup'] == q['id'] and s['ticker'] == coin}
            say('PAST', q['id'], coin[7:], 'both', len(then & new), 'only replay', [at(t) for t in sorted(then - new)], 'only new', [at(t) for t in sorted(new - then) if t < z], '; later, not to be compared yet', len([t for t in new if t >= z]))
    for q in missed:
        say('MISSED', *q)
    say('HEARD', [x for x in heard if '"level":"error"' in x or '"level":"warn"' in x][:5])
finally:
    worker.terminate()
say('JOB_DONE')
