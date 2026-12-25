"""Does TradingView give the same past candle to everyone? The same series asked on several connections at once; every closed candle of
2026-12-23 UTC compared. python3 probe_same_question.py  (needs websockets; nothing is stored)"""
import asyncio
import gzip
import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).parents[2]
sys.path.insert(0, str(ROOT / "apps/asset-redis-worker"))
import worker as w   # noqa: E402
from websockets.asyncio.client import connect   # noqa: E402

DAY0, N = 1797984000, 6                                    # 2026-12-23 00:00 UTC
FRAMES = {"5m": "5", "15m": "15", "30m": "30"}
NAMED = ["PONS", "DOG", "ANTON", "QANX"]


async def ask(symbols, frames):
    out = {}
    async with connect(w.URL, max_size=2 ** 24, origin="https://www.tradingview.com") as ws:
        send = lambda m, p: ws.send(w.frame(json.dumps({"m": m, "p": p})))   # noqa: E731
        await send("set_auth_token", ["unauthorized_user_token"])
        names = {}
        for i, (s, f) in enumerate((s, f) for s in symbols for f in frames):
            c = f"cs_{i:010d}"
            names[c] = (s, f)
            await send("chart_create_session", [c, ""])
            await send("resolve_symbol", [c, "s", "=" + json.dumps({"symbol": s, "adjustment": "splits"})])
            await send("create_series", [c, "p", "t", "s", FRAMES[f], 900, ""])
        try:
            async with asyncio.timeout(30):
                while len(out) < len(names):
                    for m in w.messages(await ws.recv()):
                        if m.startswith("~h~"):
                            await ws.send(w.frame(m))
                            continue
                        m = json.loads(m)
                        if m.get("m") == "timescale_update" and m["p"][0] in names and names[m["p"][0]] not in out:
                            bars = next(iter(m["p"][1].values()), {}).get("s", [])
                            out[names[m["p"][0]]] = {int(b["v"][0]): tuple(b["v"][1:6]) for b in bars}
        except TimeoutError:
            pass
    return out


async def main():
    m = json.load(gzip.open(ROOT / "apps/asset-price-loader/manifest.json.gz"))
    pair = {a["symbol"]: next(p for p in a["pairs"] if p["role"] == "primary")["symbol"] for a in m["assets"] if a["skip"] is None}
    sample = list(pair.values())[::13][:36]
    for title, symbols, frames in (("the coins that differed", [pair[n] for n in NAMED if n in pair], list(FRAMES)), ("36 coins across the list", sample, ["5m"])):
        answers = await asyncio.gather(*(ask(symbols, frames) for _ in range(N)))
        total, price, volume, absent, shown = 0, 0, 0, 0, []
        for k in {k for a in answers for k in a}:
            seen = [a[k] for a in answers if k in a]
            for t in {t for a in seen for t in a if DAY0 <= t < DAY0 + 86400}:
                total += 1
                values = [a.get(t) for a in seen]
                held = [v for v in values if v]
                if len(held) < len(values):
                    absent += 1
                    shown.append((k, t, "absent on some"))
                elif len({v[:4] for v in held}) > 1:
                    price += 1
                    shown.append((k, t, sorted({v for v in held})))
                elif len({v[4] for v in held}) > 1:
                    volume += 1
        print(f"{title}: {N} connections, series answered {[len(a) for a in answers]}, candles {total}: price differs {price}, absent on some {absent}, only volume differs {volume}")
        for x in shown[:8]:
            print("  ", *x)


asyncio.run(main())
