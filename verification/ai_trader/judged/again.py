"""Every result of every test, and what each strategy's newest count lacks on a coin (the coins held back), judged again by the rule in force (the user 2026-12-31, "Ok": the label of a test asks what a launch asks), by the very code that judges a new one (app/cases.py, app/replayed.py). To be run whenever that rule changes
(app/replayed.py LEAST_*), for a verdict is stored with its test, and with its count until that of the next day. What an AI had said itself stays in `said`. It may run again: the second time it changes nothing.
Run by scripts/onboarding/run_job.sh with apps/ai-gateway/app and the requirements.txt beside this file, and params {"mode": "DRYRUN" | "APPLY"}; DRYRUN writes nothing."""
import json
import os
from collections import Counter

import psycopg
from app import cases, replayed
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

MODE = json.load(open('params.json'))['mode']
c = psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row)
rows = c.execute('SELECT experiment_id, rule, ticker::text AS ticker, verdict, trades, win_rate_pct, average_net_pct, without_signal_pct, average_win_pct, average_loss_pct, ci_low_pct, average_r, ci_low_r, without_signal_r FROM ai_trader.experiment_coin').fetchall()
tests, moved, went = {}, Counter(), []
for r in rows:
    now = cases.judged(r)
    tests.setdefault(r['experiment_id'], {}).setdefault(r['rule'], []).append((now, r['trades'], r['average_net_pct'] or 0))
    moved[f'{r["verdict"]} -> {now}'] += 1
    if now != r['verdict']:
        went.append((now, r['experiment_id'], r['rule'], r['ticker']))
whole = {r['experiment_id']: r['verdict'] for r in c.execute('SELECT experiment_id, verdict FROM ai_trader.experiment_result').fetchall()}
# as cases.overall: supported where a rule holds on a coin; else unclear while a rule gained over its coins together
say = {n: 'supported' if any(v == 'supported' for q in rules.values() for v, *_ in q) else 'unclear' if any(sum(t * net for _, t, net in q) > 0 for q in rules.values()) else 'rejected' for n, rules in tests.items() if n in whole}
of_tests = [(v, n) for n, v in say.items() if v != whole[n]]
with c.cursor() as cur:
    cur.executemany('UPDATE ai_trader.experiment_coin SET verdict = %s WHERE experiment_id = %s AND rule = %s AND ticker = %s', went)
    cur.executemany('UPDATE ai_trader.experiment_result SET verdict = %s WHERE experiment_id = %s', of_tests)
# as replayed.figures: a coin whose count failed (no sums) stays as it was
counts, held = c.execute("SELECT r.strategy_id, s.name, r.figures -> 'short' AS short, (SELECT jsonb_object_agg(k, v -> 'sums') FROM jsonb_each(r.figures -> 'coins') e(k, v)) AS sums FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) WHERE r.figures ? 'short'").fetchall(), []
for r in counts:
    now = {t: lacks for t, x in (r['sums'] or {}).items() if (lacks := replayed.unproven(replayed.proof(x)) if x else r['short'].get(t))}
    if now != r['short']:
        held.append((Jsonb(now), r['strategy_id']))
with c.cursor() as cur:
    cur.executemany("UPDATE ai_trader.replay SET figures = jsonb_set(figures, '{short}', %s) WHERE strategy_id = %s", held)
print('OUT', json.dumps({'counts': len(counts), 'counts moved': len(held), 'coins that lack something': [sum(len(r['short']) for r in counts), sum(len(h[0].obj) for h in held) + sum(len(r['short']) for r in counts if r['strategy_id'] not in {h[1] for h in held})]}))
print('OUT', json.dumps({'results': len(rows), 'moved': moved, 'tests': len(say), 'tests moved': Counter(f'{whole[n]} -> {v}' for v, n in of_tests)}))
print('OUT', json.dumps({'after': c.execute('SELECT verdict, count(*) AS n FROM ai_trader.experiment_coin GROUP BY 1 ORDER BY 1').fetchall(), 'tests after': c.execute('SELECT verdict, count(*) AS n FROM ai_trader.experiment_result GROUP BY 1 ORDER BY 1').fetchall()}))
c.commit() if MODE == 'APPLY' else c.rollback()
print('VERDICT', MODE)
print('END', flush=True)
