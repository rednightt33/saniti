"""What the live test (`derivatives_live_probe.py`) received, line A (cut on purpose) against line B (never cut), and against Binance's own files once they are out.
    python derivatives_live_check.py <out.jsonl> [archive]      # archive: the day's files appear the morning after, about 15:00 WIB"""
import collections
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

X = [json.loads(line) for line in open(sys.argv[1])]
at = lambda t: datetime.fromtimestamp(t, timezone.utc).strftime("%H:%M:%S")   # noqa: E731


def spread(v: list[float]) -> str:
    v = sorted(v)
    return f"n={len(v)} median={v[len(v) // 2]:.2f}s p99={v[int(.99 * len(v))]:.2f}s max={v[-1]:.2f}s" if v else "none"


print("from", at(X[0][0]), "to", at(X[-1][0]))
print("connections", collections.Counter((x[1], x[2], x[3], x[4] if x[3] == "closed" else "") for x in X if x[3] in ("open", "closed", "lost")))
print("lost", [x for x in X if x[3] == "lost"][:5])
print("to connect", spread([x[4] for x in X if x[3] == "open"]))
print("after Binance's own time: candles", spread([x[0] - x[6] for x in X if x[3] == "K" and x[1] == "B"]))
for m, tag in (("F", "futures"), ("S", "spot")):
    last, gaps = {}, []
    for x in X:
        if x[3] == "K" and x[1] == "B" and x[2] == m:
            if x[4] in last:
                gaps.append(x[0] - last[x[4]])
            last[x[4]] = x[0]
    print("between two updates of a coin,", tag, spread(gaps))
print("\nCLOSED HOURS")
closed, state = {}, {}
for x in X:
    if x[3] == "K":
        key = (x[2], x[4], x[5])
        state[(x[1], *key)] = x
        if x[7]:
            closed[(x[1], *key)] = x
hours = sorted({k[3] for k in closed})
for h in hours:
    for line in "AB":
        n = [x for k, x in closed.items() if k[0] == line and k[3] == h]
        print(at(h), "line", line, "closed candles", len(n), "of 17; after the hour's end:", spread([x[0] - h - 3600 for x in n]))
    short = {}
    for (line, m, s, t), x in closed.items():
        if line == "B" and t == h and ("A", m, s, t) not in closed and ("A", m, s, t) in state:
            a = state[("A", m, s, t)]
            short[m + " " + s] = f"{1 - a[12] / x[12]:.2%}"
    print("   line A never saw the close; volume it lacks:", short)
print("\nLIQUIDATIONS")
liq = {line: {tuple(x[4:9]) for x in X if x[3] == "L" and x[1] == line} for line in "AB"}
print({k: len(v) for k, v in liq.items()}, "only A", len(liq["A"] - liq["B"]), "only B", len(liq["B"] - liq["A"]))
total = collections.defaultdict(lambda: [0, 0.0])
for s, side, q, p, _ in liq["A"] | liq["B"]:
    total[s, side][0] += 1
    total[s, side][1] += q * p
print({f"{s} {'long' if side == 'SELL' else 'short'} liquidated": (n, round(usd)) for (s, side), (n, usd) in sorted(total.items())})
print("\nFUNDING")
settled = {}
for s in sorted({x[4] for x in X if x[3] == "R"}):
    r = [x for x in X if x[3] == "R" and x[4] == s and x[1] == "B"]
    for a, b in zip(r, r[1:]):
        if a[6] != b[6]:
            settled[s, a[6]] = a[5]
            print(s, "settled", at(a[6]), "rate", a[5], "| the change was seen", round(b[0] - a[6], 1), "s after")
    print(s, "changes", len(r), "now", r[-1][5], "next", at(r[-1][6]))
if "archive" in sys.argv:
    sys.path.insert(0, str(Path(__file__).parents[2] / "apps/asset-price-loader"))
    import derivatives as d
    print("\nAGAINST BINANCE'S FILES")
    for m, market in (("F", d.FUTURES), ("S", d.SPOT)):
        same = n = 0
        for (line, mm, s, h), x in closed.items():
            if line == "B" and mm == m:
                day = datetime.fromtimestamp(h, timezone.utc).strftime("%Y-%m-%d")
                b = d.candle_rows(d.files(f"{market}/daily/klines/{s}/1h/")[day])[h]
                n, ok = n + 1, tuple(x[8:17]) == b
                same += ok
                if not ok:
                    print(s, at(h), x[8:17], b)
        print(m, "closed candles", n, "identical to the file", same)
