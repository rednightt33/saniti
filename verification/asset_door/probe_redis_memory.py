"""Redis bytes per candle for the live worker, on a scratch Redis at port 56379 (redis-server --port 56379 --save "")."""
import redis,random,time
r=redis.Redis(port=56379); r.flushall(); b0=r.info("memory")["used_memory"]; t=1798070400; n=0
TF={"5m":300,"15m":900,"30m":1800,"1h":3600,"4h":14400,"1D":86400}; p=r.pipeline(transaction=False); t0=time.time()
for c in range(128):
    for tf,s in TF.items():
        for k in range(2*86400//s):
            o=t+k*s; x=random.random()*100
            p.hset(f"asset:ohlcv:{tf}:CRYPTO:COIN{c}:{o}",mapping=dict(open=f"{x:.6f}",high=f"{x*1.01:.6f}",low=f"{x*.99:.6f}",close=f"{x:.6f}",volume=f"{x*12345:.4f}",seq=1798070400000000+n,prev_s=o-s,end_s=o+s,received_at_ms=o*1000,feed_delay_s=0,ws_event="du",status="closed",closed_at_ms=o*1000,closed_by="next_bar"))
            p.expire(f"asset:ohlcv:{tf}:CRYPTO:COIN{c}:{o}",172800); p.zadd(f"asset:bars:{tf}:CRYPTO:COIN{c}",{o:o}); n+=1
    p.execute()
u=r.info("memory")["used_memory"]-b0; print(n,"bars",round(u/n),"B/bar; 512 coins 2 days =",round(u*4/1e6),"MB",round(n/(time.time()-t0)),"bars/s")
