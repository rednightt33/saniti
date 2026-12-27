import sys,json,time; from raw_auctions import stream
d,w=sys.argv[1:3]; t=time.time()
o,p,n,e=stream(d,'ASC',lambda t:t>='09:00:00',maxs=235) if w=='pre' else stream(d,'DESC',lambda t:t<'15:50:00',maxs=235)
json.dump(o,open(f'mk_{d}_{w}.json','w')); print(w,'pages',p,'regular trades',n,'stocks',len(o),round(time.time()-t),'s',e)
