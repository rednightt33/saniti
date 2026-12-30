"""What a replay of the AI traders' entry rules on all stored candles would cost (replay.ts), and what kinds of condition they hold: read only. run_job.sh with RUN_JOB_IMAGE=node, the extra `tree` = what
asset-indicator-worker's Dockerfile copies with replay.ts beside its package.json, and RUN_JOB_EXTRA_VARS naming that service's TERMINAL_URL, TERMINAL_PROXY_KEY and INDICATOR_FILE_ORIGIN. params {"coins": [...], "tf": ["1h"], "words": true}"""
import collections
import json
import os
import subprocess

import psycopg
from psycopg.rows import dict_row

P = json.load(open('params.json'))
with psycopg.connect(os.environ.get('REPLAY_DB') or os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on') as c:
    rows = c.execute("SELECT DISTINCT ON (trader, name) strategy_id, trader, name, version, status, launched, hold_hours, entry FROM ai_trader.strategy ORDER BY trader, name, version DESC").fetchall()
    if P.get('open'):                                      # those the open positions went in by, in the version they did, and the launched ones
        rows = c.execute("SELECT s.strategy_id, s.trader, s.name, s.version, 'active' AS status, s.launched, s.hold_hours, s.entry FROM ai_trader.strategy s WHERE s.strategy_id IN (SELECT strategy_id FROM ai_trader.trade WHERE status = 'open') OR (s.trader, s.name, s.version) IN (SELECT DISTINCT ON (trader, name) trader, name, version FROM ai_trader.strategy WHERE name IN (SELECT name FROM ai_trader.strategy WHERE strategy_id IN (SELECT strategy_id FROM ai_trader.trade WHERE status = 'open')) ORDER BY trader, name, version DESC)").fetchall()
mine = [r for r in rows if r['status'] == 'active']
have = [r for r in mine if r['entry']]


def each(e):
    s = e
    while s:
        for x in s['conditions']:
            yield x
            yield from x.get('or') or []
        s = s.get('setup')


if P.get('words'):
    print('RULES', json.dumps({'active': len(mine), 'with a rule': len(have), 'launched': sum(r['launched'] for r in have), 'tf': collections.Counter(r['entry']['timeframe'] for r in have)}))
    kinds = collections.Counter()
    for r in have:
        e, L = r['entry'], list(each(r['entry']))
        for k, on in (('setup', e.get('setup')), ('two setups', (e.get('setup') or {}).get('setup')), ('or', any(x.get('or') for x in L)), ('within', any(x.get('within') for x in L)), ('over', any(x.get('over') for x in L)), ('than', any(x.get('than') for x in L)),
                      ('percentile or sd', any(x.get('compare') in ('percentile', 'sd') for x in L)), ('longer timeframe', any(x.get('timeframe') and x['timeframe'] != e['timeframe'] for x in L)), ('another coin', any(x.get('ticker') or (x.get('than') or {}).get('ticker') for x in L)),
                      ('stop at a line', e.get('stop_at')), ('target at a line', e.get('target_at')), ('one at a time', e.get('one_at_a_time'))):
            kinds[k] += bool(on)
    print('KINDS', json.dumps(kinds), 'CONDITIONS', json.dumps(collections.Counter(len(list(each(r['entry']))) for r in have)))
    print('KEYS', sorted({k for r in have for k in r['entry']}))
json.dump([{**r} for r in have], open('tree/apps/asset-indicator-worker/strategies.json', 'w'), default=str)
if P.get('state'):
    import base64
    import gzip
    import urllib.request
    with urllib.request.urlopen(urllib.request.Request('http://ai-trader-engine.railway.internal:8080/v1/state', headers={'x-ai-engine-key': os.environ['AI_ENGINE_KEY']}), timeout=40) as a:
        z = base64.b64encode(gzip.compress(a.read(), 9)).decode()
    for i in range(0, len(z), 30000):
        print(f'Z{i // 30000:04d} {z[i:i + 30000]}', flush=True)
r = subprocess.run(['node', '--max-old-space-size=1500', '--experimental-strip-types', '--no-warnings', '--import', '../backtest-worker/loader/register.mjs', 'replay.ts', ','.join(f'CRYPTO:{x}' for x in P['coins']), ','.join(P.get('tf', []))], cwd='tree/apps/asset-indicator-worker')
print('JOB_DONE', r.returncode, flush=True)
raise SystemExit(r.returncode)
