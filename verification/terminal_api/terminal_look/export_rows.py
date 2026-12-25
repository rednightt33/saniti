"""The rows the look checks read (px_<T>, px_IHSG, bk_<T>, brokers, ix_<T>_<tf>), exported read-only through pgweb.

The checks of this folder need a folder of exported rows ("real rows stay out of Git", serve.mjs); until 2026-12-25 every
session wrote its own export. This one asks the publisher's own statements (apps/terminal-publisher/publisher.py PRICE_SQL,
broker_sql, INTRADAY_SQL, BROKERS_SQL), so the files have the form the stand-in serves.

    PGWEB_URL=https://<pgweb host> PGWEB_AUTH_USER=... PGWEB_AUTH_PASS=... \
        python3 verification/terminal_api/terminal_look/export_rows.py <out folder> [TICKER] [--broker-from YYYY-MM-DD]

It only reads (pgweb's role is read-only). The files hold market data: keep the folder out of the repository.
"""
import base64
import json
import os
import sys
import urllib.parse
import urllib.request

TIMEFRAMES = ('5m', '15m', '1h', '4h')


def query(sql):
    url = os.environ['PGWEB_URL'].rstrip('/') + '/api/query'
    auth = base64.b64encode(f"{os.environ['PGWEB_AUTH_USER']}:{os.environ['PGWEB_AUTH_PASS']}".encode()).decode()
    req = urllib.request.Request(url, data=urllib.parse.urlencode({'query': sql}).encode(), headers={'Authorization': 'Basic ' + auth})
    with urllib.request.urlopen(req, timeout=110) as r:
        doc = json.load(r)
    if doc.get('error'):
        raise SystemExit(f"{doc['error']}: {sql[:120]}")
    return doc.get('rows') or []


def lit(text):
    if not all(c.isalnum() or c in '-_' for c in text):
        raise SystemExit(f'not a ticker or a date: {text!r}')
    return "'" + text + "'"


def main(argv):
    if len(argv) < 2:
        raise SystemExit(__doc__)
    out, rest = argv[1], argv[2:]
    since = '2024-01-01'
    if '--broker-from' in rest:
        k = rest.index('--broker-from'); since = rest[k + 1]; del rest[k:k + 2]
    ticker = rest[0] if rest else 'BBRI'
    os.makedirs(out, exist_ok=True)

    def put(name, rows):
        with open(os.path.join(out, name), 'w') as f:
            json.dump({'rows': rows}, f, separators=(',', ':'))
        print(name, len(rows), 'rows')

    num = lambda r, cols: [float(v) if k in cols and v is not None else v for k, v in enumerate(r)]
    for t in (ticker, 'IHSG'):
        rows = query('SELECT date::text, open::float8, high::float8, low::float8, close::float8, volume::float8 '
                     'FROM public."Price_Stock_Indonesia_IDX" '
                     f"WHERE ticker = {lit(t)} AND timeframe = 'Daily' AND is_final ORDER BY date")
        put(f'px_{t}.json', [num(r, (1, 2, 3, 4, 5)) for r in rows])
    bk, year = [], int(since[:4])
    while True:                                                 # a year a statement: pgweb ends a long one
        rows = query('SELECT trade_date::text, broker, investor_type, market_board, buy_value::float8, sell_value::float8, '
                     'buy_lots::float8, sell_lots::float8, source_balance_gap, buy_freq, sell_freq '
                     'FROM public."Feature_05_Foreign_Domestic_Broker_Detail" '
                     f"WHERE ticker = {lit(ticker)} AND trade_date BETWEEN {lit(max(since, f'{year}-01-01'))} AND {lit(f'{year}-12-31')} "
                     'ORDER BY trade_date, broker, investor_type, market_board')
        if not rows and year > int(since[:4]) + 1:
            break
        bk += [num(r, (4, 5, 6, 7)) for r in rows]
        year += 1
        if year > 2100:
            break
    put(f'bk_{ticker}.json', bk)
    with open(os.path.join(out, 'brokers.json'), 'w') as f:
        rows = query('SELECT broker_code, broker_name, broker_classification FROM public."IDX_Broker_Profile" ORDER BY 1')
        json.dump(rows, f, separators=(',', ':'))
        print('brokers.json', len(rows), 'rows')
    for t in (ticker, 'IHSG'):
        for tf in TIMEFRAMES:
            rows = query('SELECT extract(epoch FROM bar_time)::bigint, open::float8, high::float8, low::float8, close::float8, volume::float8 '
                         f"FROM public.price_stock_idx_intraday WHERE ticker = {lit(t)} AND timeframe = {lit(tf)} ORDER BY bar_time")
            if rows:
                put(f'ix_{t}_{tf}.json', [[int(r[0])] + [float(v) if v is not None else None for v in r[1:]] for r in rows])


if __name__ == '__main__':
    main(sys.argv)
