"""read-only Stockbit GETs; the token is read from Railway into memory and never printed"""
import sys,json,time,http.client,os
from urllib.parse import urlencode
os.environ.pop('RAILWAY_TOKEN',None); sys.path.insert(0,'/home/user/saniti/scripts'); import railway_cli
for _ in range(4):
    try: _T=railway_cli.variables('stockbit-updater')['STOCKBIT_TOKEN']; break
    except Exception: time.sleep(4)
import urllib.request,urllib.error
def get(path,params=None):
    q='?'+urlencode(params,doseq=True) if params else ''
    r=urllib.request.Request('https://exodus.stockbit.com'+path+q,headers={'Authorization':'Bearer '+_T,'Accept':'application/json','Origin':'https://stockbit.com','Referer':'https://stockbit.com/','User-Agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'})
    t=time.time()
    try:
        with urllib.request.urlopen(r,timeout=40) as x: b=x.read(); c=x.status
    except urllib.error.HTTPError as e: b=e.read(); c=e.code
    except Exception as e: return 0,{'error':type(e).__name__},0,round(time.time()-t,2)
    try: j=json.loads(b)
    except Exception: j={'raw':b[:200].decode('utf8','replace')}
    return c,j,len(b),round(time.time()-t,2)
def shape(x,d=0):
    if isinstance(x,dict): return {k:shape(v,d+1) for k,v in x.items()} if d<5 else '{..}'
    if isinstance(x,list): return [f'len={len(x)}',shape(x[0],d+1),'last',shape(x[-1],d+1)] if x else []
    return x if not isinstance(x,str) else x[:60]
