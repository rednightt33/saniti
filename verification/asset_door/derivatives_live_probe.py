"""EXEC-ASSET-DERIVATIVES, the live test of ten coins from Binance's own streams (the user 2026-12-27: "lanjut tes feed live untuk 10 koin itu, kita pakai
binance saja then"). Reads only; writes a file of what it saw, for `derivatives_live_check.py`.

The API that could repair a hole is refused to servers in the US (451), so the test asks what is lost without it. Two connections, A and B, read the same
streams: B is never cut; A is cut on purpose, for 20 s every 10 minutes and from 15 s before to 25 s after each full hour.
    python derivatives_live_probe.py <until, UTC ISO> <out.jsonl>"""
import json
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

from websocket import create_connection

sys.path.insert(0, str(Path(__file__).parents[2] / "apps/asset-price-loader"))
import tv  # noqa: E402 - its _proxy()

FUTURES = "BTCUSDT ETHUSDT 1000PEPEUSDT RAYSOLUSDT LITUSDT PUMPUSDT CVXUSDT DATAIPUSDT GRAMUSDT XMRUSDT".split()
SPOT = "BTCUSDT ETHUSDT PEPEUSDT RAYUSDT CVXUSDT PUMPUSDT GRAMUSDT".split()
HOSTS = {"F": "wss://fstream.binance.com/market/stream?streams=" + "/".join(f"{c.lower()}@{x}" for c in FUTURES for x in ("kline_1h", "markPrice@1s", "forceOrder")),
         "S": "wss://data-stream.binance.vision/stream?streams=" + "/".join(f"{c.lower()}@kline_1h" for c in SPOT)}


def cut(now: float) -> bool:
    return now % 3600 >= 3585 or now % 3600 < 25 or 300 <= now % 600 < 320


def main() -> None:
    until, out, lock = datetime.fromisoformat(sys.argv[1]).replace(tzinfo=timezone.utc).timestamp(), open(sys.argv[2], "w", buffering=1), threading.Lock()
    size = {}

    def write(*row) -> None:
        with lock:
            out.write(json.dumps(row, separators=(",", ":")) + "\n")

    def read(line: str, market: str) -> None:
        wait = 1
        while time.time() < until:
            if line == "A" and cut(time.time()):
                time.sleep(0.2)
                continue
            try:
                t0 = time.time()
                ws = create_connection(HOSTS[market], timeout=15, **tv._proxy())
                write(time.time(), line, market, "open", round(time.time() - t0, 3))
                wait, rate = 1, {}
                while time.time() < until and not (line == "A" and cut(time.time())):
                    raw = ws.recv()
                    now, x = time.time(), json.loads(raw).get("data")
                    size[line + market] = size.get(line + market, 0) + len(raw)
                    if not x:
                        continue
                    if x["e"] == "kline":
                        k = x["k"]
                        write(now, line, market, "K", x["s"], k["t"] // 1000, x["E"] / 1000, k["x"], *(float(k[f]) for f in "ohlcvq"), k["n"], float(k["V"]), float(k["Q"]))
                    elif x["e"] == "markPriceUpdate":
                        if rate.get(x["s"]) != (x["r"], x["T"]):        # each change, and the time of the next settlement
                            rate[x["s"]] = (x["r"], x["T"])
                            write(now, line, market, "R", x["s"], float(x["r"]), x["T"] // 1000, x["E"] / 1000)
                    elif x["e"] == "forceOrder":
                        o = x["o"]
                        write(now, line, market, "L", o["s"], o["S"], float(o["z"]), float(o["ap"]), o["T"], x["E"] / 1000)
                ws.close()
                write(time.time(), line, market, "closed", "on purpose" if time.time() < until else "end")
            except Exception as e:  # noqa: BLE001 - a lost connection is what the test counts
                write(time.time(), line, market, "lost", f"{type(e).__name__}: {e}"[:120])
                time.sleep(wait)
                wait = min(wait * 2, 30)
    threads = [threading.Thread(target=read, args=(line, m)) for line in "AB" for m in HOSTS]
    [t.start() for t in threads]
    [t.join() for t in threads]
    write(time.time(), "-", "-", "bytes", size)


if __name__ == "__main__":
    main()
