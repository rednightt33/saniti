import numpy as np,sys
S='/tmp/claude-0/s/880491391793/scratchpad/liq/'; LEV=(5,10,20,25,50,75,100); DAYS=(1,3,7,14,30)
def col(s,L,D,k): return 12+s*len(LEV)*len(DAYS)*2+LEV.index(L)*len(DAYS)*2+DAYS.index(D)*2+k
def r2(X,y,tr,te):
    X=np.c_[np.ones(len(y)),X]; b=np.linalg.lstsq(X[tr],y[tr],rcond=None)[0]; e=y[te]-X[te]@b; return 1-(e**2).sum()/((y[te]-y[tr].mean())**2).sum()
def load(c,s):
    R=np.load(S+f'sim_{c}.npz')['R']; op,hi,lo=R[:,1],R[:,2],R[:,3]; mv=(op-lo)/op if s==0 else (hi-op)/op; ext=np.maximum(0,(R[:,9]-lo)/op) if s==0 else np.maximum(0,(hi-R[:,10])/op)
    y=R[:,7+s]/R[:,6]; ok=(y>0)&(mv>0); return R[ok],y[ok],mv[ok],ext[ok]
def base(R,mv,ext): return np.c_[np.log(mv+1e-4),mv*100,(mv*100)**2,np.log(R[:,5]/R[:,6]),np.log(R[:,11]),ext*100,(ext>0)]
lg=lambda x: np.log10(x+1e-5)
if __name__=='__main__':
    for c in('BTCUSDT','HYPEUSDT','1000PEPEUSDT'):
        for s in(0,1):
            R,y,mv,ext=load(c,s); Y=np.log10(y); n=len(y); tr=np.arange(n)<n//2; te=~tr; B=base(R,mv,ext); b=r2(B,Y,tr,te); print(f'\n{c} {"longs" if s==0 else "shorts"} n={n}  move, volume, 24h extreme alone: {b:.3f}')
            for D in DAYS: print(f'  {D:>2}d',' '.join(f'{L}x {r2(np.c_[B,lg(R[:,col(s,L,D,0)])],Y,tr,te)-b:+.3f}' for L in LEV),'| 10+25+50+100:',f'{r2(np.c_[B,lg(sum(R[:,col(s,L,D,0)] for L in(10,25,50,100)))],Y,tr,te)-b:+.3f}','each free',f'{r2(np.c_[B,np.array([lg(R[:,col(s,L,D,0)]) for L in(10,25,50,100)]).T],Y,tr,te)-b:+.3f}')
