import numpy as np,json,datetime as dt
S='/tmp/claude-0/s/880491391793/scratchpad/'; LQ=json.load(open(S+'liq/lq.json')); store={}
for C,code in(('BTCUSDT','BTC'),('HYPEUSDT','HYPE')):
    z=np.load(S+f'trap/{C}.npz'); K,O,t0=z['K'],z['O'].copy(),int(z['t0']); bad=np.isnan(O); ix=np.arange(len(O)); O[bad]=np.interp(ix[bad],ix[~bad],O[~bad]); N=len(K); d=np.diff(O); net=2*K[:,6]-K[:,4]
    pos=np.c_[np.where((d>0)&(net>0),d,0),np.where((d>0)&(net<=0),d,0),np.where((d<0)&(net<0),-d,0),np.where((d<0)&(net>=0),-d,0)]
    lq={k:dict(LQ[f'{C}|{k}|_LQSELL']) for k in('5m','1h')}; lb={k:dict(LQ[f'{C}|{k}|_LQBUY']) for k in('5m','1h')}; store[code]={}
    for tf,m,days in(('5m',1,30),('1h',12,200)):
        a=N-days*288; rows=[]; px=[]
        for i in range(a,N,m):
            s=slice(i,i+m); t=t0+i*300; v,b=K[s,4].sum(),K[s,6].sum(); c=K[i+m-1,3]; x=pos[s].sum(0); rows.append([t,c,v,b,v*.2,b*.2,O[i+m],1.5,1e-4,lq[tf].get(t,0.),lb[tf].get(t,0.),None,K[s,5].sum(),K[s,5].sum()*.2,*map(float,x),None,None,None,None])
            px.append([t,K[i,0],K[s,1].max(),K[s,2].min(),c,v])
        store[code][tf]=rows; json.dump({'rows':px},open(S+f'liq/data/aix_CRYPTO_{code}_{tf}.json','w'))
    for tf,m in(('15m',3),('30m',6),('4h',48)):
        a=N-120*288; json.dump({'rows':[[t0+i*300,K[i,0],K[i:i+m,1].max(),K[i:i+m,2].min(),K[i+m-1,3],K[i:i+m,4].sum()] for i in range(a,N,m)]},open(S+f'liq/data/aix_CRYPTO_{code}_{tf}.json','w'))
    json.dump({'rows':[[dt.datetime.fromtimestamp(t0+i*300,dt.timezone.utc).strftime('%Y-%m-%d'),K[i,0],K[i:i+288,1].max(),K[i:i+288,2].min(),K[i+287,3],K[i:i+288,4].sum()] for i in range(0,N,288)]},open(S+f'liq/data/ax_CRYPTO_{code}.json','w'))
    print(code,N,'ends',dt.datetime.fromtimestamp(t0+N*300,dt.timezone.utc),'close',K[-1,3]); END=t0+N*300
json.dump(store,open(S+'liq/store.json','w')); open(S+'liq/end.txt','w').write(str(END))
