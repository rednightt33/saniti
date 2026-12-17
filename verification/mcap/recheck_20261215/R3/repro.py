"""R3 reproduction: do the publisher stamps change when only a function they CALL changes?
usage: PUB=<dir of the publisher modules> python3 repro.py <pg url> """
import os, sys, importlib, psycopg
pub = os.environ['PUB']; sys.path.insert(0, pub)
overview = importlib.import_module('overview'); sector = importlib.import_module('sector')
leaderboard = importlib.import_module('leaderboard'); broker_pnl = importlib.import_module('broker_pnl')
url = sys.argv[1]
c = psycopg.connect(url, autocommit=True)
c.execute('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
c.execute('''
CREATE TABLE public."Price_Stock_Indonesia_IDX"(ticker text,timeframe text,is_final bool,date date,open numeric,high numeric,low numeric,close numeric,volume numeric,market_cap numeric,ingestion_time timestamptz);
CREATE TABLE public."Feature_06_Foreign_Domestic_INDEX"(ticker text,market_board text,trade_date date);
CREATE TABLE public."Feature_01_Stock_Daily"(date date,ticker text,close numeric,return_1d_pct numeric,return_5d_pct numeric,return_20d_pct numeric);
CREATE TABLE public."Feature_04_Technical_Indicator"(trade_date date,timeframe text,asset_type text,ticker text,close numeric,ema_50 numeric,ema_200 numeric);
CREATE TABLE public."IDX_Stock_Universe"("Ticker" text,"Company Name" text,"Sector" text,"Industry" text,"Security Type" text);
CREATE TABLE public."Stock_List_Member"(list_key text,"Ticker" text);
CREATE TABLE public."Monitoring_Stockbit_Update"(finished_at timestamptz,mode text,status text);
CREATE TABLE public."IDX_Broker_Profile"(broker_code text,broker_name text,broker_type text,broker_classification text);
CREATE TABLE public."Feature_Index_Entity"(ticker text,entity_kind text);
''')
# wrappers as in migrations 20261214_004/005: logic lives in stock_market_cap
def fn(name, body, args='d date', ret='numeric'):
    c.execute(f'CREATE OR REPLACE FUNCTION public.{name}({args}) RETURNS {ret} LANGUAGE sql AS $$ {body} $$')
def inner(v):  # the ONLY thing changed in each experiment
    fn('stock_market_cap', f'SELECT {v}::numeric')
def mk(v):
    inner(v)
    fn('overview_stock_size', 'SELECT public.stock_market_cap(d)')
    fn('feature_08_weight', 'SELECT public.stock_market_cap(d)')
    fn('stock_traded_value_20d', 'SELECT public.stock_market_cap(d)')   # calls something too
    # broker_pnl: positions calls walk (not in FUNCTIONS, as in the finding of the base)
    for n in broker_pnl.FUNCTIONS:
        if n in ('feature_09_positions','feature_09_universe'): continue
        fn(n, 'SELECT 1', args='d date', ret='int')
    c.execute('CREATE OR REPLACE FUNCTION public.feature_09_universe() RETURNS TABLE(ticker text) LANGUAGE sql AS $$ SELECT 1::text WHERE false $$')
    fn('feature_09_walk', f'SELECT {v}', ret='int')
    fn('feature_09_positions', 'SELECT public.feature_09_walk(d)', ret='int')
def fingerprints():
    out = {}
    out['overview.SIZE_FN_SQL'] = c.execute(overview.SIZE_FN_SQL).fetchone()[0]
    out['sector.WEIGHT_FN_SQL'] = c.execute(sector.WEIGHT_FN_SQL).fetchone()[0]
    out['sector.TRADED_FN_SQL'] = c.execute(sector.TRADED_FN_SQL).fetchone()[0]
    out['overview.STAMP_SQL'] = tuple(map(str, c.execute(overview.STAMP_SQL, {'m': 'IHSG', 'lo': '2026-01-01'}).fetchone()))
    out['sector.STAMP_SQL+WEIGHT_FN'] = tuple(map(str, c.execute(sector.STAMP_SQL, {'m': 'IHSG'}).fetchone())) + (out['sector.WEIGHT_FN_SQL'],)
    out['leaderboard.STAMP_SQL'] = tuple(map(str, c.execute(leaderboard.STAMP_SQL, ('2026-12-01',)).fetchone()))
    sql = broker_pnl.STAMP_SQL
    cur = c.execute(sql, (list(broker_pnl.FUNCTIONS),)) if '%s' in sql else c.execute(sql)
    out['broker_pnl.STAMP_SQL'] = tuple(map(str, cur.fetchone()))
    return out
mk(1); a = fingerprints()
inner(2)   # change ONLY stock_market_cap
b = fingerprints()
c.execute('CREATE OR REPLACE FUNCTION public.feature_09_walk(d date) RETURNS int LANGUAGE sql AS $$ SELECT 99 $$')  # ONLY inner of broker_pnl
d = fingerprints()
print('change ONLY stock_market_cap (1 -> 2):')
for k in a: print(f'  {k:30s} changed={a[k]!=b[k]}')
print('then change ONLY feature_09_walk (called by feature_09_positions):')
for k in ('broker_pnl.STAMP_SQL',): print(f'  {k:30s} changed={b[k]!=d[k]}')
# FP_PRICE_SQL: only market_cap of a recent date changes
c.execute("INSERT INTO public.\"Price_Stock_Indonesia_IDX\" VALUES ('BBCA','Daily',true,'2026-12-14',1,2,0.5,1.5,100,1000,now()),('BBRI','Daily',true,'2026-12-14',1,2,0.5,1.5,100,2000,now())")
f1 = c.execute(overview.FP_PRICE_SQL, (['2026-12-14'],)).fetchall()
c.execute("UPDATE public.\"Price_Stock_Indonesia_IDX\" SET market_cap = 1234 WHERE ticker='BBCA'")
f2 = c.execute(overview.FP_PRICE_SQL, (['2026-12-14'],)).fetchall()
print('FP_PRICE_SQL changed when only market_cap of a recent date changed:', f1 != f2)
