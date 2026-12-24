import sys,time; from ts import page; import pgq
from concurrent.futures import ThreadPoolExecutor as T
def day(d,ex):
    o={'top_buy':{},'top_sell':{}}; dup=0; p=1; n=0
    while True:
        r=list(ex.map(lambda q:page(d,'VALUE_TYPE_GROSS',q),range(p,p+3))); n+=3; end=False
        for c,x,j in r:
            assert c==200,(c,j)
            for s in o:
                for q in x.get(s) or []:
                    dup+=q['code'] in o[s]; o[s][q['code']]=float(q['value']['raw'])
            end|=not x.get('top_buy') and not x.get('top_sell')
        if end: return o,n,dup
        p+=3
def cmp(d,o):
    r=pgq.q(f"""SELECT ticker,sum(buy_value)::text FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE trade_date='{d}' AND market_board='Regular' AND length(ticker)=4 GROUP BY 1""")['rows']; R={a:float(b) for a,b in r if float(b)>0}
    S={k:o['top_buy'].get(k,0)+o['top_sell'].get(k,0) for k in set(o['top_buy'])|set(o['top_sell'])}
    off=[(k,o['top_buy'].get(k),o['top_sell'].get(k),R[k]) for k in sorted(R) if abs(S.get(k,0)-R[k])>=1]; return len(R),off,sum(R.values()),sum(abs(R[k]-S.get(k,0)) for k,*_ in off)
with T(3) as ex:
    for d in ('2023-09-01','2023-09-01','2023-09-04','2023-09-20','2026-04-15'):
        o,n,dup=day(d,ex); a,off,tot,gap=cmp(d,o); print(d,'requests',n,'repeated rows',dup,'stocks',a,'off',len(off),f'gap {gap/1e9:.3f}B of {tot/1e9:.0f}B',off[:3])
