"""The five strategies kept, on every coin EDGE reads: which coins meet the 95% interval, which the figures the owner set for the AI traders per coin (apps/ai-gateway/app/replayed.py: an average above 0 with at least 80% of its 90% interval above 0, five trades, a profit
factor of 1.3; better than without the signal), and whether they still do with one position at a time. usage: more_coins.py <log of more_coins_job.py>"""
import json, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'apps/ai-gateway'))
from app.replayed import LEAST_ABOVE, LEAST_CI, LEAST_FACTOR, Z, Z90, count, student  # noqa: E402
T, N, NAME, ON = {}, {}, {}, {}
for line in open(sys.argv[1]):
    k = line.split(' ', 1)[0]
    if k == 'NOW': _, i, _who, n, _v, _s, _l, on = line.split(' ', 7); NAME[i] = n; ON[i] = [c.split(':')[1] for c in json.loads(on) or []]
    if k == 'T': _, i, c, how, rest = line.split(' ', 4); T[i, c.split(':')[1], how] = [x for x in json.loads(rest) if x[1] is not None]
    if k == 'N': x = line.split(); N[x[1], x[2].split(':')[1]] = (int(x[3]), None if x[4] == 'None' else float(x[4]))


def ends(net, z):
    n, m = len(net), sum(net) / len(net); w = student(n - 1, z) * (sum((v - m)**2 for v in net) / (n - 1) / n)**.5; return m - w, m + w


def above(net):
    a, b = ends(net, Z90); return 100 if a >= 0 else 0 if b <= 0 else 100 * b / (b - a)


def tier(net, none):
    if len(net) < LEAST_CI: return 0
    c = count(net); better = none is None or sum(net) / len(net) > none
    if ends(net, Z)[0] > 0 and better: return 95
    return 80 if c[4] > 0 and above(net) >= LEAST_ABOVE and (c[7] is None or c[7] >= LEAST_FACTOR) and better else 0


for i, n in NAME.items():
    print('##', n, 'launched on', ON[i]); rows = []
    for (j, c, how), v in T.items():
        if j != i or how != 'all': continue
        net = [x[1] for x in v]; alone = [x[1] for x in T.get((i, c, 'alone'), [])]; none = N.get((i, c), (0, None))[1]
        if len(net) < LEAST_CI: rows.append((-1, 0, f'   {c}: {len(net)} trades, too few')); continue
        q, a = count(net), count(alone) if alone else [0] * 8; lo, hi = ends(net, Z); late = [x[1] for x in v if x[0] > T_END - 2 * 365 * 86400] if (T_END := max(x[0] for w in T.values() for x in w)) else []; t, ta = tier(net, none), tier(alone, none)
        rows.append((t, lo, f'   {t or "--"} {c}: n {q[0]} win {q[1]} aw {q[2]} al {q[3]} exp {q[4]} ci95 {lo:.2f} {hi:.2f} pf {q[7]} above {above(net):.0f}% | without the signal {none} | one at a time {ta or "--"} n {a[0]} exp {a[4]} ci95 {a[5]} {a[6]} | last 2 years {len(late)} {sum(late) / len(late) if late else 0:.2f} | from {time.strftime("%Y-%m", time.gmtime(v[0][0]))} | {"own coin" if c in ON[i] else "not launched there"}'))
    for r in sorted(rows, key=lambda r: (-r[0], -r[1])): print(r[2])
# the coins proposed of each strategy (UD1120), together
PICK = {'b14_long_short_menyerah': ['ETH', 'BTC'], 'pantulan4h_funding_negatif': ['ETH', 'BTC', 'RAY'], 'tembus_20hari_ramai': ['ETH', 'PEPE', 'GRAM'], 'long_short_bayar_di_dasar': ['RAY', 'ETH', 'PEPE', 'HYPE'], 'short_long_baru_eth_cvx': ['CVX', 'ETH', 'RAY']}
HOURS = {'b14_long_short_menyerah': 168, 'pantulan4h_funding_negatif': 48, 'tembus_20hari_ramai': 48, 'long_short_bayar_di_dasar': 48, 'short_long_baru_eth_cvx': 168}
last = max(x[0] for w in T.values() for x in w); every = []
for i, n in NAME.items():
    v = [(x[0], x[1], c) for c in PICK[n] for x in T[i, c, 'all']]; net = [x[1] for x in v]; q = count(net); lo, hi = ends(net, Z); every += [(x[0], x[1], x[2], n) for x in v]
    print(f'together {n} {PICK[n]}: n {q[0]} win {q[1]} aw {q[2]} al {q[3]} exp {q[4]} ci95 {lo:.2f} {hi:.2f} pf {q[7]} | last 12 months {sum(x[0] > last - 365 * 86400 for x in v)}')
year = [x for x in every if x[0] > last - 365 * 86400]; marks = sorted([(x[0], 1) for x in year] + [(x[0] + HOURS[x[3]] * 3600, -1) for x in year]); most = now = 0; spent = {}; was = None
for t, d in marks:
    if was is not None: spent[now] = spent.get(now, 0) + t - was
    now += d; most = max(most, now); was = t
print('all of them, the last 12 months:', len(year), 'signals,', round(len(year) / 12, 1), 'a month; open at once at most', most, 'if each is held its longest time; more than 3 open', round(100 * sum(s for k, s in spent.items() if k > 3) / sum(spent.values())), '% of the time')
for i, c in (('366', 'XMR'), ('163', 'PEPE'), ('288', 'PUMP')): print('at the line:', NAME[i], c, round(above([x[1] for x in T[i, c, 'all']]), 2), '% above 0')
