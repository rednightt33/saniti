"""The published files against the database, read-only, with the publisher's own `verify` (ERRORS M1160: run before and after
a deploy of the publisher; it reads the bucket through the code about to run). A sample of tickers spread over the universe
(`every`: one in N, from `start`) and the ones named, then the reference files. Nothing is written to the bucket or the
database; it prints counts, tickers and dates, never a price.

params.json: {"every": 80, "start": 3, "tickers": ["BBCA"], "refs": true}
  RUN_JOB_EXTRA_VARS (Railway references for the run only, never values): TERMINAL_PUBLISHER_DATABASE_URL and
  TERMINAL_BUCKET_NAME, _ENDPOINT, _REGION, _ACCESS_KEY_ID, _SECRET_ACCESS_KEY of terminal-publisher
  extras: every apps/terminal-publisher/*.py and its requirements.txt
"""
import json
import os
import time

import psycopg

import publisher as P

p = json.load(open('params.json'))
started, bad = time.time(), 0
with psycopg.connect(os.environ['TERMINAL_PUBLISHER_DATABASE_URL'], autocommit=True) as conn:
    conn.execute('SET default_transaction_read_only = on')
    bucket = P.Bucket()
    state = bucket.get_json('state.json')
    print('OUT', json.dumps({k: state.get(k) for k in ('finished_at', 'price_through', 'broker_through', 'trade_flow_through')}), flush=True)
    universe = [r[0] for r in conn.execute(P.UNIVERSE_SQL).fetchall()]
    only = sorted(set(universe[p.get('start', 0)::p['every']]) | set(p.get('tickers') or []))
    print('OUT', json.dumps({'universe': len(universe), 'sample': only}), flush=True)
    bad += P.verify(conn, bucket, only)
    if p.get('refs'):
        checked, wrong = P.verify_refs(bucket)
        print('OUT', json.dumps({'reference_files': checked, 'wrong': wrong}), flush=True)
        bad += wrong
print('VERDICT', 'PASS' if not bad else f'FAIL {bad}', f'{time.time() - started:.0f}s', flush=True)
print('JOB_DONE', flush=True)
