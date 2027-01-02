"""Who still holds what it bought over a stretch, straight from the raw broker rows (IDX_Broker_Summary, whole numbers of the database, the regular market): the check by hand of ERRORS M2077, where a broker that had sold all it bought was called a loader. Read only, one transaction. A job of orc-test-runner:

  scripts/onboarding/run_job.sh verification/screener/new_screener/sold_all.py <params.json> <log>

params.json: {"asks": [[code, first day, last day, [broker codes]]]}. Prints what each bought and sold, in lots, and the lots it holds."""
import json
import os

import psycopg

P = json.load(open('params.json'))
with psycopg.connect(os.environ['DATABASE_URL'], autocommit=False) as conn:
    conn.execute('SET TRANSACTION READ ONLY')
    conn.execute("SET LOCAL statement_timeout = '40s'")
    for code, first, last, brokers in P['asks']:
        rows = conn.execute('''SELECT "Broker", count(*), sum("Buy Lots"), sum("Sell Lots"), sum("Buy Lots" - "Sell Lots"), min("Date"), max("Date") FROM public."IDX_Broker_Summary"
                               WHERE "Symbol" = %s AND "Date" BETWEEN %s AND %s AND "Market Board" = 'Regular' AND "Broker" = ANY(%s) GROUP BY 1 ORDER BY 1''', (code, first, last, brokers)).fetchall()
        for r in rows:
            print('OUT', json.dumps({'stock': code, 'from': first, 'to': last, 'broker': r[0], 'rows': r[1], 'bought': str(r[2]), 'sold': str(r[3]), 'holds': str(r[4])}))
    conn.rollback()
print('JOB_DONE')
