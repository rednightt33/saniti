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
Round 5 (the user's answers of 2026-12-19): RF33 / UD499 A the menu on the Terminal dragged wider from its right edge, the
pages' names beside the icons (edge-menu-width); UD489 B a visitor's menu pinned from the start, its pins never stored;
UD490 A (ERRORS M969) the menu scrolls on a short window, its tooltips and account menu whole outside it; RF37 a page's own
shortcut wins over the shell's Alt+T and Alt+W (tests/test_shell_keys.py reads the sources for the same rule).

edge-bff runs on a real local server with the fakes of tests/e2e_people.py and the built pages. Needs EDGE_TEST_POSTGRES_URL,
Playwright with EDGE_TEST_CHROMIUM and the built Terminal and Screener pages."""
import dataclasses
import json
import re

import pytest

from e2e_people import CHROMIUM, PINNED_ROOM as PINNED_ROOM_SCRIPT, ROOT, Live, register

APP = (ROOT / 'static' / 'edge-app.js').read_text()
LABELS = (ROOT / 'static' / 'edge-labels.js').read_text()
_EDGE = re.search(r'ROOM_EDGE = \{ menu: (\d+), tabs: (\d+) \}', APP)
EDGE = {'menu': int(_EDGE.group(1)), 'tabs': int(_EDGE.group(2))}
REVEAL_MS = int(re.search(r'ROOM_REVEAL_MS = (\d+)', APP).group(1))
HIDE_MS = int(re.search(r'ROOM_HIDE_MS = (\d+)', APP).group(1))
KEY = re.search(r'ROOM_KEY = "([^"]+)"', APP).group(1)
# RF33 (UD499 A): the menu's width on the Terminal, dragged from its right edge
_MW = re.search(r'MENU_W = \{ min: (\d+), max: (\d+) \}, MENU_W_KEY = "([^"]+)", MENU_W_STEP = (\d+)', APP)
MENU_MIN, MENU_MAX, MENU_KEY, MENU_STEP = int(_MW.group(1)), int(_MW.group(2)), _MW.group(3), int(_MW.group(4))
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
    on = Live(dataclasses.replace(settings, site='live', guests_enabled=True, visitor_view=False, prelaunch_enabled=False, orc_url='', orc_key=''),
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
    assert (MENU_MIN, MENU_MAX, MENU_KEY, MENU_STEP) == (56, 240, 'edge-menu-width', 16)
    for word in ('pinMenu:"Pin menu"', 'unpinMenu:"Unpin menu"', 'pinTabs:"Pin tabs"', 'unpinTabs:"Unpin tabs"',
                 'resizeMenu:"Resize menu"', 'account:"Account"'):
        assert word in LABELS
    registry = (ROOT / 'shared' / 'edge-session.ts').read_text()
    for key in (KEY, MENU_KEY):                      # both per browser: they are about the screen, not the person
        assert f"{{ key:'{key}', match:'exact', area:'local', kind:'browser'," in registry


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


def test_the_rail_pin_shows_and_hides_the_tabs(beta):
    """EXEC-REFINE-17DEC RF43 (UD508, the user 2026-12-19: "tambahkan menu saja di paling atas ya ... untuk show tab atau hide
    tab atas", the mockup "ok"): at the top of the Terminal's right rail, EDGE's pin of the tabs: "Show tabs" while they hide,
    a click pins them (the frame makes room, the strip's own pin pressed too) and the button reads "Hide tabs" with its bar
    filled; a click again hides them at once, with no pointer holding them"""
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
            page.wait_for_selector('.side-nav > button.active', timeout=20000)
            page.locator('.side-nav .nav-terminal').click()
            page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab', timeout=20000)
            f = terminal_frame(page)
            wait_state(page, 'hidden', 'hidden')
            pin = f.locator('#rpRail .rb-room')
            f.wait_for_function('() => { const b = document.querySelector("#rpRail .rb-room"); return b && !b.hidden }', timeout=10000)
            first = f.evaluate('() => [...document.querySelectorAll("#rpRail > *")].slice(0, 3).map(e => e.className)')
            assert first[:2] == ['rb rb-room', 'rl-sep'], first                       # at the top, set apart by a line
            read = lambda: f.evaluate('() => { const b = document.querySelector("#rpRail .rb-room");'
                                      ' return [b.getAttribute("aria-pressed"), b.getAttribute("aria-label"), b.querySelector(".tip").textContent,'
                                      ' b.title, getComputedStyle(b.querySelector(".room-bar")).fill] }')
            assert read()[:4] == ['false', 'Show tabs', 'Show tabs', ''], read()
            frame0 = rect(page, '.ws-frame.on')
            pin.click()
            wait_state(page, 'hidden', 'pinned')
            got = read()
            assert got[:3] == ['true', 'Hide tabs', 'Hide tabs'] and got[4] not in ('none', ''), got
            assert page.locator('.ws-room-pin').get_attribute('aria-pressed') == 'true'
            assert rect(page, '.ws-frame.on')[1] > frame0[1], (frame0, rect(page, '.ws-frame.on'))   # the frame made room
            assert page.evaluate(f'JSON.parse(localStorage.getItem("{KEY}") || "{{}}").tabs') is True
            pin.click()
            wait_state(page, 'hidden', 'hidden')                                    # at once: no pointer holds the strip
            assert read()[:3] == ['false', 'Show tabs', 'Show tabs'] and rect(page, '.ws-strip')[3] <= 0
            assert errors == [], errors
        finally:
            browser.close()


def test_the_shell_still_hears_the_terminal_after_a_switch_in_place(beta):
    """ERRORS M1093: the Terminal builds a timeframe and (UD604) a ticker in place, in the same frame. What EDGE's shell
    listens for in that frame stays: the rail's button is there, named and working, the window's left edge shows the menu, a
    press in the page closes a menu of the tabs, and Alt + W closes the tab"""
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=beta.terminal.browser_args())
        try:
            page = context(browser, W, H).new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e) + ' ' + (e.stack or '')[:600]))
            sign_in_beta(page, beta.origin)
            f = open_terminal_tab(page)
            wait_state(page, 'hidden', 'hidden')
            there = '() => { const b = document.querySelector("#rpRail .rb-room"); return b && !b.hidden && b.getAttribute("aria-label") === "Show tabs" }'
            f.wait_for_function(there, timeout=10000)
            f.evaluate('() => { window.__same = true }')
            ticker = f.evaluate('() => window.__mcChart.ctx.SYMBOL')
            other = 'TLKM' if ticker != 'TLKM' else 'BBCA'
            stands = '([t, tf]) => window.__mcChart?.ctx?.SYMBOL === t && window.__mcChart.ctx.M.tf === tf && !document.querySelector(".ml-switch,.ml-first")'
            for what in ('timeframe', 'ticker'):
                if what == 'timeframe':
                    f.click('#timeframeGroup button[data-timeframe="W"]')
                else:
                    f.evaluate('t => window.__mcChart.pick(t)', other)
                f.wait_for_function(stands, arg=[ticker if what == 'timeframe' else other, 'W'], timeout=15000)
                assert f.evaluate('() => window.__same') is True, f'{what}: built in place, not loaded again'
                f.wait_for_function(there, timeout=3000)
                f.locator('#rpRail .rb-room').click()
                wait_state(page, 'hidden', 'pinned')
                f.locator('#rpRail .rb-room').click()
                wait_state(page, 'hidden', 'hidden')
                reveal(page)
                assert page.evaluate('() => document.documentElement.getAttribute("data-room-menu")') == 'shown', what
                page.mouse.move(700, 400)
                wait_state(page, 'hidden', 'hidden')
            # a menu of the strip closes with a press in the page, and Alt + W, which the Terminal leaves to EDGE, closes the tab
            f.locator('#rpRail .rb-room').click()
            wait_state(page, 'hidden', 'pinned')
            page.locator('.edge-ws .ws-tab.on').click(button='right')
            page.wait_for_selector('.edge-ws .ws-menu', timeout=3000)
            f.locator('.chart-wrap').click(position={'x': 300, 'y': 200})
            page.wait_for_selector('.edge-ws .ws-menu', state='detached', timeout=3000)
            page.keyboard.press('Alt+w')
            page.wait_for_function('() => !document.querySelector("iframe.terminal-frame")', timeout=3000)
            assert errors == [], errors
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
    """the live site has no tabs: on its Terminal the menu alone hides for an account; UD489 B (the user 2026-12-19: "B untuk
    pengunjung, menu dipin sejak awal"): a visitor finds it pinned at every start, its Sign in at once, and the visitor's
    pin changes are this page's only, never written over the pins an account keeps in this browser; every button of the
    visitor's menu reachable in a 657 px window"""
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live_site.terminal.browser_args())
        try:
            page = context(browser, W, H).new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e) + ' ' + (e.stack or '')[:600]))
            stored = lambda: page.evaluate(f'localStorage.getItem("{KEY}")')
            frame_box = lambda: rect(page, '.terminal-page iframe.terminal-frame')
            # a visitor: pinned from the start, the Terminal beside it, Sign in on screen without a reveal
            page.goto(live_site.origin + '/terminal')
            f = terminal_frame(page)
            wait_state(page, 'pinned', None)
            # RF43: no tabs on the live site, so no tabs pin at the top of the Terminal's rail
            assert f.evaluate('() => { const b = document.querySelector("#rpRail .rb-room"); return !!b && b.hidden }')
            assert page.locator('.edge-ws').count() == 0
            assert frame_box() == [56, 0, W, H] and rect(page, '.side-nav')[:3] == [0, 0, 56]
            pin = page.locator('.side-nav .side-pin')
            assert pin.get_attribute('aria-pressed') == 'true' and pin.get_attribute('aria-label') == 'Unpin menu'
            box = page.locator('.side-nav .side-signin').bounding_box()
            assert 0 <= box['y'] and box['y'] + box['height'] <= H, box      # on screen at once, no scroll
            check_ribbon(page, 'live, visitor')
            assert stored() is None                          # nothing written for a visitor
            # the visitor unpins: the menu hides as an account's does, for this page; nothing is stored
            pin.click()
            page.mouse.move(700, 300)
            wait_state(page, 'hidden', None)
            assert frame_box() == [0, 0, W, H] and stored() is None
            page.mouse.move(1, 300)
            wait_state(page, 'shown', None)
            check_ribbon(page, 'live, visitor shown')
            # the next start is pinned again (UD489 B: "dipin sejak awal")
            page.reload()
            terminal_frame(page)
            wait_state(page, 'pinned', None)
            assert frame_box() == [56, 0, W, H] and stored() is None
            # an account (registered on the live site) keeps RF30: hidden until it pins, its pins kept in this browser
            register(page, live_site, 'ana', 'ana@example.com')
            page.goto(live_site.origin + '/terminal')
            terminal_frame(page)
            wait_state(page, 'hidden', None)
            assert frame_box() == [0, 0, W, H]
            page.mouse.move(500, 300)
            page.mouse.move(1, 300)
            wait_state(page, 'shown', None)
            page.locator('.side-nav .side-pin').click()
            wait_state(page, 'pinned', None)
            assert frame_box() == [56, 0, W, H] and json.loads(stored()) == {'menu': True, 'tabs': False}
            page.locator('.side-nav .side-pin').click()
            page.mouse.move(700, 300)
            wait_state(page, 'hidden', None)
            assert json.loads(stored()) == {'menu': False, 'tabs': False}
            # signed out, the visitor again: pinned whatever the account kept, and the visitor's unpin leaves it as it was
            page.evaluate('() => Edge.signout()')
            page.goto(live_site.origin + '/terminal')
            terminal_frame(page)
            wait_state(page, 'pinned', None)
            page.locator('.side-nav .side-pin').click()
            page.mouse.move(700, 300)
            wait_state(page, 'hidden', None)
            assert json.loads(stored()) == {'menu': False, 'tabs': False}
            assert [e for e in errors if re.search(r'/edge-[a-z-]+\.js|/terminal-app/', e)] == [], errors
        finally:
            browser.close()


def sign_in_beta(page, origin):
    page.goto(origin + '/monitor')
    page.locator('#auth-login').fill('owner')
    page.locator('#auth-password').fill('local-test-password')
    page.get_by_role('button', name='Sign In', exact=True).click()
    page.wait_for_function("() => window.Edge && Edge.auth !== null")
    page.wait_for_selector('.side-nav > button.active', timeout=20000)


def open_terminal_tab(page):
    page.locator('.side-nav .nav-terminal').click()
    page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab', timeout=20000)
    return terminal_frame(page)


def reveal(page):
    """the pointer rests at the window's left edge until the menu shows (over the Terminal's frame)"""
    for _ in range(10):
        page.mouse.move(500, 300)
        page.mouse.move(1, 300)
        try:
            page.wait_for_function('() => document.documentElement.getAttribute("data-room-menu") === "shown"', timeout=900)
            break
        except Exception:  # noqa: BLE001 - the frame's document was still loading: once more
            continue
    page.wait_for_timeout(260)


def menu(page):
    """the menu's measures: its width, its names shown, the stored width, the Terminal icon's middle, every name cut"""
    return page.evaluate('''k => { const n = document.querySelector(".side-nav"), b = n.getBoundingClientRect(), html = document.documentElement;
      const ic = n.querySelector(".nav-terminal svg").getBoundingClientRect();
      const names = [...n.querySelectorAll(".side-label")].filter(l => getComputedStyle(l).display !== "none");
      return { w: b.width, names: html.getAttribute("data-room-names"), shown: names.length, stored: localStorage.getItem(k),
               icon: (ic.left + ic.right) / 2, iconY: (ic.top + ic.bottom) / 2,
               cut: names.filter(l => l.scrollWidth > l.clientWidth + 0.5).map(l => l.textContent),
               outside: names.filter(l => l.getBoundingClientRect().right > b.right - 8).map(l => l.textContent),
               room: getComputedStyle(html).getPropertyValue("--side-room").trim(), valuenow: n.querySelector(".side-edge")?.getAttribute("aria-valuenow") } }''', MENU_KEY)


def drag_edge(page, to_x, y=330, steps=12, up=True):
    edge = page.locator('.side-nav .side-edge').bounding_box()
    x0 = edge['x'] + edge['width'] / 2
    page.mouse.move(x0, y)
    page.mouse.down()
    for i in range(1, steps + 1):
        page.mouse.move(x0 + (to_x - x0) * i / steps, y)
    if up:
        page.mouse.up()
    return x0


def test_the_menu_widens_on_the_terminal(beta):
    """RF33 (the user 2026-12-19: "untuk hovereted menu terminal harus bisa juga di resize ya, lebih kurang sama spt
    expandable panel, panel kanan terminal"; UD499 A): the menu, shown or pinned, dragged wider from its right edge (the
    Terminal's right panel's edge: 7 px, col-resize, a double-click back), the names beside the icons once every one fits
    whole, no icon moving, the width kept by the browser; a pinned menu's room follows once the drag ends; the drag applied
    once per animation frame (M972: at a 4x slower processor at most one long task in two moves, at most 25 ms of layout
    and style per move); no edge and no names on another page"""
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=beta.terminal.browser_args())
        try:
            page = context(browser, W, H).new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e) + ' ' + (e.stack or '')[:600]))
            sign_in_beta(page, beta.origin)
            open_terminal_tab(page)
            wait_state(page, 'hidden', 'hidden')
            reveal(page)
            narrow = menu(page)
            assert narrow['w'] == MENU_MIN and narrow['names'] is None and narrow['shown'] == 1    # only the upright "Statistics"
            # the edge: the Terminal's right panel's (7 px at the menu's right edge, the col-resize cursor, a separator)
            edge = page.locator('.side-nav .side-edge')
            assert rect(page, '.side-nav .side-edge') == [MENU_MIN - 7, 0, MENU_MIN, H]
            assert edge.get_attribute('role') == 'separator' and edge.get_attribute('aria-label') == 'Resize menu'
            assert edge.evaluate('e => getComputedStyle(e).cursor') == 'col-resize'
            assert (edge.get_attribute('aria-valuemin'), edge.get_attribute('aria-valuemax')) == (str(MENU_MIN), str(MENU_MAX))
            line = lambda: edge.evaluate('e => getComputedStyle(e, "::after").backgroundColor')
            page.mouse.move(MENU_MIN - 3, 330)
            page.wait_for_timeout(200)
            assert line() not in ('rgba(0, 0, 0, 0)', 'transparent'), line()          # the 2 px line under the pointer
            # the names' width (every name whole) is measured: below it the menu widens with icons only
            names_at = page.evaluate('() => { const ls = [...document.querySelectorAll(".side-nav .side-label")]; const c = document.createElement("canvas").getContext("2d");'
                                     ' const f = getComputedStyle(document.querySelector(".side-nav")).getPropertyValue("--side-name-font").trim();'
                                     ' return Math.ceil(47.5 + 18.5 + Math.max(...ls.map(l => { c.font = (l.closest(".side-brand") ? 700 : 500) + " " + f; return c.measureText(l.textContent).width }))) }')
            assert MENU_MIN + 40 < names_at < MENU_MAX, names_at
            x0 = drag_edge(page, names_at - 20, up=False)              # the edge keeps the pointer's offset in its 7 px
            page.wait_for_timeout(120)
            mid = menu(page)
            # while dragged the shown menu stays (the pointer is over the Terminal's frame now), over the page
            assert state(page) == ['shown', 'hidden'] and rect(page, '.ws-frame.on') == [0, 0, W, H]
            assert mid['w'] == round(MENU_MIN + names_at - 20 - x0) < names_at and mid['names'] is None and mid['shown'] == 1, mid
            # wider without the names: the icons stay in their column, the selected ribbon at the menu's edge
            assert abs(mid['icon'] - narrow['icon']) <= 0.5, (narrow, mid)
            check_ribbon(page, 'terminal, wider without names')
            page.mouse.move(MENU_MAX + 60, 330, steps=6)                 # past the widest: it stops there
            page.wait_for_timeout(120)
            wide = menu(page)
            assert wide['w'] == MENU_MAX and wide['names'] == 'on' and wide['cut'] == [] and wide['outside'] == [], wide
            # no icon moves across (each stays in its 40 px box); down, the rows under the upright Statistics rise by what
            # its name lying flat gives back
            assert abs(wide['icon'] - narrow['icon']) <= 0.5 and wide['iconY'] < narrow['iconY'], (narrow, wide)
            page.mouse.up()
            page.wait_for_timeout(HIDE_MS * 2)
            # let go beyond the menu: it hides as when the pointer leaves it; the width is kept by the browser
            wait_state(page, 'hidden', 'hidden')
            assert menu(page)['stored'] == str(MENU_MAX) and menu(page)['valuenow'] == str(MENU_MAX)
            reveal(page)
            check_ribbon(page, 'terminal, wide')
            # a named button shows no tooltip of the same words; the shown names are the tooltips' words
            page.locator('.side-nav .nav-screener').hover()
            page.wait_for_timeout(100)
            assert not page.locator('.side-tip').is_visible()
            assert page.locator('.side-nav .nav-screener .side-label').inner_text() == page.locator('.side-nav .nav-screener').get_attribute('data-tip')
            # a double-click on the edge: icons only again, kept
            page.mouse.move(MENU_MAX - 3, 330)
            page.mouse.dblclick(MENU_MAX - 3, 330)
            page.wait_for_function(f'() => document.querySelector(".side-nav").getBoundingClientRect().width === {MENU_MIN}')
            back = menu(page)
            assert back['names'] is None and back['stored'] == str(MENU_MIN) and abs(back['icon'] - narrow['icon']) <= 0.5
            page.locator('.side-nav .nav-screener').hover()
            page.wait_for_selector('.side-tip', state='visible')
            tip, btn = rect(page, '.side-tip'), rect(page, '.side-nav .nav-screener')
            assert tip[0] == btn[2] + 12 and page.locator('.side-tip').inner_text() == 'Screener', (tip, btn)

            # M972: the drag at a 4x slower processor, the shown menu (60 moves)
            cdp = page.context.new_cdp_session(page)
            cdp.send('Performance.enable')
            metrics = lambda: {m['name']: m['value'] for m in cdp.send('Performance.getMetrics')['metrics']}
            page.evaluate('() => { window.__lt = 0; new PerformanceObserver(l => { window.__lt += l.getEntries().length }).observe({ type: "longtask" }) }')
            reveal(page)
            cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
            page.mouse.move(MENU_MIN - 3, 330)
            page.wait_for_timeout(150)
            m0 = metrics()
            page.mouse.down()
            for i in range(1, 61):
                page.mouse.move(MENU_MIN - 3 + i * 3, 330)
            page.mouse.up()
            page.wait_for_timeout(400)
            m1, lt = metrics(), page.evaluate('window.__lt')
            cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
            per_move = ((m1['LayoutDuration'] - m0['LayoutDuration']) + (m1['RecalcStyleDuration'] - m0['RecalcStyleDuration'])) * 1000 / 60
            assert lt <= 30 and per_move <= 25, (lt, per_move)
            assert menu(page)['w'] == min(MENU_MAX, MENU_MIN + 180), menu(page)

            # the keyboard on the edge: the arrows by 16 px, Home icons only, End the widest
            page.locator('.side-nav .side-edge').focus()
            page.keyboard.press('Home')
            assert menu(page)['w'] == MENU_MIN
            page.keyboard.press('ArrowRight')
            page.keyboard.press('ArrowRight')
            assert menu(page)['w'] == MENU_MIN + 2 * MENU_STEP and menu(page)['stored'] == str(MENU_MIN + 2 * MENU_STEP)
            page.keyboard.press('End')
            assert menu(page)['w'] == MENU_MAX and menu(page)['names'] == 'on'
            page.keyboard.press('ArrowLeft')
            assert menu(page)['w'] == MENU_MAX - MENU_STEP
            page.mouse.click(700, 300)
            wait_state(page, 'hidden', 'hidden')

            # pinned: the page keeps its room while the edge moves (the menu over it), and takes the new room once let go
            reveal(page)
            page.locator('.side-nav .side-pin').click()
            wait_state(page, 'pinned', 'hidden')
            page.mouse.dblclick(page.locator('.side-nav .side-edge').bounding_box()['x'] + 3, 330)
            page.wait_for_function(f'() => document.querySelector(".side-nav").getBoundingClientRect().width === {MENU_MIN}')
            page.wait_for_timeout(200)
            assert rect(page, '.ws-frame.on') == [MENU_MIN, 0, W, H]
            x0 = drag_edge(page, 200 - 3.5, up=False)                  # grabbed 3.5 px inside the edge
            page.wait_for_timeout(120)
            assert menu(page)['w'] == 200 and rect(page, '.ws-frame.on') == [MENU_MIN, 0, W, H], (x0, menu(page))
            assert '28px' in page.evaluate('() => getComputedStyle(document.querySelector(".side-nav")).boxShadow')   # over the page
            page.mouse.up()
            page.wait_for_timeout(200)
            assert rect(page, '.ws-frame.on') == [200, 0, W, H] and menu(page)['room'] == '200px'
            # narrowed while pinned: no blank strip meanwhile (the menu stays as wide as the page's room, its edge's line at
            # the new width), then the menu and the page take the new width
            drag_edge(page, 120 - 3.5, up=False)
            page.wait_for_timeout(120)
            assert menu(page)['w'] == 200 and rect(page, '.ws-frame.on') == [200, 0, W, H], menu(page)
            assert rect(page, '.side-nav .side-edge')[2] == 120 and menu(page)['valuenow'] == '120'
            assert abs(menu(page)['icon'] - narrow['icon']) <= 0.5      # the edge's line passes no icon
            check_ribbon(page, 'terminal, pinned, narrowed while dragged')
            page.mouse.up()
            page.wait_for_timeout(200)
            assert menu(page)['w'] == 120 and rect(page, '.ws-frame.on') == [120, 0, W, H]
            x0 = drag_edge(page, 200 - 3.5)
            page.wait_for_timeout(200)
            assert menu(page)['w'] == 200 and rect(page, '.ws-frame.on') == [200, 0, W, H]
            # remembered after a reload, pinned at its width
            page.reload()
            page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab', timeout=20000)
            terminal_frame(page)
            wait_state(page, 'pinned', 'hidden')
            assert rect(page, '.ws-frame.on') == [200, 0, W, H] and menu(page)['w'] == 200
            # another page: the menu as on every page (56 px, no edge, no names), the room's width not applied
            page.locator('.side-nav .nav-screener').click()
            page.wait_for_function('() => location.pathname === "/screener"')
            wait_state(page, None, None)
            assert rect(page, '.side-nav')[:3] == [0, 0, MENU_MIN] and page.locator('.side-nav .side-edge').count() == 0
            assert page.locator('.side-nav .side-label').count() == 0 and rect(page, '.ws-frame.on')[0] == MENU_MIN
            assert page.evaluate('() => getComputedStyle(document.documentElement).getPropertyValue("--side-w")') == ''
            # back on the Terminal: its width again
            page.locator('.side-nav .nav-terminal').click()
            wait_state(page, 'pinned', 'hidden')
            assert menu(page)['w'] == 200 and rect(page, '.ws-frame.on') == [200, 0, W, H]
            assert [e for e in errors if re.search(r'/edge-[a-z-]+\.js|/terminal-app/', e)] == [], errors
        finally:
            browser.close()


def scroll_measure(page):
    return page.evaluate('''() => { const n = document.querySelector(".side-nav"), last = [...n.querySelectorAll("button")].at(-1).getBoundingClientRect();
      return { ch: n.clientHeight, sh: n.scrollHeight, top: n.scrollTop, last: last.bottom, page: document.scrollingElement.scrollHeight - innerHeight,
               bar: parseFloat(getComputedStyle(n, "::after").height), sysbar: n.offsetWidth - n.clientWidth } }''')


def check_short_window(page, where, h):
    """a menu too long for the window scrolls inside itself (a menu that fits does not); every button is reached; its
    tooltip and its account menu are whole outside it; the page never scrolls. Returns whether the menu scrolled"""
    m = scroll_measure(page)
    scrolls = m['sh'] > m['ch']
    assert m['ch'] == h and m['sysbar'] == 0 and m['page'] <= 0, (where, m)
    box = page.locator('.side-nav').bounding_box()
    page.mouse.move(box['x'] + 28, 300)
    if scrolls:
        page.mouse.wheel(0, 2000)
        page.wait_for_function('() => { const n = document.querySelector(".side-nav"); return n.scrollTop >= n.scrollHeight - n.clientHeight - 1 }')
    page.mouse.move(box['x'] + 28, 320)
    page.wait_for_timeout(250)
    m = scroll_measure(page)
    assert m['last'] <= h + 0.5 and (m['bar'] >= 24 if scrolls else m['bar'] == 0), (where, m)   # the account button whole; the thin bar
    # a tooltip beside its button, outside the menu, whole in the window
    page.locator('.side-nav .side-actions button[aria-label="Settings"]').hover()
    page.wait_for_selector('.side-tip', state='visible')
    tip, btn, nav = rect(page, '.side-tip'), rect(page, '.side-nav .side-actions button[aria-label="Settings"]'), rect(page, '.side-nav')
    assert tip[0] == btn[2] + 12 and tip[0] > nav[2] and tip[3] <= h and abs((tip[1] + tip[3]) / 2 - (btn[1] + btn[3]) / 2) <= 1, (where, tip, btn)
    assert page.evaluate('() => document.querySelector(".side-tip").parentElement === document.body')
    # the account menu, opened at the bottom, whole and on top (not cut by the menu's scroll box)
    page.get_by_role('button', name='Account menu').click()
    page.wait_for_selector('.side-nav .account-menu', state='visible')
    acc = page.evaluate('''() => { const m = document.querySelector(".side-nav .account-menu"), r = m.getBoundingClientRect();
      const hit = document.elementFromPoint((r.left + r.right) / 2, r.bottom - 12);
      return { r: [r.left, r.top, r.right, r.bottom], hit: !!hit && m.contains(hit), nav: document.querySelector(".side-nav").getBoundingClientRect().right } }''')
    assert acc['hit'] and acc['r'][0] >= acc['nav'] and acc['r'][1] >= 0 and acc['r'][3] <= h, (where, acc)
    page.keyboard.press('Escape')
    page.wait_for_selector('.side-nav .account-menu', state='detached')
    page.evaluate('() => { document.querySelector(".side-nav").scrollTop = 0 }')
    return scrolls


def check_menu_spacing(page, where):
    """UD1024 A (the user 2026-12-29: "jaraknya dempet2 tidak seperti nomor 2"): from one icon to the next 40 px, among the pages as in the group
    under them, whatever the window's height; every icon and the account's circle on one line; the logo and the group stay while the pages scroll"""
    m = page.evaluate("""() => { const n = document.querySelector(".side-nav"), mid = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.height] };
      const steps = l => l.slice(1).map((v, i) => +(v[1] - l[i][1]).toFixed(1)), pages = [...n.querySelectorAll(":scope > button[class*=nav-]")].map(mid), low = [...n.querySelectorAll(".side-actions > button")].map(mid);
      const held = () => [".side-brand .brand-mark", ".side-actions"].map(s => Math.round(n.querySelector(s).getBoundingClientRect().top)), at = n.scrollTop, a = held(); n.scrollTop = 9999; const b = held(); n.scrollTop = at;
      return { pages: steps(pages), low: steps(low), h: [...new Set([...pages, ...low].map(v => v[2]))], x: [...pages, ...low, mid(n.querySelector(".side-account .avatar")), mid(n.querySelector(".brand-mark"))].map(v => v[0]), a, b } }""")
    assert set(m['pages']) == set(m['low']) == {40} and m['h'] == [36], (where, m)
    assert max(m['x']) - min(m['x']) <= .5, (where, m['x'])
    assert m['a'] == m['b'], (where, m)
    # at the top, before any scroll or pointer: the shadow over the group's line while more pages lie under it, none under the logo
    page.mouse.move(700, 400)
    page.wait_for_function('() => { const n = document.querySelector(".side-nav"), o = (s, p) => getComputedStyle(n.querySelector(s), p).opacity, more = n.scrollHeight > n.clientHeight + 1; return n.scrollTop > 1 || (o(".side-brand", "::after") === "0" && o(".side-actions", "::before") === (more ? "1" : "0")) }')


def test_the_menu_scrolls_on_a_short_window(beta):
    """UD490 A (the user 2026-12-19: "A menu bisa digulir"; ERRORS M969): on a window too short for the menu, on every page,
    the menu scrolls inside itself (no system scrollbar: a thin bar under the pointer, a soft shadow at the side where more
    lies), its tooltips and the account menu show whole outside
    it; a tall window: nothing scrolls. Measured at 1366 x 657 (the Monitor, the Terminal shown), 1152 x 720 (the Screener, the Terminal pinned), and
    1920 x 1080"""
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=beta.terminal.browser_args())
        try:
            for w, h in ((1366, 657), (1152, 720)):
                for theme in ('light', 'dark'):
                    ctx = context(browser, w, h)
                    ctx.add_init_script(f'try {{ localStorage.setItem("edge-auth-monitor-theme", "{theme}") }} catch {{}}')
                    page = ctx.new_page()
                    errors = []
                    page.on('pageerror', lambda e: errors.append(str(e) + ' ' + (e.stack or '')[:600]))
                    sign_in_beta(page, beta.origin)
                    # UD1024 A: no window squeezes a button (they went down to 22 px before); what does not fit scrolls
                    check_menu_spacing(page, f'monitor {w}x{h} {theme}')
                    # ERRORS M969 as measured: the beta admin's menu ran past 657 px on every page, past 720 px on the
                    # Terminal (its pin and its Statistics): those scroll now
                    # Since the AI Screener (UD929) the beta's menu has one lab tab more and runs past 720 px on the Monitor too: at
                    # 720 the number of lab tabs decides, under 700 it always scrolls, and at 1080 (below) nothing does (ERRORS M1469)
                    assert check_short_window(page, f'monitor {w}x{h} {theme}', h) or h >= 700
                    page.locator('.side-nav .nav-screener').click()
                    page.wait_for_function('() => location.pathname === "/screener"')
                    assert check_short_window(page, f'screener {w}x{h} {theme}', h) or h >= 700
                    check_ribbon(page, f'screener {w}x{h} {theme}')
                    open_terminal_tab(page)
                    wait_state(page, 'hidden', 'hidden')
                    reveal(page)
                    check_menu_spacing(page, f'terminal shown {w}x{h} {theme}')
                    assert check_short_window(page, f'terminal shown {w}x{h} {theme}', h)
                    assert state(page)[0] == 'shown'                              # it stayed while scrolled and used
                    page.locator('.side-nav .side-pin').click()
                    wait_state(page, 'pinned', 'hidden')
                    assert check_short_window(page, f'terminal pinned {w}x{h} {theme}', h)
                    page.locator('.side-nav .side-pin').click()
                    assert [e for e in errors if re.search(r'/edge-[a-z-]+\.js|/terminal-app/', e)] == [], errors
                    ctx.close()
            # a tall window: the menu fits, nothing scrolls, no bar, no shadow at its ends
            ctx = context(browser, 1920, 1080)
            page = ctx.new_page()
            sign_in_beta(page, beta.origin)
            page.mouse.move(28, 300)
            page.wait_for_timeout(250)
            m = scroll_measure(page)
            assert m['sh'] == m['ch'] and m['bar'] == 0 and m['sysbar'] == 0, m
            check_menu_spacing(page, 'monitor 1920x1080')
            # the open page's button is in view after a reload and after the window shrinks, between the logo and the lower group
            last = page.locator('.side-nav > button[class*=nav-]').last
            last.click()
            page.wait_for_function('() => document.querySelector(".side-nav > button[class*=nav-]:nth-last-child(1 of button[class*=nav-])").getAttribute("aria-current") === "page"')
            for again in (lambda: page.set_viewport_size({'width': 1366, 'height': 657}), page.reload):
                again()
                page.wait_for_function('() => { const n = document.querySelector(".side-nav"), g = n?.querySelector(".side-actions"), p = n?.querySelector(":scope > [aria-current=page]"); if (!g || !p) return false; const a = p.getBoundingClientRect(); return n.scrollTop > 0 && a.bottom <= g.getBoundingClientRect().top && a.top >= n.querySelector(".side-brand").getBoundingClientRect().bottom }')
            page.wait_for_function('() => { const n = document.querySelector(".side-nav"); return getComputedStyle(n.querySelector(".side-brand"), "::after").opacity === "1" && getComputedStyle(n.querySelector(".side-actions"), "::before").opacity === "0" }')
            # the keyboard: a button it reaches is not left under the logo or the lower group
            page.locator('.side-nav > button.side-brand').focus()
            for _ in range(page.locator('.side-nav > button[class*=nav-]').count()):
                page.keyboard.press('Tab')
                hit = page.evaluate('() => { const a = document.activeElement, r = a.getBoundingClientRect(); return a.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 3)) && a.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 3)) }')
                assert hit, page.evaluate('() => document.activeElement.getAttribute("aria-label")')
            page.wait_for_function('() => { const t = document.querySelector(".side-tip"), a = document.activeElement, r = a.getBoundingClientRect(), b = t?.getBoundingClientRect(); return t && !t.hidden && t.textContent === a.dataset.tip && Math.abs(b.top + b.height / 2 - r.top - r.height / 2) <= 1 }')      # its words beside it, the scroll of the focus included
            # a window too low for the logo and the group beside the pages: the whole menu scrolls
            page.set_viewport_size({'width': 1366, 'height': 500})
            page.mouse.move(28, 200)
            page.mouse.wheel(0, 3000)
            page.wait_for_function('() => { const n = document.querySelector(".side-nav"); return n.scrollTop > 0 && n.scrollTop >= n.scrollHeight - n.clientHeight - 1 && n.querySelector(".side-brand").getBoundingClientRect().bottom < 0 }')
            ctx.close()
        finally:
            browser.close()


def test_a_pages_own_shortcut_wins_over_the_shells(beta):
    """RF37 (the user 2026-12-19: "Bug di terminal, alt + T malah nambah tab, bukannya trend line"): inside a page the page's
    own shortcut wins; the shell's Alt+T (a new tab) and Alt+W (close the tab) act only on a key the page did not take:
    on the Terminal Alt+T arms the trend line and opens no tab; on the Screener (no Alt+T of its own) Alt+T opens a tab,
    and in the shell itself too; Alt+W closes a tab unless the page took it, a handler the page adds late included"""
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=beta.terminal.browser_args())
        try:
            ctx = context(browser, 1440, 900)
            ctx.add_init_script(PINNED_ROOM_SCRIPT)
            page = ctx.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e) + ' ' + (e.stack or '')[:600]))
            sign_in_beta(page, beta.origin)
            term = open_terminal_tab(page)
            count = lambda: page.locator('.ws-tab').count()
            n = count()
            term.wait_for_selector('.dr-btn[data-tool="trend-line"]', timeout=20000)
            armed = lambda: term.evaluate('() => document.querySelector(".dr-btn[data-tool=\'trend-line\']").getAttribute("aria-pressed")')
            assert armed() == 'false'
            page.mouse.click(700, 300)                                           # the focus in the Terminal's chart
            assert page.evaluate('() => document.activeElement?.tagName') == 'IFRAME' and term.evaluate('() => document.hasFocus()')
            page.keyboard.press('Alt+t')
            page.wait_for_timeout(500)
            assert count() == n and armed() == 'true'                            # the trend line, no new tab
            page.keyboard.press('Escape')
            # the Screener has no Alt+T: the shell opens a tab
            page.locator('.side-nav .nav-screener').click()
            page.wait_for_function('() => location.pathname === "/screener"')
            page.wait_for_function('() => [...document.querySelectorAll(".ws-frame.on")].some(f => /screener-app/.test(f.src) && f.contentDocument?.readyState === "complete")', timeout=20000)
            # the shell reads a tab page's keys from its frame's load (watchFrame), and hides the tab's ring after it
            page.wait_for_function('() => document.querySelector(".ws-load")?.hidden === true', timeout=20000)
            scr = next(f for f in page.frames if '/screener-app/' in f.url)
            # the focus in the Screener's page, on no text field (a text field keeps Alt+T and Alt+W its own)
            focus_page = lambda: page.evaluate('() => { const f = document.querySelector(".ws-frame.on"); f.contentDocument.activeElement?.blur?.(); f.focus();'
                                               ' return document.activeElement?.tagName + ":" + f.contentDocument.activeElement?.tagName }')
            assert focus_page() == 'IFRAME:BODY'
            page.keyboard.press('Alt+t')
            page.wait_for_function('k => document.querySelectorAll(".ws-tab").length === k', arg=n + 1)
            page.wait_for_function('() => document.activeElement && document.activeElement.matches(".ws-ntp input")', timeout=2000)
            # Alt+W in the shell itself (the new tab's own page): closes it
            page.keyboard.press('Alt+w')
            page.wait_for_function('k => document.querySelectorAll(".ws-tab").length === k', arg=n)
            # in the shell's own document Alt+T opens a tab too
            page.focus('.ws-add')
            page.keyboard.press('Alt+t')
            page.wait_for_function('k => document.querySelectorAll(".ws-tab").length === k', arg=n + 1)
            page.keyboard.press('Alt+w')
            page.wait_for_function('k => document.querySelectorAll(".ws-tab").length === k', arg=n)
            # a key the Screener page takes late (a handler added now, on its document, after the shell's own listener):
            # the page's, the tab stays; without it the shell closes the tab
            scr = next(f for f in page.frames if '/screener-app/' in f.url)
            scr.evaluate("""() => { window.__took = 0; window.__altW = e => { if (e.altKey && e.code === 'KeyW') { e.preventDefault(); window.__took++ } };
              document.addEventListener('keydown', window.__altW) }""")
            assert focus_page() == 'IFRAME:BODY'
            page.keyboard.press('Alt+w')
            page.wait_for_timeout(400)
            assert count() == n and scr.evaluate('window.__took') == 1
            scr.evaluate("() => document.removeEventListener('keydown', window.__altW)")
            assert page.locator('.ws-tab.on').get_attribute('title').startswith('Screener')
            page.keyboard.press('Alt+w')
            # the Screener's tab closed (the last tab gives way to a new tab's page)
            page.wait_for_function('() => !document.querySelector(".ws-tab.on")?.title.startsWith("Screener")', timeout=5000)
            assert [e for e in errors if re.search(r'/edge-[a-z-]+\.js|/terminal-app/', e)] == [], errors
        finally:
            browser.close()
