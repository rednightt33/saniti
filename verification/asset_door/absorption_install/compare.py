"""The runs of timing.mjs, a build a file: compare.py before.txt after.txt -> the median of all runs of each way and view, before, after and without the indicator."""
import sys
from statistics import median

runs = {}
for name, path in zip(("before", "after"), sys.argv[1:3]):
    for line in open(path):
        if line.startswith("RUN "):
            _, way, view, mid, nine, worst = line.split()
            runs.setdefault((way, view), {}).setdefault(name, []).append((float(mid), float(nine), float(worst)))
for (way, view), by in sorted(runs.items()):
    told = {name: " / ".join(f"{median(r[k] for r in rows):.0f}" for k in range(3)) + f" ({len(rows)})" for name, rows in by.items()}
    print(f"{way:5} {view:5}", "  ".join(f"{name}: {text}" for name, text in told.items()))
