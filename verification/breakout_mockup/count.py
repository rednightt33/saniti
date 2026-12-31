"""the breakouts, their supports, how they ended and the absorbed days, from the definitions, counted apart from the page"""
import json,collections,gzip,glob
S='/tmp/claude-0/s/880491391793/scratchpad/bq/'; rd=lambda f:json.load(open(S+'data/'+f))['rows']; O=json.load(open(S+'out.json'))
def pctl(w,q): s=sorted(w); f=(len(s)-1)*q/100; k=int(f); return s[k]+((s[k+1] if k+1<len(s) else s[k])-s[k])*(f-k)
def line(v,q,N):      # 1 above the q-th percentile of its last N values, -1 below the (100-q)-th, None: too few
    out=[None]*len(v); w=[]
    for i,x in enumerate(v):
        if x is None: continue
        w.append(x); 
        if len(w)>=N: a=w[-N:]; out[i]=1 if x>pctl(a,q) else -1 if x<pctl(a,100-q) else 0
    return out
def run(H,L,C,sup,n0=20,hold=5):
    brk=[];ends=[];now=None;last={1:-9**9,-1:-9**9}
    for i in range(n0,len(C)):
        hi=max(H[i-n0:i]); lo=min(L[i-n0:i]); s=1 if C[i]>hi else -1 if C[i]<lo else 0
        if s and not(now and now[1]==s) and i-last[s]>hold:
            bits=miss=0
            for k,f in enumerate(sup):
                x=f(i,s)
                if x is None: miss|=1<<k
                elif x: bits|=1<<k
            now=(i,s,hi if s>0 else lo); brk.append([i,s,bits,miss,now[2]])
        if s: last[s]=i
        if not now: continue
        if now[1]*(C[i]-now[2])<0: ends.append([i,-1]); last[now[1]]=-9**9; now=None
        elif i-now[0]>=hold: ends.append([i,1]); now=None
    return brk,ends
close=lambda H,L,C:(lambda i,s:(H[i]-C[i] if s>0 else C[i]-L[i])<=.25*(H[i]-L[i])+1e-12)
to=lambda v,side:(lambda i,s:None if v[i] is None else v[i]==(s if side else 1))
def told(name,mine,page): print(name,'counted',len(mine),'page',len(page),'differ',sum(a!=b for a,b in zip(mine,page))+abs(len(mine)-len(page)),[x for x in zip(mine,page) if x[0]!=x[1]][:2])
px=rd('px_BBRI.json'); T={r[0]:i for i,r in enumerate(px)}; n=len(px); H,L,C,V=([r[k] for r in px] for k in (2,3,4,5)); net=[None]*n
for d,b,s,*_ in rd('tfd_BBRI.json'):
    if d in T: net[T[d]]=b-s
day=collections.defaultdict(lambda:collections.defaultdict(float)); has=set()
for d,b,i,m,bv,sv,*_ in rd('bk_BBRI.json'):
    if d in T:
        has.add(T[d])
        if m=='Regular': day[T[d]][(b,i)]+=bv-sv
f0=min(has); side=[None]*n; fo=[None]*n
for t in range(n):
    if t not in has or t-4<f0: continue
    tot=collections.Counter(); g=0
    for k in range(t-4,t+1):
        for (b,i),v in day[k].items(): tot[b]+=v; g+=v if i=='Foreign' else 0
    v=sorted(tot.values()); side[t]=sum(x for x in v[-3:] if x>0)+sum(x for x in v[:3] if x<0); fo[t]=g
b,e=run(H,L,C,[to(line(net,80,120),1),to(line([c*v for c,v in zip(C,V)],80,120),0),close(H,L,C),to(line(side,70,120),1),to(line(fo,70,120),1)])
told('BBRI breakouts',b,O['share']['brk']); told('BBRI ends',e,O['share']['ends'])
known=[t for t in range(1,n) if net[t] is not None]; ab=[]
for j,t in enumerate(known):
    if j<120: continue
    w=known[j-120:j]; r=lambda k:100*(C[k]/C[k-1]-1); xy=sum(net[k]*r(k) for k in w); xx=sum(net[k]**2 for k in w)
    if xy<=0 or abs(net[t])<=pctl([abs(net[k]) for k in w],90) or r(t)/(xy/xx*net[t])>=.5: continue
    s=-1 if net[t]>0 else 1; tot=collections.Counter()
    for (bb,i),v in day[t].items(): tot[bb]+=v
    a=sorted((s*v,bb) for bb,v in tot.items() if s*v>0)[::-1]; ab.append([t,[x[1] for x in a[:3]],round(sum(x[0] for x in a[:3])/sum(x[0] for x in a),4)])
told('BBRI absorbed days',ab,[[x[0],[y[0] for y in x[4]],round(x[5],4)] for x in O['ab']])
D=json.loads(gzip.open(glob.glob('/tmp/claude-0/s/880491391793/scratchpad/audit3/2/f/deriv__CRYPTO__HYPE__1h-*')[0]).read()); q=rd('aix_CRYPTO_HYPE_1h.json'); H,L,C=([r[k] for r in q] for k in (2,3,4)); oi=D['oi']; ch=[None]+[None if a is None or not b else a/b-1 for a,b in zip(oi[1:],oi)]
b,e=run(H,L,C,[to(line(D['fu'],80,300),1),to(line(D['fv'],80,300),0),close(H,L,C),to(line(ch,70,300),0),to(line(D['su'],70,300),1)]); told('HYPE 1h breakouts',b,O['coin']['brk']); told('HYPE 1h ends',e,O['coin']['ends'])
