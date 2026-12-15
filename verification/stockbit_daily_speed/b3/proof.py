"""B3 proof (b), read-only on dev: the new path's computation for all 77 entities against the stored *_INDEX rows,
EXCEPT ALL both ways. a: Feature 05/02/03 (warm-up from stored Feature_05_..._INDEX, raw from the first date, the stock
Feature 02 formula, the unchanged Feature 03 query); l: Feature 06 by the LIVE refresh_feature_06 text on collapsed
rows with the scripts' anchors and frequency masks; c: the stored warm-up broker rows against raw."""
import sys, json
sys.path.insert(0,'/tmp/claude-0/s/295281322873/scratchpad/fable'); import g, idx
from g import pgq
LOG='/tmp/claude-0/s/295281322873/scratchpad/fable/b3/proof.jsonl'
what=sys.argv[1]; RANGES=dict(a.split('=') for a in sys.argv[2].split(','))
ents=[r[0] for r in pgq.q("""select ticker from public."Feature_Index_Entity" order by 1""")['rows']]
rest=[e for e in ents if e!='IHSG']; B=int(sys.argv[3]) if len(sys.argv)>3 else 8
covered={(v['what'],v['range'],e) for v in g.done(LOG).values() if isinstance(v['res'],list) for e in v['ents']}
have=g.done(LOG)
for k,F in RANGES.items():
    W=idx.window_first(F)
    todo=[e for e in rest if (what,k,e) not in covered]
    for ch in ([] if (what,k,'IHSG') in covered else [['IHSG']])+[todo[i:i+B] for i in range(0,len(todo),B)]:
        cid=f'{what}:{k}:{F}:{ch[0]}:{len(ch)}'
        if cid in have and isinstance(have[cid]['res'],list): continue
        sql={'a':lambda: idx.stmt_a(ch,F,W),'l':lambda: idx.stmt_b(ch,F,W,live=True),'c':lambda: idx.stmt_c(ch,F,W)}[what]()
        try: res,ms=idx.run(sql)
        except Exception as exc: res,ms=f'client error {type(exc).__name__}',0
        g.log(LOG,dict(id=cid,what=what,range=k,F=F,W=W,ents=ch,res=res,ms=ms))
        print(cid,res,ms,flush=True)
