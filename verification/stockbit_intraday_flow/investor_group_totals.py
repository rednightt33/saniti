import time,json; from sb import get
I=json.load(open('inv.json')); X='AADI'; q=lambda k,s:I[k+'|REGULER'][s].get(X,[0])[0]/1e9
print('truth raw: buy F 6.25278 D 11.330405 | sell F 8.58598 D 19.7488625 | total foreign buy',q('FOREIGN',0),'sell',q('FOREIGN',1),'domestic buy',q('DOMESTIC',0),'sell',q('DOMESTIC',1))
G='/order-trade/running-trade/group'; O={'date':'2026-12-21','symbols':[X],'order_by':'RUNNING_TRADE_ORDER_BY_TIME','sort':'ASC','limit':1}
def t(tag,p=G,**k):
    for w in (0,4):
        time.sleep(.35+w); c,j,n,s=get(p,{**O,**k})
        if c!=429: break
    d=j.get('data') or {}; z=d.get('total') or {}; L=d.get('running_trade_group') or []
    print(f'{tag:46}',c,z and (z['value']['raw']/1e9,z['frequency']['raw'],z['lot']['raw']),n if c==200 else str(j)[:120],'rows',len(L))
A='RUNNING_TRADE_ACTION_TYPE_'; V='RUNNING_TRADE_INVESTOR_TYPE_'
t('no filter')
for b in ('BOARD_TYPE_REGULAR','RG','MARKET_BOARD_REGULER'): t('market_board '+b,market_board=b)
for a in ('BUY','SELL'): t('action '+a,action_type=A+a)
for v in ('FOREIGN_BUY','FOREIGN_SELL','DOMESTIC_BUY','DOMESTIC_SELL'): t('investor '+v,investor_type=V+v)
for a in ('BUY','SELL'):
    for v in ('FOREIGN_BUY','FOREIGN_SELL','DOMESTIC_BUY','DOMESTIC_SELL'): t(a+' & '+v,action_type=A+a,investor_type=V+v)
for a in ('BUY','SELL'): t('group_action '+a,group_action=A+a); t('group_action_type '+a,group_action_type=A+a)
