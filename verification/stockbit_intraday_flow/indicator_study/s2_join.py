import os; W=os.environ['FLOW_STUDY_DIR']   # a work folder outside Git (prices and joined rows are market data)
import json,glob,gzip,os,pandas as pd,numpy as np
from concurrent.futures import ThreadPoolExecutor
def build():
    p=pd.DataFrame([r for f in sorted(glob.glob(W+'/px/*.json')) for r in json.load(open(f))],columns=['date','code','o','h','l','c','v'])
    p.date=p.date.str[:10]
    for k in 'ohlcv': p[k]=pd.to_numeric(p[k])
    f=pd.concat([pd.read_csv(x) for x in sorted(glob.glob(os.environ['FLOW_FULL_DIR']+'/*.csv.gz'))])
    f=f[f.code.str.len()==4]
    m=p.merge(f,on=['date','code'],how='left').sort_values(['code','date']).reset_index(drop=True)
    m.to_pickle(W+'/m.pkl'); return m
if __name__=='__main__':
    m=build(); print(m.shape,m.code.nunique(),m.date.min(),m.date.max()); print(m[m.code=='BBCA'].tail(3).to_string())
    x=m[m.date>='2023-09-01']; print('price days without flow',x.buy_value.isna().mean(), 'one side only',(x.buy_value.isna()!=x.sell_value.isna()).mean())
