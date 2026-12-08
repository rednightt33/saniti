"""EXEC-BROKER-PNL P7: the Broker P&L page on the beta (edge-bff dev), signed in as the owner (credentials from Railway, in
memory only, never printed; the sign-in of verification/screener/live_candles_dev.py). Read-only.

1. The data through edge-bff: the index and the meta file; the stocks file of 3M; the Accumulation criteria; the aggregate
   of one behaviour and of a broker pick; one stock's window (BBCA); a 3-month Custom period (at most 63 sessions, UD127)
   and a longer one refused with custom_range_too_long.
2. Load: LOAD concurrent aggregate asks, each a different filter (no cache hit): the times, the statuses (a 429 is the
   queue's answer, CONTRACT.md 5).
3. The page inside the shell (/broker_pnl) at 1440 and 390 px: rows shown, the Accumulation buttons from the criteria, no
   sideways scroll, no console error or failed response; screenshots to OUT.

Usage: python3 verification/broker_pnl/beta_check.py OUT     (Railway CLI on PATH, Playwright's Chromium)
"""
import concurrent.futures as cf
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'screener'))
import live_candles_dev as L  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
LOAD = 20
fails, errs, bad = [], [], []


def ok(c, m):
    if not c:
        fails.append(m)
    print(('ok   ' if c else 'FAIL ') + m, flush=True)


class Args:
    base_url = None


for attempt in range(4):                                       # the CLI's variable list fails now and then
    try:
        base, login, password = L.credentials(Args)
        break
    except Exception:                                           # noqa: BLE001
        if attempt == 3:
            raise
        time.sleep(5)
L.SECRETS.update(x for x in (password,) if x)


def signed_in():
    edge = L.Edge(base)
    s, _, _, _ = edge.raw('POST', '/api/v1/auth/sign-in', {'login': login, 'password': password})
    if s != 200:
        raise SystemExit(f'sign-in failed ({s})')
    L.SECRETS.update(c.value for c in edge.jar if c.value)
    _, sess, _, _ = edge.raw('GET', '/api/v1/auth/session')
    edge.csrf = (sess or {}).get('csrf_token', '') if isinstance(sess, dict) else ''
    L.SECRETS.update(x for x in (edge.csrf,) if x)
    return edge


edge = signed_in()
api = lambda m, p, b=None: edge.call(m, p, b, retries=1)      # noqa: E731


def timed(m, p, b=None):
    t0 = time.time()
    s, doc, h = api(m, p, b)
    return s, doc, round((time.time() - t0) * 1000)


# ---- 1. the data ----------------------------------------------------------------------------------------------------
s, index, ms = timed('GET', '/api/v1/broker_pnl/index')
files = (index or {}).get('files', {})
ok(s == 200 and 'broker_pnl-meta' in files, f'index {s} ({ms} ms): {len(files)} files')
s, meta, ms = timed('GET', f"/api/v1/broker_pnl/file/broker_pnl-meta?sha={files['broker_pnl-meta']['sha256']}")
ok(s == 200 and meta.get('as_of'), f"meta {s} ({ms} ms): as_of {meta.get('as_of')}, "
   f"{len(meta.get('stocks', []))} stocks, {len(meta.get('sessions', []))} sessions")
# UD129: the price returns to the newest price date, and that date, are the returns file's (an older publication: the meta's)
if 'broker_pnl-returns' in files:
    s, ret, ms = timed('GET', f"/api/v1/broker_pnl/file/broker_pnl-returns?sha={files['broker_pnl-returns']['sha256']}")
    ok(s == 200 and ret.get('prices_through') and len(ret.get('rows', [])) > 0,
       f"returns {s} ({ms} ms): prices to {ret.get('prices_through')}, horizons {[h['key'] for h in ret.get('horizons', [])]}, "
       f"{len(ret.get('rows', []))} rows")
else:
    print('returns not published yet; prices', meta.get('prices_through'), flush=True)
periods = {p['key']: p for p in meta.get('periods', [])}
ok(set(periods) == {'20D', '1M', '3M', '6M', 'YTD'} and periods['3M']['sessions'] == 63, f"periods {[(k, p['from'], p['sessions']) for k, p in periods.items()]}")
print('basis', json.dumps({'rows': len((meta.get('basis') or {}).get('rows', []))}), 'notes', json.dumps(meta.get('notes')), flush=True)
e = files.get('broker_pnl-stocks-3m', {})
s, st, ms = timed('GET', f"/api/v1/broker_pnl/file/broker_pnl-stocks-3m?sha={e.get('sha256')}")
cols = (st or {}).get('columns', [])
rows = (st or {}).get('rows', [])
ok(s == 200 and rows, f"stocks-3m {s} ({ms} ms, {e.get('bytes')} bytes gzip): {len(rows)} rows")
if rows:
    bbca = [dict(zip(cols, r)) for r in rows if r[cols.index('ticker')] == 'BBCA' and r[cols.index('investor_key')] == 'all'
            and r[cols.index('show_key')] == 'all']
    ok(len(bbca) == 1, f"BBCA 3M all/all: n_uw {bbca[0].get('n_uw') if bbca else None}, n_pf {bbca[0].get('n_pf') if bbca else None}, "
       f"up_share {bbca[0].get('up_share') if bbca else None}, corr {bbca[0].get('corr') if bbca else None}")
s, cr, ms = timed('GET', '/api/v1/broker_pnl/criteria')
ok(s == 200 and [c['id'] for c in cr.get('criteria', [])] == ['net', 'weak', 'steady'], f"criteria {s} ({ms} ms): {[c['id'] for c in (cr or {}).get('criteria', [])]}")
s, ag, ms = timed('POST', '/api/v1/broker_pnl/aggregate', {'period': 'YTD', 'investor': 'all', 'show': 'all', 'brokers': [], 'behaviour': 'dipadd'})
ok(s == 200 and ag.get('rows'), f"aggregate YTD dipadd {s} ({ms} ms): {len((ag or {}).get('rows', []))} rows")
s, ag, ms = timed('POST', '/api/v1/broker_pnl/aggregate', {'period': '3M', 'investor': 'all', 'show': 'all', 'brokers': ['YP-D', 'CC-D', 'AK-F'], 'behaviour': 'all'})
ok(s == 200 and ag.get('rows'), f"aggregate 3M YP-D CC-D AK-F {s} ({ms} ms): {len((ag or {}).get('rows', []))} rows")
s, sb, ms = timed('GET', '/api/v1/broker_pnl/stock/BBCA')
ok(s == 200 and sb.get('site') == 'beta' and sb.get('from') == '2025-01-02', f"stock BBCA {s} ({ms} ms): from {sb.get('from')}, "
   f"{len(sb.get('price', {}).get('d', []))} prices, {len(sb.get('broker', {}).get('d', []))} broker rows")
ses = meta.get('sessions', [])
s, cu, ms = timed('POST', '/api/v1/broker_pnl_lab/custom', {'from': ses[-63], 'to': ses[-1]})
ok(s == 200 and cu.get('rows'), f"custom {ses[-63]}..{ses[-1]} (63 sessions) {s} ({ms} ms): {len((cu or {}).get('rows', []))} broker-sides")
s, cu2, ms = timed('POST', '/api/v1/broker_pnl_lab/custom', {'from': ses[-63], 'to': ses[-1]})
ok(s == 200, f'the same custom again {s} ({ms} ms, from the cache)')
s, lo, ms = timed('POST', '/api/v1/broker_pnl_lab/custom', {'from': ses[-64], 'to': ses[-1]})
# the refusal's code (since check C1207 FX-C, 2026-12-07, `reason` is the sentence for the person; ERRORS M627)
det = ((lo or {}).get('error') or {}).get('details', {})
reason = det.get('code') or det.get('reason')
ok(s == 400 and reason == 'custom_range_too_long', f'custom of 64 sessions {s} ({ms} ms): {reason}')

# ---- 2. load ----------------------------------------------------------------------------------------------------------
behaviours = ['dipadd', 'dipsell', 'rallyadd', 'rallysell']
asks = [{'period': p, 'investor': inv, 'show': 'all', 'brokers': [], 'behaviour': b}
        for p in ('20D', '1M', '3M', '6M', 'YTD') for b in behaviours for inv in ('all',)][:LOAD]


def one(body):
    t0 = time.time()
    s, doc, _ = edge.call('POST', '/api/v1/broker_pnl/aggregate', body, retries=0)
    return s, round((time.time() - t0) * 1000)


t0 = time.time()
with cf.ThreadPoolExecutor(LOAD) as pool:
    got = list(pool.map(one, asks))
wall = round((time.time() - t0) * 1000)
times = sorted(t for s, t in got if s == 200)
statuses = {}
for s, _ in got:
    statuses[s] = statuses.get(s, 0) + 1
print('load', json.dumps({'asks': len(asks), 'wall_ms': wall, 'statuses': statuses,
                          'ms_200': {'min': times[0] if times else None, 'median': times[len(times) // 2] if times else None,
                                     'max': times[-1] if times else None}}), flush=True)
ok(statuses.get(200, 0) + statuses.get(429, 0) == len(asks) and statuses.get(200, 0) >= 1,
   f'load: {len(asks)} different asks at once, {statuses} in {wall} ms (a 429 is the queue answering, retried by the page)')

# ---- 3. the page ------------------------------------------------------------------------------------------------------
PAGE_JS = """() => ({ rows: document.querySelectorAll('#mt tbody tr[data-t]').length,
  acc: [...document.querySelectorAll('.seg[data-f="acc"] button')].map(b => b.textContent),
  overflow: document.documentElement.scrollWidth - innerWidth })"""


def page_check(br, width, mobile):
    ctx = br.new_context(viewport={'width': width, 'height': 900 if not mobile else 844}, device_scale_factor=1,
                         is_mobile=mobile, has_touch=mobile)
    p = ctx.new_page()
    p.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in m.text else None)
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.on('response', lambda r: bad.append(f'{r.status} {r.url.split("?")[0].replace(base, "")}') if r.status >= 400 else None)
    p.goto(base + '/monitor', wait_until='domcontentloaded')
    p.locator('#auth-login').fill(login)
    p.locator('#auth-password').fill(password)
    p.get_by_role('button', name='Sign In', exact=True).click()
    p.wait_for_timeout(2500)
    signed = len(errs), len(bad)
    t0 = time.time()
    p.goto(base + '/broker_pnl', wait_until='domcontentloaded')
    p.wait_for_timeout(800)
    f = next(x for x in p.frames if '/broker_pnl-app/' in x.url)
    f.locator('#mt tbody tr[data-t]').first.wait_for(timeout=60000)
    shown_ms = round((time.time() - t0) * 1000)
    tag = f'{width}px'
    # the selected stock's cards read its window (the Terminal's bundle): they fill once it answers
    t1 = time.time()
    try:
        f.wait_for_function("() => !document.body.innerText.includes(\"Reading this stock's brokers\")", timeout=45000)
        ok(True, f'{tag}: the selected stock\'s cards filled after {round((time.time() - t1) * 1000)} ms')
    except Exception:                                                     # noqa: BLE001
        ok(False, f'{tag}: the selected stock\'s cards still read after 45 s')
    p.wait_for_timeout(800)
    v = f.evaluate(PAGE_JS)
    ok(v['rows'] > 0, f'{tag}: {v["rows"]} rows shown, first after {shown_ms} ms')
    ok(v['acc'][:4] == ['Any', 'Net buy ≥ 6%', 'Bought on weakness', 'Steady buying'], f"{tag}: Accumulation {v['acc']}")
    ok(v['overflow'] <= 0, f'{tag}: no sideways scroll ({v["overflow"]})')
    p.screenshot(path=str(OUT / f'broker_pnl_{width}.png'))
    new_bad = [b for b in bad[signed[1]:] if '/logo' not in b]
    ok(len(errs) == signed[0] and not new_bad, f'{tag}: no console error or failed response {new_bad + errs[signed[0]:]}')
    ctx.close()


with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path='/opt/pw-browsers/chromium', args=['--no-sandbox'])
    try:
        page_check(br, 1440, False)
        page_check(br, 390, True)
    finally:
        br.close()
del password
print(json.dumps({'checks_failed': len(fails), 'failed': fails}), flush=True)
sys.exit(1 if fails else 0)
