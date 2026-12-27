"""EXEC-REFINE-23DEC D11 (UD518 A, the user 2026-12-23: "login > ada banyak tab > logout > login lagi > tab yang dibuka saat
sblm logout ilang semua"; "ya harusnya seperti ini"): the open tabs are kept on the account and come back at the next
sign-in, on any browser, in Chromium through the shell with a real edge-bff and its database (the harness of
tests/test_workspace_tabs_browser.py). The rules themselves are screener/tests/page/workspace-account.test.ts (the copy) and
terminal/tests/data/edge_session_phase1.test.ts (its writes). Here:
- a sign-out keeps the tabs of the window (their order, pins, tickers, the active one, a Terminal tab's own chart settings)
  and clears the browser (M473); the next sign-in shows them again on the active tab, the strip painted with them at once;
- another browser gets them too; two browsers signed in at once keep their own tabs, and the last one saved is the next
  sign-in's, also over a version conflict;
- another account on the same browser never sees them; a tab whose page it does not open is left out;
- a sign-out never waits for an account that does not answer.
Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built Terminal, Screener and Radar pages."""
import json
import time

import pytest

from e2e_people import CHROMIUM, PASSWORD, PINNED_ROOM, Live, browser_context, db, register, sign_in
from test_workspace_tabs_browser import needs_builds

KEY = 'edge-workspace-account'
TABS = '''() => [...document.querySelectorAll('.ws-tab')].map(n => (n.classList.contains('on') ? '>' : '') + n.title.split('\\n')[0])'''
# the tabs drawn at every frame the strip is painted in, so a first empty strip is seen (KNOWN SLOP KS-33)
RECORDER = '''(() => { const seen = window.__strips = []; const look = () => { const ws = document.querySelector('.edge-ws[data-ws="on"]');
  if (ws) { const s = [...ws.querySelectorAll('.ws-tab')].map(t => t.title.split('\\n')[0]).join(' | '); if (seen[seen.length - 1] !== s) seen.push(s) } requestAnimationFrame(look) };
  requestAnimationFrame(look) })()'''


@pytest.fixture
def beta(settings, store, monkeypatch):
    needs_builds()
    live = Live(settings, store, monkeypatch, multiuser=False)
    db(store, 'DELETE FROM edge_bff.user_preferences')
    yield live
    live.close()


def people(live, pw):
    browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live.terminal.browser_args())

    def person(path='/login', login='owner', password='local-test-password'):
        ctx = browser_context(browser)
        ctx.add_init_script(PINNED_ROOM)
        ctx.add_init_script(RECORDER)
        page = ctx.new_page()
        page.errors = []
        page.on('pageerror', lambda e: page.errors.append(str(e)))
        page.goto(live.origin + path)
        enter(page, login, password)
        return page
    return browser, person


def enter(page, login='owner', password='local-test-password'):
    page.locator('#auth-login').fill(login)
    page.locator('#auth-password').fill(password)
    page.get_by_role('button', name='Sign In', exact=True).click()
    page.wait_for_function('() => window.Edge && Edge.auth !== null')


def leave(page):
    page.locator('.side-account .avatar').click()
    page.get_by_role('menuitem', name='Sign out').click()
    page.wait_for_function("() => window.Edge && Edge.auth === null && location.pathname === '/login'", timeout=8000)


def open_ticker(page, ticker):
    page.keyboard.press('Alt+t')
    page.wait_for_selector('.ws-ntp input')
    page.locator('.ws-ntp input').fill(ticker)
    page.wait_for_function('q => (document.querySelector(".ws-row") || {}).innerText?.includes(q)', arg=ticker, timeout=15000)
    page.keyboard.press('Enter')
    page.wait_for_function('q => location.search === `?s=${q}`', arg=ticker)


def rail(page, tab, **kw):
    page.locator(f'.side-nav .nav-{tab}').click(**kw)
    page.wait_for_function('t => location.pathname === `/${t}`', arg=tab)
    page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab')


def kept(store):
    rows = db(store, 'SELECT value, version FROM edge_bff.user_preferences WHERE pref_key=%s', KEY)
    return (json.loads(rows[0]['value']), rows[0]['version']) if rows else (None, 0)


def wait_kept(store, right, seconds=12, page=None, puts=None):
    for _ in range(seconds * 10):
        value, _v = kept(store)
        if value and right(value):
            return value
        if page:
            page.wait_for_timeout(100)                                  # the browser's events are handed out meanwhile (what became of its writes)
        else:
            time.sleep(0.1)
    # red at its first try and green at its second in two runs of the CI (2026-12-24, ERRORS M1116), never here: what the browser holds
    # and what became of its writes say where the change stopped
    said = page and page.evaluate("""() => ({ held: localStorage.getItem('edge-workspace-account'), tabs: localStorage.getItem('edge-workspace-tabs'),
        base: localStorage.getItem('edge-prefs-base'), at: location.href })""")
    raise AssertionError(f'kept {kept(store)}; the browser holds {said}; its writes {puts}')


def test_the_tabs_come_back_at_the_next_sign_in(beta):
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser, person = people(beta, pw)
        try:
            page = person()
            rail(page, 'screener')
            rail(page, 'radar', modifiers=['Control'])
            open_ticker(page, 'TLKM')
            page.wait_for_selector('.ws-tab.on .ws-px', timeout=30000)
            page.locator('.ws-tab', has_text='Radar').click(button='right')
            page.get_by_role('menuitem', name='Pin').click()
            page.locator('.ws-tab', has_text='TLKM').click()
            tab = page.evaluate("document.querySelector('.ws-tab.on').dataset.id")
            # a Terminal tab's own charts 2-4, as its frame stores them (terminal/src/app/grid/coordinator.ts keep, cell.ts)
            frame = next(f for f in page.frames if 's=TLKM' in f.url)
            frame.evaluate('''tab => { const g = JSON.parse(localStorage.getItem('ml.grid') || '{}');
                localStorage.setItem('ml.grid', JSON.stringify({ ...g, tabs:{ ...(g.tabs || {}), [tab]:{ a:'2v', active:0, max:false, sync:{ symbol:false }, cells:{ 1:{ s:'BBRI' } }, at:Date.now() } } }));
                localStorage.setItem(`mc.${tab}.1.ml.tf`, 'W'); localStorage.setItem(`mc.${tab}.1.started`, '1') }''', tab)
            before = page.evaluate(TABS)
            assert before == ['Radar (pinned)', 'Screener', '>TLKM · Terminal'], before
            # signed out at once: the change of a moment ago (not saved yet) reaches the account before the browser is cleared
            leave(page)
            value, _ = kept(beta.store)
            assert [(t['page'], t['sym'], t['pinned']) for t in value['tabs']] == [('radar', None, True), ('screener', None, False), ('terminal', 'TLKM', False)]
            assert value['active'] == tab and value['on'] is True and 'recent' not in value and 'open' not in value
            assert value['set'][tab]['g']['a'] == '2v' and value['set'][tab]['c'] == {'1.ml.tf': 'W', '1.started': '1'}, value['set']
            # M473: nothing of the account stays in the browser
            left = page.evaluate("() => Object.keys(localStorage).filter(k => /^edge-workspace|^ml\\.grid|^mc\\./.test(k))")
            assert left == [], left

            page.evaluate('() => { window.__strips.length = 0 }')
            enter(page)
            page.wait_for_function("() => location.pathname + location.search === '/terminal?s=TLKM'")
            page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab.on')
            assert page.evaluate(TABS) == before
            page.wait_for_timeout(500)
            seen = page.evaluate('window.__strips')
            assert seen == [' | '.join(t.lstrip('>') for t in before)], f'the strip was painted with other tabs first: {seen}'
            # the Terminal of the tab opens as it was: its own arrangement and chart 2
            assert page.evaluate("t => JSON.parse(localStorage.getItem('ml.grid')).tabs[t].cells", tab) == {'1': {'s': 'BBRI'}}
            assert page.evaluate('t => localStorage.getItem(`mc.${t}.1.ml.tf`)', tab) == 'W'
            page.wait_for_function("() => [...document.querySelectorAll('.ws-frame.on')].some(f => /s=TLKM/.test(f.contentWindow.location.href))")

            # another browser of the same account: the same tabs; Recently opened is this browser's own
            other = person()
            other.wait_for_function("() => location.search === '?s=TLKM'")
            assert other.evaluate(TABS) == before
            assert other.evaluate("JSON.parse(localStorage.getItem('edge-workspace-tabs')).recent") == []

            # two browsers at once: a change in one never moves the other; the last one saved is the next sign-in's
            wrote = []
            other.on('requestfinished', lambda r: wrote.append((r.method, r.response().status)) if '/api/v1/preferences/' in r.url else None)
            other.on('requestfailed', lambda r: wrote.append((r.method, r.failure)) if '/api/v1/preferences/' in r.url else None)
            rail(other, 'screener')                                          # the active tab shows the Screener now
            wait_kept(beta.store, lambda v: [t['page'] for t in v['tabs']] == ['radar', 'screener', 'screener'], page=other, puts=wrote)
            assert page.evaluate(TABS) == before
            page.reload()
            page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab.on')
            assert page.evaluate(TABS) == before, 'a reload in one browser took the tabs of the other'
            # this browser changed last, over a version it has not read (409): its own state stands, in two writes
            puts = []
            page.on('response', lambda r: puts.append(r.status) if r.request.method == 'PUT' and KEY in r.url else None)
            other.locator('.ws-tab.pin').click()
            wait_kept(beta.store, lambda v: v['active'] == v['tabs'][0]['id'])
            open_ticker(page, 'BBCA')
            wait_kept(beta.store, lambda v: any(t.get('sym') == 'BBCA' for t in v['tabs']))
            page.wait_for_timeout(1500)
            assert puts[:2] == [409, 200] and puts.count(409) == 1, puts
            assert 'BBCA' not in ' '.join(other.evaluate(TABS))
            leave(other)                                                     # signs out last: its window's tabs are the account's
            third = person()
            third.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab.on')
            assert third.evaluate(TABS) == ['>Radar (pinned)', 'Screener', 'Screener']
            assert [e for p in (page, other, third) for e in p.errors if 'edge-' in e] == []
        finally:
            browser.close()


def test_a_sign_out_from_the_monitor_lands_there_and_never_waits_long(beta):
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser, person = people(beta, pw)
        try:
            page = person()
            rail(page, 'screener')
            page.locator('.side-nav .nav-monitor').click()
            page.wait_for_function("() => location.pathname === '/monitor'")
            leave(page)
            enter(page)
            page.wait_for_function("() => location.pathname === '/monitor'")   # as it was left: the Monitor, its tabs behind it
            rail(page, 'screener')
            assert page.evaluate(TABS) == ['>Screener']
            # the account does not answer: the sign-out still ends, and the browser is cleared
            page.route(f'**/api/v1/preferences/{KEY}', lambda route: None)
            rail(page, 'radar', modifiers=['Control'])
            t0 = time.time()
            leave(page)
            assert time.time() - t0 < 6
            assert page.evaluate("Object.keys(localStorage).filter(k => k.startsWith('edge-workspace'))") == []
        finally:
            browser.close()


def test_another_account_never_sees_the_tabs_and_a_closed_page_is_left_out(settings, store, monkeypatch):
    needs_builds()
    playwright = pytest.importorskip('playwright.sync_api')
    live = Live(settings, store, monkeypatch, workspace_tabs=True)
    try:
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live.terminal.browser_args())
            try:
                ctx = browser_context(browser)
                ctx.add_init_script(PINNED_ROOM)
                page = ctx.new_page()
                register(page, live, 'tabs_ana', 'tabs_ana@example.com')
                live.subscribe('tabs_ana', 'paid')
                page.evaluate('Edge.refresh()')
                page.wait_for_function("() => Edge.can('screener.view')")
                rail(page, 'screener', modifiers=['Control'])
                assert len(page.evaluate(TABS)) == 2
                leave(page)
                # another account on this browser: its own (none), and nothing of the first one's in the browser or the answer
                register(page, live, 'tabs_budi', 'tabs_budi@example.com')
                page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab')
                assert not any('Screener' in t for t in page.evaluate(TABS))
                assert page.evaluate(f"fetch('/api/v1/preferences').then(r => r.json()).then(d => d.preferences['{KEY}'] || null)") is None
                leave(page)
                # the first account again, its plan ended meanwhile: the Screener's tab is left out, the Terminal's is back
                live.subscribe('tabs_ana', 'free')
                sign_in(page, live, 'tabs_ana', PASSWORD)
                page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab.on')
                got = page.evaluate(TABS)
                assert len(got) == 1 and 'Terminal' in got[0] and got[0].startswith('>'), got
            finally:
                browser.close()
    finally:
        live.close()
