"""against chance: from the same distance beyond the level, how often would any 5 candles of this chart have stayed on that side; and the supports with a clear break among them"""
import sys,json,gzip,glob,numpy as np, valid as V
rng=np.random.default_rng(7)
def more():      # other coins, 1h of 2026, as published
    D='/tmp/claude-0/s/880491391793/scratchpad/audit3/2/f/'
    for K in ('BTC','PEPE','CVX'):
        d=json.loads(gzip.open(glob.glob(D+f'deriv__CRYPTO__{K}__1h-*')[0]).read()); b=json.loads(gzip.open(glob.glob(D+f'intraday__CRYPTO__{K}__1h-*')[0]).read()); su=d.get('su') or [None]*len(d['t']); assert d['t']==b['t']
        V.R[K+' 1h']=[[t,b['o'][i],b['h'][i],b['l'][i],b['c'][i],b['v'][i],d['fu'][i],d['fv'][i],d['oi'][i],su[i],d['c'][i]] for i,t in enumerate(b['t'])]
more()
for tf in (sys.argv[1:] if __name__=="__main__" else []):
    ev,(T,O,H,L,C)=V.events(tf); n=len(C); tr=np.maximum(H-L,np.maximum(abs(H-np.r_[C[0],C[:-1]]),abs(L-np.r_[C[0],C[:-1]]))); atr=np.convolve(tr,np.ones(14)/14)[:n]; I=np.arange(20,n-6); W=np.array([(C[I+k]-C[I])/atr[I] for k in range(1,6)])      # the next five closes from any candle, in ATR
    lowest=W.min(0); highest=W.max(0); d=np.array([e['d'] for e in ev]); y=np.array([e['held'] for e in ev],float); s=np.array([e['s'] for e in ev]); chance=np.array([np.mean(lowest>=-x) if q>0 else np.mean(highest<=x) for x,q in zip(d,s)])
    print(f'\n### {tf}: {len(ev)} breakouts, held {100*y.mean():.1f}%, by chance from the same distance {100*chance.mean():.1f}% (difference {100*(y-chance).mean():+.1f} ±{196*(y-chance).std()/len(y)**.5:.1f})')
    for a,b in ((0,.1),(.1,.25),(.25,.5),(.5,1),(1,99)):
        m=(d>=a)&(d<b); print(f'  {a}-{b} ATR beyond: n {int(m.sum()):4d} held {100*y[m].mean():3.0f}% chance {100*chance[m].mean():3.0f}% | 24 candles',V.fmt(V.stat([e["r24"] for e,q in zip(ev,m) if q])))
    k=np.array([e['k'] for e in ev]); 
    for lab,m in (('0-2 supports',k<3),('3-4 supports',k>2)): print(f'  {lab}: held {100*y[m].mean():3.0f}% chance {100*chance[m].mean():3.0f}%  difference {100*(y-chance)[m].mean():+.1f} ±{196*(y-chance)[m].std()/m.sum()**.5:.1f}')
    c=np.array([e['a'][0]+e['a'][1]+(e['d']>=.5)+e['a'][3] for e in ev])      # a clear break in the place of the strong close
    print('  with "clear break, half an ATR" for "strong close": held '+', '.join(f'{q}: {100*y[c==q].mean():.0f}% (n {int((c==q).sum())})' for q in range(5) if (c==q).sum()),f'AUC {V.auc(c,y):.3f} (was {V.auc(k,y):.3f}, distance alone {V.auc(d,y):.3f})')
