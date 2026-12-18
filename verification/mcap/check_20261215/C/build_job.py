"""Agent C (EXEC-MCAP check 2026-12-15): run the publisher's own Overview and Sector builders (unmodified copies of
apps/terminal-publisher/overview.py and sector.py, staged in pubsrc/) against dev in a READ-ONLY session, no bucket, no
write; then compare the file contents they would publish with the database functions."""
import json, os, sys, time, math
sys.path.insert(0, '/job/pubsrc')
import psycopg
import overview, sector

def out(name, obj):
    print('OUT ' + json.dumps({'q': name, 'v': obj}, default=str), flush=True)

conn = psycopg.connect(os.environ['DATABASE_URL'], autocommit=False)
conn.execute('SET default_transaction_read_only = on')
conn.execute("SET statement_timeout = '120s'")
q = lambda sql, p=None: conn.execute(sql, p).fetchall()
t0 = time.time()
sfiles, skept, scarry = sector.files(conn, [], [])
out('sector_built', {'n_files': len(sfiles), 'secs': round(time.time() - t0, 1), 'kept': len(skept)})
S = {n: d for n, d, _, _ in sfiles}
meta = S['sector-meta']
out('sector_meta', {k: meta[k] for k in ('weight_basis', 'weight_label', 'dates', 'prices_through', 'breadth_through')})
tick = meta['stocks']['ticker']
TWENTY = ['BBCA','BBRI','BMRI','TLKM','ASII','AMMN','BREN','DSSA','GOTO','ANTM','UNVR','ICBP','INDF','ADRO','PTBA','MDKA','CPIN','KLBF','SMGR','BUKA']
for d in ('2026-12-14', '2026-12-11'):
    day = S[f'sector-day-{d}']
    st = day['stocks']
    held = [tick[i] for i in st['i']]
    w = {t: v for t, v, _ in q('SELECT ticker, weight, weight_basis FROM public.feature_08_weight(%s)', (d,))}
    tv = {t: v for t, v in q('SELECT ticker, value_20d FROM public.stock_traded_value_20d(%s)', (d,))}
    bad_w = bad_v = n_w = n_v = 0
    for k, t in enumerate(held):
        fw, fv = st['weight'][k], st['value_20d'][k]
        ew, ev = w.get(t), tv.get(t)
        if (fw is None) != (ew is None) or (fw is not None and abs(fw - ew) > 0.5 + 1e-9 * abs(ew)):
            bad_w += 1
        if (fv is None) != (ev is None) or (fv is not None and abs(fv - ev) > 0.5 + 1e-9 * abs(ev)):
            bad_v += 1
        n_w += fw is not None
        n_v += fv is not None
    s20 = {t: (st['weight'][held.index(t)], st['value_20d'][held.index(t)]) for t in TWENTY if t in held}
    out('sector_day', {'date': d, 'rows': len(held), 'with_weight': n_w, 'with_value20d': n_v, 'weight_mismatch': bad_w,
                       'value20d_mismatch': bad_v, 'keys': sorted(st.keys()), 'n20': len(s20),
                       'sample': {t: s20[t] for t in TWENTY[:6] if t in s20},
                       'weight_expected_n': len(w), 'traded_expected_n': len(tv)})
# stocks files: shares per date, raw_weight vs function (3 dates)
dates = None
share_report = {}
for n, d in S.items():
    if not n.startswith('sector-stocks-'):
        continue
    dates = d['dates']
    tk = d['ticker']
    sums = []
    for j, dt in enumerate(dates):
        col = [d['weight'][i][j] for i in range(len(tk)) if d['weight'][i][j] is not None]
        sums.append(round(sum(col), 3) if col else None)
    nn = [s for s in sums if s is not None]
    share_report[n] = {'basis': d['weight_basis'], 'label': d['weight_label'], 'n_tickers': len(tk), 'n_dates': len(dates),
                       'dates_without_weight': sum(1 for s in sums if s is None), 'min_sum': min(nn) if nn else None, 'max_sum': max(nn) if nn else None}
out('sector_stocks_shares', share_report)
chk = {}
for dt in ('2026-12-14', '2025-12-01', dates[0]):
    w = {t: v for t, v, _ in q('SELECT ticker, weight, weight_basis FROM public.feature_08_weight(%s)', (dt,))}
    bad = n = 0
    for nme, d in S.items():
        if not nme.startswith('sector-stocks-'):
            continue
        j = d['dates'].index(dt)
        for i, t in enumerate(d['ticker']):
            fv = d['raw_weight'][i][j]
            ev = w.get(t)
            n += 1
            if (fv is None) != (ev is None) or (fv is not None and abs(fv - ev) > 0.5 + 1e-9 * abs(ev)):
                bad += 1
    chk[dt] = {'checked': n, 'mismatch': bad}
out('sector_stocks_raw_weight_vs_fn', chk)
# BBCA / BBRI share at 2026-11-16 in the Financials file
fin = S['sector-stocks-idxfinance']
j = fin['dates'].index('2026-11-16')
out('financials_shares_1116', {t: fin['weight'][fin['ticker'].index(t)][j] for t in ('BBCA', 'BBRI', 'BMRI', 'BBNI')})
# series: industry levels vs Group_Daily
ser = S['sector-series']
rows = q('SELECT date::text, group_name, index_level, members FROM public."Feature_08_Group_Daily" WHERE group_kind = \'INDUSTRY\' AND date BETWEEN %s AND %s', (ser['dates'][0], ser['dates'][-1]))
g = {(n, d): (lv, m) for d, n, lv, m in rows}
bad = tot = nulls = 0
for ind, v in ser['industry'].items():
    for j, d in enumerate(ser['dates']):
        e = g.get((ind, d))
        lv, mem = v['level'][j], v['members'][j]
        tot += 1
        if e is None:
            if lv is not None or mem is not None:
                bad += 1
            continue
        el = None if e[0] is None else round(float(e[0]), 6)
        if el is None:
            nulls += 1
        if (lv is None) != (el is None) or (lv is not None and abs(lv - el) > 1e-6) or mem != e[1]:
            bad += 1
out('series_industry_vs_group_daily', {'industries': len(ser['industry']), 'cells': tot, 'mismatch': bad, 'null_levels': nulls, 'dates': [ser['dates'][0], ser['dates'][-1]], 'n_dates': len(ser['dates'])})
# ---- Overview
t0 = time.time()
ofiles, okept, ocarry = overview.files(conn, [], [])
out('overview_built', {'n_files': len(ofiles), 'secs': round(time.time() - t0, 1)})
O = {n: d for n, d, _, _ in ofiles}
om = O['overview-meta']
out('overview_meta', {'size_basis': om['size_basis'], 'dates': om['dates'][-3:], 'n_days': len(om['dates'])})
otick = om['stocks']['ticker']
res = {}
for d in ('2026-12-14', '2026-12-11'):
    day = O[f'overview-day-{d}']
    st = day['stocks']
    held = [otick[i] for i in st['i']]
    sz = {t: v for t, v, b in q('SELECT ticker, size_value, size_basis FROM public.overview_stock_size(%s)', (d,))}
    bad = n_sized = 0
    for k, t in enumerate(held):
        fv, ev = st['size'][k], sz.get(t)
        if (fv is None) != (ev is None) or (fv is not None and abs(fv - ev) > 0.5 + 1e-9 * abs(ev)):
            bad += 1
        n_sized += fv is not None
    s20 = {t: st['size'][held.index(t)] for t in TWENTY if t in held}
    res[d] = {'size_basis': day['size_basis'], 'rows': len(held), 'sized': n_sized, 'mismatch': bad, 'fn_rows': len(sz),
              'in_fn_not_in_file': sorted(set(sz) - set(held))[:20], 'n_in_fn_not_in_file': len(set(sz) - set(held)),
              'n20': len(s20), 'sample': {t: s20[t] for t in TWENTY[:6] if t in s20}}
out('overview_day', res)
out('JOB_VERDICT', 'done')
print('JOB_DONE', flush=True)
