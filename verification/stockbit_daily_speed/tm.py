import sys, json, time
sys.path.insert(0,'.'); import h
from concurrent.futures import ThreadPoolExecutor
feat=sys.argv[1]; P=sys.argv[2]; B=int(sys.argv[3]); N=int(sys.argv[4]); wm=sys.argv[5] if len(sys.argv)>5 else '64MB'
h.PRE=h.PRE.replace("work_mem='64MB'",f"work_mem='{wm}'")
T=h.tickers('2026-12-11')
batches=[T[i:i+B] for i in range(0,len(T),B)]
fn=h.timing if feat=='f02' else h.timing6
def one(b):
    r,ms=fn([(t,P) for t in b]); return dict(first=b[0],res=r,ms=ms)
t0=time.time()
with ThreadPoolExecutor(N) as ex: res=list(ex.map(one,batches))
bad=[x for x in res if isinstance(x['res'],str)]
print(f"{feat} from={P} batch={B} at_once={N} work_mem={wm} tickers={len(T)} rows={sum(int(x['res'][0]) for x in res if not isinstance(x['res'],str))} wall={time.time()-t0:.1f}s sum_ms={sum(x['ms'] for x in res)} max_ms={max(x['ms'] for x in res)} errors={len(bad)}",flush=True)
