"""EXEC-CHART-PATTERNS F1 step 1.1: the pilot's price snapshot, read-only from the Railway PostgreSQL through pgweb.

The universe is derived, not listed: the N common stocks with the highest average traded value (close x volume) over
the SESSIONS final daily sessions BEFORE the final-test period (--test-from). It is chosen on training-period data only:
a universe chosen on the newest sessions would pick the stocks that did well in the test period (review finding R9). Each stock's whole final daily history is read (the rows the publisher
publishes: timeframe 'Daily', is_final), one bounded query per stock by the primary key. The files are written to
verification/chart_patterns/data/ (ignored by Git: market data is not mirrored in the repository), with a manifest that
holds the snapshot id (sha256 of the rows), the cut between the training set and the locked final-test set, and what
the snapshot does not cover.

    python3 verification/chart_patterns/snapshot.py [--n 100] [--sessions 250] [--test-from 2025-01-01]
"""
import argparse, hashlib, json, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.append(os.path.join(os.path.dirname(HERE), 'terminal_api'))
import pgq  # noqa: E402

DATA = os.path.join(HERE, 'data')


def rows(sql):
    r = pgq.q(sql)
    if 'error' in r:
        raise SystemExit('snapshot: ' + str(r['error'])[:400])
    return r.get('rows', [])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--n', type=int, default=100)
    ap.add_argument('--sessions', type=int, default=250)
    ap.add_argument('--test-from', default='2025-01-01')
    # the user 2026-12-15: more stocks and other timeframes for the fingerprint studies. A dataset other than the
    # pilot's (data/, 100 stocks, daily) is written to datasets/<name>/ and read with CP_DATASET=<name>
    ap.add_argument('--timeframe', default='1D', choices=['1D', '4h', '1h', '15m', '5m'])
    ap.add_argument('--dataset', default='')
    a = ap.parse_args()
    global DATA
    if a.dataset:
        assert a.dataset.replace('_', '').isalnum(), a.dataset
        DATA = os.path.join(os.path.dirname(DATA), 'datasets', a.dataset)
    os.makedirs(DATA, exist_ok=True)
    last = rows("""select max(date)::text from public."Price_Stock_Indonesia_IDX" where timeframe='Daily' and is_final""")[0][0]
    assert len(a.test_from) == 10 and a.test_from.replace('-', '').isdigit(), a.test_from
    since = rows(f"""select min(d)::text from (select distinct date d from public."Price_Stock_Indonesia_IDX"
        where timeframe='Daily' and is_final and date < date '{a.test_from}' and date > date '{a.test_from}' - 500
        order by d desc limit {a.sessions}) s""")[0][0]
    uni = rows(f"""select p.ticker, avg(p.close * p.volume)::float8 v, count(*) n
        from public."Price_Stock_Indonesia_IDX" p join public."IDX_Stock_Universe" u on u."Ticker" = p.ticker
        where p.timeframe='Daily' and p.is_final and p.date >= date '{since[:10]}' and p.date < date '{a.test_from}' and u."Is Common Stock" = 'Yes'
          and p.close > 0 and p.volume > 0
        group by p.ticker having count(*) >= {int(a.sessions * 0.8)} order by v desc limit {a.n}""")
    if len(uni) < a.n:
        print(f'snapshot: only {len(uni)} stocks qualify', file=sys.stderr)
    h = hashlib.sha256()
    tickers = []
    for k, (t, v, n) in enumerate(uni):
        assert t.isalnum(), t
        rs = rows(f"""select date::text, open::float8, high::float8, low::float8, close::float8, volume::float8
            from public."Price_Stock_Indonesia_IDX" where ticker='{t}' and timeframe='Daily' and is_final order by date""") if a.timeframe == '1D' else rows(
            f"""select to_char(bar_time at time zone 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI'), open::float8, high::float8, low::float8, close::float8, volume::float8
            from public.price_stock_idx_intraday where ticker='{t}' and timeframe='{a.timeframe}' order by bar_time""")
        if not rs:
            continue
        doc = {'ticker': t, 'timeframe': a.timeframe, 'columns': ['d', 'o', 'h', 'l', 'c', 'v'], 'rows': rs}
        body = json.dumps(doc, separators=(',', ':'))
        h.update(body.encode())
        with open(os.path.join(DATA, f'{t}.json'), 'w') as f:
            f.write(body)
        tickers.append({'ticker': t, 'avg_value': round(v), 'rows': len(rs), 'first': rs[0][0][:10], 'last': rs[-1][0][:10]})
        if k % 20 == 19:
            print(f'  {k + 1}/{len(uni)}', file=sys.stderr)
    man = {'snapshot_id': h.hexdigest()[:16], 'read_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
           'source': 'public."Price_Stock_Indonesia_IDX" (timeframe Daily, is_final), Railway PostgreSQL, pgweb read-only',
           'timeframe': a.timeframe, 'universe_rule': f'{a.n} common stocks by average close x volume over the {a.sessions} final sessions before {a.test_from} (from {since[:10]})',
           'last_session': last[:10], 'split': {'train_to': 'the day before test_from', 'test_from': a.test_from,
                                               'rule': 'final test: the breakout (or last evaluated) bar is on or after test_from; training: every bar the pattern\'s result reads is before test_from; a pattern that starts in training and ends after test_from is in neither (embargo)'},
           'not_covered': ['stocks that were illiquid, unlisted or delisted in the year before test_from (the universe is chosen on that year\'s traded value)',
                           'intraday timeframes', 'prices are as stored (split-adjusted by the source at load time)'],
           'tickers': tickers}
    with open(os.path.join(DATA, 'manifest.json'), 'w') as f:
        json.dump(man, f, indent=1)
    print(json.dumps({k: man[k] for k in ('snapshot_id', 'last_session', 'universe_rule')}), len(tickers), 'stocks',
          sum(t['rows'] for t in tickers), 'rows')


if __name__ == '__main__':
    main()
