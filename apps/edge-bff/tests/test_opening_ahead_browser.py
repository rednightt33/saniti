"""EXEC UD559 steps 1-3 (the user 2026-12-24: "cek kira-kira proses yang bisa diefisiensikan dari sisi bagaimana site di load
supaya cepat tanpa ada additional cost di railway"; the go "Bangun semuanya"), ERRORS M1043: how a page load at the Terminal
starts.

- One request to the data service for the whole opening: the ticker's files and the reference lists (shared/opening-ask.ts).
  The shell sends it with the session, word for word what the tab's page asked last time; the page takes that answer.
- The Terminal's frame of a workspace tab starts to load before the session read answered, held: until the shell lets it go it
  reads and writes no browser storage and asks nothing. What is checked is every storage call and every request of the
  frame's window while it is held, not a list of settings.
- Nothing of it for anyone else: no session, another account than the last one, another tab or ticker, or a page without
  the tabs opens as before.

In a real browser with EDGE's shell and the built Terminal page (harness: tests/e2e_people.py). Needs
EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built Terminal page."""
import json
import re

from e2e_people import browser_context, sign_in, signed_in_workspace, terminal_drawn
from test_phase3a_gates import paid_user
from test_rights_first_paint_browser import chromium, chromium_tabs, live, live_tabs  # noqa: F401 (fixtures)

# the frame's first script: what its window does while the shell holds it
HELD = r"""
(() => {
  const held = () => { try { return !!frameElement?.hasAttribute('data-held') } catch { return false } };
  const log = window.__held = { started:held(), calls:[], asked:[] };
  for (const name of ['getItem', 'setItem', 'removeItem', 'key', 'clear']) { const own = Storage.prototype[name];
    Storage.prototype[name] = function (...a) { if (held()) log.calls.push(name + ' ' + a[0]); return own.apply(this, a) } }
  const own = window.fetch; window.fetch = function (...a) { if (held()) log.asked.push(String(a[0]?.url || a[0])); return own.apply(this, a) };
})();
"""


def opened(browser, hold_session_ms=0):
    """a page that notes, in order, every request that starts or ends an opening: page.events [(what, detail)]"""
    ctx = browser_context(browser)
    page = ctx.new_page()
    page.events, page.hold = [], hold_session_ms

    def session(route):
        if page.hold:
            page.wait_for_timeout(page.hold)
        answer = route.fetch()
        if route.request.resource_type == 'fetch':           # the document's preload hint of it is no read (a routed fetch cannot use it)
            page.events.append(('session', answer.status))
        route.fulfill(response=answer)

    def document(route):
        if route.request.resource_type != 'document':
            return route.continue_()
        page.events.append(('frame', route.request.url.split('?')[-1]))
        answer = route.fetch()
        headers = {k: v for k, v in answer.headers.items() if k.lower() not in ('content-security-policy', 'content-length', 'content-encoding')}
        route.fulfill(status=answer.status, headers=headers, body=answer.text().replace('<head>', '<head><script>' + HELD + '</script>', 1))
    page.route(re.compile(r'/api/v1/auth/session$'), session)
    page.route(re.compile(r'/terminal-app/(\?[^/]*)?$'), document)

    def asked(request):
        if request.url.endswith('/api/terminal/v1/bundle'):
            page.events.append(('bundle', request.post_data_json))
        elif '/api/terminal/v1/reference/' in request.url:
            page.events.append(('reference', request.url.split('/')[-1]))
    page.on('request', asked)
    return page


def account(page, live, name, ticker='BBRI'):
    """a new account signed in, its Terminal opened once on `ticker` (the fake publication holds BBRI and BBCA)"""
    paid_user(live.store, name)
    sign_in(page, live, name, name + '-password')
    signed_in_workspace(page)
    page.evaluate("t => localStorage.setItem('ml.symbol', t)", ticker)
    again(page, live.origin + '/terminal')
    page.published = set(live.terminal.refs)
    return drawn(page)


def drawn(page):
    ok, text = terminal_drawn(page)
    assert ok, text[:300]
    return next(f for f in page.frames if '/terminal-app/' in f.url)


def again(page, url=None):
    page.events.clear()
    page.goto(url) if url else page.reload()


def of(page, *kinds):
    return [e for e in page.events if e[0] in kinds]


def lists_asked(page):
    """the reference lists asked by their own route, without those this publication does not hold"""
    return [name for _, name in of(page, 'reference') if name in page.published]


def test_a_reload_asks_once_and_starts_the_page_before_the_session(live_tabs, chromium_tabs):
    page = opened(chromium_tabs)
    account(page, live_tabs, 'ahead_one')
    first = of(page, 'bundle')
    assert len(first) == 1 and first[0][1]['ticker'] == 'BBRI' and first[0][1]['references'], f'an opening asks once: {first}'
    assert not lists_asked(page), page.events
    page.hold = 700                                          # a session that takes its time: the frame does not wait for it
    again(page)
    frame = drawn(page)
    order = [e[0] for e in of(page, 'frame', 'session', 'bundle')]
    assert order == ['frame', 'session', 'bundle'], f'the frame first, the session once, then the one request: {order}'
    assert of(page, 'bundle')[0][1] == first[0][1], 'the shell sends what the page asked last, word for word'
    assert not lists_asked(page), page.events
    log = frame.evaluate('window.__held')
    assert log == {'started': True, 'calls': [], 'asked': []}, f'a held page reads and asks nothing: {log}'
    state = page.evaluate('''() => { const f = document.querySelectorAll('.ws-frame'); return { frames:f.length, on:f[0].classList.contains('on'),
        held:f[0].hasAttribute('data-held'), inert:f[0].hasAttribute('inert'), title:f[0].title, tabs:document.querySelectorAll('.edge-ws').length } }''')
    assert state == {'frames': 1, 'on': True, 'held': False, 'inert': False, 'title': state['title'], 'tabs': 1} and state['title'], state


def test_a_timeframe_changed_in_the_page_is_what_the_next_opening_asks(live_tabs, chromium_tabs):
    page = opened(chromium_tabs)
    account(page, live_tabs, 'ahead_tf')
    kept = page.evaluate("JSON.parse(localStorage.getItem('ml.open.ask'))")
    asked = of(page, 'bundle')[-1][1]
    assert json.loads(kept['asks'][0][1]) == asked and kept['asks'][0][0] == page.evaluate("document.querySelector('.ws-frame').dataset.tab")
    # the person's own choice differs from what the shell sent (made in another window): the page asks for its own
    page.evaluate("localStorage.setItem('ml.open.ask', JSON.stringify({ v:1, asks:[[document.querySelector('.ws-frame').dataset.tab, JSON.stringify({ ...arguments_, datasets:['price'] })]] }))".replace('arguments_', json.dumps(asked)))
    again(page)
    drawn(page)
    sent = [e[1] for e in of(page, 'bundle')]
    assert [b['datasets'] for b in sent] == [['price'], asked['datasets']], f'an answer to another question is not taken: {sent}'


def test_no_session_leaves_nothing_of_it(live_tabs, chromium_tabs):
    page = opened(chromium_tabs)
    account(page, live_tabs, 'ahead_gone')
    page.context.clear_cookies()                             # the session ended elsewhere; the browser still has the mark and the tabs
    again(page)
    page.wait_for_function("document.querySelector('.guest-terminal, .auth-page form, .terminal-page')", timeout=15000)
    page.wait_for_timeout(500)
    left = page.evaluate("({ held:document.querySelectorAll('[data-held]').length, hosts:document.querySelectorAll('.edge-ws').length })")
    assert left == {'held': 0, 'hosts': 0}, left
    assert ('frame', 'in=edge&s=BBCA') in page.events or of(page, 'frame'), page.events
    assert all(b[1]['ticker'] == 'BBCA' for b in of(page, 'bundle')), f'only the visitor\'s own page asks: {page.events}'


def test_another_account_gets_neither_the_frame_nor_the_request(live_tabs, chromium_tabs):
    page = opened(chromium_tabs)
    account(page, live_tabs, 'ahead_a')
    other = opened(chromium_tabs)
    account(other, live_tabs, 'ahead_b', 'BBCA')
    page.context.clear_cookies()
    page.context.add_cookies(other.context.cookies())        # another person signed in on this browser, elsewhere
    page.hold = 400
    again(page, live_tabs.origin + '/terminal')
    drawn(page)
    assert all(b[1]['ticker'] != 'BBRI' for b in of(page, 'bundle')), f'the first account\'s request was sent: {page.events}'
    assert page.evaluate("document.querySelectorAll('.ws-frame').length") == 1
    assert 'BBRI' not in (page.evaluate("localStorage.getItem('ml.open.ask')") or '')


def test_an_address_of_another_ticker_opens_as_before(live_tabs, chromium_tabs):
    page = opened(chromium_tabs)
    account(page, live_tabs, 'ahead_url')
    page.hold = 400
    again(page, live_tabs.origin + '/terminal?s=BBCA')
    drawn(page)
    order = [e[0] for e in of(page, 'frame', 'session', 'bundle')]
    assert order[0] == 'session' and order.count('bundle') == 1, f'no tab shows BBCA: nothing starts early: {page.events}'
    assert of(page, 'bundle')[0][1]['ticker'] == 'BBCA'


def test_without_tabs_the_request_leaves_with_the_session(live, chromium):
    page = opened(chromium)
    account(page, live, 'ahead_plain')
    assert page.evaluate("JSON.parse(localStorage.getItem('ml.open.ask')).asks[0][0]") == ''
    again(page)
    drawn(page)
    order = [e[0] for e in of(page, 'frame', 'session', 'bundle')]
    assert order.index('bundle') < order.index('frame') and order.count('bundle') == 1, order
