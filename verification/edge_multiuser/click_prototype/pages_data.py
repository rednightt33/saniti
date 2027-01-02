"""The files of Corporate Actions, Broker P&L, Leaderboard and the stored results of Pattern Scan for the prototype: python3 pages_data.py <folder outside Git> <corp_actions|broker_pnl|leaderboard> [<real_sector.json>, for leaderboard].
Read only: the publisher's own builders over the read-only query service; nothing is refreshed or written in the database. The broker basis of the day is left out (a stock inside a corporate action can differ from the site)."""
import datetime as dt, json, pathlib, re, sys, time
R = str(pathlib.Path(__file__).resolve().parents[3]); sys.path[:0] = [R + '/verification/terminal_api', R + '/apps/terminal-publisher']
import pgq  # noqa: E402

def lit(v):
    if v is None: return 'NULL'
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, float)): return str(v)
    if isinstance(v, (list, tuple)): return 'ARRAY[' + ','.join(lit(x) for x in v) + ']' if v else "'{}'"
    return "'" + str(v).replace("'", "''") + "'"

def rows(sql, p=None):
    if isinstance(p, dict): sql = re.sub(r'%\((\w+)\)s', lambda m: lit(p[m[1]]), sql)
    elif p is not None:
        it = iter(p); sql = re.sub(r'%s', lambda _: lit(next(it)), sql)
    sql = sql.replace('%%', '%') if p is not None else sql
    if not re.match(r'\s*(SELECT|WITH|EXPLAIN SELECT)', sql, re.I): return []      # a SET of the publisher's own transaction
    t = time.time(); r = pgq.q(sql)
    if 'error' in r: raise SystemExit(str(r['error'])[:400] + '\n' + sql[:300])
    if time.time() - t > 5: print('  slow', round(time.time() - t, 1), 's', len(r.get('rows') or []), sql[:70].replace('\n', ' '), flush=True)
    when = lambda v: dt.datetime.fromisoformat(v.replace('Z', '+00:00')) if isinstance(v, str) and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)', v) else v
    return [tuple(when(v) for v in x) for x in r.get('rows') or []]

class Cur:
    def __init__(s, r): s.r = r
    def fetchall(s): return s.r
    def fetchone(s): return s.r[0] if s.r else None
class Conn:
    def execute(s, sql, p=None): return Cur(rows(sql, p))

if __name__ == '__main__':
    out, what = pathlib.Path(sys.argv[1]), sys.argv[2]; stream = lambda sql, p=None: iter(rows(sql, p)); t0 = time.time()
    import importlib, overview as O
    if what == 'leaderboard':                 # the Overview files it reads: every stock's close and foreign net a day, the market's flow
        ss = json.loads(json.load(open(sys.argv[3], encoding='utf-8'))['files']['file/sector-series']); dates = ss['dates']; fd = sorted(r[0] for r in rows(f"SELECT DISTINCT trade_date::text FROM {O.F06I} WHERE ticker = 'IHSG' AND market_board = 'Regular' AND trade_date >= '{dates[0]}'"))
        agg = lambda sql: {t: dict(x.split('=') for x in v.split(';')) for t, v in rows(sql)}
        cl = agg(f"SELECT ticker, string_agg(date::text || '=' || round(close::numeric, 2), ';') FROM {O.PRICE} WHERE date BETWEEN '{dates[0]}' AND '{dates[-1]}' AND timeframe = 'Daily' AND is_final AND close IS NOT NULL AND ticker IN {O.STOCK_SET} GROUP BY 1")
        fn = {}
        for k in range(0, len(fd), 60): [fn.setdefault(t, {}).update(v) for t, v in agg(f"SELECT ticker, string_agg(trade_date::text || '=' || round(foreign_net_1d::numeric), ';') FROM {O.F06} WHERE trade_date BETWEEN '{fd[k]}' AND '{fd[min(len(fd), k + 60) - 1]}' AND market_board = 'Regular' AND foreign_net_1d IS NOT NULL AND ticker IN {O.STOCK_SET} GROUP BY 1").items()]
        tk = sorted(cl); f2 = lambda v: None if v is None else float(v); ostocks = O.stocks_doc(tk, dates, fd, {t: {d: f2(v) for d, v in cl[t].items()} for t in tk}, {t: {d: f2(v) for d, v in fn.get(t, {}).items()} for t in tk}); (out / 'overview-stocks.json').write_text(json.dumps(ostocks, separators=(',', ':')))
        fl = {r[0]: r[1:] for r in rows(O.MARKET_FLOW_SQL, ('IHSG', fd[0]))}; d2 = [d for d in fd if d in fl]; (out / 'overview-series.json').write_text(json.dumps({'schema': 1, 'dates': dates, 'index': ss['index'], 'sector': ss['sector'], 'flow': {'dates': d2, 'foreign_buy': [fl[d][0] for d in d2], 'foreign_sell': [fl[d][1] for d in d2], 'turnover': [fl[d][0] + fl[d][2] for d in d2]}}, separators=(',', ':')))
        print('overview-stocks', len(tk), len(fd), flush=True)
    m = importlib.import_module(what)
    if what == 'corp_actions': files = m.files(Conn(), None, None)[0]
    elif what == 'broker_pnl': as_of = Conn().execute(m.BROKER_DATE_SQL).fetchone()[0]; files = m.build(lambda q, p=None: rows(q, p)) + [m.returns_read(Conn(), as_of)[1]]
    else: files = m.files(Conn(), None, None, stream=stream, page_entry=lambda *a: {'sha256': 'x'}, page_read=lambda *a: ostocks)[0]
    for name, doc, n, as_of in files: b = json.dumps(doc, separators=(',', ':'), default=str); (out / f'{name}.json').write_text(b); print(name, n, as_of, round(len(b) / 1e6, 2), 'MB', flush=True)
    print(round(time.time() - t0), 's')
