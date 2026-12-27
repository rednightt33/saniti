"""EXEC-STOCKBIT-FLOW F3: the pulled full-day files (pull_full_day.py: one <date>.csv.gz a date) into
public."IDX_Stock_Flow_Daily" (migration 20261224_100). Idempotent: a row is written only when it is new or differs.

  DATABASE_URL=... python3 load_full_day.py FULL_DAY_DIR [--from 2023-09-01] [--to 2026-12-23] [--apply]

Without --apply nothing is written: the script reads the files and the table and prints what a load would change.
A run on the dev database is a large update only by its row count (about 0.9 million small rows, minutes) and needs the
user's go (EXEC-STOCKBIT-FLOW, UD591). The files are market data and stay outside Git.

Rules (the migration's header): every code of a file is stored as it is; a side without a trade is 0 (value, lots) and its
count 0; a count the file leaves empty beside a traded side is NULL. A file whose totals cannot be read stops the load."""
import csv
import gzip
import io
import os
import sys
from pathlib import Path

COLUMNS = ('trade_date', 'ticker', 'buy_value', 'sell_value', 'buy_lots', 'sell_lots', 'buy_freq', 'sell_freq')


def num(v):
    return 0 if v in ('', None) else int(float(v))


def count(v, value):
    """A trade count: 0 for a side without a trade, NULL when the file has none beside a traded side."""
    return (None if value else 0) if v in ('', None) else int(float(v))


def rows_of(path):
    """-> [(date, code, buy_value, sell_value, buy_lots, sell_lots, buy_freq, sell_freq)] of one file, by code."""
    out = {}
    with gzip.open(path, 'rt', newline='') as f:
        for r in csv.DictReader(f):
            code = (r['code'] or '').strip().upper()
            if not code:
                raise SystemExit(f'{path.name}: a row without a code')
            bv, sv = num(r['buy_value']), num(r['sell_value'])
            row = (r['date'], code, bv, sv, num(r['buy_lot']), num(r['sell_lot']), count(r['buy_frequency'], bv), count(r['sell_frequency'], sv))
            if code in out:
                raise SystemExit(f'{path.name}: {code} twice')
            if row[0] != path.name[:10] or min(row[2:6]) < 0:
                raise SystemExit(f'{path.name}: {code} has another date or a negative figure')
            out[code] = row
    return [out[k] for k in sorted(out)]


def main(argv):
    if len(argv) < 2:
        raise SystemExit(__doc__)
    folder, apply = Path(argv[1]), '--apply' in argv
    lo = argv[argv.index('--from') + 1] if '--from' in argv else '0000'
    hi = argv[argv.index('--to') + 1] if '--to' in argv else '9999'
    files = sorted(p for p in folder.glob('*.csv.gz') if lo <= p.name[:10] <= hi)
    if not files:
        raise SystemExit(f'no file of {lo}..{hi} in {folder}')
    import psycopg
    new = changed = same = 0
    with psycopg.connect(os.environ['DATABASE_URL'], application_name='load_full_day', autocommit=False) as conn:
        conn.execute("SET statement_timeout = '5min'")
        conn.execute('CREATE TEMP TABLE flow_in (trade_date date, ticker text, buy_value numeric, sell_value numeric, buy_lots numeric, '
                     'sell_lots numeric, buy_freq bigint, sell_freq bigint) ON COMMIT DELETE ROWS')
        for n, path in enumerate(files, 1):
            rows = rows_of(path)
            buf = io.StringIO()
            csv.writer(buf).writerows([['' if v is None else v for v in r] for r in rows])
            with conn.cursor() as cur:
                with cur.copy('COPY flow_in FROM STDIN (FORMAT csv, NULL \'\')') as cp:
                    cp.write(buf.getvalue())
                a, b, c = cur.execute(
                    'SELECT count(*) FILTER (WHERE t.ticker IS NULL), '
                    'count(*) FILTER (WHERE t.ticker IS NOT NULL AND (t.buy_value, t.sell_value, t.buy_lots, t.sell_lots, t.buy_freq, t.sell_freq) '
                    'IS DISTINCT FROM (i.buy_value, i.sell_value, i.buy_lots, i.sell_lots, i.buy_freq, i.sell_freq)), count(*) '
                    'FROM flow_in i LEFT JOIN public."IDX_Stock_Flow_Daily" t ON t.ticker = i.ticker AND t.trade_date = i.trade_date '
                    "AND t.market_board = 'Regular'").fetchone()
                new, changed, same = new + a, changed + b, same + c - a - b
                if apply and (a or b):
                    cur.execute(
                        'INSERT INTO public."IDX_Stock_Flow_Daily" AS t (trade_date, ticker, market_board, buy_value, sell_value, buy_lots, '
                        "sell_lots, buy_freq, sell_freq, source_fetched_at) SELECT trade_date, ticker, 'Regular', buy_value, sell_value, "
                        'buy_lots, sell_lots, buy_freq, sell_freq, %s FROM flow_in '
                        'ON CONFLICT (ticker, trade_date, market_board) DO UPDATE SET buy_value = excluded.buy_value, sell_value = excluded.sell_value, '
                        'buy_lots = excluded.buy_lots, sell_lots = excluded.sell_lots, buy_freq = excluded.buy_freq, sell_freq = excluded.sell_freq, '
                        'source_fetched_at = excluded.source_fetched_at, ingestion_time = statement_timestamp() '
                        'WHERE (t.buy_value, t.sell_value, t.buy_lots, t.sell_lots, t.buy_freq, t.sell_freq) IS DISTINCT FROM '
                        '(excluded.buy_value, excluded.sell_value, excluded.buy_lots, excluded.sell_lots, excluded.buy_freq, excluded.sell_freq)',
                        (__import__('datetime').datetime.fromtimestamp(path.stat().st_mtime, __import__('datetime').timezone.utc),))
            conn.commit()
            if n % 100 == 0 or n == len(files):
                print(f'{n} of {len(files)} files ({path.name[:10]}): new {new}, changed {changed}, same {same}', flush=True)
        got = conn.execute('SELECT count(*), min(trade_date)::text, max(trade_date)::text, count(DISTINCT trade_date), sum(buy_value + sell_value)::text '
                           'FROM public."IDX_Stock_Flow_Daily"').fetchone()
    print(('LOADED' if apply else 'CHECK ONLY (nothing written)'), {'files': len(files), 'new': new, 'changed': changed, 'same': same,
          'table_rows': got[0], 'first': got[1], 'last': got[2], 'dates': got[3], 'value_sum': got[4]})


if __name__ == '__main__':
    main(sys.argv)
