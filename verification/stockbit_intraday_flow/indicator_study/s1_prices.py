import os; W=os.environ['FLOW_STUDY_DIR']   # a work folder outside Git (prices and joined rows are market data)
os.makedirs(W+'/px',exist_ok=True)
import sys,json,calendar
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','terminal_api')); import pgq
from concurrent.futures import ThreadPoolExecutor
def q(s):
    for _ in range(5):
        r=pgq.q(s)
        if 'rows' in r: return r['rows']
    raise SystemExit(str(r)[:300])
def m(x):
    y,mo=x; a=f'{y}-{mo:02d}-01'; b=f'{y}-{mo:02d}-{calendar.monthrange(y,mo)[1]}'
    r=q(f"select date,ticker,open,high,low,close,volume from public.\"Price_Stock_Indonesia_IDX\" where timeframe='Daily' and date between '{a}' and '{b}'")
    json.dump(r,open(f'{W}/px/{y}-{mo:02d}.json','w')); return (y,mo,len(r))
L=[(y,mo) for y in range(2023,2027) for mo in range(1,13) if (y,mo)>=(2023,6)]
with ThreadPoolExecutor(3) as ex:
    for z in ex.map(m,L): print(*z,end=' | ')
