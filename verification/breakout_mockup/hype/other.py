"""two other uses, named before the run: longer levels (55 and 100 candles), and going against a breakout that failed (in at the open after the close back inside, 24 candles)"""
import sys,numpy as np, valid as V, chance as X
def go(tf,LEN):
    V.LEN=LEN; ev,(T,O,H,L,C)=V.events(tf); n=len(C); k=np.array([e['k'] for e in ev]); y=np.array([e['held'] for e in ev]); out=[f'{tf:8s} level {LEN:3d}: n {len(ev):4d} held {100*y.mean():.0f}% | with it, 3-4 supports: {V.fmt(V.stat([e["r24"] for e in ev if e["k"]>2]))}']
    f=[(-e['s']*(C[e['end']+24]/O[e['end']+1]-1)-V.FEE,e['k']) for e in ev if not e['held'] and e['end']+24<n]; out.append(f'{"":19s} against a failed one, 3-4 supports: {V.fmt(V.stat([a for a,b in f if b>2]))} | 0-2: {V.fmt(V.stat([a for a,b in f if b<3]))}'); return '\n'.join(out)
if __name__=='__main__':
    for tf in sys.argv[1].split(','):
        for LEN in (20,55,100): print(go(tf,LEN))
