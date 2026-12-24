"""ERRORS M1084 (the user 2026-12-24, two screenshots: "baru pertama kali dibuka kalau terminal jadi seperti di SS, harus klik
watchlist/ sector analysis etc baru terbuka"): EDGE opened at an address that is no page of its own by an account that is
signed in (the site's address, /login after a reload or by Back) shows the page it was
on, whole: the address, the menu's mark, the tab and the page say the same.

Which addresses those are is the shell's (every route with auth:false); the test takes the ones a person comes to. A real edge-bff with its database, the shell and the built pages in Chromium (the harness of
tests/test_account_tabs_browser.py). Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built pages."""
import pytest

from test_account_tabs_browser import TABS, beta, enter, leave, open_ticker, people, rail, wait_kept  # noqa: F401 (beta: a fixture)

sync_playwright = pytest.importorskip('playwright.sync_api').sync_playwright

# what the person sees: the page in the middle, the tab marked, the menu's mark, the address, the browser tab's title
SEEN = '''() => {
  const ws = document.querySelector('.edge-ws'), on = ws?.getAttribute('data-ws') === 'on', f = on && ws.querySelector('.ws-frame.on'), r = f && f.getBoundingClientRect();
  const page = f && getComputedStyle(f).visibility === 'visible' && r.width > 300 && r.height > 300 ? new URL(f.src).pathname.split('/')[1].replace(/-app$/, '') : null;
  const tab = on && [...ws.querySelectorAll('.ws-tab.on')].map(t => t.title.split('\\n')[0])[0] || null;
  return { at: location.pathname + location.search, page, tab, main: (document.querySelector('#root main')?.innerText || '').trim().length > 0, signIn: !!document.querySelector('#auth-login'), title: document.title } }'''


def seen(page, at):
    """the page at rest at address `at`; waits for it, and answers what is seen either way"""
    try:
        page.wait_for_function('q => location.pathname + location.search === q', arg=at, timeout=6000)
        page.wait_for_function("() => document.querySelector('.edge-ws[data-ws=on] .ws-frame.on') || document.querySelector('#root main')?.innerText.trim()", timeout=6000)
    except Exception:                                        # noqa: BLE001 (the assertion says what is there instead)
        pass
    return page.evaluate(SEEN)


@pytest.fixture
def opened(beta):
    """the owner signed in, with the tabs Terminal BBRI, Screener and Terminal BBCA, on the last"""
    with sync_playwright() as pw:
        (browser, person), strange = people(beta, pw), []
        page = person()
        page.on('pageerror', lambda e: strange.append(e.stack or str(e)) if '/screener-app/' not in (e.stack or '') else None)   # its preview has no bars here
        page.wait_for_function('() => location.pathname !== "/login"')
        page.goto(beta.origin + '/terminal?s=BBRI')
        rail(page, 'screener', modifiers=['Control'])
        page.wait_for_function('() => location.pathname === "/screener"')
        open_ticker(page, 'BBCA')
        wait_kept(beta.store, lambda a: len(a['tabs']) == 3)
        yield page, beta, person
        assert strange == []
        browser.close()


@pytest.mark.parametrize('address', ['/', '/login', '/register', '/forgot'])
def test_an_address_without_a_page_opens_the_last_one(opened, address):
    page, live, _ = opened
    tabs = page.evaluate(TABS)
    page.goto(live.origin + address)
    now = seen(page, '/terminal?s=BBCA')
    assert (now['at'], now['page'], now['tab'], now['signIn']) == ('/terminal?s=BBCA', 'terminal', 'BBCA · Terminal', False), now
    assert 'Sign In' not in now['title'], now
    assert page.evaluate(TABS) == tabs                        # the same tabs, none added, none turned into another


def test_back_to_the_sites_address_and_a_page_without_a_ticker(opened):
    page, live, _ = opened
    page.evaluate("() => { history.replaceState({}, '', '/'); history.pushState({}, '', '/terminal?s=BBCA') }")
    page.go_back()                                           # Back to the address the visit began with
    now = seen(page, '/terminal?s=BBCA')
    assert (now['at'], now['page'], now['tab']) == ('/terminal?s=BBCA', 'terminal', 'BBCA · Terminal'), now
    page.locator('.ws-tab', has_text='Screener').click()
    page.wait_for_function('() => location.pathname === "/screener"')
    page.goto(live.origin + '/')
    now = seen(page, '/screener')
    assert (now['at'], now['page'], now['tab']) == ('/screener', 'screener', 'Screener'), now


def test_this_browsers_own_tabs_come_before_another_browsers(opened):
    page, live, person = opened
    other = person()                                         # signed in elsewhere: the account keeps its last tab since
    other.wait_for_function("() => document.querySelectorAll('.ws-tab').length === 3")
    other.locator('.ws-tab', has_text='BBRI').click()
    wait_kept(live.store, lambda a: next((t['sym'] for t in a['tabs'] if t['id'] == a['active']), None) == 'BBRI')
    tabs = page.evaluate(TABS)
    page.goto(live.origin + '/')
    now = seen(page, '/terminal?s=BBCA')
    assert (now['at'], now['tab']) == ('/terminal?s=BBCA', 'BBCA · Terminal'), now
    assert page.evaluate(TABS) == tabs


def test_a_visit_that_left_from_the_monitor_opens_on_it(opened):
    page, live, _ = opened
    page.locator('.side-nav .nav-monitor').click()
    page.wait_for_function('() => location.pathname === "/monitor"')
    leave(page)                                              # the account keeps that the tabs were not showing (D11)
    enter(page)
    page.wait_for_function('() => location.pathname === "/monitor"')
    page.goto(live.origin + '/')
    now = seen(page, '/monitor')
    assert (now['at'], now['page'], now['main']) == ('/monitor', None, True), now
