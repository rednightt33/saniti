"""UPDATE_TABLE.md part C, the share count of a split's ex-date (ERRORS M1111; runs on orc-test-runner through
scripts/onboarding/run_job.sh).

On a split's first day TradingView can give a share count worked out with the split turned round: PRDA (1:5) held 937,500,000 shares
on 17 December 2026, 187,500,002.8 on the 18th (divided by 5) and 4,687,500,000 on the 21st. The day's market value and free float were
wrong with it.

Scope is derived, not listed: for each stock of params.json the job takes its splits of idx_event_annotation and corrects the DAILY row of
the ex-date only when all three hold: the row before times the split's factor equals the row after; the ex-date's row equals the row before
divided by the factor; the row after stands on a later date. The row takes the share and float counts of the row after, and its market value is
those shares times its own close; the price table's market_cap and free_float_pct of that day follow. Nothing else is written.

params.json: {"tickers": [...], "dry_run": true|false}
Prints OUT/ERR/VERDICT lines and ends with JOB_DONE. No secret is printed.
"""
import json
import os

import psycopg

P = json.load(open('params.json'))
DRY = bool(P['dry_run'])
SPREAD = 1e-6
H, T = 'public."IDX_Shares_History"', 'public."Price_Stock_Indonesia_IDX"'


def out(kind, event, **f):
    print(f'{kind} ' + json.dumps({'event': event, **f}, default=str), flush=True)


def near(a, b):
    return abs(float(a) - float(b)) <= SPREAD * max(abs(float(a)), abs(float(b)))


def main():
    done = held = 0
    with psycopg.connect(os.environ['DATABASE_URL']) as c:
        for ticker in P['tickers']:
            splits = c.execute("""SELECT ex_date::date, ratio_old::numeric, ratio_new::numeric FROM public.idx_event_annotation
                WHERE ticker = %s AND event_family = 'CORPORATE_ACTION' AND event_type = 'STOCK_SPLIT' AND ex_date IS NOT NULL
                  AND ratio_old::numeric > 0 AND ratio_new::numeric > 0 ORDER BY 1""", (ticker,)).fetchall()
            for ex, old, new in splits:
                rows = c.execute(f"""(SELECT period_end, shares_outstanding, float_shares, close_price, market_cap FROM {H}
                        WHERE ticker = %(t)s AND period_type = 'DAILY' AND period_end < %(d)s ORDER BY period_end DESC LIMIT 1)
                    UNION ALL (SELECT period_end, shares_outstanding, float_shares, close_price, market_cap FROM {H}
                        WHERE ticker = %(t)s AND period_type = 'DAILY' AND period_end = %(d)s)
                    UNION ALL (SELECT period_end, shares_outstanding, float_shares, close_price, market_cap FROM {H}
                        WHERE ticker = %(t)s AND period_type = 'DAILY' AND period_end > %(d)s ORDER BY period_end LIMIT 1)""",
                                 {'t': ticker, 'd': ex}).fetchall()
                if len(rows) != 3:
                    continue                                          # the history does not hold the day and both its neighbours
                before, day, after = rows
                k = new / old
                turned = near(before[1] * k, after[1]) and near(day[1], before[1] / k)
                cap = (after[1] * day[3]).to_integral_value()
                out('OUT', 'shares_check', ticker=ticker, ex_date=ex, factor=k, before=before[1], day=day[1], after=after[1], turned=turned,
                    market_cap_was=day[4], market_cap=cap)
                if not turned:
                    held += 1
                    continue
                p = c.execute(f'SELECT close, market_cap, free_float_pct FROM {T} WHERE ticker = %s AND date = %s', (ticker, ex)).fetchone()
                n = c.execute(f'SELECT free_float_pct, free_float_source FROM {T} WHERE ticker = %s AND date = %s', (ticker, after[0])).fetchone()
                if p is None or n is None or not near(p[0], day[3]):
                    out('ERR', 'price_row_differs', ticker=ticker, price=p, close=day[3])
                    held += 1
                    continue
                a = c.execute(f"""UPDATE {H} SET shares_outstanding = %s, float_shares = %s, market_cap = %s
                                  WHERE ticker = %s AND period_type = 'DAILY' AND period_end = %s""",
                              (after[1], after[2], cap, ticker, ex)).rowcount
                b = c.execute(f"""UPDATE {T} SET market_cap = %s, free_float_pct = %s, free_float_source = %s
                                  WHERE ticker = %s AND date = %s""", (cap, n[0], n[1], ticker, ex)).rowcount
                back = c.execute(f'SELECT market_cap, free_float_pct FROM {T} WHERE ticker = %s AND date = %s', (ticker, ex)).fetchone()
                if (a, b) != (1, 1) or back[0] != cap:
                    raise RuntimeError(f'{ticker} {ex}: {a} and {b} rows, read back {back}; rolled back')
                out('OUT', 'shares_corrected', ticker=ticker, ex_date=ex, price_market_cap=back[0], free_float_pct=back[1])
                done += 1
        if DRY:
            c.rollback()
        out('VERDICT', 'shares', corrected=done, held=held, dry_run=DRY)


if __name__ == '__main__':
    try:
        main()
    finally:
        print('JOB_DONE', flush=True)
