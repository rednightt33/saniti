"""Read only: seven strategies of the AI traders on each coin by itself, every trade EDGE counts of them, in summary. Asks the indicator service one coin and timeframe at a time."""
import collections, json, os, urllib.request
import psycopg
from psycopg.rows import dict_row
NAMES = [('claude-1', 'tembus_20hari_ramai'), ('claude-9', 'pantulan4h_funding_negatif'), ('claude-7', 'b14_long_short_menyerah'), ('claude-8', 'long_short_bayar_di_dasar'), ('claude-6', 'covering_ekstrem_akun_long_sepi'), ('claude-7', 't1_short_pantulan_gagal'), ('claude-4', 'short_long_baru_eth_cvx')]
with psycopg.connect(os.environ['DATABASE_URL'], options='-c default_transaction_read_only=on -c statement_timeout=20000', row_factory=dict_row) as c:
    R = []
    for t, n in NAMES:
        for r in c.execute("SELECT s.*, r.figures, r.counted_at FROM ai_trader.strategy s LEFT JOIN ai_trader.replay r ON r.strategy_id = s.strategy_id WHERE trader = %s AND name = %s ORDER BY version DESC LIMIT 1", (t, n)).fetchall():
            print('NOW', t, n, 'v%d' % r['version'], r['status'], 'launched' if r['launched'] else 'draft', str(r['created_at'])[:16], 'counted', str(r['counted_at'])[:16], 'hold', r['hold_hours'], 'keys', [k for k in r['entry'] if k not in ('setup', 'conditions')], 'live_on', r['entry'].get('live_on') or r.get('launched_on') or r.get('live_coins'), flush=True); R.append(r)
    print('COLS', [k for k in R[0] if k not in ('rules', 'reason', 'entry', 'figures')], flush=True)
asks = {}
for r in R:
    for t in (r['figures'] or {}).get('coins', {}): asks.setdefault((t, r['entry']['timeframe']), []).append(r)
for (t, tf), rs in sorted(asks.items()):
    for alone in (False, True):
        body = {'ticker': t, 'timeframe': tf, 'cost_pct': .1, 'least_reward': 1.2, 'rules': [{'id': str(r['strategy_id']), 'entry': {**r['entry'], **({'one_at_a_time': 'strategy'} if alone else {})}, 'hours': r['hold_hours']} for r in rs]}
        q = urllib.request.Request('http://asset-indicator-worker.railway.internal:8080/v1/replay', data=json.dumps(body).encode(), headers={'x-indicator-worker-key': os.environ['INDICATOR_WORKER_KEY'], 'content-type': 'application/json'})
        try:
            with urllib.request.urlopen(q, timeout=240) as a: said = json.loads(a.read())
        except Exception as e: print('WRONG', t, tf, type(e).__name__, flush=True); continue
        said = said if isinstance(said, list) else said.get('rules') or said
        for x in said:
            tr = x.get('trades') or []
            if not alone and tr and x is said[0] and t == 'CRYPTO:BTC': print('SHAPE', json.dumps(tr[0]), list(x), flush=True)
            print('T', x['id'], t, 'alone' if alone else 'all', json.dumps([[v[0], *(round(z, 3) if isinstance(z, float) else z for z in v[1:4])] for v in tr], separators=(',', ':')), flush=True)
print('JOB_DONE', flush=True)
