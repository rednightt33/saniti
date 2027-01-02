"""EXEC-SYNC-15DES step 3, in a browser: the rail and the address follow the tab states (tests/test_tab_states.py holds
the rule; static/edge-client.js Edge.tabState reads it). After the rights change 20261215_052 the Backtest is not in the
rail and its address leads away for a visitor, a Free and a Paid account; the Leaderboard is a card for the visitor and
the default plan and absent for a plan that holds nothing of it.

What each kind of user must see is derived from its own plan rows (app/principal.py tab_state), never listed here."""
import dataclasses

import pytest

playwright = pytest.importorskip('playwright.sync_api')

from app.principal import ABSENT, EXAMPLE, LOCKED, OPEN  # noqa: E402
from e2e_people import CHROMIUM, ROOT, Live, browser_context, db, shell_navigate, sign_in, terminal_drawn  # noqa: E402
from test_3e_locked_tabs_browser import locked_tab  # noqa: E402
from test_guest_browser import CONTACT  # noqa: E402
from test_principal import make_user  # noqa: E402
from test_tab_states import backtest_removed, state_of  # noqa: E402,F401

PASSWORD = 'a long enough password'


@pytest.fixture
def live_site(settings, store, monkeypatch, backtest_removed):  # noqa: F811
    if not CHROMIUM:
        pytest.skip('no Chromium for the browser tests (EDGE_TEST_CHROMIUM)')
    if not (ROOT / 'static' / 'terminal-app' / 'index.html').is_file():
        pytest.skip('the Terminal page is not built (cd apps/edge-bff/terminal && npm run build)')
    on = Live(dataclasses.replace(settings, site='live', guests_enabled=True, visitor_view=False, orc_url='', orc_key='',
                                  upgrade_contact=CONTACT, screener_table_url='http://127.0.0.1:9', screener_table_key='k' * 40), store, monkeypatch)
    on.terminal.apply_header = True
    try:
        yield on
    finally:
        on.close()


def rail_routes(page):
    """The rail's entries as the labels file names them, mapped back to their routes. A site without the current Screener names the new one
    "Screener" (static/edge-app.js `pagesNav`, EXEC-LIVE-PARITY stage 2)."""
    page.locator('nav.side-nav').first.wait_for(timeout=15000)
    names = page.evaluate('''() => Object.fromEntries(Object.entries(EdgeLabels).filter(([, v]) => v && typeof v.nav === "string")
        .filter(([k]) => k !== "screener" || Edge.tabState(k) !== "absent").map(([k, v]) => [k === "screener2" && Edge.tabState("screener") === "absent" ? EdgeLabels.screener.nav : v.nav, k]))''')
    shown = page.locator('nav.side-nav button, nav.side-nav a').evaluate_all(
        'ns => ns.map(n => n.getAttribute("aria-label") || n.innerText || "")')
    return {names[label] for label in shown if label in names}


def states(page):
    """What the server says this browser's principal holds, read by the one rule (principal.tab_state)."""
    held = page.evaluate('''async () => Edge.auth ? Edge.auth.access.capabilities
        : (await (await fetch("/api/v1/auth/guest", {credentials: "same-origin"})).json()).access.capabilities''')
    tabs = [r['capability_key'][:-5] for r in db(page.store, r"SELECT capability_key FROM edge_bff.capabilities WHERE capability_key ~ '^[a-z][a-z0-9_]*\.view$'")]
    return {t: state_of(set(held), t) for t in tabs}


def check(page, store, who):
    page.store = store
    found, shown = states(page), rail_routes(page)
    for tab, state in found.items():
        if tab in ('monitor', 'admin') or tab not in page.evaluate('() => Object.keys(EdgeLabels)'):
            continue
        if page.evaluate('t => typeof EdgeLabels[t]?.nav', tab) != 'string':
            continue
        assert (tab in shown) == (state != ABSENT), f'{who}: {tab} is {state} but the rail shows {sorted(shown)}'
        assert page.evaluate('t => Edge.tabState(t)', tab) == state, f'{who}: the shell reads {tab} differently from the server ({state})'
    assert found['backtest'] == ABSENT and 'backtest' not in shown, f'{who}: {found["backtest"]}, {sorted(shown)}'
    shell_navigate(page, '/backtest')                              # the address of an absent tab leads away
    page.wait_for_function("() => location.pathname !== '/backtest'", timeout=15000)
    assert page.locator('main.locked-tab').count() == 0
    return found


def test_the_rail_and_the_addresses_follow_each_kind_of_users_rights(live_site, store):
    for name, plan in (('free_rail', None), ('paid_rail', 'paid')):
        user = make_user(store, name, PASSWORD)
        with store.connect() as c:           # the live site signs in test accounts only until the launch
            c.execute('''INSERT INTO edge_bff.admin_audit(action, target_user_id, after, reason)
                VALUES ('account.test_mark', %s, '{"test_account": true}', 'test: a test account')''', (user['user_id'],))
            c.execute('UPDATE edge_bff.users SET test_account = true WHERE user_id = %s', (user['user_id'],))
        if plan:
            live_site.subscribe(name, plan)
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live_site.terminal.browser_args())
        try:
            page = browser_context(browser).new_page()
            page.goto(live_site.origin + '/terminal')
            drawn, text = terminal_drawn(page)
            assert drawn, f'the guest Terminal did not draw: {text[:300]}'
            visitor = check(page, store, 'visitor')
            assert visitor['leaderboard'] == LOCKED
            shell_navigate(page, '/leaderboard')
            assert 'Sign in' in locked_tab(page, 'leaderboard').inner_text()
            seen = {}
            for name in ('free_rail', 'paid_rail'):
                page = browser_context(browser).new_page()
                sign_in(page, live_site, name, PASSWORD)
                drawn, text = terminal_drawn(page)
                assert drawn, f'{name}: the Terminal did not draw: {text[:300]} at {page.evaluate("() => location.pathname")}: {page.locator("body").inner_text()[150:700]!r}'
                seen[name] = check(page, store, name)
            # Paid opens every page since EXEC-LIVE-PARITY stage 3
            assert seen['free_rail']['leaderboard'] == LOCKED and {t: seen['paid_rail'][t] for t in ('leaderboard', 'broker_pnl', 'pattern_scan')} == dict.fromkeys(('leaderboard', 'broker_pnl', 'pattern_scan'), OPEN), seen
            assert OPEN in seen['paid_rail'].values() and EXAMPLE in seen['free_rail'].values()
        finally:
            browser.close()


TOOLS = '.dr-btn[data-tool]:not([data-tool=""])'
ARMED = f'() => document.querySelectorAll(\'{TOOLS}.active\').length'


def drawing_tools(page):
    """Every drawing tool button of the Terminal: [label, locked] as the page shows them."""
    return terminal_frame(page).evaluate(f'''() => [...document.querySelectorAll('{TOOLS}')].map(b =>
        [b.getAttribute('aria-label'), b.dataset.lock || '', b.classList.contains('has-menu')])''')


def terminal_frame(page):
    return next(f for f in page.frames if f != page.main_frame and 'terminal-app' in f.url)


def close_box(page):
    page.locator('.dialog.locked-dialog').press('Escape')      # a visitor's box has Sign in and Create account, no Close
    page.locator('.dialog.locked-dialog').wait_for(state='detached', timeout=5000)


def test_a_drawing_tool_opens_the_box_for_whoever_does_not_hold_the_drawings(live_site, store):
    """EXEC-SYNC-15DES SY5 (user 2026-12-15: "Tombol alat gambar membuka kotak sign in atau upgrade."): by the right
    (terminal.drawings), not by a plan's name: a visitor and a Free account get the box from every tool button and from
    a shortcut, and no tool is armed; a Paid account draws as before."""
    for name, plan in (('free_draw', None), ('paid_draw', 'paid')):
        user = make_user(store, name, PASSWORD)
        with store.connect() as c:
            c.execute('''INSERT INTO edge_bff.admin_audit(action, target_user_id, after, reason)
                VALUES ('account.test_mark', %s, '{"test_account": true}', 'test: a test account')''', (user['user_id'],))
            c.execute('UPDATE edge_bff.users SET test_account = true WHERE user_id = %s', (user['user_id'],))
        if plan:
            live_site.subscribe(name, plan)
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live_site.terminal.browser_args())
        try:
            for who, words in (('visitor', 'Sign in to open Chart drawings'), ('free_draw', 'Chart drawings is not in your plan')):
                page = browser_context(browser).new_page()
                if who == 'visitor':
                    page.goto(live_site.origin + '/terminal')
                else:
                    sign_in(page, live_site, who, PASSWORD)
                drawn, text = terminal_drawn(page)
                assert drawn, f'{who}: the Terminal did not draw: {text[:300]}'
                tools = drawing_tools(page)
                assert len(tools) >= 6 and all(lock == 'Locked' and not menu for _, lock, menu in tools), (who, tools)
                frame = page.frame_locator('iframe.terminal-frame')
                for k in range(len(tools)):
                    frame.locator(TOOLS).nth(k).click()
                    box = page.locator('.dialog.locked-dialog')
                    box.wait_for(timeout=10000)
                    assert words in box.inner_text(), (who, tools[k], box.inner_text())
                    assert terminal_frame(page).evaluate(ARMED) == 0, (who, tools[k])
                    assert terminal_frame(page).evaluate("() => document.querySelectorAll('.dr-menu:not([hidden])').length") == 0
                    close_box(page)
                frame.locator('#chart').click(position={'x': 300, 'y': 200})      # the shortcut is read in the frame
                page.keyboard.press('Alt+KeyH')
                page.locator('.dialog.locked-dialog').wait_for(timeout=10000)
                assert terminal_frame(page).evaluate(ARMED) == 0
                close_box(page)
                assert terminal_frame(page).evaluate("() => document.querySelector('.dr-btn[data-tool=\"\"]').dataset.lock") is None
            page = browser_context(browser).new_page()
            sign_in(page, live_site, 'paid_draw', PASSWORD)
            drawn, text = terminal_drawn(page)
            assert drawn, f'paid: the Terminal did not draw: {text[:300]}'
            tools = drawing_tools(page)
            assert all(not lock for _, lock, _ in tools) and any(menu for *_, menu in tools), tools
            frame = page.frame_locator('iframe.terminal-frame')
            frame.locator('.dr-btn[data-tool="fib-retracement"]').click()
            page.wait_for_timeout(300)
            assert page.locator('.dialog.locked-dialog').count() == 0
            assert terminal_frame(page).evaluate(ARMED) == 1
        finally:
            browser.close()


def chart_one(page):
    """The Terminal's own frame (chart 1), not the frames of charts 2-4 it holds."""
    return next(f for f in page.frames if f != page.main_frame and 'terminal-app' in f.url and 'cell=' not in f.url)


def tap(page, locator, dx=0):
    """A click as a hand makes it, by its place on the page: a chart frame takes the pointer only once it is over it."""
    box = locator.bounding_box()
    x, y = box['x'] + box['width'] / 2 + dx, box['y'] + box['height'] / 2
    page.mouse.move(x - 6, y)
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.up()
    page.wait_for_timeout(400)


GRID = '''() => { const b = document.querySelector('#mcGridBtn'), fr = [...document.querySelectorAll('.mc-frame')].filter(f => f.style.display !== 'none');
    return { lock: b ? b.dataset.lock || '' : null, frames: fr.length, drawn: fr.every(f => !!f.contentWindow.__mcChart?.ctx?.chart),
      menu: !document.querySelector('.mc-menu')?.hidden, locked: [...document.querySelectorAll('.mc-lay[data-lock]')].map(l => l.dataset.a),
      kept: (() => { try { return JSON.parse(localStorage.getItem('ml.grid') || 'null')?.a ?? null } catch { return 'unreadable' } })() } }'''


def grid_ready(page, frames, seconds=40):
    chart_one(page).wait_for_function(f'''() => {{ const s = ({GRID})(); return s.frames === {frames} && s.drawn }}''', timeout=seconds * 1000)
    return chart_one(page).evaluate(GRID)


def open_terminal(browser, live_site, who):
    page = browser_context(browser).new_page()
    if who == 'visitor':
        page.goto(live_site.origin + '/terminal')
    else:
        sign_in(page, live_site, who, PASSWORD)
    drawn, text = terminal_drawn(page)
    assert drawn, f'{who}: the Terminal did not draw: {text[:300]}'
    chart_one(page).locator('#mcGridBtn').wait_for(timeout=15000)
    page.wait_for_timeout(600)                                  # the session answer has reached the arrangement button
    return page


def test_multi_chart_follows_the_right_and_the_plans_number_of_charts(live_site, store):
    """EXEC-SYNC-15DES SY6 (user 2026-12-16: "boleh", and "A": the visitor's button is shown locked and opens the Sign-in
    box; 2026-12-15: "free 4, paid 4"): the public Terminal opens several charts by the right (terminal.multichart) and
    the plan's number (terminal.charts_max), never by a plan's name. What each kind of user holds is read from its own
    session answer; the page must show exactly that."""
    from test_phase3a_gates import override
    users = {}
    for name, plan in (('free_grid', None), ('two_grid', None), ('paid_grid', 'paid')):
        users[name] = make_user(store, name, PASSWORD)
        with store.connect() as c:
            c.execute('''INSERT INTO edge_bff.admin_audit(action, target_user_id, after, reason)
                VALUES ('account.test_mark', %s, '{"test_account": true}', 'test: a test account')''', (users[name]['user_id'],))
            c.execute('UPDATE edge_bff.users SET test_account = true WHERE user_id = %s', (users[name]['user_id'],))
        if plan:
            live_site.subscribe(name, plan)
    override(store, users['two_grid']['user_id'], 'terminal.charts_max', '2')
    held = '''async () => { const a = window.Edge && Edge.auth ? Edge.auth.access
        : (await (await fetch("/api/v1/auth/guest", {credentials: "same-origin"})).json()).access;
        return { on: a.capabilities.includes("*") || a.capabilities.includes("terminal.multichart"), max: a.limits["terminal.charts_max"] ?? null,
                 layouts: a.capabilities.includes("terminal.layouts") } }'''
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live_site.terminal.browser_args())
        try:
            # a visitor: one chart; the button is there, locked, and opens the Sign-in box (option A)
            page = open_terminal(browser, live_site, 'visitor')
            assert page.evaluate(held)['on'] is False                # the guest plan's own rows, not this test's word
            s = chart_one(page).evaluate(GRID)
            assert s['lock'] == 'Locked' and s['frames'] == 0 and s['kept'] is None, s
            tap(page, chart_one(page).locator('#mcGridBtn'))
            box = page.locator('.dialog.locked-dialog')
            box.wait_for(timeout=10000)
            assert 'Sign in to open Multi-chart' in box.inner_text(), box.inner_text()
            close_box(page)
            s = chart_one(page).evaluate(GRID)
            assert not s['menu'] and s['frames'] == 0, s

            # a Free account: four charts, each drawn from this account's own session; a locked item of chart 2 asks EDGE
            before = len(live_site.terminal.calls)
            page = open_terminal(browser, live_site, 'free_grid')
            mine = page.evaluate(held)
            assert mine['on'] and mine['max'] == 4, mine
            s = chart_one(page).evaluate(GRID)
            assert s['lock'] == '' and s['frames'] == 0, s
            tap(page, chart_one(page).locator('#mcGridBtn'))
            s = chart_one(page).evaluate(GRID)
            assert s['menu'] and s['locked'] == [], s
            tap(page, chart_one(page).locator('.mc-lay[data-a="4q"]'))
            page.keyboard.press('Escape')
            s = grid_ready(page, 3)
            assert s['kept'] == '4q', s
            # PAGE_PERFORMANCE.md (rule 7, the plan's quotas): the four charts of one ticker ask for the ticker's files
            # once each and read its price cut from the browser's copy, not once per chart
            asked = [c['path'].split('?')[0] for c in live_site.terminal.calls[before:]]
            bundles, cuts = [a for a in asked if a.endswith('/bundle')], [a for a in asked if '/cut/' in a and '/reference' not in a]
            assert len(bundles) == 4 and len(cuts) <= 1, (bundles, cuts, asked)
            assert page.locator('.dialog.locked-dialog').count() == 0, page.locator('.dialog.locked-dialog').inner_text()
            second = next(f for f in page.frames if 'cell=1' in f.url)
            tap(page, second.locator('.chart-wrap'), dx=40)              # chart 2 is the selected chart
            tap(page, chart_one(page).locator('#indBtn'))               # its Indicators window opens inside its frame
            row = second.locator('.im-row[data-id]').first
            row.wait_for(timeout=10000)
            row.scroll_into_view_if_needed()
            tap(page, row)
            box = page.locator('.dialog.locked-dialog')
            box.wait_for(timeout=10000)
            assert 'is not in your plan' in box.inner_text(), box.inner_text()
            close_box(page)
            page.reload()
            terminal_drawn(page)
            assert grid_ready(page, 3)['kept'] == '4q'

            # a plan of two charts: the arrangements of 3 and 4 are locked and ask for the upgrade box; two charts open
            page = open_terminal(browser, live_site, 'two_grid')
            assert page.evaluate(held)['max'] == 2
            tap(page, chart_one(page).locator('#mcGridBtn'))
            s = chart_one(page).evaluate(GRID)
            assert s['menu'] and len(s['locked']) == 10 and not {'1', '2h', '2v'} & set(s['locked']), s
            tap(page, chart_one(page).locator('.mc-lay[data-a="4q"]'))
            box = page.locator('.dialog.locked-dialog')
            box.wait_for(timeout=10000)
            assert 'More charts at once is not in your plan' in box.inner_text(), box.inner_text()
            close_box(page)
            assert chart_one(page).evaluate(GRID)['frames'] == 0
            if not chart_one(page).evaluate(GRID)['menu']:
                tap(page, chart_one(page).locator('#mcGridBtn'))
            tap(page, chart_one(page).locator('.mc-lay[data-a="2v"]'))
            page.keyboard.press('Escape')
            assert grid_ready(page, 1)['kept'] == '2v'

            # a Paid account: a saved layout holds the grid on the server and brings the charts back
            page = open_terminal(browser, live_site, 'paid_grid')
            mine = page.evaluate(held)
            assert mine['on'] and mine['max'] == 4 and mine['layouts'], mine
            tap(page, chart_one(page).locator('#mcGridBtn'))
            tap(page, chart_one(page).locator('.mc-lay[data-a="3l"]'))
            page.keyboard.press('Escape')
            grid_ready(page, 2)
            tap(page, chart_one(page).locator('#layoutBtn'))
            tap(page, chart_one(page).locator('.lay-menu [data-act="save"]'))
            chart_one(page).locator('.lay-dlg .lay-in').fill('Three')
            page.keyboard.press('Enter')
            page.wait_for_timeout(1500)
            saved = page.evaluate('''async () => { const l = (await (await fetch("/api/v1/terminal/layouts", {credentials: "same-origin"})).json()).layouts.find(x => x.name === "Three");
                return l ? (await (await fetch("/api/v1/terminal/layouts/" + l.layout_id, {credentials: "same-origin"})).json()) : null }''')
            assert saved and saved['grid']['a'] == '3l' and sorted(saved['grid']['cells']) == ['0', '1', '2'], saved
            page.reload()
            terminal_drawn(page)
            assert grid_ready(page, 2)['kept'] == '3l'
        finally:
            browser.close()
