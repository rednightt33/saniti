import sys,io,contextlib; sys.path.insert(0,__import__('os').path.dirname(__file__))
with contextlib.redirect_stdout(io.StringIO()): from brakes import *
V=[('as now',{}),('cap 12',dict(cap=12)),('cap 9',dict(cap=9)),('half@10',dict(half=10)),('halt@20',dict(halt=20)),('halt@30',dict(halt=30)),('kill 5R',dict(kill=5)),('half@10 halt@20',dict(half=10,halt=20)),('half@10 halt@25',dict(half=10,halt=25)),('half@10 cap12',dict(half=10,cap=12)),('half@10 cap9',dict(half=10,cap=9)),('half@10 cap9 halt@25',dict(half=10,cap=9,halt=25)),('half@10 cap12 halt@25',dict(half=10,cap=12,halt=25)),('half@10 cap9 halt@20',dict(half=10,cap=9,halt=20)),('half@10 cap9 kill5',dict(half=10,cap=9,kill=5)),('half@10 cap9 coin',dict(half=10,cap=9,coin=True)),('half@10 cap9 halt25 kill5',dict(half=10,cap=9,halt=25,kill=5))]
print(f"{'':27}| no edge: DD med/worst, end med, 24h worst, halted | mixed (12 draws): DD, end, 24h, halted % | as counted")
for k,v in V:
    row=[]
    for kind in('none','mixed','counted'):
        Qs=[shifted(T,lambda s:0)] if kind=='none' else [T] if kind=='counted' else [shifted(T,(lambda e:lambda s:e[s])({i:random.Random(1000*d+i).choice([0,.2]) for i in live})) for d in range(12)]
        q=[run2(t,**v) for Q in Qs for t in Q.values()]
        row.append(f"{st.median(x['dd'] for x in q):4.0f}/{max(x['dd'] for x in q):3.0f} {st.median(x['eq'] for x in q):5.0f} {min(x['w24'] for x in q):5.1f} {100*sum(x['stop'] for x in q)/len(q):3.0f}%")
    print(f"{k:27}| "+' | '.join(row))
