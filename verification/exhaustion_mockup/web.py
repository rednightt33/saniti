import json,gzip,glob,datetime as dt
F='/tmp/claude-0/s/880491391793/scratchpad/audit3/2/f/'; O='/tmp/claude-0/s/880491391793/scratchpad/exh/web/'; rd=lambda p:json.loads(gzip.open(glob.glob(F+p)[0]).read())
sig=lambda v:None if v is None else float(f'{v:.6g}'); store={}
for c in ('HYPE','BTC'):
    store[c]={}
    for tf in ('5m','1h','1D'):
        d=rd(f'deriv__CRYPTO__{c}__{tf}*'); px=rd(f'intraday__CRYPTO__{c}__{tf}*') if tf!='1D' else None
        i0=next((i for i,x in enumerate(d['fu']) if x is not None),0) if tf=='1D' else 0
        store[c][tf]={k:[(x if k=='t' else sig(x)) for x in d[k][i0:]] for k in ('t','fu','oi','ls','fr','lo','sh')}
        if px: json.dump({'rows':[[px[k][i] for k in 'tohlcv'] for i in range(len(px['t']))]},open(f'{O}aix_CRYPTO_{c}_{tf}.json','w'))
    def fold(src,dst,step):
        rows=json.load(open(f'{O}aix_CRYPTO_{c}_{src}.json'))['rows']; out=[]
        for t,o,h,l,cl,v in rows:
            k=t-t%step
            if out and out[-1][0]==k: x=out[-1]; x[2]=max(x[2],h); x[3]=min(x[3],l); x[4]=cl; x[5]+=v
            else: out.append([k,o,h,l,cl,v])
        json.dump({'rows':out},open(f'{O}aix_CRYPTO_{c}_{dst}.json','w'))
    fold('5m','15m',900); fold('5m','30m',1800); fold('1h','4h',14400)
    p=rd(f'pack__CRYPTO__{c}__price*'); json.dump({'rows':[[p[k][i] for k in 'dohlcv'] for i in range(len(p['d']))]},open(f'{O}ax_CRYPTO_{c}.json','w'))
json.dump(store,open(O+'store.json','w'),separators=(',',':'))
import shutil; D0='/tmp/claude-0/s/880491391793/scratchpad/l11/look-data/'
for f in ('px_BBRI','px_IHSG'): shutil.copy(D0+f+'.json',O)
