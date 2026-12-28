"""The gateway's own client and checks against the real indicator service (service.ts): every output of the catalog in every way an AI may compare it, a rehearsal, and the definitions. 2026-12-28: 719 ways, none refused."""
from pathlib import Path
import asyncio, sys
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'apps/ai-gateway'))
from app import alarms; from app.alarms import Condition; from app.worker import Worker; from app.tools import catalog_text
async def main():
    w=Worker('http://127.0.0.1:8655','w'*32); cat=await w.catalog(); coins=await w.coins(); print(coins)
    cs=[Condition(indicator='dv_cvd_futures',output='delta',compare='sd',op='above',level=1),Condition(indicator='dv_open_interest',output='oi',compare='average',op='below'),Condition(indicator='rsi',compare='percentile',op='above',level=50),Condition(indicator='price',op='above',level=1),Condition(indicator='supertrend',output='direction',compare='value',op='above',level=0)]
    a={'alarm_id':7,'coins':None,'timeframe':'5m','match':'any','conditions':[alarms.one(c,cat,'5m',coins) for c in cs]}
    got=await w.check([alarms.for_worker(a, 0)]); c0=got['7']['coins'][0]; k=c0['closes'][-1]; print(c0['ticker'], len(c0['closes']), 'closes', k); print([alarms.said(c,cat)+' | '+alarms.number(c,v) for c,v in zip(a['conditions'],k['now'])])
    a['match']='all'; a['conditions']=a['conditions'][:3]; p=await w.rehearse(alarms.for_worker(a),3600); print(p)
    # two timeframes and two coins in one alarm
    mix=[Condition(indicator='dv_cvd_futures',output='delta',op='crosses_above',level=0),Condition(indicator='rsi',op='above',level=45,timeframe='4h'),Condition(indicator='dv_open_interest',output='oi',compare='average',op='above',timeframe='1h'),Condition(indicator='price',op='above',level=1,ticker=coins[1],timeframe='1D')]
    b={'alarm_id':8,'coins':None,'timeframe':'5m','match':'all','conditions':[alarms.one(c,cat,'5m',coins) for c in mix]}; got=await w.check([alarms.for_worker(b,0)]); k=got['8']['coins'][0]['closes'][-1]; print([alarms.said(c,cat)+' | '+alarms.number(c,v,cat) for c,v in zip(b['conditions'],k['now'])]); print('mixed', await w.rehearse(alarms.for_worker(b),3600))
    # every output of the catalog can be asked in every way the gateway lets through
    n=bad=0; asked=[]
    for x in cat['indicators']:
        for o in x['outs']:
            for cmp in ('value','average','sd','percentile'):
                try: c=alarms.one(Condition(indicator=x['key'],output=o['k'],compare=cmp,op='above',level=None if cmp=='average' else 1),cat,'1h',coins)
                except Exception: continue
                asked.append({'id':str(n),'tickers':coins[:1],'timeframe':'1D' if x['dailyOnly'] else '1h','match':'all','conditions':[c]}); n+=1
    for i in range(0,len(asked),200):
        r=await w.check(asked[i:i+200]); bad+=sum(1 for v in r.values() if v.get('error')); [print(v['id'], v['error']) for v in r.values() if v.get('error')][:0]
    print(n,'ways asked,',bad,'refused by the service')
    t=catalog_text(cat,family='Contract'); print(len(t),'characters'); print(t[:900]); print(t[-700:]); await w.close()
asyncio.run(main())
