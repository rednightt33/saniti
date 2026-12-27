"""EXEC UD601 steps 1-4 (the user 2026-12-24: "cek kira-kira proses yang bisa diefisiensikan dari sisi bagaimana site di load
supaya cepat tanpa ada additional cost di railway"; the go "Bangun semuanya"), ERRORS M1081: how a page load at the Terminal
starts.

- One request to the data service for the whole opening: the ticker's files and the reference lists (shared/opening-ask.ts).
  The shell sends it beside its own read of the session, word for word what the tab's page asked last time and with that
  session's write token; the page takes that answer. A token of another session of the account: asked again with the session's.
- The Terminal's frame of a workspace tab starts to load before the session read answered, held: until the shell lets it go it
  reads and writes no browser storage and asks nothing. What is checked is every storage call and every request of the
  frame's window while it is held, not a list of settings.
- Every read of the account that the opening makes (the drawings, the alerts and their settings, the plan's catalogs) is made
  once, by the shell or the page, and the shell sends the page's with that request.
- Nothing of it for anyone else: no session, another account than the last one, another tab or ticker, or a page without
  the tabs opens as before.

In a real browser with EDGE's shell and the built Terminal page (harness: tests/e2e_people.py). Needs
EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built Terminal page."""
import json
import re

import pytest

from e2e_people import admin_sign_in, browser_context, sign_in, signed_in_workspace, terminal_drawn
from test_phase3a_gates import paid_user
from test_rights_first_paint_browser import chromium, chromium_tabs, live, live_tabs  # noqa: F401 (fixtures)

PlaywrightError = pytest.importorskip('playwright.sync_api').Error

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
        # the document's preload hint asks it first; the shell's read takes that answer, or asks itself (a routed one often cannot use it)
        page.events.append(('session' if route.request.resource_type == 'fetch' else 'hint', answer.status))
        route.fulfill(response=answer)

    def document(route):
        if route.request.resource_type != 'document':
            return route.continue_()
        page.events.append(('frame', route.request.url.split('?')[-1]))
        try:
            answer = route.fetch()
            headers = {k: v for k, v in answer.headers.items() if k.lower() not in ('content-security-policy', 'content-length', 'content-encoding')}
            route.fulfill(status=answer.status, headers=headers, body=answer.text().replace('<head>', '<head><script>' + HELD + '</script>', 1))
        except PlaywrightError:                              # the shell dropped the frame meanwhile (no session, another account)
            pass
    page.route(re.compile(r'/api/v1/auth/session$'), session)
    page.route(re.compile(r'/terminal-app/(\?[^/]*)?$'), document)

    def asked(request):
        if request.url.endswith('/api/terminal/v1/bundle'):
            page.events.append(('bundle', request.post_data_json))
        elif '/api/terminal/v1/reference/' in request.url:
            page.events.append(('reference', request.url.split('/')[-1]))
        elif '/api/' in request.url and request.method == 'GET' and request.resource_type == 'fetch':
            page.events.append(('read', local(request.url)))
    page.on('request', asked)

    def answered(r):
        if r.status >= 400:
            page.events.append(('refused', local(r.url)))
        elif r.url.endswith('/api/terminal/v1/bundle'):
            page.events.append(('figures', r.request.post_data_json['ticker']))
    page.on('response', answered)
    return page


def local(url):
    return url.split('//', 1)[-1].split('/', 1)[-1]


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


def events(page):
    """what happened in order; 'session' is the first answer about it, whichever read brought it (the hint's or the shell's)"""
    asked = [i for i, (what, _) in enumerate(page.events) if what in ('session', 'hint')]
    return [('session', d) if i in asked else (what, d) for i, (what, d) in enumerate(page.events) if i not in asked[1:]]


def of(page, *kinds):
    return [e for e in events(page) if e[0] in kinds]


def no_figures_of(page, ticker):
    """the request sent ahead for a session that is not there any more: at most the shell's one, and never answered with figures"""
    asked = [b for _, b in of(page, 'bundle') if b['ticker'] == ticker]
    assert len(asked) <= 1 and ('figures', ticker) not in page.events, page.events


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
    assert sorted(order[:2]) == ['bundle', 'frame'] and order[2:] == ['session'], f'the frame and the one request do not wait for the session: {order}'
    assert [what for what, _ in page.events].count('session') <= 1, f'the shell reads the session once: {page.events}'
    assert of(page, 'bundle')[0][1] == first[0][1], 'the shell sends what the page asked last, word for word'
    assert not lists_asked(page), page.events
    log = frame.evaluate('window.__held')
    assert log == {'started': True, 'calls': [], 'asked': []}, f'a held page reads and asks nothing: {log}'
    state = page.evaluate('''() => { const f = document.querySelectorAll('.ws-frame'); return { frames:f.length, on:f[0].classList.contains('on'),
        held:f[0].hasAttribute('data-held'), inert:f[0].hasAttribute('inert'), title:f[0].title, tabs:document.querySelectorAll('.edge-ws').length } }''')
    assert state == {'frames': 1, 'on': True, 'held': False, 'inert': False, 'title': state['title'], 'tabs': 1} and state['title'], state


def test_a_new_session_of_the_account_asks_with_its_own_token(live_tabs, chromium_tabs):
    """the kept write token is the last session's: signed in again elsewhere in this browser, the site refuses it (403) and the
    shell asks once more with the session's; the page has its figures and never sees the refusal"""
    page = opened(chromium_tabs)
    account(page, live_tabs, 'ahead_token')
    kept = page.evaluate("JSON.parse(localStorage.getItem('ml.open.ask')).token")
    assert kept == page.evaluate("Edge.auth.csrf_token")
    page.evaluate("(t) => { const o = JSON.parse(localStorage.getItem('ml.open.ask')); o.token = t; localStorage.setItem('ml.open.ask', JSON.stringify(o)) }", kept[::-1])
    page.hold = 400
    again(page)
    drawn(page)
    order = [e[0] for e in of(page, 'session', 'bundle')]
    assert order == ['bundle', 'session', 'bundle'], page.events
    assert page.evaluate("JSON.parse(localStorage.getItem('ml.open.ask')).token") == kept, 'the next opening has the right one'
    page.evaluate("() => { const o = JSON.parse(localStorage.getItem('ml.open.ask')); delete o.token; localStorage.setItem('ml.open.ask', JSON.stringify(o)) }")
    again(page)
    drawn(page)
    assert [e[0] for e in of(page, 'session', 'bundle')] == ['session', 'bundle'], f'no token kept: with the session, as before: {page.events}'


def test_each_read_of_the_account_is_made_once(live_tabs, chromium_tabs):
    """UD601 step 4: the shell and the page's own parts asked the same lists 3 to 5 times an opening (ERRORS M1081). Checked on every
    address the opening reads, not on a list of them; the page's reads travel with the shell, before the page runs"""
    page = opened(chromium_tabs)
    account(page, live_tabs, 'ahead_reads')
    page.wait_for_timeout(500)
    kept = json.loads(page.evaluate("localStorage.getItem('ml.open.ask')"))['asks'][0][2]
    assert any(u.startswith('/api/v1/terminal/drawings?ticker=BBRI') for u in kept) and '/api/v1/alerts' in kept and '/api/v1/alerts/settings' in kept, kept
    assert not any('telegram' in u for u in kept), f'only what the page waits for: {kept}'
    page.hold = 400
    again(page)
    frame = drawn(page)
    page.wait_for_timeout(1500)
    # a read this site refuses (no live prices without Redis: 503) is asked again by the page, which says why
    refused = {e[1] for e in of(page, 'refused')}
    reads = [e[1] for e in of(page, 'read') if '/auth/' not in e[1] and e[1] not in refused]
    twice = {u: reads.count(u) for u in reads if reads.count(u) > 1}
    assert not twice, f'asked more than once in one opening: {twice}'
    own = frame.evaluate("performance.getEntriesByType('resource').map(e => new URL(e.name).pathname + new URL(e.name).search)")
    assert not [u for u in kept if u in own], f'the shell had asked it: {[u for u in kept if u in own]}'
    assert json.loads(page.evaluate("localStorage.getItem('ml.open.ask')"))['asks'][0][2] == kept, 'the next opening sends the same'


def test_a_coin_opens_as_a_stock_does(live_tabs, chromium_tabs):
    """EXEC-CRYPTO-PAGES T2 (the user 2026-12-25: "kamu harus lihat bagaimana terminal saat ini di load. Dan sesuaikan caranya"): an
    instrument of the asset shelf has the same opening: one request, the shell's, sent before the session answered; the
    shelf's two lists come in it; nothing of a stock's own data (broker rows, events) is asked; its live prices are one stream with its market's
    benchmark (T3; refused here: this site has no Redis), under one address at every opening; no address twice; and the tab keeps the whole code, so the next opening asks for the same instrument."""
    live_tabs.terminal.asset_shelf('BTC', 'PEPE')
    page = opened(chromium_tabs)
    admin_sign_in(page, live_tabs)
    signed_in_workspace(page)
    page.evaluate("localStorage.setItem('ml.symbol', 'CRYPTO:PEPE')")
    again(page, live_tabs.origin + '/terminal')
    page.published = set(live_tabs.terminal.refs)
    frame = drawn(page)
    # Statistics compares it with the first coin, as a stock with IHSG: that price file alone, when the panel draws, after the opening
    opening = lambda: [e for e in of(page, 'bundle') if e[1]['ticker'] == 'CRYPTO:PEPE']
    beside = lambda: [e[1] for e in of(page, 'bundle') if e[1]['ticker'] != 'CRYPTO:PEPE']
    first = opening()
    assert len(first) == 1 and {'assets', 'asset_logos'} <= set(first[0][1]['references']), first
    assert not lists_asked(page), page.events
    assert frame.evaluate("document.getElementById('symText').textContent") == 'PEPEUSDT'
    # UD714, ERRORS M1167 (the user 2026-12-26, a coin's tab: "tidak ada logo"): the tab is written as the page writes it
    tab = """() => { const t = document.querySelector('.ws-tab.on'), i = t && t.querySelector('img.ws-tab-logo');
        return t && { name:t.querySelector('b')?.textContent, price:t.querySelector('.ws-px')?.textContent || '', logo:i ? i.getAttribute('src') : null, drawn:!!i && i.naturalWidth > 0 } }"""
    page.wait_for_function(f'() => ({tab})()?.drawn', timeout=10000)
    shown = page.evaluate(tab)
    assert shown['name'] == 'PEPEUSDT' and shown['logo'].startswith('/api/terminal/v1/logo/CRYPTO%3APEPE?v=') and re.fullmatch(r'[\d,]+\.\d{3}', shown['price']), shown
    assert not [e for e in page.events if e[0] == 'read' and 'asset_logos' in e[1]], 'the shell reads no list for it'
    page.wait_for_timeout(500)
    page.hold = 700
    again(page)
    page.wait_for_function(f'() => ({tab})()?.logo', timeout=5000)          # remembered with the tab: there before the page is
    frame = drawn(page)
    page.wait_for_timeout(1500)
    order = [e[0] for e in of(page, 'frame', 'session', 'bundle') if e not in [('bundle', b) for b in beside()]]
    assert sorted(order[:2]) == ['bundle', 'frame'] and order[2:] == ['session'], f'the coin waits for the session: {order}'
    assert beside() in ([], [{'ticker': 'CRYPTO:BTC', 'datasets': ['price'], 'packs': True}]), beside()
    assert opening()[0][1] == first[0][1], 'the shell sends what the page asked last, word for word'
    assert not lists_asked(page) and ('figures', 'CRYPTO:PEPE') in page.events, page.events
    log = frame.evaluate('window.__held')
    assert log == {'started': True, 'calls': [], 'asked': []}, f'a held page reads and asks nothing: {log}'
    refused = {e[1] for e in of(page, 'refused')}
    reads = [e[1] for e in of(page, 'read') if '/auth/' not in e[1] and e[1] not in refused]
    assert not {u: reads.count(u) for u in reads if reads.count(u) > 1}, reads
    streams = {u for u in reads + sorted(refused) if '/live/' in u}
    assert streams == {'api/v1/live/bars?tf=D&tickers=CRYPTO%3APEPE%2CCRYPTO%3ABTC'}, streams
    state = frame.evaluate("""() => ({ broker:document.body.classList.contains('no-broker'), symbol:document.getElementById('symText').textContent,
        volume:document.querySelector('.chart-legend')?.innerText || '' })""")
    assert state['broker'] and state['symbol'] == 'PEPEUSDT' and 'CRYPTO:' not in state['volume'], state


def test_a_panel_that_is_not_seen_is_built_when_it_is(live_tabs, chromium_tabs):
    """UD601 step 4: the page opened on another right panel, or with the panel folded, built Broker activity for nobody, twice"""
    page = opened(chromium_tabs)
    frame = account(page, live_tabs, 'ahead_panel')
    built = "['bsBody', 'invBody'].map(i => document.getElementById(i)).map(e => !!e && e.children.length > 0 && !e.querySelector('.ml-spin'))"
    rail = "document.querySelector('.rl-rail .rb[data-view=%s]').click()"
    for hidden in ('folded', 'on Alerts'):                   # a new account's panel starts folded
        frame.wait_for_function('() => window.__flowAll === true', timeout=15000)
        page.wait_for_timeout(300)
        assert not any(frame.evaluate(built)), f'{hidden}: built while nobody sees it'
        frame.evaluate(rail % 'broker')
        frame.wait_for_function(f'() => {built}.every(Boolean)', timeout=5000)
        frame.evaluate(rail % 'alerts')
        page.wait_for_timeout(500)                           # the account keeps the last panel
        again(page)
        frame = drawn(page)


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
    # a function, not an expression: an expression polled a second time is refused by the shell's CSP (no unsafe-eval)
    page.wait_for_function("() => document.querySelector('.guest-terminal, .auth-page form, .terminal-page')", timeout=15000)
    page.wait_for_timeout(500)
    left = page.evaluate("({ held:document.querySelectorAll('[data-held]').length, hosts:document.querySelectorAll('.edge-ws').length })")
    assert left == {'held': 0, 'hosts': 0}, left
    assert ('frame', 'in=edge&s=BBCA') in page.events or of(page, 'frame'), page.events
    no_figures_of(page, 'BBRI')
    assert {b['ticker'] for _, b in of(page, 'bundle')} <= {'BBRI', 'BBCA'}, f'else only the visitor\'s own page asks: {page.events}'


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
    no_figures_of(page, 'BBRI')                              # sent with the first account's token: refused for this session, or ended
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

def test_a_visitors_terminal_asks_ahead_and_never_for_what_it_may_not_have(live, chromium):   # noqa: F811
    """ERRORS M1490: the visitor's Terminal by the same road (no session, so no token), and no read of a saved object whose
    right the visitor does not hold (its refusal was waited for before the page showed)"""
    page = opened(chromium)
    page.goto(live.origin + '/terminal')
    drawn(page)
    assert page.evaluate("JSON.parse(localStorage.getItem('ml.open.ask')).asks[0][0]") == ''
    again(page)
    drawn(page)
    order = [e[0] for e in of(page, 'frame', 'bundle')]
    assert order == ['bundle', 'frame'], page.events
    read = [d for k, d in page.events if k == 'read']
    once = [u for u in read if '/live/' not in u]             # the hourly candle is asked again by its own clock
    assert len(once) == len(set(once)), read
    # neither asked nor refused: the account's saved objects (what the harness does not serve, a live price or a list, aside)
    saved = ('api/v1/alerts', 'api/v1/terminal/', 'api/v1/watchlist')
    assert [e for e in page.events if e[0] in ('read', 'refused') and e[1].startswith(saved)] == [], page.events
