"""Cross-checks the pulled foreign flow (pull_investor_flow.py) with the total flow the Trade Flow indicators read and with the
broker table. usage: check_investor_flow.py FOREIGN_DIR   (read-only; prints counts and the first rows that differ)
Total T = public."IDX_Stock_Flow_Daily" (what the publisher reads). Foreign F = the pulled files. Domestic D = T - F.
 1 the same stock-dates in T and F          2 F and D, flow and passive, never below 0 (value, lots, trades)
 3 F's whole buying and selling (flow + passive) = the broker table's Foreign, a source of its own
 4 D's whole buying and selling = the broker table's Domestic           5 buying = selling = the traded value
 6 the average price of F and of D lies inside the day's low and high
A stock-date the broker table does not hold at all is counted apart ("not in the broker table"), four-letter codes and others apart; lots
that differ by one ratio on every side of a stock-date are the table's split basis (README), any other lot difference is a finding."""
import csv,glob,gzip,os,sys,time
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict,Counter
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','terminal_api')); import pgq
def rows(sql):
    for w in (0,5,15,30):
        time.sleep(w); r=pgq.q(sql)
        if 'rows' in r: return r['rows']
        if 'error' in r and 'columns' not in r: err=r['error']
    raise RuntimeError(str(r)[:300])
f=lambda x: float(x or 0); U=('value','lot','frequency'); K=('foreign_flow_buy_','foreign_passive_buy_','foreign_flow_sell_','foreign_passive_sell_')
M=defaultdict(list)
for p in sorted(glob.glob(sys.argv[1]+'/*.csv.gz')): M[os.path.basename(p)[:7]].append(p)
N=Counter(); first=defaultdict(list); money=Counter(); gap=Counter()
def bad(k,*x):
    N[k]+=1
    if len(first[k])<6: first[k].append(x)
def read(ps):
    ds=[os.path.basename(p)[:10] for p in ps]; q="trade_date IN ("+','.join(f"'{d}'" for d in ds)+")"
    T={(r[0][:10],r[1]):[f(x) for x in r[2:]] for r in rows(f'SELECT trade_date::text,ticker,buy_value::text,buy_lots::text,buy_freq::text,sell_value::text,sell_lots::text,sell_freq::text FROM public."IDX_Stock_Flow_Daily" WHERE {q}')}
    B={}
    for r in rows(f"""SELECT trade_date::text,ticker,investor_type,sum(buy_value)::text,sum(buy_lots)::text,sum(buy_freq)::text,sum(sell_value)::text,sum(sell_lots)::text,sum(sell_freq)::text
        FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE {q} AND market_board='Regular' GROUP BY 1,2,3"""): B[r[0][:10],r[1],r[2]]=[f(x) for x in r[3:]]+[r[5] is not None and r[8] is not None]
    P={(r[0][:10],r[1]):(f(r[2]),f(r[3])) for r in rows(f"""SELECT date::text,ticker,low::text,high::text FROM public."Price_Stock_Indonesia_IDX" WHERE date IN ({','.join(f"'{d}'" for d in ds)}) AND timeframe ILIKE '%d%'""")}
    return ds,T,B,P
X=ThreadPoolExecutor(3); H={m:X.submit(read,ps) for m,ps in M.items()}
for m,ps in sorted(M.items()):
    before=Counter(N); ds,T,B,P=H.pop(m).result()
    kinds=set(k[2] for k in B); N['kinds '+str(sorted(kinds))]+=1
    F={}
    for p in ps:
        for r in csv.DictReader(gzip.open(p,'rt')):
            k=(r['date'],r['code'])
            if k in F: bad('0 twice in a file',*k)
            F[k]=[[f(r[a+u]) for u in U] for a in K]
    for k in set(T)-set(F): bad('1 in the total only',*k)
    for k in set(F)-set(T): bad('1 in the foreign file only',*k,F[k])
    for k in set(T)&set(F):
        N['stock-dates']+=1; t=T[k]; fb,pb,fs,ps_=F[k]; tb,ts=t[:3],t[3:]
        parts={'foreign buy':fb,'foreign sell':fs,'domestic buy':[a-b for a,b in zip(tb,fb)],'domestic sell':[a-b for a,b in zip(ts,fs)],
               'domestic passive buy':[a-b for a,b in zip(ts,pb)],'domestic passive sell':[a-b for a,b in zip(tb,ps_)]}
        for n,x in parts.items():
            for u,y in zip(U,x):
                if y<-0.5: bad(f'2 below zero {n} {u}',*k,y)
            if len({y>0.5 for y in x})>1: bad(f'2 value, lots and trades disagree {n}',*k,x)
        for n in ('foreign buy','foreign sell','domestic buy','domestic sell'): money[n]+=parts[n][0]
        money['total buy']+=tb[0]; money['total sell']+=ts[0]
        whole={'Foreign':([a+b for a,b in zip(fb,pb)],[a+b for a,b in zip(fs,ps_)]),
               'Domestic':([a+b for a,b in zip(parts['domestic buy'],parts['domestic passive buy'])],[a+b for a,b in zip(parts['domestic sell'],parts['domestic passive sell'])])}
        four=len(k[1])==4; kind='stocks' if four else 'warrants and other codes'; lots=[]; N['all '+kind]+=1
        if not any(k+(i,) in B for i in kinds): bad(f'not in the broker table: {kind}',*k,tb[0]+ts[0]); money['not in the broker table: '+kind]+=tb[0]+ts[0]; whole={}
        else: N[f'compared with the broker table: {kind}']+=1
        for who,(b,s) in whole.items():
            z=next((B[k+(i,)] for i in kinds if i[0]==who[0] and k+(i,) in B),[0]*6+[True])
            for side,x,y in (('buying',b,z[:3]),('selling',s,z[3:6])):
                n=f'{who} {side}'; money['broker '+n]+=y[0]; money['ours '+n]+=x[0]
                if abs(x[0]-y[0])>=1: bad(f'3-4 value {n} {kind}',*k,x[0],y[0]); gap[n]+=abs(x[0]-y[0])
                if four and z[6] and abs(x[2]-y[2])>=.5: bad(f'3-4 trades {n}',*k,x[2],y[2])
                if four and x[1]>0: lots.append(y[1]/x[1])
        if lots and any(abs(z-1)*1>1e-9 for z in lots): bad('3-4 lots: one ratio, the split basis' if max(lots)-min(lots)<=1e-6*max(lots) else '3-4 lots: no single ratio',*k,lots)
        if k in P and tb[1]+ts[1]>0:
            lo,hi=P[k]; avg=(tb[0]+ts[0])/(tb[1]+ts[1])/100
            if lo>0 and lo*.999<=avg<=hi*1.001:
                N['price: stock-dates']+=1
                for n in ('foreign buy','foreign sell','domestic buy','domestic sell'):
                    x=parts[n]
                    if x[1]>0.5 and not lo*.999<=x[0]/x[1]/100<=hi*1.001: bad(f'6 price outside the day, '+('adjusted price history' if lo%1 or hi%1 else 'WHOLE prices'),*k,n,x[0]/x[1]/100,lo,hi)
            else: N['price: another basis, not compared']+=1
    for k in B:
        if k[:2] not in T and B[k][0]+B[k][3]>0: bad('1 in the broker table only',*k)
    print(m,'dates',len(ds),{k:v-before[k] for k,v in N.items() if v!=before[k] and not k.startswith('kinds')},flush=True)
print('\nTOTAL dates',sum(map(len,M.values()))); [print(f'{v:>9}',k,*first.get(k,[]),sep='  ') for k,v in sorted(N.items())]
print('\nRp trillion'); [print(f'{v/1e12:14.6f}',k) for k,v in money.items()]; print('gap in value',dict(gap))
