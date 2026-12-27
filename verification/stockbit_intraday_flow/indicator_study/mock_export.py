"""The files mock_terminal.mjs serves for one stock: its prices and broker rows (read-only) and the five indicator series
(from s7's joined rows). Usage: FLOW_STUDY_DIR=... FLOW_MOCK_DIR=... python3 mock_export.py BBRI"""
import os,sys,json,pandas as pd,numpy as np
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','terminal_api')); import pgq
from concurrent.futures import ThreadPoolExecutor
T=sys.argv[1]; O=os.environ['FLOW_MOCK_DIR']+'/data/'; os.makedirs(O,exist_ok=True)
def q(s):
    for _ in range(5):
        r=pgq.q(s)
        if 'rows' in r: return r['rows']
    raise SystemExit(str(r)[:300])
P=[('2024-11-01','2025-04-30'),('2025-05-01','2025-10-31'),('2025-11-01','2026-04-30'),('2026-05-01','2026-12-31')]
def part(p): return q(f"""select trade_date,broker,investor_type,market_board,buy_value,sell_value,buy_lots,sell_lots,buy_freq,sell_freq from public."Feature_05_Foreign_Domestic_Broker_Detail" where ticker='{T}' and trade_date between '{p[0]}' and '{p[1]}' order by 1,2,3,4""")
with ThreadPoolExecutor(4) as ex: R=[r for x in ex.map(part,P) for r in x]
n=lambda v:None if v is None else float(v)
rows=[[r[0][:10],r[1],r[2],r[3],n(r[4]),n(r[5]),n(r[6]),n(r[7]),False,n(r[8]),n(r[9])] for r in R]
json.dump({'rows':rows},open(O+f'bk_{T}.json','w')); print('broker rows',len(rows),rows[0],rows[-1])
m=pd.read_pickle(os.environ['FLOW_STUDY_DIR']+'/f3.pkl'); x=m[(m.code==T)].copy()
px=x[x.date>='2024-11-01']; json.dump({'rows':[[r.date,r.o,r.h,r.l,r.c,r.v] for r in px.itertuples()]},open(O+f'px_{T}.json','w')); print('px',len(px),px.date.iloc[-1])
ok=(x.buy_lot>0)&(x.sell_lot>0); x['gap1']=np.where(ok,(x.buy_value/x.buy_lot)/(x.sell_value/x.sell_lot)-1,np.nan)*100
x['gapmed']=x.spread20.rolling(120,min_periods=60).median(); x['size']=np.exp(x.size_log_ratio_20)
f=lambda s:[None if pd.isna(v) else round(float(v),4) for v in s]
z=x[x.date>='2024-11-01']
json.dump({'ticker':T,'d':z.date.tolist(),'net1':f(z.net_ratio_1*100),'net5':f(z.net_ratio_5*100),'net20':f(z.net_ratio_20*100),'up20':f(z.rally_net_20*100),'dn20':f(z.dip_net_20*100),'gap20':f(z.spread20),'gap1':f(z.gap1),'gapmed':f(z.gapmed),'unx':f(z.absorb_resid_5),'size':f(z['size'])},open(O+f'tf_{T}.json','w'))
print(z[['date','net_ratio_1','net_ratio_20','rally_net_20','dip_net_20','spread20','gapmed','absorb_resid_5','size']].tail(2).to_string())
