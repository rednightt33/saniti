"""Synthetic size estimate of the proposed leaderboard files (JSON text and gzip 9), shapes from the contract and the
row counts read on dev (862 stocks, 300 broker dates, ~120 Nego stock-days a day). INFERENCE: values are random with
realistic magnitudes; the real bytes are measured when the publisher builds the files."""
import gzip
import json
import math
import random

random.seed(7)
N_STOCKS, N_DATES = 862, 300


def rupiah():
    if random.random() < 0.12:
        return None
    mag = 10 ** random.uniform(6, 11.5)
    return round(random.choice((-1, 1)) * mag)


def score():
    if random.random() < 0.12:
        return None
    return round(random.gauss(0, 12), 2)


def size(doc):
    text = json.dumps(doc, separators=(',', ':')).encode()
    return len(text), len(gzip.compress(text, 9))


def show(name, doc):
    raw, gz = size(doc)
    print(f'{name:44s} {raw / 1e6:7.2f} MB JSON  {gz / 1e6:6.2f} MB gzip')


tickers = [f'T{i:03d}' for i in range(N_STOCKS)]
series = lambda f: {t: [f() for _ in range(N_DATES)] for t in tickers}
show('daily.fnet (one series, Rp)', series(rupiah))
show('daily.fgross (one series, Rp, >= 0)', {t: [abs(v) if v is not None else None for v in vs] for t, vs in series(rupiah).items()})
show('daily.tb3 (one series, score 2 dp)', series(score))
show('daily.ir (one series, score 2 dp)', series(score))
stocks = {k: [rupiah() for _ in tickers] for k in ('fbuy_1d', 'fsell_1d', 'fbuy_5d', 'fsell_5d')}
stocks.update({k: [score() for _ in tickers] for k in ('top3_score_1d', 'top3_score_5d', 'top3_score_10d', 'inst_retail_20d',
                                                          'inst_retail_5d', 'foreign_z5', 'foreign_pctl5', 'cr3_1d', 'inst_top_share')})
stocks['buyers_1d'] = [random.randint(1, 60) for _ in tickers]
stocks['top3_buyers'] = [[random.choice('ABCDEFGHIJKLMNOPQRSTUVWXYZ') * 2 for _ in range(3)] for _ in tickers]
stocks['top3_sellers'] = [[random.choice('ABCDEFGHIJKLMNOPQRSTUVWXYZ') * 2 for _ in range(3)] for _ in tickers]
stocks['inst_top_broker'] = [random.choice('ABCDEFGHIJKLMNOPQRSTUVWXYZ') * 2 for _ in tickers]
show('stocks (one day, 19 columns)', stocks)
conc = {w: {'k': [random.randint(1, 60) for _ in tickers], 'cr3': [round(random.random(), 4) for _ in tickers]} for w in ('1', '5', '20')}
show('concentration (1, 5, 20)', conc)
group = {'market': {k: [rupiah() for _ in range(N_DATES)] for k in ('net', 'share', 'buy')},
         'stocks': {'t': tickers, **{k: [rupiah() for _ in tickers] for k in ('n1', 'n5', 'n20')},
                    'z5': [score() for _ in tickers], 'pctl5': [score() for _ in tickers]},
         'daily': {'fnet': series(rupiah)}}
show('groups[one group] with daily.fnet', group)
show('groups[one group] without daily.fnet', {k: v for k, v in group.items() if k != 'daily'})
# one year of non-regular stock-day-board rows (about 120 Nego + 4 Tunai stock-days a session, 245 sessions)
rows = []
for _ in range(245 * 124):
    rows.append({'date': '2026-11-09', 't': random.choice(tickers), 'board': random.choice(('nego',) * 30 + ('cash',)),
                 'value': abs(rupiah() or 1), 'prem_pct': score(), 'buyer': 'AK', 'seller': 'ZP', 'buyer_foreign': random.random() < .2,
                 'seller_foreign': random.random() < .2})
show('nonreg.events, 1 year, row objects', {'events': rows})
cols = {k: [r[k] for r in rows] for k in rows[0]}
show('nonreg.events, 1 year, columnar', cols)
show('nonreg.events, 60 sessions, columnar', {k: v[:60 * 124] for k, v in cols.items()})
