import json,sys,numpy as np, valid as V, chance as X, v2 as W
out={}
def row(z,months): 
    y,c,d,r=(np.array([q[j] for q in z],float) for j in range(4)); s=V.stat(r); return dict(count=len(z),month=len(z)/months,held=100*y.mean(),chance=100*c.mean(),win=s['win'],aw=s['aw'],al=s['al'],exp=s['exp'],ci=s['ci'],pf=s['pf'])
for tf,h in (('15m',96),('30m',48),('1h',24),('4h',6)):
    T,O,H,L,C,*F=W.feat(tf); m=(T[-1]-T[0])/2629800; v1,_=V.events(tf); out[tf]=[row(W.score(tf,[(e['i'],e['s'],e['lev']) for e in v1],O,H,L,C,None,h),m),row(W.score(tf,W.P[tf]['ev'],O,H,L,C,None,h),m)]
a=[];b=[];M=0
for K,x in W.SH.items():
    O,H,L,C=np.array(x['px'],float).T; n0=max(20,min([e[0] for e in x['ev']] or [20])); a+=W.score(K,[(e[0],e[1],e[2]) for e in x['ev']],O,H,L,C,None,10,.004,n0); b+=W.score(K,[e for e in W.P['S:'+K]['ev'] if e[0]>=n0],O,H,L,C,None,10,.004,n0); M+=(len(C)-n0)/20.5
out['shares']=[row(a,M),row(b,M)]
for k,v in out.items():
    for n,r in zip(('V1','V2'),v): print(k,n,{a:round(b,2) for a,b in r.items()})
json.dump(out,open('final2.json','w'))
