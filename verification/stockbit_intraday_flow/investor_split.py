import sys,time,json; from sb import get; from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor as T
def run(side,sym=None,sort='ASC',maxs=55,d='2026-12-21',inv=True):
    """trades whose aggressor is foreign (side buy or sell); inv False: every trade of the stock"""
    o=defaultdict(float); n=p=wrong=0; seen=set(); cur=None; t0=time.time(); last=None
    k={'date':d,'limit':100,'sort':sort,'order_by':'RUNNING_TRADE_ORDER_BY_TIME',**({'symbols':[sym]} if sym else {})}
    if inv: k.update(action_type='RUNNING_TRADE_ACTION_TYPE_'+side,investor_type=f'RUNNING_TRADE_INVESTOR_TYPE_FOREIGN_{side}')
    while time.time()-t0<maxs:
        c,j,b,s=get('/order-trade/running-trade',{**k,**({'trade_number':cur} if cur else {})}); p+=1
        if c==429: time.sleep(4); continue
        L=(j.get('data') or {}).get('running_trade') or []; new=0
        for t in L:
            if t['id'] in seen: continue
            seen.add(t['id']); new+=1; last=t['time']; g=(t['buyer'] if t['action']=='buy' else t['seller'])[-2:-1]
            if inv and (t['action']!=side.lower() or g!='F'): wrong+=1
            if t['market_board']=='RG': n+=1; o[t['code'],t['action'],g]+=float(t['value']['raw'])
        if not new: return o,n,p,True,wrong,last,time.time()-t0
        cur=L[-1]['trade_number']; time.sleep(.1)
    return o,n,p,False,wrong,last,time.time()-t0
if __name__=='__main__':
    I=json.load(open('inv.json')); A,F=I['ALL|REGULER'],I['FOREIGN|REGULER']; q=lambda o,s:sum(v[2] for t,v in o[s].items() if len(t)==4)
    print('trades of the market',round(q(A,0)+q(A,1)),'| with a foreign buyer',round(q(F,0)),'a foreign seller',round(q(F,1)))
    X='AADI'
    with T(3) as ex:
        h=[ex.submit(run,'BUY',X),ex.submit(run,'SELL',X),ex.submit(run,'',X,'ASC',75,'2026-12-21',False)]; b,s,a=[x.result() for x in h]
    fb,fs=b[0][X,'buy','F']/1e9,s[0][X,'sell','F']/1e9
    print(X,'filtered: foreign aggressive buy',fb,'sell',fs,'pages',b[2]+s[2],'whole',b[3],s[3],'wrong rows',b[4]+s[4]); print('   every trade:',{k[1:]:v/1e9 for k,v in a[0].items()},'trades',a[1],'pages',a[2],'whole',a[3]); print('   total flow',A[0][X][0]/1e9,A[1][X][0]/1e9)
