"""EXEC-BROKER-PNL BP-SVC: the broker-pnl-worker's code on a database's rows against the SQL functions (read-only).

The worker reads the publisher's files; this job reads what those files hold straight from the database, in their shapes,
and asks the database the same questions terminal-api asks:
  * the meta (apps/terminal-publisher/broker_pnl.py's own SQL: the newest refresh's as_of and calculated_at, the preset
    periods, the sessions from SESSIONS_FROM, the common stocks, the basis decisions the refresh applied, the factor at
    full precision as the publisher now writes it);
  * the closes the price xsection file holds (each stock's last final close before SESSIONS_FROM, however old, and every
    final close from SESSIONS_FROM to as_of);
  * the Feature 05 rows the broker day files hold (every board: the worker keeps the Regular one) for the sessions of the
    presets' window and of each Custom range of params.json (COPY to a file, never Python objects);
  * terminal-api's answers (apps/terminal-api/app/broker_pnl.py, its SQL and its rounding): feature_09_aggregate for
    every filter of params.json, and a Custom range's CUSTOM_SIDES_SQL and CUSTOM_STOCKS_SQL rows.
Then check.ts (node, the worker's own modules) builds the snapshot the worker would build and compares every answer value
by value. One REPEATABLE READ READ ONLY transaction; nothing is written. Prints OUT <name> <json>, VERDICT and JOB_DONE.

Run: verification/broker_pnl/worker_check/run.sh <log> (dev, through scripts/onboarding/run_job.sh with RUN_JOB_IMAGE=node)
or locally: python3 job.py with DATABASE_URL set, in a directory staged by run.sh --local <dir>."""
import json
import os
import subprocess
import sys
import time
import types

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

# terminal-api's module imports pydantic for its request models; the job needs its SQL and rounding only
pd = types.ModuleType('pydantic')
pd.BaseModel = type('BaseModel', (), {})
pd.ConfigDict = lambda **k: k
pd.Field = lambda *a, **k: None
pd.model_validator = lambda **k: (lambda f: f)
sys.modules.setdefault('pydantic', pd)
import api_broker_pnl as api  # noqa: E402  (apps/terminal-api/app/broker_pnl.py, staged under this name)
import pub_broker_pnl as pub  # noqa: E402  (apps/terminal-publisher/broker_pnl.py)

P = json.load(open('params.json'))
OUT_DIR = P.get('out', 'data')


def out(name, value):
    print('OUT ' + name + ' ' + json.dumps(value, default=str), flush=True)


def ms(t0):
    return round((time.monotonic() - t0) * 1000)


os.makedirs(OUT_DIR, exist_ok=True)
with psycopg.connect(os.environ['DATABASE_URL'], connect_timeout=30, application_name='broker-pnl-worker-check') as c:
    c.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
    c.execute("SET statement_timeout = '900s'")
    c.execute("SET work_mem = '64MB'")
    run = lambda q, p=None: c.execute(q, p).fetchall()   # noqa: E731
    as_of, calculated = run(pub.AS_OF_SQL)[0]
    periods = {k: {'key': k, 'from': f, 'sessions': n, 'stocks': st, 'sides': sd, 'holding': h} for k, f, n, st, sd, h in run(pub.PERIODS_SQL, (as_of,))}
    sessions = [r[0] for r in run(pub.SESSIONS_SQL, (pub.SESSIONS_FROM, as_of))]
    stocks = [r[0] for r in run(pub.STOCKS_SQL)]
    applied = run(pub.APPLIED_SQL)
    meta = {'schema_version': pub.SCHEMA, 'as_of': as_of, 'calculated_at': calculated, 'periods': [periods[k] for k in pub.PERIODS if k in periods],
            'sessions': sessions, 'stocks': [{'t': t} for t in stocks],
            'basis': {'columns': ['t', 'ex', 'type', 'factor', 'status', 'decided'], 'rows': [[t, ex, typ, float(f), st, dec] for t, ex, typ, f, st, dec in applied]}}
    json.dump(meta, open(f'{OUT_DIR}/meta.json', 'w'))
    out('meta', {'as_of': as_of, 'calculated_at': calculated, 'periods': meta['periods'], 'sessions': len(sessions), 'stocks': len(stocks),
                 'basis_rows': len(applied), 'terms': sum(1 for r in applied if r[4] == 'terms' and r[3] != 1)})
    # the closes (the price xsection file's t, d, c)
    t0 = time.monotonic()
    # the price file holds every final close from its first year: the worker keeps the last one before SESSIONS_FROM
    # however old (a stock suspended through 2025 keeps its seed close), then every one from SESSIONS_FROM
    rows = run('SELECT t.ticker, s.date::text, s.close::float8 FROM unnest(%s::text[]) AS t(ticker) CROSS JOIN LATERAL '
               '(SELECT p.date, p.close FROM public."Price_Stock_Indonesia_IDX" AS p WHERE p.ticker = t.ticker AND p.timeframe = \'Daily\' '
               'AND p.is_final AND p.date < %s::date ORDER BY p.date DESC LIMIT 1) AS s '
               'UNION ALL SELECT ticker, date::text, close::float8 FROM public."Price_Stock_Indonesia_IDX" WHERE timeframe = \'Daily\' '
               'AND is_final AND date BETWEEN %s AND %s AND ticker = ANY(%s) ORDER BY 1, 2', (stocks, pub.SESSIONS_FROM, pub.SESSIONS_FROM, as_of, stocks))
    json.dump({'columns': ['t', 'd', 'c'], 't': [r[0] for r in rows], 'd': [r[1] for r in rows], 'c': [r[2] for r in rows]}, open(f'{OUT_DIR}/closes.json', 'w'))
    out('closes', {'rows': len(rows), 'ms': ms(t0)})
    # the broker days: the presets' window and every Custom range
    first = min(p['from'] for p in meta['periods'])
    days = {d for d in sessions if d >= first}
    for lo, hi in P['custom']:
        days |= {d for d in sessions if lo <= d <= hi}
    days = sorted(days)
    # one COPY per date (the trade_date index; a file per date, so the check holds one day's rows at a time)
    t0, n = time.monotonic(), 0
    os.makedirs(f'{OUT_DIR}/broker', exist_ok=True)
    for d in days:
        q = sql.SQL('COPY (SELECT ticker, broker, investor_type, market_board, buy_value::float8, sell_value::float8, '
                    'buy_lots::float8, sell_lots::float8 FROM public."Feature_05_Foreign_Domestic_Broker_Detail" '
                    'WHERE trade_date = {}::date AND ticker = ANY({}::text[])) TO STDOUT').format(sql.Literal(d), sql.Literal(stocks))
        with open(f'{OUT_DIR}/broker/{d}.tsv', 'wb') as f, c.cursor().copy(q) as cp:
            for chunk in cp:
                chunk = bytes(chunk)
                f.write(chunk)
                n += chunk.count(b'\n')
    out('broker_rows', {'days': len(days), 'first': days[0], 'last': days[-1], 'rows': n, 'ms': ms(t0)})
    # terminal-api's answers
    expected = {'aggregate': [], 'custom': []}
    for f in P['aggregate']:
        t0 = time.monotonic()
        with c.cursor(row_factory=dict_row) as cur:
            got = cur.execute(api.AGGREGATE_SQL, (f['period'], f['investor'], f['show'], f['brokers'] or None, f['behaviour'])).fetchall()
        expected['aggregate'].append({'ask': f, 'period_start': got[0]['period_start'] if got else None, 'sql_ms': ms(t0), **api.aggregate_rows(got, f['investor'], f['show'])})
    for lo, hi in P['custom']:
        t0 = time.monotonic()
        ses = [r[0] for r in run(api.SESSIONS_SQL, (lo, hi))]
        asked = {'lo': lo, 'hi': hi, 'n': len(ses)}
        st = [json.loads(r[0]) for r in run(api.CUSTOM_STOCKS_SQL, asked)]
        sides = [json.loads(r[0]) for r in run(api.CUSTOM_SIDES_SQL, asked)]
        expected['custom'].append({'from': lo, 'to': hi, 'sessions': ses, 'rows': sides, 'stocks': st, 'sql_ms': ms(t0)})
    # the stored day values of a few stocks' broker-sides (Feature_09_Broker_Position), to explain a difference of up share
    debug = {}
    for t in P.get('debug', []):
        debug[t] = [[b, inv, list(di), list(dv)] for b, inv, di, dv in run(
            'SELECT broker, investor_type, day_index, day_net_value FROM public."Feature_09_Broker_Position" '
            "WHERE as_of = %s AND period_key = 'YTD' AND ticker = %s ORDER BY broker, investor_type", (as_of, t))]
    expected['debug'] = debug
    json.dump(expected, open(f'{OUT_DIR}/expected.json', 'w'))
    out('sql', {'aggregate_ms': [e['sql_ms'] for e in expected['aggregate']], 'custom_ms': [e['sql_ms'] for e in expected['custom']],
                'custom_sides': [len(e['rows']) for e in expected['custom']]})

r = subprocess.run(['node', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--max-old-space-size=3072',
                    P.get('check', 'tree/verification/broker_pnl/worker_check/check.ts'), OUT_DIR],
                   capture_output=True, text=True, timeout=1800)
print(r.stdout, flush=True)
if r.returncode:
    print('ERR node ' + r.stderr[-3000:], flush=True)
print('JOB_DONE BROKER_PNL_WORKER_CHECK', flush=True)
