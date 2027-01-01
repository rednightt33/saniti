"""The Radar with its detail pages for the prototype: python3 radar_full.py <real_radar.json> <real_overview.json> <overview-stocks.json> <real_sector.json> <out.json>.
A visitor's files hold the opening view alone. Here the publisher's own builder over the read-only query service, at the Standard level and the Broad gate, the newest board and a year of results; the prices are those of the Overview's file. Read only; nothing is refreshed or written in the database."""
import hashlib, json, sys, time
from pages_data import Conn, lit, rows
import radar as R
d, o, s, sec = (json.load(open(p, encoding='utf-8')) for p in sys.argv[1:5])
meta = json.loads(o['files']['file/overview-meta']); names = dict(zip(meta['stocks']['ticker'], meta['stocks']['name'])); lists = [(x['key'], x['kind'], x['code'], x['name'], x['members']) for x in meta['lists']]
ss = json.loads(sec['files']['file/sector-series']); closes = {t: [(a, c) for a, c in zip(s['dates'], cl) if c] for t, cl in zip(s['ticker'], s['close'])}; closes['IHSG'] = [(a, c) for a, c in zip(ss['dates'], ss['index']['IHSG']) if c and a >= s['dates'][0]]
R.BOARD_DATES = 1; R.RESULT_DATES = 240; ONE = " AND level = 'standard' AND gate = 'broad'"
def stream(sql, p):
    t = time.time()
    if sql == R.PRICES_SQL: out = [(k, a, c) for k in p[2] for a, c in closes.get(k, []) if p[0] <= a <= p[1]]
    elif sql == R.HISTORY_SQL:                # one line a day and list: many thousand short rows otherwise
        out = []
        for a, f, v in rows(f"SELECT trade_date::text, filter_id, string_agg(ticker || ':' || status || ':' || coalesce(run_day::text, '') || ':' || coalesce(left_reason, ''), ';') FROM {R.RES} WHERE status IN ('hit', 'left') AND trade_date >= {lit(p[0])} AND {R.VERSION}{ONE} GROUP BY 1, 2"):
            for x in v.split(';'): k, st, run, why = x.split(':', 3); out.append((a, f, 'standard', 'broad', k, st, int(run) if run else None, why or None))
    else: out = rows(sql + (ONE if sql == R.BOARD_SQL else ''), p)
    print(len(out), 'rows', round(time.time() - t, 1), 's', flush=True); return list(out)
idx, files = {'finished_at': '2026-12-30T12:07:00+00:00', 'files': {}}, {}
for name, doc, n, as_of in R.build(Conn(), names, lists, stream=stream):
    b = json.dumps(doc, separators=(',', ':'), default=str, ensure_ascii=False); files['file/' + name] = b; idx['files'][name] = {'sha256': hashlib.sha256(b.encode()).hexdigest(), 'bytes': len(b.encode()), 'rows': n, 'as_of': as_of}; idx['as_of'] = as_of; print(name, n, as_of, round(len(b) / 1e6, 2), 'MB', flush=True)
files['index'] = json.dumps(idx); d.update(files=files, day=max(x['as_of'] for x in idx['files'].values())); json.dump(d, open(sys.argv[5], 'w', encoding='utf-8'), ensure_ascii=False)
