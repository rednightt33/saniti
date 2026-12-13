"""Read-only anomaly report of broker-summary dates (EXEC-STOCKBIT-ACTIVITY; the user 2026-12-13: "to ensure data yang
aneh terhighlight, karena ini akan hubungan langsung dengan front end").

  python3 anomaly_report.py 2026-11-10 2026-12-11      every stored date in the range (inclusive)

Per date, against the 20 stored dates before the range (the date-quality rule: 5 x MAD, at least 10%) and the price table:
  quality      broker_summary_date_quality status and remark (the loader's own trigger)
  counts       rows, brokers, four-letter symbols against the history
  balance      four-letter symbols whose buy value differs from their sell value (Regular)
  volume       four-letter symbols whose Regular buy lots x 100 differ from the price-table volume by more than 0.1%
  coverage     symbols with a price volume > 0 and no broker row; symbols with broker rows and no price row
  average      Regular rows whose average buy or sell price lies outside the day's low-high range by more than 2%
  freq         rows with a value and no frequency, or a frequency and no value
Prints one JSON line per date and a summary with the dates and symbols to look at; writes nothing.
"""
from __future__ import annotations

import json
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'terminal_api'))
import pgq  # noqa: E402

F4 = "~ '^[A-Z]{4}$'"


def q(sql):
    r = pgq.q(sql)
    if 'rows' not in r:
        raise SystemExit(f'query failed: {r.get("error")}')
    return r['rows']


def band(value, hist):
    med = statistics.median(hist)
    mad = statistics.median([abs(h - med) for h in hist])
    allowed = max(5 * mad, 0.10 * med)
    return {'value': value, 'median_20': med, 'allowed': round(allowed, 1), 'ok': abs(value - med) <= allowed}


def report(first, last):
    days = [str(r[0])[:10] for r in q(f'''SELECT DISTINCT "Date" FROM public."IDX_Broker_Summary" WHERE "Date" BETWEEN '{first}' AND '{last}' ORDER BY 1''')]
    hist = q(f'''SELECT "Date", count(*), count(DISTINCT "Broker"), count(DISTINCT "Symbol") FILTER (WHERE "Symbol" {F4})
                 FROM public."IDX_Broker_Summary" WHERE "Date" < '{first}' AND "Date" >= '{first}'::date - 60 GROUP BY 1 ORDER BY 1 DESC LIMIT 20''')
    flagged = []
    for d in days:
        quality = q(f'''SELECT status, remark FROM public.broker_summary_date_quality WHERE trade_date = '{d}' ''')
        c = q(f'''SELECT count(*), count(DISTINCT "Broker"), count(DISTINCT "Symbol") FILTER (WHERE "Symbol" {F4})
                  FROM public."IDX_Broker_Summary" WHERE "Date" = '{d}' ''')[0]
        counts = {'rows': band(c[0], [h[1] for h in hist]), 'brokers': band(c[1], [h[2] for h in hist]),
                  'symbols': band(c[2], [h[3] for h in hist])}
        balance = q(f'''SELECT "Symbol", sum("Buy Value"), sum("Sell Value") FROM public."IDX_Broker_Summary"
                        WHERE "Date" = '{d}' AND "Market Board" = 'Regular' AND "Symbol" {F4}
                        GROUP BY 1 HAVING sum("Buy Value") <> sum("Sell Value") ORDER BY abs(sum("Buy Value") - sum("Sell Value")) DESC LIMIT 10''')
        volume = q(f'''WITH b AS (SELECT "Symbol" s, sum("Buy Lots") * 100 lots FROM public."IDX_Broker_Summary"
                         WHERE "Date" = '{d}' AND "Market Board" = 'Regular' AND "Symbol" {F4} GROUP BY 1),
                       p AS (SELECT ticker s, volume FROM public."Price_Stock_Indonesia_IDX" WHERE date = '{d}'
                         AND lower(timeframe) IN ('daily','1d','d') AND volume > 0)
                       SELECT p.s, round(b.lots), round(p.volume) FROM p JOIN b USING (s)
                       WHERE abs(b.lots - p.volume) > 0.001 * p.volume ORDER BY abs(b.lots - p.volume) / p.volume DESC LIMIT 10''')
        no_broker = [r[0] for r in q(f'''SELECT ticker FROM public."Price_Stock_Indonesia_IDX" p WHERE date = '{d}'
                       AND lower(timeframe) IN ('daily','1d','d') AND volume > 0 AND ticker {F4}
                       AND NOT EXISTS (SELECT 1 FROM public."IDX_Broker_Summary" b WHERE b."Date" = '{d}' AND b."Symbol" = p.ticker)
                       ORDER BY 1 LIMIT 20''')]
        no_price = [r[0] for r in q(f'''SELECT DISTINCT "Symbol" FROM public."IDX_Broker_Summary" b WHERE "Date" = '{d}' AND "Symbol" {F4}
                       AND NOT EXISTS (SELECT 1 FROM public."Price_Stock_Indonesia_IDX" p WHERE p.date = '{d}' AND p.ticker = b."Symbol")
                       ORDER BY 1 LIMIT 20''')]
        average = q(f'''SELECT b."Symbol", count(*) FROM public."IDX_Broker_Summary" b JOIN public."Price_Stock_Indonesia_IDX" p
                        ON p.date = b."Date" AND p.ticker = b."Symbol" AND lower(p.timeframe) IN ('daily','1d','d')
                        WHERE b."Date" = '{d}' AND b."Market Board" = 'Regular' AND p.low > 0
                          AND ((b."Avg Buy" IS NOT NULL AND b."Buy Value" > 0 AND (b."Avg Buy" < p.low * 0.98 OR b."Avg Buy" > p.high * 1.02))
                            OR (b."Avg Sell" IS NOT NULL AND b."Sell Value" > 0 AND (b."Avg Sell" < p.low * 0.98 OR b."Avg Sell" > p.high * 1.02)))
                        GROUP BY 1 ORDER BY 2 DESC LIMIT 10''')
        freq = q(f'''SELECT count(*) FROM public."IDX_Broker_Summary" WHERE "Date" = '{d}' AND
                     (("Buy Value" > 0 AND coalesce(buy_freq, 0) = 0) OR ("Buy Value" = 0 AND coalesce(buy_freq, 0) > 0) OR
                      ("Sell Value" > 0 AND coalesce(sell_freq, 0) = 0) OR ("Sell Value" = 0 AND coalesce(sell_freq, 0) > 0))''')[0][0]
        out = {'date': d, 'quality': quality[0] if quality else None, 'counts': counts,
               'balance': [[s, str(b), str(v)] for s, b, v in balance], 'volume': [[s, str(b), str(v)] for s, b, v in volume],
               'price_without_broker': no_broker, 'broker_without_price': no_price,
               'average_outside_low_high': [[s, n] for s, n in average], 'value_freq_mismatch_rows': freq}
        why = [k for k, v in counts.items() if not v['ok']]
        why += [k for k in ('balance', 'volume', 'price_without_broker', 'broker_without_price', 'average_outside_low_high') if out[k]]
        if freq:
            why.append('value_freq_mismatch_rows')
        if quality and quality[0][0] != 'COMPLETE':
            why.append('quality_' + str(quality[0][0]))
        out['look_at'] = why
        print(json.dumps(out, default=str), flush=True)
        if why:
            flagged.append((d, why))
    print(json.dumps({'summary': {'dates': len(days), 'flagged': flagged}}))


if __name__ == '__main__':
    report(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else sys.argv[1])
