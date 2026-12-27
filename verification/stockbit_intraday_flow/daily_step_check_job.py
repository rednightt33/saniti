"""EXEC-STOCKBIT-FLOW F4: the daily step (apps/stockbit-updater/trade_flow_day.py) against Stockbit and the stored history, on
orc-test-runner; nothing is kept in the database. The token is a Railway reference to stockbit-updater's variable, never read
or printed here:

  RUN_JOB_EXTRA_VARS='STOCKBIT_TOKEN=${{stockbit-updater.STOCKBIT_TOKEN}}' scripts/onboarding/run_job.sh \\
    verification/stockbit_intraday_flow/daily_step_check_job.py params.json <log> apps/stockbit-updater/trade_flow_day.py \\
    apps/stockbit-updater/stockbit_ihsg_daily.py

params.json: {"dates": ["2026-12-23", ...], "write_test": "2026-12-23"}. For each date: every code and figure fetched now against
the stored row, both ways, and the check against the broker data. write_test: that date is deleted and written by the step's
own run() inside one transaction that is rolled back, so its SQL meets the real table. Run it when no Stockbit round runs."""
import json
import os
import time

import psycopg

import stockbit_ihsg_daily as source
import trade_flow_day as t

P = json.load(open('params.json'))


def out(kind, **k):
    print(kind + ' ' + json.dumps(k, default=str), flush=True)


fetcher = source.StockbitFetcher(os.environ['STOCKBIT_TOKEN'], 45, .25, 1000)
get = lambda path: fetcher.get_json(path)[0]  # noqa: E731
bad = 0
with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True, application_name='trade-flow-step-check') as pg:
    running = pg.execute("SELECT count(*) FROM public.\"Monitoring_Stockbit_Update\" WHERE status = 'RUNNING' AND updated_at > now() - interval '10 minutes'").fetchone()[0]
    if running:
        out('VERDICT', result='REFUSED', why='a Stockbit round is running')
        raise SystemExit(1)
    out('OUT', q='pending', dates=t.pending_dates(pg))
    for day in P['dates']:
        t0 = time.monotonic()
        rows = {r[0]: r[1:] for r in t.fetch(get, day)}
        seconds = round(time.monotonic() - t0, 1)
        stored = {r[0]: tuple(None if v is None else int(v) for v in r[1:]) for r in pg.execute(
            f'SELECT ticker, {", ".join(t.FIGURES)} FROM {t.TABLE} WHERE trade_date = %s AND market_board = %s', (day, t.BOARD)).fetchall()}
        differ = [c for c in rows.keys() & stored.keys() if rows[c] != stored[c]]
        seen = t.against_broker(pg, day, [(c, *v) for c, v in rows.items()])
        bad += len(differ) + len(rows.keys() ^ stored.keys())
        out('OUT', q='date', date=day, seconds=seconds, fetched=len(rows), stored=len(stored), only_fetched=sorted(rows.keys() - stored.keys())[:5],
            only_stored=sorted(stored.keys() - rows.keys())[:5], differ=len(differ), example=[(c, rows[c], stored[c]) for c in differ[:2]], broker=seen)
    if P.get('write_test'):
        day = P['write_test']
        before = pg.execute(f'SELECT count(*), sum(buy_value), sum(sell_value), sum(buy_freq) FROM {t.TABLE} WHERE trade_date = %s', (day,)).fetchone()
        with pg.transaction(force_rollback=True):
            pg.execute("SET LOCAL lock_timeout = '10s'")
            pg.execute(f'DELETE FROM {t.TABLE} WHERE trade_date = %s', (day,))
            result = t.run(pg, get, lambda event, **k: out('OUT', q=event, **k))
            during = pg.execute(f'SELECT count(*), sum(buy_value), sum(sell_value), sum(buy_freq) FROM {t.TABLE} WHERE trade_date = %s', (day,)).fetchone()
        after = pg.execute(f'SELECT count(*), sum(buy_value), sum(sell_value), sum(buy_freq) FROM {t.TABLE} WHERE trade_date = %s', (day,)).fetchone()
        bad += (before != during) + (before != after) + (result['dates'] != [day])
        out('OUT', q='write_test', date=day, result=result, same_rows=before == during, rolled_back=before == after)
out('VERDICT', result='EQUAL' if not bad else f'DIFFERENT {bad}')
print('JOB_DONE', flush=True)
