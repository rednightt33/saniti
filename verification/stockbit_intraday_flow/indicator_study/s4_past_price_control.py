import os; W=os.environ['FLOW_STUDY_DIR']   # a work folder outside Git (prices and joined rows are market data)
import pandas as pd,numpy as np
m=pd.read_pickle(W+'/f.pkl'); g=m.groupby('code',sort=False)
m['p20']=g.c.transform(lambda x:x.rolling(20).rank(pct=True)); m['r5']=m.c/g.c.shift(5)-1; m['r20']=m.c/g.c.shift(20)-1
q=m[(m.adv>=5e9)&(m.date>='2023-12-15')]
C=['r5','r20','p20']; K=['divergence20','absorb_resid_5','size_log_ratio_20','buy_minus_sell_vwap20','net_ratio_20']
for h in (5,20):
    y=f'fwd{h}'; z=q[['date',y]+C+K].dropna(); r=z.groupby('date')[[y]+C+K].rank(pct=True)-.5; r['date']=z.date
    D=sorted(r.date.unique())[::h]; o={k:[] for k in C+K}; oc={k:[] for k in K}
    for d,x in r[r.date.isin(D)].groupby('date'):
        for k in C+K: o[k].append(np.corrcoef(x[k],x[y])[0,1])
        X=np.c_[np.ones(len(x)),x[C].values]; e=x[y]-X@np.linalg.lstsq(X,x[y],rcond=None)[0]
        for k in K: u=x[k]-X@np.linalg.lstsq(X,x[k],rcond=None)[0]; oc[k].append(np.corrcoef(u,e)[0,1])
    t=lambda v:(round(np.mean(v),3),round(np.mean(v)/np.std(v,ddof=1)*len(v)**.5,1))
    print('h',h,'dates',len(D)); [print('  ',k,'IC',t(o[k]),'after past price removed',t(oc[k]) if k in oc else '') for k in o]
# offsets: the 5-day test on each of its 5 starting days
y='fwd5'; z=q[['date',y]+K].dropna(); r=z.groupby('date')[[y]+K].rank(pct=True); r['date']=z.date
for k in K:
    ic=r.groupby('date')[[k,y]].apply(lambda d:d[k].corr(d[y])); print(k,'t by start day',[round(ic.iloc[i::5].mean()/ic.iloc[i::5].std()*len(ic.iloc[i::5])**.5,1) for i in range(5)],'by year',ic.groupby(ic.index.str[:4]).mean().round(3).to_dict())
for c in ['BBCA','BBRI','BMRI','TLKM','ANTM','ASII','AADI','BRPT']:
    x=m[(m.code==c)&(m.buy_lot>0)]; f=(x.c/((x.buy_value+x.sell_value)/(x.buy_lot+x.sell_lot)/100)); print(c,len(x),'price/avg traded',f.quantile([.01,.5,.99]).round(3).tolist(), x[K].iloc[-1].round(3).to_dict())
