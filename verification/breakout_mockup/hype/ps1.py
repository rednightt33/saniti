"""the three ways to set the level side by side: V1 range of 20 candles, Price Structure version 1 (I61) and version 2 (I64); months, held against chance, 24 h (10 days) after fee"""
import json,numpy as np, valid as V, v2 as W
A=json.load(open('ps1.json')); B=W.P
def line(n,z,m):
    y,c,d,r=(np.array([q[j] for q in z],float) for j in range(4)); print(f'{n:26s} n {len(z):4d} a month {len(z)/m:5.1f} held {100*y.mean():.0f}% chance {100*c.mean():.0f}% | {V.fmt(V.stat(r))}')
for tf,h in (('1h',24),('4h',6)):
    T,O,H,L,C,*F=W.feat(tf); m=(T[-1]-T[0])/2629800; v1,_=V.events(tf)
    for n,ev in (('range 20 candles',[(e['i'],e['s'],e['lev']) for e in v1]),('Price Structure V1',A[tf]['ev']),('Price Structure V2',B[tf]['ev'])): line(f'HYPE {tf} {n}',W.score(tf,ev,O,H,L,C,None,h),m)
    a={(e[0],e[1]) for e in A[tf]['ev']}; b={(e[0],e[1]) for e in B[tf]['ev']}; print('   both versions break on the same candle',len(a&b),'only V1',len(a-b),'only V2',len(b-a))
z={k:[] for k in 'ab'}; M=0
for K,x in W.SH.items():
    O,H,L,C=np.array(x['px'],float).T; n0=max(20,min([e[0] for e in x['ev']] or [20])); M+=(len(C)-n0)/20.5
    for k,P in (('a',A),('b',B)): z[k]+=W.score(K,[e for e in P['S:'+K]['ev'] if e[0]>=n0],O,H,L,C,None,10,.004,n0)
line('17 shares V1 structure',z['a'],M); line('17 shares V2 structure',z['b'],M)
n=len(W.SH['TLKM']['px']); print('TLKM last 250 days: V1',sum(e[0]>=n-250 for e in A['S:TLKM']['ev']),'V2',sum(e[0]>=n-250 for e in B['S:TLKM']['ev']))
