import json,sys,numpy as np, valid as V, chance as X
P=json.load(open('v2.json')); SH=json.load(open('shares.json'))
def feat(tf):
    r=V.R[tf]; a=[np.array([np.nan if x[k] is None else x[k] for x in r],float) for k in range(11)]; T,O,H,L,C,_,fu,fv,oi,su,fc=a; ch=np.r_[np.nan,oi[1:]/oi[:-1]-1]; return T,O,H,L,C,V.line(fu,80),V.line(fv,80),V.line(ch,70)
def score(name,ev,O,H,L,C,F=None,h=24,fee=.001,start=20):
    n=len(C); p=np.r_[C[0],C[:-1]]; tr=np.maximum(H-L,np.maximum(abs(H-p),abs(L-p))); atr=np.array([np.nan if i<14 else tr[i-13:i+1].mean() for i in range(n)]); I=np.arange(start,n-6); W=np.array([(C[I+k]-C[I])/atr[I] for k in range(1,6)]); lo,hi=np.nanmin(W,0),np.nanmax(W,0); out=[]
    for i,s,lev in ev:
        if i+6>n or not atr[i]>0: continue
        d=s*(C[i]-lev)/atr[i]; held=all(s*(C[j]-lev)>=0 for j in range(i+1,i+6)); c=np.mean(lo>=-d) if s>0 else np.mean(hi<=d); k=None if F is None or np.isnan([F[0][i],F[1][i],F[2][i]]).any() else int(F[0][i]*s==1)+int(F[1][i]==1)+int(d>=.5)+int(F[2][i]==1); out.append((held,c,d,s*(C[i+h]/O[i+1]-1)-fee if i+h<n else np.nan,k))
    return out
def show(name,z):
    y,c,d,r=(np.array([q[j] for q in z],float) for j in range(4)); print(f'{name:22s} n {len(z):4d} held {100*y.mean():.0f}% chance {100*c.mean():.0f}% diff {100*(y-c).mean():+.1f} ±{196*(y-c).std()/len(y)**.5:.1f} | {V.fmt(V.stat(r))}')
if __name__=='__main__':
    for tf in sys.argv[1].split(','):
        T,O,H,L,C,*F=feat(tf); z=score(tf,P[tf]['ev'],O,H,L,C,F); show('V2 '+tf,z); v1,_=V.events(tf); show('V1 '+tf,score(tf,[(e['i'],e['s'],e['lev']) for e in v1],O,H,L,C,F))
        for lab,g in (('0-1',lambda k:k<2),('2',lambda k:k==2),('3-4',lambda k:k>2)): 
            w=[q for q in z if q[4] is not None and g(q[4])]
            if len(w)>5: show(f'   V2, {lab} supports',w)
    if len(sys.argv)>2:
        a=[];b=[]
        for K,x in SH.items(): O,H,L,C=np.array(x['px'],float).T; n0=max(20,len(C)-900); a+=score(K,[e for e in P['S:'+K]['ev'] if e[0]>=n0],O,H,L,C,None,10,.004,n0); b+=score(K,[(e[0],e[1],e[2]) for e in x['ev']],O,H,L,C,None,10,.004,n0)
        show('V2 17 shares, 10 days',a); show('V1 17 shares, 10 days',b)
