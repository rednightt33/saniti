"""WORKSPACE-TABS (EXEC.md EXEC-WORKSPACE-TABS; the user's decisions of 2026-12-10 and the go "ok, mulai bangun tab, cache
logo ikut dikerjakan - bangun dulu di branch"): the shell's tabs in Chromium on the beta's configuration (the switch off,
the admin alone; auth/config answers workspace_tabs on the beta only, app/auth_flows.py WORKSPACE_TABS_SITES).

edge-bff runs on a real local server with the fakes of tests/e2e_people.py (terminal-api's routes, the bucket over TLS,
the Screener and Backtest workers) and the built pages. What the user decided is checked through the page, not the
model alone (that is screener/tests/page/workspace-tabs.test.ts):
- a rail click shows its page in the active tab, Ctrl+click opens a new tab, and a kept page is not loaded again;
- the new tab's search finds a ticker in the published ticker list and opens the Terminal on it (the address names it);
- two Terminal tabs keep their own tickers: a choice in one tab's own search moves that tab only (decision 2);
- every open tab keeps its page (decision 4 as changed by UD202): with five pages open the one used longest ago is the
  same element and is not loaded again; at MAX_TABS the + button refuses with its message (decision 1); Alt+W closes;
- a reload restores the tabs and loads only the active page;
- on a phone there are no tabs (decision 7).
Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built Terminal, Screener and Radar pages."""
import json
import re

import pytest

from e2e_people import PINNED_ROOM, Live, ROOT, browser_context

MAX_TABS = 8                       # shared/workspace-tabs.ts; read from the module below so a change is seen here
WS = (ROOT / 'shared' / 'workspace-tabs.ts').read_text()
LABELS = (ROOT / 'static' / 'edge-labels.js').read_text()


def constant(name):
    return int(re.search(rf'export const {name} = (\d+);', WS).group(1))


def needs_builds():
    """the folders the server serves the frames from (conftest built_pages points them at the local builds first)"""
    from app import main
    for page in ('TERMINAL', 'SCREENER', 'RADAR'):
        if not (getattr(main, f'{page}_APP') / 'index.html').is_file():
            pytest.skip(f'the {page.lower()} page is not built (npm run build in {page.lower()}/)')


@pytest.fixture
def beta(settings, store, monkeypatch):
    needs_builds()
    live = Live(settings, store, monkeypatch, multiuser=False)
    yield live
    live.close()


def test_the_module_constants_are_the_ones_this_test_reads():
    assert constant('MAX_TABS') == MAX_TABS
    # UD202 (the user 2026-12-11, "Kita go with option A"): every open tab keeps its page
    assert 'export const KEPT_LOADED = MAX_TABS;' in WS
    assert '"{n} tabs are open. Close one to open another."' in LABELS


def test_workspace_tabs_on_the_beta_in_the_browser(beta):
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=beta_chromium(), headless=True, args=beta.terminal.browser_args())
        try:
            ctx = browser_context(browser)
            ctx.add_init_script(PINNED_ROOM)    # RF30: this test works the rail and the strip on the Terminal; the room has its own
            page = ctx.new_page()
            errors, loads = [], []
            page.on('pageerror', lambda e: errors.append(str(e) + ' ' + (e.stack or '')[:600]))
            page.on('framenavigated', lambda f: loads.append(f.url) if f != page.main_frame else None)
            logo_asks = []                                  # the shell's own requests of a logo image (not the pages')
            page.on('request', lambda r: logo_asks.append(r.url) if '/api/terminal/v1/logo/' in r.url and r.frame == page.main_frame else None)

            def tabs():
                return page.eval_on_selector_all('.ws-tab', 'ns => ns.map(n => (n.classList.contains("on") ? ">" : "") + n.title.split("\\n")[0])')

            def frames():
                return page.eval_on_selector_all('.ws-frame', 'ns => ns.map(n => (n.classList.contains("on") ? ">" : "") + new URL(n.src).pathname + new URL(n.src).search)')

            def where():
                return page.evaluate('location.pathname + location.search')

            def frame(pattern, seconds=30):
                page.wait_for_function('rx => [...document.querySelectorAll(".ws-frame")].some(f => new RegExp(rx).test(f.src))',
                                       arg=pattern, timeout=seconds * 1000)
                for _ in range(seconds * 10):
                    f = next((f for f in page.frames if re.search(pattern, f.url)), None)
                    if f:
                        return f
                    page.wait_for_timeout(100)
                raise AssertionError(f'no frame {pattern}')

            def strip_on():
                page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab', timeout=20000)

            def new_tab(query):
                page.keyboard.press('Alt+t')
                page.wait_for_selector('.ws-ntp input')
                # the shell focuses the search in the next animation frame (workspace-tabs.ts drawNew): wait for it, a frame
                # or two, rather than read the focus in the same task as the field's creation (a race under load)
                page.wait_for_function('() => document.activeElement && document.activeElement.matches(".ws-ntp input")', timeout=2000)
                page.keyboard.type(query)
                page.wait_for_function('q => (document.querySelector(".ws-row") || {}).innerText?.includes(q)', arg=query.upper(),
                                       timeout=15000)
                page.keyboard.press('Enter')

            page.goto(beta.origin + '/monitor')
            page.locator('#auth-login').fill('owner')
            page.locator('#auth-password').fill('local-test-password')
            page.get_by_role('button', name='Sign In', exact=True).click()
            page.wait_for_function("() => window.Edge && Edge.auth !== null")
            assert page.locator('.edge-ws[data-ws="on"]').count() == 0                          # the Monitor is outside

            # the rail opens the Terminal in the one tab; the Terminal names its ticker to the tab (app/tab.ts tellTab)
            page.locator('.side-nav .nav-terminal').click()
            strip_on()
            frame(r'/terminal-app/\?in=edge')
            page.wait_for_function('() => /·/.test(document.querySelector(".ws-tab.on").title)', timeout=30000)
            assert len(tabs()) == 1
            # the user 2026-12-11: a Terminal tab with a ticker shows the issuer's logo in place of the page icon. The test
            # API publishes no logo (404) and no list: the image is asked once, by its route alone, and the tab keeps the
            # Terminal icon; no logo list is read for it (PAGE_PERFORMANCE.md rule 7)
            sym = page.evaluate('document.querySelector(".ws-tab.on").title.split(" ")[0]')
            page.wait_for_function('() => !document.querySelector(".ws-tab.on .ws-tab-logo") && !!document.querySelector(".ws-tab.on .ws-ic svg")',
                                   timeout=10000)
            assert [u.split('/api/terminal/v1/logo/')[1] for u in logo_asks] == [sym], logo_asks

            # a rail click shows its page in the active tab; Ctrl+click opens a new tab
            page.locator('.side-nav .nav-screener').click()
            page.wait_for_function("() => location.pathname === '/screener'")
            assert tabs() == ['>Screener']
            frame(r'/screener-app/')
            page.locator('.side-nav .nav-radar').click(modifiers=['Control'])
            page.wait_for_function("() => location.pathname === '/radar'")
            assert tabs() == ['Screener', '>Radar']
            assert page.locator('.ws-tab .ws-tab-logo').count() == 0                         # other pages keep their icon
            assert page.locator('.ws-tab .ws-ic svg').count() == 2
            frame(r'/radar-app/')
            screener_loads = sum('/screener-app/' in u for u in loads)
            page.evaluate('() => { document.querySelector(\'.ws-frame[src*="/screener-app/"]\').dataset.kept = "1" }')
            # PAGE_PERFORMANCE.md: a switch to a kept tab is a view change (≤ 100 ms to the next painted frame; 18-32 ms
            # measured on the beta's data, 2026-12-10), and the page is the same element, not loaded again
            ms = page.evaluate('''() => new Promise(done => { const t0 = performance.now(); document.querySelectorAll('.ws-tab')[0].click();
                requestAnimationFrame(() => requestAnimationFrame(() => done(performance.now() - t0))) })''')
            page.wait_for_function("() => location.pathname === '/screener'")
            page.wait_for_timeout(300)
            assert ms <= 100, f'a switch to a kept tab took {ms:.0f} ms (budget 100 ms)'
            assert page.locator('.ws-frame.on[data-kept="1"]').count() == 1
            assert sum('/screener-app/' in u for u in loads) == screener_loads, 'the kept Screener page was loaded again'

            # the new tab's search: a ticker of the published list opens the Terminal on it, the address names it
            new_tab('tlkm')
            page.wait_for_function("() => location.pathname + location.search === '/terminal?s=TLKM'")
            assert tabs()[-1] == '>TLKM · Terminal'
            tlkm = frame(r'/terminal-app/\?in=edge&s=TLKM')
            # ERRORS M1109: the Terminal hides the left menu, so the room is wider; a hidden page keeps the width it was shown at
            # (it laid its tables out again at every click to and from the Terminal), the shown one takes the room there is
            held = page.eval_on_selector_all('.ws-frame', 'ns => ns.map(n => [n.classList.contains("on"), n.style.width, n.offsetWidth, n.parentElement.clientWidth])')
            assert len(held) == 3 and all(w == '' and px == room if on else w.endswith('px') and abs(float(w[:-2]) - px) < 1 for on, w, px, room in held), held
            page.set_viewport_size({'width': 1300, 'height': 900}); page.wait_for_timeout(200)
            held = page.eval_on_selector_all('.ws-frame', 'ns => ns.map(n => [n.classList.contains("on"), n.offsetWidth, n.parentElement.clientWidth])')
            assert [px == room for on, px, room in held] == [on for on, _, _ in held], held           # only the shown page is laid out again
            page.set_viewport_size({'width': 1440, 'height': 900})
            # UD194 (shape C6; UI-ENHANCE-BATCH item 11 "Option A"): the Terminal sends its last two daily closes with the
            # ticker; the tab shows the ticker above its price on the left and the arrow with the % in its own column on the
            # right, in the middle of the tab's height; its hover the figures with their dates
            page.wait_for_selector('.ws-tab.on .ws-st .ws-px', timeout=30000)
            quote = page.evaluate('''() => { const t = document.querySelector('.ws-tab.on'), two = t.querySelector('.ws-two'), st = t.querySelector('.ws-st'), ch = t.querySelector('.ws-ch');
                const r = two.getBoundingClientRect(), s = st.getBoundingClientRect(), c = ch.getBoundingClientRect(), tb = t.getBoundingClientRect();
                return { l1:st.querySelector('b').innerText, px:t.querySelector('.ws-px').innerText, ch:ch.innerText,
                  dir:ch.className, title:t.title, dim:t.classList.contains('dim'), stale:!!t.querySelector('.ws-stale'),
                  pxLeft:t.querySelector('.ws-px').getBoundingClientRect().left - s.left, chRight:r.right - c.right,
                  chMid:Math.abs((c.top + c.bottom) / 2 - (tb.top + tb.bottom) / 2),
                  cut:two.scrollWidth > two.clientWidth + 0.5, strip:document.querySelector('.ws-strip').getBoundingClientRect().height } }''')
            assert quote['l1'] == 'TLKM' and re.fullmatch(r'[\d,]+(\.\d\d)?', quote['px']), quote
            assert re.fullmatch(r'[▲▼–] \d+\.\d\d%', quote['ch']) and re.search(r'\b(up|down|flat)\b', quote['dir']), quote
            assert abs(quote['pxLeft']) <= 1 and abs(quote['chRight']) <= 1 and quote['chMid'] <= 1.5 and not quote['cut'], quote
            assert re.search(r'\nClose [\d,.]+ · \w{3} \d{1,2} \w{3} \d{4}\n.+ vs [\d,.]+ · ', quote['title']), quote
            assert not quote['dim'] and not quote['stale'] and quote['strip'] == 48, quote
            saved_q = json.loads(page.evaluate("localStorage.getItem('edge-workspace-tabs')"))
            assert any(t.get('sym') == 'TLKM' and t.get('q', {}).get('c') for t in saved_q['tabs']), saved_q

            # a second Terminal tab; its own search moves that tab only (decision 2)
            new_tab('bbri')
            page.wait_for_function("() => location.search === '?s=BBRI'")
            bbri = frame(r'/terminal-app/\?in=edge&s=BBRI')
            for _ in range(60):                     # the search answers once the Terminal's data is drawn (main.ts start)
                if bbri.locator('#symSearch').count():
                    bbri.click('#symSearch')
                    if bbri.locator('.gp-searchbar input').count():
                        break
                page.wait_for_timeout(500)
            bbri.wait_for_selector('.gp-searchbar input', timeout=1000)
            bbri.type('.gp-searchbar input', 'BBCA')
            bbri.wait_for_function("() => (document.querySelector('#gp-results') || {}).innerText?.includes('BBCA')", timeout=10000)
            bbri.press('.gp-searchbar input', 'Enter')
            page.wait_for_function("() => [...document.querySelectorAll('.ws-tab')].some(t => t.title.split('\\n')[0] === 'BBCA · Terminal')", timeout=30000)
            assert 'TLKM · Terminal' in tabs() and not any('BBRI' in t for t in tabs())
            assert re.search(r'[?&]s=TLKM\b', tlkm.url)

            # UD202 (decision 4 changed, the user 2026-12-11: "Kita go with option A"): every open tab keeps its page. A
            # fifth page opens (Ctrl+click on the rail); the Screener, the tab used longest ago, is still the same element
            # and is not loaded again (with four kept it rested and loaded again on its click)
            page.locator('.side-nav .nav-terminal').click(modifiers=['Control'])
            page.wait_for_function('n => document.querySelectorAll(".ws-frame").length === n', arg=5, timeout=30000)
            screener_loads = sum('/screener-app/' in u for u in loads)
            page.locator('.ws-tab').nth(0).click()
            page.wait_for_function("() => location.pathname === '/screener'")
            page.wait_for_timeout(300)
            assert page.locator('.ws-frame.on[data-kept="1"]').count() == 1, 'the Screener tab used longest ago lost its page'
            assert sum('/screener-app/' in u for u in loads) == screener_loads, 'the kept Screener page was loaded again'
            assert len(frames()) == 5

            # decision 1: at MAX_TABS the + button refuses with its message
            while len(tabs()) < MAX_TABS:
                page.locator('.ws-add').click()
            assert page.get_attribute('.ws-add', 'aria-disabled') == 'true'
            page.locator('.ws-add').click(force=True)
            page.wait_for_selector('.ws-toast')
            assert page.inner_text('.ws-toast') == f'{MAX_TABS} tabs are open. Close one to open another.'
            assert len(tabs()) == MAX_TABS

            # EXEC-TERMINAL-REFINE R8 (the user 2026-12-15: logos in Recently opened, "jangan sampai sangat lambat"): a
            # Terminal entry shows its issuer's logo only at a version of the logo list this browser already holds; the test
            # API publishes no list, so the Terminal entries keep the Terminal icon, in the 16 px box every chip has, and
            # ask no image (the list is never read for an icon, PAGE_PERFORMANCE.md rule 7)
            chips = page.evaluate('''() => [...document.querySelectorAll('.ws-ntp .ws-rc')].map(b => { const ic = b.querySelector('.ws-ic').getBoundingClientRect();
                return { t:b.innerText, img:!!b.querySelector('img'), svg:!!b.querySelector('.ws-ic svg'), ic:[ic.width, ic.height], h:b.getBoundingClientRect().height } })''')
            assert any('Terminal' in c['t'] for c in chips), chips
            assert all(not c['img'] and c['svg'] and c['ic'] == [16, 16] and c['h'] == 30 for c in chips), chips
            assert not [u for u in logo_asks if '?v=' in u], logo_asks

            # Alt+W closes the active tab (a new tab, no page): the five pages stay loaded
            page.keyboard.press('Alt+w')
            page.wait_for_function('n => document.querySelectorAll(".ws-tab").length === n', arg=MAX_TABS - 1)
            assert len(frames()) == 5

            # a logo image that failed is not asked again by the strip's redraws on this page
            assert len(logo_asks) == len(set(logo_asks)), logo_asks

            # a reload restores the tabs and loads only the active page
            page.locator('.ws-tab', has_text='TLKM').click()
            page.wait_for_function("() => location.search === '?s=TLKM'")
            before = tabs()
            loads.clear()
            page.reload()
            strip_on()
            frame(r'/terminal-app/\?in=edge&s=TLKM')
            page.wait_for_timeout(1500)
            assert tabs() == before
            assert frames() == ['>/terminal-app/?in=edge&s=TLKM']
            # UD194: a Terminal tab not opened since the reload shows its remembered figures in grey with a refresh mark;
            # the open one is fresh again once its Terminal has sent its figures
            page.wait_for_function("() => !document.querySelector('.ws-tab.on').classList.contains('dim')", timeout=30000)
            rest = page.evaluate('''() => [...document.querySelectorAll('.ws-tab:not(.on)')].filter(t => t.querySelector('.ws-px'))
                .map(t => ({ dim:t.classList.contains('dim'), stale:!!t.querySelector('.ws-stale'), grey:getComputedStyle(t.querySelector('.ws-ch')).color,
                  ink:getComputedStyle(document.querySelector('.ws-tab.on .ws-px')).color, note:/Remembered from your last visit/.test(t.title) }))''')
            assert rest and all(r['dim'] and r['stale'] and r['note'] and r['grey'] != r['ink'] for r in rest), rest
            assert not page.evaluate("!!document.querySelector('.ws-tab.on .ws-stale')")
            assert not [u for u in loads if '-app/' in u and 's=TLKM' not in u], loads
            saved = json.loads(page.evaluate("localStorage.getItem('edge-workspace-tabs')"))
            assert len(saved['tabs']) == MAX_TABS - 1
            # errors of the code this change touched: the shell's scripts and the Terminal (a page's own errors on the
            # fakes' rows are its own suite's; the Screener's preview on FakeScreenerWorker throws with the tabs off too)
            assert [e for e in errors if re.search(r'/edge-[a-z-]+\.js|/terminal-app/', e)] == []
            # ERRORS M648, UD192 A (the user 2026-12-11: "A ya"): a tab opened after the reload shows the loading ring at once,
            # in the same task as the click (never a blank page), until its page has painted; then the tab is fresh again
            ring = page.evaluate('''() => { [...document.querySelectorAll('.ws-tab')].find(t => /^BBCA /.test(t.title)).click();
                const b = document.querySelector('.ws-load'); return { shown:!b.hidden, text:b.innerText, size:getComputedStyle(b.querySelector('.ws-spin')).width } }''')
            assert ring == {'shown': True, 'text': 'Loading BBCA', 'size': '22px'}, ring
            frame(r'/terminal-app/\?in=edge&s=BBCA')
            page.wait_for_selector('.ws-load', state='hidden', timeout=30000)
            page.wait_for_function("() => { const t = document.querySelector('.ws-tab.on'); return /^BBCA /.test(t.title) && !t.classList.contains('dim') }", timeout=30000)
            # a Refresh of the tab shows the ring again until the page is back
            page.evaluate("() => document.querySelector('.ws-frame.on').contentWindow.location.reload()")
            page.wait_for_selector('.ws-load:not([hidden])', timeout=5000)
            page.wait_for_selector('.ws-load', state='hidden', timeout=30000)

            # decision 7: a phone has no tabs (the same browser's tabs stay stored, the page is the shell's own)
            phone = browser.new_context(viewport={'width': 390, 'height': 844}, ignore_https_errors=True,
                                        storage_state=ctx.storage_state())
            phone.route('https://fonts.*/*', lambda route: route.abort())
            p2 = phone.new_page()
            p2.goto(beta.origin + '/screener')
            p2.wait_for_function("() => window.Edge && Edge.auth !== null")
            p2.wait_for_timeout(800)
            assert p2.locator('.ws-tab').count() == 0 or not p2.locator('.edge-ws').is_visible()
            assert p2.locator('iframe.terminal-frame').count() == 1
            phone.close()
        finally:
            browser.close()


def beta_chromium():
    from e2e_people import CHROMIUM
    return CHROMIUM
