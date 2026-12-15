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
    on = Live(dataclasses.replace(settings, site='live', guests_enabled=True, orc_url='', orc_key='',
                                  upgrade_contact=CONTACT), store, monkeypatch)
    on.terminal.apply_header = True
    try:
        yield on
    finally:
        on.close()


def rail_routes(page):
    """The rail's entries as the labels file names them, mapped back to their routes."""
    page.locator('nav.side-nav').first.wait_for(timeout=15000)
    names = page.evaluate('''() => Object.fromEntries(Object.entries(EdgeLabels).filter(([, v]) => v && typeof v.nav === "string")
        .map(([k, v]) => [v.nav, k]))''')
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
            assert seen['free_rail']['leaderboard'] == LOCKED and seen['paid_rail']['leaderboard'] == ABSENT, seen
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
