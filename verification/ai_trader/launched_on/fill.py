"""Which coins the strategies that run already stay launched on (the user 2026-12-31: "ok ... pasang 20/80 per koin"): those that meet the least figures of their owner each by itself, from what EDGE counted of them, by the very code the
gateway launches a new one with. Only where nothing is written yet, so it may run again; one that meets them on no coin is launched no more. Run by scripts/onboarding/run_job.sh with apps/ai-gateway/app/replayed.py beside it and
params {"mode": "DRYRUN" | "APPLY"}; DRYRUN writes nothing."""
import json
import os

import psycopg
from psycopg.rows import dict_row

from replayed import proof, unproven

MODE = json.load(open('params.json'))['mode']
c = psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row)
pairs = kept = 0
for r in c.execute("""SELECT * FROM (SELECT DISTINCT ON (s.trader, s.name) s.strategy_id, s.trader, s.name, s.version, s.status, s.launched, s.launched_on, s.entry->'coins' AS coins, r.figures->'coins' AS counted
        FROM ai_trader.strategy s JOIN ai_trader.account a USING (trader) LEFT JOIN ai_trader.replay r USING (strategy_id) WHERE a.must_prove ORDER BY s.trader, s.name, s.version DESC) s
        WHERE status = 'active' AND launched AND launched_on IS NULL""").fetchall():
    head = [r['trader'], r['name'], r['version']]
    if not r['counted']:
        print('OUT', json.dumps({'not_counted': head}))
        continue
    x = {t: proof((r['counted'].get(t) or {}).get('sums')) for t in r['coins'] or r['counted']}
    on = [t for t, p in x.items() if not unproven(p)]
    pairs, kept = pairs + len(x), kept + len(on)
    print('OUT', json.dumps({'strategy': head, 'on': [t.split(':')[1] for t in on], 'not': {t.split(':')[1]: unproven(p)[0] for t, p in x.items() if t not in on}}), flush=True)
    c.execute('UPDATE ai_trader.strategy SET launched = %s, launched_on = %s WHERE strategy_id = %s', (bool(on), on or None, r['strategy_id']))
print('OUT', json.dumps({'pairs': pairs, 'kept': kept, 'launched': c.execute("SELECT count(*) FILTER (WHERE launched AND launched_on IS NOT NULL) AS on_named_coins, count(*) FILTER (WHERE launched AND launched_on IS NULL) AS on_all FROM (SELECT DISTINCT ON (trader, name) * FROM ai_trader.strategy ORDER BY trader, name, version DESC) s WHERE status = 'active'").fetchone()}))
c.commit() if MODE == 'APPLY' else c.rollback()
print('VERDICT', MODE)
print('END', flush=True)
