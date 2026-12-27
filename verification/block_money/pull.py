"""Block money study: one row a date, stock and broker (Regular board, net and gross value), read-only, five sessions a query
(about 0.6 s each; a whole year in one query passes the 30 s statement limit). Usage: BLOCK_DIR=... python3 pull.py 2026-01-01 2026-12-23"""
import json,time
import os,sys
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','terminal_api')); import pgq
os.chdir(os.environ['BLOCK_DIR'])   # a work folder outside Git: the rows are market data
A,B=sys.argv[1],sys.argv[2]; os.makedirs('rows',exist_ok=True)
r=pgq.q(f"""select date::text, ticker, total_buy_value::float8 from "Feature_03_Stock_Broker_Daily" where market_board='Regular' and date between '{A}' and '{B}' and length(ticker)=4""")
assert 'rows' in r, r; json.dump(r['rows'],open('tot.json','w')); days=sorted({x[0] for x in r['rows']}); print('days',len(days),days[0],days[-1],r['_ms'],flush=True)
for i in range(0,len(days),5):
    a,b=days[i],days[min(i+4,len(days)-1)]; f=f'rows/{a}.json'
    if os.path.exists(f): continue
    for k in range(3):
        r=pgq.q(f"""select trade_date::text, ticker, broker, sum(net_value)::float8, sum(buy_value+sell_value)::float8 from "Feature_05_Foreign_Domestic_Broker_Detail"
          where market_board='Regular' and trade_date between '{a}' and '{b}' and length(ticker)=4 group by 1,2,3""")
        if 'rows' in r: break
        print('retry',a,str(r)[:200],flush=True); time.sleep(20)
    assert 'rows' in r; json.dump(r['rows'],open(f+'.tmp','w')); os.replace(f+'.tmp',f); print(a,b,len(r['rows']),r['_ms'],flush=True)
print('done',flush=True)
