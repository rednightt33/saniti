import json,sys
from proto import *
from proto2 import absR
def fade(D,x,s,trend=20,flow=5,near=5,left=.5):
    f=roll(x,flow); ext=D['h'] if s>0 else -D['l']; n=len(ext); r=np.zeros(n,bool)
    for i in range(trend,n): w=ext[i-trend+1:i+1]; best=np.nanmax(s*f[i-trend+1:i+1]); r[i]=w[-near:].max()>=w.max() and best>0 and s*f[i]<=left*best
    return r
def build(D,kind):
    o=score(D,kind); n=len(D['c']); H=300 if kind=='coin' else 120; out={}
    for s,nm in ((1,'buy'),(-1,'sell')):
        e=o[nm]; held=recent(absR(D['fu'],D['c'],1,H,90,.5)==s,5)
        ev=[e['fading'],held]+([e['closing'],e['liq'],e['crowd']] if kind=='coin' else [e['volume'],fade(D,D['fo'],s),fade(D,D['top'],s)])
        out[nm]=dict(far=e['far'],ev=ev,score=np.where(e['far'],sum(v.astype(int) for v in ev),0))
    return out
def marks(sc,at=3,gap=5):          # the first candle that reaches the limit; again only after the score was under it for `gap` candles
    m=np.zeros(len(sc),int); last=-99
    for i in range(len(sc)):
        if sc[i]>=at:
            if i-last>gap: m[i]=sc[i]
            last=i
    return m
if __name__=='__main__':
    for name,D,k in (('HYPE',coin('HYPE'),'coin'),('BBRI',stock(),'stock')):
        o=build(D,k); n=len(D['c']); mb,ms=marks(o['buy']['score']),marks(o['sell']['score']); print(name,'marks',(mb>0).sum(),(ms>0).sum(),'of',n)
        json.dump(dict(t=D['t'],b=[int(x) for x in o['buy']['score']],s=[int(x) for x in o['sell']['score']],fb=[int(x) for x in o['buy']['far']],fs=[int(x) for x in o['sell']['far']],
          eb=[[int(v[i]) for v in o['buy']['ev']] for i in range(n)],es=[[int(v[i]) for v in o['sell']['ev']] for i in range(n)],mb=[int(x) for x in mb],ms=[int(x) for x in ms]),open(f'data/exh_{name}.json','w'))
        W=150; best=sorted(((min((mb[e-W:e]>0).sum(),4)+min((ms[e-W:e]>0).sum(),4)-abs((mb[e-W:e]>0).sum()-(ms[e-W:e]>0).sum())*.5+(o['buy']['score'][e-W:e].max()>=4)+(o['sell']['score'][e-W:e].max()>=4),e) for e in range(n-W*30 if k=='coin' else W,n+1,12)),reverse=True)[:8]
        f=(lambda i:dt.datetime.fromtimestamp(D['t'][i],dt.timezone.utc).strftime('%m-%d %H')) if k=='coin' else (lambda i:D['t'][i])
        for q,e in best: print(q,f(e-1),e,'B',[f(i) for i in range(e-W,e) if mb[i]],'S',[f(i) for i in range(e-W,e) if ms[i]])
        print('last window B',[f(i) for i in range(n-W,n) if mb[i]],'S',[f(i) for i in range(n-W,n) if ms[i]])
