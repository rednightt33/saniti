import json,re,time
w=lambda t: time.strftime('%d %H:%M',time.gmtime(t+7*3600)) if t else None
for l in open('/tmp/claude-0/s/462163595906/scratchpad/watch/last.log'):
    m=re.search(r'OUT (\{.*\})',l)
    if not m: continue
    for k,v in json.loads(m[1]).items():
        if isinstance(v,dict):
            for q in ('at','next_check','last','ended_at','entry_at','created_at'):
                if isinstance(v.get(q),(int,float)): v[q]=w(v[q])
            r=v.pop('reasons',None) if k not in ('run',) else None; v={a:b for a,b in v.items() if b is not None}; print('##',k,json.dumps(v,ensure_ascii=False)[:1100 if 'alarm' not in k else 330])
            if r: print('   ',r)
        else: print('##',k,w(v))
