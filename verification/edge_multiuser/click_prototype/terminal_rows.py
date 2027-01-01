"""BBCA's EDGE algo and events files for real_terminal.mjs, beside export_rows.py's: python3 terminal_rows.py <rows folder outside Git>. Read only; the publisher's own queries and documents."""
import sys, json, pathlib; R=str(pathlib.Path(__file__).resolve().parents[3]); sys.path[:0]=[R+'/verification/terminal_api',R+'/apps/terminal-publisher']
import pgq, publisher as P, edge_algo as A
T='BBCA'; out=sys.argv[1]
class Cur:
    def __init__(s,r): s.r=[tuple(x) for x in r]
    def fetchall(s): return s.r
    def fetchone(s): return s.r[0] if s.r else None
class Conn:
    def execute(s,sql,p=()):
        q=lambda v: 'NULL' if v is None else str(v) if isinstance(v,(int,float)) else "'"+str(v).replace("'","''")+"'"
        if isinstance(p,dict):
            for k,v in p.items(): sql=sql.replace(f'%({k})s',q(v))
        else:
            for v in p: sql=sql.replace('%s',q(v),1)
        r=pgq.q(sql)
        if 'error' in r: raise SystemExit(r['error'][:300]+' '+sql[:200])
        return Cur(r.get('rows') or [])
c=Conn(); lo,hi='2025-09-01','2100-01-01'; last=c.execute(A.LAST_SQL,(T,A.RULE)).fetchone()[0]; st=c.execute(A.NEWEST_PICK_SQL,(T,A.RULE)).fetchone()[1]
new,old=A.parts(T,A.read_rows(c,T,lo,hi),([],[],[]),last,st,lo); k=new['picks']['columns']; g=lambda n:new['picks']['rows'][-1][k.index(n)]; new['status']={'state':'ok','from':g('from'),'sessions':g('sessions'),'followers':len(g('F')),'absorbers':len(g('A')),'window':[g('window_from'),g('window_to')]}; json.dump(new,open(f'{out}/algo_{T}_recent.json','w'),default=str); json.dump(old,open(f'{out}/algo_{T}_older.json','w'),default=str); print('algo',last,st,len(new['days']['d']))
rows=c.execute(P.EVENTS_SQL,(T,)).fetchall(); ev=[list(r[:-1])+[json.loads(r[-1]) if isinstance(r[-1],str) else r[-1]] for r in rows]; d=P.events_doc(T,P.event_rows(ev)); json.dump(d,open(f'{out}/evdoc_{T}.json','w'),default=str); print('events',len(ev))
# a visitor's broker rows begin where the shown history begins: no window of them can go further back
f=f'{out}/bk_{T}.json'; b=json.load(open(f)); b['rows']=[r for r in b['rows'] if r[0]>=lo]; json.dump(b,open(f,'w')); print('broker rows from',lo,len(b['rows']))
