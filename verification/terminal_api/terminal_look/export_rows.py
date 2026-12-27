#!/usr/bin/env python3
"""The rows look_check11.mjs (and the checks beside it) read, exported read-only (EXEC-CHART-PATTERNS CP201, the user
2026-12-25: "ok boleh"; until then each session made them by hand and nothing said what the columns were).

  python3 verification/terminal_api/terminal_look/export_rows.py OUT [--ticker BBRI] [--years 3]
  node verification/terminal_api/terminal_look/look_check11.mjs SHOTS OUT

The rows are market data: OUT stays out of Git (the script refuses a folder Git would track). Every query is the
publisher's own (apps/terminal-publisher/publisher.py, read from there, never a copy), run through the read-only pgweb
service (verification/terminal_api/pgq.py); a column added there comes with it. Files, each {"rows": [...]} unless said:
  px_<TICKER>.json, px_IHSG.json   PRICE_SQL: date, open, high, low, close, volume (every day the table holds)
  bk_<TICKER>.json                 BROKER_SQL of the last --years: date, broker, investor type, board, buy value, sell
                                   value, buy lots, sell lots, source_balance_gap (the "gap" of the published file: the
                                   day's total buy differs from its total sell), buy_freq, sell_freq
  ix_<TICKER>_<tf>.json            INTRADAY_SQL for 5m, 15m, 1h, 4h: bar time (UTC seconds), open, high, low, close, volume
  brokers.json                     a plain list of [code, name, classification] from BROKERS_SQL"""
import argparse
import datetime as dt
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve()
ROOT = HERE.parents[3]
sys.path[:0] = [str(HERE.parents[1]), str(ROOT / 'apps/terminal-publisher')]
import pgq  # noqa: E402
import publisher  # noqa: E402

INTRADAY = ('5m', '15m', '1h', '4h')


def run(sql, *args):
    """the publisher's query with its values written in: only this script's own ticker, timeframe and dates"""
    for a in args:
        if not isinstance(a, str) or not a.replace('-', '').replace(':', '').replace(' ', '').replace('+', '').isalnum():
            raise SystemExit(f'export_rows: {a!r} is no plain value')
        sql = sql.replace('%s', f"'{a}'", 1)
    r = pgq.q(sql)
    if 'error' in r:
        raise SystemExit('export_rows: ' + r['error'][:400])
    return r['rows'] or []


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('out', type=Path)
    ap.add_argument('--ticker', default='BBRI')
    ap.add_argument('--years', type=int, default=3)
    a = ap.parse_args()
    out = a.out.resolve()
    if ROOT in out.parents and subprocess.run(['git', 'check-ignore', '-q', str(out / 'x.json')], cwd=ROOT).returncode != 0:
        raise SystemExit(f'export_rows: {out} is a folder Git tracks: the rows are market data, give one outside it')
    out.mkdir(parents=True, exist_ok=True)

    def save(name, doc):
        (out / name).write_text(json.dumps(doc))
        n = len(doc['rows']) if isinstance(doc, dict) else len(doc)
        if not n:
            raise SystemExit(f'export_rows: {name} is empty')
        print(f'{name}: {n} rows', flush=True)

    today = dt.date.today()
    for t in dict.fromkeys((a.ticker, 'IHSG')):
        save(f'px_{t}.json', {'rows': run(publisher.PRICE_SQL, t, '2000-01-01', today.isoformat())})
    # by quarter: a broker year of a large stock is tens of thousands of rows
    rows, start = [], today - dt.timedelta(days=365 * a.years)
    while start <= today:
        end = min(today, start + dt.timedelta(days=91))
        rows += run(publisher.BROKER_SQL, a.ticker, start.isoformat(), end.isoformat())
        start = end + dt.timedelta(days=1)
    save(f'bk_{a.ticker}.json', {'rows': rows})
    for tf in INTRADAY:
        save(f'ix_{a.ticker}_{tf}.json', {'rows': run(publisher.INTRADAY_SQL, a.ticker, tf, '2000-01-01', (today + dt.timedelta(days=1)).isoformat())})
    save('brokers.json', [[r[0], r[1], r[3]] for r in run(publisher.BROKERS_SQL)])


if __name__ == '__main__':
    main()
