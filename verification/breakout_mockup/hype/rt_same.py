import json,collections,numpy as np
X=json.load(open('/tmp/claude-0/s/880491391793/scratchpad/bq/hype/rt_app.json')); bad=n=0
for K,x in X.items():
    R=x['rows']; T=[r[0] for r in R]; H,L,C=[np.array([r[k] for r in R]) for k in (2,3,4)]; pc=np.r_[C[0],C[:-1]]; tr=np.maximum(H-L,np.maximum(abs(H-pc),abs(L-pc))); at={t:i for i,t in enumerate(T)}; I=[at[e[0]] for e in x['ev']]; fr=x['fr']
    for q,e in enumerate(x['ev']):
        i,s,lev=I[q],e[1],e[2]; a=tr[i-13:i+1].mean(); nxt=I[q+1] if q+1<len(I) else 10**9; left=s*(C[i]-lev)>=.5*a; r,k=0,None
        for j in range(i+1,min(i+21,len(C),nxt)):
            if s*(C[j]-lev)<0: r,k=-1,j-i; break
            if left and s*((L if s>0 else H)[j]-lev)<=.1*a: r,k=1,j-i; break
            left|=s*(C[j]-lev)>=.5*a
        w=[v for v in fr[max(0,i-299):i+1] if v is not None]; full=[v for v in fr[:i+1] if v is not None][-300:]; hot=0
        if fr[i] is not None and len(full)==300:
            v,m=collections.Counter(w).most_common(1)[0]; first=v if m>=30 else 0
            hot=int(fr[i]>np.percentile(full,80) and fr[i]>max(first,0)) if s>0 else int(fr[i]<np.percentile(full,20) and fr[i]<0)
        n+=1
        if (r,k)!=(e[3],e[4]) or hot!=e[5]: bad+=1; print(K,e,(r,k,hot)) if bad<8 else None
print('compared',n,'differ',bad)
