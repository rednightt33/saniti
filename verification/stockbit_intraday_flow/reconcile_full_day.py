"""Compares the pulled full-day flow with the broker table: buy + sell = traded value, lots and frequency, every stock and date.
usage: reconcile_full_day.py OUT_DIR   (prints per month and the dates that differ; reads Feature 05 month by month)"""
import csv,glob,gzip,os,sys,time
from collections import defaultdict
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','terminal_api')); import pgq
def rows(sql):
    for w in (0,5,15,30):
        time.sleep(w); r=pgq.q(sql)
        if 'rows' in r: return r['rows']
    raise RuntimeError(str(r)[:200])
O=sys.argv[1]; f=lambda x: float(x or 0); M=defaultdict(list)
for p in sorted(glob.glob(O+'/*.csv.gz')): M[os.path.basename(p)[:7]].append(p)
tot=[0]*8; KIND=defaultdict(int); days={}
for m,ps in sorted(M.items()):
    a,b=os.path.basename(ps[0])[:10],os.path.basename(ps[-1])[:10]; T={}
    for d,t,v,l,k in rows(f"""SELECT trade_date::text,ticker,sum(buy_value)::text,sum(buy_lots)::text,sum(buy_freq)::text FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE trade_date BETWEEN '{a}' AND '{b}' AND market_board='Regular' GROUP BY 1,2"""): T[d[:10],t]=(f(v),f(l),f(k))
    c=[0]*8; c[0]=len(ps)
    for p in ps:
        d=os.path.basename(p)[:10]; R={r['code']:r for r in csv.DictReader(gzip.open(p,'rt'))}; n=miss=part=0; gap=full=0.0
        for (e,t),(v,l,k) in T.items():
            if e!=d or v<=0: continue
            n+=1; full+=v; r=R.get(t)
            if not r: miss+=1; gap+=v; continue
            s=f(r['buy_value'])+f(r['sell_value']); x=abs(f(r['buy_lot'])+f(r['sell_lot'])-l)>=.5; y=f(r['buy_frequency'])+f(r['sell_frequency'])!=k; c[4]+=x; c[5]+=y; KIND[len(t)==4,bool(x),bool(y)]+=1
            if abs(s-v)>=1: part+=1; gap+=abs(s-v)
        c[1]+=n; c[2]+=miss; c[3]+=part; c[6]+=gap; c[7]+=full
        if miss or part: days[d]=(n,miss,part,gap/full)
    tot=[x+y for x,y in zip(tot,c)]; print(m,'dates',c[0],'stock-days',c[1],'missing',c[2],'value differs',c[3],'lots differ',c[4],'freq differ',c[5],f'gap {100*c[6]/max(c[7],1):.4f}%',flush=True)
print('TOTAL dates',tot[0],'stock-days',tot[1],'missing',tot[2],'value differs',tot[3],'lots differ',tot[4],'freq differ',tot[5],f'gap {100*tot[6]/max(tot[7],1):.5f}%')
print('dates that differ',len(days),'first',list(days.items())[:3],'last',list(days.items())[-3:]); print('worst',sorted(days.items(),key=lambda z:-z[1][3])[:5])
print('(four letters, lots differ, freq differs): rows',dict(KIND))
