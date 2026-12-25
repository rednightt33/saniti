import os; W=os.environ['FLOW_STUDY_DIR']   # a work folder outside Git (prices and joined rows are market data)
import pandas as pd,numpy as np
m=pd.read_pickle(W+'/f2.pkl'); g=m.groupby('code',sort=False)
R=lambda s,n:s.groupby(m.code,sort=False).transform(lambda x:x.rolling(n,min_periods=n).sum())
A=lambda s,n,mn:s.groupby(m.code,sort=False).transform(lambda x:x.rolling(n,min_periods=mn).mean())
SD=lambda s,n,mn:s.groupby(m.code,sort=False).transform(lambda x:x.rolling(n,min_periods=mn).std())
B,S=m.buy_value,m.sell_value; T=B+S; N=B-S; dn=(m.ret<0).astype(float); up=(m.ret>0).astype(float)
F={}
F['dip_net_20']=R(N*dn,20)/R(T*dn,20)                       # aggressor net on the red days
F['rally_net_20']=R(N*up,20)/R(T*up,20)                     # on the green days
F['dip_minus_rally_20']=F['dip_net_20']-F['rally_net_20']
F['accel_5_20']=m.net_ratio_5-m.net_ratio_20
F['pos_days_10']=R((N>0).astype(float),10)/10
# who is under water: today's close against the value-weighted average price of the aggressive buys / sells of 5 and 20 sessions
ok=(m.buy_lot>0)&(m.sell_lot>0)
for n in (5,20):
    bv=R(B.where(ok,0),n)/R(m.buy_lot.where(ok,0),n)/100; sv=R(S.where(ok,0),n)/R(m.sell_lot.where(ok,0),n)/100
    F[f'close_vs_buyavg_{n}']=m.c/bv-1; F[f'close_vs_sellavg_{n}']=m.c/sv-1
# day shape: net ratio of the day times the day's return sign disagreement (absorbed days) in 10 sessions
x=(N/T.replace(0,np.nan)); F['absorbed_buy_10']=R(((x>0.1)&(m.ret<=0)).astype(float),10)-R(((x<-0.1)&(m.ret>=0)).astype(float),10)
for k,v in F.items(): m[k]=v.replace([np.inf,-np.inf],np.nan); m.loc[(m[k].abs()>5)&k.startswith('close'),k]=np.nan
t=lambda s:round(s.mean()/s.std()*len(s)**.5,1)
for lo,hi,name in ((5e9,1e18,'ADV>=5bn'),(1e9,5e9,'ADV 1-5bn'),(5e10,1e18,'ADV>=50bn')):
    q=m[(m.adv>=lo)&(m.adv<hi)&(m.date>='2023-12-15')]; print('\n==',name)
    for k in F:
        o=[]
        for h in (5,20):
            y=f'fwd{h}'; ex=q[y]-q.groupby('date')[y].transform('mean'); z=pd.DataFrame({'date':q.date,'k':q[k],'e':ex}).dropna(); z=z[z.date.isin(sorted(z.date.unique())[::h])]
            ic=z.groupby('date').apply(lambda d:d.k.rank().corr(d.e.rank()),include_groups=False)
            z['b']=z.groupby('date').k.transform(lambda v:pd.qcut(v.rank(method='first'),5,labels=False)); tb=z.groupby(['date','b']).e.mean().unstack()
            o.append(f'h{h}: IC {ic.mean():+.3f} t {t(ic):+5.1f} fifths {tb.mean().round(2).tolist()}')
        print(f'{k:22}',' | '.join(o))
m.to_pickle(W+'/f3.pkl')
