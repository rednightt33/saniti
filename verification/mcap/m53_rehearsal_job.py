"""EXEC-MCAP M5-3 rehearsal (the user 2026-12-14: "Bangun sektor dan screener dulu"; nothing is kept).

In ONE transaction that is rolled back at the end: the bodies of migrations 20261214_004 (stock_market_cap, the Overview's
size) and 20261214_005 (the Sector weights on market cap), then refresh_feature_08_day on the sample dates (the function
the backfill job and feature-04-worker call), then the independent validator (verification/sector_analysis/db/
validate_feature_08.py, basis market_cap) on each sample date. Prints OUT lines, VERDICT and JOB_DONE.

params.json: {"dates": ["2021-01-26", ...]}
Run: scripts/onboarding/run_job.sh verification/mcap/m53_rehearsal_job.py <params> <log> \
     database/migrations/20261214_004_overview_size_market_cap.sql database/migrations/20261214_005_sector_weight_market_cap.sql \
     verification/sector_analysis/db/validate_feature_08.py
"""
import json
import os
import time

import psycopg

import validate_feature_08 as v

P = json.load(open('params.json'))
MIGRATIONS = ['20261214_004_overview_size_market_cap.sql', '20261214_005_sector_weight_market_cap.sql']


def body(name):
    """The migration without its own BEGIN; and COMMIT; lines (as migration_job.py DRYRUN)."""
    lines = open(name).read().splitlines(keepends=True)
    begins = [i for i, l in enumerate(lines) if l.strip().upper() == 'BEGIN;']
    commits = [i for i, l in enumerate(lines) if l.strip().upper() == 'COMMIT;']
    assert len(begins) == 1 and len(commits) == 1, name
    return ''.join(lines[begins[0] + 1:commits[0]])


def out(kind, payload):
    print('OUT ' + json.dumps({'k': kind, **payload}, default=str), flush=True)


with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True) as conn:
    conn.execute('BEGIN')
    try:
        for name in MIGRATIONS:
            conn.execute(body(name))
            out('migration', {'name': name, 'ok': True})
        q = lambda sql, params=None: conn.execute(sql, params).fetchall()
        bad = 0
        for d in P['dates']:
            t0 = time.monotonic()
            n = conn.execute('SELECT public.refresh_feature_08_day(%s::date)', (d,)).fetchone()[0]
            ms = round((time.monotonic() - t0) * 1000)
            stored = {(r[0], r[1]): dict(zip(v.COLS, r[2:])) for r in q(
                'SELECT group_kind, group_name, ' + ', '.join(v.COLS) +
                ' FROM public."Feature_08_Group_Daily" WHERE date = %s', (d,))}
            want = v.expected(q, d, 'market_cap')
            diffs = v.compare(stored, want) if want is not None else [('date', 'not a market date', None, None)]
            bad += len(diffs)
            mk = stored.get(('MARKET', next(k[1] for k in stored if k[0] == 'MARKET')), {}) if stored else {}
            out('date', {'date': d, 'rows': n, 'ms': ms, 'diffs': len(diffs), 'first_diffs': diffs[:5],
                         'market_weight_basis': mk.get('weight_basis'), 'market_weight_sum': mk.get('weight_sum'),
                         'market_ret_1d_w': mk.get('ret_1d_w')})
        print(f'VERDICT {"PASS" if bad == 0 else "FAIL"} differences={bad}', flush=True)
    finally:
        conn.execute('ROLLBACK')
        out('rolled_back', {'ok': True})
print('JOB_DONE', flush=True)
