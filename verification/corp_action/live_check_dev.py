"""EXEC-CORP-ACTION F6: the Corporate Actions page on the beta (edge-bff dev), signed in as the owner (credentials from
Railway, in memory only, never printed; the sign-in of verification/screener/live_candles_dev.py). Read-only.

1. The file through edge-bff: /api/v1/corp_actions/index -> the file by its sha256; its shape (columns of equal length,
   statuses, closes, loaded_round, left_out) and known figures (BBCA's dividend of 8 Apr 2021: yield 1.38 % on the
   traded 31,250, ERRORS M583; no placeholder date; no code outside the list that is not a share code).
2. The page at 1440 and 390 px inside the shell (/corp_actions): rows shown, the Remarks and Status heads within the
   table's visible box (ca-check1 V-1), no sideways scroll, no console error or failed response on the page; screenshots
   to OUT.
Usage: python3 verification/corp_action/live_check_dev.py OUT     (Railway CLI on PATH, Playwright's Chromium)
"""
import json
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'screener'))
import live_candles_dev as L  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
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
edge = L.Edge(base)
s, _, _, _ = edge.raw('POST', '/api/v1/auth/sign-in', {'login': login, 'password': password})
if s != 200:
    raise SystemExit(f'sign-in failed ({s})')
L.SECRETS.update(c.value for c in edge.jar if c.value)
api = lambda m, p, b=None: edge.call(m, p, b, retries=1)      # noqa: E731

# ---- 1. the file ------------------------------------------------------------------------------------------------------
t0 = time.time()
s, index, _ = api('GET', '/api/v1/corp_actions/index')
ok(s == 200 and 'corp_actions-events' in (index or {}).get('files', {}), f'index {s} ({round((time.time() - t0) * 1000)} ms)')
entry = index['files']['corp_actions-events']
t0 = time.time()
s, doc, _ = api('GET', f"/api/v1/corp_actions/file/corp_actions-events?sha={entry['sha256']}")
ok(s == 200 and isinstance(doc, dict), f"file {s} ({round((time.time() - t0) * 1000)} ms, {entry.get('rows')} rows, {entry.get('bytes')} bytes)")
cols = doc['columns']
n = len(doc['t'])
ok(all(len(doc[c]) == n for c in cols), f'{len(cols)} columns of {n} rows')
ok(isinstance(doc.get('closes'), dict) and len(doc['closes']) > 500, f"closes for {len(doc.get('closes') or {})} stocks")
ok(bool((doc.get('loaded_round') or {}).get('finished')), f"loaded_round {doc.get('loaded_round')}")
ok(all(not re.fullmatch(r'[A-Z]{4}', t) or t[0] == 'X' for t in doc.get('left_out', [])), f"left_out {doc.get('left_out')}")
ok(all(re.fullmatch(r'[A-Z]{4}', t) for t in doc['outside']), f"outside: {len(doc['outside'])} share codes")
dates = [v for c in ('cum', 'ex', 'rec', 'pay', 'st', 'en') for v in doc[c] if v]
ok(all('1977-08-10' <= v <= '2100-12-31' for v in dates), f'{len(dates)} term dates, none a placeholder')
rows = [dict(zip(cols, vals)) for vals in zip(*(doc[c] for c in cols))]
bbca = [r for r in rows if r['t'] == 'BBCA' and r['type'] == 'DIVIDEND' and r['ex'] == '2021-04-08']
ok(len(bbca) == 1 and bbca[0]['day_s'] == 'ok' and round(bbca[0]['day_v'], 2) == 1.38 and round(bbca[0]['day_c']) == 31250,
   f"BBCA 2021-04-08 dividend: {[(r['day_c'], r['day_v'], r['day_s']) for r in bbca]}")
ok(all(r['day_v'] is None for r in rows if r['day_s'] not in (None, 'ok')), 'no hidden figure carries a value')
print('statuses', json.dumps(doc['statuses']), flush=True)

# ---- 2. the page ------------------------------------------------------------------------------------------------------
PAGE_JS = """() => { const wrap = document.querySelector('#wrap') || document.querySelector('.tbl-wrap');
  const box = wrap ? wrap.getBoundingClientRect() : null;
  const head = t => { const th = [...document.querySelectorAll('#tb th')].find(h => h.textContent.trim().startsWith(t));
                      return th ? th.getBoundingClientRect().right : null };
  return { rows: document.querySelectorAll('#tbody tr[data-tk], .card[data-tk]').length, boxRight: box ? box.right : null,
           remarks: head('Remarks'), status: head('Status'), phone: innerWidth <= 760,
           overflow: document.documentElement.scrollWidth - innerWidth } }"""


def page_check(br, width, mobile):
    ctx = br.new_context(viewport={'width': width, 'height': 900 if not mobile else 844}, device_scale_factor=2,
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
    p.goto(base + '/corp_actions', wait_until='domcontentloaded')
    p.wait_for_timeout(800)
    f = next(x for x in p.frames if '/corp_actions-app/' in x.url)
    f.locator('#tbody tr[data-tk]').first.wait_for(timeout=60000)
    shown_ms = round((time.time() - t0) * 1000)
    p.wait_for_timeout(600)
    v = f.evaluate(PAGE_JS)
    tag = f'{width}px'
    ok(v['rows'] > 0, f'{tag}: {v["rows"]} rows shown, first after {shown_ms} ms')
    if not v['phone']:
        ok(v['remarks'] is not None and v['status'] is not None and v['status'] <= v['boxRight'] + 1,
           f"{tag}: Remarks and Status heads inside the table box (status right {v['status']}, box right {v['boxRight']})")
    ok(v['overflow'] <= 0, f'{tag}: no sideways scroll ({v["overflow"]})')
    p.screenshot(path=str(OUT / f'corp_actions_{width}.png'))
    new_bad = [b for b in bad[signed[1]:] if '/logo' not in b]       # a stock without a logo answers 404 (the monogram)
    ok(len(errs) == signed[0] and not new_bad, f'{tag}: no console error or failed response {new_bad + errs[signed[0]:]}')
    ctx.close()


with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path='/opt/pw-browsers/chromium', args=['--no-sandbox'])
    try:
        page_check(br, 1440, False)
        page_check(br, 1280, False)
        page_check(br, 390, True)
    finally:
        br.close()
del password
print(json.dumps({'checks_failed': len(fails), 'failed': fails}), flush=True)
sys.exit(1 if fails else 0)
