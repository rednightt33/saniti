import json, collections
def load(p):
    d={}
    for l in open(p):
        r=json.loads(l); d[r['id']]=r if isinstance(r['res'],list) or r['id'] not in d else d[r['id']]
    return d
a=collections.OrderedDict()
for r in load('gate1.jsonl').values():
    k=(r['f'],r['kind'],r['range']); x=a.setdefault(k,dict(st=0,t=0,new=0,ref=0,lost=0,extra=0,err=0))
    x['st']+=1; x['t']+=len(r['pairs'])
    if isinstance(r['res'],list):
        for i,n in enumerate(('new','ref','lost','extra')): x[n]+=int(r['res'][i])
    else: x['err']+=1
print('GATE1 feature,kind,range | statements tickers rows_new rows_ref ref-not-new new-not-ref errors')
for k,x in a.items(): print(k,x['st'],x['t'],x['new'],x['ref'],x['lost'],x['extra'],x['err'])
b=collections.OrderedDict(); ents=collections.defaultdict(set)
for r in load('gate2.jsonl').values():
    fam=r['id'].split(':')[0]; rg=r.get('range','24 dates' if fam in('f05','f03') else '')
    if not isinstance(r['res'],list):
        b.setdefault((fam,rg,'ERR'),[0])[0]+=1; continue
    res=[int(v) for v in r['res']]
    names={'idxa':['F05_INDEX','F02_INDEX','F03_INDEX'],'idxb':['F06_INDEX']}.get(fam,[fam+(':'+r['f'] if 'f' in r else '')])
    for j,nm in enumerate(names):
        x=b.setdefault((nm,rg),dict(st=0,new=0,ref=0,lost=0,extra=0,scope=0))
        x['st']+=1; x['scope']+=len(r.get('ents',r.get('pairs',[1])))
        for i,n in enumerate(('new','ref','lost','extra')): x[n]+=res[4*j+i]
    if fam=='idxb':
        x=b.setdefault(('idxb s0-null / boards-without-stored',rg),[0,0]); x[0]+=res[4]; x[1]+=res[5]
print('GATE2 table,range | ...')
for k,x in b.items(): print(k,x)
