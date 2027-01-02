"""What anybody can read of a site, timed: python3 site_probe.py <https origin> [rounds]. Status, size and the median and worst time of each address; nothing is signed in, nothing is written."""
import json, statistics, subprocess, sys

ORIGIN, ROUNDS = sys.argv[1].rstrip('/'), int(sys.argv[2]) if len(sys.argv) > 2 else 8
PATHS = ['/version', '/ready', '/', '/terminal-app/', '/api/v1/live/derivatives?ticker=CRYPTO:BTC', '/terminal-app-lab/']


def read(path):
    out = subprocess.run(['curl', '-s', '-m', '30', '--compressed', '-o', '/dev/null', '-w', '%{http_code} %{size_download} %{time_starttransfer}', ORIGIN + path], capture_output=True, text=True).stdout.split()
    return int(out[0]), int(out[1]), 1000 * float(out[2])


rows = {p: [read(p) for _ in range(ROUNDS)] for p in PATHS}
print(json.dumps({p: {'status': sorted({r[0] for r in v}), 'bytes': v[-1][1], 'median_ms': round(statistics.median(r[2] for r in v)), 'worst_ms': round(max(r[2] for r in v))} for p, v in rows.items()}, indent=1))
