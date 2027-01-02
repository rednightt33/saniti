# the chosen weight (each rise of open interest is a long and a short): the same move with and without large zones; and whether the largest zone is reached more often than any price as far away
import numpy as np,json,sys
S='/tmp/claude-0/s/880491391793/scratchpad/'; C=sys.argv[1]; z=np.load(S+f'trap/{C}.npz'); K,O,t0=z['K'],z['O'].copy(),int(z['t0']); M=.005
bad=np.isnan(O); idx=np.arange(len(O)); O[bad]=np.interp(idx[bad],idx[~bad],O[~bad]); p=K[:,3]; mid=np.r_[p[0],(p[:-1]+p[1:])/2]; d=np.diff(O); hi,lo,V=K[:,1],K[:,2],K[:,4]
LQ=json.load(open(S+'liq/lq.json')); liq=[dict(LQ[f'{C}|1h|{n}']) for n in('_LQSELL','_LQBUY')]; start=max(min(x) for x in liq); W=7*288; up=np.maximum(d,0); left=np.r_[0,np.cumsum(np.log1p(-np.clip(np.maximum(-d,0)/O[:-1],0,.999)))]
i0=int(max((start-t0)//300+12,W)); i0+=(-(t0//300+i0))%12
def alive(s,h,L):
    a=h-W; e=mid[a:h]; q=e*(1-1/L)/(1-M) if s==0 else e*(1+1/L)/(1+M)
    far=np.r_[np.minimum.accumulate(lo[a+1:h][::-1])[::-1],np.inf] if s==0 else np.r_[np.maximum.accumulate(hi[a+1:h][::-1])[::-1],-np.inf]
    return q,up[a:h]*np.exp(left[h]-left[a+1:h+1])/O[h]*((far>q) if s==0 else (far<q))
for s in(0,1):
    rows=[]
    for h in range(i0,len(p)-11,12):
        o=K[h,0]; L0,H0=lo[h:h+12].min(),hi[h:h+12].max(); mv=(o-L0)/o if s==0 else (H0-o)/o; y=liq[s].get(t0+h*300,0.)/O[h]
        if not(y>0 and mv>0): continue
        g=0
        for L in(50,75,100): q,w=alive(s,h,L); g+=w[(q>=L0) if s==0 else (q<=H0)].sum()
        rows.append([y,mv*100,V[h:h+12].sum()/O[h],np.std(np.diff(np.log(p[h-288:h]))),*[100*(max(0,(lo[h-n:h].min()-L0)/o) if s==0 else max(0,(H0-hi[h-n:h].max())/o)) for n in(12,48,144,288,W)],g])
    R=np.array(rows); n=len(R); Y=np.log10(R[:,0]); mv=R[:,1]; X=np.c_[np.ones(n),np.log(mv+.01),mv,mv**2,np.log(R[:,2]),np.log(R[:,3]),R[:,4:9],R[:,4:9]>0]; f=X@np.linalg.lstsq(X,Y,rcond=None)[0]; g=R[:,9]; j=np.argsort(np.argsort(f))*20//n; A=[[],[]]
    for b in range(20):
        k=np.where(j==b)[0]; o_=k[np.argsort(g[k])]; c=len(o_)//3; A[0]+=list(o_[:c]); A[1]+=list(o_[-c:])
    r=lambda f: f(R[A[1],0])/f(R[A[0],0]); print(f'{C:13}{"longs " if s==0 else "shorts"} the same hour but for the zones: mean {r(np.mean):.2f}x, median {r(np.median):.2f}x (move {R[A[1],1].mean():.2f}% against {R[A[0],1].mean():.2f}%)')
# a magnet? the largest 0.25 % bin of each side within 5 %, every 6 hours, reached within 24 hours; against a price just as far on all the other times, distances in units of the day's own swing
T=[]; sw=np.array([np.std(np.diff(np.log(p[max(0,h-2016):h+1]))) if h>2016 else np.nan for h in range(0,len(p),72)])
for n_,h in enumerate(range(0,len(p)-288,72)):
    if h<i0: continue
    o=K[h,0]; fut=[(o-lo[h:h+288].min())/o,(hi[h:h+288].max()-o)/o]; sz=[0,0]; ds=[0,0]
    for s in(0,1):
        H=np.zeros(20)
        for L in(25,50,75,100): q,w=alive(s,h,L); x=np.abs(q/o-1); k=(x<.05)&(x>.0025); np.add.at(H,(x[k]/.0025).astype(int).clip(0,19),w[k])
        b=H.argmax(); ds[s]=(b+.5)*.0025; sz[s]=H[b]
    T.append([*ds,*sz,*fut,sw[n_]])
T=np.array(T); u=T[:,6]
for s in(0,1):
    x=T[:,s]/u; f=T[:,4+s]/u; got=(f>=x).mean(); free=np.mean([(f>=v).mean() for v in x]); print(f'{C:13}{"below" if s==0 else "above"} largest zone {100*T[:,s].mean():.1f}% away: reached within a day {100*got:.0f}%, a price as far with no zone asked {100*free:.0f}%  (n={len(T)})')
big=(T[:,2]/T[:,0]>T[:,3]/T[:,1]); first=T[:,4]/T[:,0]>T[:,5]/T[:,1]; print(f'{C:13}the side with more, nearer: the larger reach went that way {100*(big==first).mean():.0f}%')
