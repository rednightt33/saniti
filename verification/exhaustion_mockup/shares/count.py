# the share's five signs from the owner's definitions, counted apart from the page (page.mjs), on a share's real rows: python3 count.py <TICKER> <FOLDER of rows.py>
import json,collections,numpy as np
import sys; K=sys.argv[1]; S=sys.argv[2]+'/'; rd=lambda f:json.load(open(S+''+K+'/'+f.replace('BBRI',K)))['rows']
px=rd('px_BBRI.json'); T=[r[0] for r in px]; n=len(T); at={d:i for i,d in enumerate(T)}; H,L,C,V=(np.array([r[k] for r in px],float) for k in (2,3,4,5)); net=np.full(n,np.nan)
for d,b,s,*_ in rd('tfd_BBRI.json'):
    if d in at: net[at[d]]=b-s
day=collections.defaultdict(lambda:collections.defaultdict(float)); has=np.zeros(n,bool); fo=np.full(n,np.nan)
for d,b,i,m,bv,sv,*_ in rd('bk_BBRI.json'):
    if d not in at: continue
    has[at[d]]=True
    if m=='Regular': day[at[d]][(b,i)]+=bv-sv
for t in range(n):
    if has[t]: fo[t]=sum(v for (b,i),v in day[t].items() if i=='Foreign')
roll=lambda x,R:np.array([np.nan if t<R-1 else x[t-R+1:t+1].sum() for t in range(n)])
def cohort(s,top,inv,R=5):
    out=np.full(n,np.nan)
    for t in range(n):
        if t<R-1 or not has[t]: continue
        tot=collections.Counter()
        for k in range(t-R+1,t+1):
            for (b,i),v in day[k].items():
                if i in inv: tot[b]+=v
        out[t]=sum(sorted((s*v for v in tot.values()),reverse=True)[:top][j] for j in range(min(top,len(tot))) if sorted((s*v for v in tot.values()),reverse=True)[j]>0) if top else s*sum(tot.values())
    return out
def fade(own,s,left=.5,TR=20,M=5):
    ext=H if s>0 else -L; r=np.zeros(n,int)
    for t in range(n):
        if t<TR or np.isnan(own[t]): r[t]=-1; continue
        w=ext[t-TR+1:t+1]; f=own[t-TR+1:t+1]; new=w[-M:].max()>=w.max(); most=np.nanmax(f); r[t]=0 if not new else 1 if most>0 and own[t]<=left*most else -1 if np.isnan(f).any() else 0
    return r
def lately(v,m=5):
    return np.array([1 if (v[max(0,t-m+1):t+1]==1).any() else -1 if (v[max(0,t-m+1):t+1]==-1).any() else 0 for t in range(n)])
ret=np.r_[np.nan,C[1:]/C[:-1]-1]; held=np.full(n,-1); val=C*V; vol=np.full(n,-1); known=[t for t in range(n) if not np.isnan(net[t]) and not np.isnan(ret[t])]
for j,t in enumerate(known):
    if j<120: continue
    w=known[j-120:j]; a,b=net[w],ret[w]; e=(a*b).sum()/(a*a).sum()*net[t]
    if (a*b).sum()<=0: continue
    held[t]=int(abs(net[t])>np.percentile(np.abs(a),90) and ret[t]/e<.5)
for t in range(119,n): vol[t]=int(val[t]>np.percentile(val[t-119:t+1],95))
z=np.full(n,np.nan)
for t in range(49,n): w=C[t-49:t+1]; z[t]=(C[t]-w.mean())/w.std()
page=json.load(open(S+''+K+'/page.json')); flow=roll(net,5); fr=roll(fo,5)
for name,top,inv in (('base',3,('Foreign','Domestic')),('ten',10,('Foreign','Domestic')),('foreign',3,('Foreign',)),('all',0,('Domestic',))):
    off=0; cells=0; first=[]
    for s,k,q in ((1,'b','eb'),(-1,'s','es')):
        near=lately((s*z>=2-1e-6).astype(int))==1; hs=np.where(held==1,(s*net>0).astype(int),held); vs=np.array([vol[t] if vol[t]<1 else int(s*(C[t]-C[max(0,t-5)])>0) for t in range(n)])
        sg=[fade(s*flow,s),lately(hs),lately(vs),fade(cohort(s,top,inv),s),fade(s*fr,s)]
        for t in range(n):
            v=page[name][k][t]
            if v is None: continue
            cells+=1; bits=sum(1<<j for j in range(5) if sg[j][t]==1); c=bin(bits).count('1') if near[t] else 0
            if bits!=page[name][q][t] or c!=abs(v):
                off+=1
                if len(first)<4: first.append((T[t],k,format(bits,'05b'),format(page[name][q][t],'05b'),c,v))
    print(name,'days compared',cells,'differ',off,first)
