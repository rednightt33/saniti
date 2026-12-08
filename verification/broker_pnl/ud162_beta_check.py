"""UD162 / UD165 beta check (the user's deploy go of 2026-12-08: "Ok go"), read-only, signed in as the admin with edge-bff's
dev variables read into memory only (verification/screener/live_candles_dev.py credentials; nothing printed but counts):
- the meta's broker_profile (names and classes, in the order of brokers) and period_sides (per period, the broker-sides
  of its sides file: compared with the sides file itself);
- an aggregate of a whole class (UD162: up to 240 broker-sides) answers 200;
- a Leaderboard group of brokers each with its own investor types (mix key) answers 200, canonical, and equals the sum of
  its two single-type groups; a class with both investor types (UD165 a) answers 200.
Usage: python3 verification/broker_pnl/ud162_beta_check.py   (exit 1 on a failed check)"""
import sys
import time
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parents[1] / 'screener'))
import live_candles_dev as L  # noqa: E402

fails = []


def ok(c, m):
    if not c:
        fails.append(m)
    print(('ok   ' if c else 'FAIL ') + m, flush=True)


class Args:
    base_url = None


for attempt in range(4):                                       # the CLI's variable list fails now and then
    try:
        base, login, password = L.credentials(Args)
        break
    except Exception:                                           # noqa: BLE001
        if attempt == 3:
            raise
        time.sleep(5)
L.SECRETS.update(x for x in (password,) if x)
edge = L.Edge(base)
s, _, _, _ = edge.raw('POST', '/api/v1/auth/sign-in', {'login': login, 'password': password})
del password
if s != 200:
    raise SystemExit(f'sign-in failed ({s})')
L.SECRETS.update(c.value for c in edge.jar if c.value)
_, sess, _, _ = edge.raw('GET', '/api/v1/auth/session')
edge.csrf = (sess or {}).get('csrf_token', '') if isinstance(sess, dict) else ''
L.SECRETS.update(x for x in (edge.csrf,) if x)
api = lambda m, p, b=None: edge.call(m, p, b, retries=1)      # noqa: E731

# ---- the meta ----
s, index, _ = api('GET', '/api/v1/broker_pnl/index')
files = (index or {}).get('files', {})
s, meta, _ = api('GET', f"/api/v1/broker_pnl/file/broker_pnl-meta?sha={files['broker_pnl-meta']['sha256']}")
brokers, prof = meta.get('brokers') or [], meta.get('broker_profile') or {}
names, cls = prof.get('name') or [], prof.get('cls') or []
counts = {k: cls.count(k) for k in ('inst', 'ret', 'mixed', 'niche')}
ok(len(names) == len(brokers) == len(cls) and sum(counts.values()) > 0,
   f'broker_profile: {len(brokers)} brokers, {sum(1 for n, b in zip(names, brokers) if n and n != b)} with a name, classes {counts}')
ps = meta.get('period_sides') or {}
ok(set(ps) == {p['key'] for p in meta.get('periods', [])}, f"period_sides for {sorted(ps)}: {[(k, len(v)) for k, v in ps.items()]}")
# compared with the 3M sides file itself
s, side3m, _ = api('GET', f"/api/v1/broker_pnl/file/broker_pnl-sides-3m?sha={files['broker_pnl-sides-3m']['sha256']}")
c = {n: i for i, n in enumerate(side3m.get('columns', []))}
keys = sorted({f"{r[c['broker']]}-{'F' if r[c['investor_type']] == 'F' else 'D'}" for r in side3m.get('rows', [])})
ok(keys == ps.get('3M'), f'period_sides 3M equals the sides file: {len(keys)} broker-sides')

# ---- a whole class as an aggregate (UD162) ----
big = max(counts, key=counts.get)
members = [b for b, k in zip(brokers, cls) if k == big]
ask = {'period': '3M', 'investor': 'all', 'show': 'all', 'brokers': sorted(f'{b}-{s}' for b in members for s in 'DF'), 'behaviour': 'all'}
t0 = time.time(); s, ag, _ = api('POST', '/api/v1/broker_pnl/aggregate', ask)
ok(s == 200 and (ag or {}).get('rows') is not None, f'aggregate of the class {big}: {len(ask["brokers"])} broker-sides {s} ({round((time.time() - t0) * 1000)} ms), {len((ag or {}).get("rows") or [])} stocks')

# ---- Leaderboard groups (UD162 mix, UD165 a class with both types) ----
a, b = sorted(brokers)[:2]
def group(k):
    t0 = time.time(); s, g, _ = api('POST', '/api/v1/leaderboard/group', {'group': k})
    return s, g or {}, round((time.time() - t0) * 1000)
s, mix, ms = group(f'mix|sel||{b}D{a}F|all')
ok(s == 200 and mix.get('group') == f'mix|sel||{a}F{b}D|all', f"mixed group {a} Foreign + {b} Domestic {s} ({ms} ms): {mix.get('group')}")
s1, ga, _ = group(f'f|sel||{a}|all'); s2, gb, _ = group(f'd|sel||{b}|all')
same = s1 == s2 == 200 and all((x or 0) == (y or 0) + (z or 0) for x, y, z in zip(mix.get('market', {}).get('net', []), ga.get('market', {}).get('net', []), gb.get('market', {}).get('net', [])))
ok(same, f'the mixed group\'s market net equals {a} Foreign plus {b} Domestic on every date ({len(mix.get("market", {}).get("net", []))} dates)')
s, one, ms = group(f'mix|sel||{b}F{a}F|all')
ok(s == 200 and one.get('group') == f'f|sel||{a}{b}|all', f'one investor type for both is the plain key: {one.get("group")}')
s, cg, ms = group('all|all|||niche')
ok(s == 200 and cg.get('stocks', {}).get('t'), f"Niche with both investor types {s} ({ms} ms): {len(cg.get('stocks', {}).get('t', []))} stocks")

print(f'\n{len(fails)} failed')
sys.exit(1 if fails else 0)
