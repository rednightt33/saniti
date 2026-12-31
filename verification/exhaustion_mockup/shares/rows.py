"""rows of one more share, read-only, by the publisher's own queries: prices, brokers, trade flow (market data: a folder outside Git)
  python3 rows.py <TICKER> <FOLDER>   (needs psycopg, for the publisher's module)"""
import sys, json, datetime as dt
from pathlib import Path
R=Path(__file__).resolve().parents[3]; sys.path[:0]=[str(R/'verification/terminal_api/terminal_look'),str(R/'verification/terminal_api'),str(R/'apps/terminal-publisher')]
import export_rows as E, publisher, trade_flow
t=sys.argv[1]; O=Path(sys.argv[2])/t; O.mkdir(parents=True,exist_ok=True); today=dt.date.today(); a=today-dt.timedelta(days=1200)
save=lambda n,rows:((O/n).write_text(json.dumps({'rows':rows})),print(t,n,len(rows)))
save(f'px_{t}.json',E.run(publisher.PRICE_SQL,t,'2000-01-01',today.isoformat())); save(f'tfd_{t}.json',E.run(trade_flow.ROWS_SQL,t,a.isoformat(),today.isoformat()))
rows=[]; s=a
while s<=today:
    e=min(today,s+dt.timedelta(days=91)); rows+=E.run(publisher.BROKER_SQL,t,s.isoformat(),e.isoformat()); s=e+dt.timedelta(days=1)
save(f'bk_{t}.json',rows)
