"""Still copies of the Overview and the Terminal with made-up figures, for build.py: copy into apps/edge-bff/tests as test_zz_snap.py, run `pytest -k test_snap` with EDGE_TEST_POSTGRES_URL and EDGE_TEST_CHROMIUM, then take it out again. OUT is the captures folder. The shell markup (real/*.html) is the body of /leaderboard as a visitor and as a free account, on a desktop and a phone, kept the same way."""
import inspect, json, pathlib, random
import example_docs, e2e_people
from test_3e_example_browser import *  # noqa
from test_3e_example_browser import site, chromium  # noqa
OUT = pathlib.Path('/tmp/claude-0/s/499767158357/scratchpad/pay/snap'); OUT.mkdir(exist_ok=True)
R = random.Random(7); WALK = {}
def walk(j, k):
    w = WALK.setdefault(j, [7000.0 if j < 2 else 1000.0 + 40 * j])
    while len(w) <= k: w.append(w[-1] * (1 + R.gauss(0.0004, 0.0075)))
    c, o = w[k], w[max(0, k - 1)]; return (round(o, 2), round(max(o, c) * 1.003, 2), round(min(o, c) * 0.997, 2), round(c, 2))
src = inspect.getsource(example_docs.overview_files).replace('(7000 + k + j, 7010 + k + j, 6990 + k + j, 7005 + k + j * 2)', 'walk(j, k)').replace('7000.0 + k) for k in range(60)', 'walk(0, len(OVERVIEW_DATES) - 1)[3] * (1 + 0.004 * (0.5 - abs(0.5 - ((k * 7) % 11) / 11)) + k * 0.00006)) for k in range(60)')
ns = {**vars(example_docs), 'walk': walk}; exec(src, ns); files_of = ns['overview_files']
def rows(days=400, start=1000.0):
    r = random.Random(int(start)); base = e2e_people_rows(days, start); p = start * .8; out = []
    for d in base:
        o = p * (1 + r.gauss(0, .003)); c = o * (1 + r.gauss(.0004, .012)); hi, lo = max(o, c) * (1 + abs(r.gauss(0, .004))), min(o, c) * (1 - abs(r.gauss(0, .004))); out.append([d[0], *(round(x / 5) * 5.0 for x in (o, hi, lo, c)), int(9e7 * (1 + abs(r.gauss(0, .6))))]); p = c
    return out
e2e_people_rows = e2e_people.price_rows
TAKE = r"""async () => { const d = document, css = (await Promise.all([...d.querySelectorAll('link[rel=stylesheet],style')].map(x => x.href ? fetch(x.href).then(r => r.text()) : x.textContent))).join('\n'); const live = [...d.querySelectorAll('canvas')], copy = d.documentElement.cloneNode(true); [...copy.querySelectorAll('canvas')].forEach((c, i) => { const im = d.createElement('img'), l = live[i]; let u = ''; try { u = l.width && l.height ? l.toDataURL('image/png') : '' } catch (e) {} im.setAttribute('src', u); im.setAttribute('style', (c.getAttribute('style') || '') + ';width:' + l.clientWidth + 'px;height:' + l.clientHeight + 'px'); im.className = c.className; c.replaceWith(im) });
  const inputs = [...d.querySelectorAll('input')]; [...copy.querySelectorAll('input')].forEach((c, i) => c.setAttribute('value', inputs[i].value));
  copy.querySelectorAll('script,link,style,noscript,iframe').forEach(x => x.remove()); return { html: copy.outerHTML, css, w: innerWidth, h: innerHeight, full: d.documentElement.scrollHeight } }"""
@pytest.mark.parametrize('w,h,tag', [(1440, 900, 'd'), (390, 844, 'p')])
def test_snap(site, chromium, monkeypatch, w, h, tag):
    monkeypatch.setattr(e2e_people, 'price_rows', rows)
    put(site.store, 'overview', files_of(), as_of=OVERVIEW_DAYS[-1])
    kw = dict(has_touch=True, is_mobile=True) if tag == 'p' else {}
    ctx = chromium.new_context(viewport={'width': w, 'height': h}, ignore_https_errors=True, **kw); ctx.route('https://fonts.*/*', lambda r: r.abort()); page = ctx.new_page()
    for path in ('overview', 'terminal'):
        page.goto(f'{site.origin}/{path}'); page.wait_for_timeout(3500)
        fr = [f for f in page.frames if f != page.main_frame][-1]
        if path == 'terminal':
            fr.locator('[aria-label="Collapse Flow Timeline"]').first.click(force=True); page.wait_for_timeout(900)
        page.screenshot(path=str(OUT / f'{path}_{tag}.png')); x = fr.evaluate(TAKE); (OUT / f'{path}_{tag}.json').write_text(json.dumps(x)); print(tag, path, len(x['html']), len(x['css']), x['w'], x['h'], x['full'])
