"""Candidate indicators from the full-day aggressor flow; rank IC of each with the FUTURE return, liquid stocks, by month."""
import os; W=os.environ['FLOW_STUDY_DIR']   # a work folder outside Git (prices and joined rows are market data)
import pandas as pd,numpy as np
m=pd.read_pickle(W+'/m.pkl'); m=m[m.date>='2023-08-25'].copy()
for k in ('buy','sell'):
    for x in ('value','lot','frequency'): m[f'{k}_{x}']=m[f'{k}_{x}'].fillna(0)
g=m.groupby('code',sort=False); R=lambda s,n,mn=None:s.groupby(m.code,sort=False).transform(lambda x:x.rolling(n,min_periods=mn or n).sum())
A=lambda s,n:s.groupby(m.code,sort=False).transform(lambda x:x.rolling(n,min_periods=n).mean())
SD=lambda s,n:s.groupby(m.code,sort=False).transform(lambda x:x.rolling(n,min_periods=n).std())
m['ret']=g.c.pct_change()*100
B,S,T=m.buy_value,m.sell_value,m.buy_value+m.sell_value; m['T']=T; m['adv']=A(T,20)
N=B-S; nf=(m.buy_frequency-m.sell_frequency); tf=m.buy_frequency+m.sell_frequency
F={}
for n in (1,5,20): F[f'net_ratio_{n}']=R(N,n)/R(T,n)
r20=R(N,5)/R(T,5); F['net5_z60']=(r20-A(r20,60))/SD(r20,60)
# flow vs price: rolling 60 regression ret on daily net ratio, residual, 5d sum
x=(N/T.replace(0,np.nan)).fillna(0); y=m.ret.clip(-35,35).fillna(0)
mx,my=A(x,60),A(y,60); cov=A(x*y,60)-mx*my; vx=A(x*x,60)-mx**2; b=cov/vx; a=my-b*mx
m['beta']=b
# past-only coefficients
bl=b.groupby(m.code).shift(1); al=a.groupby(m.code).shift(1); res=y-(al+bl*x)
F['absorb_resid_5']=R(res,5)/ (SD(y,60)*np.sqrt(5))
sz=lambda k,n:R(m[k+'_value'],n)/R(m[k+'_frequency'],n).replace(0,np.nan)
for n in (5,20): F[f'size_log_ratio_{n}']=np.log(sz('buy',n)/sz('sell',n))
F['valnet_minus_freqnet_5']=R(N,5)/R(T,5)-R(nf,5)/R(tf,5)
F['freqnet_5']=R(nf,5)/R(tf,5)
bv=R(B,20)/R(m.buy_lot,20)/100; sv=R(S,20)/R(m.sell_lot,20)/100
F['buyvwap_dist20']=m.c/bv-1; F['buy_minus_sell_vwap20']=bv/sv-1
F['tot_ret5']=m.c/g.c.shift(5)-1
hi=lambda s,n:s.groupby(m.code,sort=False).transform(lambda x:x.rolling(n).rank(pct=True))
cv=N.groupby(m.code).cumsum(); F['divergence20']=hi(cv,20)-hi(m.c,20)
for k,v in F.items(): m[k]=v.replace([np.inf,-np.inf],np.nan)
for h in (5,20): m[f'fwd{h}']=(g.c.shift(-h-1)/g.o.shift(-1).where(g.o.shift(-1)>0)-1)*100   # bought at the next open, sold h sessions later at the close
q=m[(m.adv>=5e9)&(m.date>='2023-12-15')]; print('stock-dates',len(q),'stocks',q.code.nunique(),'dates',q.date.nunique())
out=[]
for k in F:
    row=[k]
    for h in (5,20):
        z=q[['date',k,f'fwd{h}']].dropna(); rr=z.groupby('date')[[k,f'fwd{h}']].rank(pct=True); rr['date']=z.date
        ic=rr.groupby('date').apply(lambda d:d[k].corr(d[f'fwd{h}'])).dropna(); ic=ic.iloc[::h]
        yr=ic.groupby(ic.index.str[:4]).mean().round(3).to_dict()
        top=z[rr[k]>=.9].groupby('date')[f'fwd{h}'].mean().iloc[::h].mean()-z[rr[k]<=.1].groupby('date')[f'fwd{h}'].mean().iloc[::h].mean()
        row+=[round(ic.mean(),3),round(ic.mean()/ic.std()*np.sqrt(len(ic)),1),round(top,2),yr]
    out.append(row)
print(pd.DataFrame(out,columns=['x','ic5','t5','top-bot5','y5','ic20','t20','top-bot20','y20']).to_string())
print('same-day corr net ratio vs return',q[['net_ratio_1','ret']].corr(method='spearman').iloc[0,1])
m.to_pickle(W+'/f.pkl')
