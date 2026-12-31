import json,sys,datetime as D
sys.path.insert(0,'/home/user/saniti/apps/ai-gateway')
from app.replayed import proof, unproven
full={}
for r,p,b in json.load(open('/tmp/claude-0/s/628112421367/scratchpad/sj/ranked.json')): full[r['strategy_id']]=(r,b)
new=None; same={}
for l in open('/tmp/claude-0/s/628112421367/scratchpad/sj/newest.log'):
    if l.startswith('OUT newest'): new=json.loads(l[11:])
    if l.startswith('OUT same'): _,_,i,rest=l.split(' ',3); same[int(i)]=json.loads(rest)
print('newest launched',len(new)); ok=[]; why={}
for sid,t,n,v,sums,wrong in new:
    p=proof([sums]) if sums else None; u=unproven(p) if p else ['no count']
    if p and not u: ok.append((sid,p))
    else: why[(t,n)]=(u, p and (p['trades'], round(p['mean'] or 0,2), p['strength'] and round(p['strength'],1)))
print('pass',len(ok),'not',len(why)); names={x[0]:(x[1],x[2]) for x in new}; good={s for s,_ in ok}
for sid,p in sorted(ok,key=lambda x:-x[1]['strength']):
    r,b=full[sid]; f=r['figures']; e=r['entry']; a=f['all']; coins=sorted(((k.split(':')[1],v['all']) for k,v in f['coins'].items()),key=lambda x:-(x[1][0] or 0))
    sm=[(names[i][0][7:]+' '+names[i][1],s) for i,s in same.get(sid,[]) if i in good]
    print(f"#{sid} C{r['trader'][7:]} {r['name']} v{r['version']} {e['side']} {e['timeframe']} | {a[0]} tr, win {a[1]}, +{a[2]}/{a[3]}, exp {a[4]}%, pf {a[7]}, R {p['mean']:.2f} [{p['low']:.2f}] str {p['strength']:.1f} since {D.date.fromtimestamp(f['since'])} | live {r['made']} | none {b and tuple(round(v,2) for v in b)} | same {sm}\n     coins: "+', '.join(f"{c} {x[0]}/{x[4]}" for c,x in coins)+f" | stop {e.get('stop_atr')} target {e.get('target_atr')} hold {r['hold_hours']} conds {len(e['conditions'])}+{len((e.get('setup') or {}).get('conditions') or [])}")
