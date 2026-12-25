"""Redis bytes per candle when a series is one hash of short rows (scratch Redis, port 56379, --hash-max-listpack-entries 1024 --hash-max-listpack-value 256)."""
import redis,random,time,json
r=redis.Redis(port=56379); t=1798070400
TF={"5m":300,"15m":900,"30m":1800,"1h":3600,"4h":14400,"1D":86400}
for name in ("compact_all_tf","compact_5m_only"):
    r.flushall(); b0=r.info("memory")["used_memory"]; n=0; p=r.pipeline(transaction=False); t0=time.time()
    for c in range(128):
        for tf,s in TF.items():
            if name.endswith("only") and tf!="5m": continue
            for k in range(3*86400//s):
                o=t+k*s; x=random.random()*100; n+=1
                p.hset(f"asset:bars:{tf}:{c}",str(o),json.dumps([round(x,6),round(x*1.01,6),round(x*.99,6),round(x,6),round(x*12345,4),1,1798070400000000+n,o-s],separators=(",",":")))
        p.execute()
    u=r.info("memory")["used_memory"]-b0; print(name,n,"bars",round(u/n),"B/bar; 512 coins 3 days =",round(u*4/1e6),"MB")
