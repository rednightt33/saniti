"""which variables traders name beside the five of the mock-up: named before the run, each read on the breakout's own candle; held against chance from the same distance, and 24 hours after fee. HYPE, BTC, PEPE, CVX, 1h of 2026"""
import json,gzip,glob,sys,numpy as np, valid as V, chance as X
S='/tmp/claude-0/s/880491391793/scratchpad/'; Z={'HYPE':(S+'bq/hype/f/','HYPE'),'BTC':(S+'audit3/2/f/','BTC'),'PEPE':(S+'audit3/2/f/','PEPE'),'CVX':(S+'audit3/2/f/','CVX')}
def rd(D,k,K): return json.loads(gzip.open(glob.glob(f'{D}{k}__CRYPTO__{K}__1h-2026*')[0]).read())
out=[]; btc=None
for K in ('BTC','HYPE','PEPE','CVX'):
    D,_=Z[K]; d,b=rd(D,'deriv',K),rd(D,'intraday',K); at={t:i for i,t in enumerate(b['t'])}; J=[at.get(t) for t in d['t']]; ok=[i for i,j in enumerate(J) if j is not None]; g=lambda k:[d[k][i] for i in ok]; h=lambda k:[b[k][J[i]] for i in ok]
    T=[d['t'][i] for i in ok]; V.R[K+' x']=[list(r) for r in zip(T,h('o'),h('h'),h('l'),h('c'),h('v'),g('fu'),g('fv'),g('oi'),g('su'),g('c'))]
    ev,(t,O,H,L,C)=V.events(K+' x'); n=len(C); f=lambda k:np.array([np.nan if x is None else x for x in g(k)],float)
    oi,fr,lo,sh,ls=f('oi'),f('fr'),f('lo'),f('sh'),f('ls'); ch=np.r_[np.nan,oi[1:]/oi[:-1]-1]; pr=lambda v,q:V.line(v,q)
    LO,SH,OI,FR,LS=pr(lo,80),pr(sh,80),pr(ch,70),pr(fr,70),pr(ls,70); sma=np.array([np.nan if i<199 else C[i-199:i+1].mean() for i in range(n)])
    if K=='BTC': btc={x:C[i]/C[i-24]-1 for i,x in enumerate(T) if i>=24}
    tr=np.maximum(H-L,np.maximum(abs(H-np.r_[C[0],C[:-1]]),abs(L-np.r_[C[0],C[:-1]]))); atr=np.convolve(tr,np.ones(14)/14)[:n]; I=np.arange(20,n-6); W=np.array([(C[I+k]-C[I])/atr[I] for k in range(1,6)]); lw,hw=W.min(0),W.max(0)
    for e in ev:
        i,s=e['i'],e['s']
        if np.isnan(sma[i]) or np.isnan(FR[i]): continue
        c=dict(haka=e['flow']==1,volume=e['vol']==1,clear=e['d']>=.5,oi_up=e['oi']==1,spot=None if np.isnan(e['spot']) else e['spot']==1,oi_down=OI[i]==-1,liq=(SH if s>0 else LO)[i]==1,fund_against=FR[i]==-s,fund_with=FR[i]==s,crowd_against=LS[i]==-s,crowd_with=LS[i]==s,trend=s*(C[i]-sma[i])>0,btc=None if K=='BTC' or t[i] not in btc else s*btc[t[i]]>0)
        out.append(dict(K=K,y=e['held'],ch=float(np.mean(lw>=-e['d']) if s>0 else np.mean(hw<=e['d'])),r=e['r24'],c=c))
json.dump(out,open('cand.json','w'),default=float)
def show(E,name,coins=True):
    a=[e for e in E if e['c'][name] is not None]; w=[e for e in a if e['c'][name]]; q=[e for e in a if not e['c'][name]]; D=lambda z:(100*np.mean([e['y']-e['ch'] for e in z]),196*np.std([e['y']-e['ch'] for e in z])/len(z)**.5); st=lambda z:V.stat([e['r'] for e in z])
    dw,dq,sw,sq=D(w),D(q),st(w),st(q); per=' '.join(f"{K} {D([e for e in w if e['K']==K])[0]:+.0f}" for K in Z if sum(e['K']==K for e in w)>9)
    print(f"{name:14s} with n {len(w):4d} ({100*len(w)/len(a):.0f}%) held {100*np.mean([e['y'] for e in w]):.0f}% vs chance {dw[0]:+.1f} ±{dw[1]:.1f} | without {dq[0]:+.1f} ±{dq[1]:.1f} | 24h with {sw['exp']:+.2f} ±{sw['ci']:.2f} win {sw['win']:.0f}% PF {sw['pf']:.2f}; without {sq['exp']:+.2f} | {per}")
print(len(out),{K:sum(e['K']==K for e in out) for K in Z},'held',round(100*np.mean([e['y'] for e in out])),'chance',round(100*np.mean([e['ch'] for e in out])))
for k in out[0]['c']: show(out,k)
