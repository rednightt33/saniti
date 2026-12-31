import json,sys,numpy as np, valid as V, chance as X
out={}
for tf in ('15m','30m','1h','4h'):
    ev,(T,O,H,L,C)=V.events(tf); n=len(C); p=np.r_[C[0],C[:-1]]; tr=np.maximum(H-L,np.maximum(abs(H-p),abs(L-p))); atr=np.convolve(tr,np.ones(14)/14)[:n]; I=np.arange(20,n-6); W=np.array([(C[I+k]-C[I])/atr[I] for k in range(1,6)]); lo,hi=W.min(0),W.max(0)
    d=np.array([e['d'] for e in ev]); y=np.array([e['held'] for e in ev],float); ch=np.array([np.mean(lo>=-x) if e['s']>0 else np.mean(hi<=x) for x,e in zip(d,ev)]); c=np.array([int(e['a'][0]+e['a'][1]+(e['d']>=.5)+e['a'][3]) for e in ev]); h={'15m':96,'30m':48,'1h':24,'4h':6}[tf]
    r=np.array([e['s']*(C[e['i']+h]/O[e['i']+1]-1)-V.FEE if e['i']+h<n else np.nan for e in ev]); rows=[]
    for lab,m in (('0-1',c<2),('2',c==2),('3',c==3),('4',c==4)): s=V.stat(r[m]); rows.append(dict(count=int(m.sum()),lab=lab,held=100*y[m].mean(),chance=100*ch[m].mean(),**s)); print(tf,lab,f"n {int(m.sum())} held {100*y[m].mean():.0f}% chance {100*ch[m].mean():.0f}% diff {100*(y-ch)[m].mean():+.1f} ±{196*(y-ch)[m].std()/m.sum()**.5:.1f} | 24 hours",V.fmt(s))
    out[tf]=rows
json.dump(out,open('final.json','w'))
