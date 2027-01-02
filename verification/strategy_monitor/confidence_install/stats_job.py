"""Reads only: what /stats answers for every row of the Setups table, for the arithmetic of the page to be tried on the real trades (sure_real.test.ts beside it). The answer stays outside Git."""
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
me, out = S.StrategyStore(SimpleNamespace(connect=connect)), {}
with connect() as c: past = c.execute('SELECT setup, version, ticker FROM edge_bff.strategy_past ORDER BY 1, 3').fetchall()
for p in past: out[f"{p['setup']}|{p['ticker']}"] = me.stats(p['ticker'], p['setup'], p['version'])
with connect() as c: out['figures'] = {f"{r['setup']}": r['figures'] for r in c.execute('SELECT setup, figures FROM edge_bff.strategy_added').fetchall()}
b = json.dumps(out, default=str)
for i in range(0, len(b), 3000): print('SNAP', i // 3000, b[i:i + 3000], flush=True)
print('JOB_DONE')
