"""Breakout Quality on HYPE's whole history: does the number of supports say whether a breakout holds, does it still when the distance from the level is taken out, and is there money in it"""
import json,sys,bisect,numpy as np,datetime as dt
R=json.load(open('/tmp/claude-0/s/880491391793/scratchpad/bq/hype/rows.json')); FEE=.001; LEN,HOLD,N=20,5,300
def line(v,q):
    n=len(v); out=np.full(n,np.nan); w=[]; srt=[]
    for i,x in enumerate(v):
        if x is None or x!=x: continue
        w.append(x); bisect.insort(srt,x)
        if len(w)>N: srt.pop(bisect.bisect_left(srt,w[-N-1]))
        if len(w)>=N:
            p=lambda q:(lambda f:srt[int(f)]+(srt[min(int(f)+1,N-1)]-srt[int(f)])*(f-int(f)))((N-1)*q/100)
            out[i]=1 if x>p(q) else -1 if x<p(100-q) else 0
    return out
def events(tf):
    r=R[tf]; T,O,H,L,C,V,fu,fv,oi,su,fc=[np.array([np.nan if x[k] is None else x[k] for x in r],float) for k in range(11)]; n=len(T)
    ch=np.r_[np.nan,oi[1:]/oi[:-1]-1]; F,Vo,Oi,Sp=line(fu,80),line(fv,80),line(ch,70),line(su,70); tr=np.maximum(H-L,np.maximum(abs(H-np.r_[C[0],C[:-1]]),abs(L-np.r_[C[0],C[:-1]]))); atr=np.array([np.nan if i<14 else tr[i-13:i+1].mean() for i in range(n)])
    ev=[];now=None;last={1:-9**9,-1:-9**9}
    for i in range(LEN,n):
        hi=H[i-LEN:i].max(); lo=L[i-LEN:i].min(); s=1 if C[i]>hi else -1 if C[i]<lo else 0
        if s and not(now and now['s']==s) and i-last[s]>HOLD:
            lev=hi if s>0 else lo; rg=H[i]-L[i]; now=dict(i=i,s=s,lev=lev,t=T[i],d=s*(C[i]-lev)/atr[i],flow=F[i]*s,vol=Vo[i],close=float((H[i]-C[i] if s>0 else C[i]-L[i])<=.25*rg+1e-12),oi=Oi[i],spot=Sp[i]*s,held=None); ev.append(now)
        if s: last[s]=i
        if not now: continue
        if now['s']*(C[i]-now['lev'])<0: now['held']=0; now['end']=i; last[now['s']]=-9**9; now=None
        elif i-now['i']>=HOLD: now['held']=1; now['end']=i; now=None
    ev=[e for e in ev if e['held'] is not None and not np.isnan([e['flow'],e['vol'],e['oi'],e['d']]).any()]
    for e in ev:
        e['a']=[float(e['flow']==1),float(e['vol']==1),e['close'],float(e['oi']==1)]; e['k']=int(sum(e['a'])); e['k5']=None if np.isnan(e['spot']) else e['k']+int(e['spot']==1); i,s=e['i'],e['s']
        for h in (6,12,24,48): e[f'r{h}']=s*(C[i+h]/O[i+1]-1)-FEE if i+h<n else np.nan
        # in at the next open, out at the close that is back inside (its next open), else after 24 candles
        x=np.nan
        if i+25<n: j=next((j for j in range(i+1,i+25) if s*(C[j]-e['lev'])<0),i+24); x=s*(O[j+1]/O[i+1]-1)-FEE
        e['stop']=x
    return ev,(T,O,H,L,C)
def stat(r):
    r=np.array([x for x in r if x==x]); w,l=r[r>0],r[r<=0]; return dict(n=len(r),win=100*len(w)/len(r),aw=100*w.mean() if len(w) else 0,al=100*l.mean() if len(l) else 0,exp=100*r.mean(),ci=196*r.std(ddof=1)/len(r)**.5,pf=w.sum()/-l.sum() if len(l) else 9)
fmt=lambda d:f"n {d['n']:4d} win {d['win']:3.0f}% avgW {d['aw']:5.2f} avgL {d['al']:6.2f} exp {d['exp']:6.2f} ±{d['ci']:.2f} PF {d['pf']:.2f}"
def logit(X,y):
    X=np.c_[np.ones(len(y)),X]; b=np.zeros(X.shape[1])
    for _ in range(30): p=1/(1+np.exp(-X@b)); W=p*(1-p); H=X.T@(X*W[:,None]); b+=np.linalg.solve(H,X.T@(y-p))
    return b[1:],(b/np.sqrt(np.diag(np.linalg.inv(H))))[1:]
auc=lambda x,y:(lambda a,b:np.mean([(u>v)+.5*(u==v) for u in a for v in b]))(x[y==1],x[y==0])
if __name__=='__main__':
    for tf in sys.argv[1:] or ['1h']:
        ev,_=events(tf); y=np.array([e['held'] for e in ev],float); k=np.array([e['k'] for e in ev],float); d=np.array([min(e['d'],5) for e in ev]); print(f'\n### {tf}: {len(ev)} breakouts, held {100*y.mean():.0f}%, per year {len(ev)/((ev[-1]["t"]-ev[0]["t"])/31557600):.0f}')
        for q in range(5):
            m=k==q
            if m.sum(): print(f' {q} of 4: n {int(m.sum()):4d} held {100*y[m].mean():3.0f}% ±{196*(y[m].mean()*(1-y[m].mean())/m.sum())**.5:.0f}  distance {np.median(d[m]):.2f} ATR')
        t=np.quantile(d,[1/3,2/3]); 
        for nm,m in (('near',d<=t[0]),('middle',(d>t[0])&(d<=t[1])),('far',d>t[1])): print(f'  {nm:6s} held '+' | '.join(f'{lab} {100*y[m&g].mean():3.0f}% (n {int((m&g).sum())})' for lab,g in (('0-1',k<2),('2',k==2),('3-4',k>2)) if (m&g).sum()))
        b,z=logit(np.c_[k,d],y); b1,z1=logit(k[:,None],y); print(f'  AUC supports {auc(k,y):.3f}, distance {auc(d,y):.3f}; logit supports alone z {z1[0]:.1f}; with distance: supports z {z[0]:.1f}, distance z {z[1]:.1f}')
        for j,nm in enumerate(('HAKA/HAKI','volume','strong close','new OI')):
            a=np.array([e['a'][j] for e in ev]); bb,zz=logit(np.c_[a,d],y); print(f'   {nm:13s} with {100*y[a==1].mean():3.0f}% (n {int((a==1).sum())}) without {100*y[a==0].mean():3.0f}%  z beside distance {zz[0]:.1f}')
        s5=[e for e in ev if e['k5'] is not None and not np.isnan(e['spot'])]; a=np.array([e['spot']==1 for e in s5]); yy=np.array([e['held'] for e in s5]); print(f'   {"spot joins":13s} with {100*yy[a].mean():3.0f}% (n {int(a.sum())}) without {100*yy[~a].mean():3.0f}% (n {int((~a).sum())}), since 25 Sep 2026')
        for h in ('r6','r24','stop'):
            for lab,g in (('0-1',lambda q:q<2),('2',lambda q:q==2),('3',lambda q:q==3),('4',lambda q:q==4)): print(f'  {h:4s} {lab:3s}',fmt(stat([e[h] for e in ev if g(e['k'])])))
        for a,b in (('2025-06','2025-12'),('2026-01','2026-06'),('2026-07','2026-12')):
            m=np.array([a<=dt.datetime.fromtimestamp(e['t'],dt.UTC).strftime('%Y-%m')<=b for e in ev]); 
            if m.sum(): print(f'  {a}..{b}: held 0-1 {100*y[m&(k<2)].mean():.0f}%, 2 {100*y[m&(k==2)].mean():.0f}%, 3-4 {100*y[m&(k>2)].mean():.0f}% (n {int(m.sum())}) | 24 candles, 3-4:',fmt(stat([e['r24'] for e,q in zip(ev,m) if q and e['k']>2])))
