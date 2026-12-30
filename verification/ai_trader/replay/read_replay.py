"""Reads what EDGE counted of the strategies (ai_trader.replay). Read only."""
import json, os
import psycopg
with psycopg.connect(os.environ['DATABASE_URL']) as c:
    c.read_only = True
    q = lambda s: c.execute(s).fetchall()
    print('OUT', json.dumps(q("SELECT count(*), count(figures), count(wrong), min(tried_at), max(tried_at), max(octet_length(figures::text)) FROM ai_trader.replay"), default=str))
    print('OUT', json.dumps(q("SELECT count(*) FROM ai_trader.strategy s WHERE s.entry IS NOT NULL AND s.status='active' AND NOT EXISTS (SELECT 1 FROM ai_trader.strategy n WHERE n.trader=s.trader AND n.name=s.name AND n.version>s.version)")))
    for r in q("SELECT s.trader, s.name, s.version, s.launched, r.wrong, r.figures->'test', r.figures->'all', r.figures->'same', r.figures->'from', (SELECT json_object_agg(x.ticker, json_build_array(x.trades, round(x.average_net_pct::numeric,2))) FROM ai_trader.experiment_coin x WHERE x.experiment_id=(r.figures->'test'->>0)::bigint AND x.rule=r.figures->'test'->>1 AND r.figures->'coins' ? x.ticker::text), (SELECT json_object_agg(k, json_build_array(v->'all'->0, v->'same'->0, v->'error')) FROM jsonb_each(r.figures->'coins') e(k,v)) FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) ORDER BY 1,2,3"):
        print('ROW', json.dumps(r, default=str))
