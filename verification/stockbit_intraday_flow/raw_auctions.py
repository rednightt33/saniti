import sys,time; from sb import get
from collections import defaultdict
def stream(d,sort,stop,sym=None,maxs=55):
    """raw trades from one end of the date until stop(time); returns per stock [buy,sell], pages, trades, finished"""
    o=defaultdict(lambda:[0.0,0.0]); cur=None; seen=set(); n=p=0; t0=time.time(); last=None
    while time.time()-t0<maxs:
        k={'date':d,'limit':100,'sort':sort,'order_by':'RUNNING_TRADE_ORDER_BY_TIME',**({'symbols':[sym]} if sym else {}),**({'trade_number':cur} if cur else {})}
        c,j,b,s=get('/order-trade/running-trade',k); p+=1
        if c==429: time.sleep(4); continue
        L=(j.get('data') or {}).get('running_trade') or []
        if c!=200 or not L: return o,p,n,f'stopped {c} rows {len(L)} at {last}'
        new=0
        for t in L:
            if t['id'] in seen: continue
            seen.add(t['id']); new+=1; last=t['time']
            if stop(t['time']): return o,p,n,'finished at '+t['time']
            if t['market_board']=='RG': n+=1; o[t['code']][t['action']!='buy']+=float(t['value']['raw'])
        if not new: return o,p,n,f'no new rows at {last}'
        cur=L[-1]['trade_number']; time.sleep(.15)
    return o,p,n,f'time up at {last}'
if __name__=='__main__':
    d='2026-12-21'; b=lambda o:[round(x/1e9,2) for x in o['BBRI']]
    o,p,n,e=stream(d,'ASC',lambda t:t>='09:00:00','BBRI'); print('BBRI pre  want 13.78/20.75 got',b(o),'pages',p,'trades',n,e,flush=True)
    o,p,n,e=stream(d,'DESC',lambda t:t<'15:50:00','BBRI'); print('BBRI post want 12.01/30.78 got',b(o),'pages',p,'trades',n,e,flush=True)
