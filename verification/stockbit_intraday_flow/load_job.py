"""EXEC-STOCKBIT-FLOW F3: load_full_day.py as a run_job.sh job on orc-test-runner (the user's go 2026-12-25: "Pasang dan
muat"). params.json: {"dir": "flow_full", "apply": false, "from": "2023-09-01", "to": "2026-12-23"}; the folder of pulled
files and load_full_day.py are passed as extras (the files are market data: they stay outside Git).

Prints the loader's own lines, then OUT lines read back from the table (rows, dates, codes, the value's sum, the newest
dates' row counts, the size) and VERDICT. A second run with "apply": true must report new 0 and changed 0.
"""
import json
import os
import sys

import psycopg

import load_full_day

p = json.load(open('params.json'))
argv = ['load_full_day.py', p['dir']]
for k in ('from', 'to'):
    if p.get(k):
        argv += [f'--{k}', p[k]]
if p.get('apply'):
    argv.append('--apply')
load_full_day.main(argv)
with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True) as conn:
    conn.execute("SET statement_timeout = '2min'")
    T = 'public."IDX_Stock_Flow_Daily"'
    for name, sql in (
            ('totals', f'SELECT count(*), count(DISTINCT trade_date), count(DISTINCT ticker), min(trade_date)::text, max(trade_date)::text, '
                       f'sum(buy_value + sell_value)::text, sum(buy_lots + sell_lots)::text, count(*) FILTER (WHERE buy_freq IS NULL OR sell_freq IS NULL) FROM {T}'),
            ('boards', f'SELECT market_board, count(*) FROM {T} GROUP BY 1 ORDER BY 1'),
            ('newest', f'SELECT trade_date::text, count(*), sum(buy_value + sell_value)::text FROM {T} GROUP BY 1 ORDER BY 1 DESC LIMIT 5'),
            ('oldest', f'SELECT trade_date::text, count(*), sum(buy_value + sell_value)::text FROM {T} GROUP BY 1 ORDER BY 1 LIMIT 3'),
            ('size', f"SELECT pg_size_pretty(pg_relation_size('{T}')), pg_size_pretty(pg_indexes_size('{T}'))")):
        print('OUT ' + json.dumps({'q': name, 'rows': conn.execute(sql).fetchall()}, default=str), flush=True)
print('VERDICT ' + ('LOAD_APPLIED' if p.get('apply') else 'LOAD_CHECKED'), flush=True)
print('JOB_DONE', flush=True)
