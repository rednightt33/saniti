import json, os, sys
from collections import defaultdict
D=os.environ['DATA'].rstrip('/')+'/'; N=int(os.environ.get('N','20'))
def corr(a,b):
    n=len(a); ma=sum(a)/n; mb=sum(b)/n; c=sum((x-ma)*(y-mb) for x,y in zip(a,b)); return c/((sum((x-ma)**2 for x in a)*sum((y-mb)**2 for y in b))**.5 or 1)
A=[];V=[];runs=0;rows=[]
for K in sorted(os.listdir(D)):
    rd=lambda f:json.load(open(f'{D}{K}/{f}_{K}.json'))['rows']; px=rd('px'); at={r[0]:i for i,r in enumerate(px)}; C=[r[4] for r in px]; day=defaultdict(list)
    for d,b,i,m,bv,sv,bl,sl,*_ in rd('bk'):
        if m=='Regular' and d in at: day[at[d]].append((b+i[0],bv,sv,bl*100,sl*100))
    out={}; ts=sorted(day)
    for k in range(N-1,len(ts)):
        lots=defaultdict(list)
        for t in ts[k-N+1:k+1]:
            for w,bv,sv,bl,sl in day[t]:
                q=bl-sl
                if q>0: lots[w].append([bv/bl if bl else 0,q])
                elif q<0 and lots[w]:
                    held=sum(x[1] for x in lots[w]); f=max(0,1+q/held) if held else 0
                    for x in lots[w]: x[1]*=f
        t=ts[k]; c=C[t]; tot=los=0
        for L in lots.values():
            for p,q in L:
                tot+=p*q; los+=p*q*(p>c)
        bv=sum(x[1] for u in ts[k-N+1:k+1] for x in day[u]); bl=sum(x[3] for u in ts[k-N+1:k+1] for x in day[u]); out[t]=(100*los/tot if tot else None, 100*(c/(bv/bl)-1) if bl else None)
    v=[(t,)+o for t,o in out.items() if o[0] is not None]
    if not v: continue
    a=[x[1] for x in v]; A+=a; V+=[x[2] for x in v]; hi=sum(x>=90 for x in a); lo=sum(x<=10 for x in a); rows.append((K,len(a),round(sum(a)/len(a)),hi,lo,round(a[-1]),px[v[-1][0]][0]))
for r in rows: print('%-5s days %4d  mean %3d%%  >=90%%: %3d  <=10%%: %3d  newest %3d%% (%s)'%r)
print('all',len(A),'mean',round(sum(A)/len(A)),'>=90',round(100*sum(x>=90 for x in A)/len(A),1),'% <=10',round(100*sum(x<=10 for x in A)/len(A),1),'% corr with price vs 20d average buy',round(corr(A,V),2))
