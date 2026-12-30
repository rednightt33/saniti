"""Daily candles the source adjusted twice (ERRORS M1502, UD672; the user 2026-12-27: "Perbaiki candle harian", to "perbaiki 17 candle
harian itu dan menambahkan pengecekan hariannya").

TradingView writes a stock's history again after a split, rights issue or bonus share, and can put the action's factor twice on a
session or two before the ex date, price and volume (PUDP 2024-06-28: 200, 100, 200). A candle's volume over the exchange's lots of
the day (IDX_Stock_Flow_Daily, Regular) is one number between two actions, so such a day alone stands a factor away from the
sessions on both sides. Every daily run looks at the stocks whose price files changed, from a little before the first changed year
on (first_day), and at the days still listed; what is found is listed in the daily report until it is right (UPDATE_TABLE.md part C, step 1b).
verification/price_gap_0917/jobs/daily_scale_job.py, the repair, asks a second source as well."""
import datetime as dt
import math

import trade_flow

STEADY = 3e-3       # two sessions side by side on one ratio
OFF = 0.015         # a day further than this from both sides is off
LATE_DAYS = 45      # a day is judged once two sessions after it have their lots: in January the last ones of December still are (ERRORS M1593)
MARGIN_DAYS = 20    # calendar days read before the first date looked at, for the sessions beside it
SQL = f"""
SELECT p.ticker, p.date::text, p.volume::float8 / (100 * (f.buy_lots + f.sell_lots))::float8 AS ratio,
       ((p.open + p.high + p.low + p.close) / 4)::float8 / nullif((f.buy_value + f.sell_value)::float8 / (100 * (f.buy_lots + f.sell_lots))::float8, 0) AS price
  FROM unnest(%(tickers)s::text[], %(since)s::date[]) q(ticker, since)
  JOIN {trade_flow.TABLE} f ON f.ticker = q.ticker AND f.trade_date >= q.since - {MARGIN_DAYS} AND f.market_board = 'Regular'
  JOIN public."Price_Stock_Indonesia_IDX" p ON p.ticker = f.ticker AND p.date = f.trade_date AND p.timeframe = 'Daily' AND p.is_final
 WHERE f.buy_lots + f.sell_lots > 0 AND p.volume > 0 AND p.close > 0
 ORDER BY 1, 2"""


def first_day(year):
    """The first date to look at when a stock's prices of `year` changed."""
    return (dt.date(year, 1, 1) - dt.timedelta(days=LATE_DAYS)).isoformat()


def steady(ratios):
    """The ratio the nearest two sessions side by side agree on; `ratios` nearest first, None when no two do."""
    return next((a for a, b in zip(ratios, ratios[1:]) if abs(a / b - 1) <= STEADY), None)


def twice(rows):
    """[(date, factor)] of one stock's days adjusted twice. `rows`: [(date, volume / lots, price / the exchange's average price)]
    in date order. Only a stretch that carries an action (its ratio is not 1) can carry it twice."""
    out = []
    for i, (date, here, price) in enumerate(rows):
        before = steady([r for _, r, _ in rows[max(0, i - 8):i]][::-1])
        after = steady([r for _, r, _ in rows[i + 1:i + 9]])
        if before is None or after is None or abs(before - 1) <= STEADY or not price:
            continue
        if min(here / before, here / after) > 1 + OFF or max(here / before, here / after) < 1 - OFF:
            # the price must carry the factor as the volume does (their product is then 1); on a day of missing volume the price is
            # right and the product is the factor: the nearer of the two counts
            product, factor = math.log(price * here), math.log(here / before)
            if abs(product) < abs(product - factor):
                out.append((date, round(here / before, 6)))
    return out


def check(run, since):
    """{ticker: the first date to look at} -> [{ticker, date, factor}], newest first. `factor`: what the stored price is multiplied by."""
    if not since:
        return []
    by = {}
    for ticker, *row in run(SQL, {'tickers': list(since), 'since': list(since.values())}):
        by.setdefault(ticker, []).append(tuple(row))
    found = [{'ticker': t, 'date': d, 'factor': f} for t, rows in by.items() for d, f in twice(rows) if d >= since[t]]
    return sorted(sorted(found, key=lambda x: x['ticker']), key=lambda x: x['date'], reverse=True)
