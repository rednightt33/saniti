import sys; sys.path.insert(0,'.'); import h, time, json
from h import pgq
from concurrent.futures import ThreadPoolExecutor
ents=[r[0] for r in pgq.q("""select ticker from public."Feature_Index_Entity" order by 1""")['rows']]
P=sys.argv[1]
def q(t):
    n=h.newq([(t,P)]).replace('public."Feature_05_Foreign_Domestic_Broker_Detail"','public."Feature_05_Foreign_Domestic_Broker_Detail_INDEX"')
    a=pgq.q(h.PRE+"SELECT count(*), sum(hashtext(z::text)::bigint) FROM ("+n+") z")
    s=f"""SELECT {h.F02COLS} FROM public."Feature_02_Broker_Rolling_INDEX" WHERE ticker='{t}' AND date>='{P}'"""
    b=pgq.q(h.PRE+"SELECT count(*), sum(hashtext(z::text)::bigint) FROM ("+s+") z")
    return t, a.get('error') or a['rows'][0], b.get('error') or b['rows'][0], a['_ms']
t0=time.time(); ok=0; rows=0; ms=0; bad=[]
with ThreadPoolExecutor(2) as ex:
    for t,a,b,m in ex.map(q,ents):
        ms+=m
        if a==b and not isinstance(a,str): ok+=1; rows+=int(a[0])
        else: bad.append((t,a,b)); print('DIFF',t,a,b,flush=True)
print('INDEX F02 from',P,'entities',len(ents),'equal(hash)',ok,'rows',rows,'bad',len(bad),'new_ms_sum',ms,'wall',round(time.time()-t0,1),flush=True)
