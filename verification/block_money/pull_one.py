"""One stock, month by month (a whole period in one query passes the 30 s statement limit): rows.json and tot.json in BLOCK_DIR.
Usage: BLOCK_DIR=... python3 pull_one.py TICKER 2024-02-15 2025-05-22"""
import json,os,sys,time,datetime as dt
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','terminal_api')); import pgq
os.chdir(os.environ['BLOCK_DIR'])
T,A,B=sys.argv[1],sys.argv[2],sys.argv[3]
r=pgq.q(f"""select date::text, ticker, total_buy_value::float8 from "Feature_03_Stock_Broker_Daily" where market_board='Regular' and ticker='{T}' and date between '{A}' and '{B}'""")
assert 'rows' in r, r; json.dump(r['rows'],open('tot.json','w')); print('days',len(r['rows']),r['_ms'],flush=True)
a=dt.date.fromisoformat(A); end=dt.date.fromisoformat(B); rows=[]
while a<=end:
    b=min((a.replace(day=1)+dt.timedelta(days=32)).replace(day=1)-dt.timedelta(days=1),end)
    for k in range(3):
        r=pgq.q(f"""select trade_date::text, ticker, broker, sum(net_value)::float8, sum(buy_value+sell_value)::float8, sum(net_lots)::float8 from "Feature_05_Foreign_Domestic_Broker_Detail"
          where market_board='Regular' and ticker='{T}' and trade_date between '{a}' and '{b}' group by 1,2,3""")
        if 'rows' in r: break
        print('retry',a,str(r)[:150],flush=True); time.sleep(10)
    assert 'rows' in r; rows+=r['rows']; print(a,b,len(r['rows']),r['_ms'],flush=True); a=b+dt.timedelta(days=1)
json.dump(rows,open('rows.json','w')); print('done',len(rows))
