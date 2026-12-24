"""512 coins, one anonymous 5m series each, 50 per socket: does all of it come, how often, how late, how much memory?"""
import asyncio,json,gzip,time,random,string,re,resource,collections,os,sys
sys.path.insert(0,"apps/asset-price-loader"); import tv
from websocket import create_connection
import threading
m=json.load(gzip.open("apps/asset-price-loader/manifest.json.gz"))
syms=[next(p for p in a["pairs"] if p["role"]=="primary")["symbol"] for a in m["assets"] if a["skip"] is None]
PER=int(sys.argv[1]); SECS=int(sys.argv[2]); T0=time.time()
rows=[syms[i:i+PER] for i in range(0,len(syms),PER)]; st=collections.Counter(); first={}; snap={}; upd=collections.Counter(); errs=[]; delay={}; lock=threading.Lock()
def run(k,ss):
    time.sleep(k*0.4)
    try:
        ws=create_connection("wss://data.tradingview.com/socket.io/websocket?from=chart&type=chart",origin=tv.ORIGIN,timeout=20,**tv._proxy())
        ws.send(tv.frame("set_auth_token",["unauthorized_user_token"])); ids={}
        for s in ss:
            c=tv._id("cs_"); ids[c]=s; ws.send(tv.frame("chart_create_session",[c,""]))
            ws.send(tv.frame("resolve_symbol",[c,"sym","="+json.dumps({"symbol":s,"adjustment":"splits","session":"regular"},separators=(",",":"))]))
            ws.send(tv.frame("create_series",[c,"s1","s1","sym","5",300]))
        end=T0+SECS; ws.settimeout(5)
        while time.time()<end:
            try: raw=ws.recv()
            except Exception as e:
                if "timed out" in str(e): continue
                raise
            st["bytes"]+=len(raw); ob,be=tv.parse_frames(raw)
            for b in be: ws.send(b)
            for o in ob:
                me,p=o.get("m"),o.get("p",[]); s=ids.get(p[0]) if p else None
                if me=="symbol_resolved": delay[s]=p[2].get("delay",0)
                elif me in("symbol_error","series_error","critical_error","protocol_error"): errs.append((s,me,str(p)[:120]))
                elif me=="timescale_update" and "s1" in p[1]: snap[s]=max(snap.get(s,0),len(p[1]["s1"].get("s",[]))); first.setdefault(s,time.time()-T0); st["ts"]+=1
                elif me=="du" and "s1" in p[1]: upd[s]+=1; st["du"]+=1
        ws.close()
    except Exception as e: errs.append(("socket",k,round(time.time()-T0),repr(e)[:120]))
th=[threading.Thread(target=run,args=(k,ss)) for k,ss in enumerate(rows)]; [t.start() for t in th]; [t.join() for t in th]
f=sorted(first.values()); q=sorted(snap.values())
print(f"PER={PER} sockets={len(rows)} got={len(first)}/{len(syms)} all_in={f[-1]:.0f}s pushes/s={st['du']/SECS:.0f} coins_pushed={len(upd)} MB={st['bytes']/1e6:.1f} rss={resource.getrusage(resource.RUSAGE_SELF).ru_maxrss//1024}MB cpu={time.process_time():.0f}s delay={collections.Counter(delay.values())}")
print("snapshot bars min/p5/median",q[0],q[len(q)//20],q[len(q)//2]); print("missing",[s for s in syms if s not in first][:10]); print("errs",len(errs),errs[:6]); print("top",upd.most_common(4))
