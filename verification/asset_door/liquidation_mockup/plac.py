# the same zones with the same geometry, but the weight of each 5 minutes: open interest opened (ours), its volume, or one and the same; on hours and on 24 hours
import numpy as np,json,sys
S='/tmp/claude-0/s/880491391793/scratchpad/'; C=sys.argv[1]; z=np.load(S+f'trap/{C}.npz'); K,O,t0=z['K'],z['O'].copy(),int(z['t0']); M=.005
bad=np.isnan(O); idx=np.arange(len(O)); O[bad]=np.interp(idx[bad],idx[~bad],O[~bad]); p=K[:,3]; mid=np.r_[p[0],(p[:-1]+p[1:])/2]; net=2*K[:,6]-K[:,4]; d=np.diff(O); hi,lo=K[:,1],K[:,2]
LQ=json.load(open(S+'liq/lq.json')); liq=[dict(LQ[f'{C}|1h|{n}']) for n in('_LQSELL','_LQBUY')]; start=max(min(x) for x in liq); LEV=(10,25,50,100); W=7*288; lg=lambda x: np.log10(x+1e-5)
op=[np.where((d>0)&(net>0),d,0),np.where((d>0)&(net<0),d,0)]; cl=[np.where((d<0)&(net<0),-d,0)/O[:-1],np.where((d<0)&(net>0),-d,0)/O[:-1]]; left=[np.r_[0,np.cumsum(np.log1p(-np.clip(c,0,.999)))] for c in cl]
def r2(X,y,tr,te): X=np.c_[np.ones(len(y)),X]; b=np.linalg.lstsq(X[tr],y[tr],rcond=None)[0]; e=y[te]-X[te]@b; return 1-(e**2).sum()/((y[te]-y[tr].mean())**2).sum()
res=[]
for H in(12,288):
    for s in(0,1):
        rows=[]; i0=int(max((start-t0)//300+12,W)); i0+=(-(t0//300+i0))%H
        for h in range(i0,len(p)-H+1,H):
            a=h-W; t=t0+h*300; y=sum(liq[s].get(t+k*3600,0.) for k in range(H//12))/O[h]; L0,H0=lo[h:h+H].min(),hi[h:h+H].max(); e=mid[a:h]; o=K[h,0]
            far=np.r_[np.minimum.accumulate(lo[a+1:h][::-1])[::-1],np.inf] if s==0 else np.r_[np.maximum.accumulate(hi[a+1:h][::-1])[::-1],-np.inf]
            W3=[op[s][a:h]*np.exp(left[s][h]-left[s][a+1:h+1])/O[h],K[a:h,4]/K[a:h,4].sum()*.3,np.full(W,.3/W)]; hit=[]
            for L in LEV:
                q=e*(1-1/L)/(1-M) if s==0 else e*(1+1/L)/(1+M); k=((far>q)&(q>=L0)) if s==0 else ((far<q)&(q<=H0)); hit.append([w[k].sum() for w in W3])
            mv=(o-L0)/o if s==0 else (H0-o)/o; ex=[max(0,(lo[h-n:h].min()-L0)/o) if s==0 else max(0,(H0-hi[h-n:h].max())/o) for n in(12,48,144,288,W)]
            if y>0 and mv>0: rows.append([y,mv,K[h:h+H,4].sum()/O[h],np.std(np.diff(np.log(p[h-288:h]))),*ex,*np.array(hit).T.ravel()])
        R=np.array(rows); n=len(R); tr=np.arange(n)<n//2; te=~tr; Y=np.log10(R[:,0]); mv=R[:,1]*100
        B=np.c_[np.log(mv+.01),mv,mv**2,np.log(R[:,2]),np.log(R[:,3]),R[:,4:9]*100,R[:,4:9]>0]; b=r2(B,Y,tr,te); h=R[:,9:].reshape(n,3,4); add=[r2(np.c_[B,lg(h[:,k])],Y,tr,te)-b for k in range(3)]
        # matched: the same move and the same volume (residual of the base), the third with the largest zones reached against the third with the smallest, among hours that reached some
        X=np.c_[np.ones(n),B]; f=X@np.linalg.lstsq(X,Y,rcond=None)[0]; g=h[:,0].sum(1); q=np.argsort(np.argsort(f))*20//n; up=lw=0; m=0
        for j in range(20):
            k=np.where(q==j)[0]; o_=k[np.argsort(g[k])]; c=len(o_)//3; lw+=R[o_[:c],0].sum(); up+=R[o_[-c:],0].sum()
        res.append(f'{C:13}{"1 hour  " if H==12 else "24 hours"} {"longs " if s==0 else "shorts"} n={n:5} known without zones {b:.3f} | added by open interest {add[0]:+.3f}  volume {add[1]:+.3f}  nothing but the shape {add[2]:+.3f} | the same move: largest zones against smallest {up/lw:.2f}x')
print('\n'.join(res))
