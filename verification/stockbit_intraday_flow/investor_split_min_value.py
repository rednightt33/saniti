import sys,time,json,threading; from sb import get
from concurrent.futures import ThreadPoolExecutor as T
R='/order-trade/running-trade'; A='RUNNING_TRADE_ACTION_TYPE_'; V='RUNNING_TRADE_INVESTOR_TYPE_FOREIGN_'
MV={'value_from':int(sys.argv[3])}; d=sys.argv[1]; W=int(sys.argv[2]); st={'req':0,'429':0,'wrong':0}; pause=[0.0]; lock=threading.Lock(); TR=({},{})
hm=lambda m:f'{m//60:02d}:{m%60:02d}'
E=[480,541]+list(range(561,961,20))+[966,1020]; TASK=[(s,a,b) for a,b in zip(E,E[1:]) for s in(0,1)]      # s 0: foreign bought passively, 1: foreign sold passively
def w1(t):
    s,a,b=t; k={**MV,'date':d,'limit':100,'sort':'ASC','order_by':'RUNNING_TRADE_ORDER_BY_TIME','action_type':A+('SELL','BUY')[s],'investor_type':V+('BUY','SELL')[s],'time_range.start':hm(a),'time_range.end':hm(b)}; cur=None; mine=set()
    while True:
        x=pause[0]-time.time()
        if x>0: time.sleep(x)
        c,j,n,_=get(R,{**k,**({'trade_number':cur} if cur else {})})
        with lock: st['req']+=1
        if c==429:
            st['429']+=1; pause[0]=time.time()+3; continue
        if c!=200:
            if c in(0,500,502,503): time.sleep(2); continue
            raise RuntimeError(f'{t} {c} {str(j)[:120]}')
        L=(j.get('data') or {}).get('running_trade') or []; new=[q for q in L if q['id'] not in mine]
        for q in new:
            mine.add(q['id']); st['wrong']+=q['action']!=('sell','buy')[s] or q[('buyer','seller')[s]][-2:-1]!='F'
            if q['market_board']=='RG': TR[s][q['id']]=(q['code'],float(q['value']['raw']),float(q['lot'].replace(',','')))
        if not new or len(L)<100: return len(mine)
        cur=L[-1]['trade_number']
t0=time.time()
with T(W) as ex:
    F=[ex.submit(w1,t) for t in TASK]; n=0
    for f in F: n+=f.result()
s=time.time()-t0; out=({},{})
for i in(0,1):
    for c,v,l in TR[i].values(): x=out[i].setdefault(c,[0,0,0]); x[0]+=v; x[1]+=l; x[2]+=1
json.dump(out,open(f'pas_{d}_v{sys.argv[3]}.json','w')); print(d,'workers',W,'windows',len(TASK),'trades',[len(x) for x in TR],'rows read',n,st,round(s),'s =',round(st['req']/s,1),'a second',flush=True)
