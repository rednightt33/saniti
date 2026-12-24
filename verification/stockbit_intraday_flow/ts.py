import sys,time,json; sys.path.insert(0,'/home/user/saniti/verification/terminal_api'); from sb import get,shape; import pgq
def page(d,v,p,m='MARKET_TYPE_REGULER',i='INVESTOR_TYPE_ALL'):
    for w in (0,2,5):
        time.sleep(.3+w); c,j,n,s=get('/order-trade/top-stock',{'start':d,'end':d,'investor_type':i,'market_type':m,'value_type':v,'page':p})
        if c in (200,400): return c,(j.get('data') or {}),j
    return c,{},j
def allp(d,v,**k):
    o={'total':{},'top_buy':{},'top_sell':{}}; n=0
    for p in range(1,14):
        c,x,j=page(d,v,p,**k); n+=1; got=0
        for s in o:
            for r in x.get(s) or []: 
                if r['code'] not in o[s]: got+=1
                o[s][r['code']]=(float(r['value']['raw']),float(r['lot']['raw']),float(r['frequency']['raw']))
        if not got: break
    return o,n
if __name__=='__main__':
    d='2025-06-04'
    c,x,j=page(d,'VALUE_TYPE_NET',1); print('info',x.get('response_info'),{k:(len(v) if isinstance(v,list) else v) for k,v in x.items()})
    G,g=allp(d,'VALUE_TYPE_GROSS'); print('GROSS',{k:len(v) for k,v in G.items()},g,'requests')
    N,n=allp(d,'VALUE_TYPE_NET'); print('NET',{k:len(v) for k,v in N.items()},n,'requests')
    r=pgq.q(f"""SELECT ticker,sum(buy_value)::text FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE trade_date='{d}' AND market_board='Regular' AND length(ticker)=4 GROUP BY 1""")['rows']; R={a:float(b) for a,b in r}; print('traded stocks in the broker table',len(R))
    for t in ('BBCA','ANTM','BBRI','GOTO','ZATA'):
        time.sleep(.3); c,j,_,_=get('/order-trade/trade-book/chart',{'symbol':t,'date':d,'time_interval':'1m'}); q=j['data']; b,s=float(q['buy'][-1]['value']['raw']),float(q['sell'][-1]['value']['raw'])
        print(t,'trade flow buy',b,'sell',s,'net',b-s,'| gross buy/sell',G['top_buy'].get(t,(None,))[0],G['top_sell'].get(t,(None,))[0],'| net',N['top_buy'].get(t,(None,))[0],N['top_sell'].get(t,(None,))[0],'| table',R.get(t))
