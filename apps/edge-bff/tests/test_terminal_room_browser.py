"""EXEC-REFINE-17DEC RF30 (UD486, the user 2026-12-18: "selalu di terminal, tapi ada opsi PIN kali ya baik panel kiri dan
atas (tab)"; go "Sesuai, bangun semua") and RF29 ("buat selected riboon ini di sebelah kanan ya"): the shell in Chromium.

RF30, the Terminal's room (static/edge-app.js `room`, static/index.html): on the Terminal the left menu and the tab strip
are hidden from the start and the Terminal's frame takes their room; a part slides in over the page when the pointer rests
at the window's left (menu) or top (tabs) edge, after a short delay, and when the keyboard's focus enters it; it hides
again once the pointer has left it; each has a pin, remembered by the browser (edge-terminal-pins); other pages, the phone
and the live site's configuration without tabs (the menu alone hides) are checked too. The pointer is read in the frames'
documents (the top document gets no event over a frame), the Terminal's included: every move below is a real pointer move
of the browser over the Terminal's frame, never an event made up in the top document.
RF29: the selected page's ribbon lies at the menu's right edge, 20 px tall in the middle of its button, rounded towards it,
on every page, light and dark, at a laptop's height where the buttons are squeezed.

edge-bff runs on a real local server with the fakes of tests/e2e_people.py and the built pages. Needs EDGE_TEST_POSTGRES_URL,
Playwright with EDGE_TEST_CHROMIUM and the built Terminal and Screener pages."""
import dataclasses
import json
import re

import pytest

from e2e_people import CHROMIUM, ROOT, Live, register

APP = (ROOT / 'static' / 'edge-app.js').read_text()
LABELS = (ROOT / 'static' / 'edge-labels.js').read_text()
_EDGE = re.search(r'ROOM_EDGE = \{ menu: (\d+), tabs: (\d+) \}', APP)
EDGE = {'menu': int(_EDGE.group(1)), 'tabs': int(_EDGE.group(2))}
REVEAL_MS = int(re.search(r'ROOM_REVEAL_MS = (\d+)', APP).group(1))
HIDE_MS = int(re.search(r'ROOM_HIDE_MS = (\d+)', APP).group(1))
KEY = re.search(r'ROOM_KEY = "([^"]+)"', APP).group(1)
W, H = 1366, 657                    # the 14" laptop of the mockup (1366 x 768 less the browser's bars)


def needs_builds():
    from app import main
    for page in ('TERMINAL', 'SCREENER'):
        if not (getattr(main, f'{page}_APP') / 'index.html').is_file():
            pytest.skip(f'the {page.lower()} page is not built (npm run build in {page.lower()}/)')


@pytest.fixture
def beta(settings, store, monkeypatch):
    needs_builds()
    live = Live(settings, store, monkeypatch, multiuser=False)
    yield live
    live.close()


@pytest.fixture
def live_site(settings, store, monkeypatch):
    needs_builds()
    on = Live(dataclasses.replace(settings, site='live', guests_enabled=True, prelaunch_enabled=False, orc_url='', orc_key=''),
              store, monkeypatch)
    on.terminal.apply_header = True
    yield on
    on.close()


def context(browser, w, h):
    """a browser context as tests/e2e_people.py makes one (its fonts blocked), at the window size of the step"""
    ctx = browser.new_context(viewport={'width': w, 'height': h}, ignore_https_errors=True)
    ctx.route('https://fonts.*/*', lambda route: route.abort())
    return ctx


def test_the_constants_and_the_words():
    assert EDGE == {'menu': 4, 'tabs': 6} and REVEAL_MS == 300 and HIDE_MS == 300 and KEY == 'edge-terminal-pins'
    for word in ('pinMenu:"Pin menu"', 'unpinMenu:"Unpin menu"', 'pinTabs:"Pin tabs"', 'unpinTabs:"Unpin tabs"'):
        assert word in LABELS
    registry = (ROOT / 'shared' / 'edge-session.ts').read_text()
    assert f"{{ key:'{KEY}', match:'exact', area:'local', kind:'browser'," in registry


def state(page):
    return page.evaluate('() => [document.documentElement.getAttribute("data-room-menu"), document.documentElement.getAttribute("data-room-tabs")]')


def rect(page, sel):
    return page.evaluate('s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect();'
                         ' return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)] }', sel)


def wait_state(page, menu, tabs, ms=3000):
    page.wait_for_function('([m, t]) => document.documentElement.getAttribute("data-room-menu") === m'
                           ' && document.documentElement.getAttribute("data-room-tabs") === t', arg=[menu, tabs], timeout=ms)
    page.wait_for_timeout(260)                     # the slide (index.html: transform .16s) has ended: boxes are read after it


def terminal_frame(page, seconds=40):
    page.wait_for_function('() => [...document.querySelectorAll("iframe.terminal-frame")].some(f => /\\/terminal-app\\//.test(f.src))',
                           timeout=seconds * 1000)
    for _ in range(seconds * 10):
        f = next((f for f in page.frames if '/terminal-app/' in f.url), None)
        if f:
            f.wait_for_selector('canvas', timeout=seconds * 1000)
            return f
        page.wait_for_timeout(100)
    raise AssertionError('no Terminal frame')


def ribbon(page):
    """the selected page's ribbon in the menu: its box, the menu's right edge, its colour and the button's ink"""
    return page.evaluate('''() => { const nav = document.querySelector(".side-nav"), b = nav.querySelector(":scope > button.active");
      if (!b) return null; const s = getComputedStyle(b, "::before"), r = b.getBoundingClientRect(), n = nav.getBoundingClientRect();
      const h = parseFloat(s.height), top = r.top + r.height / 2 + parseFloat(s.marginTop), right = r.right - parseFloat(s.right);
      // the ink the menu's rule names (var(--text)), read from a probe: the button's own colour may still be in its transition
      const probe = document.createElement("i"); probe.style.color = "var(--text,var(--foreground))"; nav.appendChild(probe);
      const ink = getComputedStyle(probe).color; probe.remove();
      return { content: s.content, right, left: right - parseFloat(s.width), top, h, mid: r.top + r.height / 2, btnH: r.height,
               navRight: n.right, radius: s.borderRadius, bg: s.backgroundColor, ink } }''')


def check_ribbon(page, where):
    r = ribbon(page)
    assert r and r['content'] == '""', (where, r)
    assert abs(r['right'] - r['navRight']) <= 0.5 and abs(r['right'] - r['left'] - 3) <= 0.01, (where, r)   # at the menu's right edge
    assert r['h'] == 20 and abs(r['top'] + 10 - r['mid']) <= 0.5, (where, r)                              # 20 px, in the middle
    assert r['radius'] == '3px 0px 0px 3px' and r['bg'] == r['ink'], (where, r)                          # rounded towards the item, ink
    return r


def test_the_terminal_room_on_the_beta(beta):
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=beta.terminal.browser_args())
        try:
            page = context(browser, W, H).new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e) + ' ' + (e.stack or '')[:600]))
            page.goto(beta.origin + '/monitor')
            page.locator('#auth-login').fill('owner')
            page.locator('#auth-password').fill('local-test-password')
            page.get_by_role('button', name='Sign In', exact=True).click()
            page.wait_for_function("() => window.Edge && Edge.auth !== null")
            page.wait_for_selector('.side-nav > button.active', timeout=20000)
            # the Monitor: no room, the menu and its page as always
            assert state(page) == [None, None] and rect(page, '.side-nav')[:3] == [0, 0, 56]
            page.locator('.side-nav .nav-terminal').click()
            page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab', timeout=20000)
            terminal_frame(page)

            # hidden from the start: the Terminal's frame takes the whole window, the menu and the strip lie outside it
            wait_state(page, 'hidden', 'hidden')
            assert rect(page, '.ws-frame.on') == [0, 0, W, H]
            assert rect(page, '.side-nav')[2] <= 0 and rect(page, '.ws-strip')[3] <= 0
            assert page.locator('.side-nav .side-pin').count() == 1 and rect(page, '.ws-room-pin')[3] <= 0      # with the strip

            # the left edge, over the Terminal's frame: shown after the delay, over the page (the frame does not move)
            page.mouse.move(500, 300)
            page.mouse.move(1, 300)
            page.wait_for_timeout(REVEAL_MS // 3)
            assert state(page) == ['hidden', 'hidden']                                    # not at once
            wait_state(page, 'shown', 'hidden')
            assert rect(page, '.side-nav')[:3] == [0, 0, 56] and rect(page, '.ws-frame.on') == [0, 0, W, H]
            check_ribbon(page, 'terminal, shown')
            # over the menu it stays; away from it, it hides again
            page.mouse.move(30, 200)
            page.wait_for_timeout(HIDE_MS * 2)
            assert state(page) == ['shown', 'hidden']
            page.mouse.move(500, 300)
            page.wait_for_timeout(HIDE_MS // 3)
            assert state(page) == ['shown', 'hidden']                                     # not at once either
            wait_state(page, 'hidden', 'hidden')

            # a pointer passing by opens nothing; nor one resting on the Terminal's first column of controls (the edge rule)
            page.mouse.move(1, 300)
            page.wait_for_timeout(REVEAL_MS // 3)
            page.mouse.move(500, 300)
            page.wait_for_timeout(REVEAL_MS * 2)
            assert state(page) == ['hidden', 'hidden']
            page.mouse.move(EDGE['menu'], 300)
            page.wait_for_timeout(REVEAL_MS * 2)
            assert state(page) == ['hidden', 'hidden']
            page.mouse.move(500, EDGE['tabs'])
            page.wait_for_timeout(REVEAL_MS * 2)
            assert state(page) == ['hidden', 'hidden']
            # a drag that ends at the edge (a pan of the chart, a drawing) opens nothing
            page.mouse.move(700, 300)
            page.mouse.down()
            page.mouse.move(1, 300, steps=8)
            page.wait_for_timeout(REVEAL_MS * 2)
            assert state(page) == ['hidden', 'hidden']
            page.mouse.up()
            page.mouse.move(500, 300)
            page.wait_for_timeout(HIDE_MS * 2)

            # the top edge: the strip over the Terminal's toolbar; away, it hides
            page.mouse.move(600, 2)
            wait_state(page, 'hidden', 'shown')
            assert rect(page, '.ws-strip') == [0, 0, W, 48] and rect(page, '.ws-frame.on') == [0, 0, W, H]
            pin_box = rect(page, '.ws-room-pin')
            assert pin_box[2] <= W and pin_box[3] <= 48 and pin_box[1] >= 0, pin_box                          # at the strip's right end
            page.mouse.move(600, 30)
            page.wait_for_timeout(HIDE_MS * 2)
            assert state(page) == ['hidden', 'shown']
            page.mouse.move(600, 300)
            wait_state(page, 'hidden', 'hidden')

            # the keyboard: its focus entering a part shows it, leaving it hides it. A focus given by script after the mouse
            # (no ring) shows nothing; Tab from there moves within the menu (shown), then on to the strip (shown, the menu
            # hidden); a click in the Terminal takes the focus away from both
            in_part = '() => { const a = document.activeElement; return a ? (a.closest(".side-nav") ? "menu" : a.closest(".ws-strip") ? "tabs" : "") : "" }'
            page.focus('.side-nav .nav-terminal')
            page.wait_for_timeout(REVEAL_MS * 2)
            assert state(page) == ['hidden', 'hidden']
            page.keyboard.press('Tab')
            wait_state(page, 'shown', 'hidden')
            assert page.evaluate(in_part) == 'menu'
            for _ in range(40):
                if page.evaluate(in_part) == 'tabs':
                    break
                page.keyboard.press('Tab')
            assert page.evaluate(in_part) == 'tabs'
            wait_state(page, 'hidden', 'shown')
            page.mouse.click(700, 300)
            wait_state(page, 'hidden', 'hidden')

            # the pins: the strip's, then the menu's; pinned, a part stays and the frame makes room
            page.mouse.move(600, 2)
            wait_state(page, 'hidden', 'shown')
            pin = page.locator('.ws-room-pin')
            assert pin.get_attribute('aria-pressed') == 'false' and pin.get_attribute('aria-label') == 'Pin tabs'
            pin.click()
            wait_state(page, 'hidden', 'pinned')
            assert pin.get_attribute('aria-pressed') == 'true' and pin.get_attribute('title') == 'Unpin tabs'
            page.mouse.move(600, 300)
            page.wait_for_timeout(HIDE_MS * 2)
            assert state(page) == ['hidden', 'pinned'] and rect(page, '.ws-frame.on') == [0, 48, W, H]
            page.mouse.move(1, 300)
            wait_state(page, 'shown', 'pinned')
            mpin = page.locator('.side-nav .side-pin')
            assert mpin.get_attribute('aria-label') == 'Pin menu' and mpin.get_attribute('data-tip') == 'Pin menu'
            mpin.click()
            wait_state(page, 'pinned', 'pinned')
            assert mpin.get_attribute('aria-pressed') == 'true' and mpin.get_attribute('aria-label') == 'Unpin menu'
            assert rect(page, '.ws-frame.on') == [56, 48, W, H] and rect(page, '.ws-strip')[:2] == [56, 0]
            assert json.loads(page.evaluate(f'localStorage.getItem("{KEY}")')) == {'menu': True, 'tabs': True}
            check_ribbon(page, 'terminal, pinned')

            # remembered after a reload
            page.reload()
            page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab', timeout=20000)
            terminal_frame(page)
            wait_state(page, 'pinned', 'pinned')
            assert rect(page, '.ws-frame.on') == [56, 48, W, H]

            # other pages are as before: no room, no pins, the menu and the strip in place
            page.locator('.side-nav .nav-screener').click()
            page.wait_for_function('() => location.pathname === "/screener"')
            wait_state(page, None, None)
            assert page.locator('.side-nav .side-pin').count() == 0 and not page.locator('.ws-room-pin').is_visible()
            assert rect(page, '.side-nav')[:3] == [0, 0, 56] and rect(page, '.ws-frame.on') == [56, 48, W, H]
            check_ribbon(page, 'screener')
            page.locator('.side-nav .nav-terminal').click()
            wait_state(page, 'pinned', 'pinned')

            # unpinned under the pointer, a part stays until the pointer leaves it
            mpin.hover()
            mpin.click()
            assert state(page)[0] == 'shown'
            page.mouse.move(700, 300)
            wait_state(page, 'hidden', 'pinned')
            page.locator('.ws-room-pin').click()
            assert state(page)[1] == 'shown'
            page.mouse.move(700, 300)
            wait_state(page, 'hidden', 'hidden')
            assert json.loads(page.evaluate(f'localStorage.getItem("{KEY}")')) == {'menu': False, 'tabs': False}
            assert rect(page, '.ws-frame.on') == [0, 0, W, H]

            # a second Terminal tab: its new frame is read as well (found when the pointer enters it)
            page.mouse.move(1, 300)
            wait_state(page, 'shown', 'hidden')
            page.locator('.side-nav .nav-terminal').click(modifiers=['Control'])
            page.wait_for_function('() => document.querySelectorAll(".ws-tab").length === 2', timeout=20000)
            page.mouse.move(700, 300)
            wait_state(page, 'hidden', 'hidden')
            page.wait_for_function('() => document.querySelectorAll(".ws-frame").length === 2', timeout=20000)
            page.wait_for_timeout(1500)
            page.mouse.move(700, 320)
            page.mouse.move(1, 320)
            wait_state(page, 'shown', 'hidden')
            page.mouse.move(700, 320)
            wait_state(page, 'hidden', 'hidden')
            # a frame inside the Terminal's frame made after the room started (as a chart of the multi-chart grid is): the
            # pointer going straight from the shown menu into it hides the menu, and its own moves are read once entered
            active = next(f for f in page.frames if '/terminal-app/' in f.url and f.frame_element().evaluate('e => e.classList.contains("on")'))
            active.evaluate("""() => { const i = document.createElement('iframe'); i.id = 'room-cell';
              i.style.cssText = 'position:fixed;left:300px;top:150px;width:500px;height:300px;border:0;z-index:2147483647;background:#fff';
              document.body.appendChild(i); i.contentDocument.body.innerHTML = '<p>a chart cell</p>' }""")
            page.mouse.move(1, 320)
            wait_state(page, 'shown', 'hidden')
            page.mouse.move(30, 320)
            page.mouse.move(500, 300)                                      # one step: from the menu into the cell
            wait_state(page, 'hidden', 'hidden')
            page.mouse.move(1, 320)
            wait_state(page, 'shown', 'hidden')
            page.mouse.move(520, 300, steps=4)
            page.mouse.move(540, 310, steps=4)
            wait_state(page, 'hidden', 'hidden')
            active.evaluate("() => document.getElementById('room-cell').remove()")

            # dark: the ribbon in the dark theme's ink
            page.evaluate('() => localStorage.setItem("edge-auth-monitor-theme", "dark")')
            page.reload()
            page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab', timeout=20000)
            page.mouse.move(700, 300)
            page.mouse.move(1, 300)
            wait_state(page, 'shown', 'hidden')
            dark = check_ribbon(page, 'terminal, dark')
            assert sum(map(int, re.findall(r'\d+', dark['bg'])[:3])) > 600, dark         # a light ink on the dark menu

            # a phone: no menu, no tabs, no room
            small = browser.new_context(viewport={'width': 390, 'height': 844}, ignore_https_errors=True,
                                        storage_state=page.context.storage_state())
            small.route('https://fonts.*/*', lambda route: route.abort())
            phone = small.new_page()
            phone.goto(beta.origin + '/terminal')
            phone.wait_for_function("() => window.Edge && Edge.auth !== null && location.pathname === '/terminal'", timeout=20000)
            phone.wait_for_timeout(1500)
            assert state(phone) == [None, None]
            small.close()
            # errors of the code this change touched: the shell's scripts and the Terminal (the fake API leaves the Screener's
            # page an error of its own, as in tests/test_workspace_tabs_browser.py)
            assert [e for e in errors if re.search(r'/edge-[a-z-]+\.js|/terminal-app/', e)] == [], errors
        finally:
            browser.close()


def test_the_ribbon_at_a_laptops_height_and_a_large_screen(beta):
    """RF29 on the pages of the menu, light and dark, at 1366 x 657 (the buttons squeezed to their 22 px icon: the ribbon
    was a 2 px dash there) and 1440 x 900"""
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=beta.terminal.browser_args())
        try:
            for w, h in ((1366, 657), (1440, 900)):
                for theme in ('light', 'dark'):
                    ctx = context(browser, w, h)
                    ctx.add_init_script(f'try {{ localStorage.setItem("edge-auth-monitor-theme", "{theme}") }} catch {{}}')
                    page = ctx.new_page()
                    page.goto(beta.origin + '/monitor')
                    page.locator('#auth-login').fill('owner')
                    page.locator('#auth-password').fill('local-test-password')
                    page.get_by_role('button', name='Sign In', exact=True).click()
                    page.wait_for_function("() => window.Edge && Edge.auth !== null")
                    page.wait_for_selector('.side-nav > button.active', timeout=20000)
                    check_ribbon(page, f'monitor {w} {theme}')
                    for nav, path in (('nav-screener', '/screener'), ('nav-radar', '/radar')):
                        page.locator(f'.side-nav .{nav}').click()
                        page.wait_for_function('p => location.pathname === p', arg=path)
                        r = check_ribbon(page, f'{path} {w} {theme}')
                        assert r['btnH'] >= 22, r
                    ctx.close()
        finally:
            browser.close()


def test_the_live_site_hides_the_menu_alone(live_site):
    """the live site has no tabs: on its Terminal the menu alone hides, for a visitor and for an account; its pin is
    remembered; the visitor's last button of the menu still ends inside a 657 px window with the pin added"""
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live_site.terminal.browser_args())
        try:
            page = context(browser, W, H).new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e) + ' ' + (e.stack or '')[:600]))
            page.goto(live_site.origin + '/terminal')
            terminal_frame(page)
            wait_state(page, 'hidden', None)
            assert page.locator('.edge-ws').count() == 0
            assert rect(page, '.terminal-page iframe.terminal-frame') == [0, 0, W, H]
            page.mouse.move(500, 300)
            page.mouse.move(1, 300)
            wait_state(page, 'shown', None)
            assert rect(page, '.terminal-page iframe.terminal-frame') == [0, 0, W, H]
            check_ribbon(page, 'live, visitor')
            last = page.evaluate('() => Math.max(...[...document.querySelectorAll(".side-nav button")].map(b => b.getBoundingClientRect().bottom))')
            assert last <= H, last
            page.locator('.side-nav .side-pin').click()
            wait_state(page, 'pinned', None)
            assert rect(page, '.terminal-page iframe.terminal-frame') == [56, 0, W, H]
            page.reload()
            terminal_frame(page)
            wait_state(page, 'pinned', None)
            # an account (registered on the live site) shares this browser's pins
            register(page, live_site, 'ana', 'ana@example.com')
            page.goto(live_site.origin + '/terminal')
            terminal_frame(page)
            wait_state(page, 'pinned', None)
            page.locator('.side-nav .side-pin').click()
            page.mouse.move(700, 300)
            wait_state(page, 'hidden', None)
            assert rect(page, '.terminal-page iframe.terminal-frame') == [0, 0, W, H]
            assert [e for e in errors if re.search(r'/edge-[a-z-]+\.js|/terminal-app/', e)] == [], errors
        finally:
            browser.close()
