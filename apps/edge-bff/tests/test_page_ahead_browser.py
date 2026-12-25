"""UD647 (the user 2026-12-25: "Usulan 1 saja"; PAGE_PERFORMANCE.md section 5, shared/opening-ask.ts): the reads a page made at
its last opening leave with the click that opens it. In Chromium through the shell with a real edge-bff, the built pages and a
made-up publication:
- a page opened for the first time in a browser asks as before (its document's hints);
- opened again (a new tab, a reload) its frame starts with `?ahead=1`, the shell asks what the page asked last time, before the
  frame's document answered, the page asks none of it again, and it shows what it showed;
- a page that reads through the session client (Alerts) passes the same door;
- the shell without tabs (the live site, a phone) does the same when a page is opened again, and a later drawing of the shell
  leaves the frame as it stands.
Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built Sector Analysis and Alerts pages."""
import json

import pytest

from app import main
from e2e_people import CHROMIUM, PINNED_ROOM, Live, browser_context, db
from example_docs import sector_files
from test_account_tabs_browser import enter
from test_examples import gz

KEPT = "() => JSON.parse(localStorage.getItem('ml.open.ask') || '{\"asks\":[]}').asks"
# the page shown now: its address, whether its document names a read, what it shows, and the reads its own window made
SHOWN = '''() => { const f = document.querySelector('.ws-frame.on') || document.querySelector('.terminal-page iframe.terminal-frame');
    const d = f && f.contentDocument, w = f && f.contentWindow, load = document.querySelector('.ws-load');
    if (!d || d.readyState !== 'complete' || (load && !load.hidden)) return null;
    return { at: w.location.pathname + w.location.search, hints: d.querySelectorAll('link[rel=preload][as=fetch]').length, text: d.body.innerText,
      own: w.performance.getEntriesByType('resource').map(e => new URL(e.name).pathname).filter(p => p.startsWith('/api/')) } }'''
TOP = "() => performance.getEntriesByType('resource').filter(e => e.initiatorType === 'fetch').map(e => { const u = new URL(e.name); return u.pathname + u.search })"


@pytest.fixture
def beta(settings, store, monkeypatch):
    for app in (main.SECTOR_APP, main.ALERTS_APP):
        if not (app / 'index.html').is_file():
            pytest.skip('the Sector Analysis or the Alerts page is not built (npm run build in sector/ and alerts/)')
    live = Live(settings, store, monkeypatch, multiuser=False)
    live.terminal.pages['sector'] = {n: gz(doc) for n, doc in sector_files().items()}
    for table in ('user_preferences', 'alert_events', 'alerts', 'alert_settings'):
        db(store, f'DELETE FROM edge_bff.{table}')
    yield live
    live.close()


@pytest.fixture
def plain(settings, store, monkeypatch):
    """The same site with the tabs off, as the live site runs the shell."""
    live = Live(settings, store, monkeypatch, multiuser=False, workspace_tabs=False)
    live.terminal.pages['sector'] = {n: gz(doc) for n, doc in sector_files().items()}
    yield live
    live.close()


def signed_in(pw, site):
    browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True)
    ctx = browser_context(browser)
    ctx.add_init_script(PINNED_ROOM)
    page = ctx.new_page()
    page.errors, page.seen = [], []
    page.on('pageerror', lambda e: page.errors.append(str(e)))
    path = lambda r: r.url.replace(site.origin, '')
    page.on('request', lambda r: page.seen.append((r.method, path(r))))
    page.on('response', lambda r: page.seen.append(('answer', path(r.request))))
    page.goto(site.origin + '/login')
    enter(page)
    try:
        yield page
    finally:
        browser.close()


@pytest.fixture
def owner(beta):
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        yield from signed_in(pw, beta)


@pytest.fixture
def plain_owner(plain):
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        yield from signed_in(pw, plain)


def shown(page, at, words=80, seconds=30):
    """The page at `at`, once what it shows has rested (the same text three looks in a row)."""
    got, same = None, 0
    for _ in range(seconds * 10):
        try:
            now = page.evaluate(SHOWN)
        except Exception:  # noqa: BLE001 - the frame is starting
            now = None
        same = same + 1 if now and got and now['text'] == got['text'] else 0
        got = now
        if got and got['at'] == at and len(got['text']) >= words and same >= 3:
            return got
        page.wait_for_timeout(100)
    raise AssertionError(f'{at} not shown: {got and {**got, "text": got["text"][:120]}}')


def far(page, ms=150):
    """Every request of the page takes `ms` longer, as on a real line: the order in which they leave and come back is the
    order of the code, not of a server that answers within a millisecond."""
    cdp = page.context.new_cdp_session(page)
    cdp.send('Network.enable')
    cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': ms, 'downloadThroughput': -1, 'uploadThroughput': -1})


def new_tab(page, key):
    page.locator('.ws-add').click()
    page.locator(f'.ws-ntp .ws-pgc[data-pick="{key}"]').click()


def kept_reads(page, key):
    page.wait_for_function(f"k => ({KEPT})().some(a => a[0] === k && a[2].length)", arg=key, timeout=8000)
    return next(a[2] for a in page.evaluate(KEPT) if a[0] == key)


LATE = {'a picture': ('<img src="{at}" alt="">', 'interactive', True), 'a deferred script': ('<script defer src="{at}"></script>', 'interactive', False),
        'the rest of the document': ('<script src="{at}"></script>', 'loading', False)}


@pytest.mark.parametrize('late', LATE)
def test_the_ring_over_a_page_goes_when_the_page_first_draws(owner, late):
    """ERRORS M1146: the ring over a starting page went two painted frames after the frame's load event. That event waits for
    every picture in the page, and with the answers there before the page's script runs (UD647) each of those frames is a whole
    drawing of the page under the ring. The ring goes with the first thing the page's script draws. Here what the browser
    waits for is held back by the site: a picture (no load event yet), a deferred script (no DOMContentLoaded either), and a
    script the parser stops at (the document itself is still being read, as it is when the built pages' script runs); the page
    has drawn each time, so the ring is gone each time."""
    page, held = owner, []
    page.locator('.side-nav .nav-sector').click()
    shown(page, '/sector-app/')
    kept_reads(page, '@/sector-app/')
    page.route('**/api/terminal/v1/logo/SLOW*', lambda route: held.append(route))
    tag, reads, was_parsed = LATE[late][0].format(at='/api/terminal/v1/logo/SLOW?v=1'), *LATE[late][1:]

    def with_late(route):
        answer = route.fetch()
        route.fulfill(response=answer, body=answer.text().replace('</body>', tag + '</body>'))
    page.route('**/sector-app/?ahead=1', with_late)
    new_tab(page, 'sector')
    try:
        page.wait_for_function("""() => { const f = document.querySelector('.ws-frame.on'), d = f && f.contentDocument;
            return !!d && f.contentWindow.location.pathname === '/sector-app/' && d.body && d.body.innerText.length > 80 && document.querySelector('.ws-load').hidden }""", timeout=6000)
        state, parsed = page.evaluate("""() => { const w = document.querySelector('.ws-frame.on').contentWindow;
            return [w.document.readyState, w.performance.getEntriesByType('navigation')[0].domContentLoadedEventStart > 0] }""")
        assert held and (state, parsed) == (reads, was_parsed), (len(held), state, parsed)   # what it waits for is still on its way
    finally:
        for route in held:
            route.fulfill(status=404, body='')
    shown(page, '/sector-app/?ahead=1')
    assert not page.errors, page.errors


def test_a_page_opened_again_finds_its_reads_on_their_way(owner):
    page = owner
    page.locator('.side-nav .nav-sector').click()
    first = shown(page, '/sector-app/')
    assert first['hints'] == 1 and '/api/v1/sector/index' in first['own']        # the first opening in a browser: as before
    reads = kept_reads(page, '@/sector-app/')
    assert reads[0] == '/api/v1/sector/index' and len(reads) >= 4 and all(r.startswith('/api/v1/sector/file/') and '?sha=' in r for r in reads[1:]), reads

    far(page)
    page.seen.clear()
    new_tab(page, 'sector')
    again = shown(page, '/sector-app/?ahead=1')
    asked = [u for m, u in page.seen if m == 'GET']
    assert [asked.count(r) for r in reads] == [1] * len(reads), (reads, asked)   # each once: by the shell, not by the page too
    assert again['hints'] == 0 and again['own'] == []                            # the document names none, the page's window asked none
    assert set(reads) <= set(page.evaluate(TOP))                                 # the shell's window did
    answered = page.seen.index(('answer', '/sector-app/?ahead=1'))
    assert all(page.seen.index(('GET', r)) < answered for r in reads), page.seen[:30]   # they left before the document came back
    assert again['text'] == first['text']                                        # and the page shows what it showed
    assert kept_reads(page, '@/sector-app/') == reads                            # the next opening sends the same

    page.seen.clear()
    page.reload()                                                                # a load of the whole site on that tab: the same
    shown(page, '/sector-app/?ahead=1')
    asked = [u for m, u in page.seen if m == 'GET']
    assert [asked.count(r) for r in reads] == [1] * len(reads), (reads, asked)
    assert [e for e in page.errors if 'edge-' in e or '-app' in e] == []


def test_a_page_that_reads_through_the_session_client_passes_the_same_door(owner):
    page = owner
    page.locator('.side-nav .nav-alerts').click()
    first = shown(page, '/alerts-app/', words=20)
    reads = kept_reads(page, '@/alerts-app/')
    mine = [r for r in reads if r.startswith('/api/v1/alerts/')]                 # the list itself the shell reads too (its dot)
    assert {'/api/v1/alerts/log', '/api/v1/alerts/settings'} <= set(m.split('?')[0] for m in mine), reads

    page.seen.clear()
    new_tab(page, 'alerts')
    again = shown(page, '/alerts-app/?ahead=1', words=20)
    asked = [u for m, u in page.seen if m == 'GET']
    assert [asked.count(r) for r in mine] == [1] * len(mine), (mine, asked)
    assert not [p for p in again['own'] if p.startswith('/api/v1/alerts/')] and set(mine) <= set(page.evaluate(TOP))
    assert again['text'] == first['text']
    # nothing but a read was ever sent ahead
    assert all(m in ('GET', 'answer') or not u.startswith('/api/v1/alerts') for m, u in page.seen), page.seen
    assert [e for e in page.errors if 'edge-' in e or '-app' in e] == []


def test_the_shell_without_tabs_sends_them_when_the_page_is_opened_again(plain_owner):
    page = plain_owner
    assert page.locator('.ws-add').count() == 0                                   # no tabs here
    page.locator('.side-nav .nav-sector').click()
    first = shown(page, '/sector-app/')
    assert first['hints'] == 1
    reads = kept_reads(page, '@/sector-app/')
    # the shell draws again (its theme) with the page's reads kept by now: the frame stands as it was, not loaded again
    page.evaluate("document.querySelector('.terminal-page iframe.terminal-frame').contentWindow.__same = 1")
    page.evaluate("dispatchEvent(new PopStateEvent('popstate'))")
    page.wait_for_timeout(300)
    assert page.evaluate("[document.querySelector('.terminal-page iframe.terminal-frame').contentWindow.__same, "
                         "new URL(document.querySelector('.terminal-page iframe.terminal-frame').src).pathname + new URL(document.querySelector('.terminal-page iframe.terminal-frame').src).search]") == [1, '/sector-app/']

    page.locator('.side-nav .nav-monitor').click()
    page.wait_for_function("!document.querySelector('.terminal-page iframe.terminal-frame')")
    far(page)
    page.seen.clear()
    page.locator('.side-nav .nav-sector').click()
    again = shown(page, '/sector-app/?ahead=1')
    asked = [u for m, u in page.seen if m == 'GET']
    assert [asked.count(r) for r in reads] == [1] * len(reads), (reads, asked)
    assert again['hints'] == 0 and again['own'] == [] and set(reads) <= set(page.evaluate(TOP))
    answered = page.seen.index(('answer', '/sector-app/?ahead=1'))
    assert all(page.seen.index(('GET', r)) < answered for r in reads), page.seen[:30]
    assert again['text'] == first['text']
    assert [e for e in page.errors if 'edge-' in e or '-app' in e] == []
