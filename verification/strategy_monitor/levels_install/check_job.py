"""Reads only: Paper, its signals and its statistics as the version whose files lie beside it reads them, before the install and after it (EXEC UD1179, criteria F2 to F4, P2, R1, R2, K1). The snapshots are laid side by side by compare.py."""
import hashlib, json, os, sys, time, types
from pathlib import Path
from types import SimpleNamespace
import psycopg
from psycopg.rows import dict_row
sys.path.insert(0, str(Path(__file__).resolve().parent))
for name, has in (('backtest', ('accepts_gzip',)), ('principal', ('LIVE', 'Principal', 'beta_only')), ('shell_files', ()), ('telegram_alerts', ('SIGNALS',))):
    m = types.ModuleType('app.' + name); [setattr(m, k, type(k, (), {})) for k in has]; sys.modules['app.' + name] = m
import app; [setattr(app, n, sys.modules['app.' + n]) for n in ('backtest', 'principal', 'shell_files', 'telegram_alerts')]
from app import strategy as S
say = lambda *a: print('OUT', *a, flush=True)
h = lambda v: hashlib.sha256(json.dumps(v, default=str, sort_keys=True).encode()).hexdigest()[:16]
def connect():
    c = psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=30000'); c.execute('SET ROLE edge_bff_runtime'); c.commit(); return c
me = S.StrategyStore(SimpleNamespace(connect=connect)); out = {'at': int(time.time()), 'moves': hasattr(S, 'legs_of')}
with connect() as c:
    rows = c.execute('SELECT * FROM edge_bff.strategy_trades ORDER BY trade_id').fetchall()
    out['over'] = {r['trade_id']: h(r) for r in rows if r['status'] in ('closed', 'skipped')}
    out['held'] = {r['trade_id']: [r['setup'], r['ticker'], r['status'], r['entry'], r['stop'], r['target'], r['emergency'], str(r['until_at']), r['size_usd'], r['risk_usd']] for r in rows}
    out['signals'] = {r['trade_id']: h([r[k] for k in ('ticker', 'setup', 'version', 'side', 'signal_at', 'close', 'extreme', 'atr', 'facts')]) for r in rows}
    out['settings'] = h(c.execute('SELECT settings, paused FROM edge_bff.strategy_settings').fetchall()); out['added'] = h(c.execute('SELECT * FROM edge_bff.strategy_added ORDER BY setup').fetchall())
    past = c.execute('SELECT setup, version, ticker FROM edge_bff.strategy_past ORDER BY 1, 3').fetchall()
    say('TRADES', json.dumps({s: sum(r['status'] == s for r in rows) for s in ('entering', 'open', 'closed', 'skipped')}), 'open', [(r['trade_id'], r['setup'], r['ticker'][7:], r['entry'], r['stop'], r['target']) for r in rows if r['status'] in ('entering', 'open')])
    say('ENGINE', [(r['ticker'][7:], str(r['candle_at'])[11:16], r['stopped_told_at'] and str(r['stopped_told_at'])[:16]) for r in c.execute('SELECT ticker, candle_at, stopped_told_at FROM edge_bff.strategy_engine ORDER BY 1').fetchall()])
    for t in ('strategy_moves', 'strategy_rule_trades'):
        if c.execute('SELECT to_regclass(%s) AS r', ('edge_bff.' + t,)).fetchone()['r'] is None: say('TABLE', t, 'is not there'); continue
        say('TABLE', t, [(k, c.execute('SELECT has_table_privilege(%s, %s) AS r', ('edge_bff.' + t, k)).fetchone()['r']) for k in ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')], [(r['column_name'], r['data_type'], r['is_nullable']) for r in c.execute("SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'edge_bff' AND table_name = %s ORDER BY ordinal_position", (t,)).fetchall()])
        say('ROWS', t, json.dumps(c.execute(f'SELECT * FROM edge_bff.{t} ORDER BY trade_id').fetchall(), default=str)[:3000])
with connect() as c: say('TELEGRAM', [(r['k'], r['at'], r['status']) for r in c.execute("SELECT left(idempotency_key, 60) AS k, to_char(created_at, 'DD HH24:MI:SS') AS at, status FROM edge_bff.telegram_outbox WHERE idempotency_key LIKE '%strategy:%' AND created_at > now() - interval '4 hours' ORDER BY outbox_id").fetchall()])
out['stats'] = {}
for p in past:
    got = me.stats(p['ticker'], p['setup'], p['version']); out['stats'][f"{p['setup']}|{p['ticker']}"] = [h({k: got[k] for k in ('since', 'source', 'paper_from', 'past', 'paper')}), len(got['past'] or []), len(got['paper']), 'real' in got, got.get('moved')]
say('STATS', len(out['stats']), 'rows, with two sides:', [k for k, v in out['stats'].items() if v[3]])
def ms(name, f, n=15):
    t = []
    for _ in range(n): a = time.perf_counter(); f(); t.append(1000 * (time.perf_counter() - a))
    t.sort(); out.setdefault('ms', {})[name] = [round(t[n // 2], 1), round(t[-1], 1)]
with connect() as c:
    store = S.StrategyStore(SimpleNamespace(connect=lambda: __import__('contextlib').nullcontext(c)))
    ms('the trades that run', store.running); ms('the totals', lambda: S.Keeper.totals(c, {'balance': 1000, 'day_loss_pct': 5}, time.time())); ms('the trades that are over', store.over); ms('the record', store.record); ms('the statistics of one', lambda: store.stats(past[0]['ticker'], past[0]['setup'], past[0]['version']))
say('MS median and most', json.dumps(out['ms']))
b = json.dumps(out, default=str)
for i in range(0, len(b), 3000): print('SNAP', i // 3000, b[i:i + 3000], flush=True)
print('JOB_DONE')
