"""EXEC-BROKER-PNL P1: the first refresh of the Broker P&L tables on dev after migration 20261206_001 was applied, then
read-only measurements (run with scripts/onboarding/run_job.sh; extras: the figures-body probes file and
scripts/audit_feature_catalog_semantics.py).

  1. refresh_feature_09(as_of, '[]') in one transaction (work_mem 64 MB, statement_timeout 900 s): the counts and
     milliseconds per period; then ANALYZE of the four tables (small; the planner's statistics for the readers);
  2. read-only: the tables' sizes and rows, BBCA 3M (the Stock rows and its Position rows against feature_09_positions
     over the same range, the one implementation), the 3M stocks with the largest underwater loss;
  3. EXPLAIN (ANALYZE, BUFFERS) of feature_09_aggregate for a broker pick of 3 (3M) and for one behaviour (YTD): the call
     (total time and buffers) and its statement (feature_09_stock_figures' query with the parameters as literals), each
     run twice (cold, warm), as terminal_market_reader;
  4. terminal-api's Custom statements (CUSTOM_SIDES_SQL, CUSTOM_STOCKS_SQL) as terminal_market_reader over the 3M and YTD
     ranges and the whole beta range (2025-01-02 to as_of): seconds and the JSON bytes of the answer (counted in
     PostgreSQL, nothing transferred), against its 60 s statement timeout and its byte limit;
  5. scripts/audit_feature_catalog_semantics.py.
The basis is empty ('[]') in this first refresh: the publisher passes its decisions on its first run with the family.
params.json: {"as_of": "2026-11-09"}. Prints OUT/ERR lines and JOB_DONE; a large read (AGENTS.md Postgres memory):
run_job.sh ends with its POSTGRES_MEMORY_CHECK line.
"""
import json
import os
import subprocess
import sys
import time

import psycopg

P = json.load(open('params.json'))
AS_OF = P['as_of']
BODIES = json.load(open('figures_bodies.json'))


def out(name, value):
    print('OUT ' + name + ' ' + json.dumps(value, default=str), flush=True)


with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True, application_name='broker-pnl-p1-refresh') as c:
    with c.transaction():
        c.execute("SET LOCAL work_mem = '64MB'")
        c.execute("SET LOCAL statement_timeout = '900s'")
        t = time.monotonic()
        rows = c.execute('SELECT * FROM public.refresh_feature_09(%s, %s::jsonb)', (AS_OF, '[]')).fetchall()
        out('refresh', {'seconds': round(time.monotonic() - t, 1), 'periods': rows})
    for table in ('Feature_09_Broker_Basis', 'Feature_09_Broker_Position', 'Feature_09_Broker_Series', 'Feature_09_Broker_Stock'):
        c.execute(f'ANALYZE public."{table}"')
    q = lambda sql, args=None: c.execute(sql, args).fetchall()  # noqa: E731
    out('sizes', q("SELECT c.relname, pg_total_relation_size(c.oid), c.reltuples::bigint FROM pg_class c "
                   "WHERE c.relname LIKE 'Feature\\_09\\_Broker\\_%' AND c.relkind = 'r' ORDER BY 1"))
    out('rows', q('SELECT period_key, count(*), count(*) FILTER (WHERE status = \'uw\'), count(*) FILTER (WHERE status = \'pf\'), '
                  'sum(cardinality(day_index)) FROM public."Feature_09_Broker_Position" GROUP BY 1 ORDER BY 1'))
    out('bbca_3m_stock', q("SELECT investor_key, show_key, sides, n_uw, n_pf, round(uw_loss::numeric), round(net_value::numeric), "
                           "round(up_share::numeric, 4), round(corr::numeric, 4), round(price_change::numeric, 4) FROM "
                           "public.\"Feature_09_Broker_Stock\" WHERE period_key = '3M' AND ticker = 'BBCA' AND show_key = 'all' ORDER BY 1"))
    start = q("SELECT period_start::text FROM public.\"Feature_09_Broker_Series\" WHERE period_key = '3M' LIMIT 1")[0][0]
    stored = q("SELECT count(*), sum(inv_lots), sum(realized_value), sum(unrealized_value), sum(net_value) FROM "
               "public.\"Feature_09_Broker_Position\" WHERE period_key = '3M' AND ticker = 'BBCA'")[0]
    walked = q("SELECT count(*), sum(inv_lots), sum(realized_value), sum(unrealized_value), sum(net_value) FROM "
               "public.feature_09_positions(%s, %s, ARRAY['BBCA'])", (start, AS_OF))[0]
    out('bbca_3m_positions_equal', {'stored': stored, 'walked': walked, 'equal': stored == walked})
    out('top_uw_3m', q("SELECT ticker, n_uw, round(uw_loss::numeric), round((uw_loss / nullif(uw_cost, 0))::numeric, 4) FROM "
                       "public.\"Feature_09_Broker_Stock\" WHERE period_key = '3M' AND investor_key = 'all' AND show_key = 'all' "
                       "ORDER BY uw_loss LIMIT 5"))
    c.execute('SET ROLE terminal_market_reader')
    calls = {'brokers_3m': "SELECT * FROM public.feature_09_aggregate('3M', 'all', 'all', ARRAY['YP', 'CC', 'PD'], 'all')",
             'behaviour_ytd': "SELECT * FROM public.feature_09_aggregate('YTD', 'all', 'all', NULL, 'dipadd')"}
    for name, sql in calls.items():
        for run in ('cold', 'warm'):
            with c.transaction():
                c.execute("SET LOCAL statement_timeout = '120s'")
                try:
                    plan = [r[0] for r in c.execute('EXPLAIN (ANALYZE, BUFFERS) ' + sql).fetchall()]
                    out(f'explain_call_{name}_{run}', plan)
                except psycopg.Error as e:   # a timeout is a result: printed, the job goes on
                    print('ERR ' + json.dumps({'q': f'explain_call_{name}_{run}', 'error': type(e).__name__}), flush=True)
        try:
            with c.transaction():
                c.execute("SET LOCAL statement_timeout = '120s'")
                c.execute("SET LOCAL jit = off")                 # the function's own settings
                c.execute("SET LOCAL enable_nestloop = off")
                plan = [r[0] for r in c.execute('EXPLAIN (ANALYZE, BUFFERS) ' + BODIES[name]).fetchall()]
                out(f'explain_body_{name}', plan)
        except psycopg.Error as e:
            print('ERR ' + json.dumps({'q': f'explain_body_{name}', 'error': type(e).__name__}), flush=True)
    ranges = {'3M': start, 'YTD': q("SELECT period_start::text FROM public.\"Feature_09_Broker_Series\" WHERE period_key = 'YTD' "
                                    "LIMIT 1")[0][0], 'since_2025': '2025-01-02'}
    for name, lo in ranges.items():
        with c.transaction():
            c.execute("SET LOCAL statement_timeout = '180s'")
            try:
                n = len(c.execute(BODIES['sessions'], (lo, AS_OF)).fetchall())
                asked = {'lo': lo, 'hi': AS_OF, 'n': n}
                t = time.monotonic()
                stocks = c.execute(f"SELECT count(*), sum(length(x.j) + 1) FROM ({BODIES['custom_stocks']}) AS x", asked).fetchone()
                t1 = time.monotonic()
                sides = c.execute(f"SELECT count(*), sum(length(x.j) + 1) FROM ({BODIES['custom_sides']}) AS x", asked).fetchone()
                out(f'custom_{name}', {'from': lo, 'sessions': n, 'stocks': stocks[0], 'stock_bytes': stocks[1],
                                       'stock_seconds': round(t1 - t, 1), 'sides': sides[0], 'side_bytes': sides[1],
                                       'side_seconds': round(time.monotonic() - t1, 1)})
            except psycopg.Error as e:
                print('ERR ' + json.dumps({'q': f'custom_{name}', 'error': type(e).__name__}), flush=True)
    c.execute('RESET ROLE')
run = subprocess.run([sys.executable, 'audit_feature_catalog_semantics.py'], capture_output=True, text=True)
out('audit_feature_catalog_semantics', {'exit': run.returncode, 'stdout': run.stdout[-1500:], 'stderr': run.stderr[-800:]})
print('JOB_DONE REFRESH', flush=True)
