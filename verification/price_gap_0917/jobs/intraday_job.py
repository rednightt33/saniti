"""UPDATE_TABLE.md part C, the intraday bars (runs on orc-test-runner through scripts/onboarding/run_job.sh).

After a split, bonus share or rights issue TradingView rewrites a stock's history; the stored intraday bars of before the
action stay on the old scale (ERRORS D22, M653). The user's decisions of 2026-12-11: the intraday bars are pulled again
only for a stock whose daily history broke (UD201), and the 5m and 15m bars older than TradingView still gives are
multiplied by the factor ("UD204: bar 5m/15m di luar jangkauan TradingView --> kali faktor").

Per stock and timeframe, one transaction:
  - every bar TradingView gives, up to the latest completed session, is written as TradingView gives it, through the
    loader's own `rows_of` and `write_rows` (the intraday feature queue and the publisher's change record included);
  - a stored bar TradingView no longer gives, from the series' old-scale part, is multiplied: open, high, low and close
    times the factor, volume divided by it. The factor is measured from this series' own old-scale bars TradingView still
    gives (TradingView close / stored close), and every one of those bars must agree with it on open, high, low, close
    and volume before anything is multiplied.

Scope is derived, not listed: the job takes the stocks of params.json but decides per series from its own bars
(`plan_series`), and a series that does not show the expected pattern is not written (its verdict says why).
The session quality marks (`remark_intraday_sessions`) count bars per session, which this job does not change for a
session already loaded; the loader's next run marks the sessions it adds.

After the bars, with "features": true, the job works the intraday feature queue with the loader's own step
(`intraday_features.run_queue`, the step `intraday_update.py` runs after its bars), under the same lock, so the
intraday Feature 01 and 04 of the rewritten series follow in the same run and do not wait for the next cron. It needs
the intraday image's packages (a requirements.txt among the extras), `intraday_features.py` and `features/feature04`.

params.json: {"tickers": [...], "timeframes": ["5m", "15m", "1h", "4h"], "dry_run": true|false, "features": true|false}
Prints OUT/ERR/VERDICT lines and ends with JOB_DONE. No secret is printed.
"""
from __future__ import annotations

import json
import os
from datetime import date, datetime, timezone
from decimal import Decimal
from statistics import median

SAME = 1e-9        # a close ratio this near 1: the stored bar is TradingView's bar (price_update.SCALE_SAME)
SPREAD = 1e-6      # the relative spread one factor may have (intraday_update.scale_check)
MIN_OLD = 3        # old-scale bars needed before a factor is believed
PLACES = Decimal('0.00000001')   # the table's numeric(.., 8)
FIELDS = ('open', 'high', 'low', 'close', 'volume')
SINCE = date(2020, 1, 1)         # the loader's own first date (intraday_update --since)


def out(kind, event, **fields):
    print(f'{kind} ' + json.dumps({'event': event, **fields}, default=str), flush=True)


def near(a: float, b: float, tolerance: float = SPREAD) -> bool:
    return abs(a - b) <= tolerance * max(abs(a), abs(b), 1e-12)


def plan_series(stored: dict, fetched: dict) -> dict:
    """What to do with one series. `stored` and `fetched` map a bar's time to (open, high, low, close, volume): the
    table's bars and TradingView's bars now. Returns the verdict, the factor (None when no stored bar is on an old
    scale), the stored bars to multiply and the counts the report shows. Verdicts that write: 'rescale' (old-scale bars
    found), 'same' (none; TradingView's bars are written as a loader run would). Every other verdict writes nothing."""
    info = {'stored': len(stored), 'fetched': len(fetched), 'factor': None, 'multiply': [], 'common': 0, 'old': 0,
            'beyond_reach': 0, 'absent_old': 0, 'absent_new': 0, 'new_bars': len(set(fetched) - set(stored))}
    if not stored:
        return {**info, 'verdict': 'not_stored'}
    if not fetched:
        return {**info, 'verdict': 'no_bars'}
    common = sorted(t for t in stored if t in fetched and float(fetched[t][3]) > 0 and float(stored[t][3]) > 0)
    info['common'] = len(common)
    if not common:
        return {**info, 'verdict': 'no_common_bars'}
    old = [t for t in common if abs(float(stored[t][3]) / float(fetched[t][3]) - 1) > SAME]
    same = [t for t in common if t not in set(old)]
    info['old'] = len(old)
    first_fetched = min(fetched)
    beyond = sorted(t for t in stored if t < first_fetched)
    absent = sorted(t for t in stored if t >= first_fetched and t not in fetched)
    info['beyond_reach'] = len(beyond)
    if not old:
        # nothing on an old scale within TradingView's reach: older bars cannot be judged from this series
        if beyond:
            return {**info, 'verdict': 'beyond_reach_unknown'}
        info['absent_new'] = len(absent)
        return {**info, 'verdict': 'same'}
    if len(old) < MIN_OLD:
        return {**info, 'verdict': 'too_few_old_bars'}
    factor = median(float(fetched[t][3]) / float(stored[t][3]) for t in old)
    info['factor'] = factor
    for t in old:
        s, f = stored[t], fetched[t]
        if not all(near(float(s[k]) * factor, float(f[k])) for k in range(4)):
            return {**info, 'verdict': 'prices_not_on_one_factor', 'at': t}
        if s[4] is not None and f[4] is not None and not (
                near(float(s[4]) / factor, float(f[4])) or abs(float(s[4]) / factor - float(f[4])) <= 1):
            return {**info, 'verdict': 'volume_not_on_the_factor', 'at': t}
    # the bars older than TradingView's first bar continue the series' oldest part: that part must be old-scale
    if beyond and any(t not in set(old) for t in common[:MIN_OLD]):
        return {**info, 'verdict': 'oldest_common_bars_not_old'}
    # a stored bar TradingView no longer gives: old-scale when it lies before the first new-scale bar, left as it is
    # after the last old-scale bar; between the two it cannot be told (the loader's windows around the action mix both)
    first_same, last_old = (min(same) if same else None), max(old)
    absent_old = [t for t in absent if first_same is None or t < first_same]
    unclear = [t for t in absent if t not in set(absent_old) and t < last_old]
    if unclear:
        return {**info, 'verdict': 'absent_bars_unclear', 'unclear': len(unclear), 'at': unclear[0]}
    info['absent_old'], info['absent_new'] = len(absent_old), len(absent) - len(absent_old)
    return {**info, 'verdict': 'rescale', 'multiply': beyond + absent_old,
            'old_first': min(old), 'old_last': last_old}


def multiplied(values, factor: float):
    """A stored bar on the new scale: prices times the factor, volume divided by it, at the table's 8 decimals."""
    k = Decimal(repr(factor))
    o, h, l, c, v = values
    price = lambda x: (Decimal(x) * k).quantize(PLACES)   # noqa: E731
    return (price(o), price(h), price(l), price(c), None if v is None else (Decimal(v) / k).quantize(PLACES))


def run(P):
    import psycopg                                    # noqa: PLC0415 - the tests import plan_series without a database
    import intraday_update as iu                      # noqa: PLC0415
    import price_update as pu                         # noqa: PLC0415

    dry = bool(P['dry_run'])
    now = datetime.now(timezone.utc)
    query_date = now.astimezone(pu.JAKARTA).date()
    written = skipped = 0
    with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True, application_name='intraday-repull-job') as conn:
        schedule = pu.read_market_schedule(conn)
        latest = pu.latest_completed_session(schedule, now)
        universe = {s.ticker: s for s in pu.read_universe(conn)}
        # the intraday loader's own lock: no daily or backfill run writes the bars while this runs
        if not conn.execute('SELECT pg_try_advisory_lock(hashtext(%s))', (iu.LOCK_KEY,)).fetchone()[0]:
            out('ERR', 'intraday_lock_busy')
            raise SystemExit(1)
        out('OUT', 'job_started', dry_run=dry, tickers=P['tickers'], timeframes=P['timeframes'], latest_session=latest)
        fetcher = iu.Fetcher(query_date)
        if not dry:
            pu.hold_publish_write_lock(conn)          # the publisher waits while the bars are written
        for ticker in P['tickers']:
            symbol = universe.get(ticker)
            if symbol is None or symbol.asset_type == 'index':
                out('ERR', 'not_a_stock_of_the_universe', ticker=ticker)
                skipped += len(P['timeframes'])
                continue
            for tf in P['timeframes']:
                rows, invalid = iu.rows_of(symbol, tf, fetcher.bars(symbol, iu.TIMEFRAMES[tf], iu.MAX_BARS),
                                           SINCE, latest, query_date)
                fetched = {r['bar_time']: tuple(r[k] for k in FIELDS) for r in rows}
                kept = {r[0]: r[1:] for r in conn.execute(
                    f'SELECT bar_time, open, high, low, close, volume, session_date, adjustment, tradingview_symbol, source '
                    f'FROM {iu.TABLE} WHERE ticker = %s AND timeframe = %s', (ticker, tf)).fetchall()}
                stored = {t: v[:5] for t, v in kept.items()}
                plan = plan_series(stored, fetched)
                moved = plan.pop('multiply')
                out('OUT', 'series_check', ticker=ticker, timeframe=tf, invalid=invalid,
                    first_fetched=min(fetched, default=None), first_stored=min(stored, default=None), **plan)
                if plan['verdict'] not in ('rescale', 'same'):
                    skipped += 1
                    continue
                for t in moved:
                    o, h, l, c, v = multiplied(stored[t], plan['factor'])
                    session_date, adjustment, tv_symbol, source = kept[t][5:]
                    rows.append({'ticker': ticker, 'timeframe': tf, 'bar_time': t, 'session_date': session_date,
                                 'open': o, 'high': h, 'low': l, 'close': c, 'volume': v, 'adjustment': adjustment,
                                 'tradingview_symbol': tv_symbol, 'source': source, 'query_date': query_date})
                want = {r['bar_time']: tuple(None if r[k] is None else Decimal(str(r[k])).quantize(PLACES) for k in FIELDS)
                        for r in rows}
                if dry:
                    change = sum(1 for t, v in want.items() if t not in stored or tuple(
                        None if x is None else Decimal(x).quantize(PLACES) for x in stored[t]) != v)
                    out('OUT', 'series_dry_run', ticker=ticker, timeframe=tf, rows=len(rows), would_change=change,
                        multiplied=len(moved), sample=[(str(t), str(want[t][3])) for t in sorted(want)[:2] + sorted(want)[-2:]])
                    continue
                with conn.transaction():
                    n = iu.write_rows(conn, rows)
                    back = {r[0]: r[1:] for r in conn.execute(
                        f'SELECT bar_time, open, high, low, close, volume FROM {iu.TABLE} WHERE ticker = %s AND timeframe = %s',
                        (ticker, tf)).fetchall()}
                    wrong = [t for t, v in want.items() if t not in back or tuple(
                        None if x is None else Decimal(x).quantize(PLACES) for x in back[t]) != v]
                    if wrong or len(back) != len(set(stored) | set(want)):
                        raise RuntimeError(f'{ticker} {tf}: {len(wrong)} of {len(want)} bars differ after the write, '
                                           f'{len(back)} bars stored; rolled back')
                written += 1
                out('OUT', 'series_written', ticker=ticker, timeframe=tf, rows_changed=n, rows=len(rows),
                    multiplied=len(moved), factor=plan['factor'])
        features = None
        if not dry:
            pu.release_publish_write_lock(conn)       # the bars are committed; the publisher does not read the features
            if P.get('features') and written:
                import intraday_features              # noqa: PLC0415 - TA-Lib, only when asked for
                done = intraday_features.run_queue(conn, P['timeframes'])
                features = {k: done[k] for k in ('items', 'done', 'full', 'f01_rows', 'f04_rows', 'seconds')}
                features['failed'] = done['failed'][:20]
        elif P.get('features'):
            import intraday_features                  # noqa: PLC0415 - a dry run proves the step can start
            engine, _ = intraday_features.load_engine()
            intraday_features.check_columns(engine, intraday_features.stored_columns(conn))
            open_items = conn.execute(f"SELECT count(*) FROM {intraday_features.QUEUE} WHERE status <> 'DONE'").fetchone()[0]
            features = {'engine': engine.VERSION, 'open_queue_items': open_items}
    out('VERDICT', 'intraday_repull', written=written, skipped=skipped, dry_run=dry, features=features)


if __name__ == '__main__':
    try:
        run(json.load(open('params.json')))
    finally:
        print('JOB_DONE', flush=True)
