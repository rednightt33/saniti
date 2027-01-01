# sector-stocks-<index>, in the publisher's own shape (sector.py stocks_doc), for the prototype only: read-only, never in Git
import sys, json, hashlib, pathlib; R=str(pathlib.Path(__file__).resolve().parents[3]); sys.path[:0]=[R+'/scripts/screener',R+'/apps/terminal-publisher']; out=sys.argv[1]; sys.argv=['x']
import importlib.util; m=importlib.util.spec_from_file_location('pf',R+'/scripts/screener/parity_f04.py'); pf=importlib.util.module_from_spec(m); m.loader.exec_module(pf)
import overview as O, sector as SX
d=json.load(open(out)); f=d['files']; meta=json.loads(f['file/sector-meta']); dates=json.loads(f['file/sector-series'])['dates']; idx=json.loads(f['index']); st=meta['stocks']; lit=lambda a:'ARRAY['+','.join("'"+x+"'" for x in a)+']'
def one(sql):
    r,ms=pf.q(sql); v=r[0]['j']; return (json.loads(v) if isinstance(v,str) else v),ms
hist={}; wh={}; t=0
for k in range(0,300,100):
    ds=dates[k:k+100]; j,ms=one(f"SELECT json_object_agg(ticker, c) AS j FROM (SELECT ticker, json_object_agg(date::text, round(close::numeric,2)) AS c FROM {O.PRICE} WHERE date = ANY({lit(ds)}::date[]) AND timeframe='Daily' AND is_final AND ticker IN {O.STOCK_SET} GROUP BY 1) x"); t+=ms
    for a,c in j.items(): hist.setdefault(a,{}).update(c)
    j,ms=one(f"SELECT json_object_agg(ticker, c) AS j FROM (SELECT w.ticker, json_object_agg(d::text, round(w.weight::numeric,0)) AS c FROM unnest({lit(ds)}::date[]) d, public.feature_08_weight(d) w GROUP BY 1) x"); t+=ms
    for a,c in j.items(): wh.setdefault(a,{}).update(c)
n=0
for i,s in enumerate(meta['sectors']):
    tk=[a for a,b in zip(st['ticker'],st['sector']) if b==s['name'] or b==i]; doc=SX.stocks_doc(s['name'],tk,dates,hist,wh,meta['weight_basis']); b=json.dumps(doc,separators=(',',':')); nm=SX.stocks_name(s['index']); n+=len(tk)
    f['file/'+nm]=b; idx['files'][nm]={'sha256':hashlib.sha256(b.encode()).hexdigest(),'bytes':len(b),'rows':len(tk),'as_of':dates[-1]}
f['index']=json.dumps(idx); json.dump(d,open(out,'w')); print(n,'stocks',len(hist),len(wh),t,'ms',round(len(json.dumps(d))/1e6,1),'MB'); day=json.loads(f['file/sector-day-'+dates[-1]])['stocks']; bad=sum(1 for i,c in zip(day['i'],day['close']) if c is not None and hist.get(st['ticker'][i],{}).get(dates[-1]) not in (c,)); print('closes of the last day unlike the site\'s own file:',bad,'of',len(day['i']))
