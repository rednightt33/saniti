import os; W=os.environ['FLOW_STUDY_DIR']   # a work folder outside Git (prices and joined rows are market data)
import pandas as pd,numpy as np
m=pd.read_pickle(W+'/f3.pkl'); t=lambda s:round(s.mean()/s.std()*len(s)**.5,1)
for lo,hi,name in ((5e9,5e10,'ADV 5-50bn'),(5e9,1e18,'ADV>=5bn')):
    q=m[(m.adv>=lo)&(m.adv<hi)&(m.date>='2023-12-15')]
    for k in ('rally_net_20','spread20','absorb_resid_5','net_ratio_20'):
        for h in (5,20):
            y=f'fwd{h}'; ex=q[y]-q.groupby('date')[y].transform('mean'); z=pd.DataFrame({'date':q.date,'k':q[k],'e':ex}).dropna(); z=z[z.date.isin(sorted(z.date.unique())[::h])]
            ic=z.groupby('date').apply(lambda d:d.k.rank().corr(d.e.rank()),include_groups=False)
            print(name,k,h,'IC',round(ic.mean(),3),'t',t(ic),'by year',{a:(round(b.mean(),3)) for a,b in ic.groupby(ic.index.str[:4])},'half-years positive',int((ic.groupby(ic.index.str[:4]+np.where(ic.index.str[5:7]<'07','H1','H2')).mean()>0).sum()),'of',ic.groupby(ic.index.str[:4]+np.where(ic.index.str[5:7]<'07','H1','H2')).ngroups)
pd.set_option('display.width',250)
for c in ('BBCA','BBRI','ANTM'):
    x=m[m.code==c].tail(1); r=x.iloc[0]
    print(c,r.date,'buy',round(r.buy_value/1e9,1),'sell',round(r.sell_value/1e9,1),'freq',int(r.buy_frequency),int(r.sell_frequency),'| net1',round(r.net_ratio_1*100,1),'net5',round(r.net_ratio_5*100,1),'net20',round(r.net_ratio_20*100,1),'rally20',round(r.rally_net_20*100,1),'dip20',round(r.dip_net_20*100,1),'| div',round(r.divergence20,2),'| size ratio x',round(np.exp(r.size_log_ratio_20),2),'buy size mn',round(r.buy_value/r.buy_frequency/1e6,1),'sell size mn',round(r.sell_value/r.sell_frequency/1e6,1),'| spread20 %',round(r.spread20,3),'day gap %',round((r.buy_value/r.buy_lot)/(r.sell_value/r.sell_lot)*100-100,3),'| unexplained',round(r.absorb_resid_5,2),'beta',round(r.beta,2),'ret5 %',round(r.tot_ret5*100,2))
