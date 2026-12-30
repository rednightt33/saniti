import json,gzip,glob,numpy as np,datetime as dt
F='/tmp/claude-0/s/880491391793/scratchpad/audit3/2/f/'
def coin(c):
    p=json.loads(gzip.open(glob.glob(F+f'intraday__CRYPTO__{c}__1h*')[0]).read()); q=json.load(open(F+f'{c}-1h.json')); assert p['t']==q['t']
    g=lambda a:np.array([np.nan if x is None else x for x in a],float)
    return dict(t=p['t'],h=g(p['h']),l=g(p['l']),c=g(p['c']),fu=g(q['fu']),oi=g(q['oi']),ls=g(q['ls']),fr=g(q['fr']),lo=g(q['lo'])*g(q['c']),sh=g(q['sh'])*g(q['c']))
def stock():
    D='/tmp/claude-0/s/880491391793/scratchpad/l11/look-data/'; px={r[0]:r for r in json.load(open(D+'px_BBRI.json'))['rows']}; tf={r[0]:r for r in json.load(open('data/tf_BBRI.json'))}
    fo,br={}, {}
    for d,b,i,m,bv,sv,*_ in json.load(open(D+'bk_BBRI.json'))['rows']:
        if m!='Regular': continue
        if i=='Foreign': fo[d]=fo.get(d,0)+bv-sv
        br.setdefault(d,{}); br[d][b]=br[d].get(b,0)+bv-sv
    ks=[k for k in sorted(px) if k in tf and k in fo]; 
    def top(d): v=sorted(br[d].values(),key=abs)[-10:]; return sum(v)
    return dict(t=ks,h=np.array([px[k][2] for k in ks],float),l=np.array([px[k][3] for k in ks],float),c=np.array([px[k][4] for k in ks],float),v=np.array([px[k][4]*px[k][5] for k in ks],float),
      fu=np.array([float(tf[k][1])-float(tf[k][2]) for k in ks]),fo=np.array([fo[k] for k in ks],float),top=np.array([top(k) for k in ks],float))
def roll(v,n): 
    o=np.full(len(v),np.nan)
    for i in range(n-1,len(v)): o[i]=np.nansum(v[i-n+1:i+1])
    return o
def pct(v,n,q):
    o=np.full(len(v),np.nan)
    for i in range(n-1,len(v)): o[i]=np.nanpercentile(v[i-n+1:i+1],q)
    return o
def recent(b,m):
    o=np.zeros(len(b),bool)
    for i in range(len(b)): o[i]=b[max(0,i-m+1):i+1].any()
    return o
def absorbed(x,ret,N=300,q=95,moved=.25):
    n=len(x); big=np.zeros(n)
    for i in range(N,n):
        a,b=x[i-N:i],ret[i-N:i]; k=np.isfinite(a)&np.isfinite(b); a,b=a[k],b[k]
        if (a*a).sum()<=0 or (a*b).sum()<=0 or not np.isfinite(x[i]*ret[i]): continue
        e=(a*b).sum()/(a*a).sum()*x[i]; 
        if abs(x[i])>np.percentile(np.abs(a),q) and ret[i]/e<moved: big[i]=np.sign(x[i])
    return big
def score(D,kind,ma=50,z=2.0,trend=20,flow=5,near=5,hist=300,seen=5,left=.5):
    c,h,l=D['c'],D['h'],D['l']; n=len(c); ret=np.r_[np.nan,c[1:]/c[:-1]-1]
    m=np.full(n,np.nan); sd=m.copy()
    for i in range(ma-1,n): w=c[i-ma+1:i+1]; m[i]=w.mean(); sd[i]=w.std()
    dist=(c-m)/sd; f=roll(D['fu'],flow); big=absorbed(D['fu'],ret,min(hist,300 if kind=='coin' else 120))
    out={}
    for s,name in ((1,'buy'),(-1,'sell')):
        far=recent(s*dist>=z,seen)
        # fading: price made the trend's extreme in the last `near` candles, the flow of the last `flow` is under half of its best in the trend
        ext=h if s>0 else -l; new=np.zeros(n,bool); fade=np.zeros(n,bool)
        for i in range(trend,n):
            w=ext[i-trend+1:i+1]; new[i]=w[-near:].max()>=w.max(); best=np.nanmax(s*f[i-trend+1:i+1]); fade[i]=new[i] and best>0 and s*f[i]<=left*best
        held=recent(big==s,seen); ev={'fading':fade,'held':held}
        if kind=='coin':
            doi=np.r_[np.full(trend//2,np.nan),D['oi'][trend//2:]/D['oi'][:-(trend//2)]-1]; dc=np.r_[np.full(trend//2,np.nan),c[trend//2:]/c[:-(trend//2)]-1]
            ev['closing']=(s*dc>0)&(doi<0)&(doi<=pct(doi,hist,20))
            liq=D['sh'] if s>0 else D['lo']; ev['liq']=recent((liq>pct(liq,hist,97))&(liq>0),seen)
            lo=100*D['ls']/(1+D['ls']); fr=D['fr']
            ev['crowd']=recent((fr>pct(fr,hist,95)) | (lo>pct(lo,hist,95)),seen) if s>0 else recent((fr<pct(fr,hist,5)) | (lo<pct(lo,hist,5)),seen)
        else:
            H=120
            fo=roll(D['fo'],flow); tp=roll(D['top'],flow); v=D['v']
            ev['volume']=recent(v>pct(v,H,95),seen); ev['foreign']=(s*fo<0)&(-s*fo>=pct(-s*fo,H,80)); ev['brokers']=(s*tp<0)&(-s*tp>=pct(-s*tp,H,80))
        out[name]=dict(far=far,**ev,score=np.where(far,sum(e.astype(int) for e in ev.values()),0))
    return out
if __name__=='__main__':
    for name,D,k in (('HYPE',coin('HYPE'),'coin'),('BTC',coin('BTC'),'coin'),('BBRI',stock(),'stock')):
        o=score(D,k); n=len(D['c'])
        for s in ('buy','sell'):
            e=o[s]; print(name,n,s,'far %.1f%%'%(100*e['far'].mean()),{x:round(100*v[e['far']].mean()) for x,v in e.items() if x not in('far','score')},'score',np.bincount(e['score'].astype(int),minlength=6)/n*100//.1/10,'episodes>=3',int(((e['score'][1:]>=3)&(e['score'][:-1]<3)).sum()))
