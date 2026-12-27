"""The reading a Terminal user makes: one stock against its own past (z-score over its previous 120 sessions), then the later return."""
import os; W=os.environ['FLOW_STUDY_DIR']   # a work folder outside Git (prices and joined rows are market data)
import pandas as pd,numpy as np
m=pd.read_pickle(W+'/f2.pkl'); g=m.groupby('code',sort=False)
A=lambda s,n,mn:s.groupby(m.code,sort=False).transform(lambda x:x.rolling(n,min_periods=mn).mean())
SD=lambda s,n,mn:s.groupby(m.code,sort=False).transform(lambda x:x.rolling(n,min_periods=mn).std())
K=['net_ratio_5','net_ratio_20','divergence20','size_log_ratio_20','spread20','absorb_resid_5','valnet_minus_freqnet_5','freqnet_5']
for k in K: m['z_'+k]=(m[k]-A(m[k],120,60))/SD(m[k],120,60)
for lo,hi,name in ((5e9,1e18,'ADV>=5bn'),(1e9,5e9,'ADV 1-5bn'),(5e10,1e18,'ADV>=50bn')):
    q=m[(m.adv>=lo)&(m.adv<hi)&(m.date>='2024-03-01')]; print('\n==',name,len(q),q.code.nunique())
    for h in (5,20):
        y=f'fwd{h}'; ex=q[y]-q.groupby('date')[y].transform('mean')
        for k in K:
            z=pd.DataFrame({'date':q.date,'k':q['z_'+k],'e':ex}).dropna(); z=z[z.date.isin(sorted(z.date.unique())[::h])]
            ic=z.groupby('date').apply(lambda x:x.k.rank().corr(x.e.rank()),include_groups=False)
            hi_=z[z.k>=1.5].groupby('date').e.mean(); lo_=z[z.k<=-1.5].groupby('date').e.mean(); t=lambda s:round(s.mean()/s.std()*len(s)**.5,1)
            print(f'h{h:<3}{k:24} IC {ic.mean():+.3f} t {t(ic):+5.1f} | z>=1.5: {hi_.mean():+.2f}% (t {t(hi_):+.1f}, share {(z.k>=1.5).mean():.2f}) | z<=-1.5: {lo_.mean():+.2f}% (t {t(lo_):+.1f})')
