"""UPDATE_TABLE.md part C, step 1b: daily candles TradingView adjusted twice (ERRORS M1499, UD672, the user 2026-12-27: "Perbaiki
candle harian"). Runs on orc-test-runner through scripts/onboarding/run_job.sh.

A session or two before an ex date the source's daily candle can carry the action's factor twice, price and volume, while the
days on both sides of it carry it once (PUDP 2024-06-28: 200, 100, 200). Pulling it again brings it back. The day is written as
the stored candle times the factor (the user's rule of 2026-10-31 for PBSA, M313): open, high, low, close and market value times
the factor, volume divided by it.

A day is written only when two sources that do not know each other give the same factor:
  - the stored intraday candles (1h) of the day over the daily candle, one ratio on the high, the low and the close;
  - the candle's volume over the exchange's lots (IDX_Stock_Flow_Daily, Regular) against the same ratio on the sessions beside
    it: one number between two actions, so the day alone stands a factor away.
Every other day is left as it is and its verdict says why.

One transaction per day: the old row goes into migration_archive.index_feature_rows (snapshot_id printed), the row is updated with
a new ingestion_time, which queues Feature 01 and 04 and shows the publisher the change. Afterwards (UPDATE_TABLE.md part C, steps
3 to 5): Feature 01 by its worker, Feature 04 by f04_job.py for these stocks, the sector figures from the session before the first
day, the publisher's daily run.

params.json: {"days": [["PUDP", "2024-06-28"], ...], "dry_run": true|false, "snapshot_id": "<uuid>"}
"""
from __future__ import annotations

import json
import os
from decimal import Decimal

from intraday_job import multiplied, out

ONE = 1e-5          # how far the day's high, low and close may differ in their ratio to the intraday candles
SAME = 1e-3         # how far the two sources' factors may differ (the exchange's lots are whole numbers)
STEADY = 3e-3       # two sessions side by side on one ratio of volume over lots
LEAST = 0.01        # a factor nearer to 1 than this is no second adjustment
ARCHIVE = 'migration_archive.index_feature_rows'
LOTS_SQL = '''
SELECT p.date::text, p.volume::float8 / (100 * (f.buy_lots + f.sell_lots))::float8
  FROM public."Price_Stock_Indonesia_IDX" p JOIN public."IDX_Stock_Flow_Daily" f ON f.ticker = p.ticker AND f.trade_date = p.date
 WHERE p.ticker = %(t)s AND p.timeframe = 'Daily' AND f.market_board = 'Regular' AND f.buy_lots + f.sell_lots > 0 AND p.volume > 0
   AND p.date BETWEEN %(d)s::date - 20 AND %(d)s::date + 20 ORDER BY 1'''
INTRADAY_SQL = '''
SELECT max(high), min(low), (array_agg(close ORDER BY bar_time DESC))[1] FROM public.price_stock_idx_intraday
 WHERE ticker = %(t)s AND session_date = %(d)s AND timeframe = '1h' '''


def steady(ratios):
    """The ratio the nearest two sessions side by side agree on; `ratios` nearest first, None when no two do."""
    return next((a for a, b in zip(ratios, ratios[1:]) if abs(a / b - 1) <= STEADY), None)


def plan_day(day, date, intraday, lots, listed=()):
    """-> (verdict, factor). `day`, `intraday`: (high, low, close); `lots`: [(date, volume / lots)] in date order; `listed`: the
    stock's other days of this run, which are no measure for this one."""
    if not intraday or not all(intraday):
        return 'no_intraday', None
    prices = [float(i) / float(d) for i, d in zip(intraday, day)]
    factor = prices[2]
    if abs(factor - 1) < LEAST:
        return 'same', factor
    if any(abs(p / factor - 1) > ONE for p in prices):
        return 'intraday_not_on_one_factor', factor
    here = dict(lots).get(date)
    before = steady([r for d, r in reversed(lots) if d < date and d not in listed])
    after = steady([r for d, r in lots if d > date and d not in listed])
    if here is None or before is None:
        return 'no_lots', factor
    if abs(here / before / factor - 1) > SAME:
        return 'volume_says_otherwise', factor
    # the day must stand apart from both sides: a day that already carries the ratio of the days after it is an ex date
    if after is not None and abs(here / after - 1) <= STEADY:
        return 'ratio_stays', factor
    return 'rescale', factor


def run(P):
    import psycopg                                    # noqa: PLC0415 - the tests import plan_day without a database
    import price_update as pu                         # noqa: PLC0415

    dry, table = bool(P['dry_run']), pu.PRICE_TABLE
    written = skipped = 0
    with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True, application_name='daily-scale-job') as conn:
        if not pu.try_acquire_run_lock(conn):         # the price jobs' own lock
            out('ERR', 'price_lock_busy')
            raise SystemExit(1)
        if not dry:
            pu.hold_publish_write_lock(conn)          # the publisher waits while the candles are written
        for ticker, date in P['days']:
            stored = conn.execute(f'SELECT open, high, low, close, volume, market_cap FROM {table} WHERE ticker = %s AND date = %s '
                                  "AND timeframe = 'Daily' AND is_final", (ticker, date)).fetchone()
            if stored is None:
                out('OUT', 'day', ticker=ticker, date=date, verdict='not_stored')
                skipped += 1
                continue
            keys = {'t': ticker, 'd': date}
            verdict, factor = plan_day(stored[1:4], date, conn.execute(INTRADAY_SQL, keys).fetchone(),
                                       conn.execute(LOTS_SQL, keys).fetchall(), [d for t, d in P['days'] if t == ticker and d != date])
            new = multiplied(stored[:5], factor) if verdict == 'rescale' else None
            value = None if new is None or stored[5] is None else (stored[5] * Decimal(repr(factor))).quantize(Decimal(1))
            out('OUT', 'day', ticker=ticker, date=date, verdict=verdict, factor=factor, close=stored[3], volume=stored[4], market_cap=stored[5],
                new_close=new and new[3], new_volume=new and new[4], new_market_cap=value)
            if new is None:
                skipped += 1
                continue
            if dry:
                continue
            with conn.transaction():
                kept = conn.execute(f'INSERT INTO {ARCHIVE} (snapshot_id, source_table, row_hash, row_data) '
                                    f"SELECT %s, 'Price_Stock_Indonesia_IDX', md5(to_jsonb(p)::text), to_jsonb(p) FROM {table} p "
                                    "WHERE ticker = %s AND date = %s AND timeframe = 'Daily'", (P['snapshot_id'], ticker, date)).rowcount
                changed = conn.execute(f'UPDATE {table} SET open = %s, high = %s, low = %s, close = %s, volume = %s, market_cap = %s, '
                                       "ingestion_time = statement_timestamp() WHERE ticker = %s AND date = %s AND timeframe = 'Daily' AND is_final",
                                       (*new, value, ticker, date)).rowcount
                back = conn.execute(f"SELECT open, high, low, close, volume, market_cap FROM {table} WHERE ticker = %s AND date = %s AND timeframe = 'Daily'",
                                    (ticker, date)).fetchone()
                after, _ = plan_day(back[1:4], date, conn.execute(INTRADAY_SQL, keys).fetchone(), conn.execute(LOTS_SQL, keys).fetchall())
                if kept != 1 or changed != 1 or tuple(back[:5]) != new or after != 'same':
                    raise RuntimeError(f'{ticker} {date}: {kept} archived, {changed} changed, {after} after; rolled back')
            written += 1
    out('VERDICT', 'daily_scale', days=len(P['days']), written=written, skipped=skipped, dry_run=dry, snapshot_id=P['snapshot_id'])


if __name__ == '__main__':
    try:
        run(json.load(open('params.json')))
    finally:
        print('JOB_DONE', flush=True)
