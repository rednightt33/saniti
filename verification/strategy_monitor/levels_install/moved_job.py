"""Reads only: every trade a person moved, as it stands in the database, as edge-bff asks its engine about it and what the engine answers, beside a walk of its own over the published candles (EXEC UD1179, criteria F5 and F6)."""
import json, os, sys, time, types, urllib.request
from pathlib import Path
from types import SimpleNamespace
import psycopg
from psycopg.rows import dict_row
sys.path.insert(0, str(Path(__file__).resolve().parent))
for name, has in (('backtest', ('accepts_gzip',)), ('principal', ('LIVE', 'Principal', 'beta_only')), ('shell_files', ()), ('telegram_alerts', ('SIGNALS',))):
    m = types.ModuleType('app.' + name); [setattr(m, k, type(k, (), {})) for k in has]; sys.modules['app.' + name] = m
import app; [setattr(app, n, sys.modules['app.' + n]) for n in ('backtest', 'principal', 'shell_files', 'telegram_alerts')]
from app import strategy as S
say = lambda *a: print('OUT', *a, flush=True); hm = lambda t: time.strftime('%d %b %H:%M:%S', time.gmtime(t)) if t else None
def connect():
    c = psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=20000'); c.execute('SET ROLE edge_bff_runtime'); c.commit(); return c
def post(url, header, key, body): return json.loads(urllib.request.urlopen(urllib.request.Request(url, json.dumps(body).encode(), {header: key, 'content-type': 'application/json'}), timeout=60).read())
AI = lambda path, body: post('http://asset-indicator-worker.railway.internal:8080/v1/setups' + path, 'x-indicator-worker-key', os.environ['INDICATOR_WORKER_KEY'], body)
MERAH = lambda path, body: post('http://strategy-worker.railway.internal:8080/v1/' + path, 'x-strategy-worker-key', os.environ['STRATEGY_WORKER_KEY'], body)
me = S.StrategyStore(SimpleNamespace(connect=connect))
with connect() as c:
    say('NOW', hm(time.time()))
    moves = c.execute('SELECT * FROM edge_bff.strategy_moves ORDER BY trade_id, since').fetchall(); rule = {r['trade_id']: r for r in c.execute('SELECT * FROM edge_bff.strategy_rule_trades').fetchall()}
    for m in moves: say('MOVE', m['trade_id'], 'written', hm(m['moved_at'].timestamp()), 'holds from', hm(m['since'].timestamp()), 'stop', m['stop'], 'target', m['target'])
    T = c.execute(f"SELECT {S.TRADE} FROM edge_bff.strategy_trades WHERE trade_id = ANY(%s)", (sorted({m['trade_id'] for m in moves} | set(rule)),)).fetchall()
for t in T:
    r, o = rule.get(t['trade_id']), S.trade_out(t); ai = S.is_added(t['setup'])
    say('TRADE', t['trade_id'], t['setup'], t['ticker'], t['side'], t['status'], 'in', hm(t['entry_at'].timestamp()) if t['entry_at'] else None, t['entry'], '| its own row: stop', t['stop'], 'target', t['target'], '| ended', t['ended_by'], t['exit'], hm(t['ended_at'].timestamp()) if t['ended_at'] else None, t['result_pct'])
    say('PAGE', json.dumps({k: o.get(k) for k in ('stop', 'target', 'risk_usd', 'size_usd', 'rule', 'rule_over')}))
    say('RULE', json.dumps({k: r[k] for k in ('status', 'entry', 'stop', 'target', 'ended_by', 'exit', 'ended_at', 'result_pct')}, default=str) if r else None)
    if not t['entry_at']: continue
    asks = [*S.asks_of(t), *(S.asks_of({**t, **{k: r[k] for k in ('entry_at', 'stop', 'target', 'emergency', 'until_at', 'close_tf')}}, f'r{t["trade_id"]}')[:1] if r and r['entry_at'] else [])]
    got = (AI('', {'since': 9e9, 'rules': [], 'trades': asks}) if ai else MERAH('exchange', {'since': 9_000_000_000, 'trades': asks}))['trades']
    for a in asks: say('ASKED', a['id'], 'from', hm(a['held']['entry_t']), 'stop', a['held']['stop'], 'target', a['held']['target'], '-> ANSWER', json.dumps(next((g for g in got if g['id'] == a['id']), None)))
    say('READ AS', json.dumps(S.answer_of(t, {g['id']: g for g in got})))
    b = (AI('/bars', {'ticker': t['ticker'], 'to': None}) if ai else MERAH('bars', {'ticker': t['ticker'], 'to': None})); at, skip, C = b['t0'], dict(map(tuple, b['skip'])), []
    for i in range(b['n']):
        at += b['step'] * (1 + skip.get(i, 0)) if i else 0
        if at >= S.secs(t['entry_at']): C.append((at, b['o'][i], b['h'][i], b['l'][i], b['c'][i]))
    say('CANDLES since the entry', len(C), 'to', hm(C[-1][0]), 'highest', max(x[2] for x in C), 'lowest', min(x[3] for x in C), '| since the newest move', [(hm(x[0])[7:12], x[2], x[3]) for x in C if t['moves'] and x[0] >= t['moves'][-1][0]][-12:])
    say('STATS', json.dumps({k: v for k, v in me.stats(t['ticker'], t['setup'], t['version']).items() if k in ('paper', 'real', 'moved', 'of', 'half')}))
print('JOB_DONE')
