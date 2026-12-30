import sys,json; sys.path.insert(0,'/tmp/claude-0/s/462163595906/scratchpad/audit3/A')
import os; os.chdir('/tmp/claude-0/s/462163595906/scratchpad/audit3/A'); sys.argv=['x','past']
from lib import *; from rules import *; import lib,past
r1,r4=past.load()
for C in r1.values(): C['dv_taker_futures.pct']=[None if v is None else 100 if v>0 else 0 for v in C['dv_cvd_futures.delta']]
lib.R['1h']=r1; lib.R['4h']=r4
coins={10:'BTC ETH HYPE XMR GRAM PEPE PUMP LIT RAY CVX DATA',11:'CVX HYPE PUMP LIT XMR',26:'HYPE XMR PEPE LIT',34:'PEPE HYPE RAY',24:'BTC HYPE PEPE RAY XMR',18:'RAY CVX ETH GRAM PUMP',31:'BTC ETH',33:'XMR'}
E={}
for sid,cs in coins.items():
    for c in cs.split():
        tf,idx,s=entries(sid,c); E[f'{sid} {c}']=[r1[c]['t'][i]+3600 for i in idx]
json.dump({'entries':E,'coins':{k:{x:v[x] for x in v} for k,v in r1.items()}},open('/tmp/claude-0/s/462163595906/scratchpad/replay/in.json','w'))
print({k:len(v) for k,v in E.items() if v})
