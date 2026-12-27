"""The 5-minute derivatives a running service wrote (database and Redis) against other readers: TradingView's candles and series, Binance's public spot
address, and the stored hours. Read only.
    DATABASE_URL=... REDIS_URL=... python derivatives_5m_check.py <since, unix seconds>"""
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psycopg
import redis

sys.path.insert(0, str(Path(__file__).parents[2] / "apps/asset-price-loader"))
import derivatives as d   # noqa: E402
import tv   # noqa: E402

SINCE, FIVE = int(sys.argv[1]) // 300 * 300, 300
C = psycopg.connect(os.environ["DATABASE_URL"], autocommit=True)
R = redis.Redis.from_url(os.environ["REDIS_URL"], decode_responses=True)
off = lambda a, b: None if a is None or not b else abs(a / b - 1) * 100   # noqa: E731
worst = lambda v: f"{max(x for x in v if x is not None):.6f}%" if any(x is not None for x in v) else "none"   # noqa: E731
rows = C.execute("""SELECT c.asset_id, k.contract, k.multiplier, extract(epoch FROM bar_time)::bigint, close, volume, taker_buy_volume, open_interest, global_account_ratio, funding_rate,
  liquidated_long_volume, liquidated_short_volume, extract(epoch FROM ingestion_time)::float8 - extract(epoch FROM bar_time) - 300 FROM asset_derivative_5m JOIN asset_derivative_contract k USING (contract_key)
  JOIN asset_catalog c USING (asset_key) WHERE bar_time >= to_timestamp(%s) ORDER BY 1, 4""", (SINCE,)).fetchall()
print(time.strftime("%H:%M:%S", time.gmtime()), "candles", len(rows), "stored after their end:", f"{min(r[12] for r in rows):.0f}-{max(r[12] for r in rows):.0f} s", "without taker buy", sum(r[6] is None for r in rows),
      "without open interest", sum(r[7] is None for r in rows), "without ratio", sum(r[8] is None for r in rows))


def series(contract, name):
    return {b[0]: b[1:] for b in tv.fetch_bars(f"BINANCE:{d.TV_NAME.get(contract, contract)}.P{name}", "5m", since=SINCE - FIVE, page=300, timeout=30)[0]}


for asset, contract, m in sorted({r[:3] for r in rows}):
    with ThreadPoolExecutor(6) as p:
        price, oi, lsr, rate, sold, bought = p.map(lambda n: series(contract, n), ("", "_OI", "_LSR", "_FR", "_LQSELL", "_LQBUY"))
    mine = [r for r in rows if r[0] == asset]
    held = {int(t): json.loads(v) for t, v in R.hgetall(f"asset:derivatives:5m:{asset}").items()}
    print(asset, len(mine), "| close", worst([off(r[4] * m, price.get(r[3], (0,) * 5)[3]) for r in mine]), "volume", worst([off(r[5] / m, price.get(r[3], (0,) * 5)[4]) for r in mine]),
          "open interest", worst([off(r[7] and r[7] / m, oi.get(r[3] + FIVE, (0,))[0]) for r in mine]), "ratio", worst([off(r[8], lsr.get(r[3] + FIVE, (0,))[0]) for r in mine]),
          "rate", f"{max((abs(r[9] - rate[r[3]][3]) for r in mine if r[9] is not None and r[3] in rate), default=0):.8f}",
          "liquidations equal", sum(abs((r[10] or 0) / m - (sold.get(r[3], (0,) * 5)[4] or 0)) < 1e-6 and abs((r[11] or 0) / m - (bought.get(r[3], (0,) * 5)[4] or 0)) < 1e-6 for r in mine), "of", len(mine),
          "| Redis", len(held), "candles, closed ones equal", sum(held.get(r[3], [0] * 18)[3:5] + held.get(r[3], [0] * 18)[9:10] == [r[4], r[5], r[7]] and held[r[3]][-1] == 1 for r in mine), "newest", time.strftime("%H:%M", time.gmtime(max(held))), "closed", held[max(held)][-1])
for asset, pair, t, v, b in C.execute("""SELECT c.asset_id, split_part(v.venue_symbol, ':', 2), extract(epoch FROM bar_time)::bigint, t.volume, t.taker_buy_volume FROM asset_taker_5m t JOIN asset_catalog c USING (asset_key)
  JOIN asset_venue v USING (venue_key) WHERE bar_time >= to_timestamp(%s) ORDER BY bar_time DESC LIMIT 12""", (SINCE,)).fetchall():
    k = json.load(urllib.request.urlopen(f"https://data-api.binance.vision/api/v3/klines?symbol={pair}&interval=5m&startTime={t * 1000}&limit=1"))[0]
    print("spot", asset, time.strftime("%H:%M", time.gmtime(t)), "equal" if (float(k[5]), float(k[9])) == (v, b) else (k[5], k[9], v, b), end="; ")
print("\nhours of the 5 minutes against the 1h table:", C.execute("""SELECT count(*), count(*) FILTER (WHERE abs(h.volume / s.v - 1) > 1e-9 OR h.close <> s.c), count(*) FILTER (WHERE h.taker_buy_volume IS NOT NULL
  AND s.b IS NOT NULL AND abs(h.taker_buy_volume - s.b) > 1e-6 * h.volume) FROM asset_derivative_1h h JOIN (SELECT contract_key, date_trunc('hour', bar_time, 'UTC') t, sum(volume) v, (array_agg(close ORDER BY bar_time DESC))[1] c,
  CASE WHEN count(taker_buy_volume) = count(*) THEN sum(taker_buy_volume) END b FROM asset_derivative_5m GROUP BY 1, 2) s ON s.contract_key = h.contract_key AND s.t = h.bar_time""").fetchone())
