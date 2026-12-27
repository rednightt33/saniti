# real rows for the mockup: BTC (and PEPE) 5m for 14 days and 1h for the year, futures and spot, readings, funding, liquidations
import sys,json,time; sys.path.insert(0,"/home/user/saniti/apps/asset-price-loader"); import tv,derivatives as d
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
OUT="/tmp/claude-0/s/880491391793/scratchpad/mock/data/"; END=1798329600; assert datetime.fromtimestamp(END,timezone.utc).day==27
def day(k): return datetime.fromtimestamp(END-k*86400,timezone.utc).strftime("%Y-%m-%d")
def kl(mk,s,tf,p,k):
    try: return d.candle_rows(f"{d.FILES}/{mk}/{k}/klines/{s}/{tf}/{s}-{tf}-{p}.zip")
    except FileNotFoundError: return {}
pool=ThreadPoolExecutor(16)
for code,fut,spot,m in (("BTC","BTCUSDT","BTCUSDT",1),("PEPE","1000PEPEUSDT","PEPEUSDT",1000)):
    out={}
    for tf,days,months in (("5m",30,[]),("1h",26,[f"2026-{x:02d}" for x in range(3,12)])):
        step=300 if tf=="5m" else 3600; F,S={},{}
        J=[(mk,s,tf,p,"monthly") for mk,s in((d.FUTURES,fut),(d.SPOT,spot)) for p in months]+[(mk,s,tf,day(k),"daily") for mk,s in((d.FUTURES,fut),(d.SPOT,spot)) for k in range(1,days+1)]
        for a,r in zip(J,pool.map(lambda a:kl(*a),J)): (F if a[0]==d.FUTURES else S).update(r)
        g=dict(zip(("_OI","_LSR","_FR","_LQSELL","_LQBUY"),pool.map(lambda n:{b[0]:b[1:] for b in tv.fetch_bars(f"BINANCE:{fut}.P{n}",tf,since=min(F),page=5000)[0]},("_OI","_LSR","_FR","_LQSELL","_LQBUY"))))
        rows=[];fr=None;fk=sorted(g["_FR"]);fi=0
        lq0=max(min(g["_LQSELL"],default=9e9),min(g["_LQBUY"],default=9e9))
        for t in sorted(F):
            if t>=END or F[t][4]<=0: continue
            while fi<len(fk) and fk[fi]<=t: fr=g["_FR"][fk[fi]][3]; fi+=1
            b=d.per_coin(F[t],m); s=S.get(t); oi=g["_OI"].get(t+step); l=g["_LSR"].get(t+step)
            lq=[ (g[n].get(t,(0,)*5)[4] or 0)*m if t>=lq0 else None for n in("_LQSELL","_LQBUY")]
            rows.append([t,b[3],b[4],b[7],s and s[4],s and s[7],oi and oi[0]*m,l and l[0],fr,lq[0],lq[1]])
        out[tf]=rows
        json.dump({"rows":[[t,*S[t][:5]] for t in sorted(S) if t<END and S[t][4]>0]},open(f"{OUT}aix_CRYPTO_{code}_{tf}.json","w"))
        print(code,tf,len(rows),"liq since",time.strftime("%m-%d",time.gmtime(lq0)),"null oi",sum(r[6] is None for r in rows),"null lsr",sum(r[7] is None for r in rows))
    # paid funding
    pay=[]
    for p in [f"2026-{x:02d}" for x in range(3,12)]:
        try: pay+=[(round(int(x[0])/60000)*60,float(x[2])) for x in d.lines(f"{d.FILES}/{d.FUTURES}/monthly/fundingRate/{fut}/{fut}-fundingRate-{p}.zip") if x[0].isdigit()]
        except FileNotFoundError: pass
    out["paid"]=pay
    D={}
    for y in (2024,2025,2026):
        for mo in range(1,13):
            D.update(kl(d.SPOT,spot,"1d",f"{y}-{mo:02d}","monthly") if (y,mo)<(2026,12) else {})
    for k in range(1,27): D.update(kl(d.SPOT,spot,"1d",day(k),"daily"))
    json.dump({"rows":[[time.strftime("%Y-%m-%d",time.gmtime(t)),*D[t][:5]] for t in sorted(D)]},open(f"{OUT}ax_CRYPTO_{code}.json","w"))
    json.dump(out,open(f"{OUT}deriv_{code}.json","w")); print(code,"days",len(D),"paid",len(pay))
