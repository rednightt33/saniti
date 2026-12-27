"""Audit of the active coins of the manifest: is the exchange we read really traded, and is its price the market's?

For every coin the 5m candles of the last 24 hours (288 when it trades all the time) on its own exchange; for a coin below HALF or more
than OFF % from the median price of its exchanges, the same on every other exchange. HTX and MEXC are counted apart: their traded value is
nearly the same for unrelated coins, so it does not show real trading. Reads TradingView only.
    python3 verification/asset_door/audit_coins.py out.csv        (needs websocket-client; about a minute)"""
import concurrent.futures as pool
import csv
import gzip
import json
import statistics
import sys
import time
from pathlib import Path

ROOT = Path(__file__).parents[2]
sys.path.insert(0, str(ROOT / "apps/asset-price-loader"))
import tv   # noqa: E402

HALF, OFF, UNIFORM, NOW = 144, 2.0, ("HTX", "MEXC"), int(time.time())


def day(symbol):
    for _ in range(3):
        try:
            bars = [b for b in tv.fetch_bars(symbol, "5m", since=NOW - 86400, timeout=12, max_pages=1, page=300)[0] if b[0] >= NOW - 86400]
            return len(bars), sum(b[4] * (b[5] or 0) for b in bars), bars[-1][4] if bars else None
        except tv.SymbolError:
            return 0, 0.0, None
        except Exception:  # noqa: BLE001 - tried again
            time.sleep(1)
    return None, 0.0, None


def read(symbols):
    symbols = list(dict.fromkeys(symbols))
    with pool.ThreadPoolExecutor(10) as ex:
        return dict(zip(symbols, ex.map(day, symbols)))


coins = [a for a in json.load(gzip.open(ROOT / "apps/asset-price-loader/manifest.json.gz"))["assets"] if a["skip"] is None]
base = tv.scan("crypto", {"filter": [{"left": "exchange", "operation": "in_range", "right": sorted({p["venue"] for a in coins for p in a["pairs"]})}],
                          "columns": ["close"], "range": [0, 40000]})
close = {r["s"]: r["d"][0] for r in base}
own = {a["cmc_id"]: next(p["symbol"] for p in a["pairs"] if p["role"] == "primary") for a in coins}
seen = read(own.values())
rows = []
for a in coins:
    prices = [close[p["symbol"]] for p in a["pairs"] if close.get(p["symbol"])]
    mine = own[a["cmc_id"]]
    off = 100 * (close[mine] / statistics.median(prices) - 1) if close.get(mine) and prices else 0.0
    rows.append({"coin": a["symbol"], "rank": a["rank"], "name": a["name"], "pair": mine, "candles_24h": seen[mine][0], "usd_24h": round(seen[mine][1]),
                 "off_median_pct": round(off, 1), "pairs": [p["symbol"] for p in a["pairs"] if p["symbol"] != mine], "median": statistics.median(prices) if prices else None})
flagged = [r for r in rows if (r["candles_24h"] or 0) < HALF or abs(r["off_median_pct"]) > OFF]
seen |= read(s for r in flagged for s in r["pairs"])


def best(r, uniform):
    c = [(seen[s][0] or 0, s, round(seen[s][1])) for s in r["pairs"] if s in seen and (s.split(":")[0] in UNIFORM) == uniform and close.get(s)
         and abs(close[s] / r["median"] - 1) * 100 <= OFF]
    return max(c, default=(0, "", 0))


for r in rows:
    r["group"] = ""
    if r not in flagged:
        continue
    (n, s, usd), (n2, s2, _) = best(r, False), best(r, True)
    r.update(better=s, better_candles=n, better_usd=usd, htx_mexc=s2, htx_mexc_candles=n2)
    need = max(HALF, 1.5 * (r["candles_24h"] or 0)) if abs(r["off_median_pct"]) <= OFF else HALF
    r["group"] = "A better exchange" if n >= need else "B only HTX or MEXC" if n2 >= need else "C thin everywhere" if (r["candles_24h"] or 0) < HALF else "D price off, no better"
with open(sys.argv[1], "w", newline="") as f:
    w = csv.DictWriter(f, ["group", "coin", "rank", "name", "pair", "candles_24h", "usd_24h", "off_median_pct", "better", "better_candles", "better_usd", "htx_mexc", "htx_mexc_candles"],
                       extrasaction="ignore")
    w.writeheader()
    w.writerows(sorted((r for r in rows if r["group"]), key=lambda r: (r["group"], r["candles_24h"] or 0)))
print("coins", len(rows), "unread", sum(r["candles_24h"] is None for r in rows), "flagged", len(flagged), "seconds", int(time.time()) - NOW)
for g in sorted({r["group"] for r in rows if r["group"]}):
    x = sorted((r for r in rows if r["group"] == g), key=lambda r: r["candles_24h"] or 0)
    print(f"\n{g}: {len(x)}\n" + "; ".join(f"{r['coin']} {r['pair'].split(':')[0]} {r['candles_24h']} {r['off_median_pct']}%"
                                          + (f" -> {r['better']} {r['better_candles']}" if g[0] == "A" else f" -> {r['htx_mexc']} {r['htx_mexc_candles']}" if g[0] == "B" else "") for r in x))
