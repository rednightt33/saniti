"""Reads only: what the engine answers, as JSON, to lay two moments side by side (EXEC UD1177, before and after the install)."""
import hashlib, json, os, sys, time, urllib.error, urllib.request
from pathlib import Path
from types import SimpleNamespace
import psycopg
from psycopg.rows import dict_row
sys.path.insert(0, str(Path(__file__).resolve().parent))
from app.strategy_added import Rules, rule_of
from app.counted import count
KEY = os.environ['INDICATOR_WORKER_KEY']; URL = 'http://asset-indicator-worker.railway.internal:8080'
say = lambda *a: print('OUT', *a, flush=True)
def ask(path, body=None, tries=40):
    for _ in range(tries):
        try:
            a = time.time(); r = urllib.request.urlopen(urllib.request.Request(URL + path, json.dumps(body).encode() if body is not None else None, {'x-indicator-worker-key': KEY, 'content-type': 'application/json'}), timeout=280).read(); return r, round(1000 * (time.time() - a))
        except urllib.error.HTTPError as e:
            last = f'{e.code} {e.read()[:150]}'
            if e.code not in (503, 404): break
        except OSError as e: last = str(e)
        time.sleep(5)
    say('REFUSED', path[:60], last); return b'null', -1
def times(name, path, body=None, n=12, wait=1):
    t = sorted(ask(path, body)[1] for _ in range(n) if not time.sleep(wait)); say('MS', name, 'least', t[0], 'median', t[len(t) // 2], 'most', t[-1]); return t
connect = lambda: psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c lock_timeout=5000 -c statement_timeout=20000')
S = {'at': int(time.time())}; P = json.loads(Path('/job/params.json').read_text()); END = P['until']
R = Rules(SimpleNamespace(indicator_worker_url=URL, indicator_worker_key=KEY), SimpleNamespace(connect=connect)); took = []
for _ in range(20):
    a = time.time(); got = R.exchange(int(time.time()) - 3 * 86400, []); took.append(round(1000 * (time.time() - a))); time.sleep(2)
took.sort(); S['ms'] = {'setups': took}; S['rows'] = sorted(f"{r['setup']}|{r['ticker']}" for r in got['rows']); S['unread'] = sorted(map(list, got['unread']))
say('ROWS', len(got['rows']), 'cannot be judged', S['unread'], '| ms least', took[0], 'median', took[10], 'most', took[-1])
with connect() as c: standing = c.execute('SELECT * FROM edge_bff.strategy_added WHERE removed_at IS NULL ORDER BY setup').fetchall()
rules = [rule_of(r) for r in standing]; since = END - 56 * 86400
x = json.loads(ask('/v1/setups', {'rules': rules, 'trades': [], 'since': since})[0]); S['signals'] = sorted([s['setup'], s['ticker'], s['side'], s['t'], s['close'], round(s['atr'], 8)] for s in x['signals'] if since + 7200 <= s['t'] < END)
asks = [{'id': str(i), 'ticker': s[1], 'setup': s[0], 'version': next(r['version'] for r in rules if r['id'] == s[0]), 'signal_t': s[3] + P['tf'][s[0]], 'atr': s[5], 'extreme': None, 'held': None} for i, s in enumerate(S['signals'])] if P.get('tf') else []
S['past'] = {}
for r in standing:
    for t in r['coins']:
        b, ms = ask('/v1/replay', {'ticker': t, 'timeframe': r['entry']['timeframe'], 'cost_pct': .1, 'least_reward': 1.2, 'rules': [{'id': '1', 'entry': {'one_at_a_time': 'coin', **r['entry']}, 'hours': r['hold_hours']}]}); q = json.loads(b)['rules'][0]; S['past'][f"{r['setup']}|{t}"] = [q.get('since'), ms, [[a, round(p, 4)] for a, p in q.get('trades', []) if a < END - 30 * 86400], q.get('error')]
say('PAST', len(S['past']), 'errors', [k for k, v in S['past'].items() if v[3]], 'ms median', sorted(v[1] for v in S['past'].values())[len(S['past']) // 2])
for name, path, body, n in (('sheet of HYPE', '/v1/sheet?ticker=CRYPTO:HYPE', None, 12), ('sheet of BTC as text', '/v1/sheet?ticker=CRYPTO:BTC&as=text', None, 12), ('map', '/v1/map', None, 12), ('unusual 1h', '/v1/unusual?tf=1h', None, 12), ('price', '/v1/price?ticker=CRYPTO:BTC', None, 12), ('bars of a chart', '/v1/setups/bars', {'ticker': 'CRYPTO:HYPE', 'to': None}, 12), ('past as a file', '/v1/past?ticker=CRYPTO:ETH&tf=1h&keys=rsi,ema,dv_funding&since=2026-06-01&until=2026-12-20', None, 4)):
    S['ms'][name] = times(name, path, body, n, .3)
h = lambda b: hashlib.sha256(b).hexdigest()[:16]; S['file'] = h(ask('/v1/past?ticker=CRYPTO:ETH&tf=1h&keys=rsi,ema,dv_funding&since=2026-06-01&until=2026-12-20')[0]); S['catalog'] = h(ask('/v1/catalog')[0])
S['then'] = {t: h(ask(f'/v1/then?ticker=CRYPTO:{t}&at={END - 3 * 86400}&tf=1h')[0]) for t in ('BTC', 'HYPE', 'ETH')}
m = json.loads(ask('/v1/map')[0]); S['coins'] = sorted(c['ticker'] for c in m['coins']); S['errors'] = [c['ticker'] for c in m['coins'] if c.get('error')]
with connect() as c:
    S['db'] = {'added': h(json.dumps([dict(r) for r in standing], default=str, sort_keys=True).encode()), 'settings': h(json.dumps(c.execute('SELECT settings FROM edge_bff.strategy_settings WHERE id = 1').fetchone()['settings'], sort_keys=True).encode()),
               'trades': {r['status']: r['n'] for r in c.execute('SELECT status, count(*) AS n FROM edge_bff.strategy_trades GROUP BY 1').fetchall()}, 'old': h(json.dumps([dict(r) for r in c.execute("SELECT trade_id, setup, ticker, status, entry, stop, target, exit, ended_by, result_pct FROM edge_bff.strategy_trades WHERE coalesce(ended_at, signal_at) < to_timestamp(%s) AND status IN ('closed', 'skipped') ORDER BY trade_id", (P['db_until'],)).fetchall()], default=str).encode()),
               'engine': {r['ticker'][7:]: [str(r['candle_at'])[:16], r['stopped_told_at'] and str(r['stopped_told_at'])[:16]] for r in c.execute('SELECT ticker, candle_at, stopped_told_at FROM edge_bff.strategy_engine').fetchall()},
               'open': [[r['trade_id'], r['setup'], r['ticker'][7:], str(r['entry']), str(r['stop']), str(r['target'])] for r in c.execute("SELECT * FROM edge_bff.strategy_trades WHERE status IN ('open', 'entering') ORDER BY 1").fetchall()]}
    for k, q in (('rings', "SELECT to_char(at, 'DD HH24') AS h, count(*) AS n FROM ai_trader.alarm_ring WHERE at > now() - interval '12 hours' GROUP BY 1 ORDER BY 1"), ('calls', "SELECT count(*) AS n FROM ai_trader.call WHERE started_at > now() - interval '12 hours'"), ('strategies', "SELECT status, count(*) AS n FROM ai_trader.strategy GROUP BY 1 ORDER BY 1"), ('trades', 'SELECT status, count(*) AS n FROM ai_trader.trade GROUP BY 1 ORDER BY 1'), ('replay', "SELECT count(*) AS n, max(counted_at) AS newest FROM ai_trader.replay"),
                 ('connections', 'SELECT count(*) AS n FROM pg_stat_activity'), ('size', "SELECT pg_total_relation_size('edge_bff.strategy_trades') AS n"), ('tables', "SELECT count(*) AS n FROM information_schema.tables WHERE table_schema = 'edge_bff'"), ('strategy_past', "SELECT to_regclass('edge_bff.strategy_past')::text AS n")):
        try: S['db'][k] = [dict(r) for r in c.execute(q).fetchall()]
        except psycopg.Error as e: S['db'][k] = str(e).split('\n')[0]; c.rollback()
say('DB', json.dumps(S['db'], default=str)[:3000]); b = json.dumps(S, default=str)
for i in range(0, len(b), 3000): print('SNAP', i // 3000, b[i:i + 3000], flush=True)
print('JOB_DONE')
