import os; W=os.environ['FLOW_STUDY_DIR']   # a work folder outside Git (prices and joined rows are market data)
import pandas as pd,numpy as np
m=pd.read_pickle(W+'/f.pkl'); g=m.groupby('code',sort=False)
R=lambda s,n:s.groupby(m.code,sort=False).transform(lambda x:x.rolling(n,min_periods=n).sum())
B,S=m.buy_value,m.sell_value
# price spread, split-proof: each day's buy average over sell average, weighted by the day's value
ok=(m.buy_lot>0)&(m.sell_lot>0); d=np.where(ok,(B/m.buy_lot)/(S/m.sell_lot.replace(0,np.nan))-1,np.nan); w=np.where(ok,B+S,0.0)
m['spread20']=R(pd.Series(np.nan_to_num(d)*w,index=m.index),20)/R(pd.Series(w,index=m.index),20)*100
m['r5']=m.c/g.c.shift(5)-1; m['r20']=m.c/g.c.shift(20)-1
K={'net_ratio_5':'1 net ratio 5','net_ratio_20':'1 net ratio 20','divergence20':'2 divergence','size_log_ratio_20':'3 ticket size','spread20':'4 price spread','buy_minus_sell_vwap20':'4 (window version)','absorb_resid_5':'5 unexplained move'}
for lo,hi,name in ((5e9,1e18,'ADV>=5bn'),(1e9,5e9,'ADV 1-5bn'),(5e10,1e18,'ADV>=50bn')):
    q=m[(m.adv>=lo)&(m.adv<hi)&(m.date>='2023-12-15')]; print('\n==',name,len(q),q.code.nunique())
    for h in (5,20):
        y=f'fwd{h}'; ex=q[y]-q.groupby('date')[y].transform('mean')
        for k,nm in K.items():
            z=pd.DataFrame({'date':q.date,'k':q[k],'e':ex}).dropna(); z=z[z.date.isin(sorted(z.date.unique())[::h])]
            z['b']=z.groupby('date').k.transform(lambda x:pd.qcut(x.rank(method='first'),5,labels=False))
            t=z.groupby(['date','b']).e.mean().unstack(); ls=(t[4]-t[0]).dropna(); ic=z.groupby('date').apply(lambda x:x.k.rank().corr(x.e.rank()),include_groups=False)
            print(f'h{h:<3}{nm:22}', 'quintile excess %',t.mean().round(2).tolist(),'top-bottom',round(ls.mean(),2),'t',round(ls.mean()/ls.std()*len(ls)**.5,1),'IC t',round(ic.mean()/ic.std()*len(ic)**.5,1),'win',round((ls>0).mean(),2))
q=m[(m.adv>=5e9)&(m.date>='2023-12-15')]
print(q[list(K)+['r5','r20']].corr(method='spearman').round(2).to_string())
print(q[list(K)].describe(percentiles=[.05,.5,.95]).round(3).T[['5%','50%','95%']])
m.to_pickle(W+'/f2.pkl')
