"""Reads only: the statistics and the thesis as the version that runs gives them, from the live rows, beside a count asked anew (criteria F2 to F6, P6)."""
import json, os, sys, time, urllib.request
from pathlib import Path
from types import SimpleNamespace
import psycopg
from psycopg.rows import dict_row
sys.path.insert(0, str(Path(__file__).resolve().parent))
import types
# the page's other parts are not needed here: the file of the statistics is the one that runs
for name, has in (('backtest', ('accepts_gzip',)), ('principal', ('LIVE', 'Principal', 'beta_only')), ('shell_files', ()), ('telegram_alerts', ('SIGNALS',))):
    m = types.ModuleType('app.' + name); [setattr(m, k, type(k, (), {})) for k in has]; sys.modules['app.' + name] = m
import app; [setattr(app, n, sys.modules['app.' + n]) for n in ('backtest', 'principal', 'shell_files', 'telegram_alerts')]
from app import strategy as S
from app.strategy_added import setup_of, rule_of
KEY = os.environ['INDICATOR_WORKER_KEY']; URL = 'http://asset-indicator-worker.railway.internal:8080'; say = lambda *a: print('OUT', *a, flush=True)
def connect():
    c = psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=30000'); c.execute('SET ROLE edge_bff_runtime'); c.commit(); return c
def post(path, body):
    for _ in range(30):
        try: return json.loads(urllib.request.urlopen(urllib.request.Request(URL + path, json.dumps(body).encode(), {'x-indicator-worker-key': KEY, 'content-type': 'application/json'}), timeout=280).read())
        except OSError as e: last = e; time.sleep(5)
    raise SystemExit(str(last))
kind = next(k for k in vars(S).values() if isinstance(k, type) and 'stats' in vars(k)); me = SimpleNamespace(store=SimpleNamespace(connect=connect))
with connect() as c:
    say('READS AS', c.execute('SELECT current_user AS u').fetchone()['u'])
    rows = c.execute('SELECT setup, version, ticker, since, until, source, jsonb_array_length(trades) AS n, octet_length(trades::text) AS bytes, counted_at FROM edge_bff.strategy_past ORDER BY 1, 3').fetchall()
    added = c.execute('SELECT * FROM edge_bff.strategy_added WHERE removed_at IS NULL ORDER BY setup').fetchall()
    engine = {r['ticker']: r['setups'] for r in c.execute('SELECT ticker, setups FROM edge_bff.strategy_engine').fetchall()}
    closed = c.execute("SELECT setup, version, ticker, count(*) AS n FROM edge_bff.strategy_trades WHERE status = 'closed' GROUP BY 1, 2, 3 ORDER BY 1").fetchall()
say('F3 rows', len(rows), 'largest', max([r['bytes'] for r in rows] or [0]), 'bytes', [(r['setup'], r['ticker'][7:], r['n']) for r in rows])
say('ENGINE', json.dumps(engine)); say('CLOSED', json.dumps(closed))
same, other = 0, []
for a in added:
    for t in a['coins']:
        got = S and kind.stats(me, t, a['setup'], a['version']); q, = post('/v1/replay', {'ticker': t, 'timeframe': a['entry']['timeframe'], 'cost_pct': .1, 'least_reward': 1.2, 'ends': True, 'rules': [{'id': '1', 'entry': {'one_at_a_time': 'coin', **a['entry']}, 'hours': a['hold_hours']}]})['rules']
        fresh = [[x[0], e[0], round(x[1], 4), e[1]] for x, e in zip(q['trades'], q['ends'])]; cut = got['paper_from']; want = [x for x in fresh if cut is None or x[1] <= cut]
        ok = got['past'] is not None and [list(x) for x in got['past']] == want; same += ok; other += [] if ok else [(a['setup'], t, len(got['past'] or []), len(want))]
        print('STATS ' + json.dumps([a['setup'], t, got]), flush=True)
say('F3 equal to a count asked anew', same, 'of', sum(len(a['coins']) for a in added), 'other', other)
for s in ('merah_a', 'merah_c', 'merah_d', 'merah_e'):
    v = next((r['version'] for r in rows if r['setup'] == s), 1); print('STATS ' + json.dumps([s, 'CRYPTO:HYPE', kind.stats(me, 'CRYPTO:HYPE', s, v)]), flush=True)
told = {}
for a in added:
    o = setup_of(a)['outs']; e = a['entry']; told[a['setup']] = (a['setup'] in S.THESIS, o == {'timeframe': e['timeframe'], 'stop_atr': e['stop_atr'], 'target_atr': e['target_atr'], 'hours': a['hold_hours']}, S.about_of({'id': a['setup'], **({} if a['setup'].startswith('rp_') else {'ai': {'key': a['name']}})}) is not None)
say('F6 with a thesis', sorted(k for k, v in told.items() if v[0]), '| its ways out are the rule of the database', sum(v[1] for v in told.values() if v[0]), '| a sentence', sum(v[2] for v in told.values()), 'of', len(told))
with connect() as c:
    for name, q, v in (('the past', 'SELECT since, until, trades, source FROM edge_bff.strategy_past WHERE setup = %s AND version = %s AND ticker = %s', ('ai_457', next((a['version'] for a in added if a['setup'] == 'ai_457'), 1), 'CRYPTO:ETH')), ('Paper', "SELECT entry_at, ended_at, result_pct, ended_by FROM edge_bff.strategy_trades WHERE setup = %s AND version = %s AND ticker = %s AND status = 'closed' ORDER BY ended_at, trade_id", ('rp_3', 1, 'CRYPTO:HYPE')), ('since when', "SELECT (setups ->> %s)::bigint AS t FROM edge_bff.strategy_engine WHERE ticker = %s", ('rp_3:1', 'CRYPTO:HYPE'))):
        L = [r['QUERY PLAN'] for r in c.execute('EXPLAIN (ANALYZE, BUFFERS) ' + q, v).fetchall()]; say('P6', name, '|', L[0].strip()[:150], '|', L[-1])
    t = []
    for _ in range(20): a = time.time(); kind.stats(me, 'CRYPTO:ETH', 'ai_457', 1); t.append(1000 * (time.time() - a))
    t.sort(); say('P6 the whole question with a connection of its own, ms median', round(t[10], 1), 'most', round(t[-1], 1))
print('JOB_DONE')
