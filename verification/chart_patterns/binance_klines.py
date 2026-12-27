"""EXEC-CHART-PATTERNS CP175 (the user 2026-12-24: the continuation is tuned on crypto too, "Kalau kripto boleh pakai 30
menit dan 15 menjt juga. Pilih yg binance listed", and a screenshot case on HYPEUSDT 15m): closed candles of Binance spot
pairs, read from Binance's public market-data endpoint (data-api.binance.vision, no key, no account), written as a dataset
the chart-pattern tools read (datasets/<name>/<SYMBOL>.json, the file shape snapshot.py writes; ignored by Git: market
data is not mirrored in the repository).

This is a verification source, not the product's: the product's crypto candles are in Postgres-Assets (asset_price, read
from TradingView by asset-price-loader), which a session cannot reach (private network). A Binance pair's candles are the
same trades on both roads; where a figure must equal the database's, it is read from the database.

Bar keys are UTC ('YYYY-MM-DDTHH:MM', the bar's open; a daily bar 'YYYY-MM-DD'), as asset_price.bar_time. Only closed
candles are written: a candle whose close time is after the read is left out.

The pairs: named (--symbols), or the universe (--top N), by the rule of the stock sets (snapshot.py): the N USDT spot
pairs with the largest average daily turnover (quote volume) over the 250 daily candles before --test-from, of the pairs
that have all 250. A pair whose daily closes stayed within PEG_RANGE of each other over those candles is a pegged pair
(a stablecoin against USDT) and is left out: it has no pole to read. Pairs Binance no longer lists are not in its list
of symbols and so not in the universe (written in the manifest's not_covered).

    python3 verification/chart_patterns/binance_klines.py --symbols HYPEUSDT --interval 15m --from 2026-05-01 --dataset hype_15m
    python3 verification/chart_patterns/binance_klines.py --top 40 --interval 4h --from 2021-01-01 --to 2025-01-01 --dataset binance_4h_40
    python3 verification/chart_patterns/binance_klines.py --like binance_4h_40 --interval 1h --from 2023-01-01 --to 2025-01-01 --dataset binance_1h_40
"""
import argparse, datetime as dt, hashlib, json, os, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = 'https://data-api.binance.vision/api/v3/'
UNIVERSE_DAYS = 250   # the stock sets' window (snapshot.py)
PEG_RANGE = 0.05      # daily closes within 5% of each other over the window: a pegged pair


def get(url):
    err = None
    for k in range(6):
        try:
            return json.load(urllib.request.urlopen(BASE + url, timeout=30))
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(1 + 2 * k)
    raise SystemExit(f'binance_klines: {url}: {err}')


def ms(day):
    return int(dt.datetime.strptime(day, '%Y-%m-%d').replace(tzinfo=dt.timezone.utc).timestamp() * 1000)


def klines(symbol, interval, start_ms, end_ms, now_ms):
    rows, at = [], start_ms
    daily = interval == '1d'
    while at < end_ms:
        part = get(f'klines?symbol={urllib.parse.quote(symbol)}&interval={interval}&startTime={at}&endTime={end_ms - 1}&limit=1000')
        if not part:
            break
        for r in part:
            if int(r[6]) < now_ms:                                  # closed
                t = dt.datetime.fromtimestamp(int(r[0]) / 1000, dt.timezone.utc)
                rows.append([t.strftime('%Y-%m-%d' if daily else '%Y-%m-%dT%H:%M'), float(r[1]), float(r[2]), float(r[3]), float(r[4]), float(r[5])])
        if len(part) < 1000:
            break
        at = int(part[-1][0]) + 1
    return rows


def universe(top, test_from):
    """the top pairs by average daily quote volume over the UNIVERSE_DAYS daily candles before test_from"""
    end = ms(test_from)
    info = get('exchangeInfo?permissions=SPOT')
    syms = sorted(s['symbol'] for s in info['symbols'] if s['status'] == 'TRADING' and s['quoteAsset'] == 'USDT')

    def one(sym):
        k = get(f'klines?symbol={urllib.parse.quote(sym)}&interval=1d&endTime={end - 1}&limit={UNIVERSE_DAYS}')
        if len(k) < UNIVERSE_DAYS:
            return None
        closes = [float(r[4]) for r in k]
        if max(closes) / min(closes) - 1 < PEG_RANGE:
            return None
        return (sum(float(r[7]) for r in k) / len(k), sym)
    with ThreadPoolExecutor(8) as ex:
        got = [x for x in ex.map(one, syms) if x]
    got.sort(reverse=True)
    return [s for _, s in got[:top]], {'listed_usdt_pairs': len(syms), 'with_full_window_and_not_pegged': len(got)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--symbols', help='comma-separated Binance spot pairs, e.g. HYPEUSDT,BTCUSDT')
    ap.add_argument('--top', type=int, help='the universe: this many USDT pairs by turnover before --test-from')
    ap.add_argument('--like', help='the pairs and the universe rule of this dataset (one universe for every timeframe)')
    ap.add_argument('--interval', default='15m', choices=['15m', '30m', '1h', '4h', '1d'])
    ap.add_argument('--from', dest='since', required=True, help='YYYY-MM-DD (UTC)')
    ap.add_argument('--to', dest='until', help='YYYY-MM-DD (UTC), exclusive; default now')
    ap.add_argument('--test-from', default='2025-01-01')
    ap.add_argument('--dataset', required=True)
    a = ap.parse_args()
    assert a.dataset.replace('_', '').isalnum(), a.dataset
    assert sum(map(bool, (a.symbols, a.top, a.like))) == 1, 'one of --symbols, --top and --like'
    out = os.path.join(HERE, 'datasets', a.dataset)
    os.makedirs(out, exist_ok=True)
    now = int(time.time() * 1000)
    start, end = ms(a.since), ms(a.until) if a.until else now
    if a.top:
        syms, counted = universe(a.top, a.test_from)
        rule = (f'the {a.top} USDT spot pairs Binance lists now with the largest average daily quote volume over the {UNIVERSE_DAYS} daily candles before '
                f'{a.test_from} (pairs with all of them; pegged pairs left out: closes within {PEG_RANGE:.0%}); {json.dumps(counted)}')
    elif a.like:
        with open(os.path.join(HERE, 'datasets', a.like, 'manifest.json')) as f:
            other = json.load(f)
        syms, rule = [t['ticker'] for t in other['tickers']], other['universe_rule']
    else:
        syms, rule = a.symbols.split(','), 'the pairs named: ' + a.symbols
    assert all(s.isascii() and s.isalnum() for s in syms), syms

    def one(s):
        return s, klines(s, a.interval, start, end, now)
    with ThreadPoolExecutor(6) as ex:
        got = list(ex.map(one, syms))
    h, tickers = hashlib.sha256(), []
    for s, rows in got:
        if not rows:
            print('binance_klines: no candles for', s)
            continue
        body = json.dumps({'ticker': s, 'timeframe': a.interval, 'columns': ['d', 'o', 'h', 'l', 'c', 'v'], 'rows': rows}, separators=(',', ':'))
        h.update(body.encode())
        with open(os.path.join(out, f'{s}.json'), 'w') as f:
            f.write(body)
        tickers.append({'ticker': s, 'rows': len(rows), 'first': rows[0][0], 'last': rows[-1][0]})
    man = {'snapshot_id': h.hexdigest()[:16], 'read_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
           'source': 'Binance spot, public market data (data-api.binance.vision klines), closed candles, keys UTC',
           'timeframe': '1D' if a.interval == '1d' else a.interval, 'universe_rule': rule, 'split': {'test_from': a.test_from},
           'not_covered': ['pairs Binance no longer lists', 'pairs outside the universe rule', 'candles are as Binance serves them now'], 'tickers': tickers}
    with open(os.path.join(out, 'manifest.json'), 'w') as f:
        json.dump(man, f, indent=1)
    print(json.dumps({'snapshot_id': man['snapshot_id'], 'dataset': a.dataset, 'pairs': len(tickers), 'rows': sum(t['rows'] for t in tickers),
                      'first': min(t['first'] for t in tickers), 'last': max(t['last'] for t in tickers)}))


if __name__ == '__main__':
    main()
