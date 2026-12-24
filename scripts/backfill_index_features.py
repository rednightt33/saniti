#!/usr/bin/env python3
"""Approved INDEX-only historical bootstrap. Default rollback; no daily routing or source writes.

EXEC-INDEX-INCREMENTAL (user 2026-11-09 "Opsi 1"): with from_date (prepare/apply_chunks) the broker features (2, 3, 5,
6) are staged from the WARMUP_SESSIONS-th market session before from_date (window_start) and only dates >= from_date
are written; their windows are at most 312 sessions (F02 311, F06 252 + 60, frequency masks 25), so the rows are the
full rebuild's rows. F06's cumulative nets continue from the stored INDEX rows before the window (anchors seeded into
calc6, as refresh_feature_06 does for a ticker). Prices (1, 4: EMA 200 needs all history) are always staged in full.
Without enough sessions before from_date the run is the full rebuild.

Reads monthly raw slices once, computes aggregate history once, validates accepted samples before
public writes, and applies idempotent year chunks. Temporary stages survive chunk commits.

EXEC-STOCKBIT-DAILY-SPEED B3 (UD546, UD547; migration 20261215_030_index_stage.sql): an incremental run takes its warmup
from stored rows when they are known to be current, and stages raw rows from from_date only.
- Broker rows of the warmup (bulk5) are the stored Feature_05_..._INDEX rows; the rows Feature 06 reads (per date, board
  and investor type, with the frequency coverage) are index_stage.collapsed. IHSG's Feature 06 then takes the collapsed
  path the entities use (stage6 collapsed=).
- resolve_warm decides: a warmup date is taken from storage only while index_stage.staged_date holds it with the stamp
  broker_summary_date_quality.checked_at has now (every write statement on IDX_Broker_Summary stamps its dates). A date
  whose stamp changed moves from_date back to it; a warmup not covered by staged dates is staged from raw as before, and
  that run fills index_stage (record_stage, persist_stage), so there is no separate backfill. INDEX_FULL=1 and missing
  index_stage tables keep the raw path.
- Feature 02 is written by public.feature_02_insert (migration 20261215_020, the stock formula) from the last stored
  session before from_date; INSERT_TICKER stays for a database without that function.
- The independent checks of an incremental run (validate2, validate3) sample the dates from that session on (UD547);
  compare_sample still shows that the warmup reproduces the last stored session.
"""
from __future__ import annotations
import argparse
import hashlib
import itertools
import json
import math
import os
import statistics
import sys
import time
import uuid
from datetime import date
from pathlib import Path

import pandas as pd
import psycopg
from psycopg import sql
from psycopg.rows import dict_row

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'features/feature04')]
from backfill_feature_02_v2 import INSERT_TICKER
from check_feature_06_sample import compute as reference6
from engine import calculate, COLUMNS as F4_COLUMNS
from upsert_index_broker_feature_sample import clone_writer

BASE={1:'Feature_01_Stock_Daily',2:'Feature_02_Broker_Rolling',3:'Feature_03_Stock_Broker_Daily',
4:'Feature_04_Technical_Indicator',5:'Feature_05_Foreign_Domestic_Broker_Detail',6:'Feature_06_Foreign_Domestic'}
COVER=('frequency_source_rows','buy_freq_known_rows','sell_freq_known_rows','buy_freq_missing_rows','sell_freq_missing_rows')
MIGRATION='database/migrations/20261025_001_index_feature05_remove_frequency_coverage.sql'
WARMUP_SESSIONS=330  # >= 312 (F06 252 + 60; F02 311), with a margin
BROKER=(2,3,5,6)
F02_BATCH='public.feature_02_insert(text[],date[],regclass,regclass)'
# index_stage.collapsed in the column order of the session tables hist6 / collapsed6 (broker '*', calculated_at first)
STAGE_VALUES=('buy_value','sell_value','net_value','buy_lots','sell_lots','net_lots','buy_freq','sell_freq','source_balance_gap')
STAGE_COVER=COVER+('strict_buy_freq','strict_sell_freq')

def emit(event,**kw):
    print(json.dumps(dict(event=event,**kw),default=str),flush=True)

def equal(a,b,tolerance=1e-7):
    if a is None or b is None:return a is None and b is None
    if isinstance(a,(str,date,bool)) or isinstance(b,(str,date,bool)):return a==b
    if not isinstance(a,float) and not isinstance(b,float):return a==b
    return math.isclose(float(a),float(b),rel_tol=tolerance,abs_tol=1e-7)

def cols(db,table,schema='public'):
    return [r['column_name'] for r in db.execute('SELECT column_name FROM information_schema.columns WHERE table_schema=%s AND table_name=%s ORDER BY ordinal_position',(schema,table))]

def window_start(db,ticker,from_date,sessions=WARMUP_SESSIONS):
    """The first market session of an incremental run: the sessions-th stored INDEX session before from_date, or None
    (a full rebuild) when fewer exist."""
    if from_date is None:return None
    r=db.execute('''SELECT count(*) AS n,min(d) AS w FROM (SELECT DISTINCT date AS d FROM public."Feature_03_Stock_Broker_Daily_INDEX"
     WHERE ticker=%s AND date<%s ORDER BY d DESC LIMIT %s) x''',(ticker,from_date,sessions)).fetchone()
    return r['w'] if r['n']==sessions else None

# INDEX_STAGE_MODE (the equality gate of EXEC-STOCKBIT-DAILY-SPEED: the new path first runs beside the old one):
#   OFF    (default, also unset) the path before B3: raw staging, Feature 02 by INSERT_TICKER, the checks on their usual
#          samples; index_stage is neither read nor written;
#   SHADOW the old path writes the public tables as with OFF; then the new path runs as a dry run (stored warmup where
#          resolve_warm allows it, else raw; its own checks) and its staged rows are compared with the public rows the
#          old path just wrote (EXCEPT ALL both ways, every column but calculated_at). The result is reported, never
#          raised; public rows are not written. When an entity's rows are equal its index_stage rows are written
#          (persist_stage), so the next shadow round takes the stored route;
#   ON     the new path writes the public tables.
STAGE_MODES=('OFF','SHADOW','ON')
NEW_PATH=False  # set per run or phase (set_new_path); False: every B3 addition is off

def stage_mode(value=None):
    mode=(os.environ.get('INDEX_STAGE_MODE','OFF') if value is None else value).strip().upper() or 'OFF'
    if mode not in STAGE_MODES:raise ValueError(f'INDEX_STAGE_MODE must be one of {", ".join(STAGE_MODES)}, not {mode!r}')
    return mode

def set_new_path(on):
    global NEW_PATH
    NEW_PATH=bool(on)
    return NEW_PATH

def has_stage(db):
    """The new path is on and index_stage (migration 20261215_030) is there; else every run stages from raw and
    records nothing (with the new path off the schema is not even looked up)."""
    return NEW_PATH and db.execute("SELECT to_regclass('index_stage.collapsed') IS NOT NULL AND to_regclass('index_stage.staged_date') IS NOT NULL AS ok").fetchone()['ok']

def has_batch_f02(db):
    return NEW_PATH and db.execute('SELECT to_regprocedure(%s) IS NOT NULL AS ok',(F02_BATCH,)).fetchone()['ok']

def resolve_warm(from_date,window_of,staged,stamps,floor=None):
    """Where an incremental run takes its warmup from. No database: window_of(from_date) gives the market dates of the
    warmup before from_date in order (None: too few), staged {date: raw stamp recorded when the date was staged},
    stamps {date: the raw stamp now}; floor: the entity's rows_from (nothing is stored or written before it).
    Returns warm 'stored' or 'raw', the from_date to use, the reason and the stale dates that moved from_date.
    1. A warmup date staged with another stamp than the raw one now has was changed since: from_date moves back to the
       earliest such date (never before floor), and the earlier warmup is examined again.
    2. A warmup date that was never staged, a warmup reaching before floor, or too few dates: raw."""
    moved=[]
    while True:
        window=window_of(from_date)
        if not window:return dict(warm='raw',from_date=from_date,reason='fewer market dates than the warmup needs',moved=moved)
        stale=sorted(d for d in window if d in staged and staged[d]!=stamps.get(d) and (floor is None or d>=floor))
        if stale:
            moved.append(stale[0]);from_date=stale[0];continue
        if floor is not None and window[0]<floor:
            return dict(warm='raw',from_date=from_date,reason='the warmup starts before rows_from',moved=moved)
        missing=[d for d in window if d not in staged]
        if missing:
            return dict(warm='raw',from_date=from_date,reason=f'{len(missing)} warmup dates are not staged in index_stage (first {missing[0]})',moved=moved)
        return dict(warm='stored',from_date=from_date,reason='every warmup date is staged with the current raw stamp',moved=moved)

def stage_state(db,ticker):
    """(staged, stamps) of resolve_warm for one entity, read in the caller's snapshot."""
    staged={r['trade_date']:r['source_checked_at'] for r in db.execute('SELECT trade_date,source_checked_at FROM index_stage.staged_date WHERE ticker=%s',(ticker,))}
    stamps={r['trade_date']:r['checked_at'] for r in db.execute('SELECT trade_date,checked_at FROM public.broker_summary_date_quality')}
    return staged,stamps

def stored_sessions(db,ticker,from_date,sessions=WARMUP_SESSIONS):
    """IHSG's warmup: its sessions-th stored INDEX sessions before from_date in order (window_start's dates), or None."""
    rows=[r['d'] for r in db.execute('''SELECT DISTINCT date AS d FROM public."Feature_03_Stock_Broker_Daily_INDEX"
     WHERE ticker=%s AND date<%s ORDER BY d DESC LIMIT %s''',(ticker,from_date,sessions))]
    return sorted(rows) if len(rows)==sessions else None

def month_ranges(first,last):
    cur=date(first.year,first.month,1)
    while cur<=last:
        end=date(cur.year+cur.month//12,cur.month%12+1,1)
        yield max(first,cur),min(last.fromordinal(last.toordinal()+1),end)
        cur=end

def copy_rows(db,table,names,rows):
    with db.cursor().copy(sql.SQL('COPY {} ({}) FROM STDIN').format(sql.Identifier(table),sql.SQL(',').join(map(sql.Identifier,names)))) as cp:
        for r in rows:cp.write_row([r[c] for c in names])

def stage_raw(db,ticker,first,last,stored_before=None):
    """stored_before (UD546): the broker rows of [first, stored_before) are the stored Feature_05_..._INDEX rows (their
    coverage columns stay 0: Feature 06 then reads index_stage.collapsed, stage_collapsed); raw months from stored_before."""
    db.execute('CREATE TEMP TABLE bulk5 (LIKE public."Feature_05_Foreign_Domestic_Broker_Detail" INCLUDING ALL) ON COMMIT PRESERVE ROWS')
    db.execute('ALTER TABLE bulk5 '+','.join('ADD COLUMN '+c+' bigint NOT NULL DEFAULT 0' for c in COVER))
    manifest=[]
    if stored_before is not None:
        names=sql.SQL(',').join(map(sql.Identifier,cols(db,BASE[5])))
        n=db.execute(sql.SQL('INSERT INTO bulk5 ({}) SELECT {} FROM public.{} WHERE ticker=%s AND trade_date>=%s AND trade_date<%s').format(
            names,names,sql.Identifier(BASE[5]+'_INDEX')),(ticker,first,stored_before)).rowcount
        emit('warmup_from_stored_rows',ticker=ticker,first=first,before=stored_before,broker_rows=n)
        first=stored_before
    for lo,hi in month_ranges(first,last):
        begun=time.monotonic()
        plan=db.execute('''EXPLAIN (FORMAT JSON) SELECT "Date","Broker","Investor Type","Market Board",SUM("Buy Value")
         FROM public."IDX_Broker_Summary" WHERE "Date">=%s AND "Date"<%s GROUP BY 1,2,3,4''',(lo,hi)).fetchone()
        if not manifest:emit('bounded_source_plan',month=lo,plan=plan)
        # Raw PK rows already have exact symbol/broker/investor/board grain. Window gap is
        # computed before symbol netting, so opposite source gaps cannot cancel invisibly.
        # The INDEX sums every symbol (bulk5). The same read keeps the universe sums in bulk5_universe: Feature 05
        # holds only universe tickers from 2026-11-05 (EXEC-UNIVERSE-BROKER S2), so the cross-check below compares
        # universe rows on both sides (old rows of other codes stay in Feature 05 but are not part of it).
        db.execute('''CREATE TEMP TABLE IF NOT EXISTS bulk5_universe (trade_date date,broker text,investor_type text,
          market_board text,bv numeric,sv numeric,bl numeric,sl numeric,gap boolean) ON COMMIT PRESERVE ROWS''')
        db.execute('''WITH r AS MATERIALIZED (SELECT *,SUM("Buy Value") OVER w<>SUM("Sell Value") OVER w AS gap,
            "Symbol" IN (SELECT u."Ticker" FROM public."IDX_Stock_Universe" u WHERE u."Security Type"<>'index') AS in_universe
          FROM public."IDX_Broker_Summary" WHERE "Date">=%s AND "Date"<%s
          WINDOW w AS (PARTITION BY "Date","Symbol","Market Board")),
         all_symbols AS (INSERT INTO bulk5
          SELECT "Date",%s::text,"Broker"::text,"Market Board"::text,"Investor Type"::text,
           SUM("Buy Value"),SUM("Sell Value"),SUM("Buy Value"-"Sell Value"),
           SUM("Buy Lots"),SUM("Sell Lots"),SUM("Buy Lots"-"Sell Lots"),
           SUM(buy_freq)::bigint,SUM(sell_freq)::bigint,bool_or(gap),statement_timestamp(),
           COUNT(*),COUNT(buy_freq),COUNT(sell_freq),COUNT(*)-COUNT(buy_freq),COUNT(*)-COUNT(sell_freq)
          FROM r GROUP BY "Date","Broker","Market Board","Investor Type" RETURNING 1)
         INSERT INTO bulk5_universe SELECT "Date","Broker","Investor Type","Market Board",SUM("Buy Value"),SUM("Sell Value"),
          SUM("Buy Lots"),SUM("Sell Lots"),bool_or(gap) FROM r WHERE in_universe
          GROUP BY "Date","Broker","Market Board","Investor Type"''',(lo,hi,ticker))
        # Cross-check canonical monetary context without inheriting its stricter frequency rule.
        mismatch=db.execute('''WITH a AS (SELECT trade_date,broker,investor_type,market_board,
          SUM(buy_value) AS bv,SUM(sell_value) AS sv,SUM(buy_lots) AS bl,SUM(sell_lots) AS sl,bool_or(source_balance_gap) AS gap
          FROM public."Feature_05_Foreign_Domestic_Broker_Detail" f WHERE trade_date>=%s AND trade_date<%s
          AND f.ticker IN (SELECT u."Ticker" FROM public."IDX_Stock_Universe" u WHERE u."Security Type"<>'index') GROUP BY 1,2,3,4),
         b AS (SELECT trade_date,broker,investor_type,market_board,bv,sv,bl,sl,gap FROM bulk5_universe WHERE trade_date>=%s AND trade_date<%s)
         SELECT count(*) AS n FROM ((SELECT * FROM a EXCEPT SELECT * FROM b) UNION ALL (SELECT * FROM b EXCEPT SELECT * FROM a))x''',(lo,hi,lo,hi)).fetchone()['n']
        if mismatch:raise RuntimeError(f'Raw/canonical monetary history mismatch {lo}: {mismatch}')
        info=db.execute('SELECT count(*) AS groups,SUM(frequency_source_rows) AS source_rows,SUM(buy_value) AS buy_value,SUM(sell_value) AS sell_value FROM bulk5 WHERE trade_date>=%s AND trade_date<%s',(lo,hi)).fetchone()
        manifest.append(dict(start=lo,end_exclusive=hi,**info))
        emit('raw_month_staged',start=lo,groups=info['groups'],source_rows=info['source_rows'],seconds=round(time.monotonic()-begun,2))
    db.execute('ANALYZE bulk5')
    db.execute('CREATE TEMP TABLE index_market_calendar ON COMMIT PRESERVE ROWS AS SELECT DISTINCT trade_date AS date FROM bulk5')
    db.execute('CREATE UNIQUE INDEX ON index_market_calendar(date)')
    return manifest

def stage2(db,ticker,whole=False,start=None):
    """whole (EXEC-INDEX-GROUP-HISTORY): the entity in one statement instead of one per broker/investor/board pair; the
    calendar is the entity's own sessions either way (index_market_calendar), so the rows are the same (measured
    2026-11-15: GPRAJOGO 107,425 rows, 0 differing).
    start (EXEC-STOCKBIT-DAILY-SPEED B3): Feature 02 rows from that date only (None: every staged date), written by
    public.feature_02_insert from bulk5, the stock formula of migration 20261215_020 (its history frames are evaluated
    for the written rows only; equality gate 2026-12-15: 0 differing rows for the 77 entities on 1 and 24 dates).
    INSERT_TICKER below stays for a database without that function; it writes every staged date."""
    db.execute('''CREATE TEMP TABLE feature_02_v2_daily_base ON COMMIT PRESERVE ROWS AS
     SELECT trade_date AS date,ticker,broker,investor_type,market_board,buy_value,sell_value,buy_lots,sell_lots,net_value,net_lots FROM bulk5''')
    db.execute('CREATE UNIQUE INDEX ON feature_02_v2_daily_base(ticker,broker,investor_type,market_board,date)')
    db.execute('ANALYZE feature_02_v2_daily_base')
    statement=INSERT_TICKER.replace('INSERT INTO public."Feature_02_Broker_Rolling"','INSERT INTO calc2')
    if not whole:statement=statement.replace('WHERE ticker = %s','WHERE ticker = %s AND broker=%s AND investor_type=%s AND market_board=%s')
    statement=statement.replace('FROM (SELECT DISTINCT date FROM daily) AS available','FROM index_market_calendar AS available')
    if 'INSERT INTO calc2' not in statement or 'FROM index_market_calendar AS available' not in statement:raise RuntimeError('F02 SQL contract changed')
    pairs=db.execute('SELECT DISTINCT broker,investor_type,market_board FROM feature_02_v2_daily_base ORDER BY 1,2,3').fetchall()
    batch=has_batch_f02(db)
    if batch:
        rows=db.execute("SELECT public.feature_02_insert(ARRAY[%s]::text[],ARRAY[%s]::date[],'bulk5'::regclass,'calc2'::regclass) AS n",(ticker,start)).fetchone()['n']
        emit('feature2_progress',pairs=len(pairs),total_pairs=len(pairs),statements=1,writer='feature_02_insert',start=start,rows=rows)
        pairs=[];whole=False
    elif whole:
        db.execute(statement,(ticker,));emit('feature2_progress',pairs=len(pairs),total_pairs=len(pairs),statements=1)
    for i,p in enumerate([] if whole else pairs,1):
        db.execute(statement,(ticker,p['broker'],p['investor_type'],p['market_board']))
        if i%20==0 or i==len(pairs):emit('feature2_progress',pairs=i,total_pairs=len(pairs))
    db.execute('ANALYZE calc2')
    clone_writer(db,'public.refresh_feature_03_stock_broker_daily(date,text[])','bulk_compute3',{BASE[2]:'calc2',BASE[3]:'calc3'})
    db.execute('SELECT pg_temp.bulk_compute3(NULL,ARRAY[%s])',(ticker,))
    db.execute('UPDATE calc3 SET broker_concentration_hhi=NULL')

def stage6(db,ticker,from_date=None,first=None,collapsed=None,seed=True):
    """collapsed (EXEC-INDEX-GROUP-HISTORY): a temp table shaped like bulk5 with one row per date, board and investor
    type (broker '*'), its buy_freq/sell_freq the raw sums and strict_buy_freq/strict_sell_freq the sums of the strict
    per-broker values; strict5 and the frequency masks then come from it (refresh_feature_06 sums brokers, so the
    values are the same as from bulk5) and it may reach back to the first broker date while bulk5 holds the warmup
    window only. Without it (IHSG) the SQL is unchanged. seed=False: the caller has put the anchors in calc6 (an
    entity whose stored rows start at its rows_from, backfill_index_entities)."""
    legacy_cols=cols(db,BASE[5])
    names=sql.SQL(',').join(map(sql.Identifier,legacy_cols))
    db.execute(sql.SQL('INSERT INTO calc5 ({}) SELECT {} FROM bulk5').format(names,names))
    db.execute('CREATE TEMP TABLE strict5 (LIKE public."Feature_05_Foreign_Domestic_Broker_Detail" INCLUDING ALL) ON COMMIT PRESERVE ROWS')
    source,calendar='bulk5','index_market_calendar'
    if collapsed is not None:
        source,calendar=collapsed,'(SELECT DISTINCT trade_date AS date FROM '+collapsed+')'
        picked=[sql.Identifier('strict_'+c) if c in ('buy_freq','sell_freq') else sql.Identifier(c) for c in legacy_cols]
        db.execute(sql.SQL('INSERT INTO strict5 ({}) SELECT {} FROM {}').format(names,sql.SQL(',').join(picked),sql.Identifier(collapsed)))
    expressions=[sql.SQL('CASE WHEN {}=frequency_source_rows THEN {} END').format(sql.Identifier(side+'_freq_known_rows'),sql.Identifier(side+'_freq')) if c in ('buy_freq','sell_freq') and (side:=c.split('_')[0]) else sql.Identifier(c) for c in legacy_cols]
    if collapsed is None:db.execute(sql.SQL('INSERT INTO strict5 ({}) SELECT {} FROM bulk5').format(names,sql.SQL(',').join(expressions)))
    clone_writer(db,'public.refresh_feature_06(text,date)','bulk_compute6',{BASE[5]:'strict5',BASE[6]:'calc6'})
    if from_date is not None and seed:
        # incremental: the stored rows before from_date are the anchors of the cumulative nets (refresh_feature_06
        # reads the last row before its range start); they are compared, never written (apply_chunks writes >= from_date)
        temp={r['attname'] for r in db.execute("SELECT attname FROM pg_attribute WHERE attrelid='pg_temp.calc6'::regclass AND attnum>0 AND NOT attisdropped")}
        common=[c for c in cols(db,BASE[6]+'_INDEX') if c in temp]
        ci=sql.SQL(',').join(map(sql.Identifier,common))
        db.execute(sql.SQL('INSERT INTO calc6 ({}) SELECT {} FROM public.{} WHERE ticker=%s AND trade_date<%s AND trade_date>=(SELECT max(trade_date) FROM public.{} WHERE ticker=%s AND trade_date<%s)').format(
            ci,ci,sql.Identifier(BASE[6]+'_INDEX'),sql.Identifier(BASE[6]+'_INDEX')),(ticker,from_date,ticker,first))
    db.execute('SELECT pg_temp.bulk_compute6(%s,%s)',(ticker,from_date))
    db.execute('''CREATE TEMP TABLE frequency_daily ON COMMIT PRESERVE ROWS AS SELECT trade_date,market_board,
     SUM(frequency_source_rows)::bigint AS frequency_source_rows,SUM(buy_freq_known_rows)::bigint AS buy_freq_known_rows,
     SUM(sell_freq_known_rows)::bigint AS sell_freq_known_rows,SUM(buy_freq_missing_rows)::bigint AS buy_freq_missing_rows,
     SUM(sell_freq_missing_rows)::bigint AS sell_freq_missing_rows,
     CASE WHEN COUNT(*) FILTER(WHERE investor_type='Foreign')=0 THEN 0 ELSE SUM(buy_freq) FILTER(WHERE investor_type='Foreign') END AS foreign_buy_freq_1d,
     CASE WHEN COUNT(*) FILTER(WHERE investor_type='Foreign')=0 THEN 0 ELSE SUM(sell_freq) FILTER(WHERE investor_type='Foreign') END AS foreign_sell_freq_1d,
     CASE WHEN COUNT(*) FILTER(WHERE investor_type='Domestic')=0 THEN 0 ELSE SUM(buy_freq) FILTER(WHERE investor_type='Domestic') END AS domestic_buy_freq_1d,
     CASE WHEN COUNT(*) FILTER(WHERE investor_type='Domestic')=0 THEN 0 ELSE SUM(sell_freq) FILTER(WHERE investor_type='Domestic') END AS domestic_sell_freq_1d
     FROM '''+source+' GROUP BY trade_date,market_board')
    db.execute('''CREATE TEMP TABLE frequency_masks ON COMMIT PRESERVE ROWS AS
     WITH dense AS (SELECT c.date AS trade_date,b.market_board,coalesce(f.buy_freq_missing_rows+f.sell_freq_missing_rows>0,false) AS bad
      FROM '''+calendar+' c CROSS JOIN (SELECT DISTINCT market_board FROM '+source+')b'+'''
      LEFT JOIN frequency_daily f ON f.trade_date=c.date AND f.market_board=b.market_board)
     SELECT *,bool_or(bad) OVER(PARTITION BY market_board ORDER BY trade_date ROWS BETWEEN 19 PRECEDING AND CURRENT ROW) AS bad20,
      bool_or(bad) OVER(PARTITION BY market_board ORDER BY trade_date ROWS BETWEEN 24 PRECEDING AND CURRENT ROW) AS bad25 FROM dense''')
    assignments=','.join(f'{c}=f.{c}' for c in COVER)+','+','.join(f'{c}=f.{c}' for c in ('foreign_buy_freq_1d','foreign_sell_freq_1d','domestic_buy_freq_1d','domestic_sell_freq_1d'))
    db.execute('UPDATE calc6 t SET '+assignments+' FROM frequency_daily f WHERE f.trade_date=t.trade_date AND f.market_board=t.market_board')
    primitive={'foreign_buy_freq_1d','foreign_sell_freq_1d','domestic_buy_freq_1d','domestic_sell_freq_1d'}
    frequency=[c for c in cols(db,BASE[6]) if ('freq' in c or 'ticket' in c) and c not in primitive]
    for c in frequency:
        mask='bad25' if 'vs_prev20d' in c else 'bad20' if '_20d' in c else 'bad'
        db.execute(sql.SQL('UPDATE calc6 t SET {}=NULL FROM frequency_masks m WHERE t.trade_date=m.trade_date AND t.market_board=m.market_board AND m.{}').format(sql.Identifier(c),sql.Identifier(mask)))
    return frequency

def stage_prices(db,ticker):
    db.execute('CREATE TEMP TABLE index_prices ON COMMIT PRESERVE ROWS AS SELECT * FROM public."Price_Stock_Indonesia_IDX" WHERE ticker=%s AND is_final AND timeframe=\'Daily\'',(ticker,))
    clone_writer(db,'public.refresh_feature_01_stock_daily(date,text[])','bulk_compute1',{BASE[1]:'calc1','Price_Stock_Indonesia_IDX':'index_prices'})
    db.execute('SELECT pg_temp.bulk_compute1(NULL,ARRAY[%s])',(ticker,))
    history=db.execute('''SELECT p.*, 'equity'::text AS asset_type,u."Security Type" AS security_type,
     u."TradingView Symbol" AS universe_tradingview_symbol FROM index_prices p JOIN public."IDX_Stock_Universe" u ON u."Ticker"=p.ticker ORDER BY p.date''').fetchall()
    result=calculate(history)
    for row in result:row['asset_type']='index'
    copy_rows(db,'calc4',F4_COLUMNS,result)
    return history

def validate2(db,start=None):
    """start (UD547): an incremental run checks only dates from it (the last stored session before the first written
    date): that session, the first written date and the last date, with the usual samples that fall in that range."""
    calendar=[r['date'] for r in db.execute('SELECT date FROM index_market_calendar ORDER BY date')]
    sample_days={calendar[i] for i in (0,4,19,59,270,310,len(calendar)-1) if i<len(calendar)}
    sample_days.update(date(y,1,2) for y in range(calendar[0].year,calendar[-1].year+1))
    if start is not None:
        later=[d for d in calendar if d>=start]
        sample_days={d for d in sample_days if d>=start}|set(later[:2])|set(later[-1:])
    checks=0
    pairs=db.execute('SELECT DISTINCT broker,investor_type,market_board FROM feature_02_v2_daily_base ORDER BY 1,2,3').fetchall()
    for pair in pairs:
        params=(pair['broker'],pair['investor_type'],pair['market_board'])
        raw={r['date']:r for r in db.execute('SELECT * FROM feature_02_v2_daily_base WHERE broker=%s AND investor_type=%s AND market_board=%s',params)}
        for a in db.execute('SELECT * FROM calc2 WHERE broker=%s AND investor_type=%s AND market_board=%s AND date=ANY(%s)',(*params,list(sample_days))):
            days=[d for d in calendar if d<=a['date']];nv=[raw[d]['net_value'] if d in raw else 0 for d in days];nl=[raw[d]['net_lots'] if d in raw else 0 for d in days]
            act=[int(d in raw and any(raw[d][c]>0 for c in ('buy_value','sell_value','buy_lots','sell_lots'))) for d in days];e={}
            for n in (5,20,60):
                e[f'net_value_{n}d']=sum(nv[-n:]) if len(nv)>=n else None;e[f'net_lots_{n}d']=sum(nl[-n:]) if len(nl)>=n else None
            for n in (20,60):
                valid=len(nv)>=n;buy=sum(v>0 for v in nv[-n:]);sell=sum(v<0 for v in nv[-n:]);active=sum(act[-n:])
                for name,v in [('buy_days',buy),('sell_days',sell),('active_days',active),('stock_trading_days',n),('buy_day_ratio',buy/n),('buy_share_active_days',buy/active if active else None)]:e[f'{name}_{n}d']=v if valid else None
                h=[sum(nv[i-n+1:i+1]) for i in range(max(n-1,len(nv)-253),len(nv)-1)]
                if len(h)==252:
                    sd=statistics.stdev(map(float,h));cur=e[f'net_value_{n}d'];e[f'net_value_zscore_{n}d']=(float(cur)-statistics.mean(map(float,h)))/sd if sd else None
                    e[f'net_value_percentile_{n}d']=100*(sum(v<cur for v in h)+0.5*sum(v==cur for v in h))/252
                else:e[f'net_value_zscore_{n}d']=e[f'net_value_percentile_{n}d']=None
            pos=[v for v in nv[-20:] if v>0]
            e.update(positive_net_value_20d=sum(pos) if len(nv)>=20 else None,largest_buy_day_20d=max(pos) if pos and len(nv)>=20 else None,largest_buy_day_share_20d=float(max(pos))/float(sum(pos)) if pos and len(nv)>=20 else None)
            for c,v in e.items():
                if not equal(a[c],v):raise RuntimeError(f'F02 independent mismatch {params}/{a["date"]}/{c}: {a[c]} vs {v}')
                checks+=1
    emit('feature2_independent_validated',comparisons=checks,sampled_dates=len(sample_days))

def validate6(db,frequency,from_date=None,first=None):
    rows=db.execute('SELECT trade_date,market_board,investor_type,SUM(buy_value) AS buy_value,SUM(sell_value) AS sell_value,SUM(buy_lots) AS buy_lots,SUM(sell_lots) AS sell_lots,SUM(buy_freq) AS buy_freq,SUM(sell_freq) AS sell_freq,bool_or(source_balance_gap) AS source_balance_gap FROM strict5 GROUP BY 1,2,3').fetchall()
    expected=reference6(pd.DataFrame(rows));expected=expected.set_index(['trade_date','market_board'])
    masks={(r['trade_date'],r['market_board']):r for r in db.execute('SELECT * FROM frequency_masks')}
    daily={(r['trade_date'],r['market_board']):r for r in db.execute('SELECT * FROM frequency_daily')}
    checks=0
    # incremental: the reference starts at the window, so its cumulative nets continue from the stored row before it
    anchor={}
    if from_date is not None:
        anchor={r['market_board']:r for r in db.execute('SELECT DISTINCT ON (market_board) market_board,foreign_cumulative_net,domestic_cumulative_net FROM calc6 WHERE trade_date<%s ORDER BY market_board,trade_date DESC',(first,))}
    for actual in db.execute('SELECT * FROM calc6 WHERE trade_date>=%s ORDER BY trade_date,market_board',(from_date or date.min,)):
        key=(actual['trade_date'],actual['market_board']);row=expected.loc[key];mask=masks[key]
        for c in expected.columns:
            value=row[c]
            if pd.isna(value):value=None
            if c in ('foreign_cumulative_net','domestic_cumulative_net') and value is not None and key[1] in anchor:
                value=value+float(anchor[key[1]][c] or 0)
            if c in frequency and mask['bad25' if 'vs_prev20d' in c else 'bad20' if '_20d' in c else 'bad']:value=None
            if c in ('foreign_buy_freq_1d','foreign_sell_freq_1d','domestic_buy_freq_1d','domestic_sell_freq_1d'):value=daily[key][c]
            if not equal(actual[c],value,1e-6):raise RuntimeError(f'F06 independent mismatch {key}/{c}: {actual[c]} vs {value}')
            checks+=1
    emit('feature6_independent_validated',comparisons=checks,rows=len(expected))

def validate3(db,start=None):
    stored={(r['date'],r['market_board']):r for r in db.execute('SELECT * FROM calc3 WHERE date>=%s',(start or date.min,))};checks=0
    with db.cursor(name='independent_broker_rank_reference',row_factory=dict_row) as cur:
        cur.execute('''SELECT trade_date,market_board,b.broker,SUM(net_value) AS net,SUM(buy_value) AS buy,
         SUM(sell_value) AS sell,bool_or(buy_value<>0 OR sell_value<>0 OR buy_lots<>0 OR sell_lots<>0) AS active,
         coalesce(SUM(net_value) FILTER(WHERE investor_type='Foreign'),0) AS foreign_net,
         coalesce(SUM(net_value) FILTER(WHERE investor_type='Domestic'),0) AS domestic_net,p.broker_classification AS classification
         FROM bulk5 b LEFT JOIN public."IDX_Broker_Profile" p ON p.broker_code=b.broker WHERE b.trade_date>=%s
         GROUP BY trade_date,market_board,b.broker,p.broker_classification ORDER BY trade_date,market_board,b.broker''',(start or date.min,))
        groups=0
        for key,it in itertools.groupby(cur,lambda r:(r['trade_date'],r['market_board'])):
            entries=list(it);buyers=sorted([r for r in entries if r['net']>0],key=lambda r:(-r['net'],r['broker']));sellers=sorted([r for r in entries if r['net']<0],key=lambda r:(r['net'],r['broker']))
            active=sum(r['active'] for r in entries);positive=sum(r['net'] for r in buyers);top3=sum(r['net'] for r in buyers[:3])
            e=dict(total_buy_value=sum(r['buy'] for r in entries),total_sell_value=sum(r['sell'] for r in entries),active_broker_count=active,net_buy_broker_count=len(buyers),net_sell_broker_count=len(sellers),net_buy_broker_ratio=len(buyers)/active if active else None,
             foreign_net_value=sum(r['foreign_net'] for r in entries),domestic_net_value=sum(r['domestic_net'] for r in entries),top_buyer=buyers[0]['broker'] if buyers else None,top_buyer_net_value=buyers[0]['net'] if buyers else None,
             top_seller=sellers[0]['broker'] if sellers else None,top_seller_net_value=sellers[0]['net'] if sellers else None,top3_buyer_net_value=top3,positive_net_value_total=positive,top3_buyer_share=float(top3)/float(positive) if positive else None,broker_concentration_hhi=None)
            for c,kind in [('institutional','Institutional-heavy'),('retail','Retail-heavy'),('mixed','Mixed'),('niche','Niche')]:e[c+'_net_value']=sum(r['net'] for r in entries if r['classification']==kind)
            for c,v in e.items():
                if not equal(stored[key][c],v):raise RuntimeError(f'F03 independent mismatch {key}/{c}')
                checks+=1
            groups+=1
        if groups!=len(stored):raise RuntimeError('F03 source/output key coverage mismatch')
    emit('feature3_independent_validated',comparisons=checks,rows=groups)

def compare_sample(db,ticker,day,features=None):
    total=0
    for f,base in BASE.items():
        if features is not None and f not in features:continue
        dc='date' if f in (1,2,3) else 'trade_date';target=base+'_INDEX'
        names=[c for c in cols(db,target) if c not in COVER and c!='calculated_at']
        keys=['broker','investor_type','market_board'] if f in (2,5) else ['market_board'] if f in (3,6) else ['ticker']
        staged={tuple(r[c] for c in keys):r for r in db.execute(sql.SQL('SELECT * FROM {} WHERE {}=%s').format(sql.Identifier('calc'+str(f)),sql.Identifier(dc)),(day,))}
        stored=db.execute(sql.SQL('SELECT * FROM public.{} WHERE ticker=%s AND {}=%s').format(sql.Identifier(target),sql.Identifier(dc)),(ticker,day)).fetchall()
        if not stored or len(stored)!=len(staged):raise RuntimeError(f'Sample key mismatch F{f}')
        for a in stored:
            b=staged[tuple(a[c] for c in keys)]
            for c in names:
                if not equal(a[c],b[c],1e-6):raise RuntimeError(f'Accepted sample drift F{f}/{c}: {a[c]} vs {b[c]}')
                total+=1
    emit('accepted_sample_validated',date=day,comparisons=total)

def create_stages(db):
    """The calc1..calc6 session tables every feature is staged in (calc6 with the coverage columns)."""
    for f,base in BASE.items():
        db.execute(sql.SQL('CREATE TEMP TABLE {} (LIKE public.{} INCLUDING ALL) ON COMMIT PRESERVE ROWS').format(sql.Identifier('calc'+str(f)),sql.Identifier(base+'_INDEX' if f==4 else base)))
    for c in COVER:db.execute(sql.SQL('ALTER TABLE calc6 ADD COLUMN {} bigint NOT NULL DEFAULT 0').format(sql.Identifier(c)))

COLLAPSE_BULK5='''SELECT trade_date,ticker,'*'::text AS broker,market_board,investor_type,SUM(buy_value) AS buy_value,
 SUM(sell_value) AS sell_value,SUM(net_value) AS net_value,SUM(buy_lots) AS buy_lots,SUM(sell_lots) AS sell_lots,SUM(net_lots) AS net_lots,
 SUM(buy_freq)::bigint AS buy_freq,SUM(sell_freq)::bigint AS sell_freq,bool_or(source_balance_gap) AS source_balance_gap,
 statement_timestamp() AS calculated_at,SUM(frequency_source_rows)::bigint AS frequency_source_rows,
 SUM(buy_freq_known_rows)::bigint AS buy_freq_known_rows,SUM(sell_freq_known_rows)::bigint AS sell_freq_known_rows,
 SUM(buy_freq_missing_rows)::bigint AS buy_freq_missing_rows,SUM(sell_freq_missing_rows)::bigint AS sell_freq_missing_rows,
 SUM(CASE WHEN buy_freq_known_rows=frequency_source_rows THEN buy_freq END)::bigint AS strict_buy_freq,
 SUM(CASE WHEN sell_freq_known_rows=frequency_source_rows THEN sell_freq END)::bigint AS strict_sell_freq
 FROM bulk5 WHERE trade_date>=%s GROUP BY trade_date,ticker,market_board,investor_type'''
COLLAPSED_COLUMNS=('trade_date','ticker','broker','market_board','investor_type')+STAGE_VALUES+('calculated_at',)+STAGE_COVER

def create_collapsed(db,name):
    """A session table in hist6's shape (backfill_index_entities.create_read_tables): Feature 05 columns with broker '*',
    the coverage counts and the strict frequency sums; what stage6(collapsed=) reads."""
    db.execute(sql.SQL('CREATE TEMP TABLE {} (LIKE public."Feature_05_Foreign_Domestic_Broker_Detail" INCLUDING DEFAULTS) ON COMMIT PRESERVE ROWS').format(sql.Identifier(name)))
    db.execute(sql.SQL('ALTER TABLE {} ').format(sql.Identifier(name))+sql.SQL(','.join('ADD COLUMN '+c+' bigint NOT NULL DEFAULT 0' for c in COVER)+',ADD COLUMN strict_buy_freq bigint,ADD COLUMN strict_sell_freq bigint'))

def load_collapsed(db,target,ticker,first,before):
    """index_stage.collapsed rows of [first, before) into a hist6-shaped session table; the row count."""
    names=sql.SQL(',').join(map(sql.Identifier,COLLAPSED_COLUMNS))
    picked=sql.SQL(',').join(sql.SQL("'*'") if c=='broker' else sql.Identifier('collapsed_at') if c=='calculated_at' else sql.Identifier(c) for c in COLLAPSED_COLUMNS)
    return db.execute(sql.SQL('INSERT INTO {} ({}) SELECT {} FROM index_stage.collapsed WHERE ticker=%s AND trade_date>=%s AND trade_date<%s').format(
        sql.Identifier(target),names,picked),(ticker,first,before)).rowcount

def warmup_differences(db,ticker,collapsed,first,before):
    """Dates of [first, before) on which the broker rows in bulk5 summed over brokers are not the collapsed rows (values,
    lots, raw frequency sums and gap; the coverage counts are compared by the caller where bulk5 holds them)."""
    return [r['trade_date'] for r in db.execute(sql.SQL('''WITH d AS (SELECT trade_date,market_board,investor_type,SUM(buy_value) bv,SUM(sell_value) sv,
      SUM(net_value) nv,SUM(buy_lots) bl,SUM(sell_lots) sl,SUM(net_lots) nl,SUM(buy_freq)::numeric bf,SUM(sell_freq)::numeric sf,bool_or(source_balance_gap) g
      FROM bulk5 WHERE ticker=%s AND trade_date>=%s AND trade_date<%s GROUP BY 1,2,3),
     c AS (SELECT trade_date,market_board,investor_type,buy_value,sell_value,net_value,buy_lots,sell_lots,net_lots,buy_freq::numeric,sell_freq::numeric,
      source_balance_gap FROM {} WHERE ticker=%s AND trade_date>=%s AND trade_date<%s)
     SELECT DISTINCT trade_date FROM ((SELECT * FROM d EXCEPT SELECT * FROM c) UNION ALL (SELECT * FROM c EXCEPT SELECT * FROM d)) x ORDER BY 1''').format(
        sql.Identifier(collapsed)),(ticker,first,before,ticker,first,before))]

def stored_broker_differences(db,ticker,first,before):
    """Dates of [first, before) on which the raw-staged broker rows (bulk5) are not the stored Feature_05_..._INDEX rows.
    Such a date is not recorded as staged (record_stage), so a later run does not take it from storage."""
    names=sql.SQL(',').join(sql.Identifier(c) for c in cols(db,BASE[5]) if c!='calculated_at')
    return [r['trade_date'] for r in db.execute(sql.SQL('''WITH a AS (SELECT {} FROM bulk5 WHERE ticker=%s AND trade_date>=%s AND trade_date<%s),
     b AS (SELECT {} FROM public.{} WHERE ticker=%s AND trade_date>=%s AND trade_date<%s)
     SELECT DISTINCT trade_date FROM ((SELECT * FROM a EXCEPT SELECT * FROM b) UNION ALL (SELECT * FROM b EXCEPT SELECT * FROM a)) x ORDER BY 1''').format(
        names,names,sql.Identifier(BASE[5]+'_INDEX')),(ticker,first,before,ticker,first,before))]

def snapshot_stamps(db):
    """stage_stamp: every market date's raw stamp and the newest member-history record, as this snapshot sees them (the
    snapshot the raw rows are read in); record_stage stores them with the dates it stages."""
    db.execute('DROP TABLE IF EXISTS pg_temp.stage_stamp')
    db.execute('''CREATE TEMP TABLE stage_stamp ON COMMIT PRESERVE ROWS AS
      SELECT q.trade_date,q.checked_at AS source_checked_at,
        (SELECT greatest(max(recorded_from),max(recorded_to)) FROM (SELECT recorded_from,recorded_to FROM public."Stock_List_Member_History"
          UNION ALL SELECT recorded_from,recorded_to FROM public."IDX_Stock_Universe_History") h) AS member_mark
      FROM public.broker_summary_date_quality q''')

def record_stage(db,ticker,collapsed,lo,from_date,skip=()):
    """What persist_stage writes after the feature rows of this run are written: the collapsed rows of the dates staged
    from raw (>= lo) and, for index_stage.staged_date, those market dates with their stamps of the staging snapshot
    (stage_stamp), without the warmup dates in skip (their stored broker rows differ from raw: stored_broker_differences).
    from_date None: every staged date is written by this run."""
    if not has_stage(db) or db.execute("SELECT to_regclass('pg_temp.stage_stamp') IS NULL AS missing").fetchone()['missing']:return
    db.execute('DROP TABLE IF EXISTS pg_temp.index_stage_new_c,pg_temp.index_stage_new_d')
    names=sql.SQL(',').join(sql.Identifier('collapsed_at' if c=='calculated_at' else c) for c in COLLAPSED_COLUMNS if c!='broker')
    picked=sql.SQL(',').join(sql.Identifier(c) for c in COLLAPSED_COLUMNS if c!='broker')
    db.execute(sql.SQL('CREATE TEMP TABLE index_stage_new_c ON COMMIT PRESERVE ROWS AS SELECT {} FROM index_stage.collapsed WITH NO DATA').format(names))
    db.execute(sql.SQL('INSERT INTO index_stage_new_c ({}) SELECT {} FROM {} WHERE ticker=%s AND trade_date>=%s').format(names,picked,sql.Identifier(collapsed)),(ticker,lo))
    db.execute('''CREATE TEMP TABLE index_stage_new_d ON COMMIT PRESERVE ROWS AS
      SELECT %s::text AS ticker,s.trade_date,s.source_checked_at,s.member_mark,%s::date AS lo FROM stage_stamp s
      WHERE s.trade_date>=%s AND NOT (s.trade_date=ANY(%s::date[]))''',(ticker,lo,lo,list(skip)))
    emit('stage_recorded',ticker=ticker,lo=lo,from_date=from_date,dates=db.execute('SELECT count(*) AS n FROM index_stage_new_d').fetchone()['n'],
         skipped=list(skip)[:10],skipped_dates=len(skip))

def persist_stage(db,ticker):
    """index_stage of one entity, after apply_chunks wrote and read back its feature rows: the collapsed rows and the
    staged dates from lo on are replaced by this run's (a date left out is staged from raw again by a later run)."""
    if db.execute("SELECT to_regclass('pg_temp.index_stage_new_d') IS NULL AS missing").fetchone()['missing'] or not has_stage(db):return None
    head=db.execute('SELECT min(lo) AS lo,count(*) AS n FROM index_stage_new_d WHERE ticker=%s',(ticker,)).fetchone()
    lo=head['lo'] or db.execute('SELECT min(trade_date) AS lo FROM index_stage_new_c WHERE ticker=%s',(ticker,)).fetchone()['lo']
    if lo is None:return None
    with db.transaction():
        db.execute('DELETE FROM index_stage.collapsed WHERE ticker=%s AND trade_date>=%s',(ticker,lo))
        db.execute('DELETE FROM index_stage.staged_date WHERE ticker=%s AND trade_date>=%s',(ticker,lo))
        names=sql.SQL(',').join(sql.Identifier('collapsed_at' if c=='calculated_at' else c) for c in COLLAPSED_COLUMNS if c!='broker')
        c=db.execute(sql.SQL('INSERT INTO index_stage.collapsed ({}) SELECT {} FROM index_stage_new_c WHERE ticker=%s AND trade_date IN (SELECT trade_date FROM index_stage_new_d WHERE ticker=%s)').format(names,names),(ticker,ticker)).rowcount
        d=db.execute('''INSERT INTO index_stage.staged_date (ticker,trade_date,source_checked_at,member_mark,staged_at)
          SELECT ticker,trade_date,source_checked_at,member_mark,statement_timestamp() FROM index_stage_new_d WHERE ticker=%s''',(ticker,)).rowcount
    db.execute('DROP TABLE IF EXISTS pg_temp.index_stage_new_c,pg_temp.index_stage_new_d')
    emit('stage_persisted',ticker=ticker,lo=lo,collapsed_rows=c,dates=d)
    return {'lo':lo,'collapsed_rows':c,'dates':d}

def shadow_compare(db,ticker,from_date=None,features=None,all_features=False):
    """INDEX_STAGE_MODE=SHADOW: the staged calc tables of this session against the public rows of the same dates (the
    dates apply_chunks would write: from from_date for the broker features, or every feature with all_features; every
    date else), EXCEPT ALL both ways over every column but calculated_at. Per table: rows staged, rows stored, lost
    (stored rows the new path does not produce), extra (new rows that are not stored), absent (stored keys the new
    path does not hold at all: what a replacing run would remove)."""
    out={}
    for f,base in BASE.items():
        if features is not None and f not in features:continue
        target=base+'_INDEX';stage='calc'+str(f);dc='date' if f in (1,2,3) else 'trade_date'
        names=sql.SQL(',').join(sql.Identifier(c) for c in cols(db,target) if c!='calculated_at')
        keys=['ticker',dc]+(['broker','investor_type','market_board'] if f in (2,5) else ['market_board'] if f in (3,6) else ['timeframe','asset_type'] if f==4 else [])
        lo=from_date if (from_date is not None and (f in BROKER or all_features)) else date.min
        r=db.execute(sql.SQL('''WITH n AS MATERIALIZED (SELECT {c} FROM {s} WHERE ticker=%(t)s AND {d}>=%(lo)s),
          o AS MATERIALIZED (SELECT {c} FROM public.{p} WHERE ticker=%(t)s AND {d}>=%(lo)s)
          SELECT (SELECT count(*) FROM n) AS rows,(SELECT count(*) FROM o) AS stored,
           (SELECT count(*) FROM (SELECT * FROM o EXCEPT ALL SELECT * FROM n) x) AS lost,
           (SELECT count(*) FROM (SELECT * FROM n EXCEPT ALL SELECT * FROM o) y) AS extra,
           (SELECT count(*) FROM o WHERE NOT EXISTS (SELECT 1 FROM n WHERE {k})) AS absent''').format(
            c=names,s=sql.Identifier(stage),p=sql.Identifier(target),d=sql.Identifier(dc),
            k=sql.SQL(' AND ').join(sql.SQL('n.{}=o.{}').format(sql.Identifier(x),sql.Identifier(x)) for x in keys)),{'t':ticker,'lo':lo}).fetchone()
        out[target]={k:int(r[k]) for k in ('rows','stored','lost','extra','absent')}
    return out

def shadow_equal(tables):
    return all(t['lost']==0 and t['extra']==0 for t in tables.values())

def shadow_summary(entities,seconds):
    """The shadow part of the round's index_result, from {ticker: {'tables': shadow_compare's, 'warm', 'from_date',
    'replace'} or {'error': text}}. No database. equal is true only when every entity was compared and none differs."""
    tables,differing,errors,would_remove={}, [], {}, {}
    for ticker,e in sorted(entities.items()):
        if e.get('error'):
            errors[ticker]=str(e['error'])[:300];continue
        for name,t in e['tables'].items():
            total=tables.setdefault(name,{'rows':0,'stored':0,'lost':0,'extra':0})
            for k in total:total[k]+=t[k]
        if not shadow_equal(e['tables']):differing.append(ticker)
        if e.get('replace'):would_remove[ticker]=sum(t['absent'] for t in e['tables'].values())
    return {'equal':bool(entities) and not differing and not errors,'entities':len(entities),
            'stored_warmup':sorted(t for t,e in entities.items() if e.get('warm')=='stored'),
            'raw_warmup':sorted(t for t,e in entities.items() if e.get('warm')=='raw'),
            'moved_from_date':{t:str(e['from_date']) for t,e in sorted(entities.items()) if e.get('moved')},
            'differing':differing,'errors':errors,'would_remove_stored_rows':would_remove,'tables':tables,
            'seconds':round(seconds,1)}

def shadow_check(db,ticker,from_date,features=None,all_features=False,warm=None,moved=False,replace=False):
    """After a dry run of the new path on this session: compare, and when equal write the run's index_stage rows."""
    tables=shadow_compare(db,ticker,from_date,features,all_features)
    equal=shadow_equal(tables)
    if equal and not replace:persist_stage(db,ticker)
    else:db.execute('DROP TABLE IF EXISTS pg_temp.index_stage_new_c,pg_temp.index_stage_new_d')
    emit('index_shadow_entity',ticker=ticker,equal=equal,warm=warm,from_date=from_date,tables=tables)
    return {'tables':tables,'warm':warm,'from_date':from_date,'moved':moved,'replace':replace}

def open_session(application_name='index-stage-shadow',timeout='20min'):
    """A session of its own for a dry run (the round's INDEX settings)."""
    c=psycopg.connect(os.environ['DATABASE_URL'],row_factory=dict_row,autocommit=True,application_name=application_name)
    for s in (f"SET statement_timeout='{timeout}'","SET lock_timeout='10s'","SET work_mem='64MB'",'SET max_parallel_workers_per_gather=0'):c.execute(s)
    return c

def shadow_ihsg(ticker,sample,from_date,connect=None):
    """INDEX_STAGE_MODE=SHADOW for IHSG, after the old path wrote from from_date (None: the full rebuild): the new
    path's prepare on a session of its own, then shadow_check. Any error is returned in the report, never raised."""
    started=time.monotonic();entities={}
    try:
        set_new_path(True)
        with (connect or open_session)() as db:
            with db.transaction():
                db.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
                info=prepare(db,ticker,sample,False,from_date=from_date)
            entities[ticker]=shadow_check(db,ticker,info['from_date'],warm=info['warm'],moved=info['from_date']!=from_date)
    except Exception as exc:  # the public rows are the old path's: a shadow failure is reported, not raised
        entities[ticker]={'error':f'{type(exc).__name__}: {exc}'}
    finally:
        set_new_path(False)
    report=shadow_summary(entities,time.monotonic()-started)
    emit('index_shadow',**report)
    return report

def prepare(db,ticker,sample,smoke=False,from_date=None):
    """from_date: EXEC-INDEX-INCREMENTAL (see the module text); returns the manifest, and with from_date the window
    actually used as manifest_window (None: full). EXEC-STOCKBIT-DAILY-SPEED B3: 'warm' in the result says where the
    warmup came from ('stored' or 'raw') and why; from_date may have moved back to a warmup date changed in raw."""
    u=db.execute('SELECT "Security Type" AS kind FROM public."IDX_Stock_Universe" WHERE "Ticker"=%s',(ticker,)).fetchone()
    if not u or u['kind']!='index':raise ValueError('Target is not a universe-classified index')
    if db.execute('SELECT 1 FROM public."Universe_Fixed_income" WHERE ticker=%s',(ticker,)).fetchone():raise ValueError('Ambiguous index/bond identity')
    bounds=db.execute('SELECT MIN("Date") AS first,MAX("Date") AS last FROM public."IDX_Broker_Summary"').fetchone()
    create_stages(db)
    first=None if smoke else window_start(db,ticker,from_date)
    if first is None:from_date=None  # too few sessions before it: the full rebuild
    warm={'warm':'raw','reason':'full rebuild' if from_date is None else 'INDEX_STAGE_MODE is not ON' if not NEW_PATH else 'index_stage is not installed','moved':[]}
    staging=not smoke and has_stage(db)
    if staging:snapshot_stamps(db)
    if staging and from_date is not None:
        warm=resolve_warm(from_date,lambda f:stored_sessions(db,ticker,f),*stage_state(db,ticker))
        if warm['moved']:
            from_date=warm['from_date'];first=window_start(db,ticker,from_date)
            if first is None:from_date=None;warm=dict(warm,warm='raw',reason='too few sessions before the changed warmup date')
    stored=from_date is not None and warm['warm']=='stored'
    emit('warmup_plan',ticker=ticker,from_date=from_date,window_first=first,**{k:(v if k!='moved' else [str(d) for d in v]) for k,v in warm.items() if k!='from_date'})
    manifest=stage_raw(db,ticker,sample if smoke else (first or bounds['first']),sample if smoke else bounds['last'],
                       stored_before=from_date if stored else None)
    if smoke:
        # Integration fixture only, session-local and always rolled back: exercises complete
        # 252+60-session warmups without another full historical raw scan.
        db.execute('CREATE TEMP TABLE fixture_seed ON COMMIT PRESERVE ROWS AS SELECT * FROM bulk5 WHERE broker IN (SELECT broker FROM bulk5 GROUP BY broker ORDER BY COUNT(*) DESC,broker LIMIT 6)')
        db.execute('TRUNCATE bulk5,index_market_calendar')
        db.execute('''INSERT INTO bulk5 SELECT %s::date-(329-g),ticker,broker,market_board,investor_type,
         buy_value*(1+g%%13),sell_value*(1+g%%13),net_value*(1+g%%13),buy_lots*(1+g%%13),sell_lots*(1+g%%13),net_lots*(1+g%%13),
         buy_freq,sell_freq,source_balance_gap,calculated_at,frequency_source_rows,buy_freq_known_rows,sell_freq_known_rows,buy_freq_missing_rows,sell_freq_missing_rows
         FROM fixture_seed CROSS JOIN generate_series(0,329)g''',(sample,))
        db.execute('INSERT INTO index_market_calendar SELECT DISTINCT trade_date FROM bulk5')
        db.execute('ANALYZE bulk5');emit('smoke_fixture_ready',sessions=330,public_writes=False)
    if from_date is not None:
        # the accepted sample is the last stored session before from_date: its rows were not changed, the window
        # must reproduce them exactly (a check of the warmup on every incremental run)
        sample=db.execute('SELECT max(date) AS d FROM index_market_calendar WHERE date<%s',(from_date,)).fetchone()['d']
    # new path: Feature 02/03 from the accepted sample on, and the checks too (UD547); else every staged date, as before
    start=sample if (NEW_PATH and from_date is not None) else None
    stage2(db,ticker,start=start)
    if stored:
        # Feature 06 from the collapsed rows: stored ones before from_date, this run's raw rows summed over brokers after
        create_collapsed(db,'collapsed6')
        kept=load_collapsed(db,'collapsed6',ticker,first,from_date)
        db.execute(sql.SQL('INSERT INTO collapsed6 ({}) ').format(sql.SQL(',').join(map(sql.Identifier,COLLAPSED_COLUMNS)))+sql.SQL(COLLAPSE_BULK5),(from_date,))
        db.execute('ANALYZE collapsed6')
        differing=warmup_differences(db,ticker,'collapsed6',first,from_date)
        if differing:raise RuntimeError(f'{ticker}: stored broker rows and index_stage.collapsed differ on {len(differing)} warmup dates (first {differing[0]}); INDEX_FULL=1 stages from raw')
        emit('warmup_collapsed_rows',ticker=ticker,rows=kept,checked_dates='all')
        freq=stage6(db,ticker,from_date,first,collapsed='collapsed6')
        if staging:record_stage(db,ticker,'collapsed6',from_date,from_date)
    else:
        freq=stage6(db,ticker,from_date,first)
        if staging:
            create_collapsed(db,'collapsed_all')
            db.execute(sql.SQL('INSERT INTO collapsed_all ({}) ').format(sql.SQL(',').join(map(sql.Identifier,COLLAPSED_COLUMNS)))+sql.SQL(COLLAPSE_BULK5),(date.min,))
            lo=db.execute('SELECT min(trade_date) AS d FROM bulk5').fetchone()['d']
            skip=stored_broker_differences(db,ticker,lo,from_date) if from_date is not None else []
            if skip:emit('stored_rows_differ_from_raw',ticker=ticker,dates=len(skip),first=skip[0],last=skip[-1])
            record_stage(db,ticker,'collapsed_all',lo,from_date,skip)
    history=stage_prices(db,ticker)
    validate2(db,start);validate3(db,start);validate6(db,freq,from_date,first);compare_sample(db,ticker,sample,{1,4} if smoke else None)
    emit('dry_run_validated',ticker=ticker,broker_range=bounds,price_rows=len(history),manifest=manifest,
         from_date=from_date,window_first=first,warm=warm['warm'],warm_reason=warm['reason'])
    return {'manifest':manifest,'from_date':from_date,'window_first':first,'sample':sample,'warm':warm['warm'],'warm_reason':warm['reason']}

def archive_and_migrate(db,ticker,snapshot):
    for base in BASE.values():
        target=base+'_INDEX'
        existing=db.execute('SELECT count(*) AS n FROM migration_archive.index_feature_rows WHERE snapshot_id=%s AND source_table=%s',(snapshot,target)).fetchone()['n']
        if existing:
            bad=db.execute('SELECT count(*) AS n FROM migration_archive.index_feature_rows WHERE snapshot_id=%s AND source_table=%s AND row_hash<>md5(row_data::text)',(snapshot,target)).fetchone()['n']
            if bad:raise RuntimeError('Existing pre-bulk archive hash mismatch')
            emit('original_snapshot_preserved',table=target,rows=existing)
            continue
        db.execute(sql.SQL('INSERT INTO migration_archive.index_feature_rows(snapshot_id,source_table,row_hash,row_data) SELECT %s,%s,md5(to_jsonb(t)::text),to_jsonb(t) FROM public.{} t WHERE ticker=%s ON CONFLICT DO NOTHING').format(sql.Identifier(target)),(snapshot,target,ticker))
        bad=db.execute(sql.SQL('SELECT count(*) AS n FROM public.{} t WHERE ticker=%s AND NOT EXISTS(SELECT 1 FROM migration_archive.index_feature_rows a WHERE a.snapshot_id=%s AND a.source_table=%s AND a.row_hash=md5(to_jsonb(t)::text) AND a.row_data=to_jsonb(t))').format(sql.Identifier(target)),(ticker,snapshot,target)).fetchone()['n']
        if bad:raise RuntimeError('INDEX sample archival verification failed')
    db.execute((ROOT/MIGRATION).read_text(),prepare=False)
    emit('schema_cleanup_verified',snapshot_id=snapshot,feature5_columns=len(cols(db,BASE[5]+'_INDEX')))

def apply_chunks(db,ticker,snapshot,from_date=None,features=None,all_features=False,catalog=True,replace=False):
    """from_date (EXEC-INDEX-INCREMENTAL): broker features written for dates >= from_date only; prices in full.
    EXEC-INDEX-GROUP-HISTORY: features limits the features written (a group has no price: 2, 3, 5, 6), all_features
    applies from_date to the price features too (an entity's rows start at its rows_from), catalog=False leaves the
    catalog text to its own migration. replace (UD546: an entity re-staged in full because its member history changed):
    stored rows of a written chunk that the stage does not hold are copied to migration_archive.index_feature_rows
    under the run's snapshot id, read back there, and deleted before the read-back of the chunk (without replace the
    read-back refuses them, which is what an ordinary run does). After the last chunk the run's index_stage rows are
    written (persist_stage)."""
    summary={}
    for f,base in BASE.items():
        if features is not None and f not in features:continue
        target=base+'_INDEX';stage='calc'+str(f);dc='date' if f in (1,2,3) else 'trade_date'
        names=cols(db,target);ident=sql.SQL(',').join(map(sql.Identifier,names));analytical=[c for c in names if c!='calculated_at']
        keys=['ticker',dc]+(['broker','investor_type','market_board'] if f in (2,5) else ['market_board'] if f in (3,6) else ['timeframe','asset_type'] if f==4 else [])
        assignments=sql.SQL(',').join(sql.SQL('{}=EXCLUDED.{}').format(sql.Identifier(c),sql.Identifier(c)) for c in names if c not in keys)
        before=sql.SQL(',').join(sql.SQL('t.{}').format(sql.Identifier(c)) for c in analytical)
        after=sql.SQL(',').join(sql.SQL('EXCLUDED.{}').format(sql.Identifier(c)) for c in analytical)
        command=sql.SQL('INSERT INTO public.{} AS t ({}) SELECT {} FROM {} WHERE ticker=%s AND {}>=%s AND {}<%s ON CONFLICT ({}) DO UPDATE SET {} WHERE ROW({}) IS DISTINCT FROM ROW({})').format(sql.Identifier(target),ident,ident,sql.Identifier(stage),sql.Identifier(dc),sql.Identifier(dc),sql.SQL(',').join(map(sql.Identifier,keys)),assignments,before,after)
        years=[r['y'] for r in db.execute(sql.SQL('SELECT DISTINCT EXTRACT(YEAR FROM {})::int AS y FROM {} ORDER BY y').format(sql.Identifier(dc),sql.Identifier(stage)))]
        start=from_date if (from_date is not None and (f in BROKER or all_features)) else None
        for y in years:
            lo,hi=date(y,1,1),date(y+1,1,1)
            if start is not None:
                if hi<=start:continue
                lo=max(lo,start)
            with db.transaction():
                written=db.execute(command,(ticker,lo,hi)).rowcount
                rerun=db.execute(command,(ticker,lo,hi)).rowcount
                if rerun:raise RuntimeError('Idempotent rerun modified rows')
                removed=archived=0
                if replace:
                    # the stored rows of the chunk the stage does not hold: archived (the user 2026-12-15: "Ok hapus
                    # otomatis", "dan arsip"), the archive read back by hash and content, then deleted, in this transaction
                    gone=sql.SQL('t.ticker=%s AND t.{}>=%s AND t.{}<%s AND NOT EXISTS (SELECT 1 FROM {} s WHERE {})').format(
                        sql.Identifier(dc),sql.Identifier(dc),sql.Identifier(stage),
                        sql.SQL(' AND ').join(sql.SQL('s.{}=t.{}').format(sql.Identifier(k),sql.Identifier(k)) for k in keys))
                    doomed=db.execute(sql.SQL('SELECT count(*) AS n FROM public.{} t WHERE ').format(sql.Identifier(target))+gone,(ticker,lo,hi)).fetchone()['n']
                    if doomed:
                        db.execute(sql.SQL('INSERT INTO migration_archive.index_feature_rows(snapshot_id,source_table,row_hash,row_data) SELECT %s,%s,md5(to_jsonb(t)::text),to_jsonb(t) FROM public.{} t WHERE ').format(sql.Identifier(target))+gone+sql.SQL(' ON CONFLICT DO NOTHING'),(snapshot,target,ticker,lo,hi))
                        archived=db.execute(sql.SQL('SELECT count(*) AS n FROM public.{} t WHERE ').format(sql.Identifier(target))+gone+sql.SQL(' AND EXISTS(SELECT 1 FROM migration_archive.index_feature_rows a WHERE a.snapshot_id=%s AND a.source_table=%s AND a.row_hash=md5(to_jsonb(t)::text) AND a.row_data=to_jsonb(t))'),(ticker,lo,hi,snapshot,target)).fetchone()['n']
                        if archived!=doomed:raise RuntimeError(f'Archive of the rows to remove is incomplete F{f}/{y}: {archived} of {doomed}')
                        removed=db.execute(sql.SQL('DELETE FROM public.{} t WHERE ').format(sql.Identifier(target))+gone,(ticker,lo,hi)).rowcount
                        if removed!=doomed:raise RuntimeError(f'Removed {removed} rows where {doomed} were archived F{f}/{y}')
                projection=sql.SQL(',').join(map(sql.Identifier,analytical))
                check=sql.SQL('SELECT count(*) AS n FROM ((SELECT {} FROM public.{} WHERE ticker=%s AND {}>=%s AND {}<%s EXCEPT SELECT {} FROM {} WHERE ticker=%s AND {}>=%s AND {}<%s) UNION ALL (SELECT {} FROM {} WHERE ticker=%s AND {}>=%s AND {}<%s EXCEPT SELECT {} FROM public.{} WHERE ticker=%s AND {}>=%s AND {}<%s))x').format(projection,sql.Identifier(target),sql.Identifier(dc),sql.Identifier(dc),projection,sql.Identifier(stage),sql.Identifier(dc),sql.Identifier(dc),projection,sql.Identifier(stage),sql.Identifier(dc),sql.Identifier(dc),projection,sql.Identifier(target),sql.Identifier(dc),sql.Identifier(dc))
                bad=db.execute(check,(ticker,lo,hi)*4).fetchone()['n']
                if bad:raise RuntimeError(f'Post-write payload mismatch F{f}/{y}')
                fingerprint=db.execute(sql.SQL("SELECT count(*) AS rows,md5(string_agg(md5((to_jsonb(s)-'calculated_at')::text),'' ORDER BY {})) AS hash FROM {} s WHERE ticker=%s AND {}>=%s AND {}<%s").format(sql.SQL(',').join(map(sql.Identifier,keys)),sql.Identifier(stage),sql.Identifier(dc),sql.Identifier(dc)),(ticker,lo,hi)).fetchone()
            emit('chunk_committed',feature=f,year=y,written=written,rerun_modified=rerun,mismatches=bad,**({'archived':archived,'removed':removed} if replace else {}),**fingerprint)
        summary[f]=db.execute(sql.SQL('SELECT count(*) AS rows,MIN({}) AS first,MAX({}) AS last FROM public.{} WHERE ticker=%s').format(sql.Identifier(dc),sql.Identifier(dc),sql.Identifier(target)),(ticker,)).fetchone()
    persist_stage(db,ticker)
    if not catalog:
        emit('bulk_complete',snapshot_id=snapshot,ticker=ticker,summary=summary,from_date=from_date);return summary
    with db.transaction():
        targets=[b+'_INDEX' for b in BASE.values()]
        db.execute('''UPDATE public."Table_Catalog" SET update_rule='Explicit validated INDEX historical bootstrap; automatic daily routing is not enabled.',
         source_code_paths=CASE WHEN 'scripts/backfill_index_features.py'=ANY(source_code_paths) THEN source_code_paths ELSE array_append(source_code_paths,'scripts/backfill_index_features.py') END,
         availability_rule='Validated loaded INDEX dates only; independent price and broker source endpoints. All-raw-symbol broker scope, not official historical constituents.'
         WHERE table_schema='public' AND table_name=ANY(%s)''',(targets,))
        db.execute('''UPDATE public."Feature_Catalog" SET refresh_trigger='Approved manual INDEX historical bootstrap; no automatic daily update.',
         availability_rule='Use only loaded INDEX output dates; price/broker histories have independent endpoints.',
         validation_evidence=CASE WHEN 'verification/ihsg_feature_aggregation/bulk/'=ANY(validation_evidence) THEN validation_evidence ELSE array_append(validation_evidence,'verification/ihsg_feature_aggregation/bulk/') END WHERE is_active AND feature_table=ANY(%s)''',(targets,))
    emit('bulk_complete',snapshot_id=snapshot,ticker=ticker,summary=summary,daily_updates_enabled=False)

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--ticker',required=True);p.add_argument('--sample-date',type=date.fromisoformat,required=True);p.add_argument('--snapshot-id',type=uuid.UUID,required=True);p.add_argument('--apply',action='store_true');p.add_argument('--smoke',action='store_true');a=p.parse_args()
    if a.smoke and a.apply:p.error('--smoke is rollback-only and cannot be combined with --apply')
    with psycopg.connect(os.environ['DATABASE_URL'],row_factory=dict_row,autocommit=True,application_name='index-features-approved-bootstrap') as db:
        db.execute("SET statement_timeout='20min'");db.execute("SET lock_timeout='10s'");db.execute("SET work_mem='64MB'");db.execute('SET max_parallel_workers_per_gather=0')
        if not db.execute('SELECT pg_try_advisory_lock(hashtextextended(%s,0)) AS ok',('index-bulk:'+a.ticker,)).fetchone()['ok']:raise RuntimeError('Another INDEX writer is active')
        with db.transaction():
            db.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
            set_new_path(stage_mode()=='ON')
            prepare(db,a.ticker,a.sample_date,a.smoke)
            if not a.apply:
                raise psycopg.Rollback()
        if not a.apply:
            emit('complete',committed=False);return
        with db.transaction():archive_and_migrate(db,a.ticker,a.snapshot_id)
        apply_chunks(db,a.ticker,a.snapshot_id)

if __name__=='__main__':main()
