"""How near a person comes to the plan's hourly limit of data files (the user 2026-12-27, the comparison of the live site with the beta: a Paid account
was refused at 300 files an hour while it changed the timeframe; the beta's admin has no limit). Read-only, a job of orc-test-runner.

params.json: {"accounts": {"paid": "<owner key>", "free": "<owner key>"}, "days": 14}   the check accounts; no key is printed
Prints: the files each kind of opening counts, the busiest hours of the accounts that are not check accounts (numbers only), and what the quota's own
query reads (EXPLAIN ANALYZE)."""
import json
import os

import psycopg

p = json.load(open('params.json'))
out = lambda **k: print('OUT', json.dumps(k, default=str), flush=True)
with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True) as c:
    sid = {n: (c.execute('SELECT subscriber_id FROM terminal.subscriber WHERE edge_owner_key = %s', (k,)).fetchone() or [None])[0] for n, k in p['accounts'].items()}
    for n, s in sid.items():
        for r in c.execute("SELECT kind, dataset, ticker = 'REF' OR dataset = 'reference' AS ref, count(*) AS openings, sum(file_count) AS files, round(sum(bytes) / 1e6, 1) AS mb, "
                           "count(DISTINCT ticker) AS tickers FROM terminal.access_log WHERE subscriber_id = %s AND at > now() - interval '3 hours' GROUP BY 1, 2, 3 ORDER BY files DESC", (s,)).fetchall():
            out(account=n, kind=r[0], dataset=r[1], reference=r[2], openings=r[3], files=r[4], mb=r[5], tickers=r[6])
        for r in c.execute("SELECT date_trunc('hour', at) AS h, sum(file_count), count(DISTINCT ticker) FROM terminal.access_log WHERE subscriber_id = %s AND at > now() - interval '6 hours' GROUP BY 1 ORDER BY 1", (s,)).fetchall():
            out(account=n, hour=r[0], files=r[1], tickers=r[2])
    people = c.execute("SELECT subscriber_id FROM terminal.subscriber WHERE edge_owner_key IS NOT NULL AND NOT subscriber_id = ANY(%s)", ([s for s in sid.values() if s],)).fetchall()
    ids = [r[0] for r in people]
    top = c.execute("SELECT subscriber_id, sum(file_count) FROM terminal.access_log WHERE subscriber_id = ANY(%s) AND at > now() - make_interval(days => %s) GROUP BY 1 ORDER BY 2 DESC LIMIT 2", (ids, p['days'])).fetchall()
    for i, (s, total) in enumerate(top):
        hours = c.execute("SELECT date_trunc('hour', at) AS h, sum(file_count) AS f, count(DISTINCT ticker) AS t, count(*) FROM terminal.access_log WHERE subscriber_id = %s AND kind = 'file' AND at > now() - make_interval(days => %s) "
                          "GROUP BY 1 ORDER BY 2 DESC", (s, p['days'])).fetchall()
        days = c.execute("SELECT date_trunc('day', at) AS d, round(sum(bytes) / 1e6) AS mb, count(DISTINCT ticker) AS t FROM terminal.access_log WHERE subscriber_id = %s AND at > now() - make_interval(days => %s) GROUP BY 1 ORDER BY 2 DESC LIMIT 3", (s, p['days'])).fetchall()
        at = lambda v, x: sorted(v)[min(len(v) - 1, int(x * len(v)))] if v else None
        real = [h[1] for h in hours if h[2] > 3]            # an hour in which several stocks were opened, not a page or two
        out(person=i + 1, hours_with_several_stocks=len(real), files_median=at(real, .5), files_p75=at(real, .75), files_p90=at(real, .9), files_p95=at(real, .95),
            hours_over={str(n): sum(h > n for h in real) for n in (300, 600, 1000, 1500, 2000)})
        mb = c.execute("SELECT date_trunc('day', at), sum(bytes) / 1e6 FROM terminal.access_log WHERE subscriber_id = %s AND at > now() - make_interval(days => %s) GROUP BY 1", (s, p['days'])).fetchall()
        out(person=i + 1, days_used=len(mb), days_over_mb={str(n): sum(m[1] > n for m in mb) for n in (500, 1000, 2000, 5000)})
        out(person=i + 1, files=total, hours_used=len(hours), hours_over_300_files=sum(h[1] > 300 for h in hours), hours_over_60_tickers=sum(h[2] > 60 for h in hours), busiest=[[str(h[0])[:13], h[1], h[2], h[3]] for h in hours[:6]],
            days=[[str(d[0])[:10], d[1], d[2]] for d in days])
        for r in c.execute("SELECT dataset, count(*), sum(file_count), round(avg(file_count), 1) FROM terminal.access_log WHERE subscriber_id = %s AND kind = 'file' AND at > now() - make_interval(days => %s) GROUP BY 1 ORDER BY 3 DESC LIMIT 14", (s, p['days'])).fetchall():
            out(person=i + 1, dataset=r[0], openings=r[1], files=r[2], files_each=r[3])
    for n, s in [*sid.items(), *((f'person {i + 1}', t[0]) for i, t in enumerate(top))]:
        plan = c.execute("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT coalesce(sum(file_count) FILTER (WHERE kind = 'file' AND at > now() - interval '1 hour'), 0), "
                         "coalesce(array_agg(DISTINCT ticker) FILTER (WHERE ticker <> 'REF'), '{}'), coalesce(sum(bytes), 0)::bigint FROM terminal.access_log "
                         "WHERE subscriber_id = %s AND at > now() - interval '1 day'", (s,)).fetchone()[0][0]
        kinds, node = [], plan['Plan']
        while node:
            kinds.append([node['Node Type'], node.get('Index Name'), node.get('Actual Rows')])
            node = (node.get('Plans') or [None])[0]
        out(usage_query=n, ms=round(plan['Execution Time'], 1), pages_in_postgres=plan['Plan']['Shared Hit Blocks'], pages_read=plan['Plan']['Shared Read Blocks'], plan=kinds)
    for r in c.execute("SELECT subscriber_id, date_trunc('hour', at) AS h, sum(file_count), count(*), count(DISTINCT ticker), round(sum(bytes) / 1e6) FROM terminal.access_log WHERE subscriber_id = ANY(%s) AND at > now() - interval '5 hours' "
                       "GROUP BY 1, 2 ORDER BY 1, 2", (ids,)).fetchall():
        out(lately=ids.index(r[0]), hour=str(r[1])[11:13], files=r[2], rows=r[3], tickers=r[4], mb=r[5])
    out(log=c.execute("SELECT count(*) FILTER (WHERE at > now() - interval '1 day'), count(*), pg_size_pretty(pg_total_relation_size('terminal.access_log')) FROM terminal.access_log").fetchone())
print('JOB_DONE')
