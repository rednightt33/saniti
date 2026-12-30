import json,re,time
w=lambda t: time.strftime('%d %H:%M',time.gmtime(t+7*3600)) if isinstance(t,(int,float)) else str(t)[5:16]
D='/tmp/claude-0/s/462163595906/scratchpad/watch/'; since=json.load(open(D+'params.json'))['since']
for l in open(D+'last.log'):
    m=re.search(r'OUT (\{.*\})',l)
    if not m: continue
    for k,v in json.loads(m[1]).items():
        if k=='now': print('now',w(v)); continue
        if ' ' not in k and k.startswith('claude'): print(k,'next',w(v['next_check']),'value',round(v['value'],2),'trouble',v.get('trouble'),'silent',v['silent'],'today',v['calls']['day'],'thinking',v['calls']['thinking'])
        elif k.endswith(' trade'): print('  TRADE',k,v['ticker'][7:],v['side'],v['status'],v['strategy'],'in',v['entry'],'now',v['price'],'stop',v['stop'],'target',v['target'],'usd',v['result_usd'] and round(v['result_usd'],2),'R',v['result_r'] and round(v['result_r'],2),v['ended_by'],w(v['created_at']))
        elif k.endswith(' alarm'):
            if v['new'] or (v['last'] or 0)>since: print('  ALARM',k,v['name'],'v',v['version'],v['timeframe'],[c[7:] for c in v['coins'] or []],'per day',v['per_day'],'rings',v['rings'],'last',w(v['last']) if v['last'] else None,v.get('error') or '')
        elif k=='run': print('  RUN',v['trader'],w(v['called_at']),v['state'],w(v['ended_at']) if v['ended_at'] else None,v['error'] or '',[r[:170] for r in v['reasons']])
        elif k in ('signal','rules','refused','ring','telegram','replay_failed','replay_differs','replay_sum'): print(' ',k.upper(),json.dumps(v,ensure_ascii=False)[:1500])
        else: print('  >>',k,w(v['at']),json.dumps({a:b for a,b in v.items() if a not in ('at','session_url','tickers') and b},ensure_ascii=False)[:1900])
