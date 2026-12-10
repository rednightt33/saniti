"""EXEC-MULTI-TIMEFRAME F5: one ticker's intraday bars from dev, read-only through the pgweb service's HTTP API (the
read-only role pgweb_reader), as the JSON the intraday look-ahead check reads (real_intraday.ts). One file per timeframe,
`i_<tf>.json`: {columns: [key, open, high, low, close, volume], rows}, the key being the bar's open time on the
exchange's clock 'YYYY-MM-DDTHH:MM' (WIB, the publisher's barKey: epoch plus the manifest's utc_offset_seconds), month by
month (the pgweb statement timeout).
  PGWEB_HOST=<pgweb public host> PGWEB_AUTH=<user:password> python3 -I export_intraday.py BBRI out/BBRI 1h:2025-06-02 4h:2025-06-02
The host and the credentials are the pgweb service's variables on Railway (PGWEB_AUTH_USER, PGWEB_AUTH_PASS); they are
read from the environment and never written anywhere. Only SELECT statements are sent."""
import json
import os
import re
import subprocess
import sys
from datetime import date


def query(sql):
    out = subprocess.run(['curl', '-sS', '-m', '280', '-u', os.environ['PGWEB_AUTH'], '--data-urlencode', f'query={sql}',
                          f'https://{os.environ["PGWEB_HOST"]}/api/query'], capture_output=True, text=True, check=True).stdout
    d = json.loads(out)
    if 'rows' not in d:
        sys.exit(f'pgweb refused a query: {str(d)[:300]}')
    return d['rows'] or []


def months(lo, hi):
    y, m = lo.year, lo.month
    while (y, m) <= (hi.year, hi.month):
        a = max(lo, date(y, m, 1))
        y2, m2 = (y + 1, 1) if m == 12 else (y, m + 1)
        b = min(hi, date(y2, m2, 1))
        yield a, b
        y, m = y2, m2


def main():
    ticker, out, specs = sys.argv[1], sys.argv[2], sys.argv[3:]
    if not re.fullmatch(r'[A-Z0-9]{1,12}', ticker) or not specs:
        sys.exit('usage: export_intraday.py TICKER OUTDIR TF:FROM [TF:FROM ...]')
    os.makedirs(out, exist_ok=True)
    today = date.today()
    for spec in specs:
        tf, lo = spec.split(':')
        if not re.fullmatch(r'[0-9]{1,3}[mh]', tf):
            sys.exit(f'bad timeframe {tf}')
        rows = []
        for a, b in months(date.fromisoformat(lo), date(today.year, today.month, today.day)):
            rows += query("SELECT to_char(bar_time AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD\"T\"HH24:MI') AS key, "
                          'open::float8, high::float8, low::float8, close::float8, volume::float8 '
                          f"FROM public.price_stock_idx_intraday WHERE ticker = '{ticker}' AND timeframe = '{tf}' "
                          f"AND session_date >= '{a}' AND session_date < '{b}' ORDER BY bar_time")
        # the last month's bound is exclusive: today's session (if any) is read on its own
        rows += query("SELECT to_char(bar_time AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD\"T\"HH24:MI') AS key, "
                      'open::float8, high::float8, low::float8, close::float8, volume::float8 '
                      f"FROM public.price_stock_idx_intraday WHERE ticker = '{ticker}' AND timeframe = '{tf}' "
                      f"AND session_date = '{today}' ORDER BY bar_time")
        keys = [r[0] for r in rows]
        assert keys == sorted(keys) and len(set(keys)) == len(keys), f'{ticker} {tf}: keys not strictly ascending'
        with open(f'{out}/i_{tf}.json', 'w') as f:
            json.dump({'columns': ['key', 'open', 'high', 'low', 'close', 'volume'], 'rows': rows}, f)
        print(ticker, tf, len(rows), 'bars', keys[0] if keys else None, keys[-1] if keys else None)


if __name__ == '__main__':
    main()
