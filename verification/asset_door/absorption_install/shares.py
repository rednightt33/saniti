"""CRITERIA.md A3: Absorption of a few shares counted apart, from the daily closes and HAKA/HAKI alone, beside what the Terminal's own code gives (shares.ts).
    python3 shares.py <folder with px_*.json, tfd_*.json> <output of shares.ts>"""
import json
import sys

folder, theirs = sys.argv[1], json.load(open(sys.argv[2]))
rows = lambda n: (lambda d: d["rows"] if isinstance(d, dict) else d)(json.load(open(f"{folder}/{n}")))
total = wrong = written = 0
for code, got in theirs.items():
    px, net = rows(f"px_{code}.json"), {r[0]: r[1] - r[2] for r in rows(f"tfd_{code}.json")}
    day, close = [r[0] for r in px], [r[4] for r in px]
    known = [i for i in range(1, len(px)) if day[i] in net and close[i - 1]]                  # a day with HAKA/HAKI and a day before it
    move = {i: 100 * (close[i] / close[i - 1] - 1) for i in known}
    said = 0
    for n, i in enumerate(known):
        before, last = known[max(0, n - 120):n], known[max(0, n - 119):n + 1]
        xy = sum(net[day[k]] * move[k] for k in before)
        xx = sum(net[day[k]] ** 2 for k in before)
        mine = None
        if len(before) == 120 and xy > 0:
            flow = net[day[i]]
            usual = xy / xx * flow
            part = 100 * (1 - move[i] / usual) if usual else 0
            mine = (flow, part, 100 * sum(abs(net[day[k]]) <= abs(flow) for k in last) / 120)
        their = None if got["flow"][i] is None else (got["flow"][i], got["part"][i], got["effort"][i])
        total += 1
        if (mine is None) != (their is None) or mine and any(abs(a - b) > 1e-6 * max(1, abs(a)) for a, b in zip(mine, their)):
            wrong += 1
            print("DIFFERENT", code, day[i], mine, their)
        elif mine and mine[1] >= 10 and mine[2] >= 80:
            said += 1
    written += said
    print(f"{code:5} {len(known)} days, a usual move on {sum(x is not None for x in got['flow'])}, a figure written on {said}")
print(f"VERDICT {'ALL EQUAL' if not wrong else f'{wrong} DIFFERENT'}: {total} days of {len(theirs)} shares, {written} with a figure")
