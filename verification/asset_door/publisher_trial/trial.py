"""EXEC-CRYPTO-PAGES T1: a trial of asset-publisher on real candles, without Railway and without a bucket.

  TRIAL_DATABASE_URL=postgresql://... COINS=<folder> python3 verification/asset_door/publisher_trial/trial.py

The database is emptied. COINS holds Binance candles as <PAIR>_<tf>.json with the columns t, o, h, l, c, v (BTCUSDT in
1d, 4h, 1h, 30m, 15m and 5m; PEPEUSDT and ZILUSDT in 1d, 4h and 1h): not in the repository. It publishes into memory
twice (the default parts, then every timeframe with its older parts), compares every file with the database candle by
candle, and plays the next day for BTC. README.md holds the run of 2026-12-24."""
import datetime as dt, json, os, sys, time
from pathlib import Path
ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'apps' / 'asset-publisher'))
import psycopg
import publisher as P
from test_publisher import MemoryStore
S = os.environ['COINS'].rstrip('/') + '/'
conn = psycopg.connect(os.environ['TRIAL_DATABASE_URL'], autocommit=True)
conn.execute('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
for path in sorted((ROOT / 'database' / 'asset_migrations').glob('*.sql')):
    conn.execute(path.read_text())
conn.execute("INSERT INTO asset_venue_tier (asset_class, venue, tier_rank, quotes, venue_name) VALUES ('CRYPTO', 'BINANCE', 1, '{USDT}', 'Binance')")
t0 = time.monotonic(); total = 0
for n, (sym, name, tfs) in enumerate((('BTC', 'Bitcoin', ['1d', '4h', '1h', '30m', '15m', '5m']), ('PEPE', 'Pepe', ['1d', '4h', '1h']), ('ZIL', 'Zilliqa', ['1d', '4h', '1h'])), 1):
    key = conn.execute("INSERT INTO asset_catalog (asset_id, asset_class, symbol, name, categories, calendar, tv_id, cmc_id, status) VALUES (%s,'CRYPTO',%s,%s,'{}','24/7 UTC',%s,%s,'active') RETURNING asset_key", (f'CRYPTO:{sym}', sym, name, 'XTVC' + sym, n)).fetchone()[0]
    vkey = conn.execute("INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role) VALUES (%s,'BINANCE',%s,'USDT','primary') RETURNING venue_key", (key, f'BINANCE:{sym}USDT')).fetchone()[0]
    for tf in tfs:
        d = json.load(open(f'{S}{sym}USDT_{tf}.json')); name_tf = '1D' if tf == '1d' else tf
        seen, rows = set(), []
        for t, o, h, l, c, v in zip(d['t'], d['o'], d['h'], d['l'], d['c'], d['v']):
            t = t // 1000 if t > 1e11 else t
            if t in seen or not (l <= min(o, c) and h >= max(o, c) and l > 0): continue
            seen.add(t); rows.append((t, o, h, l, c, v))
        with conn.cursor().copy("COPY asset_price (bar_time, open, high, low, close, volume, asset_key, venue_key, timeframe) FROM STDIN") as cp:
            for t, o, h, l, c, v in rows:
                cp.write_row((dt.datetime.fromtimestamp(t, dt.timezone.utc), o, h, l, c, v, key, vkey, name_tf))
        conn.execute("INSERT INTO asset_load_log (run_id, mode, asset_key, venue_key, timeframe, cutoff, status, authenticated, bars_written, first_bar, last_bar) VALUES ('trial','backfill',%s,%s,%s,now(),'SUCCESS',false,%s,to_timestamp(%s),to_timestamp(%s))", (key, vkey, name_tf, len(rows), rows[0][0], rows[-1][0]))
        total += len(rows)
conn.execute('ANALYZE')
print('loaded', total, 'candles in', round(time.monotonic() - t0, 1), 's')
for label, older in (('default (30m, 1h, 4h with their older parts)', None), ('every timeframe with its older parts (step T4)', '5m,15m,30m,1h,4h')):
    store = MemoryStore()
    p = P.Publisher(conn, store, n=4, get=lambda url: b'\x89PNG', sleep=lambda s: None, older=older or P.OLDER_TIMEFRAMES)
    t = time.monotonic(); run = p.run('backfill'); took = time.monotonic() - t
    sizes = {}
    for k, (body, *_ ) in store.objects.items():
        fam = k.split('/')[2]; tfk = k.split('/')[-1].split('-')[0] if fam == 'intraday' else fam
        if k.split('/')[3:4] == ['CRYPTO'] and k.split('/')[4] == 'BTC' or fam in ('ref', 'state.json', 'logo'):
            a = sizes.setdefault(tfk, [0, 0]); a[0] += 1; a[1] += len(body)
    print('\n==', label); print('run', {k: run[k] for k in ('files_written', 'bytes', 'rows_read', 'seconds')})
    print('BTC objects and megabytes by kind:', {k: (v[0], round(v[1] / 1e6, 2)) for k, v in sorted(sizes.items())})
    m = store.get_json('manifest/CRYPTO/BTC.json')
    print('BTC opening files:', {tf: (s['rows'], round(sum(e['bytes'] for e in s['files'].values()) / 1e3), 'KB', len(s['older']), 'older parts', s['history']['rows'], 'published') for tf, s in m['intraday'].items()})
    print('manifest bytes', len(store.get_raw('manifest/CRYPTO/BTC.json')), 'pack KB', round(m['packs']['price']['bytes'] / 1e3))
    t = time.monotonic(); problems = P.verify(conn, store); print('verify', len(problems), 'differences in', round(time.monotonic() - t, 1), 's', problems[:3])
    # a day later: one more day of every timeframe for BTC
    last = conn.execute("SELECT extract(epoch FROM max(bar_time))::bigint FROM asset_price WHERE asset_key = 1 AND timeframe = '5m'").fetchone()[0]
    if older is None:
        day0 = (last // 86400 + 1) * 86400
        for tf, step in (('1D', 86400), *P.TIMEFRAMES.items()):
            conn.execute("INSERT INTO asset_price (bar_time, open, high, low, close, volume, asset_key, venue_key, timeframe) SELECT to_timestamp(%s + i * %s), 60000, 60010, 59990, 60005, 1.5, 1, 1, %s FROM generate_series(0, %s) i ON CONFLICT DO NOTHING", (day0 - 86400 if tf != '1D' else day0, step, tf, 86400 // step * 2 - 1 if tf != '1D' else 0))
            conn.execute("INSERT INTO asset_load_log (run_id, mode, asset_key, venue_key, timeframe, cutoff, status, authenticated, bars_written, first_bar, last_bar) VALUES ('trial2','daily',1,1,%s,now(),'SUCCESS',false,1,to_timestamp(%s),to_timestamp(%s))", (tf, day0 - 86400, day0 + 86399))
        p2 = P.Publisher(conn, store, n=4, get=lambda url: b'\x89PNG', sleep=lambda s: None, older=P.OLDER_TIMEFRAMES)
        store.puts.clear(); t = time.monotonic(); run2 = p2.run('daily')
        print('a day later:', {k: run2[k] for k in ('files_written', 'bytes', 'rows_read', 'parts_read_whole_after_a_count', 'seconds')}, 'puts', len(store.puts), 'deleted', len(store.deleted))
        print('verify after', len(P.verify(conn, store)))
