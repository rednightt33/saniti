import sys, json, time
sys.path.insert(0,'.'); import h
from concurrent.futures import ThreadPoolExecutor
P=sys.argv[1]; B=int(sys.argv[2]); N=int(sys.argv[3]); f=sys.argv[4] if len(sys.argv)>4 else 'f02_batch.sql'; lim=int(sys.argv[5]) if len(sys.argv)>5 else 9999
T=h.tickers('2026-12-11')[:lim]
batches=[T[i:i+B] for i in range(0,len(T),B)]
def one(b):
    r,ms=h.timing([(t,P) for t in b], f)
    return dict(first=b[0],n=len(b),res=r,ms=ms)
t0=time.time()
with ThreadPoolExecutor(N) as ex: res=list(ex.map(one,batches))
bad=[x for x in res if isinstance(x['res'],str)]
print(f"from={P} batch={B} at_once={N} tickers={len(T)} rows={sum(int(x['res'][0]) for x in res if not isinstance(x['res'],str))} wall={time.time()-t0:.1f}s sum_ms={sum(x['ms'] for x in res)} max_ms={max(x['ms'] for x in res)} errors={len(bad)} {bad[:1]}")
