"""Numbers a person may type (the user 2026-12-25: "angka batas dan length bisa diketik bebas"): the values the limits are tested on,
and the closing prices from which the page works out SMA, EMA and RSI at any length."""
import json,base64,re
J=lambda m: json.dumps(m,sort_keys=True)
# ---- closing prices: each stock's whole history as zigzag varints of the steps between closes, in the largest power of ten that keeps every digit
def varint(n,out):
    n=(n<<1)^(n>>63) if n<0 else n<<1
    while n>127: out.append(n&127|128); n>>=7
    out.append(n)
def closes(all_):
    o=[]
    for c in all_:
        k=next(k for k in (10**e for e in range(0,11)) if k==10**10 or all(round(x*k)/k==x for x in c)); b=bytearray(); p=0
        for x in c: v=round(x*k); varint(v-p,b); p=v
        o.append([k,base64.b64encode(bytes(b)).decode()])
    return o
def short(v,d=6):
    if v is None: return ''
    x=float(f'{v:.{d}g}'); a=str(int(x)) if x==int(x) and abs(x)<1e15 else repr(x); b=re.sub(r'e\+?(-?)0*',r'e\1',f'{x:.{d}g}' if abs(x)<1e6 else re.sub(r'\.?0+e','e',f'{x:.{d-1}e}'))
    return min((a,b),key=len)
class Cols:
    """one column of values per measure and setting, read from the always-true runs"""
    def __init__(s,name,ix,files=None):
        s.ix=ix; s.idx=json.load(open(f'cols-{name}.json')); s.runs=[json.load(open(f)) for f in (files or [f'r-{name}.json'])]; s.n=len(ix)
    def has(s,t): k=s.idx.get(J(t['metric'])); return k is not None and s.ok(k)
    def ok(s,k,r=0): j=s.runs[r][k]; return bool(j) and 'm' in j and len(j['m'])>0
    def unit(s,k): return next((v[2] for v in s.runs[0][k]['v'] if v and v[2]),None) or s.runs[0][k].get('u') or ''
    def col(s,k,r=0):
        o=[None]*s.n; j=s.runs[r][k]
        if not j or 'm' not in j: return None
        for t,v in zip(j['m'],j['v']):
            if t in s.ix and v and v[0]=='v': o[s.ix[t]]=v[1]
        return o
    def out(s,r=0): return [None if (c:=s.col(k,r)) is None else ','.join(short(v) for v in c) for k in range(len(s.runs[r]))]
LEN={'I01':('sma',20,'SMA'),'I02':('ema',20,'EMA'),'I13':('rsi',14,'RSI')}; QUICK={'I01':[5,10,20,50,100,200],'I02':[5,10,20,50,100,200],'I13':[7,9,14,21]}
# measures of one filter told apart by name; key: a piece of the measure's text
LAB2={'FL29':[('"balance"','Net balance'),('','Accumulation days')],'FL46':[('"den_measure": "gross_buy", "den_scope": "all", "num_boards": ["Nego"','Nego board share'),('"den_measure": "gross_sell", "den_scope": "all", "num_boards": ["Regular"], "num_investors": ["Foreign"], "num_measure": "gross_buy"','Foreign buying against selling'),('"num_measure": "net_buy"','Top 3 buyers against sellers'),('"num_measure": "gross_sell"','Foreign share of selling'),('"num_measure": "gross_buy"','Foreign share of buying')],
'FL23':[('"norm"','Added, share of turnover'),('"daily"','Main holders today'),('"cum"','Chosen broker, net')],'FL47':[('"pct"','Percentile'),('','Intensity')],'FL55':[('percentile','Percentile'),('"change"','Change in 5 days'),('','Foreign net')],
'I08':[('aroon_up','Aroon Up'),('aroon_down','Aroon Down')],'I10':[('upper','From the upper band'),('lower','From the lower band')],'I11':[('upper','From the upper band'),('lower','From the lower band')],'I27':[('upper','From the upper band'),('lower','From the lower band')],
'I22':[('"change"','Change on yesterday'),('','TRIX')],'I26':[('"ma"','14-day average'),('','Today')],'I29':[('percentile','Percentile, 120 days'),('change_pct','Change in 5 days'),('','Width')],'I30':[('percentile','Percentile, 120 days'),('','Change in 5 days')],'I32':[('percentile','Percentile, 120 days'),('','Change in 5 days')],'I34':[('percentile','Percentile, 120 days'),('','Change in 5 days')],
'I33':[('percentile','Percentile, 120 days'),('','Volatility a year')],'I35':[('vs_average','Volume against its average'),('','Average, change in 5 days')],'I36':[('vs_average','Volume against its average'),('','Average, change in 5 days')],'I56':[('level_a','From level A'),('level_b','From level B')],'I57':[('level_a','From level A'),('level_b','From level B')],
'I64':[('swing_high','From the swing high'),('swing_low','From the swing low')]}
RAW={'price_change','diff','volume','price_x_volume','idr per share','other','lot'}   # grows with the stock's price or size: only its sign is comparable
PCTI={'I17','I25','I38','I39','I29','I31','I33','hi52','lo52','rs'}
def code(u,m,i):
    u=u.lower(); t=J(m)
    if '"percentile"' in t: return 'n'
    if u in('percent','pct','%') or (i in PCTI and u=='dimensionless') or '"pct_distance"' in t or '"change_pct"' in t: return 'p'
    if u in('days','sessions'): return 't'
    if u.startswith('idr') or u in('rupiah','rp'): return 'r'
    if u in('volume','lot','price_x_volume','diff'): return 'c'
    return 'x' if u in('x','multiple','ratio_x') else 'n'
def limits(d,i,s,jobs,tj,tm,VD,VT):
    if not s['keys']: return
    dk='.'.join(str(x['d']) for x in s['st']); ms=[]; mi={}; T=[]
    for k in range(len(d['c'])):
        t=jobs[s['keys'][f'{dk}|{k}']]
        if t['kind']!='value' or not VD.has(t): T.append(None); continue
        key=J(t['metric'])
        if key not in mi: mi[key]=len(ms); ms.append(dict(key=key,m=t['metric'],k=k,ops=set(),nz=False))
        q=ms[mi[key]]; q['ops'].add(t['op']); q['nz']|=bool(t['value']) or bool(t.get('value2')); T.append([mi[key],t['op'],t['value'],t.get('value2')])
    if not ms: return
    d['m']=[]
    for q in ms:
        c=VD.idx[q['key']]; u=VD.unit(c); cat='in_categories' in q['key']; o=dict(u=code(u,q['m'],i))
        if not cat and (q['nz'] or u.lower() not in RAW): o['w']=1
        if q['ops']&{'ge','le'}: o['i']=1
        if o['u']=='t': o['i']=1
        if i=='hi52': o['x']='high'
        if i=='return_rank': o['x']='rank'
        lab=next((l for a,l in LAB2.get(i,[]) if a in q['key']),None)
        if lab: o['l']=lab
        d['m'].append(o)
    d['t']=T; d['v']={}
    for key,j in list(s['keys'].items()):
        combo,k=key.split('|'); t=T[int(k)]
        if t: d['v'][f'{combo}|{t[0]}']=VD.idx[J(jobs[j]['metric'])]; d['keys'].pop(key,None)
    if i in tm: d['v4']=[next((VT.idx.get(J(tj[tm[i][k]]['metric'])) for k,t in enumerate(T) if t and t[0]==a),None) for a in range(len(ms))]
    if i in LEN: live(d,i,s)
def live(d,i,s):
    kind,n,sh=LEN[i]; w=next(x for x in d['st'] if x['k']=='within'); d['st']=[w]; d.update(live=kind,len=n,q=QUICK[i],sh=sh); d['keys']={}; d['v']={}; d.pop('fix',None)
    if kind!='rsi':
        d['c']=d['c'][:8]+[f'{sh} {{n}} above {sh} {{m}}',f'{sh} {{n}} below {sh} {{m}}',f'{sh} {{n}} crosses above {sh} {{m}}',f'{sh} {{n}} crosses below {sh} {{m}}']
        d['t']=d['t'][:8]+[None]*4; d['ev']=[k in(2,3,10,11) for k in range(12)]; d['two']=1
    else:
        for k,v in((7,['xa',30]),(8,['xb',70]),(10,['xa',50])): d['t'][k]=[0,v[0],v[1],None]
def report(ALL,day,jobs,extra,T,VD,Jd):
    """every ready limit, read from the value columns, against the worker's own list"""
    ALLT=list(T); ts=set(T); n=bad=0; ex=[]
    for k,(j,t) in enumerate(zip(day,jobs)):
        if t['kind']!='value' or not VD.has(t) or not j or 'e' in j: continue
        c=VD.col(VD.idx[J(t['metric'])]); f=lambda x: float(short(x)); v,w=t['value'],t.get('value2'); o=t['op']
        g={T[a] for a,x in enumerate(c) if x is not None and {'gt':f(x)>v,'ge':f(x)>=v,'lt':f(x)<v,'le':f(x)<=v,'between':w is not None and v<=f(x)<=w}[o]}
        n+=1; h={x for x in j['m'] if x in ts}
        if g!=h: bad+=1; ex.append((o,v,w,[(x,c[ALLT.index(x)]) for x in sorted(g^h)[:4]]))
    print('ready limits against the worker:',n,'at the limit to the last digit (counted apart)',bad,ex); un=[J(t['metric'])[:120] for t in jobs if t['kind']=='value' and not VD.has(t)]; print('value tests without a column',len(un),un[:4])
    typed=[x for x in ALL if any(m.get('w') for m in x.get('m',[]))]; print('filters whose limit can be typed',len(typed),'measures',sum(sum(1 for m in x['m'] if m.get('w')) for x in typed)); print('two or more without a name',[x['id'] for x in typed if sum(1 for m in x['m'] if m.get('w'))>1 and not all(m.get('l') for m in x['m'] if m.get('w'))]); print('measures not typed',[(x['id'],a) for x in ALL for a,m in enumerate(x.get('m',[])) if not m.get('w')])
