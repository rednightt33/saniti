# which weight makes the zones tell most, hour by hour: out of sample beyond the move, the volume and five recent extremes
import numpy as np,json,sys
S='/tmp/claude-0/s/880491391793/scratchpad/'; C=sys.argv[1]; z=np.load(S+f'trap/{C}.npz'); K,O,t0=z['K'],z['O'].copy(),int(z['t0']); M=.005
bad=np.isnan(O); idx=np.arange(len(O)); O[bad]=np.interp(idx[bad],idx[~bad],O[~bad]); p=K[:,3]; mid=np.r_[p[0],(p[:-1]+p[1:])/2]; net=2*K[:,6]-K[:,4]; d=np.diff(O); hi,lo,V=K[:,1],K[:,2],K[:,4]; tb=K[:,6]
LQ=json.load(open(S+'liq/lq.json')); liq=[dict(LQ[f'{C}|1h|{n}']) for n in('_LQSELL','_LQBUY')]; start=max(min(x) for x in liq); LEV=(10,25,50,75,100); W=7*288; lg=lambda x: np.log10(x+1e-5); H=12
cs=lambda c: np.r_[0,np.cumsum(np.log1p(-np.clip(c,0,.999)))]; up=np.maximum(d,0); dn=np.maximum(-d,0); turn=np.r_[0,np.cumsum(-V/O[:-1])]
def wt(s):
    agg=np.where(net*(1-2*s)>0,up,0); cag=cs(np.where(net*(1-2*s)<0,dn,0)/O[:-1]); both=cs(dn/O[:-1]); mine=tb if s==0 else V-tb; hr=lambda n: -np.arange(len(V)+1)/(12*n)*np.log(2)
    return {'Loaders (aggressor)':(agg,cag),'OI, both sides':(up,both),'volume, flat 7d':(V,None),'volume, half-life 12h':(V,hr(12)),'volume, half-life 48h':(V,hr(48)),'volume, turned over':(V,turn),'volume, turned over /2':(V,turn/2),'taker of the side, turned over':(mine,turn),'taker of the side, flat':(mine,None),'same each candle':(np.ones(len(V)),None)}
def r2(X,y,tr,te): X=np.c_[np.ones(len(y)),X]; b=np.linalg.lstsq(X[tr],y[tr],rcond=None)[0]; e=y[te]-X[te]@b; return 1-(e**2).sum()/((y[te]-y[tr].mean())**2).sum()
for s in(0,1):
    T=wt(s); names=list(T); rows=[]; i0=int(max((start-t0)//300+12,W)); i0+=(-(t0//300+i0))%H
    for h in range(i0,len(p)-H+1,H):
        a=h-W; y=liq[s].get(t0+h*300,0.)/O[h]; L0,H0=lo[h:h+H].min(),hi[h:h+H].max(); e=mid[a:h]; o=K[h,0]; mv=(o-L0)/o if s==0 else (H0-o)/o
        if not(y>0 and mv>0): continue
        far=np.r_[np.minimum.accumulate(lo[a+1:h][::-1])[::-1],np.inf] if s==0 else np.r_[np.maximum.accumulate(hi[a+1:h][::-1])[::-1],-np.inf]
        ks=[(far>e*(1-1/L)/(1-M))&(e*(1-1/L)/(1-M)>=L0) if s==0 else (far<e*(1+1/L)/(1+M))&(e*(1+1/L)/(1+M)<=H0) for L in LEV]
        ex=[max(0,(lo[h-n:h].min()-L0)/o) if s==0 else max(0,(H0-hi[h-n:h].max())/o) for n in(12,48,144,288,W)]; r=[y,mv,V[h:h+H].sum()/O[h],np.std(np.diff(np.log(p[h-288:h]))),*ex]
        for n in names: w,dec=T[n]; w=w[a:h]*(1 if dec is None else np.exp(dec[h]-dec[a+1:h+1]))/O[h]; r+=[w[k].sum() for k in ks]
        rows.append(r)
    R=np.array(rows); n=len(R); tr=np.arange(n)<n//2; te=~tr; Y=np.log10(R[:,0]); mv=R[:,1]*100; B=np.c_[np.log(mv+.01),mv,mv**2,np.log(R[:,2]),np.log(R[:,3]),R[:,4:9]*100,R[:,4:9]>0]; b=(r2(B,Y,tr,te)+r2(B,Y,te,tr))/2
    G=R[:,9:].reshape(n,len(names),len(LEV)); f=lambda X:(r2(np.c_[B,X],Y,tr,te)+r2(np.c_[B,X],Y,te,tr))/2-b
    for j,nm in enumerate(names): print(f'{C[:8]:8} {"longs " if s==0 else "shorts"} {nm:32}',f'all {f(lg(G[:,j].sum(1))):+.4f}','each',' '.join(f'{L}x {f(lg(G[:,j,i])):+.3f}' for i,L in enumerate(LEV)))
