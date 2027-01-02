# each hour: the zones from what was known before it, and how much of them the hour's price reaches; beside what was really liquidated in it. argv: contract
import numpy as np,json,sys,datetime as dt
S='/tmp/claude-0/s/880491391793/scratchpad/'; C=sys.argv[1]; z=np.load(S+f'trap/{C}.npz'); K,O,t0=z['K'],z['O'].copy(),int(z['t0']); M=.005
bad=np.isnan(O); idx=np.arange(len(O)); O[bad]=np.interp(idx[bad],idx[~bad],O[~bad]); p=K[:,3]; mid=np.r_[p[0],(p[:-1]+p[1:])/2]; net=2*K[:,6]-K[:,4]; d=np.diff(O); hi,lo=K[:,1],K[:,2]
LQ=json.load(open(S+'liq/lq.json')); liq=[dict(LQ[f'{C}|1h|{n}']) for n in('_LQSELL','_LQBUY')]; start=max(min(x) for x in liq); LEV=(5,10,20,25,50,75,100); DAYS=(1,3,7,14,30)
def run():
    op=[np.where((d>0)&(net>0),d,0),np.where((d>0)&(net<0),d,0)]; cl=[np.where((d<0)&(net<0),-d,0)/O[:-1],np.where((d<0)&(net>0),-d,0)/O[:-1]]
    left=[np.r_[0,np.cumsum(np.log1p(-np.clip(c,0,.999)))] for c in cl]; out=[]; W=30*288
    i0=int(max((start-t0)//300+12,W)); i0+=(-(t0//300+i0))%12
    for h in range(i0,len(p)-11,12):
        t=t0+h*300; a=h-W; row=[t,K[h,0],hi[h:h+12].max(),lo[h:h+12].min(),p[h+11],K[h:h+12,4].sum(),O[h],liq[0].get(t,0.),liq[1].get(t,0.),lo[h-288:h].min(),hi[h-288:h].max(),np.std(np.diff(np.log(p[h-288:h])))]
        age=(h-np.arange(a,h))/288
        for s in(0,1):
            w=op[s][a:h]*np.exp(left[s][h]-left[s][a+1:h+1])/O[h]; e=mid[a:h]
            far=np.r_[np.minimum.accumulate(lo[a+1:h][::-1])[::-1],np.inf] if s==0 else np.r_[np.maximum.accumulate(hi[a+1:h][::-1])[::-1],-np.inf]
            for L in LEV:
                q=e*(1-1/L)/(1-M) if s==0 else e*(1+1/L)/(1+M); alive=(far>q) if s==0 else (far<q); hit=alive&((q>=row[3]) if s==0 else (q<=row[2]))
                for D in DAYS: r=age<=D; row+=[w[hit&r].sum(),w[alive&r].sum()]
        out.append(row)
    return np.array(out)
R=run(); np.savez(S+f'liq/sim_{C}.npz',R=R); f=lambda t:dt.datetime.fromtimestamp(t,dt.timezone.utc).strftime('%F')
print(C,R.shape,f(R[0,0]),f(R[-1,0]),'hours with longs liquidated',int((R[:,7]>0).sum()),'shorts',int((R[:,8]>0).sum()))
