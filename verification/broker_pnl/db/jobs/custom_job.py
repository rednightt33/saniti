"""EXEC-BROKER-PNL P4: terminal-api's Custom statements on dev with the work_mem its Custom transaction sets
(apps/terminal-api/app/broker_pnl.py CUSTOM_WORK_MEM; the refresh job dedea76b measured them at the default work_mem:
3M 11.2 s + 17.4 s, YTD 38.1 s + 59.6 s, the whole range cancelled at 180 s). Read-only, as terminal_market_reader:
per range (3M, YTD, 2025-01-02 to as_of) the seconds and the JSON bytes of the answer, counted in PostgreSQL (nothing
transferred); then feature_09_aggregate for one behaviour over YTD at the default work_mem (its 5 s timeout: 4.8 s cold
in dedea76b). Run with scripts/onboarding/run_job.sh (extras: figures_bodies.json). params.json: {"as_of", "work_mem"}.
"""
import json
import os
import time

import psycopg

P = json.load(open('params.json'))
AS_OF, WORK_MEM = P['as_of'], P['work_mem']
BODIES = json.load(open('figures_bodies.json'))


def out(name, value):
    print('OUT ' + name + ' ' + json.dumps(value, default=str), flush=True)


with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True, application_name='broker-pnl-p4-custom') as c:
    c.execute('SET ROLE terminal_market_reader')
    q = lambda sql, args=None: c.execute(sql, args).fetchall()  # noqa: E731
    starts = dict(q('SELECT period_key, period_start::text FROM public."Feature_09_Broker_Series" GROUP BY 1, 2'))
    for name, lo in (('3M', starts['3M']), ('YTD', starts['YTD']), ('since_2025', '2025-01-02')):
        with c.transaction():
            c.execute("SET LOCAL statement_timeout = '180s'")
            c.execute(f"SET LOCAL work_mem = '{WORK_MEM}'")
            try:
                n = len(c.execute(BODIES['sessions'], (lo, AS_OF)).fetchall())
                asked = {'lo': lo, 'hi': AS_OF, 'n': n}
                t = time.monotonic()
                stocks = c.execute(f"SELECT count(*), sum(length(x.j) + 1) FROM ({BODIES['custom_stocks']}) AS x", asked).fetchone()
                t1 = time.monotonic()
                sides = c.execute(f"SELECT count(*), sum(length(x.j) + 1) FROM ({BODIES['custom_sides']}) AS x", asked).fetchone()
                out(f'custom_{name}', {'from': lo, 'sessions': n, 'work_mem': WORK_MEM, 'stocks': stocks[0],
                                       'stock_bytes': stocks[1], 'stock_seconds': round(t1 - t, 1), 'sides': sides[0],
                                       'side_bytes': sides[1], 'side_seconds': round(time.monotonic() - t1, 1)})
            except psycopg.Error as e:
                print('ERR ' + json.dumps({'q': f'custom_{name}', 'error': type(e).__name__,
                                           'seconds': round(time.monotonic() - t, 1)}), flush=True)
    with c.transaction():
        c.execute("SET LOCAL statement_timeout = '120s'")
        t = time.monotonic()
        n = c.execute("SELECT count(*) FROM public.feature_09_aggregate('YTD', 'all', 'all', NULL, 'dipadd')").fetchone()[0]
        out('aggregate_behaviour_ytd', {'stocks': n, 'seconds': round(time.monotonic() - t, 2)})
    c.execute('RESET ROLE')
print('JOB_DONE CUSTOM', flush=True)
