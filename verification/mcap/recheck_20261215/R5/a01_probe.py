import sys
from datetime import date
from decimal import Decimal
sys.path.insert(0,'apps/idx-price-cron'); sys.path.insert(0,'verification/mcap')
import m3_history_job as m
def periods(*counts, fy=(), start=0):
    ends=[date(2023+(3*(k+start)+2)//12,(3*(k+start)+2)%12+1,28) for k in range(len(counts))]
    rows=[{"period_end":e,"period_type":"FQ","shares_outstanding":None if c is None else Decimal(str(c))} for e,c in zip(ends,counts)]
    rows+=[{"period_end":ends[k],"period_type":"FY","shares_outstanding":Decimal(str(c))} for k,c in fy]
    return ends,rows
def show(name,counts,cur=None,**kw):
    ends,rows=periods(*counts,**kw)
    try:
        s=m.share_spikes(rows,None if cur is None else Decimal(str(cur)))
        print(f"{name:55s} ->",sorted((k,str(ends.index(e))) for k,e in s))
    except Exception as ex: print(f"{name:55s} -> EXC {type(ex).__name__} {ex}")
show("ALDO 2.70,1.35,2.70,2.70",(2.70,1.35,2.70,2.70))
show("ASDM exact half",(384,192,192,384,384))
show("SONA",(331.2,331.2,165.6,331.2,662.4))
show("SGER",(14.13,14.13,7.436,7.436,14.13),fy=((3,7.436),))
show("rights issue step",(100,100,130,130,130))
show("rights issue then back? (130 run 2 then 100)",(100,130,130,100,100))
show("drift",(100,104,108,112,116,120))
show("long run 5",(100,50,50,50,50,50,100))
show("run 4",(100,50,50,50,50,100))
show("newest wrong no cur",(100,100,50))
show("newest wrong with cur 100",(100,100,50),100)
show("newest right halved cur 50",(100,100,50),50)
show("newest 2 wrong, cur 100",(100,100,50,50),100)
show("first period wrong",(50,100,100))
show("zero count mid",(100,0,100))
show("zero prev",(0,50,0))
show("zero nxt",(100,50,0))
show("tiny 12% dip agreeing within 10%",(100,88,95))
show("neighbours disagree 7% dip 40%",(100,60,107))
show("neighbours 12% apart",(100,50,112))
show("split step 2:1 re-based half way",(100,100,200,100,200,200))
show("alternating HOPE",(1277,2129,1277,2129,1277,2129,1277))
show("reverse split step",(100,100,10,10,10))
show("up spike x2",(100,200,100))
show("two-sided differing (one up one down) run",(100,150,60,100))
show("FY only mismatch FQ ok",(100,100,100,100),fy=((1,40),))
show("current None, last two bad",(100,100,50,50))
