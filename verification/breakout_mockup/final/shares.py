"""Breakout Quality and Absorption of the shares, counted apart from the page, from the definitions: DATA=<folder of real rows> OUT=<what shares.mjs wrote>"""
import json,os,collections
D=os.environ['DATA']+'/'; A=json.load(open(os.environ['OUT'])); n=bad=0; seen=collections.Counter()
def pc(w,q): s=sorted(w); f=(len(s)-1)*q/100; k=int(f); return s[k]+((s[k+1] if k+1<len(s) else s[k])-s[k])*(f-k)
for K,app in A.items():
    rd=lambda f:json.load(open(f'{D}{K}/{f}_{K}.json'))['rows']; px=rd('px'); N=len(px); T={r[0]:i for i,r in enumerate(px)}; C=[];
    for r in px: C.append(r[4] if r[4] is not None else (C[-1] if C else 0))
    H=[r[2] if r[2] is not None else C[i] for i,r in enumerate(px)]; L=[r[3] if r[3] is not None else C[i] for i,r in enumerate(px)]; net=[None]*N
    for d,b,s,*_ in rd('tfd'):
        if d in T: net[T[d]]=b-s
    day=[collections.defaultdict(float) for _ in range(N)]; has=[False]*N
    for d,b,i,m,bv,sv,*_ in rd('bk'):
        if d in T:
            has[T[d]]=True
            if m=='Regular': day[T[d]][(b,i)]+=bv-sv
    first=has.index(True) if True in has else N; worth=[None if r[5] is None else C[i]*r[5] for i,r in enumerate(px)]
    def five(t):
        if not has[t] or t-4<first: return None,None
        by=collections.defaultdict(float); f=0
        for k in range(t-4,t+1):
            for (b,i),v in day[k].items(): by[b]+=v; f+=v if i=='Foreign' else 0
        v=sorted(by.values(),reverse=True); return sum(x for x in v[:3] if x>0)+sum(x for x in v[-3:] if x<0 and v.index(x)>=0),f
    B=[five(t) for t in range(N)]; brok=[x[0] for x in B]; fo=[x[1] for x in B]
    def last(v,i,m=120):
        w=[]; k=i
        while k>=0 and len(w)<m:
            if v[k] is not None: w.append(v[k])
            k-=1
        return w if len(w)==m else None
    tr=[max(H[i]-L[i],abs(H[i]-C[max(0,i-1)]),abs(L[i]-C[max(0,i-1)])) for i in range(N)]; atr=lambda i:sum(tr[i-13:i+1])/14 if i>=14 else None
    def far(v,i,s,q):      # None: cannot be known
        if v[i] is None: return None
        w=last(v,i); return None if w is None else (v[i]>pc(w,q) if s>0 else v[i]<pc(w,100-q))
    def judge(i,s,lev,nxt):
        a=atr(i); w=last(worth,i); sup=[far(net,i,s,80),None if worth[i] is None or w is None else worth[i]>pc(w,80),None if a is None else s*(C[i]-lev)/a>=.5-1e-9,far(brok,i,s,70),far(fo,i,s,70)]
        bits=sum(1<<k for k,x in enumerate(sup) if x); miss=sum(1<<k for k,x in enumerate(sup) if x is None); end=0
        for j in range(i+1,min(i+6,N)):
            if j>=nxt: break
            if s*(C[j]-lev)<0: end=-1; break
            if j-i==5: end=1
        r,k=0,None; left=a is not None and s*(C[i]-lev)>=(.5-1e-9)*a
        for j in range(i+1,min(i+21,N,nxt)):
            if s*(C[j]-lev)<0: r,k=(-1,j-i) if left else (0,None); break      # it never left the level: no retest to lose (ERRORS M1846)
            if left and s*((L if s>0 else H)[j]-lev)<=(.1+1e-9)*(a or 0): r,k=1,j-i; break
            left|=a is not None and s*(C[j]-lev)>=(.5-1e-9)*a
        return [bits,miss,end,r,k]
    ev=[]; now=None; lst={1:-9**9,-1:-9**9}
    for i in range(20,N):
        hi,lo=max(H[i-20:i]),min(L[i-20:i]); s=1 if C[i]>hi else -1 if C[i]<lo else 0
        if s and not(now and now[1]==s) and i-lst[s]>5: now=(i,s,hi if s>0 else lo); ev.append(now)
        if s: lst[s]=i
        if now:
            if now[1]*(C[i]-now[2])<0: lst[now[1]]=-9**9; now=None
            elif i-now[0]>=5: now=None
    if [tuple(e[:3]) for e in app['v1']]!=ev: bad+=1; print(K,'V1 begins differ',len(ev),len(app['v1']))
    for name in ('v1','v2'):
        E=app[name]
        for q,e in enumerate(E):
            nxt=E[q+1][0] if q+1<len(E) else 10**9; w=judge(e[0],e[1],e[2],nxt); n+=1; seen[name]+=1; seen['retest held']+=e[6]>0
            if w!=e[3:]: bad+=1; print(K,name,px[e[0]][0],e,w) if bad<9 else None
    # the days without a breakout (UD1107): each support by that day alone, 1 to the buying side, -1 to the selling side, a large volume to the side of the day's price
    for i,x in app['quiet']:
        way=lambda v,q:None if far(v,i,1,q) is None else 1 if far(v,i,1,q) else -1 if far(v,i,-1,q) else 0; w=last(worth,i); d=C[i]-C[i-1]
        want=[way(net,80),None if worth[i] is None or w is None else 0 if worth[i]<=pc(w,80) else (d>0)-(d<0),0 if atr(i) is not None else None,way(brok,70),way(fo,70)]; n+=1; seen['quiet days']+=1; seen['their supports']+=sum(1 for y in want if y)
        if want!=x: bad+=1; print(K,'quiet',px[i][0],x,want) if bad<9 else None
    got=[]; ret=[None]+[C[i]/C[i-1]-1 if C[i-1] else None for i in range(1,N)]
    for i in range(1,N):
        if net[i] is None: continue
        w=[]; k=i-1
        while k>0 and len(w)<120:
            if net[k] is not None and ret[k] is not None: w.append(k)
            k-=1
        if len(w)<120: continue
        xx=sum(net[k]**2 for k in w); b=sum(net[k]*ret[k] for k in w)/xx if xx else 0
        if b>0 and abs(net[i])>pc([abs(net[k]) for k in w],90) and ret[i]/(b*net[i])<.5:
            s=-1 if net[i]>0 else 1; by=collections.defaultdict(float)
            for (c,_),v in day[i].items(): by[c]+=v
            t=sorted(((c,s*v) for c,v in by.items() if s*v>0),key=lambda x:-x[1]); tot=sum(v for _,v in t); got.append([i,-s,[c for c,_ in t[:3]],round(sum(v for _,v in t[:3])/tot,6) if tot else 0])
    n+=max(len(got),len(app['abs'])); seen['absorbed']+=len(got)
    if got!=app['abs']: d=[x for x in got if x not in app['abs']]+[x for x in app['abs'] if x not in got]; bad+=len(d); print(K,'absorbed differ',len(got),len(app['abs']),d[:2])
print('compared',n,'differ',bad,dict(seen))
