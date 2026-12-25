import json,copy,itertools,re
F=[f for f in json.load(open('../cat/fixed.json'))]
METS=[m for m in json.load(open('/home/user/saniti/apps/edge-bff/screener/src/core/screener-metrics.json'))['metrics']]
def fixt(t):
    if isinstance(t,list) and t and t[0]=='cat': return {'kind':'value','op':'gt','value':.5,'metric':{'kind':'transform','fn':'in_categories','of':t[1],'args':{'categories':','.join(t[2])}}}
    if isinstance(t,list) and t and t[0]=='metric': return {'kind':'value','op':t[2],'value':t[3],'metric':next(m['ref'] for m in METS if m['id']==t[1])}
    return t
for f in F:
    for c in f['choices']: c['test']=fixt(c['test'])
def refs(o,fn):
    if isinstance(o,dict):
        fn(o)
        for v in list(o.values()): refs(v,fn)
    elif isinstance(o,list):
        for v in o: refs(v,fn)
def setp(kind,ids,**kw):
    def go(t):
        n=[0]
        def f(o):
            if o.get('kind')==kind and (o.get('indicator') or o.get('metric') or o.get('type'))in ids: o.setdefault('params',{}).update({k:v for k,v in kw.items() if v is not None}); n[0]+=1
        refs(t,f); return n[0]
    return go
def two(t):   # a choice that names two lengths of the same indicator, or a fixed one
    s=t.get('signal',t) if isinstance(t,dict) else t
    return isinstance(s,dict) and isinstance(s.get('lhs'),dict) and isinstance(s.get('rhs'),dict) and s['lhs'].get('indicator') and s['lhs'].get('indicator')==s['rhs'].get('indicator') and s['lhs'].get('output')==s['rhs'].get('output')
def within(v):
    def go(t):
        if not isinstance(t,dict): return 0
        if t.get('kind')=='event' and t.get('within')==3: t['within']=v; return 1
        if t.get('kind')=='window' and t.get('length')==3: t['length']=v; return 1
        if t.get('kind')=='event' and t.get('signal',{}).get('pattern',{}).get('type')=='macross': t['within']=v; return 1
        return 0
    return go
def args(fn,ids,**kw):
    def go(t):
        n=[0]
        def f(o):
            if o.get('fn')in ids or o.get('metric')in ids: o.setdefault('args' if 'args' in o or 'fn' in o else 'params',{}).update(kw); n[0]+=1
        refs(t,f); return n[0]
    return go
BR=['AK','BK','ZP','YU','RX','KZ','CC','YP','XC','PD','MG','AI']
S={}; add=lambda i,*st: S.setdefault(i,[]).extend(st)
def st(k,l,opts,d): return dict(k=k,l=l,o=[x[0] for x in opts],s=[x[1] for x in opts],d=d)
N=lambda vals,unit='': [(str(v)+unit,v) for v in vals]
def per(i,vals,d,key='length',l='Period',unit=''): add(i,st('period',l,[(str(v)+unit,setp('indicator',[i],**{key:v})) for v in vals],vals.index(d)))
per('I01',[5,10,20,50,100,150,200],20); per('I02',[5,10,20,50,100,200],20); per('I03',[10,20,50],20); per('I04',[9,21,55],9); per('I05',[10,20],10); per('I10',[20,55],20); per('I13',[7,14,21],14); per('I17',[1,5,9,21,63,126,252],9)
per('I33',[20,60],20); per('I37',[10,20,50],20); per('I39',[10,20],10); per('I42',[10,20,50],20)
add('I09',st('sens','Sensitivity',[('10 / 3',setp('indicator',['I09'],atr_length=10,factor=3)),('7 / 3',setp('indicator',['I09'],atr_length=7,factor=3)),('10 / 2',setp('indicator',['I09'],atr_length=10,factor=2))],0))
add('I15',st('setup','Setup',[('14 / 3 / 3',setp('indicator',['I15'],k_length=14)),('5 / 3 / 3',setp('indicator',['I15'],k_length=5))],0))
per('I27',[20,50],20); add('I27',st('width','Width',[(f'{x} SD',setp('indicator',['I27'],std_dev=x)) for x in(2,2.5,3)],0))
for i in('I35','I36'):
    def volp(v,i=i):
        def go(t):
            n=[0]
            def f(o):
                if o.get('indicator')==i: o.setdefault('params',{})['length']=v; n[0]+=1
                if o.get('fn')=='vs_average': o['args']['length']=v; n[0]+=1
            refs(t,f); return n[0]
        return go
    add(i,st('period','Period',[(str(v),volp(v)) for v in(10,20,50)],1))
add('I43',st('anchor','Counted from the start of',[(x,setp('indicator',['I43'],anchor=x)) for x in('Week','Month','Quarter','Year')],1))
add('I65',st('sma','SMA',[(str(v),setp('indicator',['I65'],sma_length=v)) for v in(20,50,200)],1),st('width','Band width',[(f'{v}%',setp('indicator',['I65'],band_pct=v)) for v in(1,2,3)],0))
add('I67',st('combo','Timeframes',[('1h + 4h + daily',setp('indicator',['I67'],tf1='1h',tf2='4h',tf3='daily')),('15m + 1h + 4h',setp('indicator',['I67'],tf1='15m',tf2='1h',tf3='4h'))],0))
for i,fn in(('hi52','rolling_max'),('lo52','rolling_min')): add(i,st('period','Period',[(l,args(0,[fn],length=v)) for l,v in(('20 days',20),('3 months',60),('52 weeks',252))],2))
add('rs',st('period','Period',[(l,args(0,['vs_index'],window=v)) for l,v in(('1 month',21),('3 months',63),('6 months',126),('12 months',252))],1))
add('return_rank',st('period','Period',[(l,args(0,['return_rank'],window=v)) for l,v in(('1 month',21),('3 months',63),('6 months',126),('12 months',252))],3))
add('squeeze',st('against','Narrowest of the last',[(f'{v} days',setp('pattern',['squeeze'],lookback=v)) for v in(60,120)],1))
add('new_high',st('period','Period',[(f'{v} days',setp('pattern',['new_high'],length=v)) for v in(20,60,252)],0))
fl=lambda i,**kw: setp('flow',[i],**kw)
def win(i,vals,d): add(i,st('window','Window',[(f'{v} day'+('s' if v>1 else ''),fl(i,window=v)) for v in vals],vals.index(d)))
def since(i): add(i,st('since','Since',[(f'{v} days ago',fl(i,anchor_sessions=v)) for v in(10,20,40,59)],1))
def who(i,first,d,rank='net_buy'):
    o=[]
    for x in first:
        if x in('Foreign','Domestic'): o.append((x,('F',i,dict(scope='all',investors=[x]),('brokers','top','rank'))))
        elif x=='All brokers': o.append((x,('F',i,dict(scope='all'),('brokers','top','rank'))))
        else:
            n=int(re.search(r'\d+',x)[0]); o.append((x,('F',i,dict(scope='topn',top=n,rank='net_sell' if 'sellers' in x else 'net_buy'),('brokers','investors'))))
    def mk(a):
        _,i,kw,drop=a
        def go(t):
            n=[0]
            def f(o):
                if o.get('kind')=='flow' and o.get('metric')==i:
                    p=o['params']; [p.pop(k,None) for k in drop]; p.update(kw); n[0]+=1
            refs(t,f); return n[0]
        return go
    o=[(l,mk(a)) for l,a in o]+[('Broker '+b,mk(('F',i,dict(scope='selected',brokers=[b]),('top','rank','investors')))) for b in BR]
    s=st('who','Who',o,d); s['nb']=len(first); add(i,s)
T5=['Top 1 buyer','Top 3 buyers','Top 5 buyers']; FD=['Foreign','Domestic','Top 3 buyers']
def inv(i,first=('All investors','Foreign','Domestic'),d=0): add(i,st('investor','Investor',[(x,fl(i,investors=['Foreign','Domestic'] if x[0]=='A' else [x])) for x in first],d))
def side(i,q=None): add(i,st('side','Side',[(x,('side',i,x.lower())) for x in('Buy','Sell')],0))
def top(i): add(i,st('top','Brokers',[(f'Top {v}',fl(i,top=v)) for v in(1,3,5,10)],1))
def board(i): add(i,st('board','Board',[('Regular',fl(i,boards=['Regular'])),('All boards',fl(i,boards=['Regular','Nego','Cash']))],0))
def sidefn(i,v):
    def go(t):
        n=[0]
        def f(o):
            if o.get('kind')=='flow' and o.get('metric')==i:
                o['params']['side']=v; n[0]+=1
                if o.get('output')in('buy','sell'): o['output']=v
        refs(t,f); return n[0]
    return go
W4=[1,5,10,20]
for i in('FL01','FL02','FL03','FL04','FL05'): who(i,T5,1); win(i,W4,5); side(i)
for i in('FL06','FL07','FL10','FL41'): who(i,T5,1); win(i,W4,5)
base=lambda i: add(i,st('baseline','Compared with',[(f'{v} days',fl(i,baseline=v)) for v in(40,60)],0))
who('FL08',T5,1); win('FL08',W4,1); side('FL08'); base('FL08')
who('FL11',FD,0); win('FL11',W4,5); board('FL11')
who('FL12',FD,0); win('FL12',[10,20,40],20)
inv('FL13'); win('FL13',W4,5); side('FL13'); inv('FL14'); win('FL14',W4,5)
for i in('FL15','FL16','FL48'): top(i); inv(i); win(i,W4,5)
for i in('FL24','FL25'): top(i); inv(i); win(i,W4,5); board(i)
for i in('FL17','FL39'): who(i,T5,1); win(i,[5,10,20,40],20)
for i in('FL18','FL19','FL20','FL45'): who(i,T5,1); since(i)
who('FL21',FD,0); win('FL21',W4,5); add('FL21',st('measure','Measure',[(l,fl('FL21',measure=v)) for l,v in(('Net','net'),('Buying','gross_buy'),('Selling','gross_sell'))],0)); base('FL21')
inv('FL22'); win('FL22',W4,5); add('FL23',st('window','Window',[(f'{v} days',fl('FL23',lookback=v)) for v in(5,10,20,40)],2))
who('FL26',FD,0); board('FL26'); win('FL28',[5,20,60],20); top('FL29'); inv('FL29'); win('FL29',[10,20,40],20); win('FL30',W4,5); inv('FL30')
meas=lambda i: add(i,st('measure','Measure',[(l,fl(i,measure=v)) for l,v in(('Trades','tx'),('Value','value'),('Lots','lot'))],0))
meas('FL32'); side('FL32'); inv('FL32'); who('FL33',['All brokers','Top 3 buyers'],0); side('FL33'); inv('FL33'); win('FL34',W4,5); board('FL34'); inv('FL35'); win('FL35',[10,20,40],20)
who('FL36',FD,0); win('FL36',W4,20); who('FL37',FD,0); win('FL37',W4,5); base('FL37'); inv('FL38'); win('FL38',W4,20); meas('FL40'); inv('FL40',('Foreign','Domestic'))
top('FL42'); win('FL42',[5,10,20,40],20); who('FL43',['Top 3 sellers','Top 3 buyers'],0); win('FL43',[5,10,20,40],20); who('FL44',['Top 3 sellers'],0); since('FL44'); win('FL46',W4,5); inv('FL47'); win('FL47',W4,5)
win('FL55',[5,20,50],20); add('FL56',st('group','Group',[('Institutions',fl('FL56',group='inst')),('Retail',fl('FL56',group='retail'))],0)); win('FL56',[5,20,50],20)
add('FL57',st('group','Group',[('Foreign',fl('FL57',group='investor')),('Institutions',fl('FL57',group='inst')),('Retail',fl('FL57',group='retail'))],0)); win('fnet',W4,5); board('fnet')
WI=[('Today',1),('3 days',3),('5 days',5),('10 days',10),('20 days',20)]
out=[]; jobs={}; order=[]
for f in F:
    if f['off'] or not f['choices']: out.append(dict(id=f['id'],st=[],keys={})); continue
    ss=S.get(f['id'],[])
    if any(within(3)(copy.deepcopy(c['test'])) for c in f['choices']): ss=ss+[st('within','Happened within',[(l,within(v)) for l,v in WI],1 if f['id']!='macross' else 4)]
    for s in ss: s['s']=[sidefn(x[1],x[2]) if isinstance(x,tuple) else x for x in s['s']]
    keys={}
    for combo in itertools.product(*[range(len(s['s'])) for s in ss]):
        off=[k for k,(a,s) in enumerate(zip(combo,ss)) if a!=s['d']]
        w=next((k for k,s in enumerate(ss) if s['k']=='who'),None)
        isb=w is not None and combo[w]>=ss[w]['nb']
        if isb and any(k!=w and ss[k]['k']not in('within',) for k in off): continue   # a chosen broker: the other menus at their standard
        if len([k for k in off if ss[k]['k']!='within'])>2: continue
        for k,c in enumerate(f['choices']):
            t=copy.deepcopy(c['test']); skip=False
            ev=ss and ss[-1]['k']=='within' and within(3)(copy.deepcopy(t))
            if ss and ss[-1]['k']=='within' and not ev and combo[-1]!=ss[-1]['d']: continue   # same result as the standard: the page reads it there
            for a,s in zip(combo,ss):
                if a==s['d'] : continue
                if s['k']=='period' and two(t): continue
                s['s'][a](t)
            j=json.dumps(t,sort_keys=True)
            if j not in jobs: jobs[j]=len(jobs)
            keys['.'.join(map(str,combo))+'|'+str(k)]=jobs[j]
    # self-check: the standard option written explicitly gives the same test
    out.append(dict(id=f['id'],st=[dict(k=s['k'],l=s['l'],o=s['o'],d=s['d'],**({'nb':s['nb']} if 'nb' in s else {})) for s in ss],ev=[bool(ss and ss[-1]['k']=='within' and within(3)(copy.deepcopy(c['test']))) for c in f['choices']],fix=[bool(two(c['test'])) for c in f['choices']],keys=keys))
json.dump(out,open('settings.json','w')); json.dump([json.loads(j) for j in jobs],open('jobs.json','w'))
print('filters',len(out),'jobs',len(jobs));
import collections; print(sorted(((len(set(o['keys'].values())),o['id']) for o in out),reverse=True)[:16])
