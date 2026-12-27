import time,json; from sb import get; from investor_split import run
from collections import defaultdict
R='/order-trade/running-trade'; A='RUNNING_TRADE_ACTION_TYPE_'; V='RUNNING_TRADE_INVESTOR_TYPE_FOREIGN_'
def window(d,buyer,a,b,sym=None,maxs=400,min_value=None):
    """trades in [a,b) of the clock where the foreign side was the EARLIER order: buyer True = foreign bought, the seller came later"""
    k={'date':d,'limit':100,'sort':'ASC','order_by':'RUNNING_TRADE_ORDER_BY_TIME','action_type':A+('SELL' if buyer else 'BUY'),'investor_type':V+('BUY' if buyer else 'SELL'),'time_range.start':a,'time_range.end':b,**({'symbols':[sym]} if sym else {}),**({'value_from':min_value} if min_value else {})}
    o=defaultdict(lambda:[0.0,0.0,0]); seen=set(); cur=None; p=e429=wrong=0; first=last=None; t0=time.time()
    while time.time()-t0<maxs:
        c,j,n,s=get(R,{**k,**({'trade_number':cur} if cur else {})}); p+=1
        if c==429: e429+=1; time.sleep(3+2*min(e429,5)); continue
        if c!=200: raise RuntimeError(f'{c} {str(j)[:150]}')
        L=(j.get('data') or {}).get('running_trade') or []; new=0
        for t in L:
            if t['id'] in seen: continue
            seen.add(t['id']); new+=1; first=first or t['time']; last=t['time']
            wrong+=t['action']!=('sell' if buyer else 'buy') or t['buyer' if buyer else 'seller'][-2:-1]!='F'
            if t['market_board']=='RG': x=o[t['code']]; x[0]+=float(t['value']['raw']); x[1]+=float(t['lot'].replace(',','')); x[2]+=1
        if not new or len(L)<100: return dict(o),p,e429,wrong,first,last,len(seen),True
        cur=L[-1]['trade_number']
    return dict(o),p,e429,wrong,first,last,len(seen),False
if __name__=='__main__':
    for a,b in (('08:00','17:00'),('08:00:00','17:00:00'),('10:00','10:05'),('10:00:00','10:05:00')):
        try: r=window('2026-12-21',True,a,b,'AADI'); print(a,b,r[1:],r[0])
        except RuntimeError as e: print(a,b,e)
    I=json.load(open('inv.json')); F=I['FOREIGN|REGULER']
    for buyer,s,want in ((True,0,6.25278),(False,1,8.58598)):
        r=window('2026-12-21',buyer,'08:00','17:00','AADI'); print('foreign aggressive','buy' if buyer else 'sell','= total',F[s]['AADI'][0]/1e9,'- passive',r[0]['AADI'][0]/1e9,'=',round((F[s]['AADI'][0]-r[0]['AADI'][0])/1e9,8),'want',want,'pages',r[1])
