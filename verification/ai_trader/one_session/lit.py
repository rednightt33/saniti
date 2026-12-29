import csv,gzip,io,json,os,time,urllib.parse,urllib.request,psycopg
from psycopg.rows import dict_row
U,K=os.environ['W_URL'].rstrip('/'),os.environ['W_KEY']
def ask(path,body=None,raw=False,**q):
    r=urllib.request.Request(U+path+('?'+urllib.parse.urlencode(q) if q else ''),data=json.dumps(body).encode() if body is not None else None,headers={'x-indicator-worker-key':K,'accept-encoding':'gzip'})
    b=urllib.request.urlopen(r,timeout=120).read(); b=gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b
    return b.decode() if raw else json.loads(b)
with psycopg.connect(os.environ['DATABASE_URL'],row_factory=dict_row) as c:
    c.execute('SET TRANSACTION READ ONLY')
    e=c.execute("SELECT entry FROM ai_trader.strategy WHERE trader='claude-7' AND name='t1_short_pantulan_gagal' ORDER BY version DESC LIMIT 1").fetchone()['entry']
print('ENTRY',json.dumps(e))
al={'id':'x','tickers':e['coins'],'timeframe':e['timeframe'],'match':'all','conditions':e['conditions'],**({'setup':e['setup']} if e.get('setup') else {})}
p=ask('/v1/rehearse',{'alarm':al,'quiet_seconds':300}); print('EDGE',json.dumps(p))
keys=sorted({x['indicator'] for x in e['conditions']}); num=lambda s: float(s) if s not in ('',None) else None
for t in e['coins']:
    r=list(csv.DictReader(io.StringIO(ask('/v1/past',raw=True,ticker=t,tf='1h',keys=','.join(keys)))))
    cols=[k for k in r[0] if '.' in k]; rsi=[num(x['rsi.rsi']) for x in r]; big=[num(x['dv_trap.big_l']) for x in r]; cm=next(k for k in cols if k.startswith('cmf') or 'cmf' in k); cmf=[num(x[cm]) for x in r]; T=[x['time'] for x in r]
    end=time.time(); ago=lambda s: (end-time.mktime(time.strptime(s,'%Y-%m-%dT%H:%M:%SZ'))+time.timezone)/86400
    cross=[i for i in range(1,len(r)) if rsi[i] is not None and rsi[i-1] is not None and rsi[i]>30 and rsi[i-1]<=30 and ago(T[i])<p['days']]
    trap=[i for i in cross if any(b==1 for b in big[max(0,i-72):i+1])]; both=[i for i in trap if cmf[i] is not None and cmf[i]<-.13]
    miss=lambda v:sum(1 for i in range(len(r)) if v[i] is None and ago(T[i])<p['days'])
    print('MINE',json.dumps({'coin':t,'rows':len(r),'cross':len(cross),'trap':len(trap),'all':len(both),'at':[T[i] for i in both],'cmf':[round(cmf[i],3) if cmf[i] is not None else None for i in trap],'none':[miss(rsi),miss(big),miss(cmf)],'cols':cols if t==e['coins'][0] else 0}))
    h=ask('/v1/history',ticker=t,tf='1h',keys=','.join(keys)); n=len(h['t']); H={k:v for k,v in h['columns'].items()}; hr=H['rsi.rsi']; hb=H['dv_trap.big_l']; hc=H[cm]
    ho=[i for i in range(1,n) if hr[i] is not None and hr[i-1] is not None and hr[i]>30 and hr[i-1]<=30 and any(b==1 for b in hb[max(0,i-72):i+1]) and hc[i] is not None and hc[i]<-.13 and (end-h['t'][i])/86400<p['days']]
    print('HELD',json.dumps({'coin':t,'n':n,'all':len(ho),'at':[time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(h['t'][i])) for i in ho]}))
print('JOB_DONE')
