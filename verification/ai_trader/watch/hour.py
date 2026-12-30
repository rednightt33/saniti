"""read only: what the five AI traders did since a moment (params.json since, UTC seconds)"""
import json, os, sys, urllib.request
p = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else json.load(open('params.json')); since = p.get('since', 0)
with urllib.request.urlopen(urllib.request.Request('http://ai-trader-engine.railway.internal:8080/v1/state', headers={'x-ai-engine-key': os.environ['AI_ENGINE_KEY']}), timeout=40) as a: s = json.loads(a.read())
say = lambda k, v: print('OUT ' + json.dumps({k: v}, default=str), flush=True)
say('now', s['now'])
for t in s['traders']:
    if not t['connected'] and not t['decisions']: continue
    say(t['trader'], {k: t[k] for k in ('paused', 'connected', 'trouble', 'silent', 'calls', 'next_check', 'value', 'prices_late')} | {'read_ago': s['now'] - (t['read_at'] or 0)})
    for d in t['decisions'][:8]:
        if d['at'] > since: say(t['trader'] + ' ' + d['action'], {k: d[k] for k in ('at', 'coin', 'side', 'price', 'stop', 'target', 'risk_pct', 'words', 'woke', 'next_check_minutes', 'session_url')} | {'reasons': d['reasons'][:3500]})
    for x in t['open'] + t['closed']:
        if (x['ended_at'] or x['created_at']) > since or x['status'] != 'closed': say(t['trader'] + ' trade', x)
    for a in t['alarms']: say(t['trader'] + ' alarm', {k: a[k] for k in ('name', 'version', 'coins', 'timeframe', 'rings', 'trades', 'last', 'last_coins', 'at', 'met', 'coin', 'error')} | {'per_day': a['past'].get('per_day'), 'new': a['at'] > since})
    for e in t['experiments']:
        if e['at'] > since: say(t['trader'] + ' experiment', e)
    for g in t['strategies']:
        if g['at'] > since: say(t['trader'] + ' strategy', g)
import psycopg
from psycopg.rows import dict_row
with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, options='-c default_transaction_read_only=on -c statement_timeout=20000') as c:
    for r in c.execute("SELECT firing_id, status, attempts, created_at, sent_at FROM edge_bff.telegram_outbox WHERE firing_id LIKE 'ai:%%' AND created_at > to_timestamp(%s) ORDER BY outbox_id", (since,)): say('telegram', r)
    for r in c.execute("SELECT run_id, trader, called_at, ended_at, state, error, reasons FROM ai_trader.run WHERE called_at > to_timestamp(%s) ORDER BY run_id", (since,)): say('run', r)
    for r in c.execute("SELECT r.ring_id, r.trader, r.at, r.run_id, a.name, r.words FROM ai_trader.alarm_ring r JOIN ai_trader.alarm a USING (alarm_id) WHERE r.at > to_timestamp(%s) ORDER BY ring_id", (since,)): say('ring', r)
    for r in c.execute("SELECT g.signal_id, g.trader, s.name, s.version, g.ticker::text, g.side, g.timeframe, g.at, g.ring_id IS NOT NULL AS rang, g.checks, g.figures IS NOT NULL AS seen, g.stop_distance, g.target_distance, g.answer, g.why_not, g.answered_at, g.entry, g.ended_by, g.result_r, d.reasons FROM ai_trader.signal g LEFT JOIN ai_trader.strategy s USING (strategy_id) LEFT JOIN ai_trader.decision d USING (decision_id) WHERE g.created_at > to_timestamp(%s) OR g.answered_at > to_timestamp(%s) ORDER BY 1", (since, since)): say('signal', r)
    for r in c.execute("SELECT trader, count(*) FILTER (WHERE status = 'active') AS active, count(*) FILTER (WHERE status = 'active' AND entry IS NOT NULL) AS judged FROM (SELECT DISTINCT ON (trader, name) * FROM ai_trader.strategy WHERE trader LIKE 'claude-%%' ORDER BY trader, name, version DESC) s GROUP BY 1 ORDER BY 1"): say('rules', r)
    for r in c.execute("SELECT trader, name, left(refused, 260) AS refused, count(*) AS n, max(created_at) AS last FROM ai_trader.call WHERE NOT ok AND created_at > to_timestamp(%s) GROUP BY 1, 2, 3 ORDER BY 5", (since,)): say('refused', r)
    # what EDGE counted of the strategies beside what their AI counted (app/replayed.py): how many, which failed, which go in another number of times on the same dates
    own = {}
    for r in c.execute("SELECT r.strategy_id, x.ticker::text AS ticker, x.trades, x.average_net_pct FROM ai_trader.replay r JOIN ai_trader.experiment_coin x ON x.experiment_id = (r.figures -> 'test' ->> 0)::bigint AND x.rule = r.figures -> 'test' ->> 1 WHERE r.figures -> 'coins' ? x.ticker::text"): own.setdefault(r['strategy_id'], {})[r['ticker']] = (r['trades'], r['average_net_pct'])
    rows = c.execute("SELECT s.trader, s.name, s.version, s.launched, r.* FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) ORDER BY 1, 2, 3").fetchall(); same = 0; none = 0
    for r in rows:
        name = f"{r['trader']} {r['name']} v{r['version']}{' launched' if r['launched'] else ''}"
        if r['wrong']: say('replay_failed', {'strategy': name, 'why': r['wrong'][:300], 'tried': r['tried_at']})
        f = r['figures']; mine = own.get(r['strategy_id'], {}); both = [t for t, x in (f or {'coins': {}})['coins'].items() if 'same' in x and t in mine]
        if not both: none += 1; continue
        e, o = sum(f['coins'][t]['same'][0] for t in both), sum(mine[t][0] for t in both)
        if abs(e - o) >= 3 and abs(e - o) > .1 * max(e, o): say('replay_differs', {'strategy': name, 'edge': e, 'ai': o, 'edge_net': f['same'][4], 'ai_net': round(sum(mine[t][0] * (mine[t][1] or 0) for t in both) / max(o, 1), 2), 'test': f['test'], 'new': r['counted_at'].timestamp() > since})
        else: same += 1
    say('replay_sum', {'strategies': len(rows), 'agree': same, 'not_compared': none, 'newest': max((r['tried_at'] for r in rows), default=None)})
print('VERDICT READ', flush=True)
