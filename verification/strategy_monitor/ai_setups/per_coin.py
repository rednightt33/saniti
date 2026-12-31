"""Of the seven proposed strategies, on which coins the 95% interval of the expectancy (percent of the position a trade, after costs) lies above 0. `count` is the page's own (apps/ai-gateway/app/replayed.py).
usage: per_coin.py <log of the read-only job>: lines "NOW trader name vN ..." and "T <strategy_id> <coin> all|alone [[seconds, net %], ...]" """
import json, random, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'apps/ai-gateway'))
from app.replayed import count, student
NAMES = {354: 'tembus_20hari_ramai', 163: 'pantulan4h_funding_negatif', 366: 'b14_long_short_menyerah', 288: 'long_short_bayar_di_dasar', 345: 'covering_ekstrem_akun_long_sepi', 279: 't1_short_pantulan_gagal', 336: 'short_long_baru_eth_cvx'}
T = {}
for line in open(sys.argv[1]):
    if line.startswith('T '):
        _, i, coin, how, rest = line.split(' ', 4); T[int(i), coin.split(':')[1], how] = json.loads(rest)
YEAR = 365 * 86400; now = max(v[-1][0] for v in T.values() if v); random.seed(7); keep = []; tested = 0


def low(net):
    n, m = len(net), sum(net) / len(net); return m - student(n - 1) * (sum((v - m)**2 for v in net) / (n - 1) / n)**.5


def boot(net):
    m = sorted(sum(random.choices(net, k=len(net))) / len(net) for _ in range(4000)); return m[100], m[-101]


mean = lambda v: round(sum(v) / len(v), 2) if v else None  # noqa: E731
for i, n in NAMES.items():
    print('##', n)
    for (j, coin, how), v in sorted(T.items(), key=lambda x: str(x[0])):
        if j != i or how != 'all': continue
        net = [x[1] for x in v]; c = count(net); tested += len(net) >= 5
        if len(net) < 5: print(f'   {coin}: {len(net)} trades, too few'); continue
        alone = [x[1] for x in T.get((i, coin, 'alone'), [])]; a = count(alone); raw = [sum(net) / len(net), c[5]]; b = boot(net); late = [x[1] for x in v if x[0] > now - 2 * YEAR]; half = len(net) // 2
        line = f'n {c[0]} win {c[1]} aw {c[2]} al {c[3]} exp {c[4]} ci95 {c[5]} {c[6]} pf {c[7]} | boot {b[0]:.2f} {b[1]:.2f} | one at a time n {a[0]} exp {a[4]} ci {a[5]} {a[6]} | halves {mean(net[:half])} {mean(net[half:])} | last 2y n {len(late)} {mean(late)} | without best {mean(sorted(net)[:-1])} | {time.strftime("%Y-%m", time.gmtime(v[0][0]))} to {time.strftime("%Y-%m", time.gmtime(v[-1][0]))}'
        if low(net) > 0: keep.append((n, coin))
        print(f'   {"**" if low(net) > 0 else "  "} {coin}: {line}')
print('tested', tested, 'above 0', len(keep), keep)
# the lower end unrounded where it reads 0.00, and how often two of those kept go in within a day of each other on one coin and side
for (i, coin, how), v in sorted(T.items(), key=lambda x: str(x[0])):
    if len(v) >= 5 and abs(low([x[1] for x in v])) < .06: print('near 0:', NAMES[i], coin, how, round(low([x[1] for x in v]), 4))
ids = {n: i for i, n in NAMES.items()}
for a in keep:
    for b in keep:
        if a < b and a[1] == b[1]:
            x, y = ([t for t, _ in T[ids[k[0]], k[1], 'all']] for k in (a, b)); print('together', a[1], a[0], b[0], f'{sum(any(abs(t - u) <= 86400 for u in y) for t in x)} of {len(x)}, {sum(any(abs(t - u) <= 86400 for u in x) for t in y)} of {len(y)}')
