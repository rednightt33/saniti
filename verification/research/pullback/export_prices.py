"""Prices of a list of tickers from dev, read-only through pgweb (the user 2026-12-17: "Untuk seluruh saham pilihan, kita
bisa go with IDX 100 ... Silakan kamu tarik dulu harga-harganya"; no index is named IDX100 in Stock_List, KOMPAS100,
INDEX:555, has the 100 members). Per ticker: d1.json (Price_Stock_Indonesia_IDX, timeframe Daily, from 2018), i_4h.json
(from 2020) and i_1h.json (from 2023) from price_stock_idx_intraday, the key the bar's open time in WIB. Today's session
is left out (its bars may be incomplete). Year by year, retried; the call's arguments are never printed (they hold the
credentials). PGWEB_HOST and PGWEB_AUTH come from the environment.
  python3 -I export_prices.py OUTDIR TICKER..."""
import json, os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from datetime import date


def query(sql):
    for attempt in range(4):
        r = subprocess.run(['curl', '-sS', '-m', '280', '-u', os.environ['PGWEB_AUTH'], '--data-urlencode', f'query={sql}',
                            f'https://{os.environ["PGWEB_HOST"]}/api/query'], capture_output=True, text=True)
        if r.returncode == 0:
            try:
                d = json.loads(r.stdout)
                if 'rows' in d: return d['rows'] or []
            except ValueError: pass
        time.sleep(5 * (attempt + 1))
    raise RuntimeError(f'query failed after 4 tries (curl exit {r.returncode})')


def one(out, t):
    os.makedirs(f'{out}/{t}', exist_ok=True); today = date.today().isoformat(); res = []
    rows = query(f"SELECT to_char(date,'YYYY-MM-DD'), open::float8, high::float8, low::float8, close::float8, volume::float8 "
                 f"FROM \"Price_Stock_Indonesia_IDX\" WHERE ticker='{t}' AND timeframe='Daily' AND date >= '2018-01-01' AND date < '{today}' ORDER BY date")
    json.dump({'columns': ['key', 'open', 'high', 'low', 'close', 'volume'], 'rows': rows}, open(f'{out}/{t}/d1.json', 'w')); res.append(('1D', len(rows)))
    for tf, y0 in (('4h', 2020), ('1h', 2023)):
        rows = []
        for y in range(y0, date.today().year + 1):
            rows += query("SELECT to_char(bar_time AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD\"T\"HH24:MI'), open::float8, high::float8, "
                          f"low::float8, close::float8, volume::float8 FROM public.price_stock_idx_intraday WHERE ticker='{t}' "
                          f"AND timeframe='{tf}' AND session_date >= '{y}-01-01' AND session_date < '{min(f'{y + 1}-01-01', today)}' ORDER BY bar_time")
        keys = [r[0] for r in rows]
        assert keys == sorted(keys) and len(set(keys)) == len(keys), f'{t} {tf}: keys not strictly ascending'
        json.dump({'columns': ['key', 'open', 'high', 'low', 'close', 'volume'], 'rows': rows}, open(f'{out}/{t}/i_{tf}.json', 'w')); res.append((tf, len(rows)))
    return t, res


if __name__ == '__main__':
    out, tickers = sys.argv[1], sys.argv[2:]
    with ThreadPoolExecutor(4) as ex:
        for t, res in ex.map(lambda t: one(out, t), tickers):
            print(t, ' '.join(f'{tf}:{n}' for tf, n in res), flush=True)
