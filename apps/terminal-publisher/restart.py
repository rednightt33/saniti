"""A stock back after a long suspension (ERRORS M1478, UD670; the user 2026-12-27: "Pasang semua saran", to "setelah jeda lebih dari 60
hari bursa, hitungan mulai dari awal. Angka 5D, 20D, rata-rata, dan pola kosong sampai harinya cukup; 1D tetap").

The stored figures (Feature 01, 04, 06) count a stock's own trading days (UD615 B), so WSKT's first "5D" after 3.5 years was the first
week of May 2023. The pages' files leave such a figure empty while the stock has fewer days than the figure counts since it came
back. The tables keep what they hold. apps/edge-bff/screener/src/core/restart.ts is the same rule for the Screener and Pattern Scan;
its test holds the two numbers equal."""
GAP = 60            # more market days than this without a day of the stock: its windows start again
HORIZON = 252       # the days since then after which nothing is left empty: the longest window a figure counts (a year)
RULE = [GAP, HORIZON]
PRICE = 'public."Price_Stock_Indonesia_IDX"'

# (ticker, date) of every day of a stock from its newest return on, for the stocks that have fewer than HORIZON of them. The market's
# days are the index's; three horizons back, so that a stock that trades seldom is found too. One pass over that window: the
# calendar is asked only for a step of more calendar days than GAP market days can take (seven for five)
SQL = f"""WITH cal AS (
    SELECT date FROM {PRICE} WHERE ticker = (SELECT e.ticker FROM public."Feature_Index_Entity" AS e WHERE e.entity_kind = 'MARKET') AND timeframe = 'Daily' AND is_final AND date <= %(day)s),
 lo AS (SELECT coalesce((SELECT date FROM cal ORDER BY date DESC OFFSET {3 * HORIZON} LIMIT 1), '-infinity'::date) AS date),
 own AS MATERIALIZED (
    SELECT ticker, date, lag(date) OVER (PARTITION BY ticker ORDER BY date) AS before FROM {PRICE}
    WHERE timeframe = 'Daily' AND is_final AND date >= (SELECT date FROM lo) AND date <= %(day)s
      AND ticker IN (SELECT "Ticker" FROM public."IDX_Stock_Universe" WHERE "Security Type" = 'stock')),
 step AS (
    SELECT ticker, date, coalesce(before, (SELECT max(q.date) FROM {PRICE} q WHERE q.ticker = own.ticker AND q.timeframe = 'Daily'
                                             AND q.is_final AND q.date < own.date)) AS before
    FROM own WHERE before IS NULL OR date - before > {GAP * 7 // 5}),
 back AS (
    SELECT ticker, max(date) AS date FROM step
    WHERE (SELECT count(*) FROM cal WHERE cal.date > step.before AND cal.date < step.date) > {GAP} AND before IS NOT NULL GROUP BY ticker)
SELECT ticker, date::text FROM (
    SELECT o.ticker, o.date, count(*) OVER (PARTITION BY o.ticker) AS days FROM own o JOIN back b ON b.ticker = o.ticker AND o.date >= b.date) x
WHERE days < {HORIZON} ORDER BY 1, 2"""


class Restarts:
    """The days since each returning stock came back, and which figures it cannot have yet."""

    def __init__(self, rows=()):
        self.days = {}
        for ticker, date in rows:
            self.days.setdefault(ticker, []).append(date)

    def short(self, ticker, date, days):
        """Whether a figure over `days` days of `ticker` on `date` would reach over its suspension. False on a day before it came
        back, and for every stock that was never away that long."""
        own = self.days.get(ticker)
        return bool(own) and own[0] <= date and sum(1 for d in own if d <= date) < days

    def keep(self, ticker, date, days, value):
        """The figure, or None where it would reach over the suspension."""
        return None if value is None or (date and self.short(ticker, date, days)) else value


    def row(self, date, row, needs):
        """A row (ticker, values...) with each value kept or empty; needs: the days each value counts (0: always kept)."""
        if row[0] not in self.days:
            return row
        return (row[0], *(v if not n else self.keep(row[0], date, n, v) for v, n in zip(row[1:], needs, strict=True)))


def read(run, day):
    """Restarts as of `day`; run(sql, params) -> rows."""
    return Restarts(run(SQL, {'day': day}))
