import json,gzip,re,base64,collections,sys
from meta import *
from limits import *
R='/home/user/saniti/'; D='../data/'
L=lambda n: json.loads(gzip.open(D+n+'.json.gz').read())
cat=json.load(open(R+'verification/screener/param_catalog.json'))['filters']; ST={x['id']:x for x in json.load(open('settings.json'))}
u=list(dict.fromkeys(x['label'] for f in cat for x in f['choices'])); EN=dict(zip(u,[x.strip() for x in open('en.txt').read().split('¦')]))
reg=json.load(open(R+'apps/edge-bff/screener/src/core/screener-registry.json')); RI={i['id']:i for i in reg['indicators']}
def isdate(t): return True
p=L('price'); last={}; i=0; uni=json.load(open('../cat/universe.json'))
P={}
for e in p['tickers']:
    if e['t'] in uni and e['last']=='2026-12-23': P[e['t']]=[p[c][i:i+e['rows']] for c in('c','v')]
    i+=e['rows']
mc=L('mcap'); cap=dict(zip(mc['t'],mc['market_cap'])); tk=L('tickers'); info={t:(n,s,ind) for t,n,s,ind in zip(tk['ticker'],tk['name'],tk['sector'],tk['industry'])}
T=sorted(P,key=lambda t:-(cap.get(t) or 0)); ix={t:k for k,t in enumerate(T)}; print('stocks',len(T))
nm=lambda s: re.sub(r'\s+Class [A-Z]$','',re.sub(r'\s+Tbk\.?(?=$|\s)','',re.sub(r'^P[tT]\.?\s+','',s)))
sect=sorted({info[t][1] for t in T});
def sp(c):
    y=[x for x in c[-60:] if x]; lo,hi=min(y),max(y); return ''.join(chr(40+round((v-lo)/((hi-lo) or 1)*80)) for v in y)
P2=P
out=dict(C=closes([P[t][0] for t in T]),T=T,N=[nm(info[t][0]) for t in T],S=[sect.index(info[t][1]) for t in T],I=[info[t][2] or 'Other' for t in T],sectors=sect,last=[P[t][0][-1] for t in T],chg=[round((P[t][0][-1]/P[t][0][-2]-1)*100,2) for t in T],m3=[round((P[t][0][-1]/P[t][0][-60:][0]-1)*100,1) for t in T],adv=[round(sum(a*b for a,b in zip(P[t][0][-20:],P[t][1][-20:]) if a and b)/20) for t in T],cap=[cap.get(t) or 0 for t in T],sp=[sp(P[t][0]) for t in T])
sl=L('stock_lists'); g=collections.defaultdict(list)
for k,c,n,m in zip(sl['kind'],sl['code'],sl['name'],sl['members']):
    z=[ix[x] for x in m if x in ix]
    if z and n!='IHSG': g[k].append([n,z])
out['groups']=sorted(g['KONGLO']); pr=['LQ45','IDX30','IDX80','KOMPAS100','JII','ISSI']; out['index']=sorted(g['INDEX'],key=lambda x:(pr.index(x[0]) if x[0] in pr else 99,x[0]))
def bits(m):
    b=bytearray((len(T)+7)//8); k=[ix[t] for t in m if t in ix]
    for j in k: b[j>>3]|=1<<(j&7)
    return base64.b64encode(bytes(b)).decode()
def g3(v,s=3):
    x=float(f'{v:.{s}g}'); return str(int(x)) if x==int(x) and abs(x)<1e15 else repr(x)
PCT={'percent','pct','%'}
PCTI={'I17','I25','I38','I39','I29','I31','I33','hi52','lo52','rs'}
def enc(j,unit_kind,pct=False):
    if not j or 'e' in j or 'm' not in j: return None
    r=sorted(((ix[t],v) for t,v in zip(j['m'],j['v']) if t in ix)); o=[]
    for k,v in r:
        if v is None: o.append(''); continue
        if v[0]=='b': o.append('b%d'%v[1])
        elif v[0]=='r':
            a,b=v[1],v[2]
            if b in(0,0.5): o.append('')
            elif unit_kind=='line': o.append('d'+g3((a/b-1)*100))
            else: o.append('n'+g3(a))
        else:
            uu=(v[2] or j.get('u') or '').lower(); k2='p' if uu in PCT or (pct and uu=='dimensionless') else 't' if uu in('days','sessions') else 'r' if uu.startswith('idr') or uu in('rupiah','rp') else 'c' if uu in('volume','lot','lot/tx','price_x_volume','diff') else 'x' if uu in('x','multiple','ratio_x') else 'n'; o.append(k2+g3(v[1]))
    s=','.join(o); return [bits(j['m']), s if s.strip(',') else 0]
day=json.load(open('r-day.json')); jobs=json.load(open('jobs.json'))
extra=json.load(open('r-extra.json')) if len(sys.argv)<2 else {}
units=collections.Counter()
def kind(t):
    if t['kind']=='state' and t.get('lhs',{}).get('kind')=='price': return 'line'
    return ''
pcj={j for f in ST.values() if f['id'] in PCTI for j in f['keys'].values()}
VD=Cols('v',ix); VT=Cols('v-tf',ix,('r-v-4h.json','r-v-1h.json'))
Jd=[]
for k,(j,t) in enumerate(zip(day,jobs)):
    if t['kind']=='value' and VD.has(t): Jd.append(None); continue
    if (not j or 'e' in j) and str(k) in extra: j=extra[str(k)]
    if j and 'u' in j: units[j['u']]+=1
    Jd.append(enc(j,kind(t),k in pcj))
print('units',units.most_common()); print('missing',sum(x is None for x in Jd))
tm=json.load(open('tfmap.json')); tj=json.load(open('jobs-tf.json'))
def tfs(n):
    try: r=json.load(open(n))
    except Exception: return []
    pj={j for i,v in tm.items() if i in PCTI for j in v}
    return [enc(j,kind(t),k in pj) for k,(j,t) in enumerate(zip(r,tj))]
out['V']={'d':VD.out(),'h4':VT.out(0),'h1':VT.out(1)}
out['J']={'d':Jd,'h4':tfs('r-4h.json'),'h1':tfs('r-1h.json')}
GR=['Stocks','Radar','Broker and foreign flow','EDGE indicators','Price signals','Trend','Momentum','Volatility','Volume','Price and volume','Candles','Fundamentals']
GM={'Universe':0,'Flow':2,'EDGE':3,'Technical':4,'Trend':5,'Momentum':6,'Volatility':7,'Volume':8,'PriceVolume':9,'Candlestick':10,'Fundamental':11}
SH={'hi52':'From high','lo52':'From low','rs':'vs IHSG','vol_ratio':'Rel. volume','return_rank':'Gain rank','breakout':'Breakout','breakdown':'Breakdown','volspike':'Vol. spike','macross':'Golden cross','macd_divergence':'MACD div.','squeeze':'Squeeze','stoch_cross_in_zone':'Stoch cross','new_high':'New high','silent':'Quiet volume','cap':'Market cap','bars':'Listed for','industri':'Industry',
'FL01':'Lots a trade','FL02':'Rp a trade','FL03':'Volume share','FL04':'Trade share','FL05':'Size vs market','FL06':'Buy/sell size','FL07':'Market share','FL08':'Size rank','FL09':'Block money','FL10':'Trade balance','FL11':'Net flow %','FL12':'Net-buy days','FL13':'Buy HHI','FL14':'HHI gap','FL15':'Top buy share','FL16':'Top net share','FL17':'vs buy price','FL18':'vs buy price','FL19':'vs cost','FL20':'vs cost','FL21':'Flow rank','FL22':'Buyer breadth','FL23':'Inventory','FL24':'Top brokers %','FL25':'Top brokers Rp','FL26':'Streak','FL27':'Quiet buying','FL28':'Daily value','FL29':'Accum. days','FL30':'Crossing','FL32':'Activity','FL33':'Size change','FL34':'Inst vs retail','FL35':'Top buyer days','FL36':'Value share','FL37':'Net Rp rank','FL38':'Net-buy HHI','FL39':'vs buy price','FL40':'Buy/sell spike','FL41':'Net vs avg day','FL42':'vs buy price','FL43':'vs sell price','FL44':'vs sell price','FL45':'vs buy price','FL46':'Flow ratio','FL47':'Net intensity','FL48':'Imbalance','FL53':'FA','FL54':'Block spike','FL55':'Foreign Rp','FL56':'Group Rp','FL57':'Group day','fnet':'Foreign net',
'I44':'A/D','I53':'MFI (BW)','I55':'Inside bar','I56':'PA buy','I57':'PA sell','I35':'Vol. vs SMA','I36':'Vol. vs EMA','I54':'Volatile','I59':'Extract','I61':'Structure','I62':'Block Money','I64':'Structure V2','I65':'SMA Band','I66':'ATR Score','I67':'SMI MTF','I60':'Divergence','I63':'EDGE Stoch','I58':'EDGE KAMA'}
SGN={'hi52','lo52','rs','chg_1d_pct','I17','I25','I39','FL11','FL20','FL24','FL25','FL33','FL34','FL39','FL41','FL45','fnet','FL55','FL56','FL23','FL57','I38'}
MULTI={'last','cap','sektor','industri','konglo','index_membership'}; EXC={'sektor','industri','konglo','index_membership'}
FND={'<':'<'}
fs=collections.OrderedDict((i,s) for s,x in FSUB for i in x)
order={i:k for k,i in enumerate(fs)}
B=L('brokers'); BN=dict(zip(B['code'],B['name'])); short=lambda s: re.sub(r'\s+(Sekuritas|Securities|Sekuritas Indonesia|Indonesia)\b.*$','',s)
FO=[]
def one(f):
    i=f['id']; s=ST[i]; d=dict(id=i,n=NAMES.get(i) or f['name'].replace('Rupiah','Rupiah'),g=GM[f['group']],d=DESC.get(i) or RI.get(i,{}).get('description',''),c=[EN[c['label']] for c in f['choices']],st=[{k:v for k,v in x.items()} for x in s['st']],keys=s['keys'],sh=SH.get(i) or RI.get(i,{}).get('short') or NAMES.get(i) or f['name'])
    if i in RI and RI[i].get('name') and RI[i]['name']!=d['n']: d['a']=RI[i]['name']
    for x in d['st']:
        x['o']=[re.sub(r'^Broker (\w\w)$',lambda m:f"{m[1]} · {short(BN[m[1]])}",o) for o in x['o']]
    if s.get('ev'): d['ev']=s['ev']; d['fix']=s['fix']
    if i in tm: d['tf']=1; d['k4']=d['k1']=tm[i]
    if i in MULTI: d['multi']=1
    if i in EXC: d['exc']=1
    if i in SGN: d['sgn']=1
    if f['group']=='Flow': d['sg']=fs[i]
    if f.get('unavailable') or f['group']=='Fundamental':
        d['off']=1; d['why']={'Fundamental':'EDGE has no fundamental data yet. This filter opens when the data arrives.'}.get(f['group'],{'FL31':'Insider data does not reach the Screener yet.','ksei_net':'KSEI holder data does not reach the Screener yet.','listing_board':'EDGE has no listing-board data yet.','special_notation':'EDGE has no special-notation data yet.'}.get(i,'Not calculated yet.')); d['c']=[]; d['st']=[]
        if f['group']!='Fundamental' and 'sg' in d: d['sg']='No data yet'
    if i in LAB: d['c']=LAB[i]
    if not d.get('off'): limits(d,i,s,jobs,tj,tm,VD,VT)
    return d
rest=[one(f) for f in cat]
# Radar: the page's own board of 15 Dec
bd=json.loads(gzip.open('board.json.gz').read()); r=bd['rows']; S=bd['stocks']['ticker']; ms=bd['measures']; mr=ms.get('rows') or ms.get('values')
RM={'S1':'foreign_ratio_5d','S2':'foreign_ratio_5d_change','S3':'s3_cr3','S6':'foreign_ratio_5d','S6D':'foreign_ratio_5d_change','S7':'fl34_5d','S8':'net_vs_adv20'}; RH={'S1':'Foreign ratio','S2':'Ratio change','S3':'Top 3 share','S6':'Foreign ratio','S6D':'Ratio change','S7':'Inst vs retail','S8':'Net vs avg day'}
print({k:(type(v).__name__,str(v)[:160]) for k,v in ms.items()}, set(r['status']))
hits=collections.defaultdict(dict)
for a,b,c,d,e,rd in zip(r['filter'],r['stock'],r['level'],r['gate'],r['status'],r['run_day']):
    if e in('hit','strong','new'): hits[(a,c,d)][S[b]]=b
RF=[]
for i,n in RADAR:
    src='S6D_RATIO' if i=='S6D' else i; lv=['standard'] if i=='S8' else ['loose','standard','strict']; keys={}
    col=ms['columns'].index(RM[i])
    for gi,ga in enumerate(('broad','liquid')):
        for k,l in enumerate(lv):
            h=hits[(src,l,ga)]; o=[]
            for t in sorted((t for t in h if t in ix),key=ix.get):
                v=mr[h[t]][col] if isinstance(mr,list) and isinstance(mr[0],list) and len(mr)==len(S) else (mr[col][h[t]] if mr else None); o.append('' if v is None else 'p'+g3(v*(100 if i=='S3' and abs(v)<=1 else 1)))
            keys[f'{gi}|{k}']=len(Jd); Jd.append([bits(h),','.join(o)])
    RF.append(dict(id=i,n=n,g=1,d=DESC[i],c=LAB[i],st=[dict(k='gate',l='Stocks looked at',o=['Broad','Liquid'],d=0)],keys=keys,ev=[False]*3,sh=RH[i],sgn=0 if i=='S3' else 1,a='radar'))
own=dict(id='own',n='My tickers',g=0,d='Paste tickers to look only at those stocks.',c=[],st=[],keys={},sh='',own=1)
ALL=[own]+RF+rest
ALL.sort(key=lambda f:(f['g'],1 if f.get('off') else 0,order.get(f['id'],-1) if f['g']==2 else 0))
out['F']=ALL; out['G']=GR
f=lambda *a:list(a)
idx=lambda fid,lab:next(x for x in ALL if x['id']==fid)['c'].index(lab)
def pr(n0,d,*fl,**k): return dict(n0=n0,d=d,f=[[x[0],[idx(x[0],y) for y in (x[1] if isinstance(x[1],list) else [x[1]])],x[2] if len(x)>2 else {}] for x in fl],**k)
out['P']=[
 pr('Foreign accumulation in an uptrend','Foreign investors are net buyers over five days and the price is above its 50-day average.',('S6','Loose (≥3% of buying)'),('I01','Price above the line',{'n':50})),
 pr('Institutions in, retail out','Institutional brokers take shares from retail while the price holds its 20-day average.',('S7','Loose (up ≥10 points)'),('I01','Price above the line',{'n':20})),
 pr('Breakout with volume','A 3-month high in the last 3 days on more than usual volume.',('breakout','3-month high (60 days)'),('vol_ratio','>1.5×')),
 pr('Pullback in an uptrend','The long trend is up and the RSI has cooled below 50.',('I01','SMA {n} above SMA {m}',{'n':50,'m':200}),('I13','Weak (30 to 50)')),
 pr('Quiet accumulation','Volume and top buyers pick up while the price hardly moves.',('FL27','Loose (volume 1.3×, move ≤4%)')),
 pr('Leaders near their high','Among the 20% strongest of the year, at most 10% below the 52-week high.',('return_rank','Top 20%'),('hi52','≤10% below')),
 pr('Squeeze, ready to move','Bollinger Bands at their narrowest while the price is above its 50-day average.',('squeeze','Squeezed now'),('I01','Price above the line',{'n':50})),
 pr('Near what the big buyers paid','The price is within 3% of the top 3 buyers\' average price, and top buyers lead.',('FL39','Near their cost (±3%)'),('FL24','Small accumulation (2 to 6%)'))]
json.dump(out,open('data.json','w'),ensure_ascii=False,separators=(',',':')); print('filters',len(ALL),'KB',len(open('data.json').read())//1024)
import limits; limits.report(ALL,day,jobs,extra,T,VD,Jd)
