import json,sys,collections,datetime as D
sys.path.insert(0,'/home/user/saniti/apps/ai-gateway')
from app.replayed import proof, unproven
R=[]
for l in open('/tmp/claude-0/s/628112421367/scratchpad/sj/ai_strategies.log'):
    if l.startswith('OUT s '):
        t=l[6:].strip()
        try: R.append(json.loads(t))
        except Exception: R.append(None)
print('parsed',sum(r is not None for r in R),'cut',sum(r is None for r in R))
X=collections.defaultdict(list)
for l in open('/tmp/claude-0/s/628112421367/scratchpad/sj/ai_strategies.log'):
    if l.startswith('OUT x '): x=json.loads(l[6:]); X[x['experiment_id']].append(x)
IND=collections.Counter(); out=[]
for r in R:
    if not r: continue
    f=r['figures']; e=r['entry'] or {}
    if not f: out.append((r,None,None)); continue
    p=proof([f['sums']]) if f.get('sums') else None
    better=[x for q in r['experiments'] or [] for x in X.get(q,[]) if x['without_signal_pct'] is not None and x['trades']]
    b=None
    if better: b=sum(float(x['average_net_pct'])*x['trades'] for x in better)/sum(x['trades'] for x in better), sum(float(x['without_signal_pct'])*x['trades'] for x in better)/sum(x['trades'] for x in better)
    out.append((r,p,b))
ok=[(r,p,b) for r,p,b in out if p and p['low'] is not None and not unproven(p)]
print('launched',len(out),'counted',sum(p is not None for _,p,_ in out),'pass 1-3',len(ok))
for r,p,b in sorted(ok,key=lambda x:-x[1]['strength']):
    f=r['figures']; e=r['entry']; a=f['all']; cs=[c.split(':')[1] for c in (e.get('coins') or [])]; per={k.split(':')[1]:v['all'] for k,v in f['coins'].items()}
    print(f"{r['trader'][7:]:>2} {r['name']} v{r['version']} {e['side']} {e['timeframe']} coins {len(per)} | n {a[0]} win {a[1]} aw {a[2]} al {a[3]} exp {a[4]} pf {a[7]} | R {p['mean']:.2f} low {p['low']:.2f} str {p['strength']:.1f} | since {D.date.fromtimestamp(f['since'])} | after {f['after'][0]} {f['after'][4]} | sig {r['signals'] and (r['signals']['ended'],r['signals']['won'],r['signals']['avg_r'])} made {r['made']} | vs none {b and tuple(round(v,2) for v in b)} | hype {per.get('HYPE')}")
json.dump([[r,p,b] for r,p,b in out],open('/tmp/claude-0/s/628112421367/scratchpad/sj/ranked.json','w'),default=str)
