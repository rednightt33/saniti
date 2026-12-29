"""How far back the publisher's record of changed intraday bars reaches (ERRORS M1661, M1675): read-only, a job of orc-test-runner. Prints counts and times, no price."""
import json
import os
import time

import psycopg

with psycopg.connect(os.environ['DATABASE_URL'], options='-c default_transaction_read_only=on -c statement_timeout=60000') as db:
    for r in db.execute('SELECT timeframe, count(*), min(changed_from)::text, max(changed_from)::text, min(changed_at)::text, max(changed_at)::text, '
                        "count(*) FILTER (WHERE changed_from < date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta'), "
                        "count(*) FILTER (WHERE changed_from < now() - interval '3 days') FROM public.intraday_publish_change GROUP BY 1 ORDER BY 1"):
        print('RECORD', json.dumps(dict(zip(('timeframe', 'series', 'from_first', 'from_last', 'at_first', 'at_last', 'before_this_month', 'before_3_days'), r))), flush=True)
    t0 = time.time()
    # the bars the newest load really wrote, of the series it recorded: by the time they were written
    for r in db.execute("""SELECT q.timeframe, count(*), min(x.first)::text, max(x.first)::text, sum(x.n), sum(x.seen) FROM public.intraday_publish_change q CROSS JOIN LATERAL (
            SELECT min(bar_time) FILTER (WHERE ingestion_time >= q.changed_at - interval '1 hour') AS first, count(*) FILTER (WHERE ingestion_time >= q.changed_at - interval '1 hour') AS n, count(*) AS seen
              FROM public.price_stock_idx_intraday i WHERE i.ticker = q.ticker AND i.timeframe = q.timeframe AND i.bar_time >= q.changed_from) x
            WHERE q.timeframe IN ('15m', '1h') GROUP BY 1 ORDER BY 1"""):
        print('WRITTEN', json.dumps(dict(zip(('timeframe', 'series', 'first_first', 'first_last', 'bars_written', 'bars_read'), [str(v) for v in r]))), flush=True)
    print('SECONDS', round(time.time() - t0, 1), flush=True)
print('DONE', flush=True)
