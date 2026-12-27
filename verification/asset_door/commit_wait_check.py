"""ERRORS M1172: how long a commit waits for the disk of the IDX PostgreSQL, and what the grant's other statements read. Read-only
for the data: each sample writes an empty message into the write-ahead log and commits (no row), once waiting for the disk as
terminal-api's grant did and once with synchronous_commit off (a transaction that writes nothing never waits, whatever it is told); the usage query of a grant (app/store.py usage) is run under
EXPLAIN (ANALYZE, BUFFERS) for the accounts with the most rows of the last day. No account, ticker or address is printed.

params.json: {"seconds": 240}
  scripts/onboarding/run_job.sh verification/asset_door/commit_wait_check.py <params.json> <log>
"""
import json
import os
import time

import psycopg

P = json.load(open('params.json'))


def spread(v):
    v = sorted(v)
    at = lambda p: round(v[min(len(v) - 1, int(p * len(v)))], 1)
    return {'n': len(v), 'median': at(.5), 'p90': at(.9), 'p99': at(.99), 'max': round(v[-1], 1), 'over_100_ms': sum(x > 100 for x in v),
            'over_500_ms': sum(x > 500 for x in v)}


with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True) as c:
    top = c.execute("SELECT subscriber_id, count(*) FROM terminal.access_log WHERE at > now() - interval '1 day' GROUP BY 1 ORDER BY 2 DESC LIMIT 4").fetchall()
    size = c.execute("SELECT pg_relation_size('terminal.access_log'), pg_total_relation_size('terminal.access_log'), (SELECT reltuples::bigint FROM pg_class WHERE oid = 'terminal.access_log'::regclass)").fetchone()
    print(json.dumps({'access_log_mb': round(size[0] / 2 ** 20, 1), 'with_indexes_mb': round(size[1] / 2 ** 20, 1), 'rows': size[2]}), flush=True)
    for sid, n in top:
        plan = c.execute("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT coalesce(sum(file_count) FILTER (WHERE kind = 'file' AND at > now() - interval '1 hour'), 0), "
                         "coalesce(array_agg(DISTINCT ticker) FILTER (WHERE ticker <> 'REF' AND at > now() - interval '1 hour'), '{}'), "
                         "coalesce(array_agg(DISTINCT ticker) FILTER (WHERE ticker <> 'REF'), '{}'), coalesce(sum(bytes), 0)::bigint, "
                         "count(*) FILTER (WHERE kind LIKE 'history%%' AND at > now() - interval '1 hour') FROM terminal.access_log "
                         "WHERE subscriber_id = %s AND at > now() - interval '1 day'", (sid,)).fetchone()[0][0]
        node, kinds = plan['Plan'], []
        while node:
            kinds.append(node['Node Type'])
            node = (node.get('Plans') or [None])[0]
        print(json.dumps({'rows_last_day': n, 'ms': round(plan['Execution Time'], 1), 'pages_in_postgres': plan['Plan']['Shared Hit Blocks'],
                          'pages_read': plan['Plan']['Shared Read Blocks'], 'plan': kinds}), flush=True)
    old = c.execute("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT count(*) FROM terminal.access_log WHERE at < now() - interval '90 days'").fetchone()[0][0]
    print(json.dumps({'what_the_six_hourly_tidying_reads_ms': round(old['Execution Time'], 1), 'pages_in_postgres': old['Plan']['Shared Hit Blocks'],
                      'pages_read': old['Plan']['Shared Read Blocks']}), flush=True)
    waits, slow, end = {'on': [], 'off': []}, [], time.monotonic() + P['seconds']
    while time.monotonic() < end:
        for mode in ('on', 'off'):
            c.execute('BEGIN')
            c.execute(f'SET LOCAL synchronous_commit = {mode}')
            c.execute("SELECT pg_logical_emit_message(true, 'commit_wait_check', '')")
            t = time.perf_counter()
            c.execute('COMMIT')
            ms = (time.perf_counter() - t) * 1000
            waits[mode].append(ms)
            if ms > 200:
                slow.append([time.strftime('%H:%M:%S', time.gmtime()), mode, round(ms)])
        time.sleep(.1)
    for mode, v in waits.items():
        print(json.dumps({'synchronous_commit': mode, 'commit_ms': spread(v)}), flush=True)
    print(json.dumps({'slow': slow[:40]}), flush=True)
print('JOB_DONE', flush=True)
