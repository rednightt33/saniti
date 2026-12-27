"""UPDATE_TABLE.md part C, step 2b: intraday sessions on another price scale than the daily candle (ERRORS M1477, UD669, the
user 2026-12-27). Runs on orc-test-runner through scripts/onboarding/run_job.sh.

TradingView adjusts the intraday bars of a session or two beside a split or rights issue once too often or once too few, so
they stand on another scale than the same day's daily candle, sometimes from one bar to the next of one session and in some
timeframes only (CBRE 2026-10-30: 1h and 4h off, 5m and 15m right). On other days it is the daily candle that was adjusted
wrongly and the intraday bars are right (PUDP 2024-06-28: daily 200, 100, 200; ERRORS M1477, the correction of 2026-12-27).

Which of the two is off is read from a third source, the broker rows (Stockbit): the day's daily candle over the day's average
traded price, against the same ratio on the sessions before it. Only a day whose daily candle is the right one is written;
'daily_is_off' and 'judge_unclear' leave it as it is.

Per session: the factor is the daily close over the last intraday close, else (the last bar is right, an earlier one is not)
the daily low over the lowest or the daily high over the highest; every timeframe that is off must give the same one. Per
bar: it lies within the day's daily low and high as stored (kept), or only times the factor (multiplied: open, high, low and
close times the factor, volume divided by it). A bar that fits neither way changed scale inside itself (BUAH 2025-10-20, the
4h bar of 13:00): it is built again from the shorter timeframe's bars, once those bars as stored add up to it exactly. A bar
that fits both ways goes with its session when the session's high, low and close all show the factor; else, and when a session
does not equal the daily candle afterwards, the whole session is left unwritten; its verdict says why.

One transaction per session: the old rows go into migration_archive.index_feature_rows (snapshot_id printed), the new ones
through the loader's own `write_rows`, which also queues the intraday features and the publisher's change record.

`restore`: sessions put back as an earlier snapshot of this job archived them (its rows, bar by bar), in the same way.

params.json: {"days": [["RDTX", "2026-11-23"], ...], "restore": [[ticker, date, "<snapshot_id>"], ...] (optional), "dry_run": true|false,
              "features": true|false, "snapshot_id": "<uuid>"}
"""
from __future__ import annotations

import json
import math
import os
from statistics import median

from intraday_job import FIELDS, multiplied, out

OFF = 0.02          # a session's close, low or high this far from the daily candle's is on another scale
FIT = 1e-4          # how far beyond the day's low and high a bar may stand (the sources round the adjusted prices)
AGREE = 1e-4        # how far the timeframes' factors may differ
ARCHIVE = 'migration_archive.index_feature_rows'
JUDGE_DAYS = 6      # the sessions before the day whose ratio to the brokers' average price is the measure
JUDGE_SQL = '''
SELECT p.date::text, (p.open + p.high + p.low + p.close)::float8 / 4, v.vwap::float8
  FROM public."Price_Stock_Indonesia_IDX" p
  LEFT JOIN (SELECT trade_date, sum(buy_value) / nullif(sum(buy_lots) * 100, 0) AS vwap FROM public."Feature_05_Foreign_Domestic_Broker_Detail"
              WHERE ticker = %(t)s AND market_board = 'Regular' AND trade_date BETWEEN %(d)s::date - 30 AND %(d)s::date GROUP BY 1) v ON v.trade_date = p.date
 WHERE p.ticker = %(t)s AND p.timeframe = 'Daily' AND p.is_final AND p.date BETWEEN %(d)s::date - 30 AND %(d)s::date ORDER BY 1'''


def factor_of(day, bars):
    """The factor that puts the off-scale bars of one timeframe on the daily scale; None when none is off. `day`: the daily
    (high, low, close); `bars`: (open, high, low, close, volume) in time order."""
    high, low, close = map(float, day)
    for ratio in (close / float(bars[-1][3]), low / min(float(b[2]) for b in bars), high / max(float(b[1]) for b in bars)):
        if abs(ratio - 1) > OFF:
            return ratio
    return None


def judge(rows, factor):
    """'intraday_is_off', 'daily_is_off' or 'judge_unclear'. `rows`: (date, the daily candle's mean price, the brokers' average
    price) of the sessions up to the day, the day last; `factor`: daily / intraday. The daily candle over the brokers' price
    stands where it stood before when it is right, and `factor` away when it is wrong; the nearer one counts when it is at
    least twice as near."""
    ratios = [price / vwap for _, price, vwap in rows if vwap]
    if len(ratios) < 4 or not rows[-1][2]:
        return 'judge_unclear'
    moved = math.log(ratios[-1] / median(ratios[-1 - JUDGE_DAYS:-1]))
    right, wrong = abs(moved), abs(moved - math.log(factor))
    return 'intraday_is_off' if 2 * right <= wrong else 'daily_is_off' if 2 * wrong <= right else 'judge_unclear'


def joined(bars):
    """One bar of several: first open, highest high, lowest low, last close, summed volume."""
    return (bars[0][0], max(b[1] for b in bars), min(b[2] for b in bars), bars[-1][3], sum(b[4] for b in bars))


def plan_session(day, series):
    """`series`: {timeframe: [(time, open, high, low, close, volume), ...]}, in time order -> (verdict, factor, {timeframe:
    {index: the bar's new (open, high, low, close, volume)}}). Only 'rescale' is written; 'same': no timeframe is off."""
    high, low, close = map(float, day)
    values = {tf: [b[1:] for b in bars] for tf, bars in series.items()}
    found = {tf: f for tf, bars in values.items() if (f := factor_of(day, bars)) is not None}
    if not found:
        return 'same', None, {}
    factor = sorted(found.values())[len(found) // 2]
    if any(abs(f / factor - 1) > AGREE for f in found.values()):
        return 'factors_differ', None, {}
    fits = lambda bar, k: float(bar[2]) * k >= low * (1 - FIT) and float(bar[1]) * k <= high * (1 + FIT)   # noqa: E731
    moved, done = {}, {}                                            # done: each timeframe's bars afterwards
    for tf in sorted(series, key=lambda tf: -len(series[tf])):      # the shortest bars first
        times, new = [b[0] for b in series[tf]] + [None], {}
        whole = tf in found and all(abs(d / float(x) / factor - 1) <= AGREE for d, x in (
            (high, max(b[1] for b in values[tf])), (low, min(b[2] for b in values[tf])), (close, values[tf][-1][3])))
        for i, bar in enumerate(values[tf] if tf in found else []):
            as_it_is, scaled = fits(bar, 1), fits(bar, factor)
            if as_it_is and scaled and not whole:
                return 'bar_fits_both', factor, {}
            if scaled:
                new[i] = multiplied(bar, factor)
            elif not as_it_is:
                for finer in reversed(done):
                    inside = [n for n, b in enumerate(series[finer]) if b[0] >= times[i] and (times[i + 1] is None or b[0] < times[i + 1])]
                    if inside and all(abs(float(a) / float(b) - 1) < 1e-6 for a, b in zip(joined([values[finer][n] for n in inside]), bar)):
                        new[i] = joined([done[finer][n] for n in inside])
                        break
                else:
                    return 'bar_fits_neither', factor, {}
        done[tf] = [new.get(i, b) for i, b in enumerate(values[tf])]
        if abs(float(done[tf][-1][3]) / close - 1) > FIT:
            return 'close_differs', factor, {}
        if new:
            moved[tf] = new
    return 'rescale', factor, moved


def write_archived(conn, iu, snapshot, ticker, new):
    """The stored rows of `new`'s bars into the archive, then `new` in their place; every one of them must change."""
    keys = [(n['timeframe'], n['bar_time']) for n in new]
    kept = conn.execute(
        f'INSERT INTO {ARCHIVE} (snapshot_id, source_table, row_hash, row_data) '
        f"SELECT %s, 'price_stock_idx_intraday', md5(to_jsonb(t)::text), to_jsonb(t) FROM {iu.TABLE} t "
        'JOIN unnest(%s::text[], %s::timestamptz[]) k(tf, at) ON t.timeframe = k.tf AND t.bar_time = k.at '
        'WHERE t.ticker = %s', (snapshot, [k[0] for k in keys], [k[1] for k in keys], ticker)).rowcount
    changed = iu.write_rows(conn, new)
    if kept != len(new) or changed != len(new):
        raise RuntimeError(f'{ticker}: {kept} archived, {changed} changed of {len(new)}; rolled back')


def run(P):
    import psycopg                                    # noqa: PLC0415 - the tests import plan_session without a database
    import intraday_update as iu                      # noqa: PLC0415
    import price_update as pu                         # noqa: PLC0415

    dry, columns = bool(P['dry_run']), list(iu.COLUMNS)
    at = {c: i for i, c in enumerate(columns)}
    written, skipped, bars_moved = 0, 0, 0
    with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True, application_name='intraday-scale-job') as conn:
        if not conn.execute('SELECT pg_try_advisory_lock(hashtext(%s))', (iu.LOCK_KEY,)).fetchone()[0]:
            out('ERR', 'intraday_lock_busy')
            raise SystemExit(1)
        if not dry:
            pu.hold_publish_write_lock(conn)          # the publisher waits while the bars are written
        for ticker, date in P['days']:
            day = conn.execute('SELECT high, low, close, volume FROM public."Price_Stock_Indonesia_IDX" WHERE ticker = %s AND date = %s '
                               "AND timeframe = 'Daily' AND is_final", (ticker, date)).fetchone()
            rows = conn.execute(f'SELECT {", ".join(columns)} FROM {iu.TABLE} WHERE ticker = %s AND session_date = %s '
                                'ORDER BY timeframe, bar_time', (ticker, date)).fetchall()
            series = {}
            for r in rows:
                series.setdefault(r[at['timeframe']], []).append(r)
            values = {tf: [tuple(r[at[k]] for k in ('bar_time', *FIELDS)) for r in v] for tf, v in series.items()}
            verdict, factor, moved = plan_session(day[:3], values) if day and series else ('not_stored', None, {})
            judged = None if verdict in ('same', 'not_stored', 'factors_differ') else judge(conn.execute(JUDGE_SQL, {'t': ticker, 'd': date}).fetchall(), factor)
            if judged == 'daily_is_off' or verdict == 'rescale' and judged != 'intraday_is_off':
                verdict, moved = judged, {}
            new = []
            for tf, picked in moved.items():
                for i, bar in picked.items():
                    r = list(series[tf][i])
                    for k, v in zip(FIELDS, bar):
                        r[at[k]] = v
                    new.append(dict(zip(columns, r)))
            volumes = {}
            for tf, bars in values.items():
                total = sum(float(moved.get(tf, {}).get(i, b[1:])[4]) for i, b in enumerate(bars))
                volumes[tf] = round(total / float(day[3]), 4) if day[3] else None
            out('OUT', 'session', ticker=ticker, date=date, verdict=verdict, judged=judged, factor=factor,
                bars={tf: f'{len(moved.get(tf, []))}/{len(v)}' for tf, v in values.items()}, volume_to_daily=volumes)
            if verdict != 'rescale':
                skipped += 1
                continue
            bars_moved += len(new)
            if dry:
                continue
            with conn.transaction():
                write_archived(conn, iu, P['snapshot_id'], ticker, new)
                after = conn.execute(
                    f'SELECT timeframe, (array_agg(close ORDER BY bar_time DESC))[1], max(high), min(low) FROM {iu.TABLE} '
                    'WHERE ticker = %s AND session_date = %s GROUP BY 1', (ticker, date)).fetchall()
                wrong = [tf for tf, c, h, l in after if abs(float(c) / float(day[2]) - 1) > FIT
                         or float(h) > float(day[0]) * (1 + FIT) or float(l) < float(day[1]) * (1 - FIT)]
                if wrong:
                    raise RuntimeError(f'{ticker} {date}: off after the write: {wrong}; rolled back')
            written += 1
        for ticker, date, snapshot in P.get('restore') or []:
            kept = conn.execute(
                f"SELECT (r).* FROM (SELECT jsonb_populate_record(NULL::{iu.TABLE}, row_data) r FROM {ARCHIVE} WHERE snapshot_id = %s "
                "AND source_table = 'price_stock_idx_intraday') x WHERE (r).ticker = %s AND (r).session_date = %s ORDER BY 2, 3",
                (snapshot, ticker, date))
            names = [c.name for c in kept.description]
            back = [{c: v for c, v in zip(names, row) if c in columns} for row in kept.fetchall()]
            out('OUT', 'restore', ticker=ticker, date=date, bars=len(back), closes=[str(b['close']) for b in back[:2] + back[-2:]])
            if not back:
                raise RuntimeError(f'{ticker} {date}: nothing in snapshot {snapshot}')
            bars_moved += len(back)
            if not dry:
                with conn.transaction():
                    write_archived(conn, iu, P['snapshot_id'], ticker, back)
                written += 1
        features = None
        if not dry:
            pu.release_publish_write_lock(conn)
            if P.get('features') and written:
                import intraday_features              # noqa: PLC0415 - TA-Lib, only when asked for
                done = intraday_features.run_queue(conn, list(iu.TIMEFRAMES))
                features = {k: done[k] for k in ('items', 'done', 'full', 'f01_rows', 'f04_rows', 'seconds')}
                features['failed'] = done['failed'][:20]
        elif P.get('features'):
            import intraday_features                  # noqa: PLC0415 - a dry run proves the step can start
            engine, _ = intraday_features.load_engine()
            intraday_features.check_columns(engine, intraday_features.stored_columns(conn))
            features = {'engine': engine.VERSION, 'open_queue_items': conn.execute(
                f"SELECT count(*) FROM {intraday_features.QUEUE} WHERE status <> 'DONE'").fetchone()[0]}
    out('VERDICT', 'intraday_scale', sessions=len(P['days']), written=written, skipped=skipped, bars=bars_moved, dry_run=dry,
        snapshot_id=P['snapshot_id'], features=features)


if __name__ == '__main__':
    try:
        run(json.load(open('params.json')))
    finally:
        print('JOB_DONE', flush=True)
