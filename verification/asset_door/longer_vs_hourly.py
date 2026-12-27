"""Read-only (UD963): every whole 4-hour and daily candle of Postgres-Assets against the 1-hour candles it holds, where the hours come from the exchange's own archive.

Run from the repository root:
  RUN_JOB_EXTRA_VARS='ASSET_DB_URL=${{asset-publisher.DATABASE_URL}}' scripts/onboarding/run_job.sh verification/asset_door/longer_vs_hourly.py <params.json> <log>
params: {"more_than": 0.001} the relative difference of a price that counts. Prints ALL lines (per asset and timeframe) and DAY lines (each candle)."""
import json
import os

import psycopg

SQL = """
WITH own AS (SELECT DISTINCT ON (asset_key, venue_key) asset_key, venue_key, last_bar FROM asset_load_log
             WHERE mode = 'archive' AND timeframe = '1h' AND status = 'SUCCESS' ORDER BY asset_key, venue_key, last_bar DESC),
h AS (SELECT p.asset_key, p.venue_key, to_timestamp(floor(extract(epoch FROM p.bar_time) / %(step)s) * %(step)s) AS t, count(*) AS n, (array_agg(p.open ORDER BY p.bar_time))[1] AS o,
             max(p.high) AS h, min(p.low) AS l, (array_agg(p.close ORDER BY p.bar_time DESC))[1] AS c, sum(p.volume) AS v
      FROM asset_price p JOIN own USING (asset_key, venue_key) WHERE p.timeframe = '1h' AND p.bar_time <= own.last_bar GROUP BY 1, 2, 3)
SELECT c.asset_id, h.t, d.open, d.high, d.low, d.close, d.volume, h.o, h.h, h.l, h.c, h.v
FROM h JOIN asset_price d ON d.asset_key = h.asset_key AND d.venue_key = h.venue_key AND d.timeframe = %(tf)s AND d.bar_time = h.t JOIN asset_catalog c ON c.asset_key = h.asset_key
WHERE h.n = %(step)s / 3600 ORDER BY 1, 2"""


def main():
    more = json.load(open('params.json'))['more_than']
    with psycopg.connect(os.environ['ASSET_DB_URL'], autocommit=True, options='-c default_transaction_read_only=on') as conn:
        conn.execute("SET work_mem = '64MB'")
        print('OUT archive', conn.execute("SELECT count(DISTINCT asset_key), min(first_bar), max(last_bar) FROM asset_load_log WHERE mode = 'archive' AND timeframe = '1h' AND status = 'SUCCESS'").fetchone())
        for tf, step in (('4h', 14400), ('1D', 86400)):
            seen, bad = {}, {}
            for a, t, *x in conn.execute(SQL, {'tf': tf, 'step': step}):
                seen[a] = seen.get(a, 0) + 1
                d, h = x[:5], x[5:]
                off = max(abs(p / q - 1) if q else 0 for p, q in zip(d[:4], h[:4]))
                if off > more:
                    bad.setdefault(a, []).append((t, off, d, h))
            print('OUT', tf, 'assets', len(seen), 'candles', sum(seen.values()), 'assets that differ', len(bad), 'candles', sum(map(len, bad.values())))
            for a, rows in sorted(bad.items(), key=lambda kv: -len(kv[1])):
                years = {}
                for t, *_ in rows:
                    years[t.year] = years.get(t.year, 0) + 1
                print('ALL', tf, a, 'of', seen[a], 'differ', len(rows), 'worst %.2f%%' % (100 * max(r[1] for r in rows)), json.dumps(years))
                for t, off, d, h in rows[:20]:
                    print('DAY', tf, a, t.strftime('%Y-%m-%d %H:%M'), '%.2f%%' % (100 * off), *('%s=%.8g/%.8g' % (k, p, q) for k, p, q in zip('ohlcv', d, h) if p is not None and q and abs(p / q - 1) > 1e-6))
    print('VERDICT read')


if __name__ == '__main__':
    main()
