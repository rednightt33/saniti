"""Broker rows of a list of tickers from dev, read-only through pgweb, for the Flow indicators of the pullback research's
fingerprints (the user 2026-12-17: "Kamu juga perlu tarik kayaknya semua indikator yang tersedia di Edge untuk 100 stiker
tersebut untuk semua time frame. Ini seharusnya berguna untuk cari fingerprintnya"). Per ticker: br.json in the layout of
verification/backtest/lookahead/export.sh (IDX_Broker_Summary from 2018, every board and investor type), so the Backtest's
own Flow code reads it. An earlier export of the ticker (SEED_DIR/<T>/br.json) is reused from 2018 and topped up from the
day after its last date. Today's session is left out. Year by year, retried; the call's arguments are never printed (they
hold the credentials). PGWEB_HOST and PGWEB_AUTH come from the environment.
  python3 -I export_broker.py OUTDIR SEED_DIR TICKER..."""
import json, os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

COLS = ['trade_date', 'broker', 'investor_type', 'market_board', 'buy_value', 'sell_value', 'buy_lots', 'sell_lots', 'buy_freq', 'sell_freq']


def query(sql):
    for attempt in range(4):
        r = subprocess.run(['curl', '-sS', '-m', '280', '-u', os.environ['PGWEB_AUTH'], '--data-urlencode', f'query={sql}',
                            f'https://{os.environ["PGWEB_HOST"]}/api/query'], capture_output=True, text=True)
        if r.returncode == 0:
            try:
                d = json.loads(r.stdout)
                if 'rows' in d: return d['rows'] or []
            except ValueError: pass
        time.sleep(10 * (attempt + 1))
    raise RuntimeError(f'query failed after 4 tries (curl exit {r.returncode})')


def rows_between(t, lo, hi):
    """rows of [lo, hi) year by year (the pgweb statement timeout)"""
    out = []
    for y in range(int(lo[:4]), int(hi[:4]) + 1):
        a, b = max(lo, f'{y}-01-01'), min(hi, f'{y + 1}-01-01')
        if a >= b: continue
        out += query(f'SELECT to_char("Date",\'YYYY-MM-DD\'), "Broker", "Investor Type", "Market Board", "Buy Value"::float8, '
                     f'"Sell Value"::float8, "Buy Lots"::float8, "Sell Lots"::float8, buy_freq::float8, sell_freq::float8 '
                     f'FROM "IDX_Broker_Summary" WHERE "Symbol"=\'{t}\' AND "Date" >= \'{a}\' AND "Date" < \'{b}\' ORDER BY 1, 2, 3, 4')
    return out


def one(out, seed, t):
    today, start = date.today().isoformat(), '2018-01-01'
    rows, src = [], 'new'
    sp = f'{seed}/{t}/br.json'
    if os.path.exists(sp):
        rows = [r for r in json.load(open(sp))['rows'] if r[0] >= start]
        if rows: start, src = (date.fromisoformat(rows[-1][0]) + timedelta(days=1)).isoformat(), 'seed'
    rows += rows_between(t, start, today)
    keys = [tuple(r[:4]) for r in rows]
    assert keys == sorted(keys), f'{t}: rows not in order'
    os.makedirs(f'{out}/{t}', exist_ok=True)
    json.dump({'columns': COLS, 'rows': rows}, open(f'{out}/{t}/br.json', 'w'))
    return t, src, len(rows), (rows[0][0], rows[-1][0]) if rows else ('-', '-')


if __name__ == '__main__':
    out, seed, tickers = sys.argv[1], sys.argv[2], sys.argv[3:]
    with ThreadPoolExecutor(4) as ex:
        for t, src, n, (a, b) in ex.map(lambda t: one(out, seed, t), tickers):
            print(t, src, n, a, b, flush=True)
