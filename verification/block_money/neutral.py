"""Block money: the neutral list of jumps (no pass rule), for the user to mark (UD631, UD632).
A jump is found from a day's net of 5 % of the stock's normal day or more (the anchor, largest first): the days beside it of the same sign
and at least a quarter of its size join it, across one smaller day at most. A = the net change over the jump.
B (flat stretch) = the sessions after the jump (and before it) while the inventory stays within C x A of its level, for C = 10, 20, 30 %.
Kept: A of 10 % of the normal day or more, in a stock with a normal day of Rp 1 bn or more. Nothing is judged.
Usage: BLOCK_DIR=... python3 neutral.py  ->  jumps.pkl (every jump), sample.json (the 48 to mark, seed fixed)"""
import os, sys, json, glob, random
import numpy as np, pandas as pd
BASE, ANCHOR, JOIN, KEEP, MIN_DAY = 60, 0.05, 0.25, 0.10, 1e9
CS = (0.10, 0.20, 0.30)

def jumps(n, adv):
    """n: a broker's daily net in one stock (every session, 0 when absent); adv: the stock's normal day per session (nan at first)."""
    D = len(n); I = np.concatenate([[0.0], np.cumsum(n)])      # I[i] = inventory before session i, I[i+1] after it
    a = np.abs(n); used = np.zeros(D, bool); out = []
    for i in np.argsort(-a):
        if not np.isfinite(adv[i]) or a[i] < ANCHOR * adv[i] or used[i]: continue
        sg = np.sign(n[i]); bar = JOIN * a[i]; s = e = i
        def ok(j): return 0 <= j < D and not used[j] and np.sign(n[j]) == sg and a[j] >= bar
        while True:
            if ok(s - 1): s -= 1
            elif ok(s - 2) and not used[s - 1] and a[s - 1] < bar: s -= 2
            else: break
        while True:
            if ok(e + 1): e += 1
            elif ok(e + 2) and not used[e + 1] and a[e + 1] < bar: e += 2
            else: break
        used[s:e + 1] = True; A = I[e + 1] - I[s]
        if abs(A) < KEEP * adv[i] or np.sign(A) != sg: continue
        row = dict(s=s, e=e, anchor=i, A=A, x=abs(A) / adv[i], adv=adv[i])
        for c in CS:
            band = c * abs(A); k = 0
            while e + 1 + k < D and abs(I[e + 2 + k] - I[e + 1]) <= band: k += 1
            row[f'after{int(c*100)}'] = k; row[f'cens{int(c*100)}'] = e + 1 + k >= D
            k = 0
            while s - 1 - k >= 0 and abs(I[s - 1 - k] - I[s]) <= band: k += 1
            row[f'before{int(c*100)}'] = k
        for h in (5, 10, 20):
            seg = I[e + 2:e + 2 + h] - I[e + 1]; row[f'drift{h}'] = float(np.abs(seg).max() / abs(A)) if len(seg) == h else None
        out.append(row)
    return out

def all_jumps(rows, tot):
    df = pd.DataFrame(rows, columns=['d', 't', 'b', 'n', 'g']); tv = pd.DataFrame(tot, columns=['d', 't', 'v']); days = sorted(tv.d.unique())
    V = tv.pivot_table(index='d', columns='t', values='v', aggfunc='sum').reindex(days).fillna(0.0)
    ADV = V.rolling(BASE, min_periods=BASE).median().shift(1); res = []; keep = {}
    for t, x in df.groupby('t'):
        if t not in ADV.columns: continue
        adv = ADV[t].to_numpy()
        if not (np.nan_to_num(adv) >= MIN_DAY).any(): continue
        adv = np.where(np.nan_to_num(adv) >= MIN_DAY, adv, np.nan)
        N = x.pivot_table(index='d', columns='b', values='n', aggfunc='sum').reindex(days).fillna(0.0)
        for b in N.columns:
            n = N[b].to_numpy()
            for r in jumps(n, adv): r.update(t=t, b=b); res.append(r)
        keep[t] = N
    return pd.DataFrame(res), days, keep

def classes(j, D, lead=BASE + 1, tail=30):
    j = j[(j.s >= lead) & (j.e <= D - 1 - tail)].copy()
    j['ca'] = pd.cut(j.x, [KEEP, 0.3, 1.0, 1e9], labels=['small', 'middle', 'tall'], right=False)
    j['cb'] = pd.cut(j.after20, [-1, 1, 5, 14, 1e9], labels=['none', 'short', 'middle', 'long'])
    j['cs'] = np.where(j.adv >= 5e9, 'liquid', 'thin'); return j

if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); os.chdir(os.environ['BLOCK_DIR'])
    tot = json.load(open('tot.json')); rows = []
    for f in sorted(glob.glob('rows/*.json')): rows += json.load(open(f))
    j, days, keep = all_jumps(rows, tot); j.to_pickle('jumps.pkl'); D = len(days); c = classes(j, D)
    print('sessions', D, days[0], days[-1], '| jumps', len(j), 'in', j.t.nunique(), 'stocks | with room before and after', len(c))
    print(c.groupby(['cs', 'ca', 'cb'], observed=True).size().unstack().to_string())
    rnd = random.Random(20261224); pick = []; seen_t = set(); seen_p = set()
    for key, g in sorted(c.groupby(['cs', 'ca', 'cb'], observed=True), key=lambda kv: tuple(map(str, kv[0]))):
        idx = list(g.index); rnd.shuffle(idx); got = 0
        for want_new_ticker in (True, False):
            for i in idx:
                r = c.loc[i]
                if got == 2: break
                if (r.t, r.b) in seen_p or (want_new_ticker and r.t in seen_t): continue
                pick.append(i); seen_t.add(r.t); seen_p.add((r.t, r.b)); got += 1
    rnd.shuffle(pick); out = []
    for k, i in enumerate(pick, 1):
        r = c.loc[i]; N = keep[r.t][r.b].to_numpy(); w0 = max(0, int(r.s) - 60); w1 = min(D, int(r.e) + 41)
        out.append(dict(no=k, t=r.t, b=r.b, d0=days[int(r.s)], d1=days[int(r.e)], A=float(r.A), x=float(r.x), adv=float(r.adv),
                        after={str(int(q*100)): int(r[f'after{int(q*100)}']) for q in CS}, before={str(int(q*100)): int(r[f'before{int(q*100)}']) for q in CS},
                        drift={str(h): r[f'drift{h}'] for h in (5, 10, 20)}, cls=[str(r.cs), str(r.ca), str(r.cb)],
                        days=days[w0:w1], net=[float(v) for v in N[w0:w1]], js=int(r.s) - w0, je=int(r.e) - w0))
    json.dump(out, open('sample.json', 'w')); print('sample', len(out), 'stocks', len({o['t'] for o in out}), 'brokers', len({o['b'] for o in out}))
