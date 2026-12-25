import sys, json, time
sys.path.insert(0,'.'); import h
from concurrent.futures import ThreadPoolExecutor
P=sys.argv[1]; B=int(sys.argv[2]); out=sys.argv[3]; f=sys.argv[4] if len(sys.argv)>4 else 'f02_batch.sql'
T=h.tickers('2026-12-11')
batches=[T[i:i+B] for i in range(0,len(T),B)]
def one(b):
    r,ms=h.equal([(t,P) for t in b], f)
    return dict(first=b[0],n=len(b),res=r,ms=ms)
t0=time.time(); res=[]
with ThreadPoolExecutor(3) as ex:
    for x in ex.map(one,batches):
        res.append(x)
        if isinstance(x['res'],str) or x['res'][2] or x['res'][3] or x['res'][0]!=x['res'][1]: print('PROBLEM',x,flush=True)
json.dump(res,open(out,'w'))
ok=[x for x in res if not isinstance(x['res'],str)]
print('batches',len(res),'ok',len(ok),'rows new',sum(x['res'][0] for x in ok),'stored',sum(x['res'][1] for x in ok),'new-not-stored',sum(x['res'][2] for x in ok),'stored-not-new',sum(x['res'][3] for x in ok),'wall',round(time.time()-t0,1),'sum_ms',sum(x['ms'] for x in res))
