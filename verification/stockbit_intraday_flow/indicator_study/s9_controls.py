import os; W=os.environ['FLOW_STUDY_DIR']   # a work folder outside Git (prices and joined rows are market data)
import pandas as pd,numpy as np
m=pd.read_pickle(W+'/f3.pkl'); t=lambda v:round(np.mean(v)/np.std(v,ddof=1)*len(v)**.5,1)
c=m.c; m['tickrel']=np.select([c<200,c<500,c<2000,c<5000],[1,2,5,10],25)/c
m['vol20']=m.volatility_20d if 'volatility_20d' in m else m.groupby('code').ret.transform(lambda x:x.rolling(20).std())
m['r20']=m.c/m.groupby('code').c.shift(20)-1; m['r5']=m.c/m.groupby('code').c.shift(5)-1; m['ladv']=np.log(m.adv)
for lo,hi,name in ((5e9,1e18,'ADV>=5bn'),(1e9,5e9,'ADV 1-5bn'),(5e10,1e18,'ADV>=50bn')):
    q=m[(m.adv>=lo)&(m.adv<hi)&(m.date>='2023-12-15')]
    for k,C in (('spread20',['tickrel','vol20','ladv']),('rally_net_20',['r5','r20','net_ratio_20','ladv']),('absorb_resid_5',['r5','r20','vol20'])):
        for h in (5,20):
            y=f'fwd{h}'; z=q[['date',y,k]+C].dropna(); r=z.groupby('date')[[y,k]+C].rank(pct=True)-.5; r['date']=z.date; D=sorted(r.date.unique())[::h]; a=[];b=[]
            for d,x in r[r.date.isin(D)].groupby('date'):
                if len(x)<30: continue
                X=np.c_[np.ones(len(x)),x[C].values]; e=x[y]-X@np.linalg.lstsq(X,x[y],rcond=None)[0]; u=x[k]-X@np.linalg.lstsq(X,x[k],rcond=None)[0]
                a.append(np.corrcoef(x[k],x[y])[0,1]); b.append(np.corrcoef(u,e)[0,1])
            print(f'{name:10} {k:15} h{h:<2} raw IC {np.mean(a):+.3f} t {t(a):+5.1f} | after {",".join(C)} removed: IC {np.mean(b):+.3f} t {t(b):+5.1f}')
q=m[(m.adv>=5e9)]; print(q[['spread20','tickrel','vol20','ladv']].corr(method='spearman').round(2).iloc[0].to_dict())
