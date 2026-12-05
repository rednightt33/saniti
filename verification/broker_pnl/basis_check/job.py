"""EXEC-BROKER-PNL P7 (ERRORS M590): read-only. refresh_feature_09 refused the publisher's basis decisions on dev ("1 basis
rows are not {...}"). This job measures, with the publisher's own code (publisher.py broker_basis, BASIS_* SQL; the files
are staged beside it), the broker basis of every stock with a price action from 2025-01-02 to the broker date, maps it as
publisher.run_basis does, and asks PostgreSQL which rows refresh_feature_09's check refuses (the same predicate, read
from the function's text). Prints OUT <name> <json>. One READ ONLY transaction; nothing is written."""
import datetime as dt
import json
import os
import re

import psycopg

import publisher as P

SINCE = '2025-01-02'


def out(name, value):
    print('OUT ' + name + ' ' + json.dumps(value, default=str), flush=True)


with psycopg.connect(os.environ['DATABASE_URL'], connect_timeout=30, application_name='broker-pnl-basis-check') as c:
    c.execute('SET TRANSACTION READ ONLY')
    c.execute("SET statement_timeout = '120s'")
    through = c.execute('SELECT max(trade_date)::text FROM public."Feature_05_Foreign_Domestic_Broker_Detail"').fetchone()[0]
    tickers = sorted(r[0] for r in c.execute(P.BASIS_SINCE_SQL, (list(P.PRICE_ACTION_TYPES), SINCE, through)).fetchall())
    out('scope', {'through': through, 'tickers': len(tickers), 'list': tickers})
    rows = {}
    for t in tickers:
        if not re.fullmatch(r'[A-Z]{4}', t):
            continue
        actions = c.execute(P.BASIS_ACTIONS_SQL, (t, list(P.PRICE_ACTION_TYPES))).fetchall()
        days = {}
        for ex, *_ in actions:
            if ex <= through:
                d = dt.date.fromisoformat(ex)
                lo, hi = (d - dt.timedelta(days=P.BASIS_WINDOW_DAYS)).isoformat(), (d + dt.timedelta(days=P.BASIS_WINDOW_DAYS)).isoformat()
                for row in c.execute(P.BASIS_DAYS_SQL, (t, lo, hi)).fetchall():
                    days[row[0]] = row
        sides = {ex: tuple(c.execute(P.BASIS_SIDES_SQL, (t, ex, t, ex)).fetchone()) for ex, *_ in actions if ex <= through}
        for r in P.broker_basis(actions, [days[d] for d in sorted(days)], through, sides):
            ex, typ, factor, status = r[:4]
            if not (SINCE <= ex <= through) or status not in P.ACTION_BASIS_STATUSES:
                continue
            k = (t, ex, typ)
            if k in rows and P.ACTION_BASIS_STATUSES.index(rows[k]['status']) <= P.ACTION_BASIS_STATUSES.index(status):
                continue
            decided = (dt.date.fromisoformat(ex) + dt.timedelta(days=P.BASIS_WINDOW_DAYS)).isoformat()
            rows[k] = {'ticker': t, 'ex': ex, 'type': typ, 'factor': float(factor) if status == 'terms' else 1.0,
                       'status': status, 'decided': None if status == 'pending' else decided, 'raw': [str(x) for x in r]}
    out('rows', {'n': len(rows), 'statuses': {s: sum(1 for v in rows.values() if v['status'] == s) for s in P.ACTION_BASIS_STATUSES}})
    sent = [{k: v[k] for k in ('ticker', 'ex', 'type', 'factor', 'status', 'decided')} for v in rows.values()]
    bad_python = [v for v in rows.values() if not (isinstance(v['factor'], float) and v['factor'] == v['factor'] and v['factor'] > 0
                                                   and v['factor'] != float('inf'))]
    out('python_bad_factor', bad_python)
    body = c.execute("SELECT pg_get_functiondef('public.refresh_feature_09(date, jsonb)'::regprocedure)").fetchone()[0]
    m = re.search(r'FROM jsonb_array_elements\(p_basis\) AS e\(v\)\s+WHERE (.*?);', body, re.S)
    out('predicate_found', bool(m))
    try:
        refused = c.execute('SELECT e.v FROM jsonb_array_elements(%s::jsonb) AS e(v) WHERE ' + m.group(1),
                            (json.dumps(sent, allow_nan=True),)).fetchall()
        out('refused', [r[0] for r in refused])
    except Exception as e:  # noqa: BLE001
        out('refused_error', type(e).__name__ + ': ' + str(e).splitlines()[0][:300])
    c.rollback()
print('JOB_DONE BASIS_CHECK', flush=True)
