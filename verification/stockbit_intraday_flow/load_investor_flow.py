"""EXEC-STOCKBIT-FLOW F5: the pulled foreign flow (pull_investor_flow.py: one <date>.csv.gz a date) into the split columns of
public."IDX_Stock_Flow_Daily" (migration 20261227_110). Domestic is computed by the table. Idempotent: a row is written only
when its split is new or differs; the total's columns and ingestion_time are never touched.

  DATABASE_URL=... python3 load_investor_flow.py FOREIGN_DIR [--apply]        (without --apply nothing is written)

A date is written whole in one transaction or not at all. Refused: a file whose codes are not exactly the table's codes of
that date, a code twice, another date inside, a figure below 0, not whole or above the total's side (the table's CHECK too).
The files are market data and stay outside Git (a copy: backup_investor_flow.py restore DIR)."""
import csv, gzip, io, os, sys
from pathlib import Path

SIDES = {'foreign_buy': 'flow_buy', 'foreign_sell': 'flow_sell', 'foreign_passive_buy': 'passive_buy', 'foreign_passive_sell': 'passive_sell'}
UNITS = {'value': ('value', 'numeric'), 'lots': ('lot', 'numeric'), 'freq': ('frequency', 'bigint')}
COLS = {f'{s}_{u}': (f'foreign_{src}_{f}', t) for s, src in SIDES.items() for u, (f, t) in UNITS.items()}   # table column -> file column, type
BOUND = {c: ('sell_' if c.startswith(('foreign_sell', 'foreign_passive_buy')) else 'buy_') + c.rsplit('_', 1)[1] for c in COLS}
T = 'public."IDX_Stock_Flow_Daily"'


def rows_of(path):
    out = {}
    with gzip.open(path, 'rt', newline='') as f:
        for r in csv.DictReader(f):
            code, v = r['code'].strip().upper(), [float(r[src]) for src, _ in COLS.values()]
            if not code or code in out or r['date'] != path.name[:10] or min(v) < 0 or any(x != int(x) for x in v):
                raise SystemExit(f'{path.name}: {code or "no code"}: twice, another date, below 0 or not whole')
            out[code] = [code, *map(int, v)]
    return list(out.values())


def main(argv):
    folder, apply = Path(argv[1]), '--apply' in argv
    files = sorted(folder.glob('*.csv.gz'))
    if not files:
        raise SystemExit(f'no file in {folder}')
    import psycopg
    n = {'written': 0, 'same': 0}
    names = ', '.join(COLS)
    differs = f"({', '.join('t.' + c for c in COLS)}) IS DISTINCT FROM ({', '.join('i.' + c for c in COLS)})"
    with psycopg.connect(os.environ['DATABASE_URL'], application_name='load_investor_flow') as conn:
        conn.execute("SET statement_timeout = '2min'"); conn.execute("SET lock_timeout = '20s'")
        conn.execute(f"CREATE TEMP TABLE split_in (ticker text PRIMARY KEY, {', '.join(f'{c} {t}' for c, (_, t) in COLS.items())}) ON COMMIT DELETE ROWS")
        conn.commit()
        for k, path in enumerate(files, 1):
            day, rows, buf = path.name[:10], rows_of(path), io.StringIO()
            csv.writer(buf).writerows(rows)
            with conn.cursor() as cur:
                with cur.copy('COPY split_in FROM STDIN (FORMAT csv)') as cp:
                    cp.write(buf.getvalue())
                only, above, new = cur.execute(
                    f"""SELECT count(*) FILTER (WHERE t.ticker IS NULL OR i.ticker IS NULL),
                               count(*) FILTER (WHERE {' OR '.join(f'i.{c} > t.{b}' for c, b in BOUND.items())}),
                               count(*) FILTER (WHERE t.ticker IS NOT NULL AND i.ticker IS NOT NULL AND {differs})
                        FROM split_in i FULL JOIN (SELECT * FROM {T} WHERE trade_date = %s AND market_board = 'Regular') t USING (ticker)""", (day,)).fetchone()
                if only or above:
                    raise SystemExit(f'{day}: {only} codes on one side only, {above} above the total: nothing of this date written')
                if apply and new:
                    done = cur.execute(
                        f"""UPDATE {T} t SET ({names}, investor_ingested_at) = ({', '.join('i.' + c for c in COLS)}, statement_timestamp())
                            FROM split_in i WHERE t.trade_date = %s AND t.market_board = 'Regular' AND t.ticker = i.ticker AND {differs}""", (day,)).rowcount
                    left = cur.execute(f"""SELECT count(*) FROM split_in i JOIN {T} t ON t.ticker = i.ticker AND t.trade_date = %s
                                           AND t.market_board = 'Regular' WHERE {differs}""", (day,)).fetchone()[0]
                    if done != new or left:
                        raise SystemExit(f'{day}: {done} of {new} written, {left} differ after it: rolled back')
            conn.commit()
            n['written'] += new; n['same'] += len(rows) - new
            if k % 50 == 0 or k == len(files):
                print(f'{k} of {len(files)} files ({day}): {"written" if apply else "to write"} {n["written"]}, same {n["same"]}', flush=True)
        got = conn.execute(f"""SELECT count(*), count(DISTINCT trade_date), min(trade_date)::text, max(trade_date)::text,
            sum(foreign_buy_value)::text, sum(foreign_sell_value)::text, sum(foreign_passive_buy_value)::text, sum(foreign_passive_sell_value)::text,
            sum(domestic_buy_value)::text, sum(domestic_sell_value)::text, sum(domestic_passive_buy_value)::text, sum(domestic_passive_sell_value)::text,
            min(least(domestic_buy_value, domestic_sell_value, domestic_passive_buy_value, domestic_passive_sell_value))::text
            FROM {T} WHERE investor_ingested_at IS NOT NULL""").fetchone()
        outside = conn.execute(f'SELECT count(*) FROM {T} WHERE investor_ingested_at IS NULL AND domestic_buy_value IS NOT NULL').fetchone()[0]
    print('LOADED' if apply else 'CHECK ONLY (nothing written)', {'files': len(files), **n, 'split_rows': got[0], 'dates': got[1], 'first': got[2],
          'last': got[3], 'foreign buy sell passive_buy passive_sell': got[4:8], 'domestic': got[8:12], 'lowest_domestic': got[12], 'unread_with_a_figure': outside}, flush=True)


if __name__ == '__main__':
    main(sys.argv)
